"""Định nghĩa event & steps thật cho 9 quy trình mẫu (bổ sung cho mô tả hiển thị trong seed_data)."""

WORKFLOW_DEFS: dict[str, dict] = {
    "lwf-doc-check": {
        "event": "document.uploaded",
        "steps": [
            {"action": "log_history", "params": {"action": "Quy trình kiểm tra chứng từ", "detail": {"event": "document.uploaded"}}},
            {
                "action": "check_ocr_quality",
                "params": {
                    "minConfidence": 0.8,
                    "createTaskOnLow": True,
                    "taskTitle": "Kiểm tra OCR tài liệu {documentName}",
                    "owner": "{owner}",
                    "dueDays": 1,
                },
            },
            {
                "action": "create_task",
                "params": {
                    "title": "Đối chiếu Invoice / Packing List / B/L cho lô {shipmentId}",
                    "assignee": "{owner}",
                    "dueDays": 2,
                    "dedupe": True,
                },
            },
            {
                "action": "notify",
                "params": {
                    "title": "Quy trình chứng từ đã chạy",
                    "detail": "Lô {shipmentId} — tài liệu {documentName} ({ocrProvider}, OCR {ocrConfidence}) đã được kiểm tra tự động.",
                    "kind": "workflow",
                    "role": "all",
                },
            },
        ],
    },
    "lwf-demdet": {
        "event": "manual",
        "steps": [
            {"action": "scan_cutoffs", "params": {"limit": 3}},
            {
                "action": "notify",
                "params": {
                    "title": "Quét cut-off / DEM-DET: {cutoffCount} lô chưa cập nhật chứng từ",
                    "detail": "Ví dụ: {cutoffSamples} — kiểm tra trước mốc cut-off.",
                    "kind": "workflow",
                    "role": "all",
                    "dedupe": True,
                },
            },
            {"action": "log_history", "params": {"action": "Quy trình quét cut-off", "detail": {}}},
        ],
    },
    "lwf-freight-audit": {
        "event": "debit_note.reconciled",
        "steps": [
            {
                "action": "audit_debit_note",
                "params": {
                    "thresholdM": 10,
                    "createTask": True,
                    "taskTitle": "Xử lý chênh lệch Debit Note {noteCode} ({discrepancyM} Tr)",
                    "owner": "{owner}",
                    "dueDays": 2,
                },
            },
            {
                "action": "notify",
                "params": {"title": "Đối soát Debit Note tự động", "detail": "{noteSummary}", "kind": "audit", "role": "all"},
            },
            {"action": "log_history", "params": {"action": "Quy trình đối soát cước", "detail": {}}},
        ],
    },
    "lwf-pod-vision": {
        "event": "manual",
        "steps": [
            {
                "action": "check_shipment_docs",
                "params": {
                    "minDocs": 1,
                    "category": "pod",
                    "createTaskOnMissing": True,
                    "taskTitle": "Bổ sung ảnh POD hợp lệ (có OCR thật) cho lô {shipmentId}",
                    "owner": "{owner}",
                    "dueDays": 2,
                },
            },
            {
                "action": "notify",
                "params": {
                    "title": "Kiểm tra POD / chứng từ lô {shipmentId}",
                    "detail": "Hiện có {docCount} tài liệu trong hồ sơ lô {shipmentId}.",
                    "kind": "workflow",
                    "role": "all",
                },
            },
            {"action": "log_history", "params": {"action": "Quy trình kiểm tra POD", "detail": {}}},
        ],
    },
    "lwf-prealert": {
        "event": "shipment.eta_changed",
        "steps": [
            {
                "action": "create_task",
                "params": {
                    "title": "Cập nhật ETA & thông báo khách lô {shipmentId} ({oldEta} → {newEta})",
                    "assignee": "{owner}",
                    "dueDays": 1,
                    "dedupe": True,
                },
            },
            {
                "action": "notify",
                "params": {
                    "title": "Cập nhật ETA lô {shipmentId}",
                    "detail": "ETA thay đổi: {oldEta} → {newEta} (khách {customer}). Cần gửi email/Zalo CSKH.",
                    "kind": "workflow",
                    "role": "all",
                },
            },
            {
                "action": "send_email",
                "params": {
                    "subject": "Cập nhật ETA lô {shipmentId}: {oldEta} → {newEta}",
                    "body": "Xin chào,\n\nETA lô {shipmentId} (khách {customer}) đã thay đổi: {oldEta} → {newEta}.\nVui lòng kiểm tra và phản hồi nếu cần.\n\nTunForwarder (tự động)",
                },
            },
            {"action": "log_history", "params": {"action": "Quy trình cảnh báo đổi lịch tàu", "detail": {}}},
        ],
    },
    "lwf-rate-quote": {
        "event": "manual",
        "steps": [
            {
                "action": "quote_from_rate_card",
                "params": {"createTask": True, "saveToShipment": True, "taskTitle": "Gửi báo giá cho lô {shipmentId}", "owner": "{owner}", "dueDays": 1},
            },
            {
                "action": "notify",
                "params": {
                    "title": "Báo giá tham khảo lô {shipmentId}",
                    "detail": "Rate card {rateCard}: {quoteTotal} — {shipmentMode}.",
                    "kind": "workflow",
                    "role": "all",
                },
            },
            {"action": "log_history", "params": {"action": "Quy trình báo giá tự động", "detail": {}}},
        ],
    },
    "lwf-approval-followup": {
        "event": "approval.decided",
        "steps": [
            {"action": "log_history", "params": {"action": "Quy trình theo dõi phê duyệt", "detail": {"event": "approval.decided"}}},
            {
                "action": "notify",
                "params": {
                    "title": "Kết quả phê duyệt lô {shipmentId}",
                    "detail": "{approvalTitle}: {approvalResult} (cấp {approvedLevel}/{requiredLevels}) — người xử lý {decidedBy}.",
                    "kind": "approval",
                    "role": "all",
                },
            },
        ],
    },
    "lwf-payment-alert": {
        "event": "payment.recorded",
        "steps": [
            {"action": "log_history", "params": {"action": "Quy trình ghi nhận thanh toán", "detail": {"event": "payment.recorded"}}},
            {
                "action": "notify",
                "params": {
                    "title": "Đã ghi nhận thanh toán lô {shipmentId}",
                    "detail": "Khoản {paymentAmount} ({paymentMethod}) — lũy kế {paidAmount}/{invoiceAmount}.",
                    "kind": "info",
                    "role": "all",
                },
            },
        ],
    },
    "lwf-stage-change": {
        "event": "shipment.stage_changed",
        "steps": [
            {"action": "log_history", "params": {"action": "Quy trình theo dõi trạng thái lô", "detail": {"event": "shipment.stage_changed"}}},
            {
                "action": "notify",
                "params": {
                    "title": "Lô {shipmentId} chuyển trạng thái: {oldStage} → {newStage}",
                    "detail": "Khách {customer} — phụ trách {owner}.",
                    "kind": "workflow",
                    "role": "all",
                },
            },
        ],
    },
    "lwf-quote-expiring": {
        "event": "scheduler",
        "steps": [
            {"action": "scan_quote_expiring", "params": {"withinDays": 3, "limit": 5}},
            {
                "action": "notify",
                "params": {
                    "title": "Báo giá sắp hết hạn: {quoteExpiringCount}",
                    "detail": "{quoteExpiringSamples} — nhắc sales follow-up trước khi hết hạn.",
                    "kind": "workflow",
                    "role": "all",
                },
            },
            {"action": "log_history", "params": {"action": "Quét báo giá sắp hết hạn", "detail": {}}},
        ],
    },
}

DEFAULT_STEPS: list[dict] = [
    {"action": "log_history", "params": {"action": "Quy trình tự động hoá", "detail": {}}},
    {
        "action": "notify",
        "params": {
            "title": "Quy trình {workflowName} đã chạy",
            "detail": "Kích hoạt bởi {triggeredBy} ({triggerEvent}) — {workflowId}.",
            "kind": "workflow",
            "role": "all",
        },
    },
]
