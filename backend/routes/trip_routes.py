import json
from flask import Blueprint, request, jsonify, g, send_file
from database.db import SessionLocal
from database.models import TravelPlan
from services.auth_service import login_required
from services.pdf_service import generate_itinerary_pdf
from services.recommendation_service import recommend_trips
from services.ai_itinerary_service import enrich_dataset_itinerary, generate_ai_itinerary

trip_bp = Blueprint("trips", __name__)


@trip_bp.post("")
@login_required
def save_trip():
    """
    Saves a generated itinerary to the authenticated user's account.
    """
    user = g.current_user
    data = request.get_json(silent=True) or {}

    destination = str(data.get("destination", "")).strip()
    if not destination:
        return jsonify({"error": "Destination is required to save a trip."}), 400

    days = int(data.get("number_of_days") or data.get("days") or 1)
    budget = float(data.get("budget") or 0.0)
    companions = str(data.get("companions", "Any")).strip()
    theme = str(data.get("travel_theme") or data.get("theme") or "Any").strip()
    pace = str(data.get("travel_pace") or data.get("pace") or "Any").strip()
    source_type = str(data.get("source_type") or data.get("source") or "Dataset Recommendation").strip()

    itinerary_obj = data.get("generated_itinerary") or data.get("daily_plan") or []
    budget_obj = data.get("estimated_budget") or data.get("budget_breakdown") or {}

    db = SessionLocal()
    try:
        new_plan = TravelPlan(
            user_id=user.user_id,
            destination=destination,
            number_of_days=days,
            budget=budget,
            travel_theme=theme,
            companions=companions,
            travel_pace=pace,
            generated_itinerary=json.dumps(itinerary_obj) if not isinstance(itinerary_obj, str) else itinerary_obj,
            estimated_budget=json.dumps(budget_obj) if not isinstance(budget_obj, str) else budget_obj,
            source_type=source_type
        )
        db.add(new_plan)
        db.commit()
        db.refresh(new_plan)

        return jsonify({
            "message": f"Travel plan to {destination} saved successfully!",
            "trip": new_plan.to_dict()
        }), 201

    except Exception as exc:
        db.rollback()
        return jsonify({"error": "Failed to save trip.", "details": str(exc)}), 500
    finally:
        db.close()


@trip_bp.get("")
@login_required
def list_trips():
    """
    Lists all saved trips belonging to the authenticated user.
    """
    user = g.current_user
    db = SessionLocal()
    try:
        trips = (
            db.query(TravelPlan)
            .filter(TravelPlan.user_id == user.user_id)
            .order_by(TravelPlan.created_at.desc())
            .all()
        )
        return jsonify({
            "trips": [t.to_dict() for t in trips],
            "count": len(trips)
        }), 200
    finally:
        db.close()


@trip_bp.get("/<int:trip_id>")
@login_required
def get_trip(trip_id: int):
    """
    Retrieves a single saved trip by ID, ensuring user ownership.
    """
    user = g.current_user
    db = SessionLocal()
    try:
        trip = (
            db.query(TravelPlan)
            .filter(TravelPlan.trip_id == trip_id, TravelPlan.user_id == user.user_id)
            .first()
        )
        if not trip:
            return jsonify({"error": "Trip not found or unauthorized."}), 404

        return jsonify({"trip": trip.to_dict()}), 200
    finally:
        db.close()


