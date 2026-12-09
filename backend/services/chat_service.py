import os
from services.ai_itinerary_service import get_groq_client, MODEL_NAME
from database.db import SessionLocal
from database.models import ChatHistory


SYSTEM_PROMPT = """
You are "Antigravity Travel AI", a highly knowledgeable, friendly, and practical AI Travel Assistant.
You specialize in Indian and international travel planning, attractions, budgets, local foods, packing advice, and itineraries.

Guidelines:
1. Provide concise, helpful, and realistic travel advice.
2. Structure recommendations clearly using bullet points and bold highlights.
3. If the user provides a trip context (destination, duration, budget, or current itinerary), personalize your response directly to that context.
4. When suggesting attractions or foods, give real names and practical local insights.
5. If recommending budget tips, suggest local transit (metros, autos) and verified local markets.
"""


def chat_with_assistant(user_id: int, message: str, conversation_id: str, trip_context: dict = None) -> str:
    """
    Communicates with Groq AI with conversational context and stores the exchange in chat_history.
    """
    client = get_groq_client()

    db = SessionLocal()
    history_messages = []
    try:
        # Fetch previous conversation turns for this conversation_id
        past_turns = (
            db.query(ChatHistory)
            .filter(ChatHistory.user_id == user_id, ChatHistory.conversation_id == conversation_id)
            .order_by(ChatHistory.created_at.asc())
            .limit(10)
            .all()
        )
        for turn in past_turns:
            history_messages.append({"role": "user", "content": turn.message})
            history_messages.append({"role": "assistant", "content": turn.response})
    finally:
        db.close()

    # Build context prompt
    context_str = ""
    if trip_context and isinstance(trip_context, dict):
        dest = trip_context.get("destination", "")
        days = trip_context.get("days") or trip_context.get("number_of_days", "")
        budget = trip_context.get("budget", "")
        theme = trip_context.get("theme", "")
        comp = trip_context.get("companions", "")
        context_str = f"\n[CURRENT TRIP CONTEXT: Destination={dest}, Duration={days} days, Budget=₹{budget}, Companions={comp}, Theme={theme}]\n"

    messages = [{"role": "system", "content": SYSTEM_PROMPT + context_str}]
    messages.extend(history_messages)
    messages.append({"role": "user", "content": message})

    try:
        completion = client.chat.completions.create(
            model=MODEL_NAME,
            messages=messages,
            temperature=0.5,
            max_completion_tokens=1500
        )
        ai_response = completion.choices[0].message.content.strip()
    except Exception as exc:
        raise RuntimeError(f"Chat service error: {exc}")

    # Save to database
    db = SessionLocal()
    try:
        record = ChatHistory(
            user_id=user_id,
            conversation_id=conversation_id,
            message=message,
            response=ai_response
        )
        db.add(record)
        db.commit()
    except Exception as exc:
        db.rollback()
        print("Warning: Failed to log chat message to DB:", exc)
    finally:
        db.close()

    return ai_response
