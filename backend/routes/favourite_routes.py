import json
from flask import Blueprint, request, jsonify, g
from database.db import SessionLocal
from database.models import FavouriteDestination
from services.auth_service import login_required
from services.recommendation_service import get_matcher, recommend_trips
from services.ai_itinerary_service import enrich_dataset_itinerary, generate_ai_itinerary
from ml.curated_attractions import get_attractions_for_destination

favourite_bp = Blueprint("favourites", __name__)


@favourite_bp.get("/destinations/dataset")
@login_required
def list_dataset_destinations():
    """
    Returns unique destinations available directly in the 10,000 travel dataset,
    along with record count and top tags.
    """
    try:
        matcher = get_matcher()
        dest_stats = []
        for dest in matcher.destinations_list:
            indices = matcher.dest_index.get(dest.casefold(), [])
            sub_df = matcher.df.iloc[indices]
            durations = sorted(sub_df["days"].unique().tolist())
            themes = sub_df["theme_season"].unique().tolist()[:3]
            attractions = get_attractions_for_destination(dest)[:4]

            dest_stats.append({
                "destination": dest,
                "record_count": len(indices),
                "available_durations": durations,
                "common_themes": themes,
                "highlights": attractions
            })

        # Sort by record count descending
        dest_stats.sort(key=lambda x: x["record_count"], reverse=True)

        return jsonify({
            "total_destinations": len(dest_stats),
            "destinations": dest_stats
        }), 200
    except Exception as exc:
        return jsonify({"error": "Failed to load dataset destinations.", "details": str(exc)}), 500


@favourite_bp.get("/destinations/search")
@login_required
def search_destinations():
    """
    Searches available destinations in the 10k dataset and aliases.
    """
    query = str(request.args.get("q", "")).strip().lower()
    matcher = get_matcher()

    results = []
    for dest in matcher.destinations_list:
        if query in dest.lower():
            indices = matcher.dest_index.get(dest.casefold(), [])
            results.append({
                "destination": dest,
                "record_count": len(indices),
                "in_dataset": True
            })

    # Also search aliases
    for alias, canonical in matcher.aliases.items():
        if query in alias and not any(r["destination"].lower() == canonical.lower() for r in results):
            indices = matcher.dest_index.get(canonical.casefold(), [])
            results.append({
                "destination": canonical,
                "alias_match": alias,
                "record_count": len(indices),
                "in_dataset": True
            })

    return jsonify({"results": results[:20]}), 200


@favourite_bp.post("")
@login_required
def add_favourite():
    """
    Adds a destination to user's favourites with destination details from dataset.
    Prevents duplicates for the same user.
    """
    user = g.current_user
    data = request.get_json(silent=True) or {}

    destination = str(data.get("destination", "")).strip()
    if not destination:
        return jsonify({"error": "Destination name is required."}), 400

    matcher = get_matcher()
    canonical = matcher.resolve_destination(destination) or destination

    # Extract dataset details if available
    in_dataset = False
    details = {}
    if canonical.casefold() in matcher.dest_index:
        in_dataset = True
        indices = matcher.dest_index[canonical.casefold()]
        sub_df = matcher.df.iloc[indices]
        details = {
            "canonical_name": canonical,
            "in_dataset": True,
            "record_count": len(indices),
            "durations": sorted(sub_df["days"].unique().tolist()),
            "themes": sub_df["theme_season"].unique().tolist()[:4],
            "attractions": get_attractions_for_destination(canonical)[:6]
        }
    else:
        details = {
            "canonical_name": destination,
            "in_dataset": False,
            "attractions": get_attractions_for_destination(destination)[:6]
        }

    db = SessionLocal()
    try:
        # Check duplicate for this user
        existing = (
            db.query(FavouriteDestination)
            .filter(
                FavouriteDestination.user_id == user.user_id,
                FavouriteDestination.destination == canonical
            )
            .first()
        )
        if existing:
            return jsonify({
                "error": f"'{canonical}' is already in your favourites."
            }), 409

        fav = FavouriteDestination(
            user_id=user.user_id,
            destination=canonical,
            destination_details=json.dumps(details)
        )
        db.add(fav)
        db.commit()
        db.refresh(fav)

        return jsonify({
            "message": f"'{canonical}' has been added to your favourites!",
            "favourite": fav.to_dict()
        }), 201

    except Exception as exc:
        db.rollback()
        return jsonify({"error": "Failed to add favourite destination.", "details": str(exc)}), 500
    finally:
        db.close()


