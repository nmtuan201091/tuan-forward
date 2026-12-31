"""Tạo tài liệu lô hàng (lưu trữ + OCR + audit) dùng chung cho upload web và Gmail intake."""
import re
import uuid
from datetime import datetime

from sqlalchemy.orm import Session

from . import models, ocr, storage
from .audit import log_audit

DOC_KINDS = {"pdf", "img", "xls", "doc", "file"}
DOC_CATEGORIES = {"other", "invoice", "packing_list", "bl", "booking", "co", "pod", "pod_discrepancy", "customs"}

def infer_doc_category(filename: str) -> str:
    n = (filename or "").lower()
    if "pod" in n:
        return "pod"
    if "invoice" in n or "hoa-don" in n or "hoá" in n:
        return "invoice"
    if "packing" in n:
        return "packing_list"
    if "booking" in n:
        return "booking"
    if "bill of lading" in n or n.endswith("bl.pdf") or "-bl" in n:
        return "bl"
    if "customs" in n or "to-khai" in n:
        return "customs"
    if n.startswith("co-") or "certificate" in n or "-co." in n:
        return "co"
    return "other"


def doc_kind(filename: str, content_type: str) -> str:
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if ext == "pdf" or content_type == "application/pdf":
        return "pdf"
    if ext in {"png", "jpg", "jpeg", "webp", "gif"} or content_type.startswith("image/"):
        return "img"
    if ext in {"xls", "xlsx", "csv"}:
        return "xls"
    if ext in {"doc", "docx"}:
        return "doc"
    return "file"


def create_shipment_document(
    db: Session,
    ship: models.Shipment,
    original_name: str,
    content_type: str,
    data: bytes,
    user,
    kind: str | None = None,
    source: str = "web",
    category: str | None = None,
) -> models.ShipmentDocument:
    original_name = ((original_name or "tai-lieu").strip() or "tai-lieu")[:200]
    content_type = (content_type or "application/octet-stream").strip() or "application/octet-stream"
    doc_id = f"doc-{uuid.uuid4().hex[:10]}"
    safe = (re.sub(r"[^A-Za-z0-9._-]+", "-", original_name).strip("-._") or "file")[:80]
    if "." in original_name:
        ext = "." + original_name.rsplit(".", 1)[-1].lower()[:8]
        if ext and not safe.lower().endswith(ext):
            safe = f"{safe}{ext}"
    storage_key = f"shipments/{ship.id}/{doc_id}-{safe}"
    doc_kind = kind if kind in DOC_KINDS else doc_kind_for(original_name, content_type)
    raw_category = (category or "").strip().lower()
    doc_category = raw_category if raw_category in DOC_CATEGORIES else infer_doc_category(original_name)
    storage.save_bytes(storage_key, data, content_type)
    try:
        ocr_result = ocr.run_ocr(original_name, content_type, data)
        doc = models.ShipmentDocument(
            id=doc_id,
            shipment_id=ship.id,
            name=original_name,
            kind=doc_kind,
            category=doc_category,
            size=len(data),
            content_type=content_type,
            storage_key=storage_key,
            uploaded_at=datetime.now().strftime("%d/%m/%Y %H:%M"),
            uploaded_by=getattr(user, "name", "Hệ thống"),
            ocr_status=ocr_result["status"],
            ocr_confidence=ocr_result["confidence"],
            ocr_fields=ocr_result["fields"],
            ocr_provider=ocr_result.get("provider", "mock"),
        )
        db.add(doc)
        ship.updated_at = datetime.now().strftime("%d/%m/%Y")
        detail = {
            "documentId": doc_id,
            "name": original_name,
            "size": len(data),
            "ocrStatus": doc.ocr_status,
            "ocrConfidence": doc.ocr_confidence,
            "ocrProvider": doc.ocr_provider,
        }
        if source != "web":
            detail["source"] = source
        log_audit(db, user, "Tải lên tài liệu", "shipment", ship.id, detail)
        return doc
    except Exception:
        # OCR/DB lỗi → xoá object vừa ghi để không để lại tệp mồ côi chứa dữ liệu khách
        try:
            storage.delete_object(storage_key)
        except Exception:  # noqa: BLE001
            pass
        raise


def doc_kind_for(filename: str, content_type: str) -> str:
    return doc_kind(filename, content_type)
