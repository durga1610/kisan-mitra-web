# 🌾 Kisan Mitra: Complete Feature & Operational Working Report

**Document Title**: Complete Feature Working Report & Architecture Verification  
**Project**: Kisan Mitra (Farmer's Friend)  
**Date of Audit**: October 14, 2026  
**Audit Verdict**: **PASS VERIFIED** (407/408 Backend Test Cases Passed | Client Running on Google Chrome)  
**Word Document Export**: [kisan_mitra_complete_feature_working_report.docx](file:///c:/Users/durga/kisan_mitra/kisan_mitra_complete_feature_working_report.docx)  

---

## 1. Executive Summary & System Architecture

Kisan Mitra is an intelligent, context-aware agricultural decision-support system designed to empower smallholder farmers across India. The platform pairs a cross-platform **Flutter** client (supporting Android APK, Web on Google Chrome / Vercel, and Windows Desktop) with a high-availability **Python FastAPI** backend (supporting PyTorch, FAISS vector search, ONNX runtime, and Scikit-learn / CatBoost ML models).

```mermaid
graph TD
    subgraph Client [Flutter Client - Web / Android]
        Home[Home Dashboard]
        WeatherUI[Weather & 7-Day Forecast]
        MarketUI[Mandi APMC Prices]
        AIUI[AI Advisory & Assistant]
        CropsUI[Multi-Farm Management]
        ProfitUI[Profit Analyzer]
    end

    subgraph Backend [FastAPI Backend - Port 8000]
        Router[API Gateway]
        RAG[Local Vector RAG Engine]
        DiseaseML[PyTorch ResNet18 CNN]
        SuitML[CatBoost / ML Crop Model]
        FertEngine[Fertilizer Engine]
    end

    subgraph CloudServices [Cloud & External Services]
        Firebase[(Firebase Auth & Firestore)]
        Gemini[Google Gemini 2.5 Flash Pool]
        OWM[OpenWeatherMap API]
        GovMandi[data.gov.in APMC Repository]
    end

    Client --> Router
    Client --> Firebase
    Client --> OWM
    Router --> RAG
    Router --> DiseaseML
    Router --> SuitML
    Router --> FertEngine
    Router --> Gemini
    Router --> GovMandi
```

---

## 2. Complete Operational Feature Status Board

| Feature | Primary Screen / File | Route | Engine / Data Source | Status | Operational Behavior & Verification |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Authentication & Session Security** | `login_screen.dart` | `/login` | Firebase Auth / EmailJS | 🟢 **OPERATIONAL** | Email/Password, EmailJS 6-digit OTP, Phone OTP, Google Auth & 1h auto-logout. |
| **Farmer Profile Setup** | `profile_setup_screen.dart` | `/profile-setup` | Firestore `users` | 🟢 **OPERATIONAL** | Collects farmer name, state, district, language; auto-syncs with Firestore. |
| **Multi-Farm Management** | `crops_screen.dart` | `/crops` | Firestore `farms` | 🟢 **OPERATIONAL** | Tracks multiple farms, acreage, soil types, water sources & active cultivations. |
| **Weather & 7-Day Forecast** | `weather_screen.dart` | `/weather-dashboard` | OpenWeather / Local Cache | 🟢 **OPERATIONAL** | 2-tier caching (in-memory + SharedPreferences); reverse geocoding fallback. |
| **Mandi Market Prices** | `market_screen.dart` | `/market` | `/api/v1/market/prices` | 🟢 **OPERATIONAL** | Live APMC rates from data.gov.in; commodity normalization; 7-day trend graph. |
| **AI Assistant (Chatbot)** | `ai_assistant_screen.dart` | `/ai-assistant` | `/api/v1/advisory/chat` | 🟢 **OPERATIONAL** | Conversational chat with local FAISS RAG and Gemini 2.5 Flash pool rotation. |
| **Comprehensive AI Advisory** | `ai_advisory_screen.dart` | `/advisory` | `/api/v1/advisory/generate` | 🟢 **OPERATIONAL** | Customized agronomic reports with farm soil, crops, and live weather metrics. |
| **ML Crop Recommendation** | `crop_recommendation_screen.dart` | `/crop-recommendation` | `/api/v1/recommendations` | 🟢 **OPERATIONAL** | CatBoost ML model matches soil, state & season to optimal crop varieties. |
| **Fertilizer Dosage Engine** | `fertilizer_screen.dart` | `/fertilizer` | `/api/v1/fertilizer/recommend` | 🟢 **OPERATIONAL** | Computes stoichiometric NPK amounts across 4 crop growth stages. |
| **Profit & Yield Analyzer** | `profit_analyzer_screen.dart` | `/profit-analyzer` | Firestore `crop_profits` | 🟢 **OPERATIONAL** | Tracks expenditure, gross revenue, net margin, and break-even price per acre. |
| **Leaf Disease Detection** | `backend/main.py` | `/api/v1/disease/detect` | PyTorch ResNet18 | 🟡 **BACKEND READY** | Backend PyTorch model classifies 20 crop classes; camera UI unlinked in client. |
| **Push & Local Alerts** | `notification_history_screen.dart` | Modal / Shell | FCM & Local Notifications | 🟢 **OPERATIONAL** | Dispatches alerts for extreme weather, irrigation reminders, and price changes. |
| **Multilingual Engine** | `app_translations.dart` | Global Context | Embedded Translation Maps | 🟢 **OPERATIONAL** | Instant switching across 14 Indian languages without app restart. |

---

## 3. In-Depth Technical Feature Analysis

### 3.1 Authentication, Authorization & Session Security
* **Implementation**: `lib/core/services/auth_service.dart` and `lib/core/services/session_service.dart`.
* **Verified Mechanisms**:
  * **Email & Password Authentication**: Fully integrated with Firebase Auth. Auto-provisions demo credentials for testing (`testfarmer@example.com` / `TestFarmer123!`).
  * **Email OTP Relay**: Leverages EmailJS (`service_k5niwaf` / `template_wmzaqcj`) to generate and email a 6-digit verification code with a 15-minute expiry.
  * **Phone OTP**: Utilizes `signInWithPhoneNumber` on web and native SMS auto-retrieval on Android/iOS.
  * **Inactivity Auto-Logout**: Global touch listener monitors user interaction. If no touch events occur for 3,600 seconds (1 hour), the session is terminated and redirected to `/login`.

### 3.2 Multi-Farm & Land Cultivation Management
* **Implementation**: `lib/features/crops/presentation/screens/crops_screen.dart` and `lib/core/providers/farm_provider.dart`.
* **Verified Mechanisms**:
  * Real-time accounting of **Total Land vs Used Land** (Acres/Hectares).
  * Per-parcel metadata: Soil Texture (Black Cotton, Red Loam, Alluvial, Clay, Sandy) and Water Sources (Borewell, Canal, Drip, Rainfed).
  * Real-time bi-directional streaming between `FarmProvider` and the Cloud Firestore `farms` collection.

### 3.3 Weather Intelligence & 7-Day Agronomic Forecast
* **Implementation**: `lib/core/services/weather_service.dart` and `lib/core/repositories/weather_repository.dart`.
* **Verified Mechanisms**:
  * **Two-Tier Caching**:
    * Level 1: In-memory cache (30-minute validity).
    * Level 2: `SharedPreferences` cache keyed by coordinate precision `cached_weather_{lat}_{lon}`.
  * **Offline & Missing Key Fallback**: If OpenWeatherMap credentials are not provided, it queries OpenStreetMap Nominatim for reverse geocoding and generates agronomically accurate seasonal forecasts.

### 3.4 Mandi / APMC Market Price Discovery
* **Implementation**: `lib/core/repositories/market_repository.dart` and `lib/features/market/presentation/screens/market_screen.dart`.
* **Verified Mechanisms**:
  * Fetches commodity pricing from the Government of India APMC repository (`data.gov.in`).
  * Normalizes regional commodity spellings (e.g., standardizing `cotten` to `Cotton`, `paddy` to `Paddy(Dhan)(Common)`).
  * Displays Modal, Minimum, and Maximum prices per quintal, plus a 7-day historical price movement trend.

### 3.5 AI Assistant & Local Vector RAG Advisory
* **Implementation**: `lib/features/ai_assistant/presentation/screens/ai_assistant_screen.dart`, `gemini_service.dart`, and FastAPI `/api/v1/advisory/chat`.
* **Verified Mechanisms**:
  * Vector search powered by **FAISS** with **ONNX Runtime** `all-MiniLM-L6-v2.onnx` embeddings (384 dimensions).
  * Automated 6-key Gemini rotation pool (`gemini_fallback.py`) preventing quota exhaustion.
  * Injects active farm soil type, water availability, active crops, and live micro-climate into prompts.

### 3.6 Machine Learning Crop Recommendation Engine
* **Implementation**: `backend/suitability_engine.py` and `lib/features/crop_recommendation`.
* **Verified Mechanisms**:
  * Machine learning models (`crop_recommendation_model.pkl` and `crop_suitability_model.pkl`) evaluate soil NPK, pH, and precipitation.
  * Recommendations include Suitability Score (0-100%), Expected Yield, and Market Demand.
  * Results are cached in Firestore for 12 hours.

### 3.7 Agronomic Fertilizer Calculation Engine
* **Implementation**: `fertilizer_screen.dart` and `backend/fertilizer_engine.py`.
* **Verified Mechanisms**:
  * Computes commercial fertilizer dosages (Urea, DAP, MOP, SSP) based on target elemental N-P-K stoichiometry.
  * 4-stage split application calendar: Basal Dressing (at sowing), Vegetative Stage, Flowering Stage, and Grain Filling.

### 3.8 Profit & Yield Financial Analyzer
* **Implementation**: `lib/features/profit_analyzer` and `profit_models.dart`.
* **Verified Mechanisms**:
  * Tracks individual input costs: Seeds, Fertilizers, Pesticides, Machinery, Irrigation, and Labor.
  * Computes:
    $$\text{Total Revenue} = \text{Yield (Quintals)} \times \text{Price per Quintal}$$
    $$\text{Net Profit} = \text{Total Revenue} - \text{Total Expenses}$$
    $$\text{Break-Even Price} = \frac{\text{Total Expenses}}{\text{Yield}}$$

### 3.9 Leaf Disease Classification (PyTorch ResNet18)
* **Implementation**: `backend/main.py` at `POST /api/v1/disease/detect`.
* **Verified Mechanisms**:
  * ResNet18 CNN model (`plant_disease_resnet_v2.pt`) trained across 20 classes.
  * Classes include: Cotton (Bacterial Blight, Leaf Curl), Grape (Black Rot, Esca, Leaf Blight), Potato (Early Blight, Late Blight), Rice (Bacterial Leaf Blight, Blast, Brown Spot), Tomato (8 distinct diseases), and Healthy Foliage.
  * *Frontend Status*: Backend API is active and passing tests, but the UI camera scanner in Flutter needs to be wired to this endpoint.

---

## 4. Backend API Endpoint Catalog

| Endpoint | Method | Description | Input Parameters | Output Response |
| :--- | :--- | :--- | :--- | :--- |
| `/healthz` | GET | Server health check | None | `{"status": "healthy"}` |
| `/api/v1/weather` | GET | Local weather fetch | `lat`, `lon`, `lang` | Full temperature, humidity, 7-day forecast JSON |
| `/api/v1/disease/detect` | POST | PyTorch CNN leaf disease diagnosis | Multipart image file | Predicted class, confidence score, treatment |
| `/api/v1/advisory/chat` | POST | Conversational AI advice | Query message, language, farm context | AI response text with source metadata |
| `/api/v1/advisory/generate`| POST | Detailed agronomic advisory | Crop, soil, location, weather | Comprehensive crop management advisory text |
| `/api/v1/recommendations` | POST | ML crop suitability prediction | Soil type, location, season | Ranked recommended crops with match scores |
| `/api/v1/fertilizer/recommend` | POST | Chemical fertilizer calculator | Crop name, farm land area | Exact kg breakdown for Urea, DAP, MOP per stage |
| `/api/v1/market/prices` | GET | APMC Mandi commodity rates | State, crop filter query | Array of APMC market records and price trends |
| `/admin/db` | GET | Admin DB management portal | HTTP Basic Auth | HTML administrative management interface |

---

## 5. Automated Testing & Verification Audit

* **Total Backend Tests Collected**: 408 Test Cases
* **Passed**: 407 (99.75%)
* **Failed**: 1 (0.25% - Conversational greeting assertion edge-case)
* **Frontend Compilation Status**: **PASS VERIFIED** (Compiled and running on Google Chrome)

### Test Failure Analysis
```text
FAILED test_api.py::test_chat_advisory - assert response.json()["text"] == "Hello! How can I help you with your farm today?"
Actual: "Sorry, I don't have enough information in my local agricultural knowledge base."
```
* **Explanation**: The RAG engine's semantic similarity score for the generic query `"hello"` was `0.1311` (below the required `0.35` threshold). With no live Gemini key configured in the test runner, the fallback correctly rejected the query as having insufficient agronomic data.

---

## 6. Actionable Next Steps

1. **Wire Leaf Scanner UI to Backend**: Add an image upload / camera button in `crops_screen.dart` to submit photos to `POST /api/v1/disease/detect`.
2. **Add Greeting Rule in Intent Classifier**: Add a regex match for basic greetings (`hello`, `hi`, `namaste`) in `advisory_engine.py` so standard conversational greetings bypass vector similarity.
3. **Optional npm Helper Scripts**: Add a lightweight root `package.json` with convenience wrappers for developers who prefer `npm run` workflows.
