# ViewPoint — Engineering Review, Audit & v2 Roadmap

> **Status:** All 4 phases below have been implemented and verified across **17 atomic commits** on branch `akash`.

> **Purpose:** Comprehensive code-level critique, bug & security audit, target v2 architecture, and 4-phase execution roadmap to evolve **ViewPoint — Bangalore Field Guide** from a strong university full-stack prototype into a launch-ready, portfolio-grade outdoor discovery platform.

---

## 1. Executive Assessment & Scorecard

**Overall Verdict:** ViewPoint stands well above typical full-stack academic projects. Rather than shipping a generic CRUD directory, it pairs a genuinely useful domain hook (*"Maps tell you where a place is; ViewPoint tells you whether you should go today"*) with a cohesive **"Contour Field Guide"** editorial design system (`Zodiak` + `General Sans`, paper/forest/lichen tokens, GSAP + Lenis scroll choreography, and `prefers-reduced-motion` awareness).

To cross the gap from **great demo** to **production-grade outdoor product**, ViewPoint needs targeted upgrades across four areas: **auth/DB atomicity & validation**, **modern Vite + bundled map architecture**, **Bangalore-specific trail & offline capabilities**, and **full-stack CI test coverage**.

| Dimension | Current Score | Assessment Summary |
| :--- | :---: | :--- |
| **Product Concept & Domain Fit** | **9.0 / 10** | Strong 100-point climate-weighted scoring engine tailored to Bangalore monoliths, forests, and heritage ruins. |
| **UI, Art Direction & Motion** | **8.8 / 10** | Cohesive survey-map aesthetic, self-hosted fonts, smooth scroll narrative, dark/light tokens, skip-links, and reduced-motion support. |
| **Backend Architecture & Security** | **6.5 / 10** | Clean MVC split, Helmet, rate limiting, and bcrypt(12), but undermined by dual-token `localStorage`/cookie desync, non-atomic DB writes, and missing schema validation. |
| **Frontend Architecture & DX** | **6.2 / 10** | Runs on deprecated Create React App (`react-scripts@5`), global CDN `window.L` Leaflet, 600–1,040 line monolithic pages, no route code-splitting, and duplicated scoring code. |
| **Field Utility (Real Trekkers)** | **6.5 / 10** | Great weather simulator + OSRM driving ETA, but lacks photo uploads, Karnataka EcoTourism permit metadata, per-peak micro-weather, GPX trail paths, and offline PWA mode. |
| **Testing, CI/CD & Docs Hygiene** | **5.0 / 10** | 5 good frontend unit tests, zero backend tests, CI skips `backend/` completely, unused `playwright` dependency, and stale claims in `README.md` / `DESIGN.md`. |

---

## 2. What ViewPoint Already Gets Right

1. **Transparent Climate-Weighted Ranking (`backend/src/utils/scoring.js`):** Haversine distance decay + difficulty match + category affinity + seasonal suitability + `-40`/`-15` weather hazard penalties directly model real risks like wet granite on Savandurga.
2. **Editorial Craft (`src/pages/Home.jsx`, `src/styles/`):** Custom SVG contour topography, 3-act scroll-pinned narrative, locally preloaded WOFF2 typography, and theme-synced tokens give the app an unmistakable identity.
3. **Role-Based Community Moderation (`Explorer` → `Pathfinder` → `Admin`):** Separating unverified explorer pins (`pending`) from verified atlas entries solves crowd-spam cleanly.
4. **Graceful External Fallbacks (`weatherController.js`, `routing.js`):** Open-Meteo has a 5-second `AbortController` timeout + 15-minute coordinate cache + seasonal fallback, and road routing degrades cleanly to Haversine straight-line estimates when offline.

---

## 3. Code-Verified Audit Findings (Ranked P0 → P3)

### P0 — Security, Auth & Data Integrity Bugs

