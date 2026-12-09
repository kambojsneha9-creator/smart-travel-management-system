"""
Automated end-to-end verification script for Smart Travel Planner Final Phase.
Tests all 14 phases + Phase 22 Complete Login-Based Application Access Control.
Verifies that:
1. Unauthenticated access to protected travel routes returns 401 Unauthorized.
2. Authentication works and generates a valid token.
3. Authenticated requests succeed across all travel, ML, AI, PDF, map, and chat features.
"""

import sys
from pathlib import Path

# Add backend to path
sys.path.insert(0, str(Path(__file__).resolve().parent))

from app import app


def run_tests():
    print("=" * 70)
    print(" SMART TRAVEL PLANNER - ACCESS CONTROL & COMPLETE TEST SUITE")
    print("=" * 70)

    client = app.test_client()
    passed = 0
    total = 0

    def check(name, condition, extra=""):
        nonlocal passed, total
        total += 1
        if condition:
            passed += 1
            print(f"  [PASS] {name} {extra}")
        else:
            print(f"  [FAIL] {name} {extra}")

    # 1. Health check (Public)
    res = client.get("/health")
    check("Health Check Endpoint (Public)", res.status_code == 200 and res.json.get("status") == "ok")

    # =========================================================================
    # PHASE 22 ACCESS CONTROL GUARDS: Verify 401 on unauthenticated requests
    # =========================================================================
    res = client.post("/api/itinerary", json={"destination": "Jaipur", "days": 3, "budget": 15000})
    check("Access Control: Unauthenticated /api/itinerary blocked (401)", res.status_code == 401)

    res = client.get("/api/trips")
    check("Access Control: Unauthenticated /api/trips blocked (401)", res.status_code == 401)

    res = client.post("/api/explore/smart-destinations", json={"budget": 15000, "days": 3})
    check("Access Control: Unauthenticated /api/explore/smart-destinations blocked (401)", res.status_code == 401)

    res = client.post("/api/chat/message", json={"message": "Suggest attractions"})
    check("Access Control: Unauthenticated /api/chat/message blocked (401)", res.status_code == 401)

    res = client.get("/api/favourites/destinations/dataset")
    check("Access Control: Unauthenticated /api/favourites/destinations/dataset blocked (401)", res.status_code == 401)

    # =========================================================================
    # AUTHENTICATION: Registration & Login validation
    # =========================================================================
    # 2. Registration - weak password validation (must fail)
    res = client.post("/api/auth/register", json={
        "full_name": "Test User",
        "email": "test@example.com",
        "password": "weak",
        "confirm_password": "weak"
    })
    check("Password Validation: Rejects short password", res.status_code == 400)

    # 3. Registration - password without special character (must fail)
    res = client.post("/api/auth/register", json={
        "full_name": "Test User",
        "email": "test@example.com",
        "password": "Password123",
        "confirm_password": "Password123"
    })
    check("Password Validation: Rejects missing special char", res.status_code == 400)

    # 4. Registration - valid password / login
    valid_email = "student_traveler@college.edu"
    res = client.post("/api/auth/register", json={
        "full_name": "Sanjay Academic",
        "email": valid_email,
        "password": "Travel@2026Strong!",
        "confirm_password": "Travel@2026Strong!"
    })
    token = None
    if res.status_code == 201:
        token = res.json.get("token")
        check("User Registration: Success with valid credentials", True)
    elif res.status_code == 409:
        # Already created from prior run, login instead
        login_res = client.post("/api/auth/login", json={
            "email": valid_email,
            "password": "Travel@2026Strong!"
        })
        token = login_res.json.get("token")
        check("User Login: Success with valid credentials", login_res.status_code == 200)
    else:
        check("User Registration", False, res.text)

    auth_headers = {"Authorization": f"Bearer {token}"} if token else {}

    # 5. Auth /me check
    res = client.get("/api/auth/me", headers=auth_headers)
    check("Authentication Session: /api/auth/me returns user", res.status_code == 200 and res.json.get("authenticated") is True)

    # =========================================================================
    # AUTHENTICATED ACCESS: Verify all features succeed with Bearer Token
    # =========================================================================
    # 6. Main Itinerary generation (Dataset-backed)
    res = client.post("/api/itinerary", headers=auth_headers, json={
        "destination": "Jaipur",
        "days": 3,
        "budget": 15000,
        "companions": "Couple",
        "theme": "Culture",
        "pace": "Balanced"
    })
    check("Authenticated Itinerary Generator: Jaipur 3 Days", res.status_code == 200)
    itinerary_data = res.json if res.status_code == 200 else {}
    top_plan = itinerary_data.get("recommendations", [{}])[0]

    # 7. Direct PDF download endpoint
    pdf_res = client.post("/api/itinerary/pdf", headers=auth_headers, json=top_plan)
    check("Direct PDF Generation: /api/itinerary/pdf", pdf_res.status_code == 200 and len(pdf_res.data) > 1000, f"({len(pdf_res.data)} bytes)")

    # 8. Save Trip
    save_res = client.post("/api/trips", headers=auth_headers, json={
        "destination": "Jaipur",
        "number_of_days": 3,
        "budget": 15000,
        "companions": "Couple",
        "travel_theme": "Culture",
        "travel_pace": "Balanced",
        "generated_itinerary": top_plan.get("daily_plan", []),
        "estimated_budget": top_plan.get("budget_breakdown", {}),
        "source_type": top_plan.get("source", "Dataset Recommendation")
    })
    trip_id = save_res.json.get("trip", {}).get("trip_id") if save_res.status_code == 201 else None
    check("Save Trip to User Account", save_res.status_code == 201 and trip_id is not None)

    # 9. List Saved Trips
    list_trips_res = client.get("/api/trips", headers=auth_headers)
    check("List User Saved Trips", list_trips_res.status_code == 200 and len(list_trips_res.json.get("trips", [])) >= 1)

    # 10. Update Saved Trip
    if trip_id:
        update_res = client.put(f"/api/trips/{trip_id}", headers=auth_headers, json={
            "budget": 18000,
            "travel_pace": "Relaxed"
        })
        check("Update Saved Trip", update_res.status_code == 200 and update_res.json.get("trip", {}).get("budget") == 18000.0)

        # 11. Saved Trip PDF Download
        saved_pdf = client.get(f"/api/trips/{trip_id}/pdf", headers=auth_headers)
        check("Download Saved Trip PDF", saved_pdf.status_code == 200 and len(saved_pdf.data) > 1000)

    # 12. Dataset Destinations List (Protected)
    dest_res = client.get("/api/favourites/destinations/dataset", headers=auth_headers)
    check("Dataset Destinations List: 10K Dataset records", dest_res.status_code == 200 and dest_res.json.get("total_destinations", 0) > 0)

    # 13. Add Favourite Destination
    fav_res = client.post("/api/favourites", headers=auth_headers, json={"destination": "Jaipur"})
    fav_id = fav_res.json.get("favourite", {}).get("favourite_id") if fav_res.status_code == 201 else None
    if fav_res.status_code == 409:
        check("Favourite Destination: Duplicate Prevention", True, "(Already in favourites)")
    else:
        check("Add Favourite Destination", fav_res.status_code == 201)

    # 14. Recommend from Favourite Destination (Dataset first)
    fav_rec_res = client.post("/api/favourites/recommend", headers=auth_headers, json={
        "destination": "Jaipur",
        "days": 3,
        "budget": 15000
    })
    check("Favourite Recommendation: Dataset-First Match", fav_rec_res.status_code == 200 and "Dataset" in fav_rec_res.json.get("source", ""))

    # 15. Geocoding Coordinates for Map
    coords_res = client.post("/api/explore/coordinates", headers=auth_headers, json={
        "destination": "Jaipur",
        "daily_plan": top_plan.get("daily_plan", [])
    })
    check("Coordinates Service for Leaflet Map", coords_res.status_code == 200 and coords_res.json.get("has_map_data") is True)

    # 16. Smart Destination Recommendation ("Don't know where to go")
    smart_res = client.post("/api/explore/smart-destinations", headers=auth_headers, json={
        "budget": 15000,
        "days": 3,
        "theme": "Culture"
    })
    check("Smart Destination Finder: Sentence Transformer Ranking", smart_res.status_code == 200 and len(smart_res.json.get("recommendations", [])) > 0)

    # 17. Destination Comparison
    compare_res = client.post("/api/explore/compare", headers=auth_headers, json={
        "destination_a": "Jaipur",
        "destination_b": "Goa",
        "days": 3,
        "budget": 16000
    })
    check("Destination Comparison (Jaipur vs Goa)", compare_res.status_code == 200 and "destination_a" in compare_res.json)

    # 18. AI Packing Checklist
    pack_res = client.post("/api/explore/packing-checklist", headers=auth_headers, json={
        "destination": "Manali",
        "days": 4,
        "season": "Chilly"
    })
    check("AI Packing Checklist: 6 Categories", pack_res.status_code == 200 and len(pack_res.json.get("categories", [])) >= 5)

    # 19. AI Assistant Chat Message
    chat_res = client.post("/api/chat/message", headers=auth_headers, json={
        "message": "What are 2 famous historical places to visit in Jaipur?",
        "conversation_id": "test_conv_1"
    })
    check("AI Travel Assistant Chatbot", chat_res.status_code == 200 and len(chat_res.json.get("response", "")) > 10)

    # 20. Feedback Submission
    fb_res = client.post("/api/feedback", headers=auth_headers, json={
        "destination": "Jaipur",
        "rating": 5,
        "review": "Excellent dataset-backed itinerary with realistic budget breakdown!"
    })
    check("Feedback and Rating Submission", fb_res.status_code == 201)

    # 21. Delete Trip Cleanup
    if trip_id:
        del_res = client.delete(f"/api/trips/{trip_id}", headers=auth_headers)
        check("Delete Saved Trip", del_res.status_code == 200)

    print("=" * 70)
    print(f" TEST RESULTS SUMMARY: {passed} / {total} PASSED ({(passed/total)*100:.1f}%)")
    print("=" * 70)

    if passed == total:
        print("[SUCCESS] All Phase 22 Access Control Guards & Application Components Verified!")
        return 0
    else:
        print("[WARNING] Some tests did not pass.")
        return 1


if __name__ == "__main__":
    sys.exit(run_tests())
