# ViewPoint — Architecture & Presentation Guide

> **ViewPoint** is a full-stack, community-driven outdoor discovery platform for Bangalore’s outskirts — mapping trekking trails, historic forts, and forgotten ruins with **live weather intelligence**, **climate-weighted route recommendations**, **interactive Leaflet maps**, **Google OAuth 2.0**, and **role-based community verification**.

---

## 1. Problem Statement & Solution

### The Problem
- **Scattered & outdated trail info:** Offbeat Bangalore trails, monoliths, and heritage ruins lack a single structured source of truth.
- **Weather-blind recommendations:** Standard map apps don't warn trekkers when granite monoliths (like Savandurga) become dangerously slick in monsoon rain or overheated in peak summer.
- **Unverified crowd submissions:** Open directories often suffer from spam or inaccurate GPS pins without a review workflow.

### The ViewPoint Solution
- **Field Atlas (Interactive Map):** OpenStreetMap + Leaflet map with category color-coded pins, distance calculation, live weather advisories, and instant dossiers.
- **Climate-Weighted Scoring Engine:** Ranks every verified spot out of **100 points** using Haversine GPS proximity, preferred difficulty, category affinity, seasonal fit, and active weather safety penalties.
- **Live Weather + Trip Planner:** Pulls real-time Bangalore weather from **Open-Meteo** (cached server-side for 15 minutes) while letting explorers simulate other seasons/skies to plan future trips.
- **Pathfinder Verification Workflow:** Explorer submissions start as `pending` until reviewed and approved/rejected by `Pathfinder` or `Admin` accounts.

---

## 2. High-Level System Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (React 19 + Vite + PWA)"]
        UI["Lazy Pages & UI<br/>(Home, Explore, Dossier, Profile, Auth)"]
        Map["Bundled FieldMap (Leaflet.js + GPX)<br/>+ OpenStreetMap Tiles"]
        Query["TanStack Query + IndexedDB Offline Cache"]
        ApiClient["Cookie API Client (src/utils/api.js)"]
    end

    subgraph Server["Backend (Node.js + Express REST API)"]
        Sec["Security Layer<br/>(Helmet CSP, CORS, Rate Limit, CSRF Origin Check)"]
        AuthMW["Auth & Validation<br/>(httpOnly Cookie JWT + Zod Schemas)"]
        Controllers["Controllers<br/>(Auth, Users, Locations, Reviews, Weather, Routing, Uploads)"]
        Scoring["Shared Climate Scoring Engine<br/>(shared/scoring.js)"]
    end

    subgraph Data["Persistence & External Services"]
        Mongo[("MongoDB Atlas<br/>(2dsphere GeoJSON + Atomic Ops)")]
        Google["Google OAuth 2.0<br/>(Verified Email Guard)"]
        OpenMeteo["Open-Meteo API<br/>(Live Micro-Weather + 3-Day Forecast)"]
        Routing["OpenRouteService / OSRM<br/>(Cached Driving Directions)"]
        Cloudinary["Cloudinary CDN<br/>(Signed Direct Photo Uploads)"]
    end

    UI --> Query
    Map --> UI
    Query --> ApiClient
    ApiClient -->|HTTPS / JSON + httpOnly Cookie| Sec
    Sec --> AuthMW
    AuthMW --> Controllers
    Controllers --> Scoring
    Controllers -->|Mongoose ODM| Mongo
    Controllers -->|verifyIdToken| Google
    Controllers -->|15-min Cached Fetch| OpenMeteo
    Controllers -->|30-min LRU Cached Fetch| Routing
    UI -->|Signed Upload| Cloudinary
