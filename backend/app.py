import os
from pathlib import Path
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS

# Load backend/.env safely
BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

from database.db import init_db
from routes.travel_routes import travel_bp
from routes.auth_routes import auth_bp
from routes.trip_routes import trip_bp
from routes.favourite_routes import favourite_bp
from routes.chat_routes import chat_bp
from routes.explore_routes import explore_bp
from routes.feedback_routes import feedback_bp

app = Flask(__name__)
app.secret_key = os.getenv("SECRET_KEY", "smart_travel_planner_secret_key_2026_final")
CORS(app, supports_credentials=True)

# Register Blueprints
app.register_blueprint(travel_bp, url_prefix="/api")
app.register_blueprint(auth_bp, url_prefix="/api/auth")
app.register_blueprint(trip_bp, url_prefix="/api/trips")
app.register_blueprint(favourite_bp, url_prefix="/api/favourites")
app.register_blueprint(chat_bp, url_prefix="/api/chat")
app.register_blueprint(explore_bp, url_prefix="/api/explore")
app.register_blueprint(feedback_bp, url_prefix="/api/feedback")


@app.get("/health")
def health():
    return jsonify({
        "status": "ok",
        "service": "Smart Travel Planner Using AI & ML",
        "version": "2.0.0"
    })


# Ensure database tables exist on server startup
with app.app_context():
    try:
        init_db()
    except Exception as exc:
        print(f"Warning: Database auto-init note: {exc}")

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=True)