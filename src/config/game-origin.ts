// Empty for same-origin hosting and Vite's local proxy.
export const gameOrigin=(import.meta.env.VITE_GAME_ORIGIN as string|undefined)?.replace(/\/+$/,'')??'';
export const gameUrl=(path:string)=>gameOrigin+path;
