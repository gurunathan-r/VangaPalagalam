import {defineConfig} from 'vite';
import {readFileSync} from 'node:fs';
import {lanTls} from './server/lan-tls.mjs';
import {Agent} from 'node:https';

export default defineConfig(({command})=>{
 if(command!=='serve')return {};
 const https=lanTls();
 const agent=new Agent({ca:readFileSync(new URL('./server/.lan-tls/Linden-CA.crt',import.meta.url))});
 return {server:{https,fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/*.sqlite*','**/server/residents.json*','**/server/*accounts.mjs','**/server/confessions.mjs','**/server/.lan-tls/**']},proxy:{'/room-media':{target:'https://127.0.0.1:2567',agent},'/live':{target:'https://127.0.0.1:2567',ws:true,agent}}}};
});
