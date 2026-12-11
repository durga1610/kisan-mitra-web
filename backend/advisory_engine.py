import logging
import os
import json
import sqlite3
import time
from datetime import datetime
from typing import Dict, List, Optional, Any
import pandas as pd

logger = logging.getLogger(__name__)

from config import DB_PATH
from db_utils import get_db_connection

USE_FIREBASE_CONTEXT = True

_crop_recommendation_model = None
_crop_label_encoder = None
_crop_profiles = {}
_crop_catalog_cache: List[str] = []


def load_crop_profiles():
    global _crop_profiles
    if not _crop_profiles:
        profiles_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "crop_profiles.json")
        if os.path.exists(profiles_path):
            try:
                with open(profiles_path, "r", encoding="utf-8") as f:
                    _crop_profiles = json.load(f)
            except Exception as e:
                logger.warning(f"[AdvisoryEngine] Error loading crop_profiles.json: {e}")
    return _crop_profiles


def get_crop_catalog() -> List[str]:
    """
    Retrieves the list of crops from SQLite + crop_profiles.json, cached in memory.
    """
    global _crop_catalog_cache
    if _crop_catalog_cache:
        return _crop_catalog_cache

    crops_list = []
    if os.path.exists(DB_PATH):
        try:
            conn = get_db_connection(DB_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='crop_catalog'")
            if cursor.fetchone():
                cursor.execute("SELECT name FROM crop_catalog")
                rows = cursor.fetchall()
                crops_list = [row[0] if isinstance(row, tuple) else row["name"] for row in rows]
            conn.close()
        except Exception as e:
            logger.warning("[AdvisoryEngine] Error reading crop catalog: %s", e)

    if not crops_list:
        crops_list = ["tomato", "rice", "paddy", "cotton", "wheat", "maize", "corn", "potato", "mustard", "sugarcane", "banana", "rose"]

    profiles = load_crop_profiles()
    if profiles:
        crops_set = set(crops_list)
        for key in profiles.keys():
            if key not in crops_set:
                crops_list.append(key)
                crops_set.add(key)

    _crop_catalog_cache = crops_list
    return crops_list


def get_farm_details(farm_id: str, farm_context: Optional[Dict[str, Any]] = None) -> Optional[Dict[str, Any]]:
    """
    Direct access to Farm details, prioritizing farm_context if USE_FIREBASE_CONTEXT is enabled.
    """
    sqlite_farm = None
    db_path = DB_PATH
    if os.path.exists(db_path):
        try:
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM farms WHERE id = ?", (farm_id,))
            row = cursor.fetchone()
            conn.close()
            if row:
                sqlite_farm = dict(row)
        except Exception as e:
            logger.warning(f"[AdvisoryEngine] Error fetching SQLite: {e}")

    if USE_FIREBASE_CONTEXT and farm_context and farm_context.get("id"):
        location = farm_context.get("location") or ""
        loc_parts = [p.strip() for p in location.split(",") if p.strip()]
        village = loc_parts[0] if len(loc_parts) > 0 else (sqlite_farm.get("village") if sqlite_farm else "")
        district = loc_parts[1] if len(loc_parts) > 1 else (sqlite_farm.get("district") if sqlite_farm else "")
        state = loc_parts[2] if len(loc_parts) > 2 else (sqlite_farm.get("state") if sqlite_farm else "")

        soil_type = farm_context.get("soilType") or (sqlite_farm.get("soil_type") if sqlite_farm else "")
        land_area = farm_context.get("landArea") or (sqlite_farm.get("land_area") if sqlite_farm else 0.0)
        water_availability = farm_context.get("waterAvailability") or (sqlite_farm.get("water_availability") if sqlite_farm else "")
        name = farm_context.get("name") or (sqlite_farm.get("name") if sqlite_farm else "")
        owner_id = farm_context.get("ownerId") or (sqlite_farm.get("owner_id") if sqlite_farm else "")

        return {
            "id": farm_context.get("id"),
            "owner_id": owner_id,
            "name": name,
            "state": state,
            "district": district,
            "village": village,
            "soil_type": soil_type,
            "land_area": land_area,
            "water_availability": water_availability,
        }

    return sqlite_farm


def get_current_season() -> str:
    """
    Auto weather season calculations:
    June-October -> Kharif
    November-March -> Rabi
    April-June -> Zaid
    """
    month = datetime.now().month
    if 6 <= month <= 10:
        return "Kharif"
    elif month >= 11 or month <= 3:
        return "Rabi"
    else:
        return "Zaid"


def get_category_advisory(intent: str, category: Optional[str], crop_name: str) -> Optional[str]:
    if not category:
        category = "cereals"
    cat = category.lower()
    crop_title = crop_name.capitalize()

    category_advisories = {
        "leafy vegetables": {
            "irrigation": "Moderate water requirement. Needs uniform moisture; irrigate every 4-6 days, avoiding waterlogging.",
            "pest": "Common pests are Aphids, Caterpillars, Leaf Miners. Control using neem oil spray or yellow sticky traps.",
            "soil": "Requires well-drained sandy loam soil rich in organic matter. Optimal pH is 6.0 to 7.0.",
        },
        "cereals": {
            "irrigation": "Moderate water requirement. Irrigate regularly during critical stages like tillering, flowering and grain filling.",
            "pest": "Common pests are Stem Borer, Shoot Fly, Aphids. Manage by installing pheromone traps and spraying organic neem oil formulations.",
            "soil": "Requires well-drained alluvial, loamy or clayey loam soil. Optimal soil pH is 6.0 to 7.5.",
        },
        "pulses": {
            "irrigation": "Low water requirement. Drought-resilient. Irrigate at flowering and pod development stages.",
            "pest": "Common pests are Pod Borer, Aphids, Whitefly. Use pheromone traps and spray spinosad or neem formulations.",
            "soil": "Requires well-drained loamy or sandy loam soil. Optimal soil pH is 6.0 to 7.5. Sensitive to salinity.",
        },
        "oilseeds": {
            "irrigation": "Low to moderate water requirement. Water at critical stages: flowering, pegging, and pod/seed filling.",
            "pest": "Common pests are Aphids, Semi-looper, Caterpillar. Collect manually or spray neem seed kernel extract (NSKE 5%).",
            "soil": "Requires well-drained sandy loam or clay loam soil. Optimal soil pH is 6.0 to 7.5.",
        },
        "fruit crops": {
            "irrigation": "Moderate to high water requirement. Regular drip irrigation is highly recommended. Avoid water stress during flowering.",
            "pest": "Common pests are Fruit Fly, Mealybugs, Thrips. Use yellow sticky traps, pheromone traps, and spray spinosad or neem oil.",
            "soil": "Requires deep, well-drained loamy or clay loam soil rich in organic humus. Optimal pH is 5.5 to 7.5.",
        },
        "spices": {
            "irrigation": "Moderate water requirement. Water every 7-10 days depending on dry spells. Avoid waterlogging at root zones.",
            "pest": "Common pests are Thrips, Shoot Borer, Rhizome Scale. Control with yellow sticky traps and spraying neem oil.",
            "soil": "Requires rich, well-drained sandy loam or clay loam soil with high organic content. Optimal pH is 6.0 to 7.0.",
        },
        "plantation crops": {
            "irrigation": "High water requirement. Regularly irrigate, especially during dry months. Ensure excellent drainage.",
            "pest": "Common pests are White Stem Borer, Berry Borer, Mealybugs. Install traps and use organic biological controls.",
            "soil": "Requires deep, well-drained forest loam, laterite, or alluvial soil. Optimal pH is 5.0 to 6.5.",
        },
        "medicinal crops": {
            "irrigation": "Low water requirement. Highly drought-resilient. Avoid excessive irrigation, which causes root rot.",
            "pest": "Common pests are Mites, Aphids, Whitefly. Manage by spraying neem oil (0.5%) or insecticidal soap.",
            "soil": "Requires well-drained sandy loam, red loamy, or gravelly marginal soil. Optimal pH is 6.0 to 7.5.",
        },
    }

    if cat not in category_advisories:
        cat = "cereals"

    adv_dict = category_advisories[cat]

    if intent == "IRRIGATION_QUERY":
        return f"**{crop_title} (Category: {cat.title()}) Irrigation Guidelines**\n- {adv_dict['irrigation']}"
    elif intent == "PEST_QUERY":
        return f"**{crop_title} (Category: {cat.title()}) Pest Management Guidelines**\n- {adv_dict['pest']}"
    elif intent == "CROP_SOIL_REQUIREMENT_QUERY":
        return f"**{crop_title} (Category: {cat.title()}) Soil Requirements**\n- {adv_dict['soil']}"
    elif intent == "GENERAL_FARMING_QUERY":
        return (
            f"**{crop_title} Cultivation & Care (Category: {cat.title()})**\n"
            f"- **Soil:** {adv_dict['soil']}\n"
            f"- **Irrigation:** {adv_dict['irrigation']}\n"
            f"- **Pest Control:** {adv_dict['pest']}"
        )

    return None


def translate_to_language(text: str, language: str) -> str:
    """
    Translates standard headings into Hindi or Telugu when present.
    """
    lang = (language or "en").lower()
    if lang in ["hindi", "hi"]:
        lang = "hi"
    elif lang in ["telugu", "te"]:
        lang = "te"

    translations = {
        "hi": {
            "Recommended Crops:": "अनुशंसित फसलें:",
            "Best Choice:": "सर्वोत्तम विकल्प:",
            "Reason:": "कारण:",
            "Best crops for red soil:": "लाल मिट्टी के लिए सर्वोत्तम फसलें:",
            "Best crops for black soil:": "काली मिट्टी के लिए सर्वोत्तम फसलें:",
            "Best crops for sandy soil:": "रेतीली मिट्टी के लिए सर्वोत्तम फसलें:",
            "Best crops for clayey soil:": "चिकनी मिट्टी के लिए सर्वोत्तम फसलें:",
            "Best crops for alluvial soil:": "जलोढ़ मिट्टी के लिए सर्वोत्तम फसलें:",
        },
        "te": {
            "Recommended Crops:": "సిఫార్సు చేయబడిన పంటలు:",
            "Best Choice:": "ఉత్తమ ఎంపిక:",
            "Reason:": "కారణం:",
            "Best crops for red soil:": "ఎర్ర నేలలకు ఉత్తమ పంటలు:",
            "Best crops for black soil:": "నల్ల రేగడి నేలలకు ఉత్తమ పంటలు:",
            "Best crops for sandy soil:": "ఇసుక నేలలకు ఉత్తమ పంటలు:",
            "Best crops for clayey soil:": "జిగట నేలలకు ఉత్తమ పంటలు:",
            "Best crops for alluvial soil:": "ఒండ్రు నేలలకు ఉత్తమ పంటలు:",
        },
    }

    if lang in translations:
        translated_text = text
        for eng_key, target_val in translations[lang].items():
            translated_text = translated_text.replace(eng_key, target_val)
        return translated_text
    return text


# --- ML CROP RECOMMENDATION UTILITIES & INFERENCE ---

def normalize_soil(soil: Optional[str]) -> str:
    if not soil:
        return "Alluvial"
    s = soil.lower()
    if "black" in s: return "Black"
    if "sandy" in s: return "Sandy"
    if "clay" in s: return "Clayey"
    if "red" in s: return "Red"
    if "loam" in s: return "Loamy"
    if "alluvial" in s: return "Alluvial"
    return "Alluvial"


def normalize_state(state: Optional[str]) -> str:
    if not state:
        return "Punjab"
    STATES = ["Punjab", "Haryana", "Maharashtra", "Gujarat", "Uttar Pradesh", "Karnataka", "Tamil Nadu", "Rajasthan", "Madhya Pradesh", "Andhra Pradesh"]
    for st in STATES:
        if st.lower() in state.lower():
            return st
    return "Punjab"


def normalize_district(district: Optional[str]) -> str:
    if not district:
        return "Ludhiana"
    DISTRICTS = ["Ludhiana", "Karnal", "Pune", "Rajkot", "Lucknow", "Kolar", "Coimbatore", "Jaipur", "Rampur", "Manchar", "Nilokheri"]
    for ds in DISTRICTS:
        if ds.lower() in district.lower():
            return ds
    return "Ludhiana"


def normalize_season(season: Optional[str]) -> str:
    if not season:
        return "Kharif"
    SEASONS = ["Kharif", "Rabi", "Zaid"]
    s = season.lower().capitalize()
    if s in SEASONS:
        return s
    return "Kharif"


def normalize_water(water: Optional[str]) -> str:
    if not water:
        return "Medium"
    w = water.lower()
    if "high" in w: return "High"
    if "low" in w: return "Low"
    return "Medium"


def normalize_previous_crop(planted_crops: List[str]) -> str:
    if not planted_crops:
        return "none"
    for crop in planted_crops:
        c = crop.lower()
        if "tomato" in c: return "tomato"
        if "rice" in c or "paddy" in c: return "rice"
        if "cotton" in c: return "cotton"
        if "wheat" in c: return "wheat"
        if "maize" in c or "corn" in c: return "maize"
        if "potato" in c: return "potato"
        if "mustard" in c: return "mustard"
        if "sugarcane" in c: return "sugarcane"
        if "soybean" in c: return "soybean"
    return "none"


def get_soil_default_values(soil_type: str) -> dict:
    """
    Maps soil types to standard agronomic baseline values for Nitrogen (N),
    Phosphorus (P), Potassium (K), and pH levels.
    """
    s = (soil_type or "").strip().lower()

    if "alluvial" in s:
        return {"N": 80, "P": 50, "K": 45, "ph": 6.8}
    elif "black" in s or "regur" in s:
        return {"N": 50, "P": 55, "K": 50, "ph": 7.5}
    elif "red" in s or "laterite" in s:
        return {"N": 35, "P": 30, "K": 35, "ph": 5.8}
    elif "clay" in s:
        return {"N": 60, "P": 45, "K": 55, "ph": 7.2}
    elif "loamy" in s or "loam" in s:
        return {"N": 70, "P": 45, "K": 40, "ph": 6.5}
    elif "sandy" in s:
        return {"N": 25, "P": 20, "K": 20, "ph": 6.0}
    else:
        return {"N": 50, "P": 40, "K": 40, "ph": 6.5}


def extract_prediction_features(farm_ctx: Optional[Any], weather_ctx: Optional[Any]) -> dict:
    f_dict = {}
    if farm_ctx:
        if hasattr(farm_ctx, "model_dump"):
            try:
                f_dict = farm_ctx.model_dump()
            except Exception:
                f_dict = farm_ctx.dict()
        elif hasattr(farm_ctx, "dict"):
            f_dict = farm_ctx.dict()
        elif isinstance(farm_ctx, dict):
            f_dict = farm_ctx

    w_dict = {}
    if weather_ctx:
        if hasattr(weather_ctx, "model_dump"):
            try:
                w_dict = weather_ctx.model_dump()
            except Exception:
                w_dict = weather_ctx.dict()
        elif hasattr(weather_ctx, "dict"):
            w_dict = weather_ctx.dict()
        elif isinstance(weather_ctx, dict):
            w_dict = weather_ctx

    season_raw = w_dict.get("season") if w_dict.get("season") else get_current_season()
    season = normalize_season(season_raw)

    if season == "Kharif":
        temp_val = 30.0
        humidity_val = 80.0
        rainfall_val = 150.0
    elif season == "Rabi":
        temp_val = 18.0
        humidity_val = 60.0
        rainfall_val = 30.0
    else:
        temp_val = 36.0
        humidity_val = 45.0
        rainfall_val = 15.0

    if w_dict.get("temperature") is not None:
        temp_val = float(w_dict["temperature"])

    farm_id = f_dict.get("id") or "default"
    farm_details = get_farm_details(farm_id, f_dict)
    if not farm_details:
        farm_details = {}

    soil_raw = farm_details.get("soil_type") or f_dict.get("soilType") or f_dict.get("soil_type") or ""
    soil_type = normalize_soil(soil_raw)

    state_raw = farm_details.get("state") or f_dict.get("location")
    state = normalize_state(state_raw)

    district_raw = farm_details.get("district") or f_dict.get("location")
    district = normalize_district(district_raw)

    water_raw = farm_details.get("water_availability") or f_dict.get("waterAvailability") or f_dict.get("water_availability")
    water_availability = normalize_water(water_raw)

    farm_size = float(farm_details.get("land_area") or f_dict.get("landArea") or f_dict.get("land_area") or 5.0)

    active_crops = []
    pc = f_dict.get("plantedCrops") or f_dict.get("planted_crops")
    if pc:
        active_crops = [c.lower() for c in pc]
    else:
        db_path = DB_PATH
        if os.path.exists(db_path):
            try:
                conn = sqlite3.connect(db_path)
                cursor = conn.cursor()
                cursor.execute("SELECT crop_name FROM planted_crops WHERE farm_id = ?", (farm_id,))
                active_crops = [row[0].lower() for row in cursor.fetchall()]
                conn.close()
            except Exception as e:
                logger.warning(f"[Prediction] Error fetching SQLite active crops: {e}")

    previous_crop = normalize_previous_crop(active_crops)
    soil_defaults = get_soil_default_values(soil_raw if soil_raw else soil_type)

    return {
        "N": soil_defaults["N"],
        "P": soil_defaults["P"],
        "K": soil_defaults["K"],
        "temperature": temp_val,
        "humidity": humidity_val,
        "ph": soil_defaults["ph"],
        "rainfall": rainfall_val,
        "soil_type": soil_type,
        "state": state,
        "district": district,
        "season": season,
        "water_availability": water_availability,
        "farm_size": farm_size,
        "previous_crop": previous_crop,
    }


def _load_crop_recommendation_model():
    global _crop_recommendation_model, _crop_label_encoder
    if _crop_recommendation_model is not None and _crop_label_encoder is not None:
        return _crop_recommendation_model, _crop_label_encoder

    import joblib
    models_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "models")
    model_path = os.path.join(models_dir, "crop_recommendation_model.pkl")
    encoder_path = os.path.join(models_dir, "label_encoder.pkl")

    if os.path.exists(model_path) and os.path.exists(encoder_path):
        try:
            logger.info("[Prediction ML] Loading Random Forest model & LabelEncoder from disk...")
            _crop_recommendation_model = joblib.load(model_path)
            _crop_label_encoder = joblib.load(encoder_path)
            logger.info("[Prediction ML] Random Forest model & LabelEncoder loaded successfully into memory.")
        except Exception as e:
            logger.error(f"[Prediction ML] Error loading model binaries: {e}")
            _crop_recommendation_model = None
            _crop_label_encoder = None
    else:
        logger.warning(f"[Prediction ML] Model files missing at {model_path} or {encoder_path}")

    return _crop_recommendation_model, _crop_label_encoder