| ID | Issue | Exact Code Location | Impact | Target Fix |
| :--- | :--- | :--- | :--- | :--- |
| **P0-1** | **Dual-token XSS exposure & `httpOnly` cookie reload bug** | `backend/src/middleware/auth.js:14-39`, `src/utils/api.js:16-23`, `src/context/AuthContext.jsx:53-58` | Server sets `httpOnly` cookie `vp_token` *and* returns raw JWT stored in `localStorage` (exposed to XSS). Worse, `refreshUser()` exits immediately if `localStorage` is empty, making the `httpOnly` cookie non-functional on fresh tab/storage clear. | Standardize on **pure `httpOnly` cookie sessions** (`SameSite=Lax` / `Strict` + CSRF origin check), stop storing JWTs in `localStorage`, and always call `GET /api/auth/me` on boot. |
| **P0-2** | **Production boot allowed with fallback `JWT_SECRET`** | `backend/src/config/index.js:12` | Defaults to `'viewpoint-dev-secret-change-in-production'` if `JWT_SECRET` env var is omitted, allowing forged tokens in misconfigured deployments. | Fail fast on startup (`process.exit(1)`) when `NODE_ENV === 'production'` and `JWT_SECRET` is missing or `< 32` chars. |
| **P0-3** | **Google OAuth account linking without `email_verified` guard** | `backend/src/controllers/authController.js:195-207` | Queries `User.findOne({ $or: [{ googleId }, { email }] })` and links `googleId` to an existing local account before asserting `payload.email_verified === true`. | Require `payload.email_verified === true` before auto-linking an existing email-matched account; reject unverified OAuth emails with `403`. |
| **P0-4** | **Race conditions in Upvote & Bookmark toggles** | `backend/src/controllers/locationController.js:260-278`, `backend/src/controllers/userController.js:116-129` | Reads document into Node memory, mutates `upvotedBy` / `savedLocations` in JS, and calls `.save()`. Concurrent clicks drift `upvotes` count from `upvotedBy.length` or drop array items. | Use atomic MongoDB updates (`$addToSet` / `$pull`) and compute `upvotes: { $size: '$upvotedBy' }` in an aggregation update pipeline. |
| **P0-5** | **Unvalidated nested payloads & arbitrary URL injection** | `backend/src/controllers/locationController.js:198-215`, `backend/src/controllers/userController.js:19-36`, `backend/src/app.js:23` | `updateLocation` assigns `images`, `seasonalSuitability`, and `weatherWarnings` straight from `req.body`; `avatar` and `images` accept arbitrary strings (including `javascript:` or non-HTTPS URLs); Helmet has `contentSecurityPolicy: false`. | Enforce **Zod** request schemas on every `POST`/`PUT`/`PATCH` route, restrict URLs to `https://` allowlisted hosts, add NoSQL key sanitization, and enable a strict Helmet CSP. |
| **P0-6** | **In-memory review scan & synthetic `4.0` zero-review rating** | `backend/src/controllers/reviewController.js:7-19`, `locationController.js:164` | `syncLocationRating` loads *all* review documents into RAM to average them, and resets spots with `0` reviews to `rating: 4.0`, misleading users on unreviewed spots. | Compute `rating` and `reviewCount` with a single `Review.aggregate([{ $match }, { $group: { $avg, $sum } }])` query; store `rating: null` (or `0` with "New" UI badge) when `reviewCount === 0`. |

---

### P1 — Architecture, Performance & Scalability

