import {WebSocketServer} from 'ws';
import {randomUUID,createHash} from 'node:crypto';
import {canAttemptCitySignIn} from '../../shared/city-launch.mjs';
import {send,safe} from '../safe.mjs';

export function connections({server,config,residents,homes,users,show,playtime,stock,kct,handlers,fleet,phone,rail,paintball,arena,hugs,lifecycle}){
 const sockets=new WebSocketServer({server,path:'/live',maxPayload:16384});
 let concertEpoch=0;
 sockets.on('connection',(socket,req)=>{
  if(sockets.clients.size-residents.size>48){socket.close(1013);return}
  const origin=req.headers.origin;
  if(origin&&origin!==config.frontendOrigin&&!['http://','https://'].some(scheme=>origin===scheme+req.headers.host)){
   socket.close(1008);return
  }
  let alive=true;
  socket.on('pong',()=>{alive=true});
  const id=randomUUID();
  const p={id,item:'hand',nick:'Resident',space:'street',x:0,z:0,yaw:0,style:{},action:'Stand',voice:false,speaking:false};
  const conn={
   id,p,socket,identity:'',pending:false,retry:0,inventory:undefined,pendingStock:0,
   lastBat:0,lastShot:0,lastChat:0,lastTick:0,budget:0,windowStart:0,
   lastCoffee:0,lastOrder:0,lastPapers:0,lastBoard:0,lastConfession:0
  };
  const authTimeout=setTimeout(()=>{if(!conn.identity)socket.terminate()},30000);
  const heartbeat=setInterval(()=>{
   if(!alive)return socket.terminate();
   alive=false;socket.ping()
  },15000);
  socket.on('error',()=>{});
  socket.on('close',safe('close',()=>{
   clearInterval(heartbeat);clearTimeout(authTimeout);
   fleet.disconnect(p);phone.leave(id);paintball.leave(p);rail.leave(p);
   playtime.checkpoint(residents.get(id));void playtime.savePlaytime();
   if(hugs.invites.has(id))hugs.clear(hugs.invites.get(id),'Hug request ended.');
   residents.delete(id);
   if(arena.remove(id))arena.finishArena();
  }));
  socket.on('message',safe('message',async raw=>{
   if(lifecycle.shuttingDown)return;
   let event;try{event=JSON.parse(raw)}catch{return}if(!event||typeof event!=='object')return;
   const now=Date.now();
   if(now-conn.windowStart>1000){conn.budget=0;conn.windowStart=now}
   if(++conn.budget>60)return;
   const {type,data}=event;
   if(type==='join'&&!conn.identity&&!conn.pending&&now>=conn.retry){
    if(!canAttemptCitySignIn(now,data?.nick,data?.register)){
     conn.retry=now+1500;
     return send(socket,'denied','The city opens at 10:00 PM IST on 31 December.');
    }
    conn.pending=true;conn.retry=now+1500;
    let name;
    try{
     name=await users.login(data??{});
     if(name){
      await stock.stockWrites.get(name);
      conn.inventory=await users.stock.get(name);
     }
    }catch(error){
     console.error('Could not sign in:',error.code??error.message);
     conn.pending=false;
     const retryMessage=error.code==='city/auth-busy'
      ?'Several players are signing in. Try again in a few seconds.'
      :error.code==='city/auth-throttled'
       ?'Too many sign-in attempts. Wait a few minutes and try again.'
       :'Accounts are temporarily unavailable. Try again.';
     send(socket,'denied',retryMessage);
     return;
    }
    conn.pending=false;
    if(socket.readyState!==1||lifecycle.shuttingDown)return;
    if(name&&!canAttemptCitySignIn(now,name,false)){
     return send(socket,'denied','The city opens at 10:00 PM IST on 31 December.');
    }
    if(!name){
     send(socket,'denied','Check your username and password, or choose an unused username when creating an account.');return
    }
    const previous=[...residents.values()].find(r=>r.p.nick===name);
    if(previous){
     // Credentials were verified above. Retire the old session before admitting the new one.
     const closed=new Promise(resolve=>previous.socket.once('close',resolve));
     previous.socket.terminate();
     await closed;
     if(socket.readyState!==1||lifecycle.shuttingDown)return;
     if([...residents.values()].some(r=>r.p.nick===name)){
      send(socket,'denied','Another sign-in just completed. Try again.');return
     }
    }
    clearTimeout(authTimeout);
    conn.identity=createHash('sha256').update('account:'+name.toLowerCase()).digest('hex');
    p.nick=name;p.admin=name==='4k4za';
    const colors=new Set(Array.from(residents.values(),r=>r.color));let color=0;while(colors.has(color))color++;
    if(!residents.size)concertEpoch=Date.now();
    const uploadKey=randomUUID();
    residents.set(id,{start:performance.now(),uploadKey,socket,p,color,building:homes[conn.identity]?.building});
    send(socket,'welcome',{
     time:Date.now(),kct:kct.snapshot(),show,admin:p.admin,stock:conn.inventory,concertEpoch,uploadKey,id,color,
     home:homes[conn.identity]||null,ice:config.iceServers
    });
    playtime.streetBoard(socket);
    return
   }
   if(!conn.identity)return;
   await handlers.handle(conn,type,data,now);
  }));
 });
 return sockets
}
