# ViewPoint — Presentation & Viva Defense Guide (v2)

> **Project Title:** ViewPoint — Context-Aware Outdoor, Trekking & Viewpoint Discovery Platform (Bengaluru & Karnataka)  
> **Authors:** Akash Singh Bisht (`1RUA24BCA0006`) & Justin (`1RUA24BCA0041`)  
> **Project Guide:** Prof. Mohammed Danish  
> **Institution:** School of Computer Science & Engineering (SoCSE), RV University, Bengaluru (`BCA 2026–2027`)  
> **Codebase Snapshot:** Branch `akash` (latest commit `b8159e5` — v2 roadmap + Vite CJS/ESM shared-scoring fix)

---

## 1. Quick Identity & 30-Second Elevator Pitch

### 30-Second Pitch (Memorize This Opening)
> "Most travel apps give everyone the exact same static list of tourist spots, even when a steep monolith like Savandurga turns dangerously slippery in monsoon rain or requires an Aranya Vihara trekking pass. **ViewPoint** is a context-aware outdoor discovery platform built for Bengaluru and Karnataka trekkers. It combines **real-time Open-Meteo weather**, **multi-factor suitability scoring** (`shared/scoring.js`), **MongoDB `2dsphere` geospatial queries**, **fallback road routing with GPX export**, and **offline PWA field dossiers** inside a security-hardened MERN + Vite React 19 stack."

### v1 → v2 Engineering Upgrade Summary (Great Talking Point for Viva)
Examiners love seeing **why architectural decisions evolved** rather than a flat feature dump. Use this comparison table to show engineering maturity:

