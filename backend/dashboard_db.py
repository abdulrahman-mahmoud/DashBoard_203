import os
import sqlite3

import pandas as pd

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.environ.get("DASHBOARD_DB", os.path.join(BASE_DIR, "dashboard.db"))
CSV_PATH = os.path.join(BASE_DIR, "Dataset", "blaban_train.csv")
TABLE_NAME = "sales"
FRONTEND_DIR = os.path.join(BASE_DIR, "Frontend")


def load_data():
    # Read the existing CSV and do very simple cleaning.
    df = pd.read_csv(CSV_PATH)
    for col in df.columns:
        if pd.api.types.is_numeric_dtype(df[col]):
            df[col] = df[col].fillna(0)
        else:
            df[col] = df[col].fillna("Unknown")

    conn = sqlite3.connect(DB_PATH)
    df.to_sql(TABLE_NAME, conn, if_exists="replace", index=False)
    conn.close()


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn