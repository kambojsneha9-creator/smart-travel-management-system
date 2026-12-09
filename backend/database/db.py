import os
import logging
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

logger = logging.getLogger(__name__)

# Load backend/.env safely
BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")

Base = declarative_base()

DEFAULT_MYSQL_URL = os.getenv(
    "DATABASE_URL",
    "mysql+pymysql://root:password@localhost:3306/smart_travel_planner"
)
SQLITE_FALLBACK_URL = f"sqlite:///{(BACKEND_DIR / 'database' / 'smart_travel_planner.db').as_posix()}"

engine = None
_SessionFactory = None
active_db_type = "mysql"


def get_engine():
    global engine, _SessionFactory, active_db_type

    if engine is not None:
        return engine

    db_url = os.getenv("DATABASE_URL", DEFAULT_MYSQL_URL)

    # Try configured database first (MySQL)
    try:
        if db_url.startswith("mysql"):
            test_engine = create_engine(
                db_url,
                pool_pre_ping=True,
                pool_recycle=3600,
                connect_args={"connect_timeout": 2}
            )
            # Test connection
            with test_engine.connect() as conn:
                pass
            engine = test_engine
            active_db_type = "mysql"
            logger.info("Successfully connected to MySQL database: %s", db_url.split("@")[-1])
        else:
            engine = create_engine(db_url, connect_args={"check_same_thread": False} if "sqlite" in db_url else {})
            active_db_type = "sqlite" if "sqlite" in db_url else "other"
    except Exception as exc:
        logger.warning(
            "MySQL connection failed (%s). Falling back to SQLite database for continuous operation.",
            exc
        )
        print(f"[DB Notice] MySQL connection unreachable ({exc}). Falling back to SQLite at: {SQLITE_FALLBACK_URL}")
        engine = create_engine(
            SQLITE_FALLBACK_URL,
            connect_args={"check_same_thread": False}
        )
        active_db_type = "sqlite"

    _SessionFactory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    return engine


def SessionLocal():
    """
    Callable factory returning a new database Session.
    Guarantees that engine and sessionmaker are initialized.
    """
    global _SessionFactory
    if _SessionFactory is None:
        get_engine()
    return _SessionFactory()


def get_db():
    """
    Context manager / generator for acquiring database sessions.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """
    Initializes database schema and creates all tables.
    """
    eng = get_engine()
    from database import models  # noqa: F401
    Base.metadata.create_all(bind=eng)
    print(f"[DB] Initialized database schema successfully using {active_db_type.upper()}.")


# Auto-initialize engine on import
try:
    get_engine()
except Exception as _e:
    pass
