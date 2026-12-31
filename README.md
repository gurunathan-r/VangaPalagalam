# vanga Palaguvom

A small multiplayer 3D city game built with Three.js, Vite and Node. Choose a nickname, enter the city as a guest, explore with friends, play mini-games and watch a movie together. Open **vanga Palaguvom.html** for solo play or use the hosted game link for multiplayer.

## Controls

- **Walk** with WASD, arrow keys or the touch joystick.
- **Drag** the scene to turn. Press **L** to lock the mouse.
- **Shift** to run, **Space** to jump, **R** for ragdoll.
- Press **E** at an entrance, prompt or object to interact. On touch, tap the prompt.
- Beside a bench, chair, sofa or the apartment bed, press **E** to sit; press **E** again or walk to stand up.
- **F** swings the bat, eats popcorn or sips a Compa.
- **B** shoots a basketball when looking at a hoop.
- Open the **City map** to find players or travel to a location.

## City activities

- **Compa stall** at Market Square sells cold cola for one game coin. You start with zero coins and earn one for each basket you score.
- **Bat Arena**: join a queue on the pad east of the West End basketball court, then swing the bat at other players. Bats work outdoors only.
- **Apartment**: claim a private apartment inside either residence lobby. A solo apartment key stays in this browser. Online residences are separate and saved on the server.
- **City passport** gives you three activities each local calendar day. Open it to see the stops and travel to their entrances. Complete all three to collect the featured venue's postcard. The route rotates through seven postcards over the week. Stamps and postcards are saved in this browser and work in solo play.

## Movie theater

The theater plays a default film, **operation-mole.mp4**, streamed from `public/movies/`. Pick up popcorn at the counter (7 bites, refillable) and use **Screen view** to watch or control playback. A YouTube link can be loaded from the theater controls. When connected, choosing a source shares it with everyone in the theater (up to 256 MB per file); later visitors join at the room's current position. The theater's playback is shared like Club Violet's.

## Multiplayer

Multiplayer uses Node 22.13+, WebSockets and WebRTC. Run `npm ci`, `npm run build` and `npm start`, then open https://localhost:2567 and use Neighbors → Connect. Other players join the same server. Host behind HTTPS with WebSocket upgrades for microphone access on phones. Use **Enable voice** to opt in. Voice connects listeners in the same space within 18 metres. Changing rooms stops the microphone. Set `ICE_SERVERS` to a JSON array of `RTCIceServer` objects including your TURN service for clients behind restrictive NATs. `PORT` defaults to 2567. Persist `server/residents.json` across deployments. Online residences are linked to a guest key saved in the player's browser.

## Club Violet music

Place your audio files in `club-music/` at the project root before building. MP3, Ogg, M4A and WAV are supported. Both builds include the tracks. The club cycles through them in filename order and uses the device clock to join the rotation in progress. In solo play, **Add local songs** extends your local rotation. When connected, choosing an audio or video file shares it with everyone in that venue (up to 256 MB per file). Use **Club music** or the theater's **Screen view** to seek, pause, or resume for everyone. A visitor joining later picks up at the room's current position. Club mute is personal.

## Violet Live

**Violet Live** is the outdoor concert directly behind Linden Park. Follow the rear park path through the opening in the crowd barricades or choose Violet Live on the city map. The stage shares Club Violet's playback, with bass-reactive lighting, directional speakers and a low, muffled beat farther down the street. Use **Mute concert** for personal listening control.

Behind Violet Live, a 15-second fireworks show starts two minutes into the city session and repeats every two minutes. Every fifteenth show adds a finale. The concert and club strobe fixtures flash on occasional bass hits and respect the device's reduced-motion setting.

The countdown on the Violet Live stage screen follows India Standard Time (UTC+05:30). At midnight on January 1, the stage runs repeated fireworks finales for four minutes. The performer dances across the stage to the club track.

## Art and assets

Art uses the supplied Kenney City Kit (Suburban) and Building Kit GLBs under CC0. Building Kit pieces also furnish the rooms. The original license files accompany the models in `public/models`. The avatar system is retained from the earlier project.

