# Zewail City Institutional Intelligence Dashboard

DSAI203 (Data Integration & Visualization) — Fall 2026. A small Flask + SQLite + amCharts 5 dashboard for **synthetic** institutional data about Zewail City of Science, Technology and Innovation. It is **not** an official Zewail City data release.

**Status:** local development dashboard. Not deployed anywhere.

## Project objectives

- Integrate institutional records from CSV source tables into a normalized SQLite store.
- Serve data read-only through a Flask JSON API.
- Render six interactive **amCharts 5** charts in a preserved layout.
- Provide global filters, KPIs, a data-table modal, and CSV export.
- Keep the existing visual identity (no redesign).

## Technology stack

- Python 3 + Flask
- SQLite (`zewail.db`)
- HTML / CSS / vanilla JavaScript
- amCharts 5 (CDN: `index`, `xy`, `percent`, `themes/Animated`)
- No additional frontend libraries; no build step.

## Academic scope (CSAI)

Zewail City's School of Computational Sciences and Artificial Intelligence (**CSAI**) has exactly **three** programs in this project. **`CS` (Computer Science) is NOT a CSAI program and was intentionally removed.**

- **DSAI** — Data Science and Artificial Intelligence
- **SWD** — Software Development
- **IT** — Information Technology

These three are represented consistently in `Dataset/programs.csv`, `Dataset/enrollments.csv`, `Dataset/zewail_dataset.xlsx`, `zewail.db`, `/api/programs`, `/api/enrollments`, and the frontend.

**Current scope:** 4 schools (**CSAI, ENG, SCI, BUS**), **13 programs** total (CSAI 3 + ENG 5 + SCI 4 + BUS 1), **78** enrollment rows (13 × 6 years, 2021–2026), **72** course-metric rows (4 schools × 3 semesters × 6 years), and **246 synthetic research-demo publication rows**.

CSAI school record name in `Schools`: `School of Computational Sciences and Artificial Intelligence`.

## Data sources & limitations

- Source CSVs in `Dataset/`: `schools.csv`, `programs.csv`, `enrollments.csv`, `course_metrics.csv`, `research_publications.csv`, `research_areas.csv`, `publication_schools.csv`, and `publication_areas.csv`.
- `Dataset/zewail_dataset.xlsx`: source snapshot of the original four dashboard tables; the research-demo records are maintained separately in CSV and are not represented in this workbook.
- Source HTML reference: `Alternative/gemini-code-1795608485777 (1).html`.
- **All data is synthetic**, generated for this project; it is **not** verified official Zewail City data.
- No real faculty/staff names or personal data. The `dean` column from the original source was dropped.
- **Net tuition revenue** assumes partial scholarships waive **50%** of tuition: `net = (self_funded*1 + partial_scholarship*0.5) * tuition_k / 1000`. Revenue in **million EGP**.
- Synthetic indices (`research`, `employment`, `labs`, `satisfaction`, `retention` 0–100; `pass_rate`; `avg_gpa`; `employment_rate`; `growth`; `base_students`; `tuition_k`) are illustrative, not real measurements.
- Research publication CSV rows are **synthetic demonstrations**, not actual publication records or university statistics. Titles and IDs are explicitly marked synthetic; DOI values are blank. Their school/year counts and research-area assignments are illustrative only. Research-area names are demonstration categories, not a verified taxonomy of Zewail City research. Collaboration data is not included.
- `CS` exclusion is intentional (see CSAI scope); counts are 13/78, not the original source's 14/84.

### Card 3 research demo data

The publication-share pie uses synthetic CSV data to demonstrate the requested view. When verified university records become available, replace these demo rows rather than treating them as actual performance. The research CSVs use this normalized structure:

- `Research_Publications`: `publication_id` (PK), `title`, `publication_year`, `publication_type`, `doi` (blank/nullable unique), `source`, `data_status`.
- `Research_Areas`: `research_area_id` (PK), `name`, `data_status`.
- `Publication_Schools`: (`publication_id`, `school_code`) (PK), `is_primary`, `data_status`.
- `Publication_Areas`: (`publication_id`, `research_area_id`) (PK), `is_primary`, `data_status`.

Each synthetic record has one primary school and one primary area, so the pie counts each publication once by its primary area. It follows the dashboard's year and school filters. Add verified collaborator organizations and publication-to-organization links only if collaboration is later measured.

## Database structure (`zewail.db`)

SQLite, normalized, created by `backend/dashboard_db.py`. Foreign keys **ON** per connection; `PRAGMA integrity_check` = `ok`; `PRAGMA foreign_key_check` = empty.

### `Schools` (PK `code`)
`code`, `school_id`, `name`, `color`, `research`, `employment`, `labs`, `satisfaction`, `retention`.

### `Programs` (PK `program_id`, UNIQUE `code`, FK `school_code → Schools.code`)
`program_id`, `code`, `name`, `school_code`, `base_students`, `growth`, `tuition_k`, `base_emp`, `base_gpa`.