| ID | Issue | Exact Code Location | Impact | Target Fix |
| :--- | :--- | :--- | :--- | :--- |
| **P1-1** | **Deprecated `react-scripts` (Create React App 5)** | `package.json:17` | CRA is unmaintained, slow to start/build, lacks modern chunk splitting, and carries legacy Webpack polyfill weight with React 19. | Migrate frontend build & dev server to **Vite** (`@vitejs/plugin-react`), preserving existing JSX routes and CSS token files. |
| **P1-2** | **Render-blocking CDN Leaflet (`window.L`)** | `public/index.html:40-41`, `Explore.jsx`, `AddLocation.jsx`, `LocationDetail.jsx`, `Settings.jsx` | Synchronous `<script src="https://unpkg.com/leaflet...">` blocks first paint on *every* route (even `/login` and `/`) and breaks if `unpkg` is degraded. Each page also re-implements raw imperative Leaflet lifecycle code. | Install `leaflet` via npm, lazy-load it only on map routes, and encapsulate map setup, dark-tile switching, markers, and cleanup inside a shared `<FieldMap />` component / `useLeafletMap` hook. |
| **P1-3** | **Zero route code-splitting & monolithic page files** | `src/App.js:8-18`, `Home.jsx` (1,040 LOC), `Explore.jsx` (749 LOC), `LocationDetail.jsx` (615 LOC), `AddLocation.jsx` (552 LOC) | Every visitor downloads GSAP, ScrollTrigger, Lenis, and all 11 pages in a single JS bundle. Large files mix API orchestration, Leaflet DOM code, and presentational JSX. | Wrap routes in `React.lazy()` + `<Suspense>` and split pages into focused subcomponents (`ExploreSidebar`, `RouteDirectionsDrawer`, `DossierGallery`, `ReviewLedger`). |
| **P1-4** | **Client-side nearby N+1 overfetch & missing `2dsphere` index** | `src/pages/LocationDetail.jsx:68-71`, `backend/src/models/Location.js:97` | Opening a single location dossier fetches *every* verified location in the database just to sort nearby spots in JS. `Location` indexes `{ lat: 1, lng: 1 }` instead of GeoJSON `2dsphere`, and `GET /api/locations` has no pagination and leaks full `upvotedBy` user ID arrays. | Add GeoJSON `geo: { type: 'Point', coordinates: [lng, lat] }` with a `2dsphere` index, add `GET /api/locations/:id/nearby`, paginate `GET /api/locations`, and strip raw `upvotedBy` arrays after computing `hasUpvoted`. |
| **P1-5** | **Duplicated scoring module & `window.dispatchEvent` state bus** | `src/utils/scoring.js` vs `backend/src/utils/scoring.js`; `src/utils/storage.js:113-220` | Formula tweaks require editing two files in lockstep. Cross-component updates rely on manual `window.dispatchEvent(new CustomEvent('locationsUpdated'))` listeners that trigger full-list refetches. | Extract scoring into a single shared module (`shared/scoring.js`) imported by both client and server, and adopt **TanStack Query** (`@tanstack/react-query`) for caching, optimistic upvotes/bookmarks, and automatic invalidation. |
| **P1-6** | **Direct browser calls to OSRM public demo server** | `src/utils/routing.js:24-31` | `router.project-osrm.org` explicitly rate-limits and blocks production traffic, causing intermittent fallback to straight lines during peak usage. | Route directions through `GET /api/routing?from=...&to=...` on Express with LRU coordinate caching, **OpenRouteService** free-tier API key support, OSRM secondary fallback, and Haversine final fallback. |

---

### P2 — Real-World Outdoor & Product Gaps

| ID | Opportunity | Current Limitation | Proposed Upgrade |
| :--- | :--- | :--- | :--- |
| **P2-1** | **Direct Trail Photo Uploads** | `AddLocation.jsx` only accepts a single raw `imageUrl` text input; users cannot upload phone photos from actual treks. | Add **Cloudinary signed direct uploads** (`POST /api/uploads/signature`) with drag-and-drop multi-photo picker (up to 5 photos), client-side size check, EXIF privacy stripping, and automatic `f_auto,q_auto` WebP/AVIF delivery. |
| **P2-2** | **Bangalore Trail Telemetry & Forest Permit Metadata** | Locations only store `difficulty` (`easy`/`medium`/`hard`) with no trek metrics or legal access rules. Around Bangalore (Skandagiri, Savandurga, Makalidurga, Avalabetta), trekkers get turned back without **Karnataka EcoTourism (`Aranya Vihara`)** bookings. | Extend `Location` schema & UI with structured `trailMeta`: `distanceKm`, `elevationGainM`, `durationHours`, `trailType` (`loop` / `out-and-back` / `point-to-point`), `permitRequired` (`none` / `aranya-vihara` / `asi-ticket`), `permitUrl`, `entryTimings`, `parkingAvailable`, and `waterSource`. |
| **P2-3** | **Per-Destination Live Micro-Weather & 3-Day Forecast** | `/api/weather` defaults to central Bengaluru (`12.9716, 77.5946`) or user origin. High monoliths/hills 60 km away (e.g., Skandagiri at 1,450m) have starkly different wind, mist, and rain conditions than MG Road. | Fetch and display destination-specific live weather + 3-day weekend trek forecast inside `LocationDetail` and `Explore` pin popovers using the spot's exact `lat, lng` (reusing the 15-min coordinate cache). |
| **P2-4** | **GPX / GeoJSON Hiking Trail Paths** | Map only renders driving roads *to* the pin, not the actual footpath up the hill or fort perimeter. | Support optional `trailGeometry` (GeoJSON `LineString`) + `.gpx` upload/download so trekkers can inspect the hiking trace on the contour map alongside the driving approach. |
| **P2-5** | **Offline Saved Dossiers (PWA)** | Mobile reception drops frequently at Turahalli ravines, Savandurga base, and Cauvery wildlife corridors, rendering web-only dossiers unreachable. | Add `vite-plugin-pwa` Service Worker + IndexedDB cache for **Bookmarked/Saved Locations**, caching full dossier text, hazard warnings, emergency contacts, GPX trace, and static overview map snapshots for offline field reading. |