## Voice on the local Wi-Fi

Local hosting defaults to HTTPS with `npm start`. This starts HTTPS and secure WebSocket signaling on the same port. It uses OpenSSL 3 and creates a private local CA and a server certificate for the Mac's current IPv4 addresses. Restart after the Wi-Fi address changes.

Transfer **only Linden-CA.crt** from `server/.lan-tls/` directly to your own test device. Install it as a trusted CA on each device using this local HTTPS server. On iOS, install the certificate profile and enable full trust under Settings → General → About → Certificate Trust Settings. On Android use the security settings for installing a CA certificate. Keep the private keys on the host. Open the exact HTTPS URL printed in Terminal, connect, select **Enable voice** and grant microphone access.

## Public game link

On a public Docker host, point a DNS hostname at the host and allow incoming TCP ports 80 and 443. In the project directory run `GAME_DOMAIN=play.yourdomain.com docker compose up -d --build` using your actual hostname. Caddy obtains and renews a publicly trusted certificate and proxies game traffic and WebSockets. Players open the HTTPS link, connect under Neighbors, and grant the normal microphone permission. The local CA is only for private LAN testing. Apartment data and Caddy certificates persist in Docker volumes.

For voice across restrictive networks, provide a TURN service via the `ICE_SERVERS` environment variable before starting Compose. It accepts a JSON array of standard WebRTC ICE server objects. Keep the same public hostname when upgrading so browser resident keys continue to work.

## Development and single-file build

```sh
npm ci
npm run dev      # Vite dev server
npm run build    # production build in dist/
python3 scripts/standalone.py   # after the Vite build, regenerates the single-file build
```

`npm start` runs the production server. `npm run start:https` starts it with local HTTPS.

## Not tracked by git

Large media files are ignored so the repository stays light. See `.gitignore`; this includes `public/movies/operation-mole.mp4`, `public/music/visual-uday-mashup-2026.mp3` and `public/music/concert-sub.mp3`. Provide them locally or via your deployment when needed.

## City accounts

Use Node 24.12 or newer. Choose **Create account** once, then sign in with the same username and password. Usernames are case insensitive. Sign out under Neighbors before switching devices.

### Firebase

1. Create a dedicated Firebase project. Enable **Email/Password** in Authentication and create a Firestore database in Native mode. Deploy the included rules with `firebase deploy --only firestore:rules --project YOUR_PROJECT_ID`. The city server uses the Admin SDK to access player records.
2. Set `FIREBASE_PROJECT_ID` and `FIREBASE_WEB_API_KEY` on the city server using the project ID and Web API key from Firebase Project settings. Set `FIREBASE_SERVICE_ACCOUNT_JSON` to the service account JSON in the host's secrets, or use Application Default Credentials such as `GOOGLE_APPLICATION_CREDENTIALS`. Keep these settings on the city server. For Compose, put the settings in an untracked `.env` or inject them via the host.
3. To carry over an existing city, stop the old server, back up its SQLite file, and run the import **before starting the Firebase-backed server or signing up new players**.

   ```sh
   node scripts/migrate-firebase.mjs /path/to/residents.json.sqlite
   ```

   Run it with the same project ID and credentials. The import copies accounts and password hashes, playtime, coins, and drink inventory. It can be rerun after interruption and preserves Firebase profiles that already exist. Keep the old SQLite backup and the separate residents JSON file, which stores apartments.
4. Start or restart the city server. Existing players can use their original usernames and passwords. Set `ADMIN_PASSWORD` to create or rotate the reserved 4k4za login. Use a unique 12–128 character password. Firebase Auth uses an internal address for each username, so players do not need to supply an email address.

Firestore stores playtime, coin balances, and inventory. Playtime counts connected time, including wardrobe and idle time, with checkpoints every five seconds and on disconnect or normal shutdown. Without `FIREBASE_PROJECT_ID`, local development uses the original SQLite database at `server/residents.json.sqlite` or `${RESIDENTS_FILE}.sqlite`.

### Vercel frontend