### `Enrollments` (PK `enrollment_id`, UNIQUE(`year`,`program_code`), FK `program_code → Programs.code`, FK `school_code → Schools.code`)
`enrollment_id`, `year`, `program_code`, `program_name`, `school_code`, `total_students`, `full_scholarship`, `partial_scholarship`, `self_funded`, `avg_gpa`, `honors_count`, `good_standing_count`, `probation_count`, `tuition_k_egp`, `net_revenue_m_egp`, `employment_rate`.

### `Course_Metrics` (PK `metric_id`, UNIQUE(`year`,`school_code`,`semester`), FK `school_code → Schools.code`)
`metric_id`, `year`, `school_code`, `semester`, `pass_rate`.

### `Research_Publications` (PK `publication_id`)
`publication_id`, `title`, `publication_year`, `publication_type`, `doi`, `source`, `data_status`.

### `Research_Areas` (PK `research_area_id`, UNIQUE `name`)
`research_area_id`, `name`, `data_status`.

### `Publication_Schools` (composite PK `publication_id`,`school_code`; FKs to publications and schools)
`publication_id`, `school_code`, `is_primary`, `data_status`.

### `Publication_Areas` (composite PK `publication_id`,`research_area_id`; FKs to publications and research areas)
`publication_id`, `research_area_id`, `is_primary`, `data_status`.

**Indexes:** `idx_enrollments_year`, `idx_enrollments_school`, `idx_enrollments_program`, `idx_course_metrics_year`, `idx_course_metrics_school`, `idx_programs_school`, `idx_research_publications_year`, `idx_publication_schools_school`, `idx_publication_areas_area`.

`program_name` is retained (used by frontend tooltips) though it duplicates `Programs.name`; `Schools.color` is retained but the app uses a single `SCHOOL_COLORS` constant. Database initialization is **separate** from normal startup.

## Backend structure

- `backend/app.py` — Flask app; serves `Frontend/`; read-only APIs; parameterized SQL; **does not rebuild the DB on startup**.
- `backend/dashboard_db.py` — `init_db()` (explicit rebuild in a transaction), `load_data()` alias, `get_db()`, `integrity_report()`, `__main__`. No writes from API routes.
- `requirements.txt`

### Read-only API

- `GET /` — dashboard
- `GET /api/schools`
- `GET /api/programs`
- `GET /api/enrollments?year=YYYY&school=CODE` (school optional; `ALL`/empty = no filter; CODE one of CSAI/ENG/SCI/BUS; year 2021–2026 integer)
- `GET /api/course_metrics?year=YYYY&school=CODE`
- `GET /api/research_data` — synthetic research publications, research areas, and their school/area links.
- Invalid `year`/`school` → **HTTP 400** `{"error": ...}`; empty results → `[]`; `/api/rows` is **not** provided.

## Frontend structure

- `Frontend/index.html`
- `Frontend/styles.css`
- `Frontend/dashboard.js` — loads dashboard data via `fetch` at startup; no hardcoded chart data; `SCHOOL_COLORS` once; `KPI_DEFS`; `getCleanRoot`; `escapeHtml` for safe table rendering; filtered modal + filtered CSV; server-unreachable message; amCharts logo not hidden.

## Dashboard features

- Header eyebrow + title + record pill; no gradient/sticky header.
- Filter bar: **Academic Year** (2021–2026, newest default), **School** (All / CSAI / ENG / SCI / BUS).
- One-sentence computed summary.
- 5 KPI cards (Total Enrolled Students, Weighted Average GPA, 90-Day Employment Rate, Net Tuition Revenue million EGP, Scholarship Coverage) with original formulas + optional "vs previous year".
- **Six charts**: 1 Multi-Year Growth & GPA Trajectory (line/area; school checkboxes; Headcount/Avg GPA; shared categorical program colors); 2 Net Revenue per Student by School (horizontal bars; total net tuition revenue divided by total enrollment); 3 Publication Share by Primary Research Area (pie using clearly labeled synthetic demo data); 4 100% Stacked Funding Mix by School (full, partial, and self-funded enrollment shares); 5 Course Pass Rate by School & Year (heatmap of the average of three semester rates, fixed 70–100% scale with numeric legend; all years remain visible and school filter applies); 6 Employment Rate by Program (bar). See `Frontend/dashboard.js`.
- Quiet **View data tables** modal; dynamic counts; **CSV export** of currently filtered rows.
- Responsive; no horizontal scroll ~1024px+.

## Install & run

```powershell
python -m pip install -r requirements.txt
python backend/dashboard_db.py        # initialize / rebuild zewail.db from Dataset/*.csv
python backend/app.py
```

Open **http://127.0.0.1:5000**. (Defaults host `127.0.0.1`, port `5000`; env `PORT`, `HOST`, `FLASK_DEBUG`, `DASHBOARD_DB`.)

A standalone `how_to_run.doc` is provided.