CROP_METADATA_CATALOG = {
    "apple": {"marketDemand": "High", "expectedProfit": "₹80,000 - ₹1,20,000 / Acre", "growthPeriod": "150-180 Days"},
    "banana": {"marketDemand": "High", "expectedProfit": "₹70,000 - ₹1,00,000 / Acre", "growthPeriod": "300-365 Days"},
    "blackgram": {"marketDemand": "Medium", "expectedProfit": "₹30,000 - ₹45,000 / Acre", "growthPeriod": "75-90 Days"},
    "chickpea": {"marketDemand": "High", "expectedProfit": "₹40,000 - ₹60,000 / Acre", "growthPeriod": "90-110 Days"},
    "coconut": {"marketDemand": "High", "expectedProfit": "₹90,000 - ₹1,30,000 / Acre", "growthPeriod": "365+ Days"},
    "coffee": {"marketDemand": "High", "expectedProfit": "₹1,00,000 - ₹1,50,000 / Acre", "growthPeriod": "200-240 Days"},
    "cotton": {"marketDemand": "High", "expectedProfit": "₹50,000 - ₹75,000 / Acre", "growthPeriod": "150-180 Days"},
    "grapes": {"marketDemand": "High", "expectedProfit": "₹1,20,000 - ₹1,80,000 / Acre", "growthPeriod": "120-150 Days"},
    "jute": {"marketDemand": "Medium", "expectedProfit": "₹35,000 - ₹50,000 / Acre", "growthPeriod": "120-150 Days"},
    "kidneybeans": {"marketDemand": "High", "expectedProfit": "₹45,000 - ₹65,000 / Acre", "growthPeriod": "90-120 Days"},
    "lentil": {"marketDemand": "Medium", "expectedProfit": "₹35,000 - ₹50,000 / Acre", "growthPeriod": "100-120 Days"},
    "maize": {"marketDemand": "High", "expectedProfit": "₹35,000 - ₹55,000 / Acre", "growthPeriod": "90-110 Days"},
    "mango": {"marketDemand": "High", "expectedProfit": "₹1,10,000 - ₹1,60,000 / Acre", "growthPeriod": "120-150 Days"},
    "mothbeans": {"marketDemand": "Medium", "expectedProfit": "₹25,000 - ₹40,000 / Acre", "growthPeriod": "75-90 Days"},
    "mungbean": {"marketDemand": "High", "expectedProfit": "₹30,000 - ₹45,000 / Acre", "growthPeriod": "60-75 Days"},
    "muskmelon": {"marketDemand": "High", "expectedProfit": "₹50,000 - ₹75,000 / Acre", "growthPeriod": "75-90 Days"},
    "orange": {"marketDemand": "High", "expectedProfit": "₹75,000 - ₹1,10,000 / Acre", "growthPeriod": "180-240 Days"},
    "papaya": {"marketDemand": "High", "expectedProfit": "₹80,000 - ₹1,20,000 / Acre", "growthPeriod": "240-300 Days"},
    "pigeonpeas": {"marketDemand": "High", "expectedProfit": "₹40,000 - ₹60,000 / Acre", "growthPeriod": "150-180 Days"},
    "pomegranate": {"marketDemand": "High", "expectedProfit": "₹1,20,000 - ₹1,80,000 / Acre", "growthPeriod": "150-180 Days"},
    "rice": {"marketDemand": "High", "expectedProfit": "₹55,000 - ₹75,000 / Acre", "growthPeriod": "120-140 Days"},
    "watermelon": {"marketDemand": "High", "expectedProfit": "₹50,000 - ₹75,000 / Acre", "growthPeriod": "80-100 Days"},
}