---

### P3 — Testing, CI/CD & Documentation Drift

| ID | Issue | Exact Code Location | Target Fix |
| :--- | :--- | :--- | :--- |
| **P3-1** | **CI ignores `backend/` completely** | `.github/workflows/ci.yml:32-43`, `backend/package.json` | Add backend job to GitHub Actions installing `backend` deps, linting, and running **Supertest + `mongodb-memory-server`** integration tests across Auth, RBAC (`Explorer` vs `Pathfinder` vs `Admin`), atomic upvotes, geospatial queries, and Zod validation errors. |
| **P3-2** | **Unused Playwright dependency** | `package.json:49` | Configure `playwright.config.js` and wire 4–5 critical E2E journeys into CI: (1) Browse & filter Field Atlas, (2) Weather simulator updates recommendation scores & hazard banners, (3) Register/Login via `httpOnly` cookie & persist reload, (4) Submit pending spot → Pathfinder verifies it, (5) Write & delete field review. |
| **P3-3** | **Documentation drift across Markdown files** | `README.md:11,27`, `DESIGN.md:58` | Reconcile `README.md` and `DESIGN.md` with `ARCHITECTURE_AND_PRESENTATION.md` so none claim "offline LocalStorage fallback" or "simulated-only weather". |

---

## 4. Target v2 System Architecture & Schema

### 4.1 Hardened v2 Full-Stack Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (Vite + React 19 + PWA)"]
        Router["Lazy Routes + UI Dossiers"]
        Query["TanStack Query Cache + Optimistic Mutations"]
        MapComp["Shared FieldMap Component (Bundled Leaflet + GPX)"]
        SW["PWA Service Worker (Offline Saved Dossiers)"]
        SharedClient["Shared Scoring Engine (shared/scoring.js)"]
    end

    subgraph Server["Backend (Express + Zod + Security Layer)"]
        Sec["Helmet CSP + CORS + Rate Limit + Cookie Auth"]
        ZodMW["Zod Request Validator"]
        Ctrl["Controllers (Atomic Mongo Ops)"]
        SharedSrv["Shared Scoring Engine (shared/scoring.js)"]
        RouteProxy["Cached Routing & Micro-Weather Service"]
    end

    subgraph Cloud["Persistence & External Providers"]
        Mongo[("MongoDB Atlas (GeoJSON 2dsphere + Aggregations)")]
        Cloudinary["Cloudinary CDN (Signed Direct Photo Uploads)"]
        OpenMeteo["Open-Meteo (Per-Spot Live + 3-Day Forecast)"]
        ORS["OpenRouteService / OSRM (Road Directions)"]
        Google["Google OAuth 2.0 (Verified Email Guard)"]
    end

    Router --> Query
    Router --> MapComp
    Query <--> SW
    Query -->|HTTPS + httpOnly Cookie| Sec
    Router -->|Signed Upload| Cloudinary
    Sec --> ZodMW --> Ctrl
    Ctrl --> SharedSrv
    Ctrl --> RouteProxy
    Ctrl -->|Atomic $addToSet / $geoNear| Mongo
    Ctrl -->|verifyIdToken + email_verified| Google
    RouteProxy --> OpenMeteo
    RouteProxy --> ORS
