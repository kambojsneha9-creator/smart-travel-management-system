import io
from datetime import datetime
from reportlab.lib.pagesizes import letter
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, HRFlowable, KeepTogether
)


def generate_itinerary_pdf(plan_data: dict) -> io.BytesIO:
    """
    Generates a clean, professional, publication-quality travel itinerary PDF
    using ReportLab and returns an in-memory BytesIO stream.
    """
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        rightMargin=36,
        leftMargin=36,
        topMargin=36,
        bottomMargin=36
    )

    styles = getSampleStyleSheet()

    # Custom brand colors matching the web app
    c_primary = colors.HexColor("#173f39")
    c_secondary = colors.HexColor("#0f2d29")
    c_accent = colors.HexColor("#e06b3a")
    c_bg_light = colors.HexColor("#f4f7f5")
    c_text_dark = colors.HexColor("#1c2826")
    c_gray = colors.HexColor("#6c757d")

    # Typography styles
    title_style = ParagraphStyle(
        "DocTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=20,
        leading=24,
        textColor=c_primary,
        alignment=0
    )

    subtitle_style = ParagraphStyle(
        "DocSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=14,
        textColor=c_accent,
        spaceAfter=10
    )

    meta_label_style = ParagraphStyle(
        "MetaLabel",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=12,
        textColor=c_primary
    )

    meta_val_style = ParagraphStyle(
        "MetaValue",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        textColor=c_text_dark
    )

    section_heading = ParagraphStyle(
        "SectionHeading",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=13,
        leading=17,
        textColor=c_primary,
        spaceBefore=14,
        spaceAfter=6
    )

    day_title_style = ParagraphStyle(
        "DayTitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=11,
        leading=15,
        textColor=c_secondary
    )

    stop_place_style = ParagraphStyle(
        "StopPlace",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=13,
        textColor=c_text_dark
    )

    stop_text_style = ParagraphStyle(
        "StopText",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=12,
        textColor=c_text_dark
    )

    badge_style = ParagraphStyle(
        "BadgeText",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=8,
        leading=10,
        textColor=colors.white
    )

    disclaimer_style = ParagraphStyle(
        "Disclaimer",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8,
        leading=11,
        textColor=c_gray,
        spaceBefore=10
    )

    elements = []

    destination = plan_data.get("destination", "Destined Journey")
    days = plan_data.get("duration_days") or plan_data.get("days") or len(plan_data.get("daily_plan", []))
    budget_amount = plan_data.get("budget_amount") or plan_data.get("budget") or "N/A"
    companions = plan_data.get("companions", "Any")
    theme = plan_data.get("theme", "Any")
    pace = plan_data.get("pace", "Balanced")
    source = plan_data.get("source", "Dataset Recommendation")
    notice = plan_data.get("notice", "")

    # Header section
    elements.append(Paragraph("SMART TRAVEL PLANNER USING AI &amp; ML", subtitle_style))
    elements.append(Paragraph(f"Personal Travel Itinerary: {destination}", title_style))
    elements.append(Paragraph(f"Comprehensive {days}-Day Travel Blueprint · Generated on {datetime.now().strftime('%B %d, %Y')}", disclaimer_style))
    elements.append(Spacer(1, 8))
    elements.append(HRFlowable(width="100%", thickness=1.5, color=c_accent, spaceBefore=4, spaceAfter=12))

    # Overview table
    overview_data = [
        [
            Paragraph("<b>Destination:</b>", meta_label_style),
            Paragraph(str(destination), meta_val_style),
            Paragraph("<b>Duration:</b>", meta_label_style),
            Paragraph(f"{days} Days", meta_val_style)
        ],
        [
            Paragraph("<b>Target Budget:</b>", meta_label_style),
            Paragraph(f"₹{int(budget_amount):,}" if isinstance(budget_amount, (int, float)) else str(budget_amount), meta_val_style),
            Paragraph("<b>Companions:</b>", meta_label_style),
            Paragraph(str(companions), meta_val_style)
        ],
        [
            Paragraph("<b>Travel Theme:</b>", meta_label_style),
            Paragraph(str(theme), meta_val_style),
            Paragraph("<b>Travel Pace:</b>", meta_label_style),
            Paragraph(str(pace), meta_val_style)
        ],
        [
            Paragraph("<b>Source:</b>", meta_label_style),
            Paragraph(str(source), meta_val_style),
            Paragraph("<b>Status:</b>", meta_label_style),
            Paragraph("Curated &amp; Verified", meta_val_style)
        ]
    ]

    overview_table = Table(overview_data, colWidths=[90, 180, 90, 180])
    overview_table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), c_bg_light),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#dcdfdc")),
        ("PADDING", (0, 0), (-1, -1), 6),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE")
    ]))
    elements.append(overview_table)
    elements.append(Spacer(1, 10))

    if notice:
        notice_p = Paragraph(f"<b>Note:</b> {notice}", disclaimer_style)
        elements.append(notice_p)
        elements.append(Spacer(1, 6))

    # Budget Breakdown
    budget = plan_data.get("budget_breakdown")
    if isinstance(budget, dict) and budget:
        elements.append(Paragraph("Estimated Cost Breakdown (INR)", section_heading))
        tot = budget.get("estimated_total", 0)
        per_person = budget.get("per_person_cost", 0)
        travellers = budget.get("num_travellers", 1)
        b_status = budget.get("budget_status", "Within budget")

        budget_rows = [
            [
                Paragraph("<b>Expense Category</b>", meta_label_style),
                Paragraph("<b>Estimated Amount (₹)</b>", meta_label_style),
                Paragraph("<b>Summary / Assumption</b>", meta_label_style)
            ],
            [
                Paragraph("Accommodation (Stay)", meta_val_style),
                Paragraph(f"₹{int(budget.get('accommodation', 0)):,}", meta_val_style),
                Paragraph(f"Lodging for {travellers} traveller(s) for {days} nights", meta_val_style)
            ],
            [
                Paragraph("Food &amp; Dining", meta_val_style),
                Paragraph(f"₹{int(budget.get('food', 0)):,}", meta_val_style),
                Paragraph(f"Breakfast, lunch &amp; dinner across {days} days", meta_val_style)
            ],
            [
                Paragraph("Local Transportation", meta_val_style),
                Paragraph(f"₹{int(budget.get('local_transport', 0)):,}", meta_val_style),
                Paragraph("Cabs, autos, transit between tourist spots", meta_val_style)
            ],
            [
                Paragraph("Attraction &amp; Sightseeing Fees", meta_val_style),
                Paragraph(f"₹{int(budget.get('attraction_fees', 0)):,}", meta_val_style),
                Paragraph("Monument entries, heritage tickets and activities", meta_val_style)
            ],
            [
                Paragraph("Buffer &amp; Miscellaneous", meta_val_style),
                Paragraph(f"₹{int(budget.get('miscellaneous', 0)):,}", meta_val_style),
                Paragraph("Water, local snacks, emergency buffer and tips", meta_val_style)
            ],
            [
                Paragraph("<b>Total Estimated Trip Cost</b>", meta_label_style),
                Paragraph(f"<b>₹{int(tot):,}</b>", meta_label_style),
                Paragraph(f"<b>₹{int(per_person):,} per person ({b_status})</b>", meta_label_style)
            ]
        ]

        b_table = Table(budget_rows, colWidths=[160, 120, 260])
        b_table.setStyle(TableStyle([
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#e2eae4")),
            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5cf")),
            ("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#d5e2d8")),
            ("PADDING", (0, 0), (-1, -1), 5),
            ("VALIGN", (0, 0), (-1, -1), "MIDDLE")
        ]))
        elements.append(b_table)
        elements.append(Spacer(1, 10))

    # Day-wise Plan
    daily_plan = plan_data.get("daily_plan", [])
    if isinstance(daily_plan, list) and daily_plan:
        elements.append(Paragraph("Day-by-Day Detailed Itinerary", section_heading))

        for idx, day in enumerate(daily_plan):
            day_elements = []
            if isinstance(day, dict):
                day_num = day.get("day", idx + 1)
                day_title = day.get("title", f"Day {day_num} Exploration")
                stops = day.get("stops", [])

                day_header = Paragraph(f"<b>DAY {day_num} — {day_title}</b>", day_title_style)
                day_elements.append(Spacer(1, 6))
                day_elements.append(day_header)
                day_elements.append(HRFlowable(width="100%", thickness=0.8, color=colors.HexColor("#b9cdc0"), spaceBefore=3, spaceAfter=6))

                if isinstance(stops, list) and stops:
                    stop_rows = []
                    for s_idx, stop in enumerate(stops):
                        if isinstance(stop, dict):
                            place = stop.get("place", "Sightseeing Spot")
                            time_val = stop.get("time") or stop.get("period") or f"Stop {s_idx + 1}"
                            act = stop.get("activity", "")
                            transit = stop.get("travel_duration", "")
                            transit_str = f" · Transit: {transit}" if transit else ""

                            stop_rows.append([
                                Paragraph(f"<b>{time_val}</b>", meta_label_style),
                                Paragraph(f"<b>{place}</b><br/>{act}{transit_str}", stop_text_style)
                            ])
                        else:
                            stop_rows.append([
                                Paragraph(f"Stop {s_idx + 1}", meta_label_style),
                                Paragraph(str(stop), stop_text_style)
                            ])

                    stops_table = Table(stop_rows, colWidths=[90, 450])
                    stops_table.setStyle(TableStyle([
                        ("LINEBELOW", (0, 0), (-1, -2), 0.5, colors.HexColor("#eef1ef")),
                        ("PADDING", (0, 0), (-1, -1), 4),
                        ("VALIGN", (0, 0), (-1, -1), "TOP")
                    ]))
                    day_elements.append(stops_table)
            else:
                day_elements.append(Paragraph(f"<b>Day {idx + 1}:</b> {str(day)}", stop_text_style))

            elements.append(KeepTogether(day_elements))

    # General Travel Advice & Tips
    elements.append(Spacer(1, 10))
    elements.append(Paragraph("Travel Advice &amp; Best Practices", section_heading))
    tips_text = (
        "• <b>Advance Bookings:</b> Book major attraction tickets and inter-city transportation in advance during peak season.<br/>"
        "• <b>Local Commute:</b> Use pre-paid auto counters, licensed app-based cabs, or metro networks where available.<br/>"
        "• <b>Budget Disclaimer:</b> Real-time prices may fluctuate based on seasonal surge, holidays, and specific hotel tiers.<br/>"
        "• <b>Safety &amp; Culture:</b> Respect local dress codes at religious shrines; stay hydrated and keep digital copies of IDs."
    )
    elements.append(Paragraph(tips_text, disclaimer_style))

    # Build document
    doc.build(elements)
    buffer.seek(0)
    return buffer
