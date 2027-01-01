"""Tính toán và helper cho Quote engine (P0)."""
from __future__ import annotations

from datetime import datetime
from typing import Any, Iterable

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models

DEFAULT_FX: dict[str, float] = {"VND": 1.0, "USD": 25500.0, "CNY": 3500.0, "THB": 700.0}
QUOTE_STATUSES = {"draft", "sent", "accepted", "rejected", "expired"}
SEGMENTS = ("origin", "freight", "destination")
INCOTERM_SELLER_PAYS: dict[str, set[str]] = {
    "EXW": set(),
    "FCA": {"origin"},
    "FAS": {"origin"},
    "FOB": {"origin"},
    "CPT": {"origin", "freight"},
    "CFR": {"origin", "freight"},
    "CIP": {"origin", "freight"},
    "CIF": {"origin", "freight"},
    "DAP": {"origin", "freight", "destination"},
    "DPU": {"origin", "freight", "destination"},
    "DDP": {"origin", "freight", "destination"},
}
INCOTERM_RISK = {
    "EXW": "Tại kho người bán",
    "FCA": "Tại điểm giao hàng",
    "FAS": "Dọc mạn tàu cảng đi",
    "FOB": "Trên tàu tại cảng đi",
    "CPT": "Khi giao cho người vận chuyển",
    "CFR": "Trên tàu tại cảng đi",
    "CIP": "Khi giao cho người vận chuyển",
    "CIF": "Trên tàu tại cảng đi",
    "DAP": "Tại điểm đến",
    "DPU": "Sau khi dỡ tại điểm đến",
    "DDP": "Tại điểm đến (đã thông quan)",
}


def _get(obj: Any, name: str, default: Any = None) -> Any:
    if isinstance(obj, dict):
        return obj.get(name, default)
    return getattr(obj, name, default)


def normalized_fx(fx_rates: dict[str, Any] | None) -> dict[str, float]:
    out: dict[str, float] = {}
    for key, value in (fx_rates or {}).items():
        code = str(key).strip().upper()
        try:
            rate = float(value)
        except (TypeError, ValueError):
            continue
        if code and rate > 0:
            out[code] = rate
    return out


def effective_fx(fx_rates: dict[str, Any] | None, lines: Iterable[Any] | None = None) -> dict[str, float]:
    merged = dict(DEFAULT_FX)
    merged.update(normalized_fx(fx_rates))
    for line in lines or []:
        currency = str(_get(line, "currency", "") or "VND").upper()
        if currency and currency not in merged:
            merged[currency] = 1.0
    return merged


def compute_totals(
    lines: Iterable[Any],
    fx_rates: dict[str, Any] | None,
    discount_type: str = "percent",
    discount_value: float = 0,
    vat_rate: float = 0,
    vat_scope: str = "all",
) -> dict[str, Any]:
    fx = effective_fx(fx_rates, lines)
    subtotal_by_currency: dict[str, float] = {}
    subtotal_vnd = 0.0
    vnd_lines_vnd = 0.0
    for line in lines:
        qty = float(_get(line, "qty", 0) or 0)
        price = float(_get(line, "unit_price", 0) or 0)
        currency = str(_get(line, "currency", "VND") or "VND").upper()
        amount = qty * price
        subtotal_by_currency[currency] = subtotal_by_currency.get(currency, 0.0) + amount
        amount_vnd = amount * fx.get(currency, 1.0)
        subtotal_vnd += amount_vnd
        if currency == "VND":
            vnd_lines_vnd += amount_vnd
    sale_total_vnd = subtotal_vnd
    if discount_type == "percent":
        discount = sale_total_vnd * max(0.0, float(discount_value or 0)) / 100.0
    else:
        discount = max(0.0, float(discount_value or 0))
    discount = min(discount, sale_total_vnd)
    after_discount = sale_total_vnd - discount
    ratio = (after_discount / sale_total_vnd) if sale_total_vnd > 0 else 0.0
    if vat_scope == "vnd":
        vat_base = vnd_lines_vnd * ratio
    else:
        vat_base = after_discount
    vat = max(0.0, vat_base) * max(0.0, float(vat_rate or 0)) / 100.0
    total = after_discount + vat
    return {
        "subtotal_by_currency": {k: round(v, 2) for k, v in subtotal_by_currency.items()},
        "subtotal_vnd": round(subtotal_vnd, 2),
        "discount_amount_vnd": round(discount, 2),
        "vat_base_vnd": round(vat_base, 2),
        "vat_amount_vnd": round(vat, 2),
        "total_vnd": round(total, 2),
        "fx_used": fx,
    }


