# Zewail City Institutional Dashboard

A local dashboard built with Flask, SQLite, JavaScript, and amCharts 5. It explores institutional data for demonstration purposes; **the data is synthetic and is not an official Zewail City release**.

## Repository

- [`backend/app.py`](./backend/app.py) serves the dashboard and its data API.
- [`backend/dashboard_db.py`](./backend/dashboard_db.py) builds the SQLite database from CSV files.
- [`Frontend/`](./Frontend/) contains the dashboard page, styles, and chart logic.
- [`Dataset/`](./Dataset/) contains the source CSV files and Excel snapshot.
- [`zewail.db`](./zewail.db) is the SQLite database used by the dashboard.
- [`requirements.txt`](./requirements.txt) lists the Python dependency.

## Dataset

| Files | Contents |
|---|---|
| [`schools.csv`](./Dataset/schools.csv) | Four schools and illustrative school-level indicators. |
| [`programs.csv`](./Dataset/programs.csv) | Thirteen programs and their school assignments. |
| [`enrollments.csv`](./Dataset/enrollments.csv) | Enrollment, scholarship, GPA, revenue, and employment values by program and year (2021-2026). |
| [`course_metrics.csv`](./Dataset/course_metrics.csv) | Pass rates by school, year, and semester. |
| [`research_publications.csv`](./Dataset/research_publications.csv), [`research_areas.csv`](./Dataset/research_areas.csv), [`publication_schools.csv`](./Dataset/publication_schools.csv), [`publication_areas.csv`](./Dataset/publication_areas.csv) | Synthetic publication demo records and their school and research-area classifications. |

The dataset includes 78 enrollment rows, 72 semester pass-rate rows, and 246 synthetic research demo records. Research titles and IDs are placeholders, DOI values are blank, and research-area assignments are illustrative. None of the figures should be treated as verified university statistics. The Excel workbook, [`zewail_dataset.xlsx`](./Dataset/zewail_dataset.xlsx), contains the original four dashboard tables; research demo data is supplied separately in CSV files.

Net tuition revenue is calculated assuming partial scholarships waive 50% of tuition. Revenue per student is total net tuition revenue converted to EGP and divided by total enrollment.

## Dashboard

The dashboard has Academic Year and School filters, five summary KPIs, six charts, and a data-table modal with CSV export.

| Card | Chart | Data shown |
|---|---|---|
| 1. Multi-Year Growth & GPA Trajectory | Line chart | Headcount or average GPA across 2021-2026, by school or by program within a selected school. |
| 2. Revenue by School | Horizontal bars with a toggle | Switches between net tuition revenue per student (EGP) and total net tuition revenue (million EGP). |
| 3. Publication Share by Primary Research Area (synthetic) | Pie chart | Synthetic publication counts grouped by primary research area. |
| 4. 100% Stacked Funding Mix by School | Stacked columns | Each school's full-scholarship, partial-scholarship, and self-funded enrollment shares. |
| 5. Course Pass Rate by School & Year | Heatmap | Average of Fall, Spring, and Summer pass rates; fixed 70-100% color scale. All years remain visible, and the School filter applies. |
| 6. Employment Rate by Program | Horizontal bars | 90-day employment rate for each program. |

## Run locally

```powershell
python -m pip install -r requirements.txt
python backend/dashboard_db.py
python backend/app.py
```

Open <http://127.0.0.1:5000>. Rebuild the database after changing its source CSV files.
