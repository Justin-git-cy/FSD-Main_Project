# ViewPoint — Bangalore Field Guide

**A Climate-Aware, Offline-Capable Web Exploration Platform for Off-Beat Trails and Heritage Sites in Bangalore**

ViewPoint is a full-stack web application built for adventure travelers in and around Bengaluru to discover, evaluate, and share hidden trekking trails, urban ruins, and historic sights. Unlike static navigation directories, ViewPoint combines an interactive **Leaflet.js** map over OpenStreetMap tiles with a **100-point dynamic climate-weighted scoring engine**, **live Open-Meteo micro-weather**, **Karnataka EcoTourism permit metadata**, **GPX trail overlays**, and **PWA offline dossier caching** backed by **MongoDB** and **Express.js**.

---

## Key Features

- **Interactive Field Atlas (Bundled Leaflet.js + OpenStreetMap + GPX):** Visualizes Bangalore locations with category color-coded pins, optional `.gpx` / GeoJSON hiking trail overlays, cached server-proxied driving directions (OpenRouteService / OSRM), and live browser GPS anchors.
- **Dynamic Climate-Weighted Scoring Engine (`shared/scoring.js`):** Ranks destinations using a unified 100-point composite score shared across frontend and backend:
  ```text
  S = Proximity (30) + Difficulty (25) + Category (20) + SeasonFit (25) - HazardPenalty
  ```
  Powered by Haversine geodesic distance computation (`R = 6,371 km`), preferred difficulty matching (`easy` / `medium` / `hard`), category affinity, seasonal suitability, and automated monsoon/rain safety penalties.
- **Live Micro-Weather & 3-Day Trek Forecast:** Fetches per-coordinate live weather and a 3-day outlook from **Open-Meteo** (15-min server cache), while the top Field Conditions planner bar lets explorers simulate `Winter`/`Summer`/`Monsoon` and `Clear`/`Rain`/`Cloudy`/`Misty` conditions in real time.
- **Trail Telemetry & Karnataka EcoTourism Permits:** Displays structured trek distance, elevation gain, estimated duration, parking/water indicators, entry cutoffs, and direct **Aranya Vihara** / **ASI** permit badges.
- **Hardened Auth, Direct Media & Moderation:** Pure `httpOnly` cookie JWT sessions with CSRF origin checks, Google OAuth 2.0 (`email_verified` enforced), Zod request validation + Helmet CSP, Cloudinary signed direct multi-photo uploads (with HTTPS URL fallback), atomic MongoDB upvote/bookmark toggles, `$avg` rating aggregation, and Pathfinder verification queues.
- **Offline Trail Mode (PWA + IndexedDB):** Pre-caches the app shell via Service Worker (`vite-plugin-pwa`) and stores bookmarked trail dossiers, GPX paths, and reviews in IndexedDB for low-connectivity trailheads.

---

## Tech Stack

- **Frontend:** React 19, Vite 6, React Router v6 (`React.lazy`), TanStack Query v5, bundled Leaflet.js, Lucide React, GSAP, Lenis, `vite-plugin-pwa`, CSS custom properties (Light/Dark tokens)
- **Backend:** Node.js 20+, Express 4, Mongoose 8 (`2dsphere` geospatial index + `$geoNear`), Zod, Helmet, `bcryptjs`, `google-auth-library`
- **Database & Services:** MongoDB Atlas, Open-Meteo Forecast API, OpenRouteService / OSRM routing proxy, Cloudinary direct uploads
- **Testing:** Vitest + React Testing Library (Frontend), Jest + Supertest + `mongodb-memory-server` (Backend), Playwright Chromium (E2E)

---

## Getting Started

### Prerequisites

- Node.js 20+
- MongoDB connection URI configured in `backend/.env` (`MONGODB_URI`) and a strong `JWT_SECRET` (32+ chars in production)

### Install Dependencies

```bash
npm install
npm install --prefix backend
```

### Seed or Non-Destructively Backfill Bangalore Atlas Data

```bash
# Fresh database seed
npm run seed --prefix backend

# Non-destructive GeoJSON / trailMeta / GPX backfill for existing collections
npm run backfill --prefix backend
```

### Run Development Servers (Frontend + Backend)

```bash
npm run dev
```

- Frontend (Vite with `/api` proxy): `http://localhost:3000`
- Backend API: `http://localhost:5000/api`

### Run Full-Stack Verification Suites & Production Build

```bash
npm test --prefix backend   # Supertest + mongodb-memory-server integration suite
npm test                    # Vitest frontend unit & component tests
npm run build               # Vite + PWA production bundle -> build/
npx playwright test         # Playwright Chromium E2E smoke suite
```

---

## Project Credits

Developed as a Full Stack Web Development project at the **School of Computer Science and Engineering (SoCSE), RV University, Bengaluru** (BCA, 2026–2027):

- **Akash Singh Bisht** (`1RUA24BCA0006`)
- **Justin** (`1RUA24BCA0041`)
- **Guided by:** Prof. Mohammed Danish, SoCSE, RV University
