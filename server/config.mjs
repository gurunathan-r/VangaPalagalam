import {fileURLToPath} from 'node:url';

export const distRoot=fileURLToPath(new URL('../dist/',import.meta.url));

function parseIceServers(raw){
 if(!raw)return [{urls:'stun:stun.l.google.com:19302'}];
 try{
  return JSON.parse(raw)
 }catch(error){
  throw new Error('ICE_SERVERS must be valid JSON: '+error.message)
 }
}

function parseFrontendOrigin(raw){
 if(!raw)return null;
 try{
  return new URL(raw).origin
 }catch(error){
  throw new Error('FRONTEND_ORIGIN must be a valid URL: '+error.message)
 }
}

export const config={
 distRoot,
 port:Number(process.env.PORT||2567),
 host:process.env.HOST||'0.0.0.0',
 homesDbPath:process.env.RESIDENTS_FILE||fileURLToPath(new URL('./residents.json',import.meta.url)),
 frontendOrigin:parseFrontendOrigin(process.env.FRONTEND_ORIGIN),
 backendOnly:process.env.CITY_BACKEND_ONLY==='1',
 firebaseProjectId:process.env.FIREBASE_PROJECT_ID||'',
 iceServers:parseIceServers(process.env.ICE_SERVERS),
 maxPlayers:Math.max(1,Number(process.env.MAX_PLAYERS)||120),
 maxPerIp:Math.max(1,Number(process.env.MAX_PER_IP)||12),
 secure:!process.argv.includes('--http')
};