```

---

## 3. Technology Stack

| Layer | Technologies | Purpose |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 6, React Router v6 (`React.lazy`), TanStack Query v5, `vite-plugin-pwa`, GSAP + Lenis | Lazy-loaded SPA, optimistic cache, IndexedDB offline saved dossiers, smooth scroll choreography |
| **Mapping & Routing** | Bundled Leaflet.js 1.9, OpenStreetMap, Express `/api/routing` (ORS + OSRM), GPX 1.1 | Interactive pins, live GPS marker, cached road directions, dashed GPX hiking path overlays & downloads |
| **Backend** | Node.js, Express 4, Zod | Modular REST API with strict schema validation and NoSQL key sanitization |
| **Database** | MongoDB Atlas, Mongoose 8 (`2dsphere` + aggregations) | Cloud NoSQL storage with GeoJSON `$geoNear`, atomic `$addToSet`/`$pull`, and `$avg` rating sync |
| **Authentication** | Google Identity Services (`google-auth-library`), pure `httpOnly` JWT cookies, `bcryptjs`, CSRF origin guard | Verified-email Google OAuth 2.0 sign-in, salted password hashing (12 rounds), XSS-resistant sessions |
| **Security & Perf** | `helmet` (strict CSP), `express-rate-limit`, `cors`, `compression` | CSP headers, brute-force protection, credentialed CORS, gzip compression |
| **Weather & Media** | Open-Meteo Forecast API (current + 3-day), Cloudinary signed uploads | Per-spot micro-weather & 3-day outlook (15-min cache) and direct optimized WebP photo uploads |

---

## 4. Authentication & Google OAuth 2.0 Flow

ViewPoint supports both **Google OAuth 2.0** and **Email/Username + Password** authentication, unified under a single JWT session model.

```mermaid
sequenceDiagram
    actor User
    participant Browser as React Frontend (Login.jsx)
    participant GIS as Google Identity Services
    participant API as Express API (/api/auth/google)
    participant GoogleAuth as Google OAuth2Client
    participant DB as MongoDB Atlas

    User->>Browser: Clicks "Continue with Google"
    Browser->>GIS: Requests Google Sign-In
    GIS-->>Browser: Returns signed Google ID Token (JWT)
    Browser->>API: POST /api/auth/google { credential }
    API->>GoogleAuth: verifyIdToken(credential, GOOGLE_CLIENT_ID)
    GoogleAuth-->>API: Verified payload (sub, email, name, picture)
    API->>DB: Find user by googleId or email (create or link account)
    DB-->>API: User document
    API-->>Browser: 200 OK { user, token } + Set-Cookie (vp_token, httpOnly)
    Browser->>Browser: Stores JWT & hydrates AuthContext + User Preferences
