from flask import Blueprint, request, jsonify
from services.explore_service import (
    get_smart_destinations, generate_packing_checklist, compare_destinations
)
from services.auth_service import login_required

explore_bp = Blueprint("explore", __name__)


@explore_bp.post("/smart-destinations")
@login_required
def smart_destinations():
    data = request.get_json(silent=True) or {}

    budget = float(data.get("budget", 15000))
    days = int(data.get("days", 3))
    theme = str(data.get("theme", "Any")).strip()
    companions = str(data.get("companions", "Any")).strip()
    pace = str(data.get("pace", "Any")).strip()

    try:
        recommendations = get_smart_destinations(
            budget=budget,
            days=days,
            theme=theme,
            companions=companions,
            pace=pace
        )
        return jsonify({
            "count": len(recommendations),
            "recommendations": recommendations,
            "source": "Dataset Recommendation"
        }), 200
    except Exception as exc:
        return jsonify({"error": "Failed to retrieve smart destinations.", "details": str(exc)}), 500


@explore_bp.post("/packing-checklist")
@login_required
def packing_checklist():
    data = request.get_json(silent=True) or {}

    destination = str(data.get("destination", "Your Trip")).strip()
    days = int(data.get("days", 3))
    theme = str(data.get("theme", "Sightseeing")).strip()
    companions = str(data.get("companions", "Solo")).strip()
    season = str(data.get("season", "Pleasant")).strip()

    try:
        categories = generate_packing_checklist(
            destination=destination,
            days=days,
            theme=theme,
            companions=companions,
            season=season
        )
        return jsonify({
            "destination": destination,
            "days": days,
            "categories": categories
        }), 200
    except Exception as exc:
        return jsonify({"error": "Failed to generate packing checklist.", "details": str(exc)}), 500


@explore_bp.post("/compare")
@login_required
def compare():
    data = request.get_json(silent=True) or {}

    dest_a = str(data.get("destination_a", "")).strip()
    dest_b = str(data.get("destination_b", "")).strip()
    days = int(data.get("days", 3))
    budget = float(data.get("budget", 15000))
    companions = str(data.get("companions", "Couple")).strip()
    theme = str(data.get("theme", "Any")).strip()

    if not dest_a or not dest_b:
        return jsonify({"error": "Both destination A and destination B are required for comparison."}), 400

    try:
        comparison_result = compare_destinations(
            destination_a=dest_a,
            destination_b=dest_b,
            days=days,
            budget=budget,
            companions=companions,
            theme=theme
        )
        return jsonify(comparison_result), 200
    except Exception as exc:
        return jsonify({"error": "Failed to compare destinations.", "details": str(exc)}), 500


@explore_bp.post("/coordinates")
@login_required
def get_coordinates():
    from services.geo_service import get_coordinates_for_itinerary
    data = request.get_json(silent=True) or {}
    dest = str(data.get("destination", "")).strip()
    daily_plan = data.get("daily_plan") or []
    coords_info = get_coordinates_for_itinerary(dest, daily_plan)
    return jsonify(coords_info), 200
