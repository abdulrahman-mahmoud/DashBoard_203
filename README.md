# DashBoard_203

Simple Flask + SQLite dashboard using the dataset in `Dataset/`.

## Run

```powershell
python -m pip install -r requirements.txt
python backend/app.py
```

Open http://127.0.0.1:5000.

## What it does

- Reads `Dataset/blaban_train.csv` with Pandas.
- Creates `dashboard.db` and stores the data in one SQLite table named `sales`.
- Serves the dashboard from `Frontend/`.
- `/api/rows` returns all rows as JSON for the frontend.

## Files

- `app.py` - Flask app and SQLite import
- `requirements.txt`
- `Frontend/` - HTML, CSS, JavaScript
- `Dataset/` - source CSV