@favourite_bp.get("")
@login_required
def list_favourites():
    """
    Lists all favourite destinations saved by the authenticated user.
    """
    user = g.current_user
    db = SessionLocal()
    try:
        favs = (
            db.query(FavouriteDestination)
            .filter(FavouriteDestination.user_id == user.user_id)
            .order_by(FavouriteDestination.created_at.desc())
            .all()
        )
        return jsonify({
            "favourites": [f.to_dict() for f in favs],
            "count": len(favs)
        }), 200
    finally:
        db.close()


@favourite_bp.delete("/<int:favourite_id>")
@login_required
def remove_favourite(favourite_id: int):
    """
    Removes a favourite destination by ID.
    """
    user = g.current_user
    db = SessionLocal()
    try:
        fav = (
            db.query(FavouriteDestination)
            .filter(
                FavouriteDestination.favourite_id == favourite_id,
                FavouriteDestination.user_id == user.user_id
            )
            .first()
        )
        if not fav:
            return jsonify({"error": "Favourite not found or unauthorized."}), 404

        dest = fav.destination
        db.delete(fav)
        db.commit()

        return jsonify({"message": f"'{dest}' removed from favourites."}), 200
    except Exception as exc:
        db.rollback()
        return jsonify({"error": "Failed to remove favourite.", "details": str(exc)}), 500
    finally:
        db.close()


@favourite_bp.post("/recommend")
@login_required
def recommend_from_favourite():
    """
    Generates a travel recommendation for a favourite destination.
    Priority:
    1. Existing dataset recommendations (TripMatcher on Triip_HF_v4_10k.csv).
    2. Semantic similarity matching.
    3. Groq AI generation only when suitable dataset records are unavailable.
    """
    data = request.get_json(silent=True) or {}
    destination = str(data.get("destination", "")).strip()
    days = int(data.get("days", 3))
    budget = float(data.get("budget", 15000))
    companions = str(data.get("companions", "Any")).strip()
    theme = str(data.get("theme", "Any")).strip()
    pace = str(data.get("pace", "Any")).strip()

    if not destination:
        return jsonify({"error": "Destination is required."}), 400

    matcher = get_matcher()
    matched_dest = matcher.resolve_destination(destination)

    # 1. Primary: Search local 10k dataset
    if matched_dest:
        try:
            rec_result = recommend_trips(
                destination=matched_dest,
                days=days,
                budget=budget,
                companions=companions,
                theme=theme,
                pace=pace
            )
            recs = rec_result.get("recommendations", [])

            if recs:
                top_plan = recs[0]
                enriched = enrich_dataset_itinerary(
                    destination=top_plan.get("destination", matched_dest),
                    days=days,
                    budget=budget,
                    dataset_plan=top_plan,
                    companions=companions,
                    theme=theme,
                    pace=pace
                )
                return jsonify({
                    "recommendations": [enriched],
                    "source": "Dataset Recommendation (AI-Enriched)",
                    "notice": (
                        f"Retrieved from Triip 10k travel dataset for {matched_dest}. "
                        f"Dataset match score: {round((top_plan.get('match_score') or 0.85)*100, 1)}%."
                    ),
                    "is_dataset_match": True
                }), 200

        except Exception as exc:
            print("Dataset recommendation error for favourite:", exc)

    # 2. If destination is not in dataset or no close duration match
    try:
        ai_plan = generate_ai_itinerary(
            destination=destination,
            days=days,
            budget=budget,
            companions=companions,
            theme=theme,
            pace=pace
        )
        ai_plan["source"] = "Generative AI"
        return jsonify({
            "recommendations": [ai_plan],
            "source": "Generative AI",
            "notice": (
                f"'{destination}' is not present in the local travel dataset. "
                "Generated an alternative itinerary using Groq AI."
            ),
            "is_dataset_match": False
        }), 200
    except Exception as exc:
        return jsonify({"error": "Failed to generate recommendation.", "details": str(exc)}), 500
