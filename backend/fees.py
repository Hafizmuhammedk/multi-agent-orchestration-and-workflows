"""
setup_fees_db.py

Run this once to create fees.db with your course fee data.
Re-run anytime you need to update/add courses — safe to run repeatedly (it clears and rebuilds).
"""

import sqlite3

conn = sqlite3.connect("fees.db")
cursor = conn.cursor()

cursor.execute("DROP TABLE IF EXISTS courses")
cursor.execute("""
    CREATE TABLE courses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        course_name TEXT NOT NULL,
        aliases TEXT,
        duration TEXT NOT NULL,
        fee TEXT NOT NULL
    )
""")

data = [
    ("Artificial Intelligence & Data Science", "ai and ds,ai & ds,ai ds", "1 Year", "₹1.70 Lakh"),
    ("Artificial Intelligence & Data Science", "ai and ds,ai & ds,ai ds", "2 Years", "₹3.80 Lakh"),
    ("Artificial Intelligence & Machine Learning", "ai and ml,ai & ml,ai ml", "1 Year", "₹1.64 Lakh"),
    ("Artificial Intelligence & Machine Learning", "ai and ml,ai & ml,ai ml", "2 Years", "₹3.54 Lakh"),
    ("Web Development", "web dev,webdev", "6 Months", "₹80,000"),
    ("Web Development", "web dev,webdev", "1 Year", "₹1.70 Lakh"),
]

cursor.executemany(
    "INSERT INTO courses (course_name, aliases, duration, fee) VALUES (?, ?, ?, ?)",
    data
)

conn.commit()
conn.close()
print("fees.db created and populated successfully.")