import httpx
import pytest

from app import tracking
from app.config import settings

SANDBOX_PAYLOAD = {
    "success": True,
    "mode": "sandbox",
    "note": "Sandbox data. Get a free API key for live tracking → /developer",
    "source": "synthetic",
    "cached": False,
    "carrier": {"sealine": "MAEU", "provided": True},
    "data": {
        "reference_number": "MRSU6859427",
        "shipment_type": "Container",
        "sealine": "MAEU",
        "sealine_name": "Maersk",
        "status": "IN_TRANSIT",
        "origin": "Port of Long Beach, United States",
        "destination": "Port of Mersin, Turkey",
        "number_of_containers": 1,
        "eta": "2027-01-23 07:00:00",
        "ata": None,
        "total_days": 33,
        "remaining_days": 27,
        "is_active": True,
        "is_delayed": False,
        "last_synced_at": "2026-12-27 03:34:30",
        "containers_table": [
            {
                "container_number": "MRSU6859427",
                "iso_code": "45G1",
                "size_type": "40HC",
                "container_description": "40ft High Cube General Purpose",
                "status": "IN_TRANSIT",
            }
        ],
        "locations_table": [
            {"location": "Port of Long Beach", "country": "United States", "locode": "USLGB", "lat": "33.755", "lng": "-118.216"},
            {"location": "Port of Mersin", "country": "Turkey", "locode": "TRMER", "lat": "36.8", "lng": "34.63"},
        ],
        "voyage_plan_table": [
            {"port": "Port of Long Beach", "locode": "USLGB", "vessel": "ONE APUS", "atd": "2026-10-30 13:04:30", "leg": "prepol"},
            {"port": "Port of Mersin", "locode": "TRMER", "vessel": "ONE APUS", "atd": "2026-12-26 23:04:30", "leg": "pod"},
        ],
    },
}

LIVE_PAYLOAD = {
    "success": True,
    "cached": False,
    "carrier": {"sealine": "MAEU", "provided": True},
    "warnings": ["FREE_TIME_NOTE"],
    "data": {
        "reference_number": "MRSU6859427",
        "shipment_type": "Container",
        "sealine": "MAEU",
        "sealine_name": "Maersk",
        "status": "IN_TRANSIT",
        "origin": "Guarujá, Brazil",
        "destination": "Rotterdam, Netherlands",
        "eta": "2027-01-23 07:00:00",
        "ata": None,
        "total_days": 33,
        "remaining_days": 27,
        "is_active": True,
        "is_delayed": False,
        "last_synced_at": "2026-12-27 03:34:30",
        "containers_table": [{"container_number": "MRSU6859427", "iso_code": "45G1", "size_type": "40HC", "status": "IN_TRANSIT"}],
        "locations_table": [{"location": "Port of Santos", "country": "Brazil", "locode": "BRSSZ", "lat": "-23.96", "lng": "-46.33"}],
        "voyage_plan_table": [{"port": "Port of Santos", "locode": "BRSSZ", "vessel": "MAERSK SAMPLE", "voyage": "001E", "atd": "2026-12-27 03:34:30", "leg": "pol"}],
    },
}


class FakeResponse:
    def __init__(self, status_code=200, payload=None, headers=None, json_error=False):
        self.status_code = status_code
        self._payload = payload
        self.headers = headers or {}
        self._json_error = json_error

    def json(self):
        if self._json_error:
            raise ValueError("not json")
        return self._payload


class FakeClient:
    calls: list[dict] = []
    response: FakeResponse | None = None
    error: Exception | None = None

    def __init__(self, *args, **kwargs):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def get(self, url, params=None, headers=None):
        FakeClient.calls.append({"url": url, "params": params, "headers": headers or {}})
        if FakeClient.error is not None:
            raise FakeClient.error
        assert FakeClient.response is not None
        return FakeClient.response


@pytest.fixture
def fake_http(monkeypatch):
    FakeClient.calls = []
    FakeClient.response = None
    FakeClient.error = None
    monkeypatch.setattr(tracking.httpx, "Client", FakeClient)
    monkeypatch.setattr(settings, "traqo_base_url", "https://traqo.test/api/v1")
    monkeypatch.setattr(settings, "traqo_cache_ttl_seconds", 600)
    tracking.reset_cache()
    return FakeClient