| Engineering Area | v1 Baseline | v2 Shipped Implementation | Key Files |
| :--- | :--- | :--- | :--- |
| **Authentication & XSS Protection** | Token exposed in `localStorage` / JSON body | Pure `httpOnly` cookie (`vp_token`), `Origin`/`Referer` CSRF guard, verified-email check on Google OAuth | [auth.js](file:///home/akash/FSD-Main_Project/backend/src/middleware/auth.js), [authController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/authController.js) |
| **Input & Env Validation** | Manual checks, default secrets tolerated | Recursive `$`/`.`/`__proto__` sanitization + Zod schemas; fail-fast Zod startup config for `JWT_SECRET` (`>= 32` chars in prod) & `MONGODB_URI` | [validate.js](file:///home/akash/FSD-Main_Project/backend/src/middleware/validate.js), [schemas.js](file:///home/akash/FSD-Main_Project/backend/src/validators/schemas.js), [config/index.js](file:///home/akash/FSD-Main_Project/backend/src/config/index.js) |
| **Database & Geospatial** | Flat coordinates, non-atomic upvote toggles, unrated defaults | GeoJSON `Point` `geo` with `2dsphere` index + `$geoNear`, atomic `$setUnion`/`$setDifference` + `$size` updates, `rating: null` until first `Review` aggregation | [Location.js](file:///home/akash/FSD-Main_Project/backend/src/models/Location.js), [locationController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/locationController.js), [reviewController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/reviewController.js) |
| **Scoring Consistency** | Separate client/server copies | Single canonical CJS module (`shared/scoring.js`) bridged cleanly to Vite ESM via `sharedCjsToEsmPlugin()` | [shared/scoring.js](file:///home/akash/FSD-Main_Project/shared/scoring.js), [vite.config.js](file:///home/akash/FSD-Main_Project/vite.config.js), [src/utils/scoring.js](file:///home/akash/FSD-Main_Project/src/utils/scoring.js) |
| **Routing, Trails & Offline** | Basic coordinates only | Server-side ORS → OSRM → Haversine routing with 30-min 500-entry LRU cache, `trailMeta` (permits, timings, parking, water), `trailGeometry` (`LineString`), GPX export, Vite PWA (`vite-plugin-pwa`, 72 precached entries) + offline dossiers | [routingController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/routingController.js), [gpx.js](file:///home/akash/FSD-Main_Project/src/utils/gpx.js), [offlineDossiers.js](file:///home/akash/FSD-Main_Project/src/utils/offlineDossiers.js) |
| **Code Splitting & Testing** | Eager bundle, manual testing | `React.lazy` + `<Suspense>` routes; automated Backend Jest (`8/8`), Frontend Vitest (`8/8`), and Playwright E2E (`6/6`) suites + CI workflow | [App.jsx](file:///home/akash/FSD-Main_Project/src/App.jsx), [api.test.js](file:///home/akash/FSD-Main_Project/backend/tests/api.test.js), [App.test.jsx](file:///home/akash/FSD-Main_Project/src/App.test.jsx), [smoke.spec.js](file:///home/akash/FSD-Main_Project/e2e/smoke.spec.js) |

---

## 2. 10-Slide Presentation Blueprint & Speaker Notes (8–10 Minutes)

### Slide 1 — Title & Context (~30 sec)
- **Visual:** App hero screenshot, title, team roll numbers (`1RUA24BCA0006`, `1RUA24BCA0041`), guide name (Prof. Mohammed Danish), SoCSE RV University.
- **Speaker Notes:** Introduce ViewPoint as a full-stack outdoor discovery and trek-planning platform tailored to Bengaluru & Karnataka terrains (monoliths, hill forts, waterfalls, forest trails).

### Slide 2 — Problem Statement (~45 sec)
- **Key Points:**
  1. Generic map/travel lists rank popularity statically without accounting for **monsoon slipperiness**, **steep rock exposure**, or **distance/fitness mismatch**.
  2. Trail logistics are fragmented: trekkers need **permit portals** (`aranya-vihara`, `asi-ticket`, `local-forest-checkpost`), **entry timings**, **parking/water status**, **GPX tracks**, and **offline access** in zero-signal hill zones.
  3. Unrated or lightly reviewed community spots often get misleading synthetic ratings instead of `null` ("Unrated").

### Slide 3 — Solution & Domain Identity (~45 sec)
- **Key Points:**
  - **Contour Field Guide Design System** ([DESIGN.md](file:///home/akash/FSD-Main_Project/DESIGN.md)): Dark moss ground (`#131A16`), field-journal paper (`#eeeade`), dark ink (`#202720`), lime highlight (`#C2D67B`), terrain warning terracotta (`#DA805D`), local `Zodiak` + `General Sans` WOFF2 typography, GSAP + Lenis motion with `prefers-reduced-motion` accessibility.
  - **10 Lazy-Loaded Routes** ([App.jsx](file:///home/akash/FSD-Main_Project/src/App.jsx)): `/`, `/explore`, `/location/:id`, `/recommendations`, `/trending`, `/add-location`, `/profile`, `/settings`, `/preferences`, `/login` (+ `*` fallback).

### Slide 4 — System Architecture (~60 sec)
- **Diagram (Show & Explain Left-to-Right):**

```mermaid
flowchart LR
  User["User Browser (React 19 + Vite PWA)"] -->|"/api/* (httpOnly Cookie + Origin Check)"| Express["Express 5 Security Layer (Helmet CSP, Rate Limit, Sanitize, Zod)"]
  Express --> AuthCtrl["Auth & User Controllers (Google OAuth + JWT Cookie)"]
  Express --> LocCtrl["Location & Review Controllers ($geoNear + Atomic Pipelines)"]
  Express --> ExtCtrl["Weather & Routing Proxies (15m / 30m LRU Caches)"]
  AuthCtrl --> Mongo[("MongoDB Atlas (2dsphere + Unique Review Index)")]
  LocCtrl --> Mongo
  ExtCtrl -->|"Live Forecast"| OpenMeteo["Open-Meteo API"]
  ExtCtrl -->|"ORS -> OSRM -> Haversine"| RoutingAPIs["Routing Providers"]
  Express -->|"SHA-1 Signed Upload"| Cloudinary["Cloudinary Media"]
```

- **Speaker Notes:**
  - Explain how `/api` routes pass through `helmet` CSP, compression, cookie parser, rate limiters (`300/15m` global `/api`, `30/15m` `/api/auth`), recursive NoSQL sanitization, and `csrfOriginCheck`.
  - Mention that external APIs (Open-Meteo, ORS/OSRM, Cloudinary) are **proxied/signed server-side**, keeping keys off the browser and absorbing traffic spikes via caches.

### Slide 5 — Database Schema & Geospatial Indexing (~60 sec)
- **Diagram:**

```mermaid
erDiagram
  USER ||--o{ LOCATION : "submittedBy"
  USER ||--o{ REVIEW : "writes"
  LOCATION ||--o{ REVIEW : "receives"
  USER }o--o{ LOCATION : "savedLocations / upvotedBy"

  USER {
    ObjectId _id
    string email
    string googleId
    string role
    object preferences
    array savedLocations
  }

  LOCATION {
    ObjectId _id
    string name
    string category
    string difficulty
    object geo "GeoJSON Point (2dsphere)"
    object trailMeta "Distance, elevation, permit, timings"
    object trailGeometry "GeoJSON LineString"
    number rating "null until reviewed"
    number upvotes
  }

  REVIEW {
    ObjectId _id
    ObjectId location
    ObjectId user
    number rating "1..5 unique per user+location"
    string comment
  }
```

- **Speaker Notes:**
  - Highlight three database invariants:
    1. `geo` GeoJSON `Point` (`[longitude, latitude]`) synced by a `pre('validate')` hook and indexed with `2dsphere` for MongoDB `$geoNear` proximity queries (`/api/locations/:id/nearby`).
    2. **Atomic updates**: Upvotes and saved locations use single MongoDB update pipelines (`$setDifference` / `$setUnion` + `$size`), avoiding race conditions and stripping `upvotedBy` user IDs from responses.
    3. **Unique review integrity**: Compound unique index `{ location: 1, user: 1 }` prevents duplicate ratings per user; `Review.aggregate` recalculates location averages (`null` when 0 reviews).

### Slide 6 — Security Architecture (~60 sec)
- **Sequence Diagram (Cookie Auth + Google OAuth):**

```mermaid
sequenceDiagram
  participant B as "Browser (React SPA)"
  participant E as "Express Auth Middleware"
  participant G as "Google OAuth TokenInfo"
  participant DB as "MongoDB Atlas"

  B->>E: "POST /api/auth/google (Origin header + ID Token)"
  E->>E: "csrfOriginCheck + Rate Limit (30/15m)"
  E->>G: "Verify token & check email_verified === true"
  G-->>E: "Verified profile (sub, email, picture)"
  E->>DB: "Find or upsert User"
  E-->>B: "Set-Cookie: vp_token (httpOnly, sameSite, signed JWT)"
  Note over B,E: "Zero tokens stored in localStorage or JSON response"
```

- **Speaker Notes:**
  - Emphasize **why `httpOnly` cookies beat `localStorage`**: JS cannot read `vp_token` even if an XSS payload somehow executed.
  - Explain **how CSRF is blocked** when using cookies: `csrfOriginCheck` validates `Origin`/`Referer` headers on state-changing requests (`POST`/`PUT`/`PATCH`/`DELETE`), paired with `sameSite` cookies (`lax` same-origin, `none` + `secure` only when `crossSiteCookies` is enabled).
  - Explain **Zod startup guard** ([backend/src/config/index.js](file:///home/akash/FSD-Main_Project/backend/src/config/index.js)): server refuses to boot in production with missing `MONGODB_URI` or a short/default `JWT_SECRET`.

### Slide 7 — Context-Aware Suitability Scoring Algorithm (~75 sec — Core Innovation)
Present the exact 100-point breakdown + **Savandurga Worked Numerical Example** from [shared/scoring.js](file:///home/akash/FSD-Main_Project/shared/scoring.js):

1. **Formula Components (clamped `0..100`):**
   - **Proximity (`0–30` pts):** Haversine distance (`R = 6371 km`). If `d <= 5 km` → `30`. If `d <= searchRadius` → `round(30 - ((d - 5) / max(1, searchRadius - 5)) * 25)`. Beyond `searchRadius` → `max(0, round(5 - (d - searchRadius) / 10))`.
   - **Difficulty (`0–25` pts):** Exact match = `25`; adjacent (`easy`↔`medium` or `medium`↔`hard`) = `12`; opposite (`easy`↔`hard`) = `0`.
   - **Category (`0–20` pts):** `20` if location category is in `preferredCategories`, else `0`.
   - **Season Fit (`0–25` pts):** `round(25 * seasonalSuitability[season])` (defaults to `0.5` → `13` if unset).
   - **Weather Safety Penalty (`0`, `-15`, or `-40`):** `getActiveWeatherWarning` checks `weatherWarnings[weatherCondition]`, or in `monsoon` when `seasonalSuitability.monsoon <= 0.35` falls back to `weatherWarnings.rainy` or a generic severe monsoon warning. Prefix `DANGEROUS` / `CRITICAL` = `-40`; `WARNING` / `CAUTION` = `-15`.

2. **Worked Example: Savandurga (`12.9157, 77.2936`, `hard`, `cat_trekking`) from MG Road (`12.974, 77.601`, `~34.0 km` away)**  
   Using default preferences (`searchRadius = 60`, `preferredDifficulty = 'medium'`, `preferredCategories` includes `'cat_trekking'`):

| Scoring Factor | Winter + Clear (`winter: 1.0`, `sunny`) | Monsoon + Rainy (`monsoon: 0.1`, `rainy`) |
| :--- | :--- | :--- |
| **Proximity (`34.0 km`, radius `60`)** | `round(30 - ((34.0 - 5) / 55) * 25)` = **17** | **17** |
| **Difficulty (`hard` vs `medium`)** | Adjacent match = **12** | **12** |
| **Category (`cat_trekking`)** | Matched = **20** | **20** |
| **Season Fit** | `round(25 * 1.0)` = **25** | `round(25 * 0.1)` = **3** |
| **Weather Safety Penalty** | None = **0** | `DANGEROUS` warning = **-40** |
| **Final Score (`0..100`)** | **74 / 100** (Recommended) | **12 / 100** (Danger Banner) |

- **Why this lands well in viva:** A static app keeps Savandurga near the top year-round; ViewPoint drops it from **74 → 12** automatically when monsoon + rain arrive.

### Slide 8 — Trail Logistics, Routing & Offline PWA (~60 sec)
- **Key Points:**
  - **Structured Trail Metadata (`trailMeta`):** Distance, elevation gain (`m`), estimated duration (`hrs`), trail type, permit requirement (`none`, `aranya-vihara`, `asi-ticket`, `local-forest-checkpost`), safe HTTPS `permitUrl`, entry timings, parking & water availability.
  - **Resilient Routing Proxy ([routingController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/routingController.js)):** OpenRouteService (`orsApiKey`) → public OSRM fallback → Haversine straight-line fallback (`35 km/h` estimate, `min 5 mins`), cached in a **30-min, 500-entry LRU cache**.
  - **Field Readiness:** Client-side GPX download ([gpx.js](file:///home/akash/FSD-Main_Project/src/utils/gpx.js)), Offline Trail Dossiers ([offlineDossiers.js](file:///home/akash/FSD-Main_Project/src/utils/offlineDossiers.js)), and `VitePWA` service worker (`NetworkFirst` `/api/(locations|categories)`, `72` precached assets in `build/sw.js`).

### Slide 9 — Quality Assurance & Automated Testing (~45 sec)
- **Present Exact Verified Test Suites:**
  - **Backend API & Integration (`npm test --prefix backend`):** **8/8 passed** using Jest + Supertest + `mongodb-memory-server` (no external DB needed in CI).
  - **Frontend Unit & Scoring (`npm test`):** **8/8 passed** using Vitest + React Testing Library (`jsdom`).
  - **End-to-End Browser (`npx playwright test`):** **6/6 passed** in headless Chromium ([smoke.spec.js](file:///home/akash/FSD-Main_Project/e2e/smoke.spec.js)) running against [e2eServer.js](file:///home/akash/FSD-Main_Project/backend/tests/e2eServer.js) on port `5055`.
  - **Production Build (`npm run build`):** Vite 6 + `VitePWA` clean build (`build/sw.js`, `build/manifest.webmanifest`).
  - **CI Pipeline:** Automated checks defined in [.github/workflows/ci.yml](file:///home/akash/FSD-Main_Project/.github/workflows/ci.yml).

### Slide 10 — Future Scope & Conclusion (~30 sec)
- **Realistic Next Steps:** Push weather alerts for saved trails, crowdsourced trail condition check-ins with timestamp expiry, verified ranger moderation badge UI (`requireRole`), and multi-day trekking itinerary planner.

---

## 3. Live Demo Runbook (3 Minutes) + DevTools Proof + Fallback Plan

### Exact 3-Minute Live Demo Click Path
1. **0:00–0:35 | Landing & Weather Strip (`/`):**
   - Show the dark moss Contour Field Guide UI, live Open-Meteo Bengaluru weather summary, and seasonal hero transition into `/explore`.
2. **0:35–1:15 | Context-Aware Filtering & Scoring (`/explore`, `/recommendations`):**
   - Open `/recommendations` or `/explore`, point out match score badges and how distance/season/difficulty shape ordering. Show a trail with a weather warning or permit badge.
3. **1:15–2:00 | Location Detail Dossier (`/location/:id`):**
   - Open a location (e.g., Savandurga or Nandi Hills):
     - Show `trailMeta` (distance, elevation gain, permit badge & official link, entry timings, parking/water).
     - Click/inspect **Nearby Trails** (`$geoNear` via `/api/locations/:id/nearby`).
     - Trigger **Route Preview** (`/api/routing`) and **Download GPX** (`gpx.js`).
     - Click **Save Offline Dossier** (`offlineDossiers.js`) to show offline readiness.
4. **2:00–2:35 | Auth, Upvote & Review (`/login`, `/location/:id`, `/add-location`):**
   - Log in with a demo/seeded account, upvote a trail (point out instant atomic update), and open `/add-location` to show structured Zod-validated fields (do not leave junk test data if using live Atlas).
5. **2:35–3:00 | Security & Offline DevTools Proof (High Examiner Impact):**
   - Open Chrome DevTools (`F12`):
     - **Application → Storage → Local Storage:** Show **no JWT token** stored in `localStorage`.
     - **Application → Cookies:** Show `vp_token` marked **`HttpOnly`**.
     - **Network Tab:** Point to `200` on `/api/locations/:id/nearby` and `/api/routing`.
     - **Network → Offline toggle (if testing `npm run preview` production PWA build):** Refresh to demonstrate service worker / saved offline dossier resilience.

### Wi-Fi / MongoDB Atlas Outage Fallback Plan
If college Wi-Fi blocks MongoDB Atlas (`27017` / SRV DNS) or drops mid-demo:
- **Fallback Option A (Full In-Memory App — Zero Internet Required):**
  Start the deterministic in-memory E2E server and Vite dev proxy against it, OR run `npx playwright test --ui` / build preview against `e2eServer.js`:
  - `backend/tests/e2eServer.js` boots Express + `mongodb-memory-server` with pre-seeded trail fixtures on port `5055` completely offline.
- **Fallback Option B (Show Automated Proof):**
  Run `npm test --prefix backend && npm test && npx playwright test` in terminal so examiners watch all 22 automated assertions execute live against in-memory MongoDB and Chromium.

---

## 4. Viva Examiner Q&A Bank (25+ Probable Questions)

### Category A — Architecture & Frontend (React 19 / Vite 6 / PWA)
1. **Q: Why did you choose Vite 6 + React 19 over Next.js?**  
   **A:** ViewPoint is a map-heavy, interactive single-page application paired with a standalone Express 5 REST API. Vite 6 provides sub-second HMR, clean `React.lazy` route splitting (`10` lazy routes in [App.jsx](file:///home/akash/FSD-Main_Project/src/App.jsx)), and zero-boilerplate PWA precaching via `vite-plugin-pwa`.
2. **Q: Why did the blank screen issue happen on Vite dev earlier, and how did `sharedCjsToEsmPlugin()` fix it?**  
   **A:** [shared/scoring.js](file:///home/akash/FSD-Main_Project/shared/scoring.js) uses CommonJS (`module.exports`) so Node/Express can `require()` it without transpilation. Vite serves browser modules as native ESM; when [src/utils/scoring.js](file:///home/akash/FSD-Main_Project/src/utils/scoring.js) imported from `shared/scoring.js`, `module` was undefined in the browser. We wrote `sharedCjsToEsmPlugin()` in [vite.config.js](file:///home/akash/FSD-Main_Project/vite.config.js) to wrap `shared/scoring.js` in ESM named exports during Vite transform/build while keeping one canonical source of truth.
3. **Q: How does offline support work when a trekker loses mobile signal?**  
   **A:** Two layers: (1) `VitePWA` precaches `72` static assets (`build/sw.js`) and applies a `NetworkFirst` strategy for `/api/(locations|categories)`, and (2) [offlineDossiers.js](file:///home/akash/FSD-Main_Project/src/utils/offlineDossiers.js) lets users explicitly save full trail briefings + `gpx.js` generates downloadable `.gpx` tracks for GPS apps.
4. **Q: How do you ensure accessibility and smooth performance with heavy animations?**  
   **A:** GSAP/Lenis animations respect `prefers-reduced-motion` ([DESIGN.md](file:///home/akash/FSD-Main_Project/DESIGN.md)), routes are code-split via `React.lazy` + `<Suspense>`, and heavy views are loaded only on navigation.
5. **Q: How are client-side state and API caches managed?**  
   **A:** Server state is cached and deduplicated with TanStack React Query (`@tanstack/react-query`) via [useViewPointQueries.js](file:///home/akash/FSD-Main_Project/src/hooks/useViewPointQueries.js), while authentication state lives in [AuthContext.jsx](file:///home/akash/FSD-Main_Project/src/context/AuthContext.jsx).

### Category B — MongoDB, Schema Design & Geospatial Queries
6. **Q: Why store coordinates in a GeoJSON `Point` (`geo`) alongside `2dsphere` instead of querying raw `lat`/`lng` numbers?**  
   **A:** Standard numeric fields require scanning all documents and computing spherical math in JS. A GeoJSON `Point` (`[lng, lat]`) with a `2dsphere` index lets MongoDB execute `$geoNear` directly inside the database engine and return sorted nearby trails with exact spherical distances ([locationController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/locationController.js)).
7. **Q: Why is the order `[longitude, latitude]` in GeoJSON when maps usually say `(lat, lng)`?**  
   **A:** GeoJSON RFC 7946 specifies `[x, y]` planar/spherical coordinate ordering — longitude (`-180..180`) first, latitude (`-90..90`) second. A `pre('validate')` hook in [Location.js](file:///home/akash/FSD-Main_Project/backend/src/models/Location.js) keeps `geo` synced automatically so callers cannot accidentally break index consistency.
8. **Q: How do you prevent race conditions when two users upvote or save a location simultaneously?**  
   **A:** Instead of read-modify-write in JavaScript, `upvoteLocation` and `toggleSavedLocation` execute atomic MongoDB update pipelines using `$setDifference`, `$setUnion`, and `$size` (`upvotes: { $size: ... }`). Also, `upvotedBy` arrays are stripped from public responses.
9. **Q: How do you guarantee one review per user per location and accurate average ratings?**  
   **A:** [Review.js](file:///home/akash/FSD-Main_Project/backend/src/models/Review.js) defines a compound unique index `{ location: 1, user: 1 }`. After creating/updating/deleting a review, [reviewController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/reviewController.js) runs `Review.aggregate` (`$avg`, `$sum`) and stores `null` if zero reviews remain so unrated trails never show a fake `0.0` or `4.5`.
10. **Q: What schema additions make ViewPoint specialized for trekking rather than a generic CRUD app?**  
    **A:** `trailMeta` (`distanceKm`, `elevationGainM`, `durationHours`, `trailType`, `permitRequired` enum including `aranya-vihara`, `asi-ticket`, `local-forest-checkpost`, `permitUrl`, `entryTimings`, `parkingAvailable`, `waterSource`) and `trailGeometry` (GeoJSON `LineString` of trail waypoints) in [Location.js](file:///home/akash/FSD-Main_Project/backend/src/models/Location.js).

### Category C — Security, Authentication & Validation
11. **Q: Why move JWTs from `localStorage` to `httpOnly` cookies (`vp_token`)?**  
    **A:** Any JavaScript (including third-party scripts or an XSS vulnerability) can read `localStorage`. Marking `vp_token` as `httpOnly` makes it completely inaccessible to `document.cookie` or JS.
12. **Q: Doesn't using cookies open your app up to CSRF attacks? How did you prevent CSRF?**  
    **A:** Yes—if left unprotected, browsers attach cookies automatically on cross-site requests. We enforce two defenses in [auth.js](file:///home/akash/FSD-Main_Project/backend/src/middleware/auth.js): (1) `sameSite` set to `'lax'` (or `'none'` when `crossSiteCookies` is enabled) alongside `secure: config.nodeEnv === 'production'`, and (2) `csrfOriginCheck` middleware that verifies the `Origin`/`Referer` header against allowed origins on state-changing requests.
13. **Q: How do you defend against NoSQL injection (`$gt`, `$ne`, prototype pollution)?**  
    **A:** [validate.js](file:///home/akash/FSD-Main_Project/backend/src/middleware/validate.js) recursively strips keys starting with `$`, containing `.`, or named `__proto__`/`constructor`/`prototype` across `req.body`, `req.query`, and `req.params`, followed by strict Zod validation in [schemas.js](file:///home/akash/FSD-Main_Project/backend/src/validators/schemas.js).
14. **Q: How do you block `javascript:` or phishing URLs in `permitUrl` or uploaded links?**  
    **A:** [schemas.js](file:///home/akash/FSD-Main_Project/backend/src/validators/schemas.js) uses a `safeHttpsUrl` validator requiring `https:` (not `javascript:` or arbitrary `http:` links).
15. **Q: What happens in Google OAuth if an attacker creates an account with an unverified email?**  
    **A:** [authController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/authController.js) explicitly checks Google's `email_verified` flag and rejects unverified claims before issuing a session cookie.
16. **Q: How do you prevent weak secrets from reaching production?**  
    **A:** [backend/src/config/index.js](file:///home/akash/FSD-Main_Project/backend/src/config/index.js) validates environment variables with Zod at boot and fails fast in production if `MONGODB_URI` is missing or `JWT_SECRET` is shorter than `32` characters or uses a default placeholder.
17. **Q: How are image uploads secured without storing Cloudinary API secrets on the frontend?**  
    **A:** [uploadController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/uploadController.js) generates short-lived SHA-1 signed upload parameters server-side for authenticated users so the browser uploads directly to Cloudinary without ever seeing the API secret.

### Category D — Algorithms, Caching & External APIs
18. **Q: Walk me through the exact weights of your recommendation algorithm.**  
    **A:** Total `0–100`: Proximity (`30`), Difficulty (`25`), Category (`20`), Season Fit (`25`), minus Weather Safety Penalty (`0`, `-15`, or `-40`), clamped to `0..100` ([shared/scoring.js](file:///home/akash/FSD-Main_Project/shared/scoring.js)).
19. **Q: Why does a trail get penalized in monsoon even if live weather is temporarily dry?**  
    **A:** In `getActiveWeatherWarning`, during `monsoon`, if `seasonalSuitability.monsoon <= 0.35`, the scorer activates `weatherWarnings.rainy` or a generic severe warning (`-40`) because granite monoliths stay wet/mossy and slick throughout the monsoon season.
20. **Q: What happens if OpenRouteService (ORS) quota runs out or external routing is unreachable?**  
    **A:** [routingController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/routingController.js) implements a 3-tier fallback chain: **ORS** → **public OSRM** → **Haversine straight-line estimate** (`35 km/h` speed assumption, `5 min` floor), backed by a **30-minute, 500-entry LRU cache**.
21. **Q: How do you avoid getting rate-limited by Open-Meteo?**  
    **A:** [weatherController.js](file:///home/akash/FSD-Main_Project/backend/src/controllers/weatherController.js) caches Open-Meteo current + 3-day forecasts server-side for **15 minutes** per rounded coordinate key.
22. **Q: Why use Haversine (`R = 6371 km`) instead of Euclidean distance?**  
    **A:** Lat/lng degrees are not uniform in kilometers (longitude shrinks by `cos(lat)`). Haversine computes great-circle distance across Earth's curvature accurately enough for regional `0–200 km` trip radii.

### Category E — Testing, CI & Operations
23. **Q: How do your backend tests run without needing a live MongoDB Atlas connection?**  
    **A:** [api.test.js](file:///home/akash/FSD-Main_Project/backend/tests/api.test.js) spins up an isolated `mongodb-memory-server` instance inside Jest and exercises real Express middleware, Zod validation, cookies, atomic upvotes, and reviews via Supertest (`8/8` passing).
24. **Q: What does your Playwright E2E suite verify that unit tests cannot?**  
    **A:** [smoke.spec.js](file:///home/akash/FSD-Main_Project/e2e/smoke.spec.js) (`6/6` passing) boots a real headless Chromium browser against the compiled Vite bundle and [e2eServer.js](file:///home/akash/FSD-Main_Project/backend/tests/e2eServer.js), checking real DOM rendering, navigation, API round-trips, cookie auth, and zero runtime console/page crashes.
25. **Q: How do you handle Rate Limiting behind reverse proxies like Render/Vercel/Nginx?**  
    **A:** [app.js](file:///home/akash/FSD-Main_Project/backend/src/app.js) configures Express `trust proxy` so `express-rate-limit` (`300/15m` `/api`, `30/15m` `/api/auth`) reads the real client IP instead of throttling the proxy IP for all users.

---

## 5. Demo-Day Pre-Flight Checklist & Exact CLI Commands

### Morning Before Presentation (Run in Order)
1. **Verify Backend + Frontend + Production Build + E2E (`0` code edits needed):**
   ```bash
   npm test --prefix backend
   npm test
   npm run build
   npx playwright test
   ```
   *Expected verified counts:* Backend `8/8` passed, Vitest `8/8` passed, `npm run build` produces `build/sw.js` (`72` entries) + `build/manifest.webmanifest`, Playwright `6/6` passed.

2. **Optional Data Migration Check (Only if existing Atlas DB has old records missing `geo` / `rating: null`):**
   ```bash
   npm run backfill --prefix backend
   ```
   *(Additive/idempotent backfill script — safe unlike destructive re-seeding. Never overwrite or expose `.env` / `backend/.env`.)*

3. **Start the Full Stack Locally for Live Demo:**
   ```bash
   npm run dev
   ```
   - Frontend dev server: `http://localhost:3000` (proxies `/api` to Express on `http://localhost:5000`)
   - Health check URL: `http://localhost:5000/api/health`

4. **Test Offline / Production PWA Demo Mode (Optional Second Terminal or After Dev):**
   ```bash
   npm run build
   SERVE_CLIENT_BUILD=true npm run server
   ```
   - Serves the compiled `build/` bundle + Service Worker directly from Express (`http://localhost:5000`) so you can demonstrate `vite-plugin-pwa` offline caching cleanly in Chrome DevTools.

5. **Terminal Sanity Checks Before Entering Room:**
   - [ ] Laptop charged + charger plugged in; browser zoom set to `100%` or `110%` for projector readability.
   - [ ] Chrome window open at `http://localhost:3000` with DevTools docked cleanly (ready for `HttpOnly` cookie check).
   - [ ] `README.md`, `DESIGN.md`, and `PRESENTATION_AND_VIVA_GUIDE.md` open in editor/preview as quick backup references.
   - [ ] Verify no `.env` files are shown on projector (`cat .env` never run in front of audience).