@trip_bp.put("/<int:trip_id>")
@login_required
def update_trip(trip_id: int):
    """
    Updates a saved travel plan. If 'regenerate' flag is set to true,
    re-runs the recommendation/AI pipeline with updated parameters.
    """
    user = g.current_user
    data = request.get_json(silent=True) or {}

    db = SessionLocal()
    try:
        trip = (
            db.query(TravelPlan)
            .filter(TravelPlan.trip_id == trip_id, TravelPlan.user_id == user.user_id)
            .first()
        )
        if not trip:
            return jsonify({"error": "Trip not found or unauthorized."}), 404

        if "destination" in data and data["destination"]:
            trip.destination = str(data["destination"]).strip()
        if "number_of_days" in data and int(data["number_of_days"]) > 0:
            trip.number_of_days = int(data["number_of_days"])
        elif "days" in data and int(data["days"]) > 0:
            trip.number_of_days = int(data["days"])
        if "budget" in data and float(data["budget"]) > 0:
            trip.budget = float(data["budget"])
        if "companions" in data:
            trip.companions = str(data["companions"]).strip()
        if "travel_theme" in data:
            trip.travel_theme = str(data["travel_theme"]).strip()
        elif "theme" in data:
            trip.travel_theme = str(data["theme"]).strip()
        if "travel_pace" in data:
            trip.travel_pace = str(data["travel_pace"]).strip()
        elif "pace" in data:
            trip.travel_pace = str(data["pace"]).strip()

        # If user asked to re-generate the itinerary with new parameters
        if data.get("regenerate"):
            new_plan = None
            try:
                rec_res = recommend_trips(
                    destination=trip.destination,
                    days=trip.number_of_days,
                    budget=trip.budget,
                    companions=trip.companions,
                    theme=trip.travel_theme,
                    pace=trip.travel_pace
                )
                recs = rec_res.get("recommendations", [])
                if recs:
                    new_plan = enrich_dataset_itinerary(
                        destination=recs[0].get("destination", trip.destination),
                        days=trip.number_of_days,
                        budget=trip.budget,
                        dataset_plan=recs[0],
                        companions=trip.companions,
                        theme=trip.travel_theme,
                        pace=trip.travel_pace
                    )
            except Exception:
                pass

            if not new_plan:
                new_plan = generate_ai_itinerary(
                    destination=trip.destination,
                    days=trip.number_of_days,
                    budget=trip.budget,
                    companions=trip.companions,
                    theme=trip.travel_theme,
                    pace=trip.travel_pace
                )

            trip.generated_itinerary = json.dumps(new_plan.get("daily_plan", []))
            trip.estimated_budget = json.dumps(new_plan.get("budget_breakdown", {}))
            trip.source_type = new_plan.get("source", "Dataset Recommendation")

        db.commit()
        db.refresh(trip)

        return jsonify({
            "message": "Trip updated successfully!",
            "trip": trip.to_dict()
        }), 200

    except Exception as exc:
        db.rollback()
        return jsonify({"error": "Failed to update trip.", "details": str(exc)}), 500
    finally:
        db.close()


@trip_bp.delete("/<int:trip_id>")
@login_required
def delete_trip(trip_id: int):
    """
    Deletes a saved trip belonging to the user.
    """
    user = g.current_user
    db = SessionLocal()
    try:
        trip = (
            db.query(TravelPlan)
            .filter(TravelPlan.trip_id == trip_id, TravelPlan.user_id == user.user_id)
            .first()
        )
        if not trip:
            return jsonify({"error": "Trip not found or unauthorized."}), 404

        dest = trip.destination
        db.delete(trip)
        db.commit()

        return jsonify({
            "message": f"Trip to {dest} has been deleted successfully."
        }), 200
    except Exception as exc:
        db.rollback()
        return jsonify({"error": "Failed to delete trip.", "details": str(exc)}), 500
    finally:
        db.close()


@trip_bp.get("/<int:trip_id>/pdf")
@login_required
def download_trip_pdf(trip_id: int):
    """
    Generates and downloads a PDF of a saved trip.
    """
    user = g.current_user
    db = SessionLocal()
    try:
        trip = (
            db.query(TravelPlan)
            .filter(TravelPlan.trip_id == trip_id, TravelPlan.user_id == user.user_id)
            .first()
        )
        if not trip:
            return jsonify({"error": "Trip not found or unauthorized."}), 404

        trip_dict = trip.to_dict()
        pdf_payload = {
            "destination": trip_dict["destination"],
            "duration_days": trip_dict["number_of_days"],
            "budget_amount": trip_dict["budget"],
            "companions": trip_dict["companions"],
            "theme": trip_dict["travel_theme"],
            "pace": trip_dict["travel_pace"],
            "source": trip_dict["source_type"],
            "daily_plan": trip_dict["generated_itinerary"],
            "budget_breakdown": trip_dict["estimated_budget"]
        }

        pdf_buffer = generate_itinerary_pdf(pdf_payload)
        safe_name = trip_dict["destination"].replace(" ", "_").replace("/", "_")
        filename = f"Itinerary_{safe_name}_{trip_dict['number_of_days']}Days.pdf"

        return send_file(
            pdf_buffer,
            mimetype="application/pdf",
            as_attachment=True,
            download_name=filename
        )
    finally:
        db.close()