def test_tracking_sandbox_without_key(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "")
    monkeypatch.setattr(settings, "traqo_use_sandbox", False)
    fake_http.response = FakeResponse(200, SANDBOX_PAYLOAD)
    r = client.get("/tracking/containers/mrsu6859427?sealine=maeu", headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["containerNumber"] == "MRSU6859427" and body["sealine"] == "MAEU" and body["sealineName"] == "Maersk"
    assert body["status"] == "IN_TRANSIT" and body["origin"] == "Port of Long Beach, United States"
    assert body["destination"] == "Port of Mersin, Turkey" and body["eta"] == "2027-01-23 07:00:00" and body["ata"] == ""
    assert body["totalDays"] == 33 and body["remainingDays"] == 27
    assert body["isActive"] is True and body["isDelayed"] is False
    assert body["mode"] == "sandbox" and body["source"] == "traqo" and body["cached"] is False
    assert "Sandbox data" in body["note"]
    assert body["containers"][0]["containerNumber"] == "MRSU6859427" and body["containers"][0]["sizeType"] == "40HC"
    assert len(body["locations"]) == 2 and body["locations"][0]["locode"] == "USLGB" and body["locations"][0]["lat"] == 33.755
    assert len(body["voyagePlan"]) == 2 and body["voyagePlan"][0]["vessel"] == "ONE APUS"
    call = fake_http.calls[0]
    assert call["url"] == "https://traqo.test/api/v1/sandbox/container/MRSU6859427"
    assert call["params"] == {"sealine": "MAEU"}
    assert "Authorization" not in call["headers"]


def test_tracking_live_with_key_and_cache(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "secret-key")
    monkeypatch.setattr(settings, "traqo_use_sandbox", False)
    fake_http.response = FakeResponse(200, LIVE_PAYLOAD)
    first = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert first.status_code == 200, first.text
    body = first.json()
    assert body["mode"] == "live" and body["source"] == "traqo" and body["cached"] is False
    assert body["origin"] == "Guarujá, Brazil" and body["destination"] == "Rotterdam, Netherlands"
    assert "Cảnh báo: FREE_TIME_NOTE" in body["note"]
    call = fake_http.calls[0]
    assert call["url"] == "https://traqo.test/api/v1/container/MRSU6859427"
    assert call["headers"]["Authorization"] == "Bearer secret-key"
    # gọi lần 2 → lấy từ cache, không gọi upstream
    second = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert second.status_code == 200 and second.json()["cached"] is True
    assert len(fake_http.calls) == 1


def test_tracking_validation_and_auth(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "")
    fake_http.response = FakeResponse(200, SANDBOX_PAYLOAD)
    assert client.get("/tracking/containers/MRSU6859427").status_code == 401
    bad_container = client.get("/tracking/containers/ABC?sealine=MAEU", headers=staff)
    assert bad_container.status_code == 422 and "ISO 6346" in bad_container.json()["detail"]
    bad_sealine = client.get("/tracking/containers/MRSU6859427?sealine=MA", headers=staff)
    assert bad_sealine.status_code == 422 and "sealine/SCAC" in bad_sealine.json()["detail"]
    no_sealine = client.get("/tracking/containers/MRSU6859427", headers=staff)
    assert no_sealine.status_code == 200 and no_sealine.json()["sealine"] == "MAEU"
    assert fake_http.calls[-1]["params"] is None


@pytest.mark.parametrize(
    "status_code,expected,detail_part,retry_after",
    [
        (404, 404, "Không tìm thấy container", None),
        (402, 402, "hết slot/chu kỳ", None),
        (429, 429, "giới hạn tốc độ", "30"),
        (401, 502, "TRAQO_API_KEY", None),
        (403, 502, "TRAQO_API_KEY", None),
        (500, 502, "HTTP 500", None),
    ],
)
def test_tracking_upstream_errors(fake_http, monkeypatch, staff, client, status_code, expected, detail_part, retry_after):
    monkeypatch.setattr(settings, "traqo_api_key", "secret-key")
    monkeypatch.setattr(settings, "traqo_use_sandbox", False)
    fake_http.response = FakeResponse(status_code, {"success": False, "message": "err"}, headers={"Retry-After": "30"} if retry_after else None)
    tracking.reset_cache()
    r = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert r.status_code == expected, r.text
    assert detail_part in r.json()["detail"]
    if retry_after:
        assert r.headers.get("retry-after") == retry_after


def test_tracking_live_network_error_and_bad_json(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "secret-key")
    monkeypatch.setattr(settings, "traqo_use_sandbox", False)
    fake_http.error = httpx.ConnectError("boom")
    r = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert r.status_code == 502 and "Không kết nối được Traqo API" in r.json()["detail"]

    fake_http.error = None
    monkeypatch.setattr(settings, "traqo_cache_ttl_seconds", 0)
    fake_http.response = FakeResponse(200, json_error=True)
    r2 = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert r2.status_code == 502 and "JSON" in r2.json()["detail"]

    fake_http.response = FakeResponse(200, {"success": False, "message": "bad ref"})
    r3 = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert r3.status_code == 502 and "bad ref" in r3.json()["detail"]


def test_tracking_sandbox_fallback_when_network_error(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "")
    monkeypatch.setattr(settings, "traqo_use_sandbox", False)
    fake_http.error = httpx.ConnectError("offline")
    r = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["mode"] == "offline" and body["source"] == "local-demo"
    assert body["containerNumber"] == "MRSU6859427" and body["sealineName"] == "Maersk"
    assert "mô phỏng cục bộ" in body["note"] and body["status"] == "IN_TRANSIT"
    assert len(body["locations"]) == 3 and len(body["voyagePlan"]) == 3 and body["containers"][0]["containerNumber"] == "MRSU6859427"
    # sandbox 503 cũng fallback offline
    fake_http.error = None
    fake_http.response = FakeResponse(503, {"error": "upstream"})
    r2 = client.get("/tracking/containers/MSCU1234566?sealine=MSCU", headers=staff)
    assert r2.status_code == 200 and r2.json()["mode"] == "offline" and r2.json()["sealineName"] == "MSC"


def test_tracking_force_sandbox_even_with_key(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "secret-key")
    monkeypatch.setattr(settings, "traqo_use_sandbox", True)
    payload = {**SANDBOX_PAYLOAD}
    fake_http.response = FakeResponse(200, payload)
    r = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert r.status_code == 200 and r.json()["mode"] == "sandbox"
    call = fake_http.calls[0]
    assert "/sandbox/container/MRSU6859427" in call["url"]


def test_tracking_iso6346_check_digit_and_production_no_demo(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "")
    # check digit sai → 422
    bad = client.get("/tracking/containers/MRSU6859428", headers=staff)
    assert bad.status_code == 422 and "ISO 6346" in bad.json()["detail"]
    # production thiếu key: không tự fallback sandbox/offline
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "traqo_use_sandbox", False)
    tracking.reset_cache()
    try:
        prod = client.get("/tracking/containers/MRSU6859427", headers=staff)
        assert prod.status_code == 503 and "TRAQO_API_KEY" in prod.json()["detail"]
        assert fake_http.calls == []
    finally:
        monkeypatch.setattr(settings, "app_env", "development")


