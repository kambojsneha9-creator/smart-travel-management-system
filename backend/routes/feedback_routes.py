from flask import Blueprint, request, jsonify, g
from database.db import SessionLocal
from database.models import FeedbackRating
from services.auth_service import login_required

feedback_bp = Blueprint("feedback", __name__)


@feedback_bp.post("")
@login_required
def submit_feedback():
    """
    Submits a rating (1-5) and review for a trip or destination.
    """
    user = g.current_user
    data = request.get_json(silent=True) or {}

    rating = data.get("rating")
    try:
        rating = int(rating)
        if rating < 1 or rating > 5:
            raise ValueError()
    except (TypeError, ValueError):
        return jsonify({"error": "Rating must be a whole number between 1 and 5."}), 400

    destination = str(data.get("destination", "")).strip() or None
    trip_id = data.get("trip_id")
    review = str(data.get("review", "")).strip() or None

    db = SessionLocal()
    try:
        fb = FeedbackRating(
            user_id=user.user_id,
            trip_id=int(trip_id) if trip_id else None,
            destination=destination,
            rating=rating,
            review=review
        )
        db.add(fb)
        db.commit()
        db.refresh(fb)

        return jsonify({
            "message": "Thank you! Your feedback has been submitted.",
            "feedback": fb.to_dict()
        }), 201
    except Exception as exc:
        db.rollback()
        return jsonify({"error": "Failed to submit feedback.", "details": str(exc)}), 500
    finally:
        db.close()


@feedback_bp.get("")
@login_required
def list_feedback():
    """
    Returns recent feedbacks and ratings.
    """
    db = SessionLocal()
    try:
        feedbacks = db.query(FeedbackRating).order_by(FeedbackRating.created_at.desc()).limit(20).all()
        return jsonify({
            "feedbacks": [f.to_dict() for f in feedbacks]
        }), 200
    finally:
        db.close()
