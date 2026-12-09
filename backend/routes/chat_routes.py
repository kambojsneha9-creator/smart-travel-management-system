import uuid
from flask import Blueprint, request, jsonify, g
from database.db import SessionLocal
from database.models import ChatHistory
from services.auth_service import login_required
from services.chat_service import chat_with_assistant

chat_bp = Blueprint("chat", __name__)


@chat_bp.post("/message")
@login_required
def send_message():
    """
    Sends a message to the AI Travel Assistant and receives a context-aware response.
    """
    user = g.current_user
    data = request.get_json(silent=True) or {}

    message = str(data.get("message", "")).strip()
    if not message:
        return jsonify({"error": "Message cannot be empty."}), 400

    conversation_id = str(data.get("conversation_id", "")).strip() or str(uuid.uuid4())
    trip_context = data.get("trip_context")

    try:
        reply = chat_with_assistant(
            user_id=user.user_id,
            message=message,
            conversation_id=conversation_id,
            trip_context=trip_context
        )
        return jsonify({
            "response": reply,
            "conversation_id": conversation_id
        }), 200
    except Exception as exc:
        return jsonify({
            "error": "Failed to get AI assistant response.",
            "details": str(exc)
        }), 500


@chat_bp.get("/history")
@login_required
def get_chat_history():
    """
    Retrieves message history for the current user and conversation.
    """
    user = g.current_user
    conversation_id = request.args.get("conversation_id", "").strip()

    db = SessionLocal()
    try:
        query = db.query(ChatHistory).filter(ChatHistory.user_id == user.user_id)
        if conversation_id:
            query = query.filter(ChatHistory.conversation_id == conversation_id)
        messages = query.order_by(ChatHistory.created_at.asc()).limit(50).all()

        return jsonify({
            "conversation_id": conversation_id,
            "history": [m.to_dict() for m in messages]
        }), 200
    finally:
        db.close()
