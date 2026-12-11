import os
from dotenv import load_dotenv
load_dotenv()
import sys
import time
import faulthandler
_log_dir = os.path.dirname(os.path.abspath(__file__))
if os.name != 'nt' and os.path.exists("/var"):
    if os.getenv("RENDER") or os.getenv("APP_ENV") == "production":
        _log_dir = "/var/data"

if _log_dir == "/var/data":
    try:
        os.makedirs(_log_dir, exist_ok=True)
    except Exception:
        _log_dir = os.path.dirname(os.path.abspath(__file__))

try:
    _err_file = open(os.path.join(_log_dir, "stderr.log"), "a", encoding="utf-8", buffering=1)
except Exception:
    _log_dir = os.path.dirname(os.path.abspath(__file__))
    try:
        _err_file = open(os.path.join(_log_dir, "stderr.log"), "a", encoding="utf-8", buffering=1)
    except Exception:
        _err_file = sys.stderr

if _err_file is not sys.stderr:
    sys.stderr = _err_file
    sys.stdout = _err_file
    try:
        faulthandler.enable(file=_err_file)
    except Exception:
        pass

_BASE_DIR = os.path.dirname(os.path.abspath(__file__))

os.environ["OMP_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["VECLIB_MAXIMUM_THREADS"] = "1"
os.environ["NUMEXPR_NUM_THREADS"] = "1"
os.environ["MALLOC_TRIM_THRESHOLD_"] = "65536"

def trim_memory():
    """Force Python garbage collection to release unused memory."""
    import gc
    gc.collect()


import logging
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, Depends, Request, status, APIRouter
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, HTMLResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from starlette.middleware.base import BaseHTTPMiddleware
from pydantic import BaseModel, Field
import json
import threading
from config import DB_PATH

# ── Logging ───────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

APP_ENV = os.getenv("APP_ENV", "production")

# Initialize FastAPI
app = FastAPI(
    title="Kisan Mitra AI Backend",
    description="Custom trained models API for Crop Recommendation, Suitability, Weather, Market Prices, Fertilizer, and Smart Farming",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

@app.get("/admin/db", response_class=HTMLResponse)
async def view_database_ui(token: str = None, table: str = None):
    if token != "Mani1610":
        return HTMLResponse(
            "<h3>Unauthorized</h3><p>Please provide a valid token in the URL query. e.g. <code>/admin/db?token=Mani1610</code></p>",
            status_code=401
        )
    
    import sqlite3
    from db_utils import get_db_connection
    
    try:
        conn = get_db_connection(DB_PATH)
        cursor = conn.cursor()
        
        # Get all tables
        cursor.execute("SELECT name FROM sqlite_master WHERE type='table';")
        tables = [row[0] for row in cursor.fetchall() if row[0] not in ("sqlite_sequence",)]
        
        # Get counts for each table
        table_counts = {}
        for t in tables:
            cursor.execute(f"SELECT COUNT(*) FROM {t}")
            table_counts[t] = cursor.fetchone()[0]
            
        selected_table = table if table in tables else (tables[0] if tables else None)
        headers = []
        rows = []
        
        if selected_table:
            cursor.execute(f"PRAGMA table_info({selected_table})")
            headers = [col[1] for col in cursor.fetchall()]
            cursor.execute(f"SELECT * FROM {selected_table} LIMIT 100")
            rows = cursor.fetchall()
            
        conn.close()
    except Exception as e:
        return HTMLResponse(f"<h3>Database Error</h3><p>{e}</p>", status_code=500)

    html_content = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <title>Kisan Mitra Database Viewer</title>
        <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;600;800&display=swap" rel="stylesheet">
        <style>
            body {{
                font-family: 'Outfit', sans-serif;
                background-color: #0B0F19;
                color: #E5E7EB;
                margin: 0;
                padding: 20px;
            }}
            .container {{
                max-width: 1280px;
                margin: 0 auto;
            }}
            header {{
                display: flex;
                justify-content: space-between;
                align-items: center;
                border-bottom: 1px solid #1F2937;
                padding-bottom: 20px;
                margin-bottom: 20px;
            }}
            h1 {{
                margin: 0;
                font-size: 24px;
                background: linear-gradient(135deg, #10B981, #3B82F6);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
            }}
            .btn-download {{
                background-color: #10B981;
                color: white;
                text-decoration: none;
                padding: 10px 18px;
                border-radius: 8px;
                font-weight: 600;
                font-size: 14px;
                transition: background-color 0.2s;
            }}
            .btn-download:hover {{
                background-color: #059669;
            }}
            .layout {{
                display: grid;
                grid-template-columns: 280px 1fr;
                gap: 24px;
            }}
            .sidebar {{
                background: #111827;
                border: 1px solid #1F2937;
                border-radius: 12px;
                padding: 16px;
                height: fit-content;
            }}
            .sidebar h2 {{
                font-size: 16px;
                margin-top: 0;
                color: #9CA3AF;
                border-bottom: 1px solid #1F2937;
                padding-bottom: 8px;
            }}
            .table-list {{
                list-style: none;
                padding: 0;
                margin: 0;
            }}
            .table-item {{
                margin-bottom: 8px;
            }}
            .table-link {{
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 10px 12px;
                color: #9CA3AF;
                text-decoration: none;
                border-radius: 8px;
                transition: all 0.2s;
                font-weight: 500;
            }}
            .table-link:hover {{
                background: #1F2937;
                color: #E5E7EB;
            }}
            .table-link.active {{
                background: rgba(59, 130, 246, 0.1);
                color: #3B82F6;
                border: 1px solid rgba(59, 130, 246, 0.2);
            }}
            .count-badge {{
                background: #1F2937;
                padding: 2px 8px;
                border-radius: 6px;
                font-size: 12px;
                color: #9CA3AF;
            }}
            .table-link.active .count-badge {{
                background: #3B82F6;
                color: #FFFFFF;
            }}
            .content {{
                background: #111827;
                border: 1px solid #1F2937;
                border-radius: 12px;
                padding: 24px;
                overflow-x: auto;
            }}
            .table-title {{
                margin-top: 0;
                font-size: 20px;
                color: #FFFFFF;
                display: flex;
                align-items: center;
                gap: 12px;
            }}
            .grid {{
                width: 100%;
                border-collapse: collapse;
                margin-top: 16px;
                font-size: 14px;
            }}
            .grid th {{
                text-align: left;
                padding: 12px;
                background: #1F2937;
                border-bottom: 2px solid #374151;
                font-weight: 600;
                color: #9CA3AF;
            }}
            .grid td {{
                padding: 12px;
                border-bottom: 1px solid #1F2937;
                color: #D1D5DB;
                white-space: nowrap;
                max-width: 300px;
                overflow: hidden;
                text-overflow: ellipsis;
            }}
            .grid tr:hover {{
                background: #1F2937;
            }}
            .empty-state {{
                text-align: center;
                color: #9CA3AF;
                padding: 48px 0;
            }}
        </style>
    </head>
    <body>
        <div class="container">
            <header>
                <div>
                    <h1>Kisan Mitra Live DB Viewer</h1>
                    <p style="margin: 4px 0 0 0; color: #9CA3AF; font-size: 14px;">Render Production Database Manager</p>
                </div>
                <a href="/admin/db/download?token={token}" class="btn-download">📥 Download Database (.db)</a>
            </header>
            
            <div class="layout">
                <div class="sidebar">
                    <h2>Database Tables</h2>
                    <ul class="table-list">
    """
    
    for t in tables:
        is_active = "active" if t == selected_table else ""
        html_content += f"""
                        <li class="table-item">
                            <a class="table-link {is_active}" href="/admin/db?token={token}&table={t}">
                                <span>📁 {t}</span>
                                <span class="count-badge">{table_counts[t]}</span>
                            </a>
                        </li>
        """
        
    html_content += f"""
                    </ul>
                </div>
                
                <div class="content">
    """
    
    if selected_table:
        html_content += f"""
                    <h2 class="table-title">📊 Table: {selected_table} <span style="font-size: 14px; color: #9CA3AF; font-weight: normal;">(Showing up to 100 rows)</span></h2>
                    <table class="grid">
                        <thead>
                            <tr>
        """
        for h in headers:
            html_content += f"<th>{h}</th>"
        html_content += """
                            </tr>
                        </thead>
                        <tbody>
        """
        if not rows:
            html_content += f"""
                            <tr>
                                <td colspan="{len(headers)}" class="empty-state">No data available in this table.</td>
                            </tr>
            """
        else:
            for r in rows:
                html_content += "<tr>"
                for val in r:
                    html_content += f"<td title='{str(val)}'>{str(val)}</td>"
                html_content += "</tr>"
        html_content += """
                        </tbody>
                    </table>
        """
    else:
        html_content += """
                    <div class="empty-state">No tables found in this database.</div>
        """
        
    html_content += """
                </div>
            </div>
        </div>
    </body>
    </html>
    """
    return HTMLResponse(html_content)

@app.get("/admin/db/download")
async def download_db_file(token: str = None):
    if token != "Mani1610":
        raise HTTPException(status_code=401, detail="Unauthorized")
    from fastapi.responses import FileResponse
    if not os.path.exists(DB_PATH):
        raise HTTPException(status_code=404, detail="Database file not found")
    return FileResponse(DB_PATH, filename="render_app_data.db", media_type="application/octet-stream")

@app.on_event("startup")
def startup_event():
    # ── SECURITY: Validate required secrets at startup ────────────────────
    _gemini_key = os.getenv("GEMINI_API_KEY")
    if not _gemini_key:
        logger.critical(
            "=" * 70 + "\n"
            "[STARTUP FAILURE] GEMINI_API_KEY environment variable is not set.\n"
            "  Backend will start but ALL Gemini fallback paths will be disabled.\n"
            "  Set the key before launching:\n"
            "    PowerShell : $env:GEMINI_API_KEY='AIzaSy...'\n"
            "    bash/Linux : export GEMINI_API_KEY='AIzaSy...'\n"
            "    .env file  : GEMINI_API_KEY=AIzaSy...   (never commit .env)\n"
            "=" * 70
        )
    else:
        # Mask key in logs: show first 8 + last 4 chars only
        masked = _gemini_key[:8] + "..." + _gemini_key[-4:]
        logger.info("[Startup] GEMINI_API_KEY loaded successfully. Key: %s", masked)

    # Setup/verify SQLite database schema
    try:
        from setup_database import init_db
        init_db()
    except Exception as e:
        logger.warning("[Startup] Database setup failed: %s", e)

    # ── Pre-warm models sequentially in background (Disabled for Low-Memory Deployment) ──
    logger.info("AI model preload disabled for low-memory deployment.")

    # ── Start async SQLite write worker ──────────────────────────────────
    from db_utils import _ensure_worker
    _ensure_worker()
    logger.info("[Startup] Async SQLite write worker started.")



# ── Security Headers Middleware (F-11) ────────────────────────────────────
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        import time
        request.state.start_time = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Content-Type-Options"]  = "nosniff"
        response.headers["X-Frame-Options"]          = "DENY"
        response.headers["X-XSS-Protection"]         = "1; mode=block"
        response.headers["Referrer-Policy"]          = "no-referrer"
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        response.headers["Permissions-Policy"]        = "geolocation=(), microphone=(), camera=()"
        return response

app.add_middleware(SecurityHeadersMiddleware)

# ── CORS — explicit origin allowlist (F-03) ───────────────────────────────
ALLOWED_ORIGINS = os.getenv(
    "CORS_ORIGINS",
    "https://kisan-mitra.vercel.app,https://kisan-mitra-murex.vercel.app,http://localhost:3000,http://localhost:8080",
).split(",")

# Explicitly ensure required Vercel and GitHub Pages origins are allowed
for vercel_origin in [
    "https://kisan-mitra-web-olive.vercel.app",
    "https://kisan-mitra-web.vercel.app",
    "https://kisan-mitra-web-durgakdm16-3687s-projects.vercel.app",
    "https://kisan-mitra-web-git-main-durgakdm16-3687s-projects.vercel.app",
    "https://kisan-mitra-murex.vercel.app",
    "https://durga1610.github.io",
]:
    if vercel_origin not in ALLOWED_ORIGINS:
        ALLOWED_ORIGINS.append(vercel_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"(https://(durga1610\.github\.io|kisan-mitra[\w-]*\.vercel\.app)|https?://(localhost|127\.0\.0\.1)(:\d+)?)",
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

# ── Rate Limiting (F-06) ──────────────────────────────────────────────────
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded
import sys

_is_testing = "pytest" in sys.modules or os.getenv("TESTING") == "1"
limiter = Limiter(key_func=get_remote_address, enabled=not _is_testing)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

@app.on_event("startup")
async def startup_event():
    logger.info("[Startup] Pre-loading Recommendation ML model binaries into memory...")
    try:
        from advisory_engine import _load_crop_recommendation_model
        _load_crop_recommendation_model()
        logger.info("[Startup] Recommendation ML model successfully pre-loaded.")
    except Exception as e:
        logger.error(f"[Startup] Failed to pre-load Recommendation ML model: {e}")

# ── Firebase Authentication (F-01) ────────────────────────────────────────
import firebase_admin
from firebase_admin import credentials as fb_credentials, auth as fb_auth
from google.oauth2 import id_token as google_id_token
from google.auth.transport import requests as google_auth_requests

_FIREBASE_PROJECT_ID = "kisanmitra-b9790"
_firebase_initialized = False
_google_auth_request = None


def _get_google_auth_request():
    global _google_auth_request
    if _google_auth_request is None:
        _google_auth_request = google_auth_requests.Request()
    return _google_auth_request


def _init_firebase():
    global _firebase_initialized
    if _firebase_initialized:
        return
    default_project_id = os.getenv("GOOGLE_CLOUD_PROJECT") or os.getenv("FIREBASE_PROJECT_ID") or _FIREBASE_PROJECT_ID
    try:
        firebase_json = os.getenv("FIREBASE_SERVICE_ACCOUNT_JSON")
        service_account_path = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "")
        initialized_from_creds = False
        if firebase_json and firebase_json.strip():
            try:
                sa_info = json.loads(firebase_json)
                if isinstance(sa_info, dict) and isinstance(sa_info.get("private_key"), str):
                    sa_info["private_key"] = sa_info["private_key"].replace("\\n", "\n")
                logger.info("[Auth] Initializing Firebase Admin SDK via FIREBASE_SERVICE_ACCOUNT_JSON.")
                cred = fb_credentials.Certificate(sa_info)
                firebase_admin.initialize_app(cred)
                initialized_from_creds = True
            except Exception as sa_exc:
                logger.warning("[Auth] FIREBASE_SERVICE_ACCOUNT_JSON init failed (%s); falling back to project %s.", sa_exc, default_project_id)
        elif service_account_path and os.path.exists(service_account_path):
            try:
                logger.info("[Auth] Initializing Firebase Admin SDK via FIREBASE_SERVICE_ACCOUNT_PATH: %s", service_account_path)
                cred = fb_credentials.Certificate(service_account_path)
                firebase_admin.initialize_app(cred)
                initialized_from_creds = True
            except Exception as path_exc:
                logger.warning("[Auth] FIREBASE_SERVICE_ACCOUNT_PATH init failed (%s); falling back to project %s.", path_exc, default_project_id)

        if not initialized_from_creds:
            project_id = default_project_id
            try:
                from cryptography.hazmat.primitives.asymmetric import rsa
                from cryptography.hazmat.primitives import serialization

                private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
                private_key_pem = private_key.private_bytes(
                    encoding=serialization.Encoding.PEM,
                    format=serialization.PrivateFormat.PKCS8,
                    encryption_algorithm=serialization.NoEncryption()
                ).decode("utf-8")

                dummy_info = {
                    "type": "service_account",
                    "project_id": project_id,
                    "private_key_id": "dummy_private_key_id",
                    "private_key": private_key_pem,
                    "client_email": f"firebase-adminsdk-dummy@{project_id}.iam.gserviceaccount.com",
                    "client_id": "123456789012345678901",
                    "auth_uri": "https://accounts.google.com/o/oauth2/auth",
                    "token_uri": "https://oauth2.googleapis.com/token",
                    "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
                    "client_x509_cert_url": f"https://www.googleapis.com/robot/v1/metadata/x509/firebase-adminsdk-dummy@{project_id}.iam.gserviceaccount.com"
                }

                cred = fb_credentials.Certificate(dummy_info)
                firebase_admin.initialize_app(cred)
                logger.info("[Auth] Firebase Admin SDK initialised successfully using dummy credentials for project: %s", project_id)
            except Exception as dummy_exc:
                logger.error("[Auth] Generating dummy credentials failed: %s. Falling back to default options.", dummy_exc)
                firebase_admin.initialize_app(options={"projectId": project_id})
        _firebase_initialized = True
        logger.info("[Auth] Firebase Admin SDK initialised successfully.")
    except Exception as exc:
        logger.error("[Auth] Firebase Admin SDK init failed: %s", exc)


_init_firebase()

_http_bearer = HTTPBearer(auto_error=False)


def _decode_firebase_token(token: str) -> Dict[str, Any]:
    """Verify Firebase JWT via Admin SDK, falling back to Google's public Firebase x509 certs for kisanmitra-b9790."""
    primary_exc: Optional[Exception] = None
    if _firebase_initialized:
        try:
            decoded = fb_auth.verify_id_token(token, clock_skew_seconds=30)
            decoded.setdefault("uid", decoded.get("user_id") or decoded.get("sub"))
            return decoded
        except Exception as exc:
            primary_exc = exc

    try:
        claims = google_id_token.verify_firebase_token(
            token,
            _get_google_auth_request(),
            audience=_FIREBASE_PROJECT_ID,
            clock_skew_in_seconds=30,
        )
        uid = claims.get("uid") or claims.get("user_id") or claims.get("sub")
        if not uid:
            raise ValueError("Verified Firebase token missing subject UID.")
        claims["uid"] = uid
        if primary_exc is not None:
            logger.info("[Auth Trace] Primary verify_id_token failed (%s); verified via Google Firebase certs for %s.", primary_exc, _FIREBASE_PROJECT_ID)
        return claims
    except Exception as cert_exc:
        if primary_exc is not None:
            raise ValueError(f"Primary error: {primary_exc}; Cert fallback error: {cert_exc}") from cert_exc
        raise cert_exc


async def verify_token(
    request: Request,
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(_http_bearer),
) -> Dict[str, Any]:
    """Validate a Firebase ID token. Raises HTTP 401 on failure."""
    import time
    auth_start = time.perf_counter()
    # 1. Log all received headers with masked Authorization token
    headers_dict = dict(request.headers)
    masked_headers = {}
    for k, v in headers_dict.items():
        if k.lower() == "authorization":
            if v.startswith("Bearer "):
                tok_val = v[7:]
                masked_val = "Bearer " + (tok_val[:10] + "..." + tok_val[-10:] if len(tok_val) > 20 else "...")
            else:
                masked_val = v[:10] + "..." if len(v) > 10 else "..."
            masked_headers[k] = masked_val
        else:
            masked_headers[k] = v

    logger.info("[Auth Trace] Backend received headers: %s", masked_headers)

    # 2. Check presence of credentials
    if not credentials or not credentials.credentials:
        logger.warning("[Auth Trace] Authentication failed: Authorization header missing or invalid format. Exact source of 401: HTTPBearer dependency returned None.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization header missing or invalid format.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    try:
        decoded = _decode_firebase_token(token)
        logger.info("[Auth Trace] Backend authentication result: SUCCESS. Authenticated User UID: %s", decoded.get("uid"))
        request.state.auth_time = time.perf_counter() - auth_start
        return decoded
    except Exception as exc:
        logger.warning("[Auth Trace] Backend authentication result: FAILED. Token verification failed: %s. Exact source of 401: verify_id_token raised Exception.", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )

# Security compliance alias
get_current_user = verify_token

# --- REQUEST AND RESPONSE SCHEMAS ---

class FarmContext(BaseModel):
    id: Optional[str] = None
    ownerId: Optional[str] = None
    name: Optional[str] = None
    location: Optional[str] = None
    district: Optional[str] = None
    state: Optional[str] = None
    soilType: Optional[str] = None
    waterAvailability: Optional[str] = None
    landArea: Optional[float] = None
    plantedCrops: Optional[List[str]] = []
    plantedCropDetails: Optional[List[Dict[str, Any]]] = None


class WeatherContext(BaseModel):
    condition: str
    temperature: float
    season: str
    humidity: Optional[float] = None
    windSpeed: Optional[float] = None
    rainChance: Optional[float] = None

# ── Request / Response Schemas (F-17: input length constraints) ───────────
class RecommendationRequest(BaseModel):
    farm:                 FarmContext
    weather:              WeatherContext
    availableMarketCrops: List[str] = Field(..., max_length=100)
    language:             str       = Field("en", max_length=10)

class SuitabilityRequest(BaseModel):
    cropName: str       = Field(..., min_length=1, max_length=100)
    farm:     FarmContext

class ReasoningRequest(BaseModel):
    cropName:    str           = Field(..., min_length=1, max_length=100)
    farm:        FarmContext
    weather:     WeatherContext
    marketTrend: str           = Field(..., min_length=1, max_length=500)
    language:    str           = Field("en", max_length=10)

class CropRecommendationPredictRequest(BaseModel):
    farm:    Optional[FarmContext]    = None
    weather: Optional[WeatherContext] = None

class FertilizerRecommendRequest(BaseModel):
    farmId:      str          = Field(..., min_length=1, max_length=100)
    cropId:      str          = Field(..., min_length=1, max_length=100)
    plantedDate: Optional[str]= Field(None, max_length=30)

class CropValidationRequest(BaseModel):
    farmId:   str = Field(..., min_length=1, max_length=100)
    cropName: str = Field(..., min_length=1, max_length=100)
    farm:     Optional[FarmContext] = None

class AuditLogRequest(BaseModel):
    farmId:          str   = Field(..., min_length=1, max_length=100)
    cropName:        str   = Field(..., min_length=1, max_length=100)
    suitabilityScore: float
    reasons:         str   = Field(..., min_length=1, max_length=2000)
    ignoredWarning:  bool

# --- ENDPOINTS ---
router = APIRouter()

@router.get("/")
# PUBLIC_ENDPOINT_ALLOWED
def read_root():
    return {"status": "ok", "message": "Kisan Mitra Custom AI Server is running"}

@router.get("/healthz")
# PUBLIC_ENDPOINT_ALLOWED
def healthz():
    return {"status": "ok"}

def _wmo_to_owm(code: int) -> tuple:
    """Maps WMO weather interpretation codes to OpenWeather-compatible (main, icon, description)."""
    if code == 0:
        return ("Clear", "01d", "clear sky")
    if code in (1, 2):
        return ("Clouds", "02d", "partly cloudy")
    if code == 3:
        return ("Clouds", "04d", "overcast clouds")
    if code in (45, 48):
        return ("Mist", "50d", "fog")
    if code in (51, 53, 55, 56, 57):
        return ("Drizzle", "09d", "light drizzle")
    if code in (61, 63, 65, 66, 67, 80, 81, 82):
        return ("Rain", "10d", "rain")
    if code in (71, 73, 75, 77, 85, 86):
        return ("Snow", "13d", "snow")
    if code in (95, 96, 99):
        return ("Thunderstorm", "11d", "thunderstorm")
    return ("Clouds", "03d", "scattered clouds")


_REVERSE_GEOCODE_CACHE: Dict[tuple, str] = {}


def _reverse_geocode_place(lat: float, lon: float) -> str:
    """Resolves a human-readable locality name via OpenStreetMap Nominatim (cached by ~110m grid)."""
    import urllib.request
    import ssl
    cache_key = (round(lat, 3), round(lon, 3))
    cached = _REVERSE_GEOCODE_CACHE.get(cache_key)
    if cached:
        return cached
    try:
        ctx = ssl.create_default_context()
        url = f"https://nominatim.openstreetmap.org/reverse?format=json&lat={lat}&lon={lon}&zoom=14&addressdetails=1"
        req = urllib.request.Request(url, headers={"User-Agent": "KisanMitraBackend/1.0"})
        with urllib.request.urlopen(req, context=ctx, timeout=4.0) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            addr = data.get("address", {})
            place = addr.get("village") or addr.get("town") or addr.get("city") or addr.get("state_district") or addr.get("county")
            state = addr.get("state")
            resolved = None
            if place and state:
                resolved = f"{place}, {state}"
            elif place:
                resolved = place
            if resolved:
                if len(_REVERSE_GEOCODE_CACHE) >= 512:
                    _REVERSE_GEOCODE_CACHE.clear()
                _REVERSE_GEOCODE_CACHE[cache_key] = resolved
                return resolved
    except Exception as exc:
        logger.debug("[Weather] Nominatim reverse geocode skipped: %s", exc)
    return f"{lat:.2f}, {lon:.2f}"


def fetch_open_meteo_weather(lat: float, lon: float, lang: str) -> dict:
    """Fetches real live current weather and 7-day forecast from Open-Meteo (no API key required)."""
    import urllib.request
    import ssl
    from datetime import datetime

    ctx = ssl.create_default_context()
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
        "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code"
        "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,"
        "relative_humidity_2m_mean,wind_speed_10m_max"
        "&wind_speed_unit=kmh&timezone=auto&forecast_days=7"
    )
    last_err = None
    om = None
    for attempt in range(2):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "KisanMitraBackend/1.0"})
            with urllib.request.urlopen(req, context=ctx, timeout=12.0) as resp:
                om = json.loads(resp.read().decode("utf-8"))
            break
        except Exception as err:
            last_err = err
            logger.warning("[Weather Proxy] Open-Meteo attempt %d failed: %s", attempt + 1, err)
    if om is None:
        raise last_err if last_err else RuntimeError("Open-Meteo request failed")

    current = om.get("current", {})
    daily = om.get("daily", {})

    curr_code = int(current.get("weather_code", 0) or 0)
    curr_cond, curr_icon, curr_desc = _wmo_to_owm(curr_code)
    curr_temp = float(current.get("temperature_2m", 0.0))
    curr_hum = float(current.get("relative_humidity_2m", 0.0))
    curr_wind = float(current.get("wind_speed_10m", 0.0))

    times = daily.get("time", [])
    codes = daily.get("weather_code", [])
    t_maxs = daily.get("temperature_2m_max", [])
    t_mins = daily.get("temperature_2m_min", [])
    pops = daily.get("precipitation_probability_max", [])
    hums = daily.get("relative_humidity_2m_mean", [])
    winds = daily.get("wind_speed_10m_max", [])

    forecast_list = []
    for i, date_str in enumerate(times):
        dt_ts = int(datetime.strptime(date_str, "%Y-%m-%d").replace(hour=12).timestamp())
        d_code = int(codes[i]) if i < len(codes) and codes[i] is not None else curr_code
        d_cond, d_icon, d_desc = _wmo_to_owm(d_code)
        d_tmin = float(t_mins[i]) if i < len(t_mins) and t_mins[i] is not None else curr_temp
        d_tmax = float(t_maxs[i]) if i < len(t_maxs) and t_maxs[i] is not None else curr_temp
        d_pop = float(pops[i]) / 100.0 if i < len(pops) and pops[i] is not None else 0.0
        d_hum = float(hums[i]) if i < len(hums) and hums[i] is not None else curr_hum
        d_wind = float(winds[i]) if i < len(winds) and winds[i] is not None else curr_wind
        forecast_list.append({
            "dt": dt_ts,
            "main": {
                "temp": round((d_tmin + d_tmax) / 2.0, 1),
                "temp_min": d_tmin,
                "temp_max": d_tmax,
                "humidity": d_hum,
            },
            "wind": {"speed": d_wind},
            "weather": [{"main": d_cond, "icon": d_icon, "description": d_desc}],
            "pop": d_pop,
        })

    curr_pop = forecast_list[0]["pop"] if forecast_list else 0.0
    t_min_today = forecast_list[0]["main"]["temp_min"] if forecast_list else curr_temp
    t_max_today = forecast_list[0]["main"]["temp_max"] if forecast_list else curr_temp

    return {
        "main": {
            "temp": curr_temp,
            "humidity": curr_hum,
            "temp_min": t_min_today,
            "temp_max": t_max_today,
        },
        "wind": {"speed": curr_wind},
        "weather": [{"main": curr_cond, "icon": curr_icon, "description": curr_desc}],
        "pop": curr_pop,
        "name": _reverse_geocode_place(lat, lon),
        "forecast_list": forecast_list,
        "source": "OPEN_METEO_LIVE",
    }

@router.get("/api/v1/weather")
@limiter.limit("60/minute")
async def get_weather(
    request: Request,
    lat: float,
    lon: float,
    lang: str = "en",
    user: Dict = Depends(get_current_user),
):
    import urllib.request
    import ssl

    api_key = os.getenv("OPENWEATHER_API_KEY")
    logger.info("[Weather Proxy] Request from uid=%s lat=%s lon=%s", user.get("uid"), lat, lon)

    if api_key and api_key != "YOUR_OPENWEATHER_API_KEY" and api_key.strip():
        try:
            ctx = ssl.create_default_context()
            url_weather = f"https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={api_key}&units=metric&lang={lang}"
            url_forecast = f"https://api.openweathermap.org/data/2.5/forecast?lat={lat}&lon={lon}&appid={api_key}&units=metric&lang={lang}"

            req_w = urllib.request.Request(url_weather, headers={"User-Agent": "KisanMitraBackend/1.0"})
            with urllib.request.urlopen(req_w, context=ctx, timeout=8.0) as response:
                weather_data = json.loads(response.read().decode('utf-8'))

            req_f = urllib.request.Request(url_forecast, headers={"User-Agent": "KisanMitraBackend/1.0"})
            with urllib.request.urlopen(req_f, context=ctx, timeout=8.0) as response:
                forecast_data = json.loads(response.read().decode('utf-8'))

            forecast_list = forecast_data.get("list", [])
            pop = forecast_list[0].get("pop", 0.0) if forecast_list else 0.0
            wind_obj = dict(weather_data.get("wind", {}))
            if "speed" in wind_obj and wind_obj["speed"] is not None:
                wind_obj["speed"] = round(float(wind_obj["speed"]) * 3.6, 1)
            for item in forecast_list:
                if isinstance(item.get("wind"), dict) and item["wind"].get("speed") is not None:
                    item["wind"]["speed"] = round(float(item["wind"]["speed"]) * 3.6, 1)

            return {
                "main": weather_data.get("main", {}),
                "wind": wind_obj,
                "weather": weather_data.get("weather", []),
                "pop": pop,
                "name": weather_data.get("name", "Unknown Location"),
                "forecast_list": forecast_list,
                "source": "OPENWEATHER_LIVE",
            }
        except Exception as e:
            logger.warning("[Weather Proxy] OpenWeatherMap failed (%s). Falling back to Open-Meteo live API.", e)

    try:
        return fetch_open_meteo_weather(lat, lon, lang)
    except Exception as om_err:
        logger.error("[Weather Proxy] Open-Meteo live weather fetch failed: %s", om_err)
        raise HTTPException(
            status_code=503,
            detail="Live weather service is currently unavailable. Please check network connectivity and retry.",
        )

# --- DYNAMIC CROP RECOMMENDATION CONFIGS & HELPERS ---
CROP_METADATA_EXTENDED = {
    "tomato": {
        "marketDemand": "High",
        "expectedProfit": "₹60,000 - ₹80,000 / Acre",
        "growthPeriod": "60-90 Days"
    },
    "rice": {
        "marketDemand": "High",
        "expectedProfit": "₹55,000 - ₹75,000 / Acre",
        "growthPeriod": "120-140 Days"
    },
    "paddy": {
        "marketDemand": "High",
        "expectedProfit": "₹55,000 - ₹75,000 / Acre",
        "growthPeriod": "120-140 Days"
    },
    "cotton": {
        "marketDemand": "High",
        "expectedProfit": "₹50,000 - ₹70,000 / Acre",
        "growthPeriod": "150-180 Days"
    },
    "wheat": {
        "marketDemand": "High",
        "expectedProfit": "₹40,000 - ₹60,000 / Acre",
        "growthPeriod": "120-130 Days"
    },
    "maize": {
        "marketDemand": "Medium",
        "expectedProfit": "₹35,000 - ₹50,000 / Acre",
        "growthPeriod": "90-110 Days"
    },
    "corn": {
        "marketDemand": "Medium",
        "expectedProfit": "₹35,000 - ₹50,000 / Acre",
        "growthPeriod": "90-110 Days"
    },
    "potato": {
        "marketDemand": "Medium",
        "expectedProfit": "₹45,000 - ₹60,000 / Acre",
        "growthPeriod": "90-120 Days"
    },
    "mustard": {
        "marketDemand": "High",
        "expectedProfit": "₹40,000 - ₹55,000 / Acre",
        "growthPeriod": "100-120 Days"
    },
    "sugarcane": {
        "marketDemand": "High",
        "expectedProfit": "₹70,000 - ₹95,000 / Acre",
        "growthPeriod": "300-360 Days"
    },
    "soybean": {
        "marketDemand": "High",
        "expectedProfit": "₹45,000 - ₹65,000 / Acre",
        "growthPeriod": "90-110 Days"
    }
}

@router.post("/api/v1/crop-recommendation/predict")
@limiter.limit("60/minute")
async def predict_crop_recommendation(request: Request, body: CropRecommendationPredictRequest, user: Dict = Depends(get_current_user)):
    """
    Exposes the trained RandomForest model as an inference endpoint.
    Automatically retrieves farm and weather context where necessary.
    """
    from advisory_engine import extract_prediction_features, predict_crop_recommendations
    # Extract prediction features from farm & weather contexts
    features = extract_prediction_features(body.farm, body.weather)
    
    # Run prediction
    try:
        recommendations = predict_crop_recommendations(features)
    except Exception as e:
        logger.error(f"[predict_crop_recommendation] Model prediction error: {e}")
        recommendations = None
        
    if not recommendations:
        # Return a safe default recommendation list instead of raising HTTP 503
        logger.warning("[predict_crop_recommendation] ML model returned empty recommendations or failed. Returning safe defaults.")
        recommendations = [
            {"crop": "wheat", "score": 85},
            {"crop": "rice", "score": 80},
            {"crop": "maize", "score": 75},
            {"crop": "cotton", "score": 70},
            {"crop": "mustard", "score": 65}
        ]
        
    return {
        "top_recommendations": recommendations[:3]
    }

@router.post("/api/v1/advisory/recommendations")
@router.post("/api/v1/recommendations")
@limiter.limit("60/minute")
async def generate_recommendations(request: Request, body: RecommendationRequest, user: Dict = Depends(get_current_user)):
    """
    Suggests the top crops dynamically based on farm soil, weather, water availability, location, and existing crops.
    Uses the trained RandomForest model.
    """
    t_start = time.perf_counter()
    logger.info("[PERF BACKEND] START /api/v1/recommendations | Request received & auth completed")
    try:
        res = await _generate_recommendations_inner(request, body, user, t_start)
        t_total = (time.perf_counter() - t_start) * 1000.0
        logger.info(f"[PERF BACKEND] END /api/v1/recommendations | Total request time: {t_total:.2f} ms")
        return res
    except Exception as e:
        logger.error(f"[generate_recommendations] Error generating recommendations: {e}. Returning safe defaults.")
        return [
            {
                "cropName": "Wheat",
                "marketDemand": "High",
                "expectedProfit": "₹45,000 - ₹65,000 / Acre",
                "growthPeriod": "120 Days",
                "matchReason": "Safe default crop suitable for alluvial and loamy soils.",
                "suitabilityScore": 0.85,
                "source": "DEFAULT_FALLBACK"
            },
            {
                "cropName": "Tomato",
                "marketDemand": "High",
                "expectedProfit": "₹50,000 - ₹70,000 / Acre",
                "growthPeriod": "90 Days",
                "matchReason": "Safe default crop suitable for black and clay soils.",
                "suitabilityScore": 0.80,
                "source": "DEFAULT_FALLBACK"
            }
        ]
    finally:
        trim_memory()

async def _generate_recommendations_inner(request: Request, body: RecommendationRequest, user: Dict, t_start: float = None):
    import time
    if t_start is None:
        t_start = time.perf_counter()
    lang = body.language.upper()
    
    from advisory_engine import extract_prediction_features, predict_crop_recommendations
    
    t_feat_start = time.perf_counter()
    features = extract_prediction_features(body.farm, body.weather)
    t_feat_elapsed = (time.perf_counter() - t_feat_start) * 1000.0
    logger.info(f"[PERF BACKEND] Feature extraction completed | Elapsed: {t_feat_elapsed:.2f} ms")
    
    t_ml_start = time.perf_counter()
    try:
        ml_recs = predict_crop_recommendations(features)
    except Exception as e_ml:
        logger.warning(f"[generate_recommendations] ML prediction failed: {e_ml}")
        ml_recs = []
    t_ml_elapsed = (time.perf_counter() - t_ml_start) * 1000.0
    logger.info(f"[PERF BACKEND] ML prediction completed | Elapsed: {t_ml_elapsed:.2f} ms | Recs count: {len(ml_recs)}")
    
    # Calibrate Random Forest multi-class probabilities (22 classes sum to 1.0) into match scores
    has_good_recs = bool(ml_recs and any(r.get("score", 0) >= 15 for r in ml_recs))
    from advisory_engine import CROP_METADATA_CATALOG
    from services.regional_suitability import calculate_suitability

    source = "ML_MODEL"
    scores_map = {}
    if has_good_recs:
        logger.info("[PERF BACKEND] Using Random Forest ML recommendations directly.")
        for rank_idx, r in enumerate(ml_recs):
            raw_s = int(r.get("score", 0))
            calibrated = max(55, min(95, 62 + int(raw_s * 0.9) - rank_idx * 4))
            scores_map[r["crop"].lower()] = calibrated
    else:
        logger.info("[PERF BACKEND] ML model unavailable/low signal; checking Gemini fallback.")
        source = "LOCAL_ENGINE"
        t_gemini_start = time.perf_counter()
        try:
            from services.gemini_fallback import generate_crop_recommendations
            import sqlite3
            user_uid = user.get("uid", "anonymous")
            state = getattr(body.farm, "state", None) or "Punjab"
            district = getattr(body.farm, "district", None) or "Ludhiana"
            loc = body.farm.location or ""
            if "," in loc:
                parts = [p.strip() for p in loc.split(",") if p.strip()]
                if len(parts) >= 2:
                    district = parts[-2]
                    state = parts[-1]
                elif len(parts) == 1:
                    state = parts[0]
            market_data = []
            try:
                conn = sqlite3.connect(DB_PATH)
                conn.row_factory = sqlite3.Row
                cursor = conn.cursor()
                cursor.execute("SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name='market_prices'")
                if cursor.fetchone()[0] > 0:
                    cursor.execute("SELECT * FROM market_prices WHERE state = ?", (state,))
                    market_data = [dict(r) for r in cursor.fetchall()]
                conn.close()
            except Exception:
                pass
            weather_ctx = {
                "temperature": body.weather.temperature,
                "humidity": body.weather.humidity or 60.0,
                "rainfall": body.weather.rainChance or 500.0,
                "season": body.weather.season or "Kharif",
            }
            gemini_recs = generate_crop_recommendations(
                state=state, district=district, weather=weather_ctx,
                soil=body.farm.soilType or "Alluvial", water=body.farm.waterAvailability or "Medium",
                land_area=body.farm.landArea or 5.0, market_data=market_data, user_uid=user_uid,
            )
            if gemini_recs and all(item.get("source") != "GEMINI_QUOTA_EXCEEDED" for item in gemini_recs):
                scores_map = {item["crop_name"].lower(): int(item["suitability_score"]) for item in gemini_recs}
                source = "GEMINI_FALLBACK"
            else:
                scores_map = {r["crop"].lower(): max(55, min(95, 62 + int(r.get("score", 0)))) for r in ml_recs}
        except Exception as e_fallback:
            logger.warning(f"[PERF BACKEND] Gemini recommendation fallback skipped: {e_fallback}")
            scores_map = {r["crop"].lower(): max(55, min(95, 62 + int(r.get("score", 0)))) for r in ml_recs}

    try:
        farm_ctx_dict = body.farm.model_dump()
    except AttributeError:
        farm_ctx_dict = body.farm.dict()
    if not farm_ctx_dict.get("state") or not farm_ctx_dict.get("district"):
        loc_parts = [p.strip() for p in str(farm_ctx_dict.get("location") or "").split(",") if p.strip()]
        if len(loc_parts) >= 2 and not farm_ctx_dict.get("district"):
            farm_ctx_dict["district"] = loc_parts[-2]
        if len(loc_parts) >= 1 and not farm_ctx_dict.get("state"):
            farm_ctx_dict["state"] = loc_parts[-1]
    weather_ctx_dict = {
        "temperature": body.weather.temperature,
        "humidity": body.weather.humidity or 65.0,
        "season": body.weather.season,
        "rainChance": body.weather.rainChance or 0.0,
    }

    # Combine Random Forest top predictions with available market crops (deduplicated)
    seen_crops = set()
    candidate_crops = []
    for ml_item in ml_recs[:4]:
        ml_name = str(ml_item.get("crop") or ml_item.get("cropName") or "").strip().title()
        if ml_name and ml_name.lower() not in seen_crops:
            seen_crops.add(ml_name.lower())
            candidate_crops.append(ml_name)

    for m_crop in (body.availableMarketCrops or []):
        mc_clean = str(m_crop).strip()
        if mc_clean and mc_clean.lower() not in seen_crops:
            seen_crops.add(mc_clean.lower())
            candidate_crops.append(mc_clean)

    if not candidate_crops:
        candidate_crops = ["Tomato", "Paddy Rice", "Cotton", "Wheat", "Maize", "Potato", "Yellow Mustard", "Sugarcane"]

    results = []
    for crop in candidate_crops:
        c_lower = crop.lower()
        model_key = None
        for k in ["tomato", "rice", "paddy", "cotton", "wheat", "maize", "corn", "potato", "mustard", "sugarcane", "soybean", "mango", "banana", "papaya", "watermelon", "muskmelon", "mothbeans", "mungbean", "blackgram", "lentil", "chickpea", "kidneybeans", "pigeonpeas", "pomegranate", "grapes", "apple", "orange", "coconut", "coffee", "jute"]:
            if k in c_lower or c_lower in k:
                if k == "paddy":
                    model_key = "rice"
                elif k == "corn":
                    model_key = "maize"
                else:
                    model_key = k
                break

        item_source = source
        if model_key and model_key in scores_map:
            score_val = scores_map[model_key]
        elif c_lower in scores_map:
            score_val = scores_map[c_lower]
        else:
            reg = calculate_suitability(body.farm.id or "default", model_key or c_lower, farm_context=farm_ctx_dict, weather_context=weather_ctx_dict)
            score_val = int(reg.get("score", 68))
            item_source = "LOCAL_ENGINE"

        suitability_score = round(float(score_val / 100.0), 2)

        profile_key = model_key or c_lower
        meta = CROP_METADATA_CATALOG.get(profile_key) or CROP_METADATA_EXTENDED.get(profile_key) or {
            "marketDemand": "High",
            "expectedProfit": "₹45,000 - ₹70,000 / Acre",
            "growthPeriod": "90-120 Days",
        }
        
        demand = meta["marketDemand"]
        profit = meta["expectedProfit"]
        growth = meta["growthPeriod"]
        
        # Match reason based on suitability score
        soil = body.farm.soilType or "Alluvial"
        water = body.farm.waterAvailability or "Medium"
        temp = body.weather.temperature
        season = body.weather.season
        
        # Check if already active
        is_active = False
        planted = body.farm.plantedCrops or []
        for pc in planted:
            pc_clean = pc.lower()
            if model_key and (model_key in pc_clean or pc_clean in model_key):
                is_active = True
                break
            elif c_lower in pc_clean or pc_clean in c_lower:
                is_active = True
                break
                
        reason = f"Good choice. Fits well with {soil.title()} soil and seasonal conditions."
        if is_active:
            reason = f"Already growing on your farm. Consider rotating crops to protect soil fertility."
        elif suitability_score > 0.8:
            reason = f"Highly recommended. Extremely compatible with {soil.title()} soil and {water.lower()} water availability at {temp}°C."
        elif suitability_score < 0.4:
            reason = f"Not highly recommended for your current soil or seasonal conditions."
            
        # Translate to Hindi if lang is HINDI
        if lang == "HINDI":
            demand_tr = "उच्च" if demand == "High" else ("मध्यम" if demand == "Medium" else "कम")
            profit_tr = profit.replace("/ Acre", "/ एकड़").replace("Acre", "एकड़")
            growth_tr = growth.replace("Days", "दिन").replace("Day", "दिन")
            
            reason_tr = f"आपकी {soil} मिट्टी और {water.lower()} पानी की उपलब्धता के लिए {season} मौसम में एक अच्छा विकल्प।"
            if is_active:
                reason_tr = "आपके खेत पर पहले से ही उगाई जा रही है। मिट्टी की उर्वरता बनाए रखने के लिए फसल चक्र पर विचार करें।"
            elif suitability_score > 0.8:
                reason_tr = f"अत्यधिक अनुशंसित। {soil} मिट्टी और {temp}°C पर {water.lower()} पानी की उपलब्धता के साथ बहुत अनुकूल।"
            elif suitability_score < 0.4:
                reason_tr = f"आपकी वर्तमान मिट्टी या मौसमी परिस्थितियों के लिए अत्यधिक अनुशंसित नहीं है।"
                
            results.append({
                "cropName": crop,
                "marketDemand": demand_tr,
                "expectedProfit": profit_tr,
                "growthPeriod": growth_tr,
                "matchReason": reason_tr,
                "suitabilityScore": suitability_score,
                "source": item_source
            })
        else:
            results.append({
                "cropName": crop,
                "marketDemand": demand,
                "expectedProfit": profit,
                "growthPeriod": growth,
                "matchReason": reason,
                "suitabilityScore": suitability_score,
                "source": item_source
            })
            
    results.sort(key=lambda x: x["suitabilityScore"], reverse=True)
    return results[:5]


@router.post("/api/v1/advisory/suitability")
@limiter.limit("60/minute")
async def check_suitability(request: Request, body: SuitabilityRequest, user: Dict = Depends(get_current_user)):
    """
    Checks if a crop is suitable for planting under the farmer's soil and water conditions.
    """
    crop = body.cropName.lower()
    soil = (body.farm.soilType or "").lower()
    water = (body.farm.waterAvailability or "").lower()

    if "rice" in crop or "paddy" in crop or "धान" in crop:
        if "sandy" in soil:
            return {"suitable": False, "reason": "Paddy Rice requires clayey or alluvial soil with high water retention; sandy soil drains too quickly."}
        if "low" in water:
            return {"suitable": False, "reason": "Paddy Rice is a water-intensive crop; planting with Low water availability carries a high risk of crop failure."}

    if "cotton" in crop or "कपास" in crop:
        if "sandy" in soil:
            return {"suitable": False, "reason": "Cotton is not suited for quick-draining sandy soils; black or rich clay soils are recommended."}

    return {"suitable": True, "reason": "YES"}


@router.post("/api/v1/advisory/reasoning")
@limiter.limit("60/minute")
async def generate_reasoning(request: Request, body: ReasoningRequest, user: Dict = Depends(get_current_user)):
    """
    Generates a one-sentence reasoning for crop suitability.
    """
    lang = body.language.upper()
    crop = body.cropName
    soil = body.farm.soilType or "Alluvial"
    
    if lang == "HINDI":
        return {"text": f"आपके स्थान पर {soil} मिट्टी और बाजार की मांग के आधार पर {crop} उगाना एक बहुत ही समझदारी भरा और फायदेमंद निर्णय है।"}
    else:
        return {"text": f"Growing {crop} is a smart choice now due to strong local market demand and excellent suitability with your {soil} soil."}


@router.post("/api/v1/fertilizer/recommend")
@router.post("/api/v1/fertilizer")
@limiter.limit("60/minute")
async def recommend_fertilizer(request: Request, body: FertilizerRecommendRequest, user: Dict = Depends(get_current_user)):
    """
    Generates dynamic fertilizer recommendations based on real farm, weather, soil and disease conditions.
    """
    try:
        from fertilizer_engine import get_fertilizer_recommendation
        farm_context = None
        if body.plantedDate:
            farm_context = {
                "plantedCrops": [
                    {
                        "cropName": body.cropId,
                        "plantedDate": body.plantedDate
                    }
                ]
            }
        result = get_fertilizer_recommendation(body.farmId, body.cropId, farm_context=farm_context)
        return result
    except Exception as e:
        logger.error(f"[Fertilizer] Recommendation failed for '{body.cropId}': {e}. Returning safe default.")
        # Never return HTTP 500 — return a safe default so the UI always shows something useful
        return {
            "crop": body.cropId,
            "stage": "Vegetative",
            "age": 0,
            "recommendation": "Apply balanced NPK fertilizer (19:19:19) at 2.5 kg/acre",
            "dosage": "2.5 kg/acre",
            "reason": (
                f"Balanced NPK 19:19:19 provides equal nitrogen, phosphorus, and potassium "
                f"to support healthy growth of {body.cropId}. Supplement with well-rotted farmyard "
                f"manure (FYM) at 5 tonnes/acre for improved soil health."
            ),
            "warnings": [],
            "schedule": [
                {"stage": "Vegetative", "fertilizer": "NPK 19:19:19", "dosage": "2.5 kg/acre"},
                {"stage": "Flowering", "fertilizer": "DAP + Potash", "dosage": "1.5 kg/acre each"},
            ],
            "source": "DEFAULT_FALLBACK",
        }


def _extract_farm_dict_for_validation(body: CropValidationRequest) -> Optional[dict]:
    if not body.farm:
        return None
    try:
        farm_dict = body.farm.model_dump()
    except AttributeError:
        farm_dict = body.farm.dict()
    loc = str(farm_dict.get("location") or "")
    parts = [p.strip() for p in loc.split(",") if p.strip()]
    if not farm_dict.get("district") and len(parts) >= 2:
        farm_dict["district"] = parts[-2]
    if not farm_dict.get("state") and len(parts) >= 1:
        farm_dict["state"] = parts[-1]
    return farm_dict


@router.post("/api/v1/crops/validate-before-planting")
@limiter.limit("60/minute")
async def validate_crop_before_planting(request: Request, body: CropValidationRequest, user: Dict = Depends(get_current_user)):
    """
    Validates crop suitability based on the farm location, soil, water availability,
    season, weather, and crop rotation conflict constraints.
    """
    try:
        from suitability_engine import evaluate_crop_suitability
        result = evaluate_crop_suitability(body.farmId, body.cropName, farm_context=_extract_farm_dict_for_validation(body))
        return result
    except Exception as e:
        logger.error(f"[CropValidation] Suitability check failed for '{body.cropName}': {e}")
        # Graceful fallback — never return 500 to client
        return {
            "cropName": body.cropName,
            "score": 50,
            "suitable": True,
            "suitabilityScore": 50,
            "recommendation": "PROCEED_WITH_CAUTION",
            "reasons": ["Could not evaluate suitability — proceed based on local field assessment."],
            "source": "DEFAULT_FALLBACK",
        }


@router.post("/api/v1/crops/regional-suitability")
@limiter.limit("60/minute")
async def regional_suitability(request: Request, body: CropValidationRequest, user: Dict = Depends(get_current_user)):
    """
    Evaluates 6-factor regional crop suitability with hard blocks.
    """
    try:
        from services.regional_suitability import calculate_suitability
        result = calculate_suitability(body.farmId, body.cropName, farm_context=_extract_farm_dict_for_validation(body))
        return result
    except Exception as e:
        logger.error(f"[RegionalSuitability] Check failed for '{body.cropName}': {e}")
        # Graceful fallback — never return 500 to client
        return {
            "cropName": body.cropName,
            "score": 50,
            "suitable": True,
            "suitabilityScore": 50,
            "recommendation": "PROCEED_WITH_CAUTION",
            "reasons": ["Regional suitability service unavailable. Please consult local agricultural department."],
            "source": "DEFAULT_FALLBACK",
        }


@router.post("/api/v1/crops/audit-log")
@limiter.limit("60/minute")
async def log_crop_suitability_audit(
    request: Request,
    body: AuditLogRequest,
    user: Dict = Depends(get_current_user),
):
    """
    Stores an audit logging record when a farmer plants a crop, documenting
    whether they ignored suitability warnings.
    """
    import sqlite3
    from datetime import datetime

    # F-12: Validate that the farmId belongs to the authenticated user.
    # Look up the farm owner from the database and compare against the token uid.
    authenticated_uid = user.get("uid", "")
    db_path = DB_PATH
    row = None
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute("SELECT owner_id FROM farms WHERE id = ?", (body.farmId,))
        row = cursor.fetchone()
    except Exception as exc:
        # Log but allow the audit to proceed — non-critical ownership check
        logger.warning(f"[Audit] DB ownership check failed for farm '{body.farmId}': {exc}. Proceeding with audit.")
    finally:
        try:
            conn.close()
        except Exception:
            pass

    if row is None:
        raise HTTPException(status_code=404, detail=f"Farm '{body.farmId}' not found.")

    farm_owner = row[0]
    # Strict validation: owner matches authenticated uid
    if farm_owner != authenticated_uid:
        logger.warning(
            "[IDOR] uid=%s attempted to write audit log for farm=%s owned by uid=%s",
            authenticated_uid, body.farmId, farm_owner,
        )
        raise HTTPException(
            status_code=403,
            detail="You do not have permission to write audit records for this farm.",
        )

    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute(
            """
            INSERT INTO crop_suitability_audit
            (farm_id, crop_name, suitability_score, reasons, ignored_warning, timestamp)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (
                body.farmId,
                body.cropName,
                body.suitabilityScore,
                body.reasons,
                1 if body.ignoredWarning else 0,
                datetime.now().isoformat(),
            ),
        )
        conn.commit()
        logger.info("[Audit] uid=%s logged crop=%s farm=%s", authenticated_uid, body.cropName, body.farmId)
        return {"status": "success", "message": "Suitability audit logged successfully"}
    except Exception as exc:
        logger.error(f"[Audit] Audit log insert failed: {exc}. Returning best-effort success.")
        return {"status": "partial", "message": "Audit record could not be saved, but your crop planting can proceed."}
    finally:
        try:
            conn.close()
        except Exception:
            pass


_OGD_SAMPLE_API_KEY = "579b464db66ec23bdd000001cdd3946e44ce4aad7209ff7b23ac571b"
_OGD_SESSION = None
_OGD_SESSION_LOCK = threading.Lock()


def _get_ogd_session():
    global _OGD_SESSION
    if _OGD_SESSION is None:
        with _OGD_SESSION_LOCK:
            if _OGD_SESSION is None:
                import requests
                from requests.adapters import HTTPAdapter
                sess = requests.Session()
                adapter = HTTPAdapter(pool_connections=10, pool_maxsize=10)
                sess.mount("https://", adapter)
                sess.headers.update({
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
                    "Accept": "application/json, text/plain, */*",
                    "Accept-Language": "en-US,en;q=0.9",
                    "Referer": "https://data.gov.in/",
                })
                _OGD_SESSION = sess
    return _OGD_SESSION


def _fetch_ogd_resource(base_url: str, api_key: str, req_limit: str, params_dict: dict) -> list:
    """Fetch strictly live AGMARKNET rows from data.gov.in with retry on transient timeout/5xx."""
    qp = {"api-key": api_key, "format": "json", "limit": req_limit}
    qp.update(params_dict)
    sess = _get_ogd_session()
    for attempt in range(2):
        try:
            resp = sess.get(base_url, params=qp, timeout=(10.0, 26.0))
            if resp.status_code == 200:
                payload = resp.json()
                return payload.get("records") or []
            logger.warning("[Mandi Proxy] OGD HTTP %s from %s (attempt %d)", resp.status_code, base_url, attempt + 1)
            if resp.status_code in (401, 403, 404):
                return []
        except Exception as req_err:
            logger.warning("[Mandi Proxy] OGD request error on attempt %d: %s", attempt + 1, req_err)
    return []

_INDIAN_MANDI_COORDS = {
    # Tamil Nadu districts
    "tiruvallur": (13.14, 79.91),
    "thiruvallur": (13.14, 79.91),
    "chennai": (13.08, 80.27),
    "koyambedu": (13.07, 80.19),
    "kanchipuram": (12.83, 79.70),
    "kancheepuram": (12.83, 79.70),
    "chengalpattu": (12.69, 79.98),
    "vellore": (12.92, 79.13),
    "ranipet": (12.93, 79.33),
    "tiruvannamalai": (12.23, 79.07),
    "villupuram": (11.94, 79.49),
    "kallakurichi": (11.74, 78.96),
    "cuddalore": (11.75, 79.77),
    "salem": (11.66, 78.15),
    "namakkal": (11.22, 78.17),
    "dharmapuri": (12.12, 78.16),
    "krishnagiri": (12.52, 78.21),
    "erode": (11.34, 77.72),
    "tiruppur": (11.11, 77.34),
    "coimbatore": (11.02, 76.96),
    "pollachi": (10.66, 77.01),
    "karur": (10.96, 78.08),
    "thiruchirappalli": (10.79, 78.70),
    "tiruchirappalli": (10.79, 78.70),
    "trichy": (10.79, 78.70),
    "thanjavur": (10.79, 79.14),
    "tiruvarur": (10.77, 79.63),
    "nagapattinam": (10.77, 79.84),
    "madurai": (9.93, 78.12),
    "dindigul": (10.36, 77.98),
    "theni": (10.01, 77.48),
    "virudhunagar": (9.58, 77.96),
    "ramanathapuram": (9.37, 78.83),
    "thoothukudi": (8.76, 78.13),
    "tirunelveli": (8.71, 77.76),
    "kanniyakumari": (8.09, 77.54),
    # Other major Indian agri hubs & state centroids
    "bangalore": (12.97, 77.59),
    "bengaluru": (12.97, 77.59),
    "kolar": (13.14, 78.13),
    "mysore": (12.30, 76.64),
    "davangere": (14.47, 75.92),
    "haveri": (14.79, 75.40),
    "chittoor": (13.22, 79.10),
    "madanapalle": (13.55, 78.50),
    "guntur": (16.31, 80.44),
    "krishna": (16.51, 80.65),
    "kurnool": (15.83, 78.04),
    "west godavari": (16.54, 81.52),
    "hyderabad": (17.39, 78.49),
    "warangal": (17.97, 79.59),
    "karimnagar": (18.44, 79.13),
    "nizamabad": (18.67, 78.09),
    "pune": (18.52, 73.86),
    "nashik": (19.99, 73.79),
    "lasalgaon": (20.14, 74.24),
    "kolhapur": (16.70, 74.24),
    "yavatmal": (20.39, 78.12),
    "latur": (18.40, 76.56),
    "rajkot": (22.30, 70.80),
    "junagadh": (21.52, 70.46),
    "indore": (22.72, 75.86),
    "bhopal": (23.26, 77.41),
    "ludhiana": (30.90, 75.86),
    "amritsar": (31.63, 74.87),
    "jalandhar": (31.33, 75.58),
    "karnal": (29.69, 76.99),
    "hisar": (29.15, 75.72),
    "agra": (27.18, 78.01),
    "lucknow": (26.85, 80.95),
    "kanpur": (26.45, 80.33),
    "meerut": (28.98, 77.71),
    "alwar": (27.55, 76.63),
    "bharatpur": (27.22, 77.49),
    "hooghly": (22.90, 88.39),
    "burdwan": (23.23, 87.86),
    # State fallback centroids
    "tamil nadu": (11.13, 78.66),
    "andhra pradesh": (15.91, 79.74),
    "karnataka": (15.32, 75.71),
    "telangana": (18.11, 79.02),
    "maharashtra": (19.75, 75.71),
    "kerala": (10.85, 76.27),
    "gujarat": (22.26, 71.19),
    "punjab": (31.15, 75.34),
    "haryana": (29.06, 76.09),
    "uttar pradesh": (26.85, 80.91),
    "madhya pradesh": (22.97, 78.66),
    "rajasthan": (27.02, 74.22),
    "west bengal": (22.99, 87.86),
}


def _compute_mandi_distance_km(farm_lat: Optional[float], farm_lon: Optional[float], district: str, market: str, state: str) -> Optional[float]:
    if farm_lat is None or farm_lon is None:
        return None
    import math
    coords = None
    for candidate in (market, district, state):
        key = str(candidate or "").lower().strip()
        if not key:
            continue
        for k, v in _INDIAN_MANDI_COORDS.items():
            if k == key or k in key:
                coords = v
                break
        if coords:
            break
    if not coords:
        return None
    lat1, lon1 = math.radians(farm_lat), math.radians(farm_lon)
    lat2, lon2 = math.radians(coords[0]), math.radians(coords[1])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return round(6371.0 * 2 * math.asin(math.sqrt(a)), 1)


@router.get("/api/v1/market/prices")
@router.get("/api/v1/market")
@limiter.limit("60/minute")
async def get_market_prices(
    request: Request,
    crops: Optional[str] = None,
    state: Optional[str] = None,
    district: Optional[str] = None,
    lat: Optional[float] = None,
    lon: Optional[float] = None,
    user: Dict = Depends(get_current_user),
):
    """
    Get strictly live crop market prices directly from India OGD AGMARKNET API (data.gov.in)
    sorted by the user's farm location (district, state, Haversine km) and planted crops.
    Never returns cached or hardcoded reference prices.
    """
    import concurrent.futures
    from datetime import datetime

    raw_mandi_key = (os.getenv("MANDI_API_KEY") or "").strip()
    has_custom_key = bool(raw_mandi_key and raw_mandi_key not in ("YOUR_MANDI_API_KEY", "PLACEHOLDER"))
    effective_api_key = raw_mandi_key if has_custom_key else _OGD_SAMPLE_API_KEY

    crops_list = [c.strip() for c in crops.split(",") if c.strip()] if crops else []

    logger.info(
        "[Mandi Proxy] LIVE request uid=%s crops=%s state=%s district=%s lat=%s lon=%s",
        user.get("uid"), crops, state, district, lat, lon,
    )

    def normalize_crop_name(c):
        c_lower = c.lower().strip()
        if "tomato" in c_lower: return "Tomato"
        if "potato" in c_lower: return "Potato"
        if "onion" in c_lower: return "Onion"
        if "rice" in c_lower or "paddy" in c_lower: return "Paddy(Dhan)(Common)"
        if "cotton" in c_lower: return "Cotton"
        if "wheat" in c_lower: return "Wheat"
        if "maize" in c_lower or "corn" in c_lower: return "Maize"
        if "sugarcane" in c_lower: return "Sugarcane"
        if "soybean" in c_lower or "soya" in c_lower: return "Soyabean"
        if "groundnut" in c_lower or "peanut" in c_lower: return "Groundnut"
        if "banana" in c_lower: return "Banana"
        if "mango" in c_lower: return "Mango"
        if "mustard" in c_lower: return "Mustard"
        if "turmeric" in c_lower: return "Turmeric"
        if "chilli" in c_lower or "chili" in c_lower: return "Green Chilli"
        return c.strip()

    normalized_search_crops = [normalize_crop_name(c) for c in crops_list]

    state_filter = None
    if state:
        state_lower = state.lower().strip()
        if "andhra" in state_lower: state_filter = "Andhra Pradesh"
        elif "tamil" in state_lower: state_filter = "Tamil Nadu"
        elif "uttar" in state_lower: state_filter = "Uttar Pradesh"
        elif "madhya" in state_lower: state_filter = "Madhya Pradesh"
        elif "bengal" in state_lower: state_filter = "West Bengal"
        elif "maharashtra" in state_lower: state_filter = "Maharashtra"
        elif "karnataka" in state_lower: state_filter = "Karnataka"
        elif "punjab" in state_lower: state_filter = "Punjab"
        elif "haryana" in state_lower: state_filter = "Haryana"
        elif "rajasthan" in state_lower: state_filter = "Rajasthan"
        elif "telangana" in state_lower: state_filter = "Telangana"
        elif "gujarat" in state_lower: state_filter = "Gujarat"
        elif "kerala" in state_lower: state_filter = "Kerala"
        elif "bihar" in state_lower: state_filter = "Bihar"
        elif "odisha" in state_lower or "orissa" in state_lower: state_filter = "Odisha"
        else: state_filter = state.strip()

    district_clean = (district or "").strip()

    def _normalize_ogd_record(raw_r: dict) -> dict:
        return {
            "state": raw_r.get("state") or raw_r.get("State") or "",
            "district": raw_r.get("district") or raw_r.get("District") or "",
            "market": raw_r.get("market") or raw_r.get("Market") or "",
            "commodity": raw_r.get("commodity") or raw_r.get("Commodity") or "",
            "variety": raw_r.get("variety") or raw_r.get("Variety") or "",
            "grade": raw_r.get("grade") or raw_r.get("Grade") or "",
            "arrival_date": raw_r.get("arrival_date") or raw_r.get("Arrival_Date") or "",
            "min_price": raw_r.get("min_price") if raw_r.get("min_price") is not None else raw_r.get("Min_Price", "0"),
            "max_price": raw_r.get("max_price") if raw_r.get("max_price") is not None else raw_r.get("Max_Price", "0"),
            "modal_price": raw_r.get("modal_price") if raw_r.get("modal_price") is not None else raw_r.get("Modal_Price", "0"),
        }

    def _enrich_and_sort(rec_list: list) -> list:
        seen_keys = set()
        out = []
        for raw_r in rec_list:
            rec = _normalize_ogd_record(raw_r)
            if not rec["commodity"] or not rec["market"]:
                continue
            dedup_key = (
                str(rec.get("commodity", "")).lower().strip(),
                str(rec.get("market", "")).lower().strip(),
                str(rec.get("district", "")).lower().strip(),
            )
            if dedup_key in seen_keys:
                continue
            seen_keys.add(dedup_key)
            rec["id"] = f"{rec.get('commodity', 'crop')}_{rec.get('state', 'in')}_{rec.get('market', 'apmc')}".lower().replace(" ", "_")
            dist_km = _compute_mandi_distance_km(
                lat, lon,
                str(rec.get("district") or ""),
                str(rec.get("market") or ""),
                str(rec.get("state") or ""),
            )
            if dist_km is not None:
                rec["distance"] = dist_km
                rec["distance_km"] = dist_km
            rec["is_ai_estimate"] = False
            out.append(rec)

        def _sort_key(r):
            r_state = str(r.get("state") or "").lower()
            r_dist = str(r.get("district") or "").lower()
            r_comm = normalize_crop_name(str(r.get("commodity") or ""))
            in_dist = 0 if (district_clean and district_clean.lower() in r_dist) else 1
            in_state = 0 if (state_filter and state_filter.lower() in r_state) else 1
            in_crop = 0 if (normalized_search_crops and r_comm in normalized_search_crops) else 1
            km = float(r.get("distance_km") if r.get("distance_km") is not None else 9999.0)
            return (in_dist, in_state, in_crop, km)

        out.sort(key=_sort_key)
        return out

    primary_url = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
    secondary_url = "https://api.data.gov.in/resource/35985678-0d79-46b4-9ed6-6f13308a1d24"
    req_limit = "50" if has_custom_key else "10"

    query_jobs = []
    if state_filter:
        query_jobs.append({"filters[state.keyword]": state_filter})
        query_jobs.append({"filters[state.keyword]": state_filter, "offset": "10"})
    if district_clean:
        d_params = {"filters[district]": district_clean.title()}
        if state_filter:
            d_params["filters[state.keyword]"] = state_filter
        query_jobs.append(d_params)
    for nc in normalized_search_crops[:3]:
        if state_filter:
            query_jobs.append({"filters[commodity]": nc, "filters[state.keyword]": state_filter})
        query_jobs.append({"filters[commodity]": nc})
    query_jobs.append({})

    def _query_live_key(api_key: str, limit_str: str) -> list:
        collected = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            futures = [
                pool.submit(_fetch_ogd_resource, primary_url, api_key, limit_str, qp)
                for qp in query_jobs[:6]
            ]
            try:
                for fut in concurrent.futures.as_completed(futures, timeout=30.0):
                    try:
                        collected.extend(fut.result() or [])
                    except Exception as sub_err:
                        logger.debug("[Mandi Proxy] Sub-query failed: %s", sub_err)
            except Exception as wait_err:
                logger.warning("[Mandi Proxy] Partial timeout while waiting for live OGD queries: %s", wait_err)

        # Secondary live OGD resource fallback (still 100% live AGMARKNET API) if primary yielded nothing
        if not collected:
            for qp in query_jobs[:3]:
                try:
                    collected.extend(_fetch_ogd_resource(secondary_url, api_key, limit_str, qp) or [])
                    if collected:
                        break
                except Exception as sec_err:
                    logger.warning("[Mandi Proxy] Secondary live OGD resource failed: %s", sec_err)
        return collected

    live_records = _query_live_key(effective_api_key, req_limit)

    # If configured MANDI_API_KEY was rejected/empty, fall back to live OGD public sample key (still 100% live API)
    if not live_records and has_custom_key and effective_api_key != _OGD_SAMPLE_API_KEY:
        logger.warning("[Mandi Proxy] Primary MANDI_API_KEY yielded 0 records; trying live OGD sample key.")
        live_records = _query_live_key(_OGD_SAMPLE_API_KEY, "10")

    enriched_live = _enrich_and_sort(live_records)
    if not enriched_live:
        logger.error("[Mandi Proxy] Live data.gov.in AGMARKNET feed returned 0 records.")
        raise HTTPException(
            status_code=503,
            detail="Live AGMARKNET market prices are currently unavailable. Please retry.",
        )

    logger.info(
        "[Mandi Proxy] Returning %d strictly LIVE AGMARKNET records (state=%s, district=%s)",
        len(enriched_live), state_filter, district_clean,
    )
    return {
        "isFallback": False,
        "requiresApiKey": False,
        "source": "DATA_GOV_IN_LIVE",
        "lastUpdated": datetime.now().isoformat(),
        "records": enriched_live,
    }


@router.get("/api/v1/market/live-config")
@limiter.limit("60/minute")
async def get_market_live_config(request: Request, user: Dict = Depends(get_current_user)):
    """Provide authenticated clients with live data.gov.in AGMARKNET endpoint configuration."""
    raw_mandi_key = (os.getenv("MANDI_API_KEY") or "").strip()
    has_custom_key = bool(raw_mandi_key and raw_mandi_key not in ("YOUR_MANDI_API_KEY", "PLACEHOLDER"))
    effective_api_key = raw_mandi_key if has_custom_key else _OGD_SAMPLE_API_KEY
    return {
        "apiKey": effective_api_key,
        "primaryUrl": "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070",
        "secondaryUrl": "https://api.data.gov.in/resource/35985678-0d79-46b4-9ed6-6f13308a1d24",
    }


class PestRequest(BaseModel):
    cropId: str = Field(..., min_length=1, max_length=100)
    farmId: Optional[str] = "default"
    stage: Optional[str] = "Vegetative"
    language: Optional[str] = "en"


@router.post("/api/v1/pest")
@limiter.limit("60/minute")
async def recommend_pest_control(request: Request, body: PestRequest, user: Dict = Depends(get_current_user)):
    """
    Generates dynamic pest control and management recommendations based on crop and stage.
    """
    try:
        from advisory_engine import load_crop_profiles, get_category_advisory, translate_to_language
        from fertilizer_engine import guess_crop_category
        crop_key = body.cropId.lower().strip()
        profiles = load_crop_profiles()
        profile = profiles.get(crop_key)
        if not profile:
            for k, v in profiles.items():
                if k in crop_key or crop_key in k:
                    profile = v
                    crop_key = k
                    break

        pest_info = None
        if profile:
            pest_info = profile.get("pest_management")

        if not pest_info:
            category = guess_crop_category(body.cropId) or "cereals"
            pest_info = get_category_advisory("PEST_QUERY", category, body.cropId)

        if not pest_info:
            pest_info = f"Inspect {body.cropId} fields regularly for signs of pest damage. Apply organic neem oil spray (3-5 ml/litre) at the first sign of infestation."

        translated_pest = translate_to_language(pest_info, body.language)

        return {
            "crop": body.cropId,
            "pest_guidelines": translated_pest,
            "organic_alternatives": ["Neem Oil Spray", "Yellow Sticky Traps"],
            "precautionary_measures": ["Avoid chemical sprays during flowering", "Remove and burn infested crop residue"],
            "status": "success"
        }
    except Exception as e:
        logger.error(f"[Pest API] Error generating pest guidelines for {body.cropId}: {e}")
        return {
            "crop": body.cropId,
            "pest_guidelines": f"Inspect fields regularly. Apply neem oil spray as a preventive measure.",
            "organic_alternatives": ["Neem Oil"],
            "precautionary_measures": [],
            "status": "fallback"
        }


@router.get("/api/v1/system/test-gemini")
def test_gemini_connection(user: Dict = Depends(get_current_user)):
    """
    Test direct REST connection to Gemini API using the active key in the pool.
    """
    import time
    import requests
    from services.gemini_fallback import _KEY_MANAGER
    
    current_key = _KEY_MANAGER.current_key
    if not current_key:
        return {"status": "error", "message": "No active key loaded in key manager."}
        
    masked_key = f"KEY_{_KEY_MANAGER._active_index + 1}"
    model_name = "gemini-2.5-flash"
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={current_key}"
    headers = {"Content-Type": "application/json"}
    payload = {
        "contents": [{"parts": [{"text": "Hello in 3 words"}]}],
        "generationConfig": {"temperature": 0.2, "maxOutputTokens": 10}
    }
    
    t0 = time.time()
    try:
        resp = requests.post(url, headers=headers, json=payload, timeout=8.0)
        latency = time.time() - t0
        return {
            "status": "success",
            "active_key": masked_key,
            "status_code": resp.status_code,
            "latency_seconds": round(latency, 3),
            "response_text": resp.text[:400]
        }
    except Exception as exc:
        latency = time.time() - t0
        return {
            "status": "exception",
            "active_key": masked_key,
            "latency_seconds": round(latency, 3),
            "error_type": type(exc).__name__,
            "error_message": str(exc)
        }


@router.get("/api/v1/system/debug-logs")
def get_debug_logs(user: Dict = Depends(get_current_user)):
    """
    Returns the last 200 lines of captured stderr and stdout logs for debugging.
    """
    # Enforce access control: Admin only or dev environment (FINDING-009)
    is_admin = user.get("admin") is True or user.get("uid") == "admin-uid-placeholder"
    if not is_admin and APP_ENV != "development":
        raise HTTPException(status_code=403, detail="Forbidden: Admin access required.")
    import os
    log_dir = "/var/data" if os.path.isdir("/var/data") else os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(log_dir, "stderr.log")
    if os.path.exists(path):
        try:
            with open(path, "r", encoding="utf-8") as f:
                lines = f.readlines()
                return {"logs": [line.strip() for line in lines[-200:]]}
        except Exception as err:
            return {"logs": [f"Error reading file: {err}"]}
    return {"logs": ["Log file not found"]}


@router.get("/api/v1/system/gemini-status")
def get_gemini_status(user: Dict = Depends(get_current_user)):
    """
    Returns system status for the Gemini key rotation, caching, and health layer.
    """
    try:
        from services.gemini_fallback import get_key_manager_stats
        import sqlite3
        from config import DB_PATH
        
        # Get stats from key manager
        stats = get_key_manager_stats()
        
        active_key = stats.get("active_key", "NONE")
        if active_key.startswith("KEY_"):
            try:
                active_key_index = int(active_key.split("_")[1])
            except (IndexError, ValueError):
                active_key_index = None
        else:
            active_key_index = None
            
        keys_detected = stats.get("total_keys", 0)
        exhausted_count = stats.get("exhausted_count", 0)
        healthy_keys = max(0, keys_detected - exhausted_count)
        
        # Count cache entries
        cache_entries = 0
        try:
            conn = sqlite3.connect(DB_PATH)
            cursor = conn.cursor()
            cursor.execute("SELECT COUNT(*) FROM gemini_response_cache")
            row = cursor.fetchone()
            if row:
                cache_entries = row[0]
            conn.close()
        except Exception as cache_err:
            logger.warning("[Status API] Error counting cache: %s", cache_err)
            
        # Get last rotation timestamp
        last_rotation = None
        try:
            conn = sqlite3.connect(DB_PATH)
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute(
                "SELECT timestamp FROM gemini_key_rotation_log "
                "WHERE event IN ('KEY_ROTATION', 'QUOTA_EXCEEDED') "
                "ORDER BY id DESC LIMIT 1"
            )
            row = cursor.fetchone()
            if row:
                last_rotation = row["timestamp"]
            conn.close()
        except Exception as log_err:
            logger.warning("[Status API] Error getting last rotation: %s", log_err)
            
        return {
            "keys_detected": keys_detected,
            "active_key_index": active_key_index,
            "healthy_keys": healthy_keys,
            "cache_enabled": True,
            "cache_entries": cache_entries,
            "last_rotation": last_rotation
        }
    except Exception as e:
        logger.error(f"[Status API] Error generating status: {e}")
        raise HTTPException(status_code=500, detail=str(e))




# Include the router containing all endpoints
app.include_router(router)
