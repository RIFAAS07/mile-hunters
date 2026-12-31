# Mile Hunters — Morning Walk & Run Android App

<p align="center">
  <img src="frontend/public/app-logo.jpg" alt="Mile Hunters Logo" width="180" />
</p>

**Two Friends • 5 AM Strides • Conquering Every Mile**

---

## Download Latest Android APK (v14.0)

- **[Download MileHunters.apk (v14.0)](https://github.com/RIFAAS07/mile-hunters/releases/latest/download/MileHunters.apk)** *(Android 5.1+)*
- **[Cloudflare Download Page](https://mile-hunters.pages.dev)** • **[GitHub Pages](https://rifaas07.github.io/mile-hunters/)**

---

## Features (v14.0)

- **Easy Visual Water Guide (Children to Elders):** Glass icons filling visually, simple 3-step taps (`30m–2hrs` • `½L–2L bottle` • `😊 Normal / 😓 Sweat / 🥵 Hot`), bottle refill count, giant `+1 Glass` / `+1 Bottle` buttons, and **`🔊 Listen`** voice readout!
- **Dark Rounded Steps Chart (`Day | Week | Month | Year`):** Shows `Avg`, `Total`, dashed orange goal line, stars on goal days, green `Best` bar, and crisp white `Today` bar.

- **Accurate GPS Distance (km):** Tight outdoor GPS filtering (`<= 35m` accuracy), anchor advancement only on real movement (`>= 6m`), and mode-specific speed caps (`3.2 m/s` Walk / `5.2 m/s` Jog / `8.5 m/s` Run) so slow walks never drop distance and indoor drift adds zero fake km.

- **Accurate Filtered Step Detection & SQLite Persistence:** Low-pass gravity filter + moving average + dynamic peak threshold + mode-specific debounce (`400ms` Walk / `320ms` Jog / `250ms` Run), height-based stride math (`0.415 / 0.55 / 0.70`, fallbacks `0.76m / 1.05m / 1.35m`), `POST /api/activities` with duplicate-save protection (`client_request_id`), `GET /api/steps/today`, optimistic UI update, and Walking + Jogging + Running = Total breakdown card.

- **Strava-Style Visual Workout Hub (`Muscle & Definition`):** 6 crisp flat-vector human workout illustrations on sleek `#000000` dark cards (`Park`, `Abs & Core`, `Legs & Glutes`, `Upper Body`, `Fat Burn HIIT`, `Warm-Up & Stretch`) — all FREE & unlocked offline!

- **Live Playable Songs Inside Mile Hunters:** Instant search for Tamil, Anirudh, A.R. Rahman, Yuvan, Ilaiyaraaja & Workout hits (plus offline full-length MP3s & in-app YouTube/Spotify embeds) — keeps playing in the mini-player while walking/jogging/running!
- **Smart Music App Detection:** Automatically excludes `ReVanced Manager` / `MicroG`, supports `Joytify`, and auto-detects or 1-tap links modded blue `"M"` `YT Music` apps.

- **6 Realistic Human Demo Workouts:** Park, Abs & Core, Legs & Glutes, Upper Body, Fat Burn HIIT, and Warm-Up & Stretch — shaded human trainer figure with target muscle glow & Beginner/Moderate/Pro levels.
- **In-App Music Player & Smart YT Music Launcher:** Plays YouTube, Spotify, SoundCloud, and MP3 links right inside Mile Hunters, plus auto-detects & 1-tap links custom/modded blue `"M"` YT Music apps.

- **3 Modes: Walk / Jog / Run + Live Animated Character:** Visible animated motion figure switches smoothly between Walk, Jog, and Run automatically by step speed (cadence).
- **Selectable Daily Step Target & Auto Calories:** Pick your own daily target (`3K / 5K / 7.5K / 10K / 12.5K / 15K`) and see exact auto-calculated Walk, Jog & Run calories.
- **Park & Abs Workouts + Looping Demo Videos:** Prominent Home shortcut opens Park & Abs workouts with a looping offline demo animation for each exercise + 1-tap full YouTube form demo.
- **Bottle-Based Smart Water Coaching:** Choose your bottle size (`500ml / 1L / 1.5L / 2L`) — app checks workout mins & outdoor temp (°C) and tells you exact sipping advice with scheduled Android alerts.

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