```

### Role-Based Access Control (RBAC)
- **Guest:** Browse atlas, dossiers, trending spots, recommendations, and live weather.
- **Explorer (default):** All guest features + submit new locations (`pending`), toggle upvotes, bookmark/save trails, post/delete own reviews, sync GPS & trail preferences to MongoDB.
- **Pathfinder:** All Explorer features + submissions are auto-verified + access to **Verification Queue** to `verify` or `reject` pending community spots.
- **Admin:** Full moderation and deletion authority across locations and reviews.

---

## 5. Database Schema (ERD)

```mermaid
erDiagram
    USER ||--o{ LOCATION : "creates (createdBy)"
    USER ||--o{ REVIEW : "writes (user)"
    USER }o--o{ LOCATION : "bookmarks (savedLocations)"
    USER }o--o{ LOCATION : "upvotes (upvotedBy)"
    CATEGORY ||--o{ LOCATION : "categorizes"
    LOCATION ||--o{ REVIEW : "receives"

    USER {
        ObjectId _id PK
        String username UK
        String fullName
        String email UK
        String passwordHash
        String googleId UK
        String authProvider "local | google | both"
        Boolean emailVerified
        String role "Explorer | Pathfinder | Admin"
        String avatar
        String bio
        String theme "light | dark"
        Object preferences "categories, difficulty, radius, GPS"
        ObjectId[] savedLocations FK
    }

    CATEGORY {
        ObjectId _id PK
        String name
        String slug UK
        String icon
    }

    LOCATION {
        ObjectId _id PK
        String name
        String description
        ObjectId category FK
        String difficulty "easy | medium | hard"
        Number lat
        Number lng
        Number rating "0-5 (auto-recalculated)"
        Number reviewCount
        String verificationStatus "pending | verified | rejected"
        Number upvotes
        ObjectId[] upvotedBy FK
        String[] images
        Object seasonalSuitability "summer, monsoon, winter (0-1)"
        String bestSeason "Summer | Monsoon | Winter"
        Map weatherWarnings "rainy, sunny, misty, overcast"
        ObjectId createdBy FK
    }

    REVIEW {
        ObjectId _id PK
        ObjectId location FK
        ObjectId user FK
        Number rating "1-5"
        String comment
        Date createdAt
    }
```

### Key Database Indexes
- `User`: Unique indexes on `username`, `email`, and sparse unique index on `googleId`.
- `Location`: Compound index `{ lat: 1, lng: 1 }`, `{ verificationStatus: 1, upvotes: -1 }`, and text index `{ name: 'text', description: 'text' }`.
- `Review`: Unique compound index `{ location: 1, user: 1 }` (one updatable field note per explorer per location).

---

## 6. REST API Reference

Base URL: `/api` (Development: `http://localhost:5000/api`)

### System & Weather
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server health, MongoDB status, and OAuth readiness |
| `GET` | `/api/weather` | Public | Live micro-weather & optional 3-day forecast (`?lat=&lng=&forecast=1`) via Open-Meteo (15-min cache) |
| `GET` | `/api/routing` | Public | Cached road driving route proxy (ORS primary, OSRM secondary, Haversine fallback) |
| `GET` | `/api/uploads/config` | Public | Returns Cloudinary direct upload availability |
| `POST` | `/api/uploads/signature` | Protected | Generates signed SHA-1 Cloudinary upload params for trail/avatar photos |
| `GET` | `/api/categories` | Public | List all terrain categories |

### Authentication (`/api/auth`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/auth/config` | Public | Returns `googleOAuthEnabled` and `googleClientId` |
| `POST` | `/api/auth/register` | Public | Register new Explorer account (bcrypt hashed password) |
| `POST` | `/api/auth/login` | Public | Sign in with email or username + password |
| `POST` | `/api/auth/google` | Public | Verify Google ID token and sign in / register |
| `GET` | `/api/auth/me` | Protected | Hydrate active session + populated saved locations |
| `POST` | `/api/auth/logout` | Public | Clear `httpOnly` session cookie |

### Users (`/api/users`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `PUT` | `/api/users/me` | Protected | Update profile (`fullName`, `bio`, `avatar`, `theme`) |
| `PUT` | `/api/users/me/preferences` | Protected | Persist GPS anchor, radius, difficulty, and categories |
| `GET` | `/api/users/me/saved` | Protected | Fetch bookmarked/saved locations |
| `POST` | `/api/users/me/saved/:locationId` | Protected | Toggle bookmark on a location |
| `GET` | `/api/users/:id` | Public | Fetch public explorer profile |

### Locations (`/api/locations`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/locations` | Public (Optional Auth) | Filter & paginate (`page`, `limit`) by `category`, `status`, `difficulty`, `search`, `sort` |
| `GET` | `/api/locations/:id/nearby` | Public (Optional Auth) | Nearest verified spots using MongoDB `2dsphere` `$geoNear` |
| `GET` | `/api/locations/:id` | Public (Optional Auth) | Full location dossier + `trailMeta`, `trailGeometry`, `hasUpvoted`, `isSaved` |
| `POST` | `/api/locations` | Protected | Submit new spot (auto-verified for Pathfinder/Admin) |
| `PUT` | `/api/locations/:id` | Owner / Pathfinder / Admin | Edit location details |
| `DELETE` | `/api/locations/:id` | Owner / Admin | Delete location and cascade-delete its reviews |
| `PATCH` | `/api/locations/:id/upvote` | Protected | Toggle per-user upvote (deduplicated via `upvotedBy`) |
| `PATCH` | `/api/locations/:id/verify` | Pathfinder / Admin | Approve (`verified`) or reject (`rejected`) pending spot |
| `POST` | `/api/locations/recommendations` | Public (Optional Auth) | Score and rank verified spots for preferences + weather |

### Reviews (`/api/reviews`)
| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/reviews` | Public | Filter reviews by `locationId` or `userId` |
| `POST` | `/api/reviews` | Protected | Create/update review & auto-recalculate location rating |
| `DELETE` | `/api/reviews/:id` | Owner / Admin | Delete review & auto-recalculate location rating |

---

## 7. Climate-Weighted Recommendation Algorithm

Implemented in `backend/src/utils/scoring.js` (and mirrored for live previews on the client):

$$\text{Score} = \text{clamp}_{0..100}\big(\text{Proximity} + \text{Difficulty} + \text{Category} + \text{Season} + \text{SafetyPenalty}\big)$$

| Factor | Max Points | Logic |
| :--- | :---: | :--- |
| **Proximity** | `30` | Haversine distance from user GPS anchor: `≤ 5 km` = 30 pts; linear decay to 5 pts at `searchRadius`; gradual decay beyond radius. |
| **Difficulty Match** | `25` | Exact match = 25 pts, adjacent level = 12 pts, opposite level = 0 pts. |
| **Category Affinity** | `20` | +20 pts if location's category is in user's `preferredCategories`. |
| **Seasonal Fit** | `25` | `round(25 × seasonalSuitability[activeSeason])`. |
| **Safety Penalty** | `-40` / `-15` | `-40` pts for `DANGEROUS`/`CRITICAL` active weather hazards (e.g., wet granite in rain/monsoon); `-15` pts for `WARNING`/`CAUTION`. |

---

## 8. Frontend Pages & User Journeys

| Route | Page | Core Functionality |
| :--- | :--- | :--- |
| `/` | **Home** | Editorial hero, 3-act scroll-choreographed field story, live verified discoveries, interactive weather planner, community telemetry |
| `/explore` | **Field Atlas** | Split-screen Leaflet map + searchable/filterable list, live GPS auto-detection, click-map origin pinning, OSRM road route polyline + ETA + turn-by-turn steps, Google Maps handoff, upvote/save/verify |
| `/location/:id` | **Location Dossier** | Photo gallery, GPS copy, mini-map, seasonal suitability meters, active weather advisories, nearby spots, community reviews CRUD |
| `/recommendations` | **For You** | Circular SVG match-score rings, 4-bar score breakdown (Proximity, Difficulty, Category, Season), safety alerts |
| `/trending` | **Trending Registry** | Top-3 podium + filterable/sortable directory of verified Bangalore spots |
| `/add-location` | **Share a Spot** | Protected submission form with click-to-pin Leaflet map, browser GPS button, seasonal fit sliders, and live card preview |
| `/profile` | **Explorer Ledger** | Profile editor, Google-verified badge, Bookmarked Trails, My Shared Discoveries, Written Field Notes, Pathfinder Verification Queue |
| `/settings` | **GPS & Radius** | Interactive Leaflet radius circle, live browser GPS (`Use Live GPS`), Bangalore anchors, custom coordinates (synced to MongoDB) |
| `/preferences` | **Trail Interests** | Toggle terrain categories and pace with live top-3 scoring preview (synced to MongoDB) |
| `/login` | **Authentication** | Google OAuth 2.0 button + Sign In / Create Account tabs with password visibility and validation |

---

## 9. Production Hardening & Security

- **Security Headers:** `helmet` enabled with `crossOriginOpenerPolicy: 'same-origin-allow-popups'` so Google OAuth popups function securely.
- **Rate Limiting:** 300 requests / 15 min on `/api` and strict 30 requests / 15 min on `/api/auth` to prevent brute-force attacks.
- **Password & Token Security:** `bcryptjs` with 12 salt rounds; `passwordHash` excluded from queries by default (`select: false`); JWT verified on every protected request + `httpOnly` cookie support.
- **Zero Mock Data:** All locations, categories, reviews, users, bookmarks, preferences, and live weather come directly from MongoDB Atlas and Open-Meteo.
- **Deployment Ready:** Express serves the compiled React `build/` bundle automatically when `NODE_ENV=production`, with `SIGINT`/`SIGTERM` graceful shutdown closing HTTP and MongoDB connections cleanly.

---

## 10. Project Directory Structure

```text
FSD-Main_Project/
├── .env.example                    # Frontend env template (API URL, Google Client ID)
├── package.json                    # React scripts + concurrently full-stack dev script
├── public/                         # Static assets, fonts, SEO metadata, Leaflet CDN
├── src/
│   ├── context/AuthContext.jsx     # JWT session hydration, Google OAuth, theme, bookmarks
│   ├── utils/
│   │   ├── api.js                  # Authenticated fetch client + error handling
│   │   ├── storage.js              # Pure REST API service (zero mock data)
│   │   ├── scoring.js              # Haversine + climate-weighted recommendation engine
│   │   └── routing.js              # OSRM road routing, turn-by-turn steps, Google Maps deep link
│   ├── components/                 # Navbar, WeatherSimulator, Footer, StarRating
│   ├── pages/                      # Home, Explore, LocationDetail, Recommendations,
│   │                               # Trending, AddLocation, Profile, Settings, Preferences, Login
│   └── engine/                     # GSAP/Lenis scroll & reveal utilities
└── backend/
    ├── .env.example                # Backend env template (MongoDB, JWT, Google OAuth, CORS)
    ├── package.json                # Express, Mongoose, JWT, bcrypt, google-auth-library, helmet
    └── src/
        ├── app.js                  # Express app, security middleware, rate limits, static serving
        ├── server.js               # DB connection, server boot, graceful shutdown
        ├── config/                 # Environment config & MongoDB connector
        ├── middleware/             # JWT auth (protect, optionalAuth, requireRole), errorHandler
        ├── models/                 # User, Location, Category, Review
        ├── controllers/            # auth, user, location, review, category, weather
        ├── routes/                 # Modular REST routers mounted under /api
        ├── utils/                  # scoring, ApiError, ApiResponse, asyncHandler
        └── seeds/seed.js           # Initial Bangalore dataset seeder for MongoDB
```

---

## 11. Presentation Slide Deck Outline (8–10 Minutes)

### Slide 1 — Title & Vision
- **Title:** ViewPoint — Climate-Aware Field Guide for Bangalore’s Outskirts
- **Hook:** *"Maps tell you where a place is. ViewPoint tells you whether you should go today."*

### Slide 2 — The Problem
- Fragmented trail information, no monsoon/heat hazard awareness on steep monoliths, unverified user pins.

### Slide 3 — Solution & Core Features
- Interactive Leaflet Field Atlas, Live Open-Meteo Weather + Planner, 100-point Climate-Weighted Recommendation Engine, Pathfinder Verification Queue.

### Slide 4 — System Architecture
- Present the **High-Level Architecture Diagram** (Section 2): React 19 SPA → Hardened Express REST API → MongoDB Atlas + Google OAuth + Open-Meteo.

### Slide 5 — Authentication & Security
- Present the **Google OAuth 2.0 Sequence Diagram** (Section 4) + RBAC (`Explorer`, `Pathfinder`, `Admin`) + production security (`helmet`, `rate-limit`, `bcrypt`, `JWT` + `httpOnly` cookies).

### Slide 6 — Database Design
- Present the **ERD Diagram** (Section 5): 4 collections (`User`, `Location`, `Category`, `Review`), unique constraints, deduplicated `upvotedBy`, and synced `savedLocations` & `preferences`.

### Slide 7 — Recommendation Engine
- Show the **100-point Scoring Breakdown** (Section 7): Highlight how switching from *Winter Clear* to *Monsoon Rain* dynamically drops Savandurga's score by `-40 pts` and triggers a severe slip warning.

### Slide 8 — Live Demo Script (2–3 Minutes)
1. **Home & Live Weather:** Show live Bengaluru weather bar and verified trail telemetry from MongoDB.
2. **Sign In:** Show Google OAuth button + Email/Password Sign In / Sign Up.
3. **Explore Map & Live Directions:** Show live GPS pin, click a trek pin to draw the road route polyline with ETA and turn-by-turn steps, click the map to reroute from a custom origin, bookmark/upvote, and open Google Maps handoff.
4. **Weather Impact:** Switch top weather bar to **Monsoon · Rain** → open **For You (`/recommendations`)** to show real-time score recalculation and hazard warnings.
5. **Contribute & Verify:** Submit a spot on `/add-location` using click-to-pin map → show it in `/profile` (Saved Spots, My Discoveries, Pathfinder Verification Queue).

### Slide 9 — Verification & Testing
- **Frontend Unit Tests (`src/App.test.jsx` — Vitest):** 8 tests covering Haversine math, climate penalties, difficulty scoring, theme persistence, `/api/routing` proxy fallback, unrated `StarRating`, `TrailMetaBadges` Aranya Vihara permits, and GPX round-trip parsing/export.
- **Backend Integration Suite (`backend/tests/api.test.js` — Jest + Supertest + `mongodb-memory-server`):** 8 tests verifying `httpOnly` cookie auth, CSRF `Origin` `403`, Zod validation, RBAC, 15x parallel atomic upvote concurrency, `$avg` rating sync, `2dsphere` `$geoNear` nearby queries, and routing/weather contracts.
- **Playwright Chromium E2E (`e2e/smoke.spec.js`):** 5 full-browser user journeys + clean Vite PWA production build (`npm run build`).

### Slide 10 — Future Scope & Q&A
- Offline PWA trail maps & GPX route downloads, image upload to cloud storage (Cloudinary/S3), real-time trail condition alerts via WebSockets/push notifications.

---

## 12. Quick Run Commands (For Demo Day)

```bash
# 1. Configure environment variables
cp .env.example .env
cp backend/.env.example backend/.env
# Fill in MONGODB_URI, JWT_SECRET, and GOOGLE_CLIENT_ID in backend/.env

# 2. Seed MongoDB (only needed once on a fresh database)
npm --prefix backend run seed

# 3. Start both Frontend (3000) and Backend (5000)
npm run dev

# 4. Production build & run
npm run build
NODE_ENV=production npm --prefix backend start
```
