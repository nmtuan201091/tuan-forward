import pytest

from app import rag
from app.config import settings


@pytest.fixture(autouse=True)
def _reset_rag(monkeypatch):
    rag.reset_index()
    monkeypatch.setattr(settings, "rag_llm_base_url", "")
    monkeypatch.setattr(settings, "rag_llm_model", "")
    monkeypatch.setattr(settings, "rag_llm_api_key", "")
    yield
    rag.reset_index()


def test_rag_endpoints_require_auth(client, staff):
    assert client.post("/knowledge/ask", json={"question": "áo jacket cần gì"}).status_code == 401
    assert client.get("/knowledge/search", params={"q": "gỗ"}).status_code == 401
    assert client.get("/knowledge/stats").status_code == 401
    assert client.post("/knowledge/reindex", headers=staff).status_code == 403
    stats = client.get("/knowledge/stats", headers=staff)
    assert stats.status_code == 200
    body = stats.json()
    assert body["hsCodes"] >= 12 and body["policyDocs"] >= 3 and body["chunks"] >= 15
    assert body["retrieval"] == "hybrid-bm25-vector" and body["llmConfigured"] is False
    assert body["embeddingProvider"] in ("hash", "openai")
    assert body["embeddingDim"] >= 16
    assert body["vectorIndex"] == "in-memory-cosine"


def test_rag_search_vietnamese_and_english_and_no_diacritics(client, staff):
    r = client.get("/knowledge/search", params={"q": "áo jacket nam bằng bông"}, headers=staff)
    assert r.status_code == 200
    hits = r.json()
    assert hits and hits[0]["code"] == "6201.92.00"
    assert "snippet" in hits[0] and "text" not in hits[0]

    # không dấu vẫn tìm được (fold dấu)
    r2 = client.get("/knowledge/search", params={"q": "chung tu hai quan"}, headers=staff)
    assert r2.status_code == 200 and len(r2.json()) >= 1

    # tiếng Anh
    r3 = client.get("/knowledge/search", params={"q": "children toys conformity documents"}, headers=staff)
    assert r3.status_code == 200 and any(h["code"] == "9503.00.00" for h in r3.json())

    # mã HS chính xác được boost lên đầu
    r4 = client.get("/knowledge/search", params={"q": "6201.92.00 cần chứng từ gì"}, headers=staff)
    assert r4.json()[0]["code"] == "6201.92.00"

    # query không liên quan → rỗng
    r5 = client.get("/knowledge/search", params={"q": "zzzxxyy qqqq wwww"}, headers=staff)
    assert r5.status_code == 200 and r5.json() == []
    assert client.get("/knowledge/search", params={"q": "x", "limit": 99}, headers=staff).status_code == 422


def test_rag_ask_vietnamese_extractive_with_citations(client, staff):
    r = client.post("/knowledge/ask", json={"question": "Áo jacket nam bằng bông cần chứng từ gì?"}, headers=staff)
    assert r.status_code == 200
    body = r.json()
    assert body["mode"] == "extractive" and body["model"] == ""
    assert "POC RAG" in body["note"] and "chưa cấu hình LLM" in body["note"]
    assert body["citations"] and body["citations"][0]["code"] == "6201.92.00"
    assert body["citations"][0]["kind"] == "hs" and body["citations"][0]["source"].startswith("hs_catalog.py")
    assert "6201.92.00" in body["answer"] and "Giấy chứng nhận xuất xứ (C/O)" in body["answer"]
    assert "Chứng từ bắt buộc:" in body["answer"] and "Lưu ý:" in body["answer"]
    assert "[1]" in body["answer"]


def test_rag_ask_english_and_policy_documents(client, staff):
    r = client.post(
        "/knowledge/ask",
        json={"question": "What documents are required to import children's toys?", "lang": "en", "topK": 3},
        headers=staff,
    )
    assert r.status_code == 200
    body = r.json()
    assert "Based on the most relevant sources" in body["answer"]
    assert "9503.00.00" in body["answer"] or "toys" in body["answer"].lower()
    assert any(c["code"] == "9503.00.00" for c in body["citations"])

    r2 = client.post("/knowledge/ask", json={"question": "hàng gỗ xuất khẩu cần hồ sơ gì?"}, headers=staff)
    body2 = r2.json()
    assert any(c["kind"] == "hs" and c["code"] in ("4407.10.00", "9403.60.00") for c in body2["citations"])
    assert any(c["kind"] == "policy" for c in body2["citations"])
    assert "nguồn gốc gỗ" in body2["answer"].lower()