```

### 4.2 Upgraded `Location` Data Model Additions

```javascript
// Key additions to backend/src/models/Location.js
geo: {
  type: { type: String, enum: ['Point'], default: 'Point' },
  coordinates: { type: [Number], required: true } // [lng, lat] — indexed with '2dsphere'
},
trailMeta: {
  distanceKm: { type: Number, min: 0, max: 100 },
  elevationGainM: { type: Number, min: 0, max: 5000 },
  durationHours: { type: Number, min: 0.25, max: 48 },
  trailType: { type: String, enum: ['out-and-back', 'loop', 'point-to-point', 'site-visit'], default: 'out-and-back' },
  permitRequired: { type: String, enum: ['none', 'aranya-vihara', 'asi-ticket', 'local-forest-checkpost'], default: 'none' },
  permitUrl: { type: String, trim: true },
  entryTimings: { type: String, trim: true, maxlength: 120 }, // e.g., "06:00 AM – 09:30 AM entry cutoff"
  parkingAvailable: { type: Boolean, default: true },
  waterSource: { type: Boolean, default: false }
},
trailGeometry: {
  // Optional GeoJSON LineString for hiking path overlay & GPX export
  type: { type: String, enum: ['LineString'] },
  coordinates: { type: [[Number]] }
}
```

---

## 5. Phased Implementation Roadmap

### Phase 1 — Security, Auth & Database Hardening (Foundation)
*Goal: Eliminate every P0 security, race-condition, and data-correctness flaw without breaking existing UI flows.*

- [x] **Pure `httpOnly` Cookie Auth:** Remove `localStorage` token persistence in `src/utils/api.js`; update `AuthContext.jsx` to always call `GET /api/auth/me` with `credentials: 'include'`; stop returning raw `token` in JSON responses (or ignore it client-side) and add strict `Origin`/`Referer` check on state-changing requests.
- [x] **Production Secret Guard:** Enforce startup validation in `backend/src/config/index.js` using Zod (`MONGODB_URI`, `JWT_SECRET` ≥ 32 chars, `CLIENT_URL`).
- [x] **Verified Google OAuth Linking:** In `authController.js`, require `payload.email_verified === true` before linking a Google identity to an existing local email account.
- [x] **Zod Request Validation & Helmet CSP:** Add `validate(schema)` middleware across `authRoutes`, `locationRoutes`, `reviewRoutes`, and `userRoutes`; sanitize URLs (`https://` only) and configure Helmet Content Security Policy allowlisting OpenStreetMap tiles, Google Identity Services, and Cloudinary/Unsplash images.
- [x] **Atomic MongoDB Mutations:** Rewrite `upvoteLocation` and `toggleSavedLocation` with atomic `$addToSet` / `$pull` operations; rewrite `syncLocationRating` with a `Review.aggregate()` pipeline and display `"Unrated / New"` when `reviewCount === 0`.

**Phase 1 Acceptance Criteria:**
- Zero tokens appear in `localStorage` or `sessionStorage`; page refresh preserves logged-in state purely via `vp_token` cookie.
- 20 concurrent `PATCH /api/locations/:id/upvote` requests never desync `upvotes` from `upvotedBy.length`.
- Malformed payloads on `PUT /api/locations/:id` return structured `400` field errors.

---

### Phase 2 — Vite Migration, Shared Modules & Geospatial Scaling
*Goal: Modernize build speed, shrink initial bundle size, eliminate duplicated logic, and make geospatial queries O(log N).*

- [x] **CRA → Vite Migration:** Replace `react-scripts` with `vite` and `@vitejs/plugin-react`; configure `/api` dev proxy to `localhost:5000` and update production static serving path in `backend/src/app.js`.
- [x] **Shared Scoring Package:** Consolidate `src/utils/scoring.js` and `backend/src/utils/scoring.js` into a single universal module (`shared/scoring.js`) covered by unit tests.
- [x] **Bundled Leaflet & `<FieldMap />` Extraction:** Install `leaflet` via npm, remove blocking `<script>`/`<link>` tags from `index.html`, and extract a reusable `<FieldMap />` component supporting dark/light tile layers, custom SVG contour pins, radius circles, and polyline overlays.
- [x] **Route Code-Splitting & Page Decomposition:** Add `React.lazy()` + `<Suspense>` in `App.js` and break `Home.jsx`, `Explore.jsx`, `LocationDetail.jsx`, and `AddLocation.jsx` into focused subcomponents under `<300` lines each.
- [x] **TanStack Query Migration:** Replace manual `useEffect` fetches and `window.dispatchEvent` custom events with `useQuery` and `useMutation` (with optimistic UI on upvotes and bookmarks).
- [x] **MongoDB GeoJSON `2dsphere` + Pagination:** Backfill `geo: { type: 'Point', coordinates: [lng, lat] }` in `Location` model + `seed.js`, add `GET /api/locations/:id/nearby?maxKm=35&limit=4` via `$geoNear`, add cursor/page pagination to `GET /api/locations`, and omit raw `upvotedBy` arrays from list payloads.
- [x] **Backend Road-Routing Proxy:** Add `GET /api/routing` with server-side coordinate caching + OpenRouteService API primary provider + OSRM/Haversine fallback.