def predict_crop_recommendations(features: dict, timing: Optional[dict] = None) -> list:
    """
    Executes Random Forest machine learning inference to recommend top suitable crops
    based on N, P, K, temperature, humidity, pH, and rainfall features.
    """
    start_time = time.perf_counter()
    model, encoder = _load_crop_recommendation_model()

    if model is None or encoder is None:
        logger.warning("[Prediction ML] Random Forest model or LabelEncoder unavailable. Returning empty list.")
        return []

    N = float(features.get("N", 50))
    P = float(features.get("P", 40))
    K = float(features.get("K", 40))
    temperature = float(features.get("temperature", 25.0))
    humidity = float(features.get("humidity", 70.0))
    ph = float(features.get("ph", 6.5))
    rainfall = float(features.get("rainfall", 100.0))

    input_df = pd.DataFrame(
        [[N, P, K, temperature, humidity, ph, rainfall]],
        columns=['N', 'P', 'K', 'temperature', 'humidity', 'ph', 'rainfall']
    )

    try:
        probabilities = model.predict_proba(input_df)[0]
        classes = encoder.classes_

        crop_probs = []
        for cls_idx, prob in enumerate(probabilities):
            crop_name = str(classes[cls_idx])
            crop_probs.append((crop_name, float(prob)))

        crop_probs.sort(key=lambda x: x[1], reverse=True)
        inference_time_ms = (time.perf_counter() - start_time) * 1000.0

        top_crop_name, top_prob = crop_probs[0]
        logger.info(
            f"[Prediction ML] Input Features: N={N:.1f}, P={P:.1f}, K={K:.1f}, temp={temperature:.1f}°C, hum={humidity:.1f}%, ph={ph:.2f}, rain={rainfall:.1f}mm | "
            f"Predicted Crop: '{top_crop_name.title()}' | Confidence: {top_prob*100:.2f}% | "
            f"Inference Time: {inference_time_ms:.2f}ms | Model Version: RF_Crop_Rec_v1.0"
        )

        recommendations = []
        for crop_raw, prob in crop_probs[:4]:
            crop_key = crop_raw.lower().strip()
            crop_title = crop_raw.title()

            meta = CROP_METADATA_CATALOG.get(
                crop_key,
                {"marketDemand": "High", "expectedProfit": "₹45,000 - ₹65,000 / Acre", "growthPeriod": "90-120 Days"}
            )

            score_val = round(prob, 4)
            score_percentage = int(round(prob * 100))

            soil_name = features.get("soil_type", "Soil")
            match_reason = (
                f"Optimal Random Forest match ({score_percentage}% confidence) based on {soil_name} "
                f"(N:{int(N)}, P:{int(P)}, K:{int(K)}, pH:{ph}) and climate (Temp:{temperature:.1f}°C, Humidity:{humidity:.0f}%, Rainfall:{rainfall:.0f}mm)."
            )

            recommendations.append({
                "cropName": crop_title,
                "crop": crop_title,
                "suitabilityScore": score_val,
                "score": score_percentage,
                "marketDemand": meta["marketDemand"],
                "demandScore": score_val,
                "expectedProfit": meta["expectedProfit"],
                "growthPeriod": meta["growthPeriod"],
                "matchReason": match_reason,
                "source": "ML_MODEL",
            })

        if timing is not None:
            timing["ml_inference_time_ms"] = inference_time_ms

        return recommendations

    except Exception as e:
        logger.error(f"[Prediction ML] Error during Random Forest inference: {e}")
        return []
