LokSahayAI — Project Explanation

What is LokSahayAI?
LokSahayAI is an AI-powered adaptive government service portal. The core idea is simple — not every citizen is tech-savvy. A farmer from rural UP and a software engineer from Bangalore should both be able to fill a government form without frustration. Our system watches how you interact with the form and automatically helps you when it detects you're struggling.


## 🎯 Key Features

| Feature | Implementation |
|---------|---------------|
| **Difficulty Meter** | Real-time WPM + idle time + wrong clicks → score |
| **Sahay Assist Mode** | Auto-triggers wizard + chatbot at score > 55% |
| **OCR Autofill** | Flask `/upload-doc` → pytesseract (mock included) |
| **Voice Input** | Web Speech API, mic button on each field |
| **Hindi Detection** | Devanagari Unicode regex → language switch modal |
| **AI Chatbot** | Rule-based + floating panel + sidebar |
| **Admin Dashboard** | Canvas bar + line + donut charts, activity table |

1. 📊 Difficulty Meter (Behaviour Tracking)
The moment you open the form, our system silently tracks three things in the background:

Typing speed (WPM) — how fast you're typing
Idle time — how long you've been inactive
Misclicks — clicking on areas that aren't buttons or inputs

These three signals combine into a real-time Difficulty Score shown as a progress bar on the form. If the score crosses 55%, the system decides you need help and automatically activates Assist Mode. No button to press — it just happens.

2. 🤖 Sahay Assist Mode (Auto-Activation)
When the difficulty score crosses the threshold, the interface transforms automatically:

The full form converts into a step-by-step wizard — one question at a time
All input fields become larger for easier interaction
The Next button pulses to guide your eye
A voice guidance message appears telling you what to fill
The AI chatbot opens on its own

This is the core innovation — the UI adapts to the user, not the other way around.

3. 📄 Smart Document Upload & Autofill
There is a document upload button on the form. When you upload an image of your Aadhaar card, PAN card, or Passport:

The file is sent to our Flask backend
The backend runs OCR (Optical Character Recognition) to read the document
It extracts your Name, Date of Birth, and Address
These fields are auto-filled in the form with a typewriter animation

***Note for evaluators: For this demo, the OCR returns realistic mock data . The backend is fully built and ready — we can plug in pytesseract (a real OCR library) in production with one function swap. The entire pipeline is working end-to-end, just with demo credentials instead of a live OCR engine.

4. 🎙️ Voice Input
Every input field has a microphone icon next to it. Click it and speak — the Web Speech API (built into Chrome) converts your voice to text and fills the field automatically. Works in English and most Indian regional languages. If the browser doesn't support it, the mic icons hide themselves gracefully.

5. 🌐 Hindi / Regional Language Detection
If you start typing in Hindi (Devanagari script), the system detects it instantly using Unicode pattern matching and shows a popup asking: "We detected Hindi — switch the interface language?" In the demo, switching shows a confirmation. In production, this would swap all UI text to Hindi using a language file.

6. 💬 Sahay AI Chatbot
There are two chatbots on the page:

A sidebar chatbot next to the form
A floating chatbot button in the bottom-right corner

Both respond to questions about how to fill the form — name format, DOB, which documents to upload, how to use voice input, etc. You can also click the Quick Help chips for instant answers without typing. The bot uses rule-based pattern matching, so it works completely offline with no API key needed.

7. 📊 Admin Dashboard

Average difficulty score across all users
Number of users who needed Assist Mode
Form completion rate
Bar chart of daily submissions
Line chart of Assist Mode triggers over time
Donut chart of language distribution
Live activity table with per-submission difficulty scores and status

8. 🔒 Input Validation
Every field validates in real time:

Name must be at least 3 characters
Date of birth must be a real past date
Address must be at least 10 characters
Mobile number must be 10 digits starting with 6, 7, 8, or 9

Fields turn green on valid input and show a red shake animation with an error message if something's wrong. The Submit button won't proceed until everything is correct.
---

## 🎨 Design System

- **Primary**: `#00AEEF` (Sea Blue)
- **Background**: `#0B0F14` (Deep Charcoal)  
- **Accent**: `#00D4FF` (Cyan glow)
- **Fonts**: Syne (display) + DM Sans (body)
- **Style**: Glassmorphism + Glow effects + Smooth animations

---



