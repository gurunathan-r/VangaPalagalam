VangaPalagalam: stability and availability fixes

Verdict: keep Three.js + Vite + Node/WebSockets. The instability comes from hosting, missing error handling, the reload-on-disconnect client, and voice without TURN. The code snippets are sketches to adapt, since I did not see every variable name in your files.

Fix 1: Host the server on an always-on machine with a fixed domain

Problem. Your Mac script depends on an account-less Cloudflare quick tunnel, and a changed hostname means rebuilding the frontend with the new URL baked in. The README itself admits the game stops when the Mac is off, even though the Vercel frontend stays up. raw.githubusercontent.com raw.githubusercontent.com

Do this.

Rent a small Linux VPS and buy a domain (for example game.yourdomain.in).
Point DNS at the VPS and run your existing setup: GAME_DOMAIN=game.yourdomain.in docker compose up -d --build.
Set VITE_GAME_ORIGIN on Vercel once, and FRONTEND_ORIGIN on the server once.
Add a healthcheck to the game service (adjust the path to your health route):
yaml
healthcheck:
  test: ["CMD", "node", "-e", "fetch('http://127.0.0.1:2567/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
  interval: 15s
  timeout: 5s
  retries: 3
Add a free uptime monitor that pings the health URL and alerts you.

If you must stay on the Mac for now: use a named tunnel so the hostname never changes.

bash
cloudflared tunnel create city
cloudflared tunnel route dns city game.yourdomain.in
cloudflared tunnel run city
Fix 2: Make the server survive errors

Problem. city.mjs has no uncaughtException or unhandledRejection handler, its async message handler contains many unguarded awaits, and interval callbacks lack try/catch. One bad message can disconnect everyone. raw.githubusercontent.com

Do this.

js
const safe = (name, fn) => (...args) => {
  try {
    const r = fn(...args);
    if (r?.catch) r.catch(e => console.error(name, e));
  } catch (e) { console.error(name, e); }
};

setInterval(safe('people', tickPeople), 100);      // wrap every interval
socket.on('message', safe('message', onMessage));  // wrap the handler

process.on('unhandledRejection', e => console.error('unhandledRejection', e));
process.on('uncaughtException', e => {
  console.error('uncaughtException', e);
  flushStateThenExit(1); // reuse your SIGTERM flush; Docker restarts the container
});

Also:

Parse ICE_SERVERS once at startup and exit with a clear message if it is invalid. Today it is parsed inside the welcome path, where bad config throws mid-handshake. raw.githubusercontent.com
Guard the startup read of residents.json and fall back to the .tmp copy or an empty object.
Move apartments into the same database as accounts so one file rewrite is not a single point of failure.
Fix 3: Reconnect instead of reloading the page

Problem. Once a player has joined, any socket close triggers a page reload with no explanation. raw.githubusercontent.com

Do this.

Server: issue a random session token at join. On disconnect, keep the player's state for 60 seconds before removing it. A join with a valid token resumes that state.
Client:
ts
let attempt = 0;
function reconnect() {
  showOverlay('Reconnecting…');
  const delay = Math.min(15000, 500 * 2 ** attempt++) + Math.random() * 300;
  setTimeout(() => connect({ resume: sessionToken }), delay);
}
// on open: attempt = 0; hideOverlay();
// after ~8 failed attempts: show "Server is offline" with a Retry button
Queue or reject messages while disconnected. Currently send() drops them silently. raw.githubusercontent.com
Add a .catch to the initWorld load so a failed asset shows an error and a retry button, not a stuck loading screen.
Fix 4: Make voice work on real networks

Problem. Voice is a mesh with one peer connection per allowed player. Compose ships no TURN service. Without TURN, voice fails on many campus and mobile networks. raw.githubusercontent.com raw.githubusercontent.com

Do this.

Add TURN. Run coturn on the VPS or use a hosted TURN provider, then set:
ICE_SERVERS=[{"urls":"stun:stun.l.google.com:19302"},{"urls":"turn:turn.yourdomain.in:3478","username":"<user>","credential":"<pass>"}]

Use coturn's time-limited credentials (use-auth-secret), since these values are sent to every client.
2. Cap peers: connect only to the nearest 6–8 players in range.
3. Replace the offer handling with the "perfect negotiation" pattern (polite/impolite peer chosen by comparing player ids). Right now an incoming offer unconditionally drops any existing connection to that peer. raw.githubusercontent.com
4. Wrap getUserMedia in try/catch and show "Microphone blocked: you can still listen."
5. Longer term, if you want 10+ people talking in one spot, move voice to an SFU such as LiveKit. This is the one technology swap worth considering.

Fix 5: Faster loading and wider device support

Problem. The repo holds a 22.6 MB HTML export, a 23 MB MP3, a 9 MB GLB, roughly 2 MB per avatar model, and a committed dist/.

Do this.

Compress models:
bash
npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress webp

Then enable decoding: loader.setMeshoptDecoder(MeshoptDecoder) from three/addons/libs/meshopt_decoder.module.js.

Re-encode music: ffmpeg -i in.mp3 -b:a 128k out.mp3. Stream it; do not preload.
Lazy-load the concert, arena, train and campus building only when the player approaches.
Remove dist/, vanga Palaguvom.html, Linden City.html and KCT Campus Walk.html from git and add them to .gitignore.
Handle webglcontextlost (call preventDefault(), pause) and webglcontextrestored (resume). The main renderer has neither today.
Add a Low / Medium / High quality setting on top of your automatic render scaling.
Do not block play on fullscreen. Treat it as optional, because not every mobile browser grants it.
Fix 6: Security before opening to everyone
Issue	Fix
Admin is granted by a hard-coded username check	Store a role on the account (or a Firebase custom claim) and check that
Upload size is checked only against the declared Content-Length	Count bytes in the stream and abort past the limit
A missing X-Upload-Key header could match a resident with no key	Reject empty or missing keys before the lookup
No per-account login attempt limit	Track failures per account and per IP; lock for a few minutes after 5–10 failures
Minimum password length is 6	Raise to 8 or more
Score and purchase updates lack server-side sanity checks	Compute rewards and prices on the server; never trust client amounts
WebSocket connections with no Origin header are accepted	Decide deliberately; at minimum apply per-IP connection limits
Chat filter masks only three words	Add report and mute, and an admin kick/ban that persists

Byte counter sketch:

js
import { Transform } from 'node:stream';
const limiter = (max) => {
  let seen = 0;
  return new Transform({
    transform(chunk, _enc, cb) {
      seen += chunk.length;
      cb(seen > max ? new Error('too large') : null, chunk);
    }
  });
};
await pipeline(req, limiter(declaredSize), createWriteStream(path));
Fix 7: Network scaling (after fixes 1–4)
Add a total player cap and close extra connections with code 1013. The only visible cap covers unauthenticated sockets. raw.githubusercontent.com
Serialize each broadcast once per space or group, then send the same string to every recipient.
Slow the map broadcast to about once a second and send only changed dots. At present every dot goes to every player each 300 ms. raw.githubusercontent.com
Later, if you pass roughly 100 concurrent players: binary messages and delta updates. A room framework such as Colyseus becomes worth it only if you need several server processes.
Fix 8: Project structure and hygiene
Move client code into src/ and split the 74 KB main.ts into modules (network, input, UI, world).
Create one shared file of message types used by both client and server.
Add a tsconfig.json (I saw none in the file list) and remove any at the network boundary.
Install ws from the npm registry in place of the vendored tarball.
Add a root LICENSE. Without one, others cannot legally reuse or contribute.
Add "test": "node scripts/accounts-test.mjs && node scripts/rail-test.mjs && ..." to package.json.
Add CI at .github/workflows/ci.yml:
yaml
name: ci
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 24 }
      - run: npm ci
      - run: npx tsc --noEmit
      - run: npm test
      - run: npm run build
Order of work
[ ] Fix 1: VPS, domain, uptime monitor (compose.yaml healthcheck done)
[x] Fix 2: error wrappers, process handlers, ICE_SERVERS startup check, homes DB migration
[x] Fix 3: reconnect with session resume & initWorld retry
[ ] Fix 4: TURN/coturn deployment (peer cap, perfect negotiation, getUserMedia handling done)
[x] Fix 6: upload limiter/key guard, login lockout, password min 8 on register, account role, stall checks (persistent bans & strict Origin rejection optional)
[ ] Fix 5: asset compression, lazy loading, quality toggle (context loss & non-blocking fullscreen done)
[ ] Fix 8: root LICENSE (src/, tsconfig, @types/three, protocol.d.ts, npm ws, npm test, CI done)
[ ] Fix 7: scaling work, only when player counts demand it (player cap, pre-serialized & dirty-checked broadcasts done)
