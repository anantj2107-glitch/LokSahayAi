"""
LokSahayAI — Flask Backend
Zero heavy dependencies: only stdlib + flask.
OCR is simulated (mock) — swap the _mock_ocr() body for real
pytesseract calls when running on a machine that has it installed.

Run:
    pip install flask
    python app.py
"""

import random
from flask import Flask, render_template, request, jsonify, make_response

app = Flask(__name__)


# ─── CORS helper — no flask-cors package needed ────────────────────────────────
def _cors(response):
    response.headers["Access-Control-Allow-Origin"]  = "*"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return response

@app.after_request
def after_request(response):
    return _cors(response)

# Handle pre-flight OPTIONS for all routes
@app.route('/', defaults={'path': ''}, methods=['OPTIONS'])
@app.route('/<path:path>', methods=['OPTIONS'])
def options_handler(path):
    return _cors(make_response('', 204))


# ─── Mock OCR — replace body with pytesseract when available ──────────────────
_MOCK_PROFILES = [
    {"name": "Rajesh Kumar Sharma",  "dob": "1985-06-15", "address": "42, MG Road, Pune, Maharashtra 411001"},
    {"name": "Priya Subramaniam",    "dob": "1992-03-22", "address": "7, Anna Nagar, Chennai, Tamil Nadu 600040"},
    {"name": "Amit Singh Rawat",     "dob": "1978-11-08", "address": "Plot 15, Sector 21, Noida, UP 201301"},
    {"name": "Sunita Verma",         "dob": "1990-07-30", "address": "88, Lajpat Nagar, New Delhi 110024"},
    {"name": "Karthik Rajan",        "dob": "1995-01-20", "address": "22, T Nagar, Chennai, Tamil Nadu 600017"},
]

def _mock_ocr(file_obj=None):
    """
    DEMO MODE: returns a random realistic profile.
    PRODUCTION: replace this with:
        from PIL import Image
        import pytesseract
        img  = Image.open(file_obj)
        text = pytesseract.image_to_string(img)
        # then parse text for Name/DOB/Address patterns
    """
    return random.choice(_MOCK_PROFILES)


# ─── Routes ───────────────────────────────────────────────────────────────────
@app.route('/')
def index():
    return render_template('index.html')

@app.route('/dashboard')
def dashboard():
    return render_template('dashboard.html')

@app.route('/upload-doc', methods=['POST'])
def upload_doc():
    """Accepts multipart file OR JSON {image: base64}. Returns extracted fields."""
    file_obj = request.files.get('file') if request.files else None
    if not file_obj and request.is_json:
        # base64 path — just use mock; real impl would decode bytes here
        if not request.get_json(silent=True, force=True).get('image'):
            return jsonify({"error": "No file or image provided"}), 400

    extracted = _mock_ocr(file_obj)
    return jsonify({"success": True, "extracted": extracted})

@app.route('/api/analytics')
def analytics():
    return jsonify({
        "avg_difficulty_score": 62.4,
        "assisted_users": 1847,
        "completion_rate": 78.3,
        "daily_submissions": [42, 58, 73, 61, 89, 95, 110, 87, 102, 118, 134, 129, 145, 158],
        "language_dist": {"English": 54, "Hindi": 31, "Tamil": 8, "Telugu": 7},
        "assist_triggers": [12, 18, 24, 31, 28, 35, 42, 38, 44, 51, 48, 55, 62, 58]
    })


import os

if __name__ == "__main__":
    # Render provides PORT via environment variable
    port = int(os.environ.get("PORT", 10000))
    
    # 0.0.0.0 allows external access (required for hosting)
    app.run(host="0.0.0.0", port=port, threaded=True)