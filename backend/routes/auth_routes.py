from flask import Blueprint, request, jsonify, session, g
from database.db import SessionLocal
from database.models import User
from services.auth_service import (
    validate_password_strength,
    validate_email_format,
    hash_password,
    verify_password,
    generate_auth_token,
    login_required,
    get_authenticated_user
)

auth_bp = Blueprint("auth", __name__)


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}

    full_name = str(data.get("full_name", "")).strip()
    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))
    confirm_password = str(data.get("confirm_password", ""))

    if not full_name:
        return jsonify({"error": "Full Name is required."}), 400

    # Validate email
    is_valid_email, email_err = validate_email_format(email)
    if not is_valid_email:
        return jsonify({"error": email_err}), 400

    # Validate password match
    if not password:
        return jsonify({"error": "Password is required."}), 400
    if password != confirm_password:
        return jsonify({"error": "Passwords do not match. Please re-enter."}), 400

    # Validate password criteria
    is_strong, pwd_err = validate_password_strength(password)
    if not is_strong:
        return jsonify({"error": pwd_err}), 400

    db = SessionLocal()
    try:
        # Check duplicate email
        existing_user = db.query(User).filter(User.email == email).first()
        if existing_user:
            return jsonify({
                "error": "An account with this email address already exists. Please log in instead."
            }), 409

        # Create user
        pwd_hash = hash_password(password)
        new_user = User(
            full_name=full_name,
            email=email,
            password_hash=pwd_hash
        )
        db.add(new_user)
        db.commit()
        db.refresh(new_user)

        token = generate_auth_token(new_user.user_id, new_user.email)
        session["user_id"] = new_user.user_id
        session["user_token"] = token

        return jsonify({
            "message": f"Welcome, {new_user.full_name}! Your account has been registered successfully.",
            "token": token,
            "user": new_user.to_dict()
        }), 201

    except Exception as exc:
        db.rollback()
        return jsonify({"error": "Registration failed due to a server error.", "details": str(exc)}), 500
    finally:
        db.close()


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}

    email = str(data.get("email", "")).strip().lower()
    password = str(data.get("password", ""))

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    db = SessionLocal()
    try:
        user = db.query(User).filter(User.email == email).first()
        if not user or not verify_password(password, user.password_hash):
            return jsonify({"error": "Invalid email address or password. Please try again."}), 401

        token = generate_auth_token(user.user_id, user.email)
        session["user_id"] = user.user_id
        session["user_token"] = token

        return jsonify({
            "message": f"Welcome back, {user.full_name}!",
            "token": token,
            "user": user.to_dict()
        }), 200

    except Exception as exc:
        return jsonify({"error": "Login failed due to a server error.", "details": str(exc)}), 500
    finally:
        db.close()


@auth_bp.post("/logout")
def logout():
    session.clear()
    return jsonify({
        "message": "You have been logged out successfully.",
        "authenticated": False
    }), 200


@auth_bp.get("/me")
def me():
    user = get_authenticated_user()
    if not user:
        return jsonify({"authenticated": False, "user": None}), 200

    return jsonify({
        "authenticated": True,
        "user": user.to_dict()
    }), 200
