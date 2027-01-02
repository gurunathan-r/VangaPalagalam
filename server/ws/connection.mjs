import {WebSocketServer} from 'ws';
import {randomUUID,createHash} from 'node:crypto';
import {canAttemptCitySignIn} from '../../shared/city-launch.mjs';
import {send,safe} from '../safe.mjs';

const RESUME_TTL_MS=60000;
const LOGIN_MAX_FAILURES=8;
const LOGIN_LOCK_MS=180000;
const CLOSE_WAIT_MS=2000;

function clientIp(req){
 const forwarded=req.headers['cf-connecting-ip']??req.headers['x-forwarded-for'];
 if(typeof forwarded==='string'){
  const first=forwarded.split(',')[0].trim();
  if(first)return first.slice(0,64);
 }
 return (req.socket?.remoteAddress||'unknown').slice(0,64);
}

function waitSocketClose(socket){
 if(socket.readyState===3)return Promise.resolve();
 return new Promise(resolve=>{
  const timer=setTimeout(resolve,CLOSE_WAIT_MS);
  socket.once('close',()=>{clearTimeout(timer);resolve()});
 });
}

export function connections({server,config,residents,homes,users,show,playtime,stock,kct,handlers,fleet,phone,rail,paintball,arena,hugs,lifecycle}){
 const sockets=new WebSocketServer({server,path:'/live',maxPayload:16384});
 const ipCounts=new Map();
 const authFailures=new Map();
 const suspended=new Map();
 let concertEpoch=0;

 function isLocked(key,now){
  const entry=authFailures.get(key);
  if(!entry)return false;
  if(entry.until&&entry.until>now)return true;
  if(entry.until&&entry.until<=now)authFailures.delete(key);
  return false;
 }
 function recordFailure(key,now){
  if(authFailures.size>2000){
   for(const [k,v] of authFailures)if((v.until||v.last+LOGIN_LOCK_MS)<=now)authFailures.delete(k);
  }
  const entry=authFailures.get(key)??{count:0,until:0,last:now};
  entry.count++;entry.last=now;
  if(entry.count>=LOGIN_MAX_FAILURES)entry.until=now+LOGIN_LOCK_MS;
  authFailures.set(key,entry);
 }
 function clearFailures(ipKey,nickKey){
  authFailures.delete(ipKey);
  if(nickKey)authFailures.delete(nickKey);
 }
 function dropSuspendedForAccount(identity){
  for(const [token,entry] of suspended){
   if(entry.identity===identity){
    clearTimeout(entry.timer);
    suspended.delete(token);
   }
  }
 }

 sockets.on('connection',(socket,req)=>{
  if(residents.size>=config.maxPlayers||sockets.clients.size-residents.size>48){socket.close(1013);return}
  const origin=req.headers.origin;
  if(origin&&origin!==config.frontendOrigin&&!['http://','https://'].some(scheme=>origin===scheme+req.headers.host)){
   socket.close(1008);return
  }
  const ip=clientIp(req);
  const ipCount=(ipCounts.get(ip)??0)+1;
  if(ipCount>config.maxPerIp){socket.close(1013);return}
  ipCounts.set(ip,ipCount);

  let alive=true;
  socket.on('pong',()=>{alive=true});
  const id=randomUUID();
  const p={id,item:'hand',nick:'Resident',space:'street',x:0,z:0,yaw:0,style:{},action:'Stand',voice:false,speaking:false};
  const conn={
   id,p,socket,identity:'',resumeToken:'',pending:false,retry:0,inventory:undefined,pendingStock:0,
   lastBat:0,lastShot:0,lastChat:0,lastTick:0,budget:0,windowStart:0,
   lastCoffee:0,lastOrder:0,lastBuy:0,lastCompa:0,lastPapers:0,lastBoard:0,lastConfession:0
  };
  const authTimeout=setTimeout(()=>{if(!conn.identity)socket.terminate()},30000);
  const heartbeat=setInterval(()=>{
   if(!alive)return socket.terminate();
   alive=false;socket.ping()
  },15000);
  socket.on('error',()=>{});
  socket.on('close',safe('close',(code)=>{
   clearInterval(heartbeat);clearTimeout(authTimeout);
   const remaining=(ipCounts.get(ip)??1)-1;
   if(remaining<=0)ipCounts.delete(ip);else ipCounts.set(ip,remaining);
   const resident=residents.get(id);
   fleet.disconnect(p);phone.leave(id);paintball.leave(p);rail.leave(p);
   playtime.checkpoint(resident);void playtime.savePlaytime();
   if(hugs.invites.has(id))hugs.clear(hugs.invites.get(id),'Hug request ended.');
   residents.delete(id);
   if(arena.remove(id))arena.finishArena();
   if(conn.identity&&conn.resumeToken&&code!==4001&&!lifecycle.shuttingDown&&!resident?.replaced){
    dropSuspendedForAccount(conn.identity);
    const savedSpace=p.space==='arena'||p.space==='paintball'||p.space==='ride'?'street':p.space;
    const saved={
     identity:conn.identity,
     nick:p.nick,
     admin:!!p.admin,
     space:savedSpace,
     x:savedSpace==='street'?p.x:0,
     z:savedSpace==='street'?p.z:0,
     yaw:p.yaw,
     floorY:p.floorY,
     item:p.item==='bat'&&savedSpace!=='street'?'hand':p.item,
     action:p.action==='Sit'?'Stand':p.action,
     style:{...p.style},
     color:resident?.color??0,
     building:resident?.building,
     uploadKey:resident?.uploadKey||randomUUID(),
     inventory:conn.inventory?{...conn.inventory}:undefined,
     quiet:!!resident?.quiet
    };
    saved.timer=setTimeout(()=>suspended.delete(conn.resumeToken),RESUME_TTL_MS);
    saved.timer.unref?.();
    suspended.set(conn.resumeToken,saved);
   }
  }));

  function admitSession(name,identity,role,options={}){
   clearTimeout(authTimeout);
   conn.identity=identity;
   conn.resumeToken=randomUUID();
   p.nick=name;p.admin=role==='admin';
   if(options.restored){
    Object.assign(p,{
     space:options.restored.space,
     x:options.restored.x,
     z:options.restored.z,
     yaw:options.restored.yaw,
     floorY:options.restored.floorY,
     item:options.restored.item,
     action:options.restored.action,
     style:{...options.restored.style}
    });
    conn.inventory=options.restored.inventory??conn.inventory;
   }
   let color=options.restored?.color;
   const colors=new Set(Array.from(residents.values(),r=>r.color));
   if(color==null||colors.has(color)){color=0;while(colors.has(color))color++}
   if(!residents.size)concertEpoch=Date.now();
   const uploadKey=options.restored?.uploadKey||randomUUID();
   residents.set(id,{
    start:performance.now(),uploadKey,socket,p,color,
    building:homes[identity]?.building??options.restored?.building,
    quiet:!!options.restored?.quiet
   });
   send(socket,'welcome',{
    time:Date.now(),kct:kct.snapshot(),show,admin:p.admin,stock:conn.inventory,concertEpoch,uploadKey,id,color,
    home:homes[identity]||null,ice:config.iceServers,resumeToken:conn.resumeToken,resumed:!!options.restored
   });
   playtime.streetBoard(socket);
  }

  socket.on('message',safe('message',async raw=>{
   if(lifecycle.shuttingDown)return;
   let event;try{event=JSON.parse(raw)}catch{return}if(!event||typeof event!=='object')return;
   const now=Date.now();
   if(now-conn.windowStart>1000){conn.budget=0;conn.windowStart=now}
   if(++conn.budget>60)return;
   const {type,data}=event;

   if(type==='resume'&&!conn.identity&&!conn.pending){
    const token=typeof data?.token==='string'?data.token:'';
    const saved=token?suspended.get(token):null;
    if(!saved){
     return send(socket,'denied','Session expired. Sign in again.');
    }
    clearTimeout(saved.timer);
    suspended.delete(token);
    if([...residents.values()].some(r=>r.p.nick===saved.nick)){
     return send(socket,'denied','Session is active elsewhere. Sign in again.');
    }
    admitSession(saved.nick,saved.identity,saved.admin?'admin':'player',{restored:saved});
    return;
   }

   if(type==='join'&&!conn.identity&&!conn.pending&&now>=conn.retry){
    if(!canAttemptCitySignIn(now,data?.nick,data?.register)){
     conn.retry=now+1500;
     return send(socket,'denied','The city opens at 10:00 PM IST on 31 December.');
    }
    const ipKey='ip:'+ip;
    const nickKey=typeof data?.nick==='string'?'nick:'+data.nick.toLowerCase():'';
    if(isLocked(ipKey,now)||(nickKey&&isLocked(nickKey,now))){
     conn.retry=now+1500;
     return send(socket,'denied','Too many sign-in attempts. Wait a few minutes and try again.');
    }
    conn.pending=true;conn.retry=now+1500;
    let name,role='player';
    try{
     name=await users.login(data??{});
     if(name){
      await stock.stockWrites.get(name);
      conn.inventory=await users.stock.get(name);
      role=await users.role(name);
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
     recordFailure(ipKey,now);
     if(nickKey)recordFailure(nickKey,now);
     const hint=data?.register===true?'Choose an unused username and a password of at least 8 characters.':'Check your username and password, or choose an unused username when creating an account.';
     send(socket,'denied',hint);return
    }
    clearFailures(ipKey,nickKey);
    const identity=createHash('sha256').update('account:'+name.toLowerCase()).digest('hex');
    dropSuspendedForAccount(identity);
    const previous=[...residents.values()].find(r=>r.p.nick===name);
    if(previous){
     previous.replaced=true;
     const closed=waitSocketClose(previous.socket);
     previous.socket.terminate();
     await closed;
     if(socket.readyState!==1||lifecycle.shuttingDown)return;
     if([...residents.values()].some(r=>r.p.nick===name)){
      send(socket,'denied','Another sign-in just completed. Try again.');return
     }
    }
    if(residents.size>=config.maxPlayers){
     send(socket,'denied','The city is full right now. Try again shortly.');return
    }
    admitSession(name,identity,role);
    return
   }
   if(!conn.identity)return;
   await handlers.handle(conn,type,data,now);
  }));
 });
 function cleanup(){
  for(const entry of suspended.values())clearTimeout(entry.timer);
  suspended.clear();
  for(const client of sockets.clients)client.close(1001,'Server restarting');
 }
 return Object.assign(sockets,{cleanup})
}
