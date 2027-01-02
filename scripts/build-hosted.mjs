import { build } from 'vite';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const output = process.argv[2];
if (!output) throw new Error('Pass the path to the Vercel output directory');
const outDir = join(output, 'static');
const stubPath = fileURLToPath(new URL('../src/audio/concert-youtube.stub.ts', import.meta.url));

await build({
  publicDir: false,
  define: { __DISABLE_CONCERT_YOUTUBE__: 'true' },
  resolve: {
    alias: [
      { find: /^(?:\.\.?\/)*concert-youtube(?:\.ts)?$/, replacement: stubPath },
    ],
  },
  build: { outDir, emptyOutDir: true },
});

const assetsDir = join(outDir, 'assets');
if (existsSync(assetsDir)) {
  for (const name of readdirSync(assetsDir)) {
    if (!name.endsWith('.js')) continue;
    const code = readFileSync(join(assetsDir, name), 'utf8');
    if (/ConcertYouTube|concert-video|JNl1_hRwpXE/.test(code)) {
      throw new Error(`Hosted bundle ${name} still contains the concert YouTube player`);
    }
  }
}

const assets = new Set(execFileSync('git', ['ls-files', '-z', 'public']).toString().split('\0').filter(Boolean));
assets.add('public/phone/game_phone.glb');
for (const file of assets) {
  if (!existsSync(file) || /^public\/(music|movies)\//.test(file)) continue;
  const target = join(outDir, file.slice('public/'.length));
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(file, target);
}

const index = join(outDir, 'index.html');
writeFileSync(
  index,
  readFileSync(index, 'utf8').replace(
    '<head>',
    `<head>\n<script>if(location.hostname.startsWith('vangapalagalam-')&&location.hostname.endsWith('-gurunathan-rs-projects.vercel.app'))location.replace('https://vangapalagalam.vercel.app/')</script>`
  )
);
writeFileSync(join(output, 'config.json'), JSON.stringify({ version: 3, routes: [{ handle: 'filesystem' }] }));
