/// <reference types="vite/client" />

declare const __DISABLE_CONCERT_YOUTUBE__: boolean;

interface Window {
  LINDEN?: {
    catalog: Record<string, Record<string, string>>;
    files: Record<string, string>;
  };
}

declare module 'three';
declare module 'three/addons/*';
