def test_hs_catalog_requires_auth_and_lists_entries(client, staff):
    assert client.get("/hs-codes").status_code == 401
    r = client.get("/hs-codes", headers=staff)
    assert r.status_code == 200
    entries = r.json()
    assert len(entries) >= 12
    codes = {e["code"] for e in entries}
    assert {"8544.42.00", "6201.92.00", "9403.60.00", "5208.12.00", "8708.99.00"} <= codes
    for e in entries:
        assert e["found"] is True and e["descriptionVi"] and e["descriptionEn"]
        assert e["policyVi"] and e["policyEn"] and e["sourceUrl"] == "https://help.ecus.net.vn/BieuThueXNK/index.htm"
        assert len(e["documents"]) >= 5


def test_hs_lookup_seed_codes_and_formats(client, staff):
    r = client.get("/hs-codes/6201.92.00", headers=staff)
    assert r.status_code == 200
    body = r.json()
    assert body["code"] == "6201.92.00" and body["found"] is True
    assert "bông" in body["descriptionVi"].lower() and "cotton" in body["descriptionEn"].lower()
    assert "giấy phép" in body["policyVi"].lower() and "licence" in body["policyEn"].lower()
    docs = {d["code"]: d for d in body["documents"]}
    for code in ("commercial_invoice", "packing_list", "transport_doc", "customs_declaration", "certificate_of_origin"):
        assert code in docs
    assert docs["commercial_invoice"]["required"] is True
    assert docs["certificate_of_origin"]["required"] is False and "FTA" in docs["certificate_of_origin"]["noteEn"]
    # chấp nhận nhiều định dạng
    for raw in ("62019200", "6201 92 00", "620192", "6201.92"):
        rr = client.get(f"/hs-codes/{raw}", headers=staff)
        assert rr.status_code == 200 and rr.json()["code"] == "6201.92.00" and rr.json()["found"] is True, raw

    wood = client.get("/hs-codes/9403.60.00", headers=staff).json()
    wood_docs = {d["code"]: d for d in wood["documents"]}
    assert wood_docs["wood_origin"]["required"] is True and "gỗ" in wood["policyVi"].lower()
    license_cig = client.get("/hs-codes/2402.20.00", headers=staff).json()
    assert license_cig["found"] is True
    assert {d["code"]: d for d in license_cig["documents"]}["import_license"]["required"] is True
    assert "han chế" in license_cig["policyVi"].lower() or "hạn chế" in license_cig["policyVi"].lower()
    toys = client.get("/hs-codes/9503.00.00", headers=staff).json()
    assert {d["code"]: d for d in toys["documents"]}["conformity"]["required"] is True


def test_hs_lookup_unknown_and_invalid(client, staff):
    unknown = client.get("/hs-codes/9999.99.99", headers=staff)
    assert unknown.status_code == 200
    body = unknown.json()
    assert body["found"] is False and body["code"] == "9999.99.99"
    assert "Chưa có dữ liệu chi tiết" in body["policyVi"] and "No detailed data" in body["policyEn"]
    assert len(body["documents"]) >= 5
    assert any(d["code"] == "customs_declaration" and d["required"] for d in body["documents"])

    for bad in ("ABC", "12345", "123456789", "6201.92.0X", "6201920"):
        r = client.get(f"/hs-codes/{bad}", headers=staff)
        assert r.status_code == 422, bad
        assert "Mã HS phải gồm 6–8 chữ số" in r.json()["detail"]


def test_hs_docs_bilingual_fields_for_all_entries(client, staff):
    entries = client.get("/hs-codes", headers=staff).json()
    for e in entries:
        for d in e["documents"]:
            assert d["nameVi"] and d["nameEn"] and d["code"]
            assert isinstance(d["required"], bool)
            if not d["required"]:
                assert d["noteVi"] and d["noteEn"], (e["code"], d["code"])
