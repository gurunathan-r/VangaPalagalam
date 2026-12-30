import {paintballMatch} from './rail/paintball.mjs';
import {railBlocked,trainBody,insideTrain} from './rail/geometry.mjs';
import {scooters} from './scooter.mjs';
import {phones} from './phone.mjs';
import {exterior,timetable,cityStop,inCar} from './rail/route.mjs';
import {railService} from './rail/service.mjs';
import {arenaExit,insideArenaPad} from './arena-site.mjs';
import {northernLimit} from './concert-site.mjs';
import {createServer} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {lanAddresses,lanTls} from './lan-tls.mjs';
import {WebSocketServer} from 'ws';
import {randomUUID,createHash} from 'node:crypto';
import {createReadStream,existsSync,statSync,readFileSync,writeFileSync,renameSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../dist/',import.meta.url)),db=process.env.RESIDENTS_FILE||fileURLToPath(new URL('./residents.json',import.meta.url));
const homes=existsSync(db)?JSON.parse(readFileSync(db,'utf8')):{};
import {accounts} from './accounts.mjs';
const users=accounts(db+'.sqlite');
const show={...defaults};
import {defaults,updateShow} from './show.mjs';
function checkpoint(r){
 if(!r)return;
 const now=performance.now();
 users.save.run(Math.round(now-r.start),r.p.nick);r.start=now
}
function flush(){for(const r of residents.values())checkpoint(r)}
setInterval(flush,5000).unref();
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{flush();process.exit()});
const residents=new Map();
function streetBoard(socket){
 const top=users.board.all().slice(0,5);
 if(socket)send(socket,'street-board',top);
 else for(const r of residents.values())send(r.socket,'street-board',top)
}
setInterval(()=>{if(residents.size)streetBoard()},15000).unref();
let concertEpoch=0;
import {stagePlayback,joinMedia,changeMedia,mediaRequest} from './room-media.mjs';
let arenaRound=null,arenaDeadline=0;
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.png':'image/png','.wav':'audio/wav','.mp3':'audio/mpeg','.mp4':'video/mp4'};
const handler=(req,res)=>{
 if(req.url.startsWith('/room-media')){void mediaRequest(req,res,residents);return}
 let file;try{file=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://game').pathname))}catch{res.writeHead(400).end();return}
 if(file===resolve(root))file=resolve(root,'index.html');
 if(!file.startsWith(resolve(root)+sep)||!existsSync(file)||!statSync(file).isFile()){res.writeHead(404).end();return}
 res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
 let range;
 if(['.mp4','.mp3'].includes(extname(file))){
  const size=statSync(file).size;
  res.setHeader('Accept-Ranges','bytes');
  if(req.headers.range){
   const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
   const start=match?.[1]?Number(match[1]):Math.max(0,size-Number(match?.[2]));
   const end=match?.[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
   if(!match||!(match[1]||match[2])||!Number.isSafeInteger(start)||start>end){
    res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return
   }
   range={start,end};res.statusCode=206;
   res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`)
  }
  res.setHeader('Content-Length',range?range.end-range.start+1:size)
 }
 if(req.method==='HEAD'){res.end();return}
 const stream=createReadStream(file,range);
 res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
};
const secure=!process.argv.includes('--http');
const server=secure?createHttpsServer(lanTls(),handler):createServer(handler);
const sockets=new WebSocketServer({server,path:'/live',maxPayload:16384});
const clean=v=>String(v||'').slice(0,160).replace(/\b(fuck\w*|shit\w*|bitch\w*)\b/gi,'•••').trim();
const send=(s,type,data)=>{if(s.readyState===1)s.send(JSON.stringify({type,data}))};
const fleet=scooters(residents,send);
const phone=phones(residents,send,clean);
const rail=railService(residents,(socket,type,data)=>{
 send(socket,type,data);
 if(type==='rail-stop'&&(data.teleport||data.space==='street'))joinMedia(socket,data.space,send)
},clean);
const paintball=paintballMatch(residents,send,(p,space,x,z)=>rail.teleport(p,space,x,z));
setInterval(paintball.tick,100).unref();
function teleportPlayer(player,space,x,z){
 paintball.leave(player);
 fleet.leave(player);
 if(hugInvites.has(player.id))clearHug(hugInvites.get(player.id),'Hug request ended.');
 const wasFighting=arenaRound?.alive.delete(player.id);
 rail.teleport(player,space,x,z);
 if(wasFighting)finishArena();
}
setInterval(rail.tick,100).unref();
const near=(a,b)=>a.space===b.space&&Math.hypot(a.x-b.x,a.z-b.z)<18;
const actions=['Stand','Dance','Clap','Laugh','Wave','Sit','Point','Salute','Cheer','Shuffle','Kuthu step','Disco point','Running man','Bhangra bounce','Twist','Charleston','Robot','Heel tap','Arm wave','Floss','Spin','Bow','Shrug','Facepalm'];
const spaces=['street','amber','ivy','club','cafe','library','station','theater'];
function updateArenaQueue(){
 const waiting=[...residents.values()].filter(({p})=>p.space==='street'&&!p.driver&&insideArenaPad(p.x,p.z));
 const now=Date.now();
 if(arenaRound||!waiting.length)arenaDeadline=0;
 else if(!arenaDeadline&&(waiting.length>=2||waiting.some(r=>r.arenaRequested)))arenaDeadline=now+10000;
 if(!arenaDeadline||now<arenaDeadline||waiting.length<2){
  const seconds=Math.max(0,Math.ceil((arenaDeadline-now)/1000));
  const status=arenaRound?'Match in progress · waiting for next round':seconds?`Starting in ${seconds}s · ${waiting.length} queued`:arenaDeadline?'Ready · waiting for an opponent':'Start arena countdown';
  for(const resident of residents.values()){
   const next=waiting.includes(resident)?status:'';
   if(!next)resident.arenaRequested=false;
   if(next!==resident.queueStatus){
    resident.queueStatus=next;
    send(resident.socket,'arena-status',next)
   }
  }
  return
 }
 arenaDeadline=0;
 const entrants=waiting.map(({p})=>p.id);
 arenaRound={alive:new Set(entrants)};
 waiting.forEach(({p,socket},i)=>{
  waiting[i].arenaRequested=false;
  const angle=2*Math.PI*i/waiting.length;
  p.entry=(p.entry||0)+1;p.space='arena';p.x=5*Math.cos(angle);p.z=5*Math.sin(angle);p.item='bat';p.hit=p.landedHit=null;
  send(socket,'arena-teleport',{x:p.x,z:p.z})
 })
}
function returnToCity({p,socket},won){
 p.entry=(p.entry||0)+1;p.space='street';p.x=arenaExit.x+(won?1:-1);p.z=arenaExit.z;
 p.item='hand';p.hit=p.landedHit=null;p.lift=0;p.action='Stand';
 send(socket,'arena-return',{x:p.x,z:p.z,won})
}
function finishArena(){
 if(!arenaRound||arenaRound.alive.size>1)return;
 const winner=residents.get([...arenaRound.alive][0]);
 arenaRound=null;
 if(!winner)return;
 returnToCity(winner,true);
 for(const {socket} of residents.values())send(socket,'arena-winner',{name:winner.p.nick})
}
const hugInvites=new Map();
function clearHug(invite,message){
 clearTimeout(invite.timer);
 for(const id of [invite.from,invite.to]){
  hugInvites.delete(id);
  const resident=residents.get(id);
  if(resident)send(resident.socket,'hug-closed',{token:invite.token,message})
 }
}
function withinHug(a,b){
 return a.space===b.space&&a.space!=='arena'&&Math.hypot(a.x-b.x,a.z-b.z)<=2
}
sockets.on('connection',(socket,req)=>{
 if(residents.size>=36){socket.close(1013);return}
 if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host){socket.close(1008);return}
 let alive=true;
 socket.on('pong',()=>{alive=true});
 const heartbeat=setInterval(()=>{
  if(!alive)return socket.terminate();
  alive=false;socket.ping()
 },15000);
 socket.on('close',()=>clearInterval(heartbeat));
 const id=randomUUID();let identity='',lastBat=0,lastShot=0,lastChat=0,lastTick=0,budget=0,windowStart=0;
 const p={id,item:'hand',nick:'Resident',space:'street',x:0,z:0,yaw:0,style:{},action:'Stand',voice:false,speaking:false};
 const canEquip=item=>item==='coffee'?users.stock.get(p.nick).coffees>0:
  item==='compa'?users.stock.get(p.nick).bottles>0:['hand','bat','popcorn'].includes(item);
 let lastCoffee=0,lastOrder=0;
 let lastPapers=0,lastBoard=0,pending=false,retry=0;
 const stock=()=>send(socket,'stock',users.stock.get(p.nick));
 socket.on('error',()=>{});socket.on('message',async raw=>{
 let event;try{event=JSON.parse(raw)}catch{return}if(!event||typeof event!=='object')return;
 const now=Date.now();if(now-windowStart>1000){budget=0;windowStart=now}if(++budget>60)return;
 const {type,data}=event;
 if(type==='join'&&!identity&&!pending&&now>=retry){
 pending=true;retry=now+1500;
 const name=await users.login(data??{}).catch(()=>null);
 pending=false;
 if(socket.readyState!==1)return;
 if(!name||residents.size>=36||Array.from(residents.values()).some(r=>r.p.nick===name)){
 send(socket,'denied',name?'Account already online or city full.':'Check login or choose an unused username.');return}
 identity=createHash('sha256').update('account:'+name.toLowerCase()).digest('hex');p.nick=name;p.admin=name==='4k4za';
 const colors=new Set(Array.from(residents.values(),r=>r.color));let color=0;while(colors.has(color))color++;
 if(!residents.size)concertEpoch=Date.now();
 const uploadKey=randomUUID();residents.set(id,{start:performance.now(),uploadKey,socket,p,color,building:homes[identity]?.building});send(socket,'welcome',{time:Date.now(),show,admin:p.admin,stock:users.stock.get(name),concertEpoch,uploadKey,id,color,home:homes[identity]||null,ice:process.env.ICE_SERVERS?JSON.parse(process.env.ICE_SERVERS):[{urls:'stun:stun.l.google.com:19302'}]});streetBoard(socket);return}
 if(!identity)return;
 if(type==='admin-teleport'){
  if(!p.admin||!data||![data.x,data.z].every(Number.isFinite))return;
  const {space,x,z}=data;
  const inside=spaces.includes(space)&&space!=='street'||space===homes[identity]?.id;
  if(!inside&&!['street','hall','arena'].includes(space))return;
  const invalid=space==='hall'?railBlocked(x,z,x,z):
   space==='street'?(Math.abs(x)>90||z<northernLimit(x)||z>51):
   space==='arena'?(Math.abs(x)>8||Math.abs(z)>6):Math.abs(x)>25||Math.abs(z)>25;
  if(invalid||insideTrain(trainBody(space,timetable(now/1000)),x,z)){
   return send(socket,'notice','Choose a clear spot within the map.');
  }
  teleportPlayer(p,space,x,z);
  return;
 }
 if(type==='paintball-ping'&&p.space==='paintball'&&Number.isFinite(data)){send(socket,'paintball-pong',data);return}
 if(type==='paintball'){paintball.request(p,data);return}
 if(p.space==='paintball'&&['enter','rail','arena-queue','action','equip','swing','fall','basketball','hug-request','hug-answer'].includes(type))return;
 if(type==='phone'){phone.handle(id,data);return}
 if(type==='scooter'){fleet.request(p,data,now);return}
 if(p.driver&&['rail','enter','arena-queue','hug-request','hug-answer','action','equip','swing','fall','basketball'].includes(type))return;
 if(type==='rail'){rail.request(p,data);return}
 if((p.space==='ride'||p.space==='hall')&&['enter','arena-queue','hug-request','hug-answer'].includes(type))return;
 if(type==='board'&&now-lastBoard>1000){lastBoard=now;flush();send(socket,'board',users.board.all());return}
 if(type==='buy'){users.buy.run(p.nick);stock();return}
 if(type==='admin'&&p.admin&&data){
  const status=message=>send(socket,'admin-status',message);
  if(data.target!==undefined){
   const target=residents.get(data.target);
   if(!target||target.p.admin)return status('Select another online player.');
   const name=target.p.nick;
   if(data.bring===true){
    if(p.space==='paintball')return status('Leave the paintball match before bringing a player.');
    const {space,x,z}=p;
    const train=trainBody(space,timetable(now/1000));
    const spots=[[x+1,z],[x-1,z],[x,z+1],[x,z-1],[x,z]];
    if(space==='ride')spots.unshift([x+1,0],[x-1,0],[x,0]);
    const spot=spots.find(([a,b])=>{
     if(insideTrain(train,a,b))return false;
     if(space==='ride')return inCar(a,b);
     if(space==='hall')return !railBlocked(a,b,x,z);
     if(space==='street')return Math.abs(a)<=90&&b>=northernLimit(a)&&b<=51;
     if(space==='arena')return Math.abs(a)<=8&&Math.abs(b)<=6;
     return a===x&&b===z;
    });
    if(!spot)return status('Move to a clear spot before bringing a player.');
    teleportPlayer(target.p,space,...spot);
    send(target.socket,'notice','The admin brought you to their location.');
    return status(name+' teleported to you.');
   }
   if(data.disconnect===true){
    target.socket.close(4001,'Disconnected by admin');status('Disconnected '+name)
   }else if(typeof data.quiet==='boolean'){
    target.quiet=data.quiet;
    send(target.socket,'notice',data.quiet?'Room chat muted by admin.':'Room chat restored.');
    status(name+(data.quiet?' · Room chat muted':' · Room chat restored'))
   }else if(typeof data.note==='string'&&clean(data.note)){
    send(target.socket,'announcement','Private · '+clean(data.note));
    status('Sent to '+name)
   }
   return
  }
  updateShow(show,data,now);
  if(data.stage===true||data.club===true)stagePlayback(true,residents,send);
  if(['auto','day','sunset','night'].includes(data.sky))show.sky=data.sky;
  if([900,5000,15000].includes(data.slow))show.slow=data.slow;
  if(typeof data.pin==='string')show.pin=clean(data.pin);
  const message=typeof data.message==='string'?clean(data.message):'';
  for(const r of residents.values()){
   send(r.socket,'show',show);
   if(message)send(r.socket,'broadcast',message)
  }
  if(data.theater==='papers')return status('Theater paper blast launched');
  if(data.theater==='lights')return status('Theater lights pulsing for 25 seconds');
  if(data.theater==='sequence')return status('Theater celebration started');
  if(data.theater==='stop')return status('Manual theater effects stopped');
  status(message?'Sent to everyone':data.burst?'Fireworks launched':data.burst===false?'Stopped · scheduled fireworks off':'Settings updated');
  return
 }
 if(type==='media'&&p.space==='club'&&!p.admin)return;
 if((type==='equip'&&data==='compa'||type==='move'&&data?.item==='compa')&&!users.stock.get(p.nick).bottles)p.item='hand';

 if(type==='media'){changeMedia(p.space,data,residents,send);return}
 if(type==='hug-request'){
  if(hugInvites.has(id)){send(socket,'notice','You already have a pending hug request.');return}
  const other=residents.get(data);
  if(!other||other.p.id===id||!withinHug(p,other.p)){send(socket,'notice','Stand closer to the player to request a hug.');return}
  if(hugInvites.has(data)){send(socket,'notice','That player has a pending hug request.');return}
  const invite={from:id,to:data,token:randomUUID(),fromEntry:p.entry,toEntry:other.p.entry};
  invite.timer=setTimeout(()=>clearHug(invite,'Hug request expired.'),12000);
  hugInvites.set(id,invite);hugInvites.set(data,invite);
  send(other.socket,'hug-invite',{from:id,name:p.nick,token:invite.token});
  send(socket,'notice','Hug requested from '+other.p.nick+'.');return
 }
 if(type==='hug-answer'){
  const invite=hugInvites.get(id);
  if(!invite||id!==invite.to||invite.token!==data?.token)return;
  const a=residents.get(invite.from)?.p;
  if(!a||a.entry!==invite.fromEntry||p.entry!==invite.toEntry||!withinHug(a,p)){clearHug(invite,'Hug request ended.');return}
  if(data.accept!==true){clearHug(invite,'Hug declined.');return}
  clearHug(invite,'');
  const angle=Math.atan2(p.x-a.x,p.z-a.z),mx=(a.x+p.x)/2,mz=(a.z+p.z)/2;
  const pair=[a,p].map((player,i)=>{
   const yaw=angle+i*Math.PI;
   player.x=mx-.29*Math.sin(yaw);player.z=mz-.29*Math.cos(yaw);player.yaw=yaw;
   return {id:player.id,x:player.x,z:player.z,yaw}
  });
  for(const r of residents.values())if(r.p.space===p.space)send(r.socket,'hug',{space:p.space,pair});
  return
 }
 if(type==='arena-queue'){
  if(p.space!=='street')return;
  // The interaction can arrive before the first periodic movement update.
  if(data&&Number.isFinite(data.x)&&Number.isFinite(data.z)&&insideArenaPad(data.x,data.z)){
   p.x=data.x;p.z=data.z
  }
  if(!insideArenaPad(p.x,p.z)){send(socket,'notice','Stand on the marked Bat Arena pad to join.');return}
  residents.get(id).arenaRequested=true;
  residents.get(id).queueStatus=null;
  updateArenaQueue();return
 }
 if(type==='action'&&p.space!=='ride'&&actions.includes(data)){p.action=data;return}
 if(type==='equip'&&canEquip(data)){p.item=data==='bat'&&p.space!=='street'&&p.space!=='arena'?'hand':data;return}
 if(type==='buyCoffee'){
  if(p.space!=='cafe'||Math.hypot(p.x-.4,p.z+6.28)>2.85)return send(socket,'notice','Order coffee at Mira’s counter.');
  if(now-lastOrder<700)return;
  lastOrder=now;
  if(!users.buyCoffee.run(p.nick).changes)return send(socket,'notice','Filter coffee costs 1 coin. Score a basket to earn one.');
  p.item='coffee';stock();send(socket,'coffeeReady',null);return
 }
 if(type==='drinkCoffee'&&p.item==='coffee'&&now-lastCoffee>=1450){
  if(!users.drinkCoffee.run(p.nick).changes)return;
  lastCoffee=now;
  if(!users.stock.get(p.nick).coffees)p.item='hand';
  stock();
  for(const other of residents.values())if(other.p.space===p.space)send(other.socket,'coffeeSip',{id,space:p.space});
  return
 }
 if(type==='compaDrink'&&p.item==='compa'){
  if(!users.sip.run(p.nick).changes)return;stock();
  for(const other of residents.values())if(other.p.id!==id&&other.p.space===p.space)send(other.socket,type,{id,space:p.space,item:5});
  return
 }
 if(type==='papers'&&p.space==='theater'&&now-lastPapers>=1700){
  lastPapers=now;
  for(const other of residents.values())if(other.p.space==='theater')send(other.socket,'papers',{id});
  return
 }
 if((type==='snack'&&p.item==='popcorn')||(type==='cafeSnack'&&p.space==='cafe'&&Number.isInteger(data)&&data>=0&&data<5&&data!==3)){for(const other of residents.values())if(other.p.id!==id&&other.p.space===p.space)send(other.socket,type,{id,space:p.space,item:data});return}
 if(((type==='swing'&&p.space==='street'&&p.item==='bat')||(type==='fall'&&p.space==='arena'&&arenaRound?.alive.has(id))||(type==='arena-swing'&&p.space==='arena'&&p.item==='bat'&&arenaRound?.alive.has(id)))&&now-lastBat>=650){
  lastBat=now;
  const room=p.space,entry=p.entry;
  function announce(event){
   for(const other of residents.values())if(other.p.space===room)send(other.socket,'bat',{actor:id,space:room,...event})
  }
  if(type==='fall')announce({target:id});
  else{
   announce({swing:true});
   setTimeout(()=>{
    if(!residents.has(id)||p.entry!==entry||p.space!==room||(room==='arena'&&!arenaRound?.alive.has(id)))return;
    let target=null,closest=1.75;
    for(const {p:other} of residents.values()){
     if(other.driver||other.id===id||other.space!==room||(room==='arena'&&!arenaRound?.alive.has(other.id)))continue;
     const dx=other.x-p.x,dz=other.z-p.z,distance=Math.hypot(dx,dz);
     if(distance<closest&&dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)>=distance*.25){target=other;closest=distance}
    }
    if(target){
     const angle=closest>.001?Math.atan2(target.x-p.x,target.z-p.z):p.yaw;
     target.hit=randomUUID();
     announce({target:target.id,hit:target.hit,impact:true,angle,x:target.x,z:target.z});

    }
   },230)
  }
  return
 }
 if(type==='basketball'&&p.space==='street'&&Math.abs(p.x+65)<=12&&Math.abs(p.z+22)<=7&&Number.isFinite(data?.yaw)&&now-lastShot>=600){
  lastShot=now;
  const power=Number.isFinite(data.power)?Math.min(1.4,Math.max(.6,data.power)):1;
  const dx=-Math.sin(data.yaw),dz=-Math.cos(data.yaw),rim=dx>0?-52.9:-77.1;
  const range=Math.max(1,Math.hypot(rim-p.x,-22-p.z))*power;
  if(Math.hypot(p.x+dx*range-rim,p.z+dz*range+22)<.18){
   users.score.run(p.nick);stock();setTimeout(()=>send(socket,'basket',null),1120)
  }
  for(const other of residents.values())if(other.p.space==='street'&&other.p.id!==id)send(other.socket,'basketball',{power,x:p.x,y:1.59+(p.lift||0),z:p.z,yaw:data.yaw});
  return
 }
 if(type==='claim'&&['amber','ivy'].includes(p.space)){if(!homes[identity]){homes[identity]={id:'home:'+randomUUID(),building:p.space};try{writeFileSync(db+'.tmp',JSON.stringify(homes));renameSync(db+'.tmp',db)}catch{delete homes[identity];send(socket,'notice','Could not save the apartment.');return}}
 residents.get(id).building=homes[identity].building;send(socket,'home',homes[identity]);return}
 if(type==='enter'&&typeof data==='string'&&(spaces.includes(data)||data===homes[identity]?.id)){
  if(data==='theater'){
   const audience=[...residents.values()].map(other=>other.p).filter(other=>other!==p&&other.space==='theater');
   let spawn={x:4.95,z:13.6};
   for(let i=0;i<36;i++){
    const x=i%2?-4.95:4.95,z=13.6-Math.floor(i/2)*1.3;
    if(audience.every(other=>Math.hypot(x-other.x,z-other.z)>1)){spawn={x,z};break}
   }
   p.x=spawn.x;p.z=spawn.z;
   send(socket,'screening',{spawn})
  }
  if(hugInvites.has(id))clearHug(hugInvites.get(id),'Hug request ended.');
  const leavingArena=p.space==='arena';
  p.entry=(p.entry||0)+1;p.space=data;joinMedia(socket,data,send);if(data!=='street'&&data!=='arena'&&p.item==='bat')p.item='hand';p.hit=p.landedHit=null;p.lift=0;if(data!=='theater')p.x=p.z=0;p.speaking=false;send(socket,'entered',data);if(leavingArena&&arenaRound){arenaRound.alive.delete(id);finishArena()}return
 }
 if(type==='move'&&now-lastTick>(p.space==='paintball'?28:65)&&data&&(!data.space||data.space===p.space)&&[data.x,data.z,data.yaw].every(Number.isFinite)){
 if(!p.driver&&canEquip(data.item))p.item=data.item==='bat'&&p.space!=='street'&&p.space!=='arena'?'hand':data.item;
 lastTick=now;residents.get(id).lastMotion=now;if(p.hit&&data.landedHit===p.hit)p.landedHit=p.hit;p.speaking=p.voice&&data.speaking===true;
 p.speechLevel=p.speaking&&Number.isFinite(data.speechLevel)?Math.max(0,Math.min(1,data.speechLevel)):0;
 if(p.driver&&p.driver!==id){fleet.follow(p);return}
 if(p.driver)p.kph=Number.isFinite(data.kph)?Math.min(60,Math.max(0,data.kph)):0;
 if(p.driver)p.lean=Number.isFinite(data.lean)?Math.max(-.42,Math.min(.42,data.lean)):0;
 if(p.space==='paintball'){paintball.move(p,data.x,data.z);p.paintPitch=Number.isFinite(data.pitch)?Math.max(-1.2,Math.min(1.2,data.pitch)):0}
 else if(p.space!=='ride'&&p.game==null){p.x=Math.max(-90,Math.min(90,data.x));p.z=Math.max(northernLimit(p.x),Math.min(51,data.z))}p.yaw=data.yaw;p.lift=Number.isFinite(data.lift)?Math.max(0,Math.min(2.4,data.lift)):0;p.action=actions.includes(data.action)?data.action:'Stand';
 if(p.driver){p.lift=0;p.action='Stand';p.item='hand'}
 if(p.space==='ride')rail.walk(p,data);
 if(p.space==='hall')paintball.queuePosition(p,p.x,p.z);
 if(p.space==='arena'&&
    (Math.abs(p.x)>9||Math.abs(p.z)>7)&&arenaRound?.alive.delete(id)){
  returnToCity(residents.get(id),false);
  finishArena()
 }
 for(const [k,max] of Object.entries({head:5,body:2,glasses:6,outfit:5,footwear:5,hair:5,skin:5,shirt:5,pants:5,shoes:5}))if(Number.isInteger(data.style?.[k])&&data.style[k]>=0&&data.style[k]<max)p.style[k]=data.style[k];
 }else if(type==='voice'){p.voice=data===true;if(!p.voice){p.speaking=false;p.speechLevel=0}}
 else if(type==='signal'&&p.voice&&data){const other=residents.get(data.to);if(other?.p.voice&&near(p,other.p))send(other.socket,'signal',{from:id,space:p.space,packet:data.packet})}
 else if(type==='chat'&&typeof data==='string'){
  if(residents.get(id)?.quiet)return send(socket,'notice','Room chat muted by admin.');
  const remaining=(p.admin?900:show.slow)-(now-lastChat);
  if(remaining>0)return send(socket,'notice','Wait '+Math.ceil(remaining/1000)+'s before chatting again.');
  lastChat=now;const text=clean(data);if(text)for(const other of residents.values())if(other.p.space===p.space)send(other.socket,'chat',{from:id,nick:p.nick,text})}
 });
 socket.on('close',()=>{fleet.leave(p);phone.leave(id);paintball.leave(p);rail.leave(p);checkpoint(residents.get(id));if(hugInvites.has(id))clearHug(hugInvites.get(id),'Hug request ended.');residents.delete(id);if(arenaRound?.alive.delete(id))finishArena()})
});
setInterval(()=>{
 const match=[...residents.values()].filter(({p})=>p.space==='paintball');
 if(!match.length)return;
 const motion=match.map(({p})=>[p.id,p.x,p.z,p.yaw,p.paintPitch||0,p.lift||0,p.entry||0]);
 for(const {socket} of match)if(socket.bufferedAmount<8192)send(socket,'paintball-motion',motion);
},33).unref();
setInterval(updateArenaQueue,250).unref();
setInterval(()=>{
 const motionCutoff=Date.now()-500;
 const passengers=[...residents.values()].map(r=>{
  if(r.p.driver)fleet.follow(r.p);
  if(r.p.speaking&&r.lastMotion<motionCutoff){r.p.speaking=false;r.p.speechLevel=0}
  return r.p
 });
 const {x}=timetable(Date.now()/1000),world=exterior(x);
 const cx=world==='street'?-64-(x-cityStop):x,cz=world==='street'?36.7:-20;
 const nearby=p=>p.space===world&&Math.hypot(p.x-cx,p.z-cz)<65;
 for(const {p,socket} of residents.values()){
  const platformView=nearby(p);
  send(socket,'people',passengers.filter(other=>other.space===p.space||
   (p.space==='ride'&&nearby(other))||(platformView&&other.space==='ride')))
 }
},100).unref();
setInterval(()=>{
 const dots=Array.from(residents.values(),({p,color,building})=>({
  id:p.id,nick:p.nick,busy:phone.busy(p.id),color,space:p.space.startsWith('home:')?building:p.space,
  x:p.space==='street'||p.space==='hall'?p.x:0,z:p.space==='street'||p.space==='hall'?p.z:0
 }));
 for(const {socket,p} of residents.values())send(socket,'map',p.admin?dots.map(d=>({...d,quiet:!!residents.get(d.id)?.quiet})):dots)
},300).unref();
server.listen(Number(process.env.PORT||2567),process.env.HOST||'0.0.0.0',()=>{const scheme=secure?'https':'http';for(const host of ['localhost',...lanAddresses()])console.log(scheme+'://'+host+':'+server.address().port);});
