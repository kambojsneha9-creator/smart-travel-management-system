import os
import re
from functools import wraps
from flask import request, jsonify, session, g
from werkzeug.security import generate_password_hash, check_password_hash
from itsdangerous import URLSafeTimedSerializer, SignatureExpired, BadSignature
from database.db import SessionLocal
from database.models import User

SECRET_KEY = os.getenv("SECRET_KEY", "smart_travel_planner_secret_2026_xyz")
serializer = URLSafeTimedSerializer(SECRET_KEY, salt="travel-auth-salt")

EMAIL_REGEX = re.compile(r"^[\w\.-]+@([\w-]+\.)+[\w-]{2,4}$")


def validate_password_strength(password: str):
    """
    Validates that password satisfies:
    - Minimum 6 characters
    - At least one uppercase letter
    - At least one lowercase letter
    - At least one numeric digit
    - At least one special character
    """
    if not password or len(password) < 6:
        return False, "Password must be at least 6 characters long."
    if not re.search(r"[A-Z]", password):
        return False, "Password must contain at least one uppercase letter."
    if not re.search(r"[a-z]", password):
        return False, "Password must contain at least one lowercase letter."
    if not re.search(r"\d", password):
        return False, "Password must contain at least one numeric digit."
    if not re.search(r"[!@#$%^&*(),.?\":{}|<>\-_+=\[\]\\/`~]", password):
        return False, "Password must contain at least one special character (e.g. !@#$%^&*)."
    return True, ""


def validate_email_format(email: str):
    """
    Validates email format.
    """
    if not email or not EMAIL_REGEX.match(email.strip()):
        return False, "Please enter a valid email address."
    return True, ""


def hash_password(password: str) -> str:
    return generate_password_hash(password, method="scrypt")


def verify_password(plain_password: str, hashed: str) -> bool:
    try:
        return check_password_hash(hashed, plain_password)
    except Exception:
        return False


def generate_auth_token(user_id: int, email: str) -> str:
    """
    Generates a secure, signed auth token.
    """
    return serializer.dumps({"user_id": user_id, "email": email})


def decode_auth_token(token: str, max_age_seconds: int = 86400 * 7):
    """
    Decodes and verifies token signature and expiration (default 7 days).
    """
    try:
        data = serializer.loads(token, max_age=max_age_seconds)
        return data
    except (SignatureExpired, BadSignature, Exception):
        return None


def get_authenticated_user():
    """
    Extracts authenticated user from Authorization header, session, or cookie.
    """
    token = None
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header.split(" ", 1)[1].strip()
    elif "token" in request.args:
        token = request.args.get("token")
    elif "user_token" in session:
        token = session.get("user_token")

    user_id = None
    if token:
        payload = decode_auth_token(token)
        if payload and "user_id" in payload:
            user_id = payload["user_id"]

    if not user_id and "user_id" in session:
        user_id = session.get("user_id")

    if not user_id:
        return None

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.user_id == user_id).first()
        return user
    finally:
        db.close()


def login_required(f):
    """
    Route decorator ensuring requests are authenticated.
    """
    @wraps(f)
    def decorated_function(*args, **kwargs):
        user = get_authenticated_user()
        if not user:
            return jsonify({
                "error": "Authentication required. Please log in to access this feature.",
                "authenticated": False
            }), 401
        g.current_user = user
        return f(*args, **kwargs)
    return decorated_function
