"""POC RAG nội bộ (miễn phí, offline): kho tri thức HS + tài liệu chính sách → BM25 retrieval → trả lời có citations.

- Kho tri thức: 12 mã HS mẫu từ `hs_catalog.py` + các file `.md/.txt` trong `backend/knowledge/`.
- Retrieval: BM25 (lexical, hỗ trợ tiếng Việt không dấu nhờ fold dấu) + boost khớp chính xác mã HS.
- Trả lời: mặc định **trích xuất** từ nguồn (không cần model); nếu cấu hình `RAG_LLM_BASE_URL` + `RAG_LLM_MODEL`
  (OpenAI-compatible /v1/chat/completions, vd Ollama) → gọi LLM với ngữ cảnh + citations; lỗi → fallback trích xuất.
- Không dùng làm nguồn pháp lý cuối cùng: luôn cần đối chiếu ECUS/văn bản hiện hành (human-in-the-loop).
"""
import hashlib
import math
import re
import threading
import unicodedata
from pathlib import Path
from typing import Any

import httpx

from . import hs_catalog
from .config import settings

KB_DIR = Path(__file__).resolve().parent.parent / "knowledge"
# Lưu ý: không đưa các từ mang nghĩa nghiệp vụ (từ, cho, mã, đơn, hàng...) vào stopwords
_STOPWORDS = {
    "la", "cua", "va", "gi", "nao", "nhung", "mot", "cac", "duoc", "khong", "hay", "thi",
    "khi", "ve", "voi", "trong", "the", "and", "or", "of", "to", "in", "on", "for",
    "a", "an", "is", "are", "what", "which", "how", "need", "needed", "can", "with", "do", "does",
}

_INDEX: dict[str, Any] | None = None
_INDEX_LOCK = threading.RLock()


def reset_index() -> None:
    global _INDEX
    with _INDEX_LOCK:
        _INDEX = None


def tokenize(text: str) -> list[str]:
    folded = unicodedata.normalize("NFD", (text or "").lower().replace("đ", "d"))
    folded = "".join(ch for ch in folded if unicodedata.category(ch) != "Mn")
    return [t for t in re.findall(r"[a-z0-9]+", folded) if len(t) >= 2 and t not in _STOPWORDS]


def _embedding_dim() -> int:
    try:
        return max(16, min(2048, int(settings.rag_embedding_dim or 256)))
    except (TypeError, ValueError):
        return 256


def _embedding_mode() -> str:
    provider = (settings.rag_embedding_provider or "hash").strip().lower()
    if provider == "openai" and (settings.rag_embedding_base_url or "").strip() and (settings.rag_embedding_model or "").strip():
        return "openai"
    return "hash"


def _hash_embedding(text: str, dim: int) -> list[float]:
    """Embedding feature-hashing offline (token + char 4-gram + bigram), L2-normalized."""
    folded = unicodedata.normalize("NFD", (text or "").lower().replace("đ", "d"))
    folded = "".join(ch for ch in folded if unicodedata.category(ch) != "Mn")
    tokens = re.findall(r"[a-z0-9]+", folded)
    features: list[str] = []
    for t in tokens:
        if t in _STOPWORDS:
            continue
        features.append("w:" + t)
        if len(t) >= 4:
            for i in range(len(t) - 3):
                features.append("c:" + t[i : i + 4])
    for a, b in zip(tokens, tokens[1:]):
        features.append("b:" + a + "_" + b)
    vec = [0.0] * dim
    for feat in features:
        digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
        idx = int.from_bytes(digest[:4], "little") % dim
        vec[idx] += 1.0 if digest[4] & 1 else -1.0
    norm = math.sqrt(sum(x * x for x in vec))
    if norm:
        vec = [x / norm for x in vec]
    return vec


