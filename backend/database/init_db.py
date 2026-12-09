"""
Database initialization CLI for Smart Travel Planner.
Usage:
    python -m database.init_db
"""

import sys
from pathlib import Path

# Add backend directory to path
backend_path = Path(__file__).resolve().parent.parent
if str(backend_path) not in sys.path:
    sys.path.insert(0, str(backend_path))

from database.db import init_db, get_engine, active_db_type


def main():
    print("=" * 60)
    print(" Smart Travel Planner - Database Initializer")
    print("=" * 60)
    try:
        init_db()
        print(f"[SUCCESS] Database tables verified & created successfully using engine: {active_db_type}")
    except Exception as exc:
        print(f"[ERROR] Database initialization failed: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
