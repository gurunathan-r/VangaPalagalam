# vanga Palaguvom

A multiplayer 3D social city game built with Three.js, Vite, TypeScript and Node.js 24 (`ws` + WebRTC). Choose a character, sign in, explore Market Street and the KCT Main Building, ride the TL-204 train to the Games Arena, watch movies together, listen to live concerts, call friends, and ride scooters.

## Project layout

```text
├── index.html                  # App entry HTML (loads /src/main.ts and /src/style.css)
├── src/
│   ├── main.ts                 # Slim composition root
│   ├── app/                    # State, DOM, scene, input, inventory, movement, interactions, voice, admin, network, loop
│   ├── audio/                  # Club radio, concert audio/onsets, YouTube player (+ hosted stub), SFX, room media, WebRTC voice
│   ├── config/                 # Runtime origin resolution
│   ├── entities/               # Avatar, scooter (+ skids), phone, Compa, basketball court, market stock, town activities
│   ├── world/                  # City layout, view/fog, sky, clouds, lighting, surfaces, trees, winter, KCT building navigation & lift
│   ├── venues/                 # Club Violet, Juniper Café, Movie Theater (+ papers, watchlist, finale), Violet Live concert, performer, fireworks
│   ├── ui/                     # Admin dashboard, city map, daily passport, confession feed, launch screen, overhead badges, street leaderboard
│   ├── rail/                   # TL-204 train UI/world, Imposter animator, Ludo 3D view, Paintball 3D view
│   ├── utils/                  # Shared math, canvas-texture, and DOM/SVG helpers
│   └── assets/                 # Inlined text/JSON assets (beat envelope, library book catalog)
├── shared/                     # Constants, bounds, and rules imported by both client and server
│   └── rail/                   # Train route/timetable, geometry, Ludo rules, Paintball rules & cover
├── server/
│   ├── city.mjs                # Server bootstrap and graceful shutdown
│   ├── config.mjs              # Startup env parsing & ICE_SERVERS validation
│   ├── safe.mjs                # Error-boundary wrapper, send/sendRaw helpers, sanitization
│   ├── http/                   # Static file, CORS, healthcheck, and range-streaming HTTP handler
│   ├── ws/                     # WebSocket auth, heartbeat, origin checks, and safe dispatch
│   ├── game/                   # Playtime, stock queue, arena, hugs, KCT doors/lift, admin, message handlers, tick loops
│   ├── rail/                   # Rail service & Imposter word/round rules
│   └── *.mjs                   # Accounts (SQLite/Firebase), confessions, phone calls, scooters, room media, LAN TLS
├── public/                     # Runtime static assets (models, phone, scooter, music)
├── audio/                      # Bundled SFX and dialogue clips
├── media/                      # KCT building GLB and leaderboard trailer
└── scripts/                    # Hosted/standalone builders, migration, model caching, and test scripts
```

## Controls

- **Walk / Run / Jump:** WASD, arrow keys or touch joystick · **Shift** to run · **Space** to jump · **R** for ragdoll
- **Look:** Drag to turn · **L** toggles mouse lock
- **Interact:** **E** at entrances, benches/chairs/beds, doors, KCT lift, train, games, scooters, or prompts
- **Items & Actions:** **1–5** equip · **F** swings bat, eats popcorn, sips Compa/coffee, or shoots paintball · **G** throws theater papers · **B** shoots basketball on West End Court · **H** scooter horn · **P** Phone · **F2** Admin dashboard (reserved account)

## Features & spaces

- **Market Street venues:** Amber Residences & Ivy Court (claimable private apartments), Juniper Café (filter coffee & menu with voiced dialogue), Eastside Library, Movie Theater (default film, popcorn, shared uploads/YouTube), Club Violet, West End Court (basketball earns coins), Market Square (Compa stall), Bat Arena queue, Linden Park, and the street playtime leaderboard trailer.
- **Violet Live:** Outdoor concert north of Linden Park sharing Club Violet's playback, directional speakers, bass-reactive lights/flames/confetti/fireworks, beat-envelope sync, and IST New Year countdown. Local builds include a YouTube panel; hosted builds exclude it cleanly via compile-time flag + stub alias.
- **KCT Main Building:** Multi-floor walkable campus building south of Market Street with triangle-mesh stair navigation, synced classroom doors, and a 6-floor lift.
- **TL-204 & Games Arena:** Scheduled train between West End Station and the Games Arena hall hosting **Guess the Imposter** (4/7/10 seats), **Ludo** (2 tables), and **Paintball Arena** (4v4, 3 rounds).
- **Phone, Scooters & Confessions:** 1-to-1 WebRTC voice calls with ephemeral text chat, watermarked JPEG camera, anonymous confession board (categories, colors, votes, replies, reports), and lockable two-seat scooters.
- **Proximity voice:** WebRTC mesh within 18 m (20 m hysteresis, <5 m floor separation) with jaw speech metering and autoplay recovery. Set `ICE_SERVERS` to a JSON array including TURN for restrictive NATs.

## Development & verification

Requires **Node.js 24.12+**.

```sh
npm ci
npm run dev          # Vite dev server (HTTPS, proxies /live & /room-media to 127.0.0.1:2567)
npm start            # City server with local LAN HTTPS CA
node server/city.mjs --http   # Plain HTTP behind a reverse proxy

npm run typecheck    # tsc --noEmit
npm test             # accounts, phone, scooter, rail, and ludo server tests
npm run test:assets  # GLB model, animation, ramp, and train clearance checks
npm run build        # Production client build in dist/
```

To regenerate the standalone single-file solo edition:

```sh
npm run build && python3 scripts/standalone.py
```

## Hosting & accounts

- **Docker + Caddy:** `GAME_DOMAIN=play.yourdomain.com docker compose up -d --build`. Persist the `/data` volume for apartments.
- **Vercel + city host:** Set `VITE_GAME_ORIGIN` when building the frontend via `scripts/build-hosted.mjs`, and set `FRONTEND_ORIGIN` on the city server. For local Mac quick-tunnel hosting, run `./scripts/start-hosted-city.sh`.
- **Accounts:** Set `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, and credentials (`FIREBASE_SERVICE_ACCOUNT_JSON` or ADC) for Firebase Auth + Firestore, plus `firebase deploy --only firestore:rules`. Without `FIREBASE_PROJECT_ID`, local SQLite (`${RESIDENTS_FILE}.sqlite`) is used. Set `ADMIN_PASSWORD` (12–128 chars) for the reserved `4k4za` account. To migrate from SQLite to Firebase, run `node scripts/migrate-firebase.mjs /path/to/residents.json.sqlite`.
- **Local media:** `public/movies/operation-mole.mp4` and `public/music/*.mp3` are listed in `.gitignore`. Supply them locally or via deployment as needed. Optional tracks in `club-music/` at the repo root are automatically globbed into Club Violet's rotation.

## Local Wi-Fi voice (HTTPS)

`npm start` generates a private local CA under `server/.lan-tls/` using OpenSSL 3. Transfer only `Linden-CA.crt` to test devices and trust it for LAN microphone access. Keep private keys on the host.