def test_tracking_atd_not_fabricated_from_date(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "")
    monkeypatch.setattr(settings, "traqo_cache_ttl_seconds", 600)
    tracking.reset_cache()
    payload = {"success": True, "data": {**SANDBOX_PAYLOAD["data"], "voyage_plan_table": [
        {"port": "Port of Hai Phong", "locode": "VNHPH", "vessel": "V", "voyage": "1", "date": "2027-01-10 00:00:00", "leg": "pol"}
    ]}}
    fake_http.response = FakeResponse(200, payload)
    r = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
    assert r.status_code == 200
    leg = r.json()["voyagePlan"][0]
    assert leg["atd"] == "" and leg["date"] == "2027-01-10 00:00:00"


def test_tracking_global_rate_limit(fake_http, monkeypatch, staff, client):
    monkeypatch.setattr(settings, "traqo_api_key", "")
    monkeypatch.setattr(settings, "traqo_cache_ttl_seconds", 600)
    monkeypatch.setattr(settings, "traqo_user_rate_per_minute", 100)
    monkeypatch.setattr(settings, "traqo_global_rate_per_minute", 2)
    fake_http.response = FakeResponse(200, SANDBOX_PAYLOAD)
    tracking.reset_cache()
    try:
        assert client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff).status_code == 200
        assert client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff).status_code == 200
        third = client.get("/tracking/containers/MRSU6859427?sealine=MAEU", headers=staff)
        assert third.status_code == 429
    finally:
        monkeypatch.setattr(settings, "traqo_global_rate_per_minute", 120)
        tracking.reset_cache()
