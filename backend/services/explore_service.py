import json
from services.recommendation_service import get_matcher
from services.ai_itinerary_service import (
    get_groq_client, MODEL_NAME, heuristic_budget_estimate, infer_num_travellers
)
from ml.curated_attractions import get_attractions_for_destination
from sentence_transformers import util


def get_smart_destinations(budget: float, days: int, theme: str = "Any", companions: str = "Any", pace: str = "Any"):
    """
    Recommends destinations from the 10,000 travel dataset using semantic matching
    when the user does not know where to go.
    """
    matcher = get_matcher()
    df = matcher.df

    # 1. Filter candidates close to requested days (+/- 2 days)
    filtered = df[(df["days"] >= max(1, days - 2)) & (df["days"] <= days + 2)].copy()
    if filtered.empty:
        filtered = df.copy()

    # 2. Semantic query
    query = f"Travel vacation for {days} days. Budget approx ₹{int(budget)}. Interests: {theme}. Travelling with: {companions}. Style: {pace}."
    query_emb = matcher.model.encode(query, convert_to_tensor=True)

    # Sample representative rows across unique destinations
    unique_dests = filtered["destination"].unique().tolist()
    sample_rows = []
    for d in unique_dests:
        sub = filtered[filtered["destination"] == d]
        sample_rows.append(sub.iloc[0])

    if not sample_rows:
        return []

    import pandas as pd
    cand_df = pd.DataFrame(sample_rows)
    cand_texts = cand_df["search_text"].tolist()
    cand_embs = matcher.model.encode(cand_texts, convert_to_tensor=True)

    scores = util.cos_sim(query_emb, cand_embs)[0].cpu().tolist()
    cand_df["match_score"] = scores
    cand_df = cand_df.sort_values("match_score", ascending=False).head(6)

    recommendations = []
    for _, row in cand_df.iterrows():
        dest = row["destination"]
        dur = int(row["days"])
        attractions = get_attractions_for_destination(dest)[:5]
        budget_est = heuristic_budget_estimate(dest, dur, budget, companions, row.get("budget_tier", "mid-range"))

        # Extract sample daily stop from dataset
        sample_plan = row.get("daily_plan", [])
        sample_places = []
        if isinstance(sample_plan, list) and sample_plan:
            for s in sample_plan[0].get("stops", [])[:3]:
                sample_places.append(s.get("place", ""))

        recommendations.append({
            "destination": dest,
            "recommended_days": dur,
            "theme": row.get("theme_season", theme),
            "budget_tier": row.get("budget_tier", "mid-range"),
            "estimated_total_cost": budget_est.get("estimated_total"),
            "per_person_cost": budget_est.get("per_person_cost"),
            "match_score": round(float(row["match_score"]) * 100, 1),
            "attractions": attractions or sample_places,
            "sample_highlight": f"Explore {', '.join((attractions or sample_places)[:3])} on a {dur}-day trip.",
            "source": "Dataset Recommendation"
        })

    return recommendations


def generate_packing_checklist(destination: str, days: int, theme: str = "Any", companions: str = "Solo", season: str = "Pleasant"):
    """
    Generates a personalized 6-category travel packing checklist.
    Uses Groq AI when available, with a complete deterministic fallback.
    """
    num_trav = infer_num_travellers(companions)

    prompt = f"""
Create a highly practical, comprehensive packing checklist for a trip to {destination}.

DETAILS:
- Destination: {destination}
- Duration: {days} days
- Travel Style / Theme: {theme}
- Travelling with: {companions} ({num_trav} people)
- Season / Weather: {season}

Organize the checklist into these EXACT 6 categories:
1. Clothing
2. Toiletries
3. Electronics
4. Travel Documents
5. Medicines & Essentials
6. Destination-Specific Items

For each category, return a list of 4-6 concise items.
Return strictly valid JSON only:
{{
  "destination": "{destination}",
  "days": {days},
  "season": "{season}",
  "categories": [
    {{
      "name": "Clothing",
      "items": ["Item 1", "Item 2"]
    }}
  ]
}}
"""

    try:
        client = get_groq_client()
        response = client.chat.completions.create(
            model=MODEL_NAME,
            messages=[
                {"role": "system", "content": "You are an expert travel packing assistant. Return strictly valid JSON only."},
                {"role": "user", "content": prompt}
            ],
            temperature=0.3,
            response_format={"type": "json_object"},
            max_completion_tokens=1500
        )
        data = json.loads(response.choices[0].message.content)
        return data.get("categories", [])
    except Exception as exc:
        print("Groq packing checklist error, using deterministic fallback:", exc)
        return get_fallback_packing_checklist(destination, days, theme)


