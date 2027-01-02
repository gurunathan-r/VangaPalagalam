import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { lanTls } from './server/lan-tls.mjs';
import { Agent } from 'node:https';

export default defineConfig(({ command }) => {
  const base = {
    define: { __DISABLE_CONCERT_YOUTUBE__: false },
  };
  if (command !== 'serve') return base;
  const https = lanTls();
  const agent = new Agent({
    ca: readFileSync(new URL('./server/.lan-tls/Linden-CA.crt', import.meta.url)),
  });
  return {
    ...base,
    server: {
      https,
      fs: {
        deny: [
          '.env',
          '.env.*',
          '*.{crt,pem}',
          '**/.git/**',
          '**/*.sqlite*',
          '**/server/**',
        ],
      },
      proxy: {
        '/room-media': { target: 'https://127.0.0.1:2567', agent },
        '/live': { target: 'https://127.0.0.1:2567', ws: true, agent },
      },
    },
  };
});