Deploy the repository as a Vite project with Node 24.x. The included `vercel.json` builds `dist/`. Run a single city server on a persistent host with HTTPS, using the Docker/Caddy setup above or your existing host. The city process holds live world state, active rounds, and voice signaling in memory.

- In Vercel, set `VITE_GAME_ORIGIN` to the HTTPS origin of the city server, such as `https://city.example.com`, and deploy.
- On the city server, set `FRONTEND_ORIGIN` to the exact deployed Vercel origin or custom frontend domain, such as `https://play.example.com`, and restart it. Preview deployments use different origins and need their own matching configuration to connect.
- Test sign-in, the leaderboard, and a coin purchase through the Vercel URL. Keep the residents volume on the city host for apartments. Room uploads also go directly to the city host.

The reserved 4k4za account can broadcast messages, launch fireworks and pause or resume the stage performer and shared club soundtrack. On West End Court, aim at a hoop and adjust Power. 100% uses the distance to the hoop. Each basket earns one coin, enough for one Compa at Market Square.

## TL-204 and Games Arena

Open the city map and pick **Arena train** to reach the platform behind West End Station. Press **E** or tap **Board** while the doors are open. The train waits 30 seconds at each end and runs for 15 seconds through the tunnel. Walk through both coaches with WASD or the joystick. Face a bench and press E to sit, then press E or move to stand. When the doors are open, press E by a doorway or use Get off. Staying aboard takes you back on the next trip. The return service leaves from the same arena platform.

Follow the ramp east, then head to one of the three Guess the Imposter rooms. The arena map labels them by capacity: 4, 7, or 10 seats. Press **E** nearby to join. Unlock the mouse with **L** for menus. Use **Leave game** to stand up. The arena guide expands when clicked.

- Each room needs at least 3 players and runs its own round. Discuss your private words in the game panel for two minutes. Vote within 30 seconds. A tie lets the imposter escape. The reveal lasts 12 seconds.

The existing city server runs the train and all games. Active rounds and passenger positions are temporary. Run `node scripts/rail-test.mjs` for server simulations and `node scripts/rail-assets.mjs` for model and animation checks.

## Phone

Press P or click **Phone**. Choose **Call** and pick an online player anywhere on the server. Only the two participants can send and receive call messages after acceptance. Text passes through the game server and is discarded when the call ends. Use **Enable mic** to speak. Proximity voice pauses during the call and resumes afterward if previously active. Closing the phone keeps the call active. Use **Hang up** to end it.

The camera captures the rendered world without the HUD. Drag the world to frame the shot, select 1× or 2× zoom, then press the shutter to download a watermarked JPEG. The latest 12 shots stay in the phone gallery until reload. No photos are uploaded. Use HTTPS for microphone access and configure ICE_SERVERS with TURN for players behind restrictive networks.

Run `node scripts/phone-test.mjs` to check call acceptance, message isolation and disconnect handling.

## City scooter

On a clear stretch of street, open Phone (P) → Garage → Spawn scooter. Spawning puts you in the driver's seat. Use W/S to accelerate, brake or reverse and A/D to steer. H sounds the horn. Press E to get off and leave the scooter parked. Nearby players can press E to drive an unlocked parked scooter or ride on the back when it is stopped. The owner can lock or unlock it in the Garage. Select Spawn new scooter to replace your previous one. Scooters disappear when their owner disconnects.

Run `node scripts/scooter-test.mjs` for the seat, horn and disconnect checks.

### Restart the Vercel-connected city on a Mac

From the repository, run `./scripts/start-hosted-city.sh`. It uses the existing
`~/.local/share/vangapalagalam/city.env` configuration, starts the local city,
opens a Cloudflare quick tunnel, and publishes the new tunnel address to the
existing Vercel production project. It requires Node, installed npm dependencies,
Cloudflared, and an authenticated Vercel CLI session.

Keep the terminal and Mac awake while players are online. After a shutdown,
run the same command again. The frontend remains on Vercel when the Mac is off,
but multiplayer needs the local server. Stop the script with Control-C.
