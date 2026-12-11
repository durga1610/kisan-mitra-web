import pytest
from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_read_root_and_healthz():
    res_root = client.get("/")
    assert res_root.status_code == 200
    assert res_root.json()["status"] == "ok"

    res_hz = client.get("/healthz")
    assert res_hz.status_code == 200
    assert res_hz.json() == {"status": "ok"}


@pytest.mark.parametrize("method,path", [
    ("POST", "/api/v1/advisory/chat"),
    ("POST", "/api/v1/advisory/generate"),
    ("POST", "/api/v1/disease/detect"),
    ("POST", "/api/v1/disease/feedback"),
    ("GET", "/api/v1/disease/feedback/stats"),
    ("GET", "/api/v1/dataset/stats"),
    ("GET", "/api/v1/dataset/readiness"),
    ("GET", "/api/v1/dataset/training-readiness"),
    ("GET", "/api/v1/optimization/stats"),
    ("POST", "/api/v1/advisory/daily-guidance"),
    ("POST", "/api/v1/daily-guidance"),
])
def test_removed_endpoints_return_404(method, path):
    res = client.request(method, path)
    assert res.status_code in (404, 405), f"Expected {path} to be removed, got {res.status_code}"


def test_recommendations_and_predict():
    predict_payload = {
        "farm": {
            "id": "farm_test_1",
            "name": "Green Acres",
            "location": "Rampur, Karnal, Haryana",
            "soilType": "Clayey",
            "waterAvailability": "High",
            "landArea": 8.5,
            "plantedCrops": ["Wheat"],
        },
        "weather": {
            "condition": "Clear",
            "temperature": 28.0,
            "season": "Kharif",
        },
    }
    res_pred = client.post("/api/v1/crop-recommendation/predict", json=predict_payload)
    assert res_pred.status_code == 200
    pred_data = res_pred.json()
    assert "top_recommendations" in pred_data
    assert len(pred_data["top_recommendations"]) > 0

    rec_payload = {
        "farm": predict_payload["farm"],
        "weather": predict_payload["weather"],
        "availableMarketCrops": ["Tomato", "Rice", "Wheat", "Cotton", "Maize"],
        "language": "en",
    }
    res_rec = client.post("/api/v1/recommendations", json=rec_payload)
    assert res_rec.status_code == 200
    recs = res_rec.json()
    assert isinstance(recs, list) and len(recs) > 0
    for item in recs:
        assert "cropName" in item
        assert "suitabilityScore" in item
        assert "marketDemand" in item


def test_suitability_and_validation():
    unsuitable_payload = {
        "cropName": "Paddy Rice",
        "farm": {
            "name": "Dry Farm",
            "soilType": "Sandy Soil",
            "waterAvailability": "Low",
            "location": "Jaipur, Rajasthan",
        },
    }
    res = client.post("/api/v1/advisory/suitability", json=unsuitable_payload)
    assert res.status_code == 200
    assert res.json()["suitable"] is False

    suitable_payload = {
        "cropName": "Paddy Rice",
        "farm": {
            "name": "Wet Farm",
            "soilType": "Alluvial Soil",
            "waterAvailability": "High",
            "location": "Ludhiana, Punjab",
        },
    }
    res_ok = client.post("/api/v1/advisory/suitability", json=suitable_payload)
    assert res_ok.status_code == 200
    assert res_ok.json()["suitable"] is True

    val_payload = {
        "farmId": "default",
        "cropName": "Wheat",
        "farm": {
            "id": "default",
            "soilType": "Alluvial Soil",
            "waterAvailability": "High",
            "district": "Ludhiana",
            "state": "Punjab",
            "landArea": 5.0,
        },
    }
    res_val = client.post("/api/v1/crops/validate-before-planting", json=val_payload)
    assert res_val.status_code == 200
    assert "suitable" in res_val.json()
    assert "reasons" in res_val.json()

    res_reg = client.post("/api/v1/crops/regional-suitability", json=val_payload)
    assert res_reg.status_code == 200
    assert "suitable" in res_reg.json()


