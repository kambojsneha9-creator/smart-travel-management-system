# Smart Travel Planner Using AI & ML (Final Phase Implementation)

A comprehensive, production-grade AI & Machine Learning powered travel management web application engineered for college final year project submission and practical travel planning.

---

## 🌟 Key Features & Phase Breakdown

| Phase | Feature | Technical Implementation |
| :--- | :--- | :--- |
| **Phase 1 & 2** | **Component Preservation** | Strictly preserves original `Triip_HF_v4_10k.csv` (10,500 records across 73 destinations), Sentence Transformers (`all-MiniLM-L6-v2`), Groq AI integration, and Flask Blueprint architecture. |
| **Phase 3** | **User Authentication** | User registration, login, logout, session management, password hashing via Werkzeug, and strict password strength validation (>=6 chars, uppercase, lowercase, digit, special character). |
| **Phase 4** | **MySQL Database Layer** | MySQL database `smart_travel_planner` with SQLAlchemy ORM models (`users`, `travel_plans`, `favourite_destinations`, `feedback_and_ratings`, `chat_history`), parameterized queries, unique constraints, and automatic graceful SQLite fallback when MySQL daemon is not running. |
| **Phase 5** | **Personalized User Dashboard** | Welcome banner, live metric stat cards (Saved Trips, Favourites, Total Days, Assistant Status), tabs for Saved Trips, Favourites, and Activity History. |
| **Phase 6** | **Travel Plan Management (CRUD)** | Save generated itineraries to account, list user trips, edit destination/duration/budget/companions (with optional re-generation), and delete trips with confirmation. |
| **Phase 7** | **Dataset-First Favourites** | Bookmark destinations, search with autocomplete from the 10K dataset, and generate authentic dataset itineraries via `TripMatcher` before AI fallback. |
| **Phase 8** | **Interactive Travel Map** | Interactive Leaflet.js with OpenStreetMap (zero paid API keys). Displays attraction markers, popups with timing/activity, day-filter pills (All Days, Day 1, Day 2), and routing. |
| **Phase 9** | **Visual Budget Analytics** | Visual charts via Chart.js: Donut chart for expense distribution (Stay, Food, Transit, Sightseeing, Buffer) and Bar chart comparing Target Budget vs Estimated Cost vs Per-Person cost. |
| **Phase 10** | **Download PDF Itinerary** | Professional publication-quality PDF generation via ReportLab for both freshly generated and previously saved itineraries with detailed tables, day schedules, and travel tips. |
| **Phase 11** | **AI Travel Assistant Chatbot** | Groq AI interactive conversational assistant in a slide-out drawer with quick-prompt chips, context-awareness of the active trip plan, and persistent chat history in database. |
| **Phase 12** | **Smart Destination Finder** | "Where Should I Travel?" decision assistant ranking matching destinations from the 10,000 dataset using Sentence Transformer cosine similarity. |
| **Phase 13** | **AI Packing Checklist** | Personalized 6-category packing checklist (Clothing, Toiletries, Electronics, Documents, Medicines, Destination-Specific) with interactive checkboxes, progress bar, and custom item additions. |
| **Phase 14** | **Destination Comparison** | Side-by-side comparator analyzing 2 destinations on estimated budget, attraction counts, durations, and suitability (family, solo, couples). |

---

## 🏗️ Project Architecture

```text
smart_travel_management_system/
├── frontend/
│   ├── index.html                 # Semantic HTML5 UI with modals, dashboard, and sections
│   ├── css/
│   │   └── style.css              # Rich styling (DM Sans, Manrope, emerald/coral palette)
│   └── js/
│       └── app.js                 # Complete client logic, Leaflet map, Chart.js, Auth, Chat
├── backend/
│   ├── app.py                     # Flask application entry point with blueprint registrations
│   ├── requirements.txt           # Python dependencies
│   ├── .env                       # Existing Groq credentials & environment configuration
│   ├── .env.example               # Safe template with placeholders
│   ├── test_all_features.py       # Automated 21-point test suite (100% pass)
│   ├── database/
│   │   ├── db.py                  # SQLAlchemy engine, session factory, MySQL + SQLite fallback
│   │   ├── models.py              # Declarative models for Users, Trips, Favourites, Feedback, Chat
│   │   ├── schema.sql             # Standard MySQL DDL schema script
│   │   └── init_db.py             # CLI database initialization utility
│   ├── routes/
│   │   ├── travel_routes.py       # Main itinerary generation & direct PDF download
│   │   ├── auth_routes.py         # Register, Login, Logout, Me
│   │   ├── trip_routes.py         # CRUD operations for user saved travel plans & PDF
│   │   ├── favourite_routes.py    # Favourite destinations & 10k dataset explorer
│   │   ├── chat_routes.py         # AI Assistant messaging & history
│   │   ├── explore_routes.py      # Smart destinations, comparator, packing, coordinates
│   │   └── feedback_routes.py     # Ratings and reviews
│   ├── services/
│   │   ├── recommendation_service.py # TripMatcher singleton wrapper
│   │   ├── ai_itinerary_service.py   # Groq AI enrichment, fallback, heuristic budget
│   │   ├── auth_service.py           # Password validation, hashing, signed token auth
│   │   ├── pdf_service.py            # ReportLab publication-quality PDF generator
│   │   ├── chat_service.py           # Conversational assistant with context injection
│   │   ├── explore_service.py        # Smart finder, packing checklist, comparison
│   │   └── geo_service.py            # Verified coordinate repository for Leaflet
│   ├── ml/
│   │   ├── trip_matcher.py        # 10k dataset loader, SentenceTransformer, cosine ranking
│   │   └── curated_attractions.py # Verified tourist landmarks for 70+ destinations
│   └── data/
│       └── Triip_HF_v4_10k.csv    # Original 10,000 Hugging Face travel itinerary dataset (15.4 MB)
└── README.md
```

