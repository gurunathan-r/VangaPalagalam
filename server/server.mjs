import express from 'express';
import {createServer} from 'node:http';
import {Room,Server} from 'colyseus';
import {WebSocketTransport} from '@colyseus/ws-transport';
import {build} from 'esbuild';
import {appendFileSync,readFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url));
const filtered=s=>String(s??'').replace(/\b(fuck\w*|shit\w*|bitch\w*|asshole\w*)\b/gi,'•••').replace(/[\x00-\x1f]/g,' ').trim();
const banned=id=>existsSync(dir+'bans.txt')&&readFileSync(dir+'bans.txt','utf8').split(/\s+/).includes(id);
const actions=['Stand','Wave','Dance','Clap','Laugh','Sit','Point'];
class Campus extends Room{
 onCreate(){
 this.maxClients=36;this.players=new Map();
 this.onMessage('move',(c,m)=>{const p=this.players.get(c.sessionId);if(!p||!m||Date.now()-p.lastMove<75)return;p.lastMove=Date.now();
 if(![m.x,m.z,m.yaw].every(v=>Number.isFinite(v)&&Math.abs(v)<10000))return;
 Object.assign(p.body,{x:m.x,z:m.z,yaw:m.yaw,space:String(m.space).slice(0,100),action:actions.includes(m.action)?m.action:'Stand'});
 for(const [k,max] of Object.entries({body:2,head:5,glasses:5,hair:5,skin:5,shirt:5,pants:5,shoes:5}))if(Number.isInteger(m.style?.[k])&&m.style[k]>=0&&m.style[k]<max)p.body.style[k]=m.style[k];
 if(/temple/i.test(p.body.space)&&p.body.action==='Dance')p.body.action='Stand';
 });
 this.onMessage('chat',(c,m)=>{const p=this.players.get(c.sessionId);if(!p||!m||typeof m.text!=='string')return;if(Date.now()-p.lastChat<1200)return c.send('notice','Please wait before sending again.');p.lastChat=Date.now();const text=filtered(m.text.slice(0,160));if(!text)return;
 for(const recipient of this.clients){const other=this.players.get(recipient.sessionId);if(!other||other.blocked.has(c.sessionId)||p.blocked.has(recipient.sessionId)||other.muted.has(c.sessionId))continue;
 const near=p.body.space===other.body.space&&Math.hypot(other.body.x-p.body.x,other.body.z-p.body.z)<(m.scope==='Table'?3:30);
 if(m.scope==='Campus'||(near&&(m.scope!=='Table'||/kore|campus-dining/i.test(p.body.space))))recipient.send('chat',{id:c.sessionId,nick:p.body.nick,text})}
 });
 for(const op of ['mute','block','report'])this.onMessage(op,(c,id)=>{const p=this.players.get(c.sessionId),target=this.players.get(id);if(!p||!target||p===target)return;
 if(op==='mute')p.muted.add(id);else if(op==='block')p.blocked.add(id);else if(Date.now()-p.lastReport>10000){p.lastReport=Date.now();appendFileSync(dir+'reports.jsonl',JSON.stringify({date:new Date(),reporter:p.identity,target:target.identity,nickname:target.body.nick})+'\n')}
 });
 this.setSimulationInterval(()=>this.broadcast('players',[...this.players.values()].map(p=>p.body)),150);
 this.clock.setInterval(()=>{for(const c of this.clients)if(banned(this.players.get(c.sessionId)?.identity))c.leave(4003)},5000)
 }
 onAuth(c,options,req){const address=req.socket?.remoteAddress||req.connection?.remoteAddress;if(!address)return false;const identity=createHash('sha256').update(address).digest('hex');return banned(identity)?false:{identity}}
 onJoin(c,o,auth){this.players.set(c.sessionId,{identity:auth.identity,body:{id:c.sessionId,nick:filtered(String(o.nick||'Visitor').slice(0,20))||'Visitor',style:{},space:'outdoors',x:0,z:0,yaw:0,action:'Stand'},muted:new Set(),blocked:new Set(),lastMove:0,lastChat:0,lastReport:0})}
 onLeave(c){this.players.delete(c.sessionId)}
}
const app=express();
const sdk=await build({stdin:{contents:"export {Client} from 'colyseus.js'",resolveDir:dir},bundle:true,format:'esm',platform:'browser',write:false,minify:true});
app.get('/network/client.js',(_,res)=>res.type('js').send(sdk.outputFiles[0].text));
app.use(express.static(dir+'../dist'));
const server=createServer(app);
const game=new Server({transport:new WebSocketTransport({server,maxPayload:8192})});game.define('campus',Campus);
await game.listen(Number(process.env.PORT||2567));