def test_reasoning():
    payload = {
        "cropName": "Wheat",
        "farm": {"soilType": "Alluvial", "location": "Ludhiana, Punjab", "waterAvailability": "Medium"},
        "weather": {"condition": "Clear", "temperature": 22.0, "season": "Rabi"},
        "marketTrend": "High Demand",
        "language": "en",
    }
    res = client.post("/api/v1/advisory/reasoning", json=payload)
    assert res.status_code == 200
    assert "text" in res.json()
    assert len(res.json()["text"]) > 0


def test_fertilizer_and_pest():
    fert_res = client.post("/api/v1/fertilizer/recommend", json={"farmId": "default", "cropId": "Tomato"})
    assert fert_res.status_code == 200
    fert_data = fert_res.json()
    assert "recommendation" in fert_data
    assert "stage" in fert_data

    pest_res = client.post("/api/v1/pest", json={"cropId": "Tomato", "farmId": "default", "language": "en"})
    assert pest_res.status_code == 200
    pest_data = pest_res.json()
    assert pest_data.get("status") in ("success", "fallback")
    assert len(pest_data.get("pest_guidelines", "")) > 0


def test_market_prices_and_gemini_status():
    from unittest.mock import patch
    import main

    sample_live = [
        {
            "state": "Maharashtra",
            "district": "Pune",
            "market": "Pune(Khadki)",
            "commodity": "Onion",
            "min_price": "1500",
            "max_price": "2200",
            "modal_price": "1850",
            "arrival_date": "11/12/2026",
        },
        {
            "state": "Tamil Nadu",
            "district": "Dharmapuri",
            "market": "Palacode(Uzhavar Sandhai )",
            "commodity": "Green Chilli",
            "min_price": "4400",
            "max_price": "4600",
            "modal_price": "4500",
            "arrival_date": "11/12/2026",
        },
    ]

    with patch.object(main, "_fetch_ogd_resource", return_value=sample_live):
        res_mkt = client.get("/api/v1/market/prices?state=Maharashtra&district=Pune&crops=Onion")
        assert res_mkt.status_code == 200
        data_mkt = res_mkt.json()
        assert data_mkt["isFallback"] is False
        assert data_mkt["source"] == "DATA_GOV_IN_LIVE"
        assert len(data_mkt["records"]) >= 1
        assert data_mkt["records"][0]["market"] == "Pune(Khadki)"

    with patch.object(main, "_fetch_ogd_resource", return_value=[]):
        res_fail = client.get("/api/v1/market/prices?state=Maharashtra&district=Pune")
        assert res_fail.status_code == 503

    res_status = client.get("/api/v1/system/gemini-status")
    assert res_status.status_code == 200
    data_st = res_status.json()
    assert "keys_detected" in data_st
    assert data_st["cache_enabled"] is True


@pytest.mark.parametrize("path,payload", [
    ("/api/v1/advisory/suitability", {"cropName": "", "farm": {}}),
    ("/api/v1/pest", {"cropId": ""}),
    ("/api/v1/fertilizer/recommend", {"farmId": "", "cropId": "Tomato"}),
])
def test_validation_rejects_empty_required_fields(path, payload):
    res = client.post(path, json=payload)
    assert res.status_code == 422


def test_firebase_token_cert_fallback():
    from unittest.mock import patch
    import main

    fake_claims = {
        "user_id": "uid_cert_fallback_123",
        "sub": "uid_cert_fallback_123",
        "aud": "kisanmitra-b9790",
        "iss": "https://securetoken.google.com/kisanmitra-b9790",
    }
    with patch.object(main.fb_auth, "verify_id_token", side_effect=ValueError("aud mismatch")), \
         patch.object(main.google_id_token, "verify_firebase_token", return_value=dict(fake_claims)):
        decoded = main._decode_firebase_token("dummy.jwt.token")
        assert decoded["uid"] == "uid_cert_fallback_123"

    with patch.object(main.fb_auth, "verify_id_token", side_effect=ValueError("bad sig")), \
         patch.object(main.google_id_token, "verify_firebase_token", side_effect=ValueError("expired")):
        with pytest.raises(ValueError):
            main._decode_firebase_token("bad.jwt.token")


def test_market_live_config():
    res = client.get("/api/v1/market/live-config")
    assert res.status_code == 200
    body = res.json()
    assert body.get("apiKey")
    assert "api.data.gov.in/resource/" in body.get("primaryUrl", "")