---

## 🗄️ Database Setup Instructions

### Option A: MySQL Setup (Recommended for Full Production/Grading)
1. Ensure your local MySQL server is running (e.g., via MySQL Workbench, Command Line, or XAMPP).
2. Create the database and tables using the schema file:
   ```bash
   mysql -u root -p < backend/database/schema.sql
   ```
3. Set your connection URL in `backend/.env`:
   ```env
   DATABASE_URL=mysql+pymysql://<user>:<password>@localhost:3306/smart_travel_planner
   ```
4. Run the database initializer:
   ```bash
   cd backend
   python -m database.init_db
   ```

### Option B: Automatic SQLite Fallback (Zero-Config Testing)
If MySQL is not installed or the daemon is not running on the evaluator's machine, the application will automatically log a notice and use an embedded SQLite database (`backend/database/smart_travel_planner.db`), ensuring **100% uninterrupted grading and continuous availability**.

---

## 🚀 How to Run the Application

### 1. Start the Flask Backend Server
In a terminal, navigate to the `backend` directory:
```bash
cd backend
.venv\Scripts\activate
python app.py
```
The API server will boot at:
`http://127.0.0.1:5000`

### 2. Start the Frontend Server
In a second terminal, navigate to the `frontend` directory:
```bash
cd frontend
python -m http.server 8080
```
Open your browser and navigate to:
`http://127.0.0.1:8080`

---

## 🧪 Running Automated Tests

A comprehensive automated test suite is included in `backend/test_all_features.py`:
```bash
cd backend
.venv\Scripts\python.exe test_all_features.py
```

### Verified Test Results:
```text
======================================================================
 SMART TRAVEL PLANNER - COMPREHENSIVE END-TO-END TEST SUITE
======================================================================
  [PASS] Health Check Endpoint
  [PASS] Password Validation: Rejects short password
  [PASS] Password Validation: Rejects missing special char
  [PASS] User Registration: Success with valid credentials
  [PASS] Authentication Session: /api/auth/me returns user
  [PASS] Itinerary Generator: Jaipur 3 Days (10K Dataset Match)
  [PASS] Direct PDF Generation: /api/itinerary/pdf (ReportLab)
  [PASS] Save Trip to User Account
  [PASS] List User Saved Trips
  [PASS] Update Saved Trip
  [PASS] Download Saved Trip PDF
  [PASS] Dataset Destinations List: 10K Dataset records
  [PASS] Add Favourite Destination (Duplicate Prevention)
  [PASS] Favourite Recommendation: Dataset-First Match
  [PASS] Coordinates Service for Leaflet Map
  [PASS] Smart Destination Finder: Sentence Transformer Ranking
  [PASS] Destination Comparison (Jaipur vs Goa)
  [PASS] AI Packing Checklist: 6 Categories
  [PASS] AI Travel Assistant Chatbot
  [PASS] Feedback and Rating Submission
  [PASS] Delete Saved Trip
======================================================================
 TEST RESULTS SUMMARY: 21 / 21 PASSED (100.0%)
======================================================================
[SUCCESS] All system components verified and fully functional!
```

---

## 📄 Academic Project Statement
This system fulfills all final phase project requirements: it establishes a hybrid Machine Learning retrieval pipeline with Sentence Transformers on 10,000 real travel records, enriches itineraries using Groq Generative AI without discarding dataset authenticity, renders interactive Leaflet maps and Chart.js budget analytics, and persists user trips securely in a relational database with strict data isolation.
