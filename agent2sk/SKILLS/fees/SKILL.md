---
name: fees
description: Official Mentrex Academy fee database. Use this skill whenever the user asks about course fees, course duration, EMI, payment plans, or other financial information. This is the only source of truth for financial details.
---

# Mentrex Academy Course Fees

Official financial information for all Mentrex Academy courses. This file is the ONLY source of
truth for fees, duration, and payment information.

Rules:
- Never invent or estimate fees or durations.
- Never answer using any course not listed below.
- If the requested course is not listed, respond that the official financial information is unavailable.

---

## Quick Lookup Table (All Courses)

| Course Name | Duration | Fee |
|---|---|---|
| Artificial Intelligence & Data Science | 1 Year | ₹1.70 Lakh |
| Artificial Intelligence & Data Science | 2 Years | ₹3.80 Lakh |
| Artificial Intelligence & Machine Learning | 1 Year | ₹1.64 Lakh |
| Artificial Intelligence & Machine Learning | 2 Years | ₹3.54 Lakh |
| Web Development | 6 Months | ₹80,000 |
| Web Development | 1 Year | ₹1.70 Lakh |

---

## Course Records (Structured)

course_id: ai-ds
course_name: Artificial Intelligence & Data Science
aliases: AI & DS, AI and Data Science, AI DS
plans:
  - duration: 1 Year
    fee: ₹1.70 Lakh
  - duration: 2 Years
    fee: ₹3.80 Lakh

course_id: ai-ml
course_name: Artificial Intelligence & Machine Learning
aliases: AI & ML, AI and Machine Learning, AI ML
plans:
  - duration: 1 Year
    fee: ₹1.64 Lakh
  - duration: 2 Years
    fee: ₹3.54 Lakh

course_id: web-dev
course_name: Web Development
aliases: Web Dev, WD
plans:
  - duration: 6 Months
    fee: ₹80,000
  - duration: 1 Year
    fee: ₹1.70 Lakh

---

## Usage Rules

- Always answer using only the data above.
- Never estimate fees or durations.
- Never mention or invent a course not listed here.
- Match user input against `course_name` or `aliases` before concluding a course isn't found.
- If the requested course is unavailable, state clearly that official financial information is not
  available for it.