def get_fallback_packing_checklist(destination: str, days: int, theme: str):
    """
    Offline fallback for the packing checklist.
    """
    is_beach = "beach" in theme.lower() or "goa" in destination.lower()
    is_mountain = "nature" in theme.lower() or "manali" in destination.lower() or "shimla" in destination.lower()

    clothing = [
        f"{min(days + 2, 7)} pairs of comfortable breathable outfits",
        "Comfortable walking shoes & extra socks",
        "Light jacket / fleece for air-conditioned transit",
        "Nightwear and loungewear",
        "Swimwear & flip-flops" if is_beach else ("Thermal layers & windcheater" if is_mountain else "Sun hat and sunglasses")
    ]

    toiletries = [
        "Toothbrush, toothpaste & dental floss",
        "Travel-size shampoo, body wash & deodorant",
        "High SPF Broad Spectrum Sunscreen & Lip balm",
        "Moisturizer & hand sanitizer",
        "Quick-dry microfiber travel towel"
    ]

    electronics = [
        "Smartphone & high-speed charger",
        "10,000mAh+ Power bank & charging cables",
        "Earphones / Noise-cancelling headphones",
        "Universal travel adapter",
        "Camera or memory cards"
    ]

    documents = [
        "Government Photo ID (Aadhar Card / Voter ID / Passport)",
        "Printed or digital flight / train / hotel reservations",
        "Debit / Credit cards & emergency cash in INR",
        "Medical insurance & emergency contact card"
    ]

    medicines = [
        "Personal prescription medications",
        "Basic travel kit: Paracetamol, antacid, and ORS sachets",
        "Motion sickness & indigestion tablets",
        "Band-aids, antiseptic cream & mosquito repellent"
    ]

    dest_specific = [
        f"Local offline maps of {destination}",
        "Cloth shopping tote bag for local bazaars",
        "Reusable insulated water bottle",
        "Waterproof phone pouch" if is_beach else ("Woolen gloves & lip salve" if is_mountain else "Modest attire for religious shrines")
    ]

    return [
        {"name": "Clothing", "items": clothing},
        {"name": "Toiletries", "items": toiletries},
        {"name": "Electronics", "items": electronics},
        {"name": "Travel Documents", "items": documents},
        {"name": "Medicines & Essentials", "items": medicines},
        {"name": "Destination-Specific Items", "items": dest_specific}
    ]


def compare_destinations(destination_a: str, destination_b: str, days: int = 3, budget: float = 15000, companions: str = "Couple", theme: str = "Any"):
    """
    Compares two destinations on budget, attractions, suitability, and dataset availability.
    """
    matcher = get_matcher()

    dest_a_canonical = matcher.resolve_destination(destination_a) or destination_a
    dest_b_canonical = matcher.resolve_destination(destination_b) or destination_b

    # Dataset stats
    in_dataset_a = dest_a_canonical.casefold() in matcher.dest_index
    in_dataset_b = dest_b_canonical.casefold() in matcher.dest_index

    records_a = len(matcher.dest_index.get(dest_a_canonical.casefold(), []))
    records_b = len(matcher.dest_index.get(dest_b_canonical.casefold(), []))

    # Attractions
    attractions_a = get_attractions_for_destination(dest_a_canonical)
    attractions_b = get_attractions_for_destination(dest_b_canonical)

    # Budget estimates
    budget_a = heuristic_budget_estimate(dest_a_canonical, days, budget, companions)
    budget_b = heuristic_budget_estimate(dest_b_canonical, days, budget, companions)

    # Suitability heuristic
    suitability_a = "Couples, Friends, Solo" if "goa" in dest_a_canonical.lower() else "Families, History lovers, Culture"
    suitability_b = "Couples, Friends, Solo" if "goa" in dest_b_canonical.lower() else "Families, Nature lovers, Sightseeing"

    summary_text = (
        f"{dest_a_canonical} offers {len(attractions_a)} major attractions with an estimated cost of ₹{budget_a['estimated_total']:,} "
        f"for {days} days, while {dest_b_canonical} features {len(attractions_b)} attractions at ₹{budget_b['estimated_total']:,}. "
        f"Both match well for a {days}-day journey."
    )

    return {
        "days": days,
        "companions": companions,
        "theme": theme,
        "destination_a": {
            "name": dest_a_canonical,
            "in_dataset": in_dataset_a,
            "dataset_records": records_a,
            "estimated_total": budget_a["estimated_total"],
            "per_person_cost": budget_a["per_person_cost"],
            "budget_breakdown": budget_a,
            "attractions": attractions_a[:6],
            "attraction_count": len(attractions_a),
            "suitability": suitability_a
        },
        "destination_b": {
            "name": dest_b_canonical,
            "in_dataset": in_dataset_b,
            "dataset_records": records_b,
            "estimated_total": budget_b["estimated_total"],
            "per_person_cost": budget_b["per_person_cost"],
            "budget_breakdown": budget_b,
            "attractions": attractions_b[:6],
            "attraction_count": len(attractions_b),
            "suitability": suitability_b
        },
        "comparison_summary": summary_text
    }
