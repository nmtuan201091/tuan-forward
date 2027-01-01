def _ship(client, staff):
    payload = {
        "opsId": "ops-export", "customer": "Khách OCR", "route": "Hải Phòng → Los Angeles", "mode": "FCL",
        "containers": [{"type": "40HC", "quantity": 1}], "service": "FCL", "incoterm": "FOB", "origin": "Hải Phòng",
        "destination": "Los Angeles", "etd": "20/01/2027", "eta": "20/02/2027", "owner": "Nguyễn Thu Hà",
        "cargo": "Hàng OCR", "hsCode": "", "cartons": 1, "grossKg": 0, "cbm": 0, "stage": "new",
    }
    r = client.post("/shipments", json=payload, headers=staff)
    assert r.status_code == 201, r.text
    return r.json()["id"]


def test_ocr_approve_fields_apply_to_shipment(client, admin, staff):
    sid = _ship(client, staff)
    up = client.post(f"/shipments/{sid}/documents", files={"file": ("inv.txt", b"Invoice No: INV-OCR-1\nTotal Value: 1234\nHS Code: 8544.42.00", "text/plain")}, data={"category": "invoice"}, headers=staff)
    assert up.status_code == 201, up.text
    doc = up.json()
    assert doc["ocrStatus"] == "done"
    fields = [
        {"label": "Invoice No", "value": "INV-OCR-1", "confidence": 0.9},
        {"label": "Total", "value": "1,234", "confidence": 0.8},
        {"label": "HS Code", "value": "8544.42.00", "confidence": 0.9},
        {"label": "Gross Weight", "value": "12.5 kg", "confidence": 0.7},
        {"label": "Description", "value": "Dây cáp điện", "confidence": 0.7},
    ]
    approved = client.post(f"/shipments/{sid}/documents/{doc['id']}/approve-ocr", json={"fields": fields, "applyToShipment": True, "note": "Đã kiểm tra"}, headers=staff)
    assert approved.status_code == 200, approved.text
    d = approved.json()
    assert d["ocrApproved"] is True and d["ocrApprovedBy"] and len(d["ocrApprovedFields"]) == 5
    ship = client.get(f"/shipments/{sid}", headers=staff).json()
    assert ship["invoiceNo"] == "INV-OCR-1" and ship["invoiceAmount"] == 1234
    assert ship["hsCode"] == "8544.42.00" and ship["grossKg"] == 12.5 and ship["cargo"] == "Dây cáp điện"
    # nhân viên không có quyền với lô ngoài scope
    assert client.post("/shipments/SHP-261202/documents/khong-co/approve-ocr", json={"fields": fields}, headers=staff).status_code in (403, 404)
    assert client.delete(f"/shipments/{sid}", headers=admin).status_code == 204
