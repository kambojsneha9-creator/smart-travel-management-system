"""
Geocoding and coordinate service for Smart Travel Planner.
Provides verified coordinates for destinations and attractions to power Leaflet.js maps.
"""

DESTINATION_COORDINATES = {
    # Major Indian Cities & Destinations
    "jaipur": [26.9124, 75.7873],
    "delhi": [28.6139, 77.2090],
    "new delhi": [28.6139, 77.2090],
    "mumbai": [19.0760, 72.8777],
    "goa": [15.2993, 74.1240],
    "manali": [32.2432, 77.1892],
    "shimla": [31.1048, 77.1734],
    "agra": [27.1767, 78.0081],
    "varanasi": [25.3176, 82.9739],
    "bangalore": [12.9716, 77.5946],
    "chennai": [13.0827, 80.2707],
    "kolkata": [22.5726, 88.3639],
    "hyderabad": [17.3850, 78.4867],
    "udaipur": [24.5854, 73.7125],
    "jodhpur": [26.2389, 73.0243],
    "amritsar": [31.6340, 74.8723],
    "rishikesh": [30.0869, 78.2676],
    "kerala": [10.8505, 76.2711],
    "munnar": [10.0889, 77.0595],
    "kochi": [9.9312, 76.2673],
    "alleppey": [9.4981, 76.3388],
    "ooty": [11.4102, 76.6950],
    "darjeeling": [27.0410, 88.2663],
    "srinagar": [34.0837, 74.7973],
    "leh": [34.1526, 77.5771],
    "ladakh": [34.1526, 77.5771],
    "pondicherry": [11.9416, 79.8083],
    "puducherry": [11.9416, 79.8083],
    "mysore": [12.2958, 76.6394],
    "mysuru": [12.2958, 76.6394],
    "vizag": [17.6868, 83.2185],
    "visakhapatnam": [17.6868, 83.2185],
    "andaman": [11.7401, 92.6586],
    "port blair": [11.6234, 92.7265],
    "hampi": [15.3350, 76.4600],
    "rann of kutch": [23.7337, 69.8597],
    "kutch": [23.7337, 69.8597],

    # Major International Destinations
    "paris": [48.8566, 2.3522],
    "london": [51.5074, -0.1278],
    "dubai": [25.2048, 55.2708],
    "singapore": [1.3521, 103.8198],
    "tokyo": [35.6762, 139.6503],
    "bangkok": [13.7563, 100.5018],
    "rome": [41.9028, 12.4964],
    "new york": [40.7128, -74.0060],
    "zurich": [47.3769, 8.5417]
}

