def _shipment_payload():
    return {
        "opsId": "ops-export", "customer": "Khách Hãng Tàu", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL 1×40'HC", "service": "FCL export", "incoterm": "FOB",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng test", "hsCode": "8544.42.00", "cartons": 1, "grossKg": 100, "cbm": 1,
        "note": "carrier test", "stage": "new",
    }


def test_carrier_seed_list_and_manual_create(client, admin, staff):
    listed = client.get("/carriers", headers=staff)
    assert listed.status_code == 200
    carriers = listed.json()
    assert len(carriers) == 13
    codes = {c["code"] for c in carriers}
    assert {"MAEU", "MSCU", "ONEY", "HLCU", "EGLV", "YMLU", "HMMU"} <= codes

    created = client.post(
        "/carriers",
        json={"code": " newline ", "name": "Newline Shipping VN", "category": "Hãng tàu Quốc tế (Sea FCL)", "routes": "Hải Phòng → US"},
        headers=staff,
    )
    assert created.status_code == 201, created.text
    c = created.json()
    assert c["code"] == "NEWLINE" and c["name"] == "Newline Shipping VN" and c["statusText"] == "Thủ công"
    assert c["aiScore"] == 0 and c["id"].startswith("car-")
    # trùng mã không phân biệt hoa thường
    dup = client.post("/carriers", json={"code": "newline", "name": "Trùng"}, headers=staff)
    assert dup.status_code == 409 and "đã tồn tại" in dup.json()["detail"]
    # mã/tên không hợp lệ
    assert client.post("/carriers", json={"code": "A!", "name": "Bad"}, headers=staff).status_code == 422
    assert client.post("/carriers", json={"code": "ABC", "name": "X"}, headers=staff).status_code == 422
    # list có thêm mã thủ công
    after = client.get("/carriers", headers=admin).json()
    assert len(after) == 14 and any(x["code"] == "NEWLINE" for x in after)

    # lô mới nhận carrier thủ công từ form
    r = client.post("/shipments", json={**_shipment_payload(), "carrier": "NEWLINE"}, headers=staff)
    assert r.status_code == 201, r.text
    ship = r.json()
    assert ship["carrier"] == "NEWLINE"
    assert client.delete(f"/shipments/{ship['id']}", headers=admin).status_code == 204
