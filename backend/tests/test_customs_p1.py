def test_hs_tax_landed_and_rule_engine(client, staff):
    tax = client.get("/hs-codes/8544.42.00/tax", headers=staff)
    assert tax.status_code == 200 and tax.json()["mfn"] == 10 and tax.json()["acfta"] == 0
    # MFN vs Form E (ACFTA): CIF 1,000,000 VND, duty 10% -> 100k; VAT 10% on 1,100,000 -> 110k; total 1,210,000
    mfn = client.post("/customs/landed-tax", json={"hsCode": "8544.42.00", "customsValueVnd": 1000000, "origin": "China", "destination": "Việt Nam"}, headers=staff)
    assert mfn.status_code == 200, mfn.text
    d = mfn.json()
    assert d["dutyRate"] == 10 and d["importDutyVnd"] == 100000 and d["vatVnd"] == 110000 and d["totalLandedVnd"] == 1210000
    e = client.post("/customs/landed-tax", json={"hsCode": "8544.42.00", "customsValueVnd": 1000000, "origin": "China", "destination": "Việt Nam", "coForm": "E"}, headers=staff).json()
    assert e["dutyRate"] == 0 and e["vatVnd"] == 100000 and e["totalLandedVnd"] == 1100000
    # Rule engine: toys require conformity; missing docs => warning/high risk
    comp = client.post("/customs/compliance-check", json={"hsCode": "9503.00.00", "productName": "Đồ chơi trẻ em", "providedDocuments": []}, headers=staff)
    assert comp.status_code == 200 and comp.json()["riskLevel"] == "high" and comp.json()["missingDocuments"] and comp.json()["warnings"]
    ok = client.post("/customs/compliance-check", json={"hsCode": "9503.00.00", "productName": "Đồ chơi", "providedDocuments": ["commercial_invoice", "packing_list", "transport_doc", "customs_declaration", "certificate_of_origin", "conformity"]}, headers=staff).json()
    assert ok["riskLevel"] == "high" and ok["missingDocuments"] == []
    assert client.get("/hs-codes/abc/tax", headers=staff).status_code == 422
    assert client.post("/customs/landed-tax", json={"hsCode": "xx", "customsValueVnd": 1}, headers=staff).status_code == 422


def test_ai_extract_invoice_local(client, staff):
    text = "Invoice No: INV-123\nInvoice Date: 01/01/2027\nSeller: ABC Co\nBuyer: XYZ Ltd\nTotal: 12,500 USD\nGross Weight: 1,200 kg\nHS Code: 8544.42.00"
    r = client.post("/ai/extract-invoice", json={"text": text}, headers=staff)
    assert r.status_code == 200
    fields = {f["label"]: f["value"] for f in r.json()["fields"]}
    assert fields["Invoice No"] == "INV-123" and fields["HS Code"] == "8544.42.00" and "1,200" in fields["Gross Weight"]
    assert r.json()["warning"]


def test_ai_parse_inquiry_local(client, staff):
    text = "Công ty: ABC Trading\nContact: Nguyễn Lan\nEmail: lan@example.com\nPhone: 0909 123 456\nFrom: Việt Nam To: Trung Quốc\nMode: FCL\nIncoterm: FOB\nCargo: Dây cáp điện\n1000 kg, 2 CBM"
    r = client.post("/ai/parse-inquiry", json={"text": text}, headers=staff)
    assert r.status_code == 200, r.text
    fields = r.json()["fields"]
    assert fields["company"] == "ABC Trading" and fields["email"] == "lan@example.com"
    assert fields["origin"] == "Việt Nam" and fields["destination"] == "Trung Quốc"
    assert fields["mode"] == "FCL" and fields["incoterm"] == "FOB" and fields["grossWeight"] == 1000 and fields["cbm"] == 2
    assert r.json()["warnings"] == []


def test_customs_rule_engine_co_eligibility_and_trade_remedies(client, staff):
    # Form E cho Trung Quốc -> Việt Nam hợp lệ; Form D không hợp lệ -> fallback MFN
    e = client.post("/customs/landed-tax", json={"hsCode": "8544.42.00", "customsValueVnd": 1000000, "origin": "Trung Quốc", "destination": "Việt Nam", "coForm": "E", "originCriteria": "RVC40"}, headers=staff).json()
    assert e["coValid"] is True and e["dutyRate"] == 0 and e["ftaApplied"] == "acfta"
    bad = client.post("/customs/landed-tax", json={"hsCode": "8544.42.00", "customsValueVnd": 1000000, "origin": "Trung Quốc", "destination": "Việt Nam", "coForm": "D"}, headers=staff).json()
    assert bad["coValid"] is False and bad["dutyRate"] == 10 and bad["warnings"]
    # AD + safeguard + VAT
    ad = client.post("/customs/landed-tax", json={"hsCode": "8544.42.00", "customsValueVnd": 1000000, "origin": "Trung Quốc", "destination": "Việt Nam", "coForm": "E", "originCriteria": "RVC40", "adRate": 5, "safeguardRate": 2}, headers=staff).json()
    assert ad["coValid"] is True and ad["adDutyVnd"] == 50000 and ad["safeguardDutyVnd"] == 20000
    assert ad["vatVnd"] == 107000 and ad["totalLandedVnd"] == 1177000
    el = client.post("/customs/co-eligibility", json={"origin": "Việt Nam", "destination": "Singapore", "coForm": "D", "originCriteria": "RVC40"}, headers=staff).json()
    assert el["valid"] is True and "D" in el["suggestedForms"] and el["reason"]
    assert client.post("/customs/co-eligibility", json={"origin": "Việt Nam", "destination": "Hoa Kỳ", "coForm": "E"}, headers=staff).json()["valid"] is False


def test_hs_catalog_import_admin_and_lookup(client, admin, staff, monkeypatch, tmp_path):
    from app.config import settings
    path = tmp_path / "ecus_hs.json"
    monkeypatch.setattr(settings, "rag_ecus_file", str(path))
    csv_data = "code,description_vi,description_en\n9999.99.00,Mã HS nhập thử,Imported HS test\n"
    assert client.post("/hs-codes/import", files={"file": ("ecus.csv", csv_data, "text/csv")}, headers=staff).status_code == 403
    res = client.post("/hs-codes/import", files={"file": ("ecus.csv", csv_data, "text/csv")}, headers=admin)
    assert res.status_code == 200, res.text
    assert res.json()["imported"] == 1 and res.json()["total"] >= 1
    assert path.exists()
    got = client.get("/hs-codes/9999.99.00", headers=staff)
    assert got.status_code == 200 and got.json()["found"] is True
    assert client.post("/hs-codes/import", files={"file": ("bad.csv", "abc\n", "text/csv")}, headers=admin).status_code == 422