def _embed_texts(texts: list[str]) -> list[list[float]]:
    dim = _embedding_dim()
    if _embedding_mode() == "openai" and texts:
        base = settings.rag_embedding_base_url.strip().rstrip("/")
        url = f"{base}/embeddings"
        headers = {"Content-Type": "application/json", "Accept": "application/json"}
        if settings.rag_embedding_api_key:
            headers["Authorization"] = f"Bearer {settings.rag_embedding_api_key}"
        try:
            with httpx.Client(timeout=settings.rag_embedding_timeout_seconds) as client:
                resp = client.post(url, json={"model": settings.rag_embedding_model, "input": texts}, headers=headers)
            if resp.status_code < 400:
                items = sorted(resp.json().get("data") or [], key=lambda x: x.get("index", 0))
                vectors = [[float(v) for v in (item.get("embedding") or [])] for item in items]
                if len(vectors) == len(texts) and all(vectors):
                    return vectors
        except Exception:  # noqa: BLE001
            pass
    return [_hash_embedding(text, dim) for text in texts]


def _cosine(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(x * x for x in b))
    if not norm_a or not norm_b:
        return 0.0
    return sum(x * y for x, y in zip(a, b)) / (norm_a * norm_b)


def _chunk_text(text: str, max_len: int = 800, overlap: int = 80) -> list[str]:
    text = text.strip()
    if not text:
        return []
    if len(text) <= max_len:
        return [text]
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(len(text), start + max_len)
        if end < len(text):
            cut = text.rfind("\n", start + max_len // 2, end)
            if cut == -1:
                cut = text.rfind(" ", start + max_len // 2, end)
            if cut > start:
                end = cut
        chunk = text[start:end].strip()
        if chunk:
            chunks.append(chunk)
        if end >= len(text):
            break
        start = max(end - overlap, start + 1)
    return chunks


def _split_sections(stem: str, raw: str) -> list[tuple[str, str]]:
    sections: list[tuple[str, str]] = []
    title = stem.replace("-", " ").replace("_", " ").title()
    buf: list[str] = []
    for line in raw.splitlines():
        if re.match(r"^#{1,3}\s+", line):
            if "\n".join(buf).strip():
                sections.append((title, "\n".join(buf).strip()))
            title = re.sub(r"^#{1,3}\s+", "", line).strip()
            buf = []
        else:
            buf.append(line)
    if "\n".join(buf).strip():
        sections.append((title, "\n".join(buf).strip()))
    return sections


def _hs_text(entry: dict) -> str:
    docs = "\n".join(
        f"- {d['name_vi']} / {d['name_en']} ({'bắt buộc / required' if d['required'] else 'khi cần / conditional'}"
        + (f" — {d['note_vi']} / {d['note_en']}" if d.get("note_vi") or d.get("note_en") else "")
        + ")"
        for d in entry["documents"]
    )
    return (
        f"HS code: {entry['code']}\n"
        f"Description (VI): {entry['description_vi']}\n"
        f"Description (EN): {entry['description_en']}\n"
        f"Policy (VI): {entry['policy_vi']}\n"
        f"Policy (EN): {entry['policy_en']}\n"
        f"Notes (VI): {entry['notes_vi']}\n"
        f"Notes (EN): {entry['notes_en']}\n"
        f"Documents:\n{docs}\n"
        f"Source: {entry['source']} ({entry['source_url']})"
    )


def _build_docs() -> list[dict]:
    docs: list[dict] = []
    for entry in hs_catalog.list_entries():
        docs.append(
            {
                "id": f"hs-{entry['code']}",
                "kind": "hs",
                "code": entry["code"],
                "title": f"HS {entry['code']} — {entry['description_vi']}",
                "source": f"hs_catalog.py · {entry['source_url']}",
                "text": _hs_text(entry),
                "entry": entry,
            }
        )
    if KB_DIR.is_dir():
        for path in sorted(KB_DIR.iterdir()):
            if path.suffix.lower() not in (".md", ".txt") or not path.is_file():
                continue
            raw = path.read_text(encoding="utf-8")
            for si, (section_title, body) in enumerate(_split_sections(path.stem, raw)):
                for ci, chunk in enumerate(_chunk_text(body)):
                    docs.append(
                        {
                            "id": f"{path.stem}-{si}-{ci}",
                            "kind": "policy",
                            "title": section_title,
                            "source": f"knowledge/{path.name}",
                            "text": chunk,
                        }
                    )
    return docs


def _ensure_index() -> dict:
    global _INDEX
    with _INDEX_LOCK:
        if _INDEX is not None:
            return _INDEX
    docs = _build_docs()
    entries: list[dict] = []
    df: dict[str, int] = {}
    total_len = 0
    for doc in docs:
        tokens = tokenize(f"{doc['title']} {doc['text']}")
        tf: dict[str, int] = {}
        for t in tokens:
            tf[t] = tf.get(t, 0) + 1
        for t in tf:
            df[t] = df.get(t, 0) + 1
        entries.append({"doc": doc, "tf": tf, "len": max(1, len(tokens))})
        total_len += max(1, len(tokens))
    vectors = _embed_texts([f"{e['doc']['title']}\n{e['doc']['text']}" for e in entries])
    for entry, vec in zip(entries, vectors):
        entry["vec"] = vec
    built = {
        "entries": entries,
        "df": df,
        "avgdl": (total_len / len(entries)) if entries else 1.0,
        "n": len(entries),
        "embedding_provider": _embedding_mode(),
        "embedding_dim": len(vectors[0]) if vectors else _embedding_dim(),
    }
    with _INDEX_LOCK:
        _INDEX = built
    return built


def _score(entry: dict, q_tokens: list[str], index: dict, query_lower: str) -> float:
    k1, b = 1.5, 0.75
    score = 0.0
    for t in q_tokens:
        f = entry["tf"].get(t, 0)
        if not f:
            continue
        df = index["df"].get(t, 0)
        idf = math.log(1 + (index["n"] - df + 0.5) / (df + 0.5))
        denom = f + k1 * (1 - b + b * entry["len"] / index["avgdl"])
        score += idf * (f * (k1 + 1)) / denom
    doc = entry["doc"]
    code = doc.get("code")
    if code:
        code_digits = code.replace(".", "")
        query_digits = re.sub(r"\D", "", query_lower)
        if code_digits in query_digits or code in query_lower:
            score += 12.0
        else:
            heading = code_digits[:4]
            if len(query_digits) >= 4 and heading in query_digits:
                score += 1.0
    return score


_EXPLICIT_HS_RE = re.compile(r"\b(\d{4}\.\d{2}(?:\.\d{2})?|\d{8})\b")


def explicit_hs_codes(text: str) -> list[str]:
    codes = set()
    for m in _EXPLICIT_HS_RE.finditer(text or ""):
        digits = re.sub(r"\D", "", m.group(1))
        if len(digits) in (6, 8):
            codes.add(digits)
    return sorted(codes)


def _catalog_entry_for_digits(digits: str) -> dict | None:
    catalog = {re.sub(r"\D", "", e["code"]): e for e in hs_catalog.list_entries()}
    if digits in catalog:
        return catalog[digits]
    if len(digits) == 6:
        matches = [e for k, e in catalog.items() if k.startswith(digits)]
        if len(matches) == 1:
            return matches[0]
    return None


def _search_hits(question: str, top_k: int = 4) -> list[dict]:
    # Nếu câu hỏi nêu mã HS cụ thể nhưng mã đó không có trong danh mục → không trả về mã khác cho có
    explicit = explicit_hs_codes(question)
    if explicit and not any(_catalog_entry_for_digits(c) for c in explicit):
        return []
    index = _ensure_index()
    q_tokens = tokenize(question)
    if not q_tokens:
        return []
    query_lower = question.lower()
    qvec = _embed_texts([question])[0]
    try:
        weight = max(0.0, min(1.0, float(settings.rag_embedding_weight or 0.35)))
    except (TypeError, ValueError):
        weight = 0.35
    candidates: list[tuple[float, float, dict]] = []
    for entry in index["entries"]:
        raw = _score(entry, q_tokens, index, query_lower)
        cos = max(0.0, _cosine(qvec, entry.get("vec") or []))
        if raw <= 0 and cos < 0.25:
            continue
        candidates.append((raw, cos, entry))
    max_raw = max((raw for raw, _, _ in candidates), default=0.0)
    scored = []
    for raw, cos, entry in candidates:
        bm25_norm = (raw / max_raw) if max_raw > 0 else 0.0
        combined = (1.0 - weight) * bm25_norm + weight * cos
        if combined > 0:
            scored.append((combined, entry["doc"]))
    scored.sort(key=lambda x: x[0], reverse=True)
    hits = []
    for score, doc in scored[: max(1, min(top_k, 8))]:
        text = doc["text"]
        hits.append(
            {
                "id": doc["id"],
                "kind": doc["kind"],
                "code": doc.get("code"),
                "title": doc["title"],
                "source": doc["source"],
                "score": round(float(score), 3),
                "snippet": re.sub(r"\s+", " ", text)[:240] + ("…" if len(text) > 240 else ""),
                "text": text,
                "_entry": doc.get("entry"),
            }
        )
    return hits


def search_knowledge(question: str, top_k: int = 5) -> list[dict]:
    return [{k: v for k, v in hit.items() if k not in ("text", "_entry")} for hit in _search_hits(question, top_k)]


def _llm_configured() -> bool:
    return bool((settings.rag_llm_base_url or "").strip() and (settings.rag_llm_model or "").strip())


def _call_llm(question: str, hits: list[dict], lang: str) -> str | None:
    base = settings.rag_llm_base_url.strip().rstrip("/")
    url = f"{base}/chat/completions"
    context = "\n\n".join(f"[{i}] {h['title']} ({h['source']}):\n{h['text'][:1200]}" for i, h in enumerate(hits[:4], start=1))
    system = (
        "Bạn là trợ lý chứng từ xuất nhập khẩu của TunForwarder. Chỉ trả lời dựa trên NGỮ CẢNH được cung cấp. "
        "Trích dẫn nguồn bằng [1], [2]... sau mỗi ý. Nếu ngữ cảnh không đủ, nói rõ không đủ thông tin — không bịa. "
        "Trả lời ngắn gọn, dạng gạch đầu dòng. Nếu câu hỏi bằng tiếng Anh hoặc lang=en thì trả lời bằng tiếng Anh."
    )
    payload = {
        "model": settings.rag_llm_model,
        "temperature": 0.1,
        "max_tokens": 700,
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": f"NGỮ CẢNH:\n{context}\n\nCÂU HỎI: {question}"},
        ],
    }
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if settings.rag_llm_api_key:
        headers["Authorization"] = f"Bearer {settings.rag_llm_api_key}"
    try:
        with httpx.Client(timeout=settings.rag_llm_timeout_seconds) as client:
            resp = client.post(url, json=payload, headers=headers)
        if resp.status_code >= 400:
            return None
        data = resp.json()
        content = (((data.get("choices") or [{}])[0].get("message") or {}).get("content") or "").strip()
        return content or None
    except Exception:  # noqa: BLE001
        return None


def _extractive_answer(hits: list[dict], en: bool) -> str:
    lines: list[str] = []
    lines.append(
        "Based on the most relevant sources in TunForwarder's knowledge base:"
        if en
        else "Dựa trên các nguồn tài liệu liên quan nhất trong kho tri thức TunForwarder:"
    )
    for i, hit in enumerate(hits[:3], start=1):
        entry = hit.get("_entry")
        if hit.get("kind") == "hs" and entry:
            desc = entry["description_en"] if en else entry["description_vi"]
            policy = entry["policy_en"] if en else entry["policy_vi"]
            lines.append(f"[{i}] HS {entry['code']} — {desc}. {policy}")
            required = [d["name_en"] if en else d["name_vi"] for d in entry["documents"] if d["required"]]
            conditional = [d["name_en"] if en else d["name_vi"] for d in entry["documents"] if not d["required"]]
            if en:
                lines.append(f"Required documents: {', '.join(required) or '—'}." + (f" Conditional: {', '.join(conditional)}." if conditional else ""))
            else:
                lines.append(f"Chứng từ bắt buộc: {', '.join(required) or '—'}." + (f" Khi cần: {', '.join(conditional)}." if conditional else ""))
        else:
            snippet = re.sub(r"\s+", " ", hit["text"]).strip()
            if len(snippet) > 420:
                snippet = snippet[:420].rsplit(" ", 1)[0] + "…"
            lines.append(f"[{i}] {hit['title']}: {snippet}")
    lines.append("")
    lines.append(
        "Note: extractive answer from TunForwarder's internal POC knowledge base — verify against the ECUS 2026 tariff and current regulations; a customs specialist must review before declaration."
        if en
        else "Lưu ý: câu trả lời trích xuất từ kho tri thức nội bộ (POC) — cần đối chiếu Biểu thuế XNK (ECUS) và quy định hiện hành; người có chuyên môn kiểm tra trước khi khai hải quan."
    )
    return "\n".join(lines)


def answer_question(question: str, top_k: int = 4, lang: str = "vi") -> dict:
    q = question.strip()
    en = lang == "en"
    explicit = explicit_hs_codes(q)
    if explicit and not any(_catalog_entry_for_digits(c) for c in explicit):
        def _fmt(d: str) -> str:
            return f"{d[:4]}.{d[4:6]}.{d[6:]}" if len(d) == 8 else f"{d[:4]}.{d[4:]}"

        codes = ", ".join(_fmt(c) for c in explicit)
        return {
            "question": q,
            "answer": (
                f"HS code(s) {codes} are not in TunForwarder's sample catalogue. Look up the Import-Export Tariff (ECUS) or current regulations for description, policy and required documents."
                if en
                else f"Mã HS {codes} chưa có trong danh mục mẫu của TunForwarder. Hãy tra cứu Biểu thuế XNK (ECUS) hoặc văn bản pháp luật hiện hành để xác định mô tả hàng hoá, chính sách và chứng từ."
            ),
            "citations": [],
            "mode": "extractive",
            "model": "",
            "note": "",
        }
    hits = _search_hits(q, top_k)
    if not hits:
        return {
            "question": q,
            "answer": (
                "No relevant information found in TunForwarder's knowledge base. Try rephrasing, or add documents to backend/knowledge/."
                if en
                else "Không tìm thấy thông tin phù hợp trong kho tri thức TunForwarder. Hãy thử diễn đạt lại hoặc bổ sung tài liệu vào backend/knowledge/."
            ),
            "citations": [],
            "mode": "extractive",
            "model": "",
            "note": "",
        }
    citations = [{k: hit[k] for k in ("id", "kind", "title", "source", "code", "score", "snippet")} for hit in hits]
    note = ""
    if _llm_configured():
        llm_answer = _call_llm(q, hits, lang)
        if llm_answer:
            return {"question": q, "answer": llm_answer, "citations": citations, "mode": "llm", "model": settings.rag_llm_model, "note": ""}
        note = (
            "LLM was unavailable — returned an extractive answer from the retrieved sources."
            if en
            else "LLM không phản hồi — đã trả lời bằng trích xuất từ các nguồn tìm được."
        )
    else:
        note = (
            "POC RAG: extractive answer from retrieved sources (no LLM configured)."
            if en
            else "POC RAG: trả lời trích xuất từ nguồn tìm được (chưa cấu hình LLM)."
        )
    return {"question": q, "answer": _extractive_answer(hits, en), "citations": citations, "mode": "extractive", "model": "", "note": note}


def index_stats() -> dict:
    index = _ensure_index()
    docs = [e["doc"] for e in index["entries"]]
    return {
        "documents": len(docs),
        "chunks": index["n"],
        "hs_codes": sum(1 for d in docs if d["kind"] == "hs"),
        "policy_docs": sum(1 for d in docs if d["kind"] == "policy"),
        "retrieval": "hybrid-bm25-vector",
        "embedding_provider": index.get("embedding_provider", _embedding_mode()),
        "embedding_dim": index.get("embedding_dim", _embedding_dim()),
        "vector_index": "in-memory-cosine",
        "llm_configured": _llm_configured(),
        "llm_model": settings.rag_llm_model if _llm_configured() else "",
    }