ATTRACTION_COORDINATES = {
    # Jaipur
    "amber fort": [26.9855, 75.8513],
    "amer fort": [26.9855, 75.8513],
    "hawa mahal": [26.9239, 75.8267],
    "city palace": [26.9258, 75.8237],
    "jantar mantar": [26.9248, 75.8246],
    "nahargarh fort": [26.9374, 75.8155],
    "jaigarh fort": [26.9852, 75.8458],
    "jal mahal": [26.9535, 75.8462],
    "birla mandir": [26.8924, 75.8154],
    "albert hall museum": [26.9116, 75.8195],
    "chokhi dhani": [26.7663, 75.8362],
    "bapu bazaar": [26.9198, 75.8232],
    "johari bazaar": [26.9214, 75.8279],

    # Delhi
    "red fort": [28.6562, 77.2410],
    "qutub minar": [28.5245, 77.1855],
    "india gate": [28.6129, 77.2295],
    "humayun's tomb": [28.5933, 77.2507],
    "lotus temple": [28.5535, 77.2588],
    "akshardham": [28.6127, 77.2773],
    "swaminarayan akshardham": [28.6127, 77.2773],
    "jama masjid": [28.6507, 77.2334],
    "chandni chowk": [28.6506, 77.2303],
    "rashtrapati bhavan": [28.6143, 77.1994],
    "dilli haat": [28.5733, 77.2084],
    "lodhi garden": [28.5931, 77.2197],
    "hauz khas village": [28.5494, 77.1947],

    # Goa
    "baga beach": [15.5553, 73.7517],
    "calangute beach": [15.5439, 73.7553],
    "fort aguada": [15.4920, 73.7737],
    "basilica of bom jesus": [15.5009, 73.9116],
    "se cathedral": [15.5034, 73.9135],
    "dudhsagar falls": [15.3144, 74.3143],
    "anjuna beach": [15.5733, 73.7410],
    "chapora fort": [15.6058, 73.7364],
    "vagator beach": [15.5986, 73.7380],
    "palolem beach": [15.0100, 74.0232],
    "dona paula": [15.4533, 73.8055],
    "panaji church": [15.4989, 73.8278],
    "fontainhas": [15.4984, 73.8327],

    # Manali
    "hadimba temple": [32.2483, 77.1802],
    "hidimba devi temple": [32.2483, 77.1802],
    "solang valley": [32.3166, 77.1584],
    "rohtang pass": [32.3716, 77.2466],
    "vashisht springs": [32.2618, 77.1878],
    "vashisht temple": [32.2618, 77.1878],
    "jogini waterfalls": [32.2687, 77.1912],
    "mall road": [32.2396, 77.1887],
    "manali sanctuary": [32.2472, 77.1770],
    "atal tunnel": [32.3619, 77.1352],
    "old manali": [32.2536, 77.1764],

    # Mumbai
    "gateway of india": [18.9220, 72.8347],
    "marine drive": [18.9432, 72.8230],
    "elephanta caves": [18.9633, 72.9315],
    "chhatrapati shivaji terminus": [18.9400, 72.8353],
    "juhu beach": [19.0988, 72.8264],
    "siddhivinayak temple": [19.0169, 72.8304],
    "bandra-worli sea link": [19.0330, 72.8170],
    "colaba causeway": [18.9174, 72.8288],

    # Agra
    "taj mahal": [27.1751, 78.0421],
    "agra fort": [27.1795, 78.0211],
    "fatehpur sikri": [27.0945, 77.6679],
    "mehtab bagh": [27.1800, 78.0423],
    "itmad-ud-daulah": [27.1929, 78.0310],

    # Varanasi
    "kashi vishwanath temple": [25.3109, 83.0107],
    "dashashwamedh ghat": [25.3076, 83.0104],
    "assi ghat": [25.2885, 83.0063],
    "manikarnika ghat": [25.3108, 83.0142],
    "sarnath": [25.3811, 83.0214],
    "ganga aarti": [25.3076, 83.0104],

    # Paris
    "eiffel tower": [48.8584, 2.2945],
    "louvre museum": [48.8606, 2.3376],
    "notre-dame cathedral": [48.8530, 2.3499],
    "arc de triomphe": [48.8738, 2.2950],
    "montmartre": [48.8867, 2.3431],
    "sacre-coeur": [48.8867, 2.3431],
    "champs-elysees": [48.8698, 2.3075]
}


def get_coordinates_for_itinerary(destination: str, daily_plan: list) -> dict:
    """
    Resolves real coordinates for the destination center and daily stops.
    If exact coordinates are known, returns them.
    If place coordinates cannot be safely found, returns None for that stop so false markers are avoided.
    """
    dest_clean = destination.strip().lower()
    center = DESTINATION_COORDINATES.get(dest_clean)

    # Substring check for destination center
    if not center:
        for k, coords in DESTINATION_COORDINATES.items():
            if k in dest_clean or dest_clean in k:
                center = coords
                break

    resolved_stops = []
    if isinstance(daily_plan, list):
        for day_idx, day in enumerate(daily_plan):
            if isinstance(day, dict):
                day_num = day.get("day", day_idx + 1)
                stops = day.get("stops", [])
                for stop_idx, stop in enumerate(stops):
                    if isinstance(stop, dict):
                        place_name = stop.get("place", "").strip()
                        place_lower = place_name.lower()

                        # Try matching attraction coordinates
                        found_coords = None
                        for attr_name, coords in ATTRACTION_COORDINATES.items():
                            if attr_name in place_lower or place_lower in attr_name:
                                found_coords = coords
                                break

                        # If not exact landmark, but center is known, provide slight offset if place is mentioned
                        # But as per prompt: "Do not invent coordinates. If reliable coordinates cannot be obtained,
                        # display the attraction in the itinerary without placing a false marker."
                        if found_coords:
                            resolved_stops.append({
                                "day": day_num,
                                "stop_index": stop_idx + 1,
                                "place": place_name,
                                "lat": found_coords[0],
                                "lng": found_coords[1],
                                "period": stop.get("period", ""),
                                "time": stop.get("time", ""),
                                "activity": stop.get("activity", "")
                            })

    return {
        "destination": destination,
        "center": center,
        "stops_with_coords": resolved_stops,
        "has_map_data": bool(center or resolved_stops)
    }
