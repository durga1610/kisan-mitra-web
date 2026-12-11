import os

# Base directory of the backend package
_BASE = os.path.dirname(os.path.abspath(__file__))

# Phase 1: Database Path config
# KISAN_DATABASE_PATH defaults to /var/data/app_data.db on Render,
# but falls back to backend/app_data.db locally to support out-of-the-box development.
DB_PATH = os.getenv("KISAN_DATABASE_PATH")
if not DB_PATH:
    # If /var/data directory exists, use it as default (standard Render Volume)
    if os.path.isdir("/var/data"):
        DB_PATH = "/var/data/app_data.db"
    else:
        DB_PATH = os.path.join(_BASE, "app_data.db")

# Auto-create database parent directory on import
_db_dir = os.path.dirname(DB_PATH)
if _db_dir:
    try:
        os.makedirs(_db_dir, exist_ok=True)
    except Exception:
        # Squelch permissions errors during early import/startup if directory isn't immediately writable
        pass
