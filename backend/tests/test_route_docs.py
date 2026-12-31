def test_route_document_suggestions_co_form_d_e(client, staff, admin):
    # Trung Quốc → Việt Nam: Form E (ACFTA)
    e = client.get("/route-document-suggestions", params={"originPortCode": "CNSHA", "destinationPortCode": "VNHPH"}, headers=staff)
    assert e.status_code == 200, e.text
    e_data = e.json()
    assert e_data["originCountry"] == "Trung Quốc" and e_data["destinationCountry"] == "Việt Nam"
    codes = {x["code"] for x in e_data["suggested"]}
    assert "CO_FORM_E" in codes and "CO_FORM_D" not in codes
    # ASEAN → ASEAN: Form D (ATIGA)
    d = client.get("/route-document-suggestions", params={"origin": "Việt Nam", "destination": "Singapore"}, headers=staff).json()
    codes_d = {x["code"] for x in d["suggested"]}
    assert "CO_FORM_D" in codes_d and "CO_FORM_E" not in codes_d
    # Việt Nam → Hoa Kỳ: generic FTA, không D/E
    us = client.get("/route-document-suggestions", params={"originPortCode": "VNHPH", "destinationPortCode": "USLAX"}, headers=staff).json()
    codes_us = {x["code"] for x in us["suggested"]}
    assert "CO_FORM_D" not in codes_us and "CO_FORM_E" not in codes_us and "CO_FTA" in codes_us
    # cùng quốc gia → nội địa, không C/O
    dom = client.get("/route-document-suggestions", params={"originPortCode": "VNHPH", "destinationPortCode": "VNSGN"}, headers=staff).json()
    assert all(x["code"] not in ("CO_FORM_D", "CO_FORM_E", "CO_FTA") for x in dom["suggested"])
    # shipment endpoint + scope
    assert client.get("/shipments/SHP-261204/document-suggestions", headers=staff).status_code == 200
    assert client.get("/shipments/DOM-KHONG/document-suggestions", headers=staff).status_code == 404
