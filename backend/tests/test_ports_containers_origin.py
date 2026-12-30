def _payload(**over):
    data = {
        "opsId": "ops-export", "customer": "Khách Cảng & Container", "route": "Hải Phòng → Los Angeles",
        "mode": "FCL", "containers": [{"type": "40HC", "quantity": 2}, {"type": "20DC", "quantity": 1}],
        "service": "FCL", "incoterm": "DAP",
        "origin": "", "destination": "Los Angeles", "originPortCode": "VNHPH", "destinationPortCode": "",
        "contactId": "ct-001",
        "etd": "20/12/2026", "eta": "20/01/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng test", "hsCode": "8544.42.00", "cartons": 2, "grossKg": 100, "cbm": 2,
        "note": "ports/container test", "stage": "new",
    }
    data.update(over)
    return data


def test_ports_seed_and_manual_create(client, admin, staff):
    ports = client.get("/ports", headers=staff)
    assert ports.status_code == 401 or ports.status_code == 200
    # staff authenticated
    p = client.get("/ports", headers=staff)
    assert p.status_code == 200
    data = p.json()
    assert len(data) >= 20
    codes = {x["code"] for x in data}
    assert {"VNHPH", "VNSGN", "USLAX", "SGSIN"} <= codes
    assert client.post("/ports", json={"code": "VNZZZ", "name": "Cảng Test"}, headers=staff).status_code == 403
    created = client.post("/ports", json={"code": "vnzzz", "name": "Cảng Test", "country": "Việt Nam", "type": "sea", "aliases": ["ZZZ"]}, headers=admin)
    assert created.status_code == 201, created.text
    assert created.json()["code"] == "VNZZZ" and created.json()["active"] is True
    assert client.post("/ports", json={"code": "VNZZZ", "name": "Trùng"}, headers=admin).status_code == 409
    assert client.post("/ports", json={"code": "A!", "name": "Bad"}, headers=admin).status_code == 422


def test_shipment_origin_destination_containers_service_incoterm_contact(client, admin, staff):
    # Tạo FCL: cảng đi lấy tên từ danh mục, route tự sinh; container có cấu trúc
    r = client.post("/shipments", json=_payload(), headers=staff)
    assert r.status_code == 201, r.text
    s = r.json()
    sid = s["id"]
    assert s["mode"] == "FCL" and s["containers"] == [{"type": "40HC", "quantity": 2}, {"type": "20DC", "quantity": 1}]
    assert s["modeSummary"] == "2×40HC + 1×20DC"
    assert s["origin"] == "Cảng Hải Phòng" and s["destination"] == "Los Angeles"
    assert s["route"] == "Cảng Hải Phòng → Los Angeles"
    assert s["originPortCode"] == "VNHPH" and s["contactId"] == "ct-001"
    assert s["service"] == "FCL" and s["incoterm"] == "DAP"
    # Update tuyến/điểm đến: route tự cập nhật
    up = client.patch(f"/shipments/{sid}", json={"destination": "Long Beach", "destinationPortCode": "USLGB"}, headers=staff)
    assert up.status_code == 200, up.text
    assert up.json()["destination"] == "Long Beach" and up.json()["destinationPortCode"] == "USLGB"
    assert up.json()["route"] == "Cảng Hải Phòng → Long Beach"
    # LCL: bỏ container; modeSummary dạng LCL
    lcl = client.post("/shipments", json=_payload(mode="LCL", containers=[], service="LCL", incoterm="N/A", origin="Kho Bắc Ninh", originPortCode="", destination="Hải Phòng", destinationPortCode="", contactId="", cbm=12.5), headers=staff)
    assert lcl.status_code == 201, lcl.text
    ls = lcl.json()
    assert ls["mode"] == "LCL" and ls["containers"] == [] and ls["modeSummary"] == "LCL 12.5 CBM"
    assert ls["service"] == "LCL" and ls["incoterm"] == "N/A"
    # Validation: FCL thiếu container; container lạ; dịch vụ/incoterm/cảng/contact sai
    assert client.post("/shipments", json=_payload(mode="FCL", containers=[]), headers=staff).status_code == 422
    assert client.post("/shipments", json=_payload(containers=[{"type": "99XX", "quantity": 1}]), headers=staff).status_code == 422
    assert client.post("/shipments", json=_payload(service="Dịch vụ lạ"), headers=staff).status_code == 422
    assert client.post("/shipments", json=_payload(incoterm="XYZ"), headers=staff).status_code == 422
    assert client.post("/shipments", json=_payload(originPortCode="KXXX"), headers=staff).status_code == 422
    assert client.post("/shipments", json=_payload(contactId="ct-khong-co"), headers=staff).status_code == 422
    # legacy mode/service vẫn được chuẩn hóa
    legacy = client.post("/shipments", json=_payload(mode="FCL 1×40'HC", containers=[], service="FCL export", origin="", originPortCode="VNHPH", destination="Los Angeles"), headers=staff)
    assert legacy.status_code == 201, legacy.text
    lg = legacy.json()
    assert lg["mode"] == "FCL" and lg["containers"] == [{"type": "40HC", "quantity": 1}] and lg["service"] == "FCL"
    for x in (s, ls, lg):
        assert client.delete(f"/shipments/{x['id']}", headers=admin).status_code == 204