def incoterm_matrix(incoterm: str) -> dict[str, Any]:
    code = (incoterm or "FOB").strip().upper()
    seller = INCOTERM_SELLER_PAYS.get(code, set())
    return {
        "incoterm": code,
        "seller": [s for s in SEGMENTS if s in seller],
        "buyer": [s for s in SEGMENTS if s not in seller],
        "insurance": "seller" if code in ("CIF", "CIP", "DDP") else "buyer",
        "riskTransfer": INCOTERM_RISK.get(code, ""),
    }


def quote_warnings(quote: Any, lines: Iterable[Any]) -> list[str]:
    lines = list(lines)
    warnings: list[str] = []
    if not str(_get(quote, "customer", "") or "").strip():
        warnings.append("Thiếu tên khách hàng.")
    if not str(_get(quote, "sales_initials", "") or "").strip():
        warnings.append("Thiếu initials sales (dùng cho số báo giá).")
    if not lines:
        warnings.append("Báo giá chưa có dòng chi phí.")
    incoterm = str(_get(quote, "incoterm", "") or "").upper()
    if incoterm in ("CIF", "CIP"):
        has_insurance = any(
            any(k in str(_get(line, "description", "") or "").lower() for k in ("insurance", "bảo hiểm", "bao hiem"))
            for line in lines
        )
        if not has_insurance:
            warnings.append("CIF/CIP nên có dòng chi phí bảo hiểm.")
    valid_until = str(_get(quote, "valid_until", "") or "").strip()
    if valid_until:
        try:
            if datetime.strptime(valid_until, "%d/%m/%Y").date() < datetime.now().date():
                warnings.append("Báo giá đã hết hiệu lực.")
        except ValueError:
            warnings.append("Hiệu lực báo giá không hợp lệ.")
    else:
        warnings.append("Chưa nhập hiệu lực báo giá.")
    fx = normalized_fx(_get(quote, "fx_rates", {}) or {})
    for line in lines:
        currency = str(_get(line, "currency", "VND") or "VND").upper()
        if currency not in fx and currency not in DEFAULT_FX:
            warnings.append(f"Chưa có tỷ giá cho {currency}.")
    return warnings


def next_quote_id(db: Session, initials: str = "") -> str:
    code = "".join(ch for ch in (initials or "").upper() if ch.isalnum())[:4] or "QT"
    prefix = f"QT-{datetime.now():%Y%m%d}-{code}-"
    rows = db.scalars(select(models.Quote.id).where(models.Quote.id.like(prefix + "%"))).all()
    max_seq = 0
    for row in rows:
        try:
            max_seq = max(max_seq, int(str(row).rsplit("-", 1)[-1]))
        except ValueError:
            continue
    seq = max_seq + 1
    while db.get(models.Quote, f"{prefix}{seq:03d}") is not None:
        seq += 1
    return f"{prefix}{seq:03d}"


def seed_fx_rates(db: Session) -> None:
    names = {"VND": "Việt Nam Đồng", "USD": "US Dollar", "CNY": "Chinese Yuan", "THB": "Thai Baht"}
    for code, rate in DEFAULT_FX.items():
        if db.get(models.FxRate, code) is None:
            db.add(models.FxRate(code=code, name=names.get(code, code), rate_to_vnd=rate, updated_at=datetime.now().strftime("%d/%m/%Y %H:%M")))
