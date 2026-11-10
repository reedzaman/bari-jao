# বাড়ি যাও • Bari Jao (Journey Tracker) 🚌

A \$0, real-time journey tracking and TV-based audio announcement system built with love for elderly parents waiting at home.

---

## 🌟 Why Bari Jao?
Every weekend evening when traveling from Dhaka to Kishoreganj by bus:
* Your father waits at home, worrying, and calling frequently to know your location.
* He uses a basic button phone (no smartphone) and has low eyesight.
* **Bari Jao** solves this:
  1. You press **"যাত্রা শুরু করুন"** on your phone app.
  2. The phone periodically updates your location to a free Firebase Realtime Database.
  3. A dedicated webpage stays open on the living room TV.
  4. The TV displays a **high-contrast Subway / Metro line** (all 35 stops) and **loudly announces in natural Bengali** your current location, bus speed, next stop, and estimated arrival time every 15 minutes.
  5. When you reach **Gaital Bus Stand**, it automatically switches modes (accelerated updates, rickshaw announcements).
  6. At **50 meters from home**, the TV loudly chimes: *"রিদ বাসার খুব কাছে পৌঁছেছে, দরজা খোলার প্রস্তুতি নিন, ধন্যবাদ!"*

---

## 📁 Project Architecture

```
bari-jao/
├── src/                               # React Native (Expo 54) Mobile Tracker
│   ├── app/                           # Expo Router screens
│   │   ├── _layout.tsx                # Clean root layout
│   │   └── index.tsx                  # 1-Tap Tracker UI & Firebase Settings Modal
│   ├── config/
│   │   └── routeData.ts               # 35 Checkpoints with coordinates & metadata
│   ├── services/
│   │   ├── firebaseClient.ts          # Zero-overhead REST client for Firebase
│   │   └── locationTracker.ts         # Persistent foreground service GPS tracking
│   ├── types/
│   │   └── journey.ts                 # Telemetry types
│   └── utils/
│       └── etaEngine.ts               # Adaptive ETA & Traffic jam calculation
│
├── tv-web/                            # TV Web Dashboard (Deploy to GitHub Pages)
│   ├── audio/                         # 69 Pre-rendered Bangla Voice MP3s + Chime
│   ├── index.html                     # Giant TV-optimized OLED display
│   ├── style.css                      # High-contrast CSS
│   ├── app.js                         # TV UI & Simulator controller
│   ├── audioPlayer.js                 # Gapless Web Audio announcement player
│   ├── etaEngine.js                   # Client-side ETA & congestion analyzer
│   ├── routeData.js                   # Checkpoint coordinates (35 stops)
│   └── config.js                      # Firebase URL configuration
│
├── scripts/
│   └── generate_audio.py              # Script to re-generate / update audio clips
│
├── .github/workflows/
│   └── deploy-tv-web.yml              # Automated 1-click GitHub Pages deployment
└── FIREBASE_SETUP.md                  # 2-minute step-by-step $0 Firebase setup
```

---

## 🚀 Quick Start

### 1. Test the TV Dashboard Locally
Run a lightweight local web server:
```bash
python3 -m http.server 8080 --directory tv-web
```
Open **`http://localhost:8080`** in your browser:
* Click **"START"** (unlocks browser audio autoplay).
* Use the **`◀ পূর্ববর্তী স্টপ`** and **`পরবর্তী স্টপ ▶`** buttons (or Left/Right arrow keys on your keyboard / TV remote) to test any stop.
* Hear the voice announcement seamlessly in Bengali!

### 2. Deploy TV Dashboard to GitHub Pages
1. Push this repository to GitHub.
2. In your GitHub repo, go to **Settings** ➔ **Pages**.
3. Under **Build and deployment**, select **GitHub Actions**.
4. The included workflow [`.github/workflows/deploy-tv-web.yml`](.github/workflows/deploy-tv-web.yml) will automatically deploy `tv-web` to `https://<your-username>.github.io/<repo-name>/` for free!
5. Open that URL on your Smart TV browser.

### 3. Run the Mobile Tracker App
1. Install dependencies:
   ```bash
   npm install
   ```
2. Start Expo:
   ```bash
   npx expo start
   ```
3. Open on your Android phone with Expo Go, or build a standalone APK:
   ```bash
   npx eas build -p android --profile preview
   ```

### 4. Configure Firebase ($0 Forever)
Follow the step-by-step guide in [FIREBASE_SETUP.md](FIREBASE_SETUP.md) to create your free Realtime Database and paste your URL into `tv-web/config.js` and in the phone app's settings.

---

## 🛡️ Original Project Backup
The complete original vNOC application state was safely backed up before transformation and is preserved in git branch:
```bash
git checkout vnoc-app-backup
```