def test_rag_ask_unknown_and_validation(client, staff):
    r = client.post("/knowledge/ask", json={"question": "zzzz qqqq xxxx"}, headers=staff)
    assert r.status_code == 200
    body = r.json()
    assert body["citations"] == [] and "Không tìm thấy thông tin phù hợp" in body["answer"]
    assert client.post("/knowledge/ask", json={"question": " "}, headers=staff).status_code == 422
    assert client.post("/knowledge/ask", json={"question": "a" * 501}, headers=staff).status_code == 422
    assert client.post("/knowledge/ask", json={"question": "áo", "topK": 99}, headers=staff).status_code == 422
    assert client.post("/knowledge/ask", json={"question": "áo", "lang": "fr"}, headers=staff).status_code == 422


def test_rag_llm_path_and_fallback(client, staff, monkeypatch):
    monkeypatch.setattr(settings, "rag_llm_base_url", "http://llm.test/v1")
    monkeypatch.setattr(settings, "rag_llm_model", "qwen2.5:3b")
    monkeypatch.setattr(rag, "_call_llm", lambda question, hits, lang: "Trả lời từ LLM [1]: cần C/O nếu hưởng ưu đãi.")
    r = client.post("/knowledge/ask", json={"question": "áo jacket nam cần chứng từ gì?"}, headers=staff)
    assert r.status_code == 200
    body = r.json()
    assert body["mode"] == "llm" and body["model"] == "qwen2.5:3b"
    assert body["answer"].startswith("Trả lời từ LLM") and body["citations"] and body["note"] == ""

    # LLM lỗi → fallback trích xuất + ghi chú
    monkeypatch.setattr(rag, "_call_llm", lambda question, hits, lang: None)
    r2 = client.post("/knowledge/ask", json={"question": "áo jacket nam cần chứng từ gì?"}, headers=staff)
    body2 = r2.json()
    assert body2["mode"] == "extractive" and "LLM không phản hồi" in body2["note"]
    assert "6201.92.00" in body2["answer"] and body2["citations"]


def test_rag_reindex_admin(client, admin, staff):
    assert client.post("/knowledge/reindex", headers=staff).status_code == 403
    r = client.post("/knowledge/reindex", headers=admin)
    assert r.status_code == 200 and r.json()["chunks"] >= 15


def test_rag_tokenizer_and_chunk():
    toks = rag.tokenize("Chứng từ hải quan — C/O Form E!")
    assert "chung" in toks and "tu" in toks and "hai" in toks and "quan" in toks
    chunks = rag._chunk_text("đoạn một " * 300)
    assert len(chunks) > 1 and all(len(c) <= 820 for c in chunks)


def test_rag_explicit_unknown_hs_does_not_return_unrelated(client, staff):
    r = client.post("/knowledge/ask", json={"question": "Mã 9999.99.99 cần chứng từ gì?"}, headers=staff)
    assert r.status_code == 200
    body = r.json()
    assert body["citations"] == []
    assert "9999.99.99" in body["answer"] and "chưa có trong danh mục" in body["answer"]
    assert client.get("/knowledge/search", params={"q": "9999.99.99"}, headers=staff).json() == []
    r2 = client.post("/knowledge/ask", json={"question": "What documents for HS 9999.99.99?", "lang": "en"}, headers=staff)
    b2 = r2.json()
    assert b2["citations"] == [] and "not in TunForwarder" in b2["answer"]
    # Mã có trong danh mục vẫn trả lời bình thường
    r3 = client.post("/knowledge/ask", json={"question": "6201.92.00 cần chứng từ gì?"}, headers=staff)
    assert r3.json()["citations"] and r3.json()["citations"][0]["code"] == "6201.92.00"