**Phase 2 Acceptance Criteria:**
- Cold dev server boot `< 1.5s`; initial home-page JS bundle excludes Leaflet until `/explore` or `/location/:id` is visited.
- Opening `/location/:id` issues a lightweight `/nearby` query instead of downloading the entire location collection.

---

### Phase 3 — Media Uploads & Bangalore Trekking Intelligence
*Goal: Deliver high-utility outdoor features tailored specifically to trekkers around Bengaluru.*

- [x] **Cloudinary Direct Photo Uploads:** Add `POST /api/uploads/signature` (authenticated) and replace raw URL text fields in `AddLocation.jsx` and `Profile.jsx` with a drag-and-drop uploader supporting up to 5 trail photos, upload progress bars, EXIF GPS stripping, and responsive `srcset` URLs.
- [x] **Trail Telemetry & EcoTourism Permit System:** Update `seed.js`, `AddLocation.jsx`, `LocationDetail.jsx`, and `Explore.jsx` with trail distance, elevation gain, duration, parking/water indicators, and **Karnataka EcoTourism (`Aranya Vihara`)** / ASI permit badges + direct booking links.
- [x] **Per-Spot Live Micro-Weather & 3-Day Forecast:** Extend `/api/weather` to return both current conditions and a 3-day daily summary (`precipitation_probability_max`, `temperature_2m_max/min`, `wind_speed_10m_max`) for each spot's exact coordinates and altitude.
- [x] **GPX / GeoJSON Hiking Trail Overlay:** Allow Pathfinders/explorers to attach a `.gpx` or drawn polyline on `AddLocation`, render the hiking trail in distinct dashed contour styling on `<FieldMap />`, and offer a 1-click **Download GPX** button on `LocationDetail`.

**Phase 3 Acceptance Criteria:**
- Explorers can upload phone photos directly when submitting a spot without pasting external URLs.
- Permit-restricted treks (e.g., Skandagiri, Savandurga, Makalidurga) prominently display permit requirements and cutoff timings alongside climate hazard scores.

---

### Phase 4 — Offline Field Mode (PWA), Full-Stack Testing & CI/CD
*Goal: Make saved trails reliable without cell signal and lock in regressions with automated CI gates.*

- [x] **PWA Offline Saved Dossiers:** Configure `vite-plugin-pwa` with precached app shell/fonts and an explicit **"Available Offline"** sync for user's Saved Locations (caching dossier JSON, active hazard notes, GPX path, and thumbnail images in Cache Storage / IndexedDB, plus an offline status pill in `Navbar`).
- [x] **Frontend Unit & Component Suite (Vitest):** Migrate `App.test.js` to Vitest and expand coverage to scoring edge cases, permit/hazard badge rendering, and `<FieldMap />` state transitions.
- [x] **Backend API Integration Suite (Supertest + `mongodb-memory-server`):** Test registration, login, `httpOnly` cookie session lifecycle, Google OAuth token verification mocks, RBAC role guards (`401`/`403`), atomic upvote concurrency, Zod validation errors, and `$geoNear` sorting.
- [x] **End-to-End Playwright Smoke Suite:** Add 5 headless Chromium E2E tests in `e2e/` covering discovery filtering, live weather planner score changes, auth persistence, location submission + Pathfinder verification, and review CRUD.
- [x] **Unified GitHub Actions Pipeline & Doc Sync:** Update `.github/workflows/ci.yml` to run Backend Integration Tests + Frontend Vitest + Vite Production Build + Playwright E2E, and update `README.md` and `DESIGN.md` to reflect the true v2 architecture.

**Phase 4 Acceptance Criteria:**
- Toggling Chrome DevTools to **Offline** still loads the app shell and allows reading any bookmarked trail dossier end-to-end.
- Every pull request runs backend, frontend, build, and E2E checks automatically in GitHub Actions.
