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

- **Compa stall** at Market Square sells cold cola for two game coins. You start with ten coins and earn two for each basket you score.
- **Bat Arena**: join a queue on the pad outside the arena, then swing the bat at other players. Bats work outdoors only.
- **Apartment**: claim a private apartment inside either residence lobby. A solo apartment key stays in this browser. Online residences are separate and saved on the server.
- **City passport** gives you three activities each local calendar day. Open it to see the stops and travel to their entrances. Complete all three to collect the featured venue's postcard. The route rotates through seven postcards over the week. Stamps and postcards are saved in this browser and work in solo play.

## Movie theater

The theater plays a default film, **operation-mole.mp4**, streamed from `public/movies/`. Pick up popcorn at the counter (7 bites, refillable) and use **Screen view** to watch or control playback. A YouTube link can be loaded from the theater controls. When connected, choosing a source shares it with everyone in the theater (up to 256 MB per file); later visitors join at the room's current position. The theater's playback is shared like Club Violet's.

## Multiplayer

Multiplayer uses Node 22.12+, WebSockets and WebRTC. Run `npm ci`, `npm run build` and `npm start`, then open https://localhost:2567 and use Neighbors → Connect. Other players join the same server. Host behind HTTPS with WebSocket upgrades for microphone access on phones. Use **Enable voice** to opt in. Voice connects listeners in the same space within 18 metres. Changing rooms stops the microphone. Set `ICE_SERVERS` to a JSON array of `RTCIceServer` objects including your TURN service for clients behind restrictive NATs. `PORT` defaults to 2567. Persist `server/residents.json` across deployments. Online residences are linked to a guest key saved in the player's browser.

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

Large media files are ignored so the repository stays light. See `.gitignore`; this includes `public/movies/operation-mole.mp4` and `public/music/concert-sub.mp3`. Provide them locally or via your deployment when needed.
