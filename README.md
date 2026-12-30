# Mile Hunters — Morning Walk & Run Android App

<p align="center">
  <img src="frontend/public/app-logo.jpg" alt="Mile Hunters Logo" width="180" />
</p>

**Two Friends • 5 AM Strides • Conquering Every Mile**

---

## Download Latest Android APK (v6.0)

- **[Download MileHunters.apk (v6.0)](https://github.com/RIFAAS07/mile-hunters/releases/latest/download/MileHunters.apk)** *(Android 5.1+)*

---

## Features (v6.0)

- **Live Step Counter & Auto Walk ↔ Run Switch:** Uses your phone's accelerometer sensor with height-based stride length calculation and automatic Walk/Run switching based on cadence (`steps/min`).
- **Live GPS Location & Route Map:** Real-time GPS tracking, reverse-geocoded place names (OpenStreetMap), route polyline preview, and one-tap **View Map** (Google Maps).
- **Smart Automatic Calorie Analysis:** Calculates burned calories automatically from weight, height, steps, mode (walk vs. run), distance, and duration.
- **Temperature-Based Water Goal & Reminder Alerts:** Auto-detects outdoor temperature via Open-Meteo (plus manual slider & high body temp bonus) and schedules recurring Android water reminder notifications.
- **Body-Profile Fitness Predictor:** Analyzes **Name, Height, Weight, Target Weight, and DOB** to recommend daily steps, walk/run minutes, calorie burn target, BMI category, and joint-safe activity plans.
- **Morning Alarms & Custom Voice Ring:** Record your own voice clip directly inside the app, pick any MP3 ringtone, use spoken Tamil/Tanglish/English TTS wake-up messages, or choose 5 built-in tones.
- **Universal Mobile Music Hub:** Auto-detects installed Android music apps (with real icons and direct native launch), YouTube & YT Music quick launch, attach **any installed APK** or **custom music website URL**, and live **Prev / Play-Pause / Next** media controls.
- **Multi-User Accounts:** Separate User ID & password login for each person so everyone keeps their own workouts, alarms, goals, and predictions.
- **14-Day Forecast & History:** Filterable Walk/Run List & Calendar history, active streak counter, Dark/Light mode, and 14-day distance & pace trend predictions.

---

## Project Structure

```text
mile-hunters/
├── .github/workflows/build-android-apk.yml   # Automated cloud APK builder
├── backend/                                  # Node.js + Express + TypeScript + SQLite (sql.js)
└── frontend/                                 # React 18 + TypeScript + Vite + Tailwind + Capacitor Android
    ├── android/                              # Native Android project + MusicLauncherPlugin.java
    └── src/                                  # Components, engines, hooks, native bridges
```

---

## Local Development

```bash
# Install dependencies
npm run install:all

# Start SQLite backend (http://localhost:4000)
npm run dev:backend

# Start React frontend (http://localhost:5173)
npm run dev:frontend
```
