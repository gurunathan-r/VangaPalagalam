import {randomUUID} from 'node:crypto';
import {writeFileSync,renameSync} from 'node:fs';
import {streetHalfWidth,northernLimit,southernLimit} from '../../shared/concert-site.mjs';
import {joinMedia,changeMedia} from '../room-media.mjs';
import {actions,clean,send,sendRaw,spaces} from '../safe.mjs';

const STYLE_LIMITS=[
 ['head',5],['body',2],['glasses',6],['outfit',5],['footwear',5],
 ['hair',5],['skin',5],['shirt',5],['pants',5],['shoes',5]
];
const PAINTBALL_BLOCKED=new Set(['enter','rail','arena-queue','arena-swing','action','equip','swing','fall','basketball','hug-request','hug-answer']);
const DRIVER_BLOCKED=new Set(['rail','enter','arena-queue','arena-swing','hug-request','hug-answer','action','equip','swing','fall','basketball']);
const TRANSIT_BLOCKED=new Set(['enter','arena-queue','hug-request','hug-answer']);

export function createHandlers({config,homes,residents,users,confessions,show,playtime,stock,phone,fleet,rail,paintball,arena,hugs,kct,admin}){
 const {changeStock,handlers:stockHandlers}=stock;
 const canEquip=(conn,item)=>item==='coffee'?conn.inventory.coffees>0:
  item==='compa'?conn.inventory.bottles>0:['hand','bat','popcorn'].includes(item);

 function announceSnack(conn,type,data){
  const {id,p}=conn;
  if((type==='snack'&&p.item==='popcorn')||(type==='cafeSnack'&&p.space==='cafe'&&Number.isInteger(data)&&data>=0&&data<5&&data!==3)){
   const raw=JSON.stringify({type,data:{id,space:p.space,item:data}});
   for(const other of residents.values())if(other.p.id!==id&&other.p.space===p.space)sendRaw(other.socket,raw);
  }
 }

 const dispatch={
  media(conn,data){
   const {p}=conn;
   if(p.space==='street'||p.space==='club'){
    if(p.admin&&data?.room==='club')changeMedia('club',data,residents,send);
   }else changeMedia(p.space,data,residents,send);
  },
  'hug-request'(conn,data){hugs.request(conn,data)},
  'hug-answer'(conn,data){hugs.answer(conn,data)},
  'arena-queue'(conn,data){arena.requestQueue(conn,data)},
  action(conn,data){const {p}=conn;if(p.space!=='ride'&&actions.includes(data))p.action=data},
  equip(conn,data){
   const {p}=conn;
   if(canEquip(conn,data))p.item=data==='bat'&&p.space!=='street'&&p.space!=='arena'?'hand':data;
  },
  buyCoffee(conn,data,now){stockHandlers.buyCoffee(conn,data,now)},
  drinkCoffee(conn,data,now){stockHandlers.drinkCoffee(conn,data,now)},
  compaDrink(conn,data,now){stockHandlers.compaDrink(conn,data,now)},
  papers(conn,data,now){
   const {id,p}=conn;
   if(p.space==='theater'&&now-conn.lastPapers>=1700){
    conn.lastPapers=now;
    const raw=JSON.stringify({type:'papers',data:{id}});
    for(const other of residents.values())if(other.p.space==='theater')sendRaw(other.socket,raw);
   }
  },
  snack(conn,data){announceSnack(conn,'snack',data)},
  cafeSnack(conn,data){announceSnack(conn,'cafeSnack',data)},
  swing(conn,data,now,type){arena.bat(conn,type,now)},
  fall(conn,data,now,type){arena.bat(conn,type,now)},
  'arena-swing'(conn,data,now,type){arena.bat(conn,type,now)},
  basketball(conn,data,now){
   const {id,p,socket}=conn;
   if(p.space==='street'&&Math.abs(p.x+65)<=12&&Math.abs(p.z+22)<=7&&Number.isFinite(data?.yaw)&&now-conn.lastShot>=600){
    conn.lastShot=now;
    const power=Number.isFinite(data.power)?Math.min(1.4,Math.max(.6,data.power)):1;
    const dx=-Math.sin(data.yaw),dz=-Math.cos(data.yaw),rim=dx>0?-52.9:-77.1;
    const range=Math.max(1,Math.hypot(rim-p.x,-22-p.z))*power;
    if(Math.hypot(p.x+dx*range-rim,p.z+dz*range+22)<.18){
     changeStock(conn,'score',()=>setTimeout(()=>send(socket,'basket',null),1120))
    }
    const raw=JSON.stringify({type:'basketball',data:{power,x:p.x,y:1.59+(p.lift||0),z:p.z,yaw:data.yaw}});
    for(const other of residents.values())if(other.p.space==='street'&&other.p.id!==id)sendRaw(other.socket,raw);
   }
  },
  claim(conn){
   const {id,p,socket,identity}=conn;
   if(['amber','ivy'].includes(p.space)){
    if(!homes[identity]){
     homes[identity]={id:'home:'+randomUUID(),building:p.space};
     try{writeFileSync(config.homesDbPath+'.tmp',JSON.stringify(homes));renameSync(config.homesDbPath+'.tmp',config.homesDbPath)}
     catch{delete homes[identity];send(socket,'notice','Could not save the apartment.');return}
    }
    residents.get(id).building=homes[identity].building;send(socket,'home',homes[identity]);
   }
  },
  enter(conn,data){
   const {id,p,socket,identity}=conn;
   if(typeof data==='string'&&(spaces.includes(data)||data===homes[identity]?.id)){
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
    if(hugs.invites.has(id))hugs.clear(hugs.invites.get(id),'Hug request ended.');
    const leavingArena=p.space==='arena';
    p.entry=(p.entry||0)+1;p.space=data;joinMedia(socket,data,send);
    if(data!=='street'&&data!=='arena'&&p.item==='bat')p.item='hand';
    p.hit=p.landedHit=null;p.lift=0;
    if(data!=='theater')p.x=p.z=0;
    p.speaking=false;
    send(socket,'entered',data);
    if(leavingArena)arena.leaveArena(id);
   }
  },
  move(conn,data,now){
   const {id,p}=conn;
   if(!(now-conn.lastTick>(p.space==='paintball'?28:65)&&data&&(!data.space||data.space===p.space)&&[data.x,data.z,data.yaw].every(Number.isFinite)))return;
   if(!p.driver&&canEquip(conn,data.item))p.item=data.item==='bat'&&p.space!=='street'&&p.space!=='arena'?'hand':data.item;
   conn.lastTick=now;residents.get(id).lastMotion=now;
   if(p.hit&&data.landedHit===p.hit)p.landedHit=p.hit;
   p.speaking=p.voice&&data.speaking===true;
   p.speechLevel=p.speaking&&Number.isFinite(data.speechLevel)?Math.max(0,Math.min(1,data.speechLevel)):0;
   if(p.driver&&p.driver!==id){fleet.follow(p);return}
   if(p.driver)p.kph=Number.isFinite(data.kph)?Math.min(60,Math.max(0,data.kph)):0;
   if(p.driver){p.wheel=Number.isFinite(data.wheel)?Math.min(.5,Math.max(-.5,data.wheel)):0;p.drift=data.drift===true&&p.kph>9}
   if(p.driver)p.lean=Number.isFinite(data.lean)?Math.max(-.42,Math.min(.42,data.lean)):0;
   if(p.space==='paintball'){paintball.move(p,data.x,data.z);p.paintPitch=Number.isFinite(data.pitch)?Math.max(-1.2,Math.min(1.2,data.pitch)):0}
   else if(p.space!=='ride'&&p.game==null){
    p.x=Math.max(-streetHalfWidth(data.z),Math.min(streetHalfWidth(data.z),data.x));
    p.z=Math.max(northernLimit(p.x),Math.min(southernLimit(p.x),data.z))
   }
   p.yaw=data.yaw;
   p.floorY=p.space==='street'&&p.z>=56&&Number.isFinite(data.floorY)?Math.max(0,Math.min(82,data.floorY)):undefined;
   p.lift=Number.isFinite(data.lift)?Math.max(0,Math.min(2.4,data.lift)):0;
   p.action=actions.includes(data.action)?data.action:'Stand';
   if(p.driver){p.lift=0;p.action='Stand';p.item='hand'}
   if(p.space==='ride')rail.walk(p,data);
   if(p.space==='hall')paintball.queuePosition(p,p.x,p.z);
   if(p.space==='arena'&&(Math.abs(p.x)>9||Math.abs(p.z)>7))arena.ringOut(residents.get(id));
   for(const [k,max] of STYLE_LIMITS)
    if(Number.isInteger(data.style?.[k])&&data.style[k]>=0&&data.style[k]<max)p.style[k]=data.style[k];
  },
  voice(conn,data){
   const {p}=conn;
   p.voice=data===true;
   if(!p.voice){p.speaking=false;p.speechLevel=0}
  },
  signal(conn,data){
   const {id,p}=conn;
   if(p.voice&&data){
    const other=residents.get(data.to);
    if(other?.p.voice&&p.space===other.p.space&&Math.abs((p.floorY??0)-(other.p.floorY??0))<5&&Math.hypot(p.x-other.p.x,p.z-other.p.z)<21)
     send(other.socket,'signal',{from:id,space:p.space,packet:data.packet});
   }
  },
  chat(conn,data,now){
   const {id,p,socket}=conn;
   if(typeof data!=='string')return;
   if(residents.get(id)?.quiet)return send(socket,'notice','Room chat muted by admin.');
   const remaining=(p.admin?900:show.slow)-(now-conn.lastChat);
   if(remaining>0)return send(socket,'notice','Wait '+Math.ceil(remaining/1000)+'s before chatting again.');
   conn.lastChat=now;const text=clean(data);
   if(text){
    const raw=JSON.stringify({type:'chat',data:{from:id,nick:p.nick,text}});
    for(const other of residents.values())if(other.p.space===p.space)sendRaw(other.socket,raw);
   }
  }
 };

 async function handle(conn,type,data,now){
  const {id,p,socket,identity}=conn;
  if(type==='kct-door'){kct.door(conn,data);return}
  if(type==='kct-lift'){kct.lift(conn,data,now);return}
  if(type==='admin-teleport'){admin.teleport(conn,data,now);return}
  if(type==='paintball-ping'){
   if(p.space==='paintball'&&Number.isFinite(data))send(socket,'paintball-pong',data);
   return;
  }
  if(type==='paintball'){paintball.request(p,data);return}
  if(p.space==='paintball'&&PAINTBALL_BLOCKED.has(type))return;
  if(type==='phone-view'){p.phoneOpen=data===true;return}
  if(type==='phone'){phone.handle(id,data);return}
  if(type==='scooter'){fleet.request(p,data,now);return}
  if(p.driver&&DRIVER_BLOCKED.has(type))return;
  if(type==='rail'){rail.request(p,data);return}
  if((p.space==='ride'||p.space==='hall')&&TRANSIT_BLOCKED.has(type))return;
  if(type==='board'){
   if(now-conn.lastBoard>1000){
    conn.lastBoard=now;
    try{await playtime.flush();send(socket,'board',await users.board.all())}
    catch(error){console.error('Could not load leaderboard:',error.code??error.message);send(socket,'notice','Leaderboard temporarily unavailable.')}
   }
   return;
  }
  if(type==='confessions'){
   if(data?.action==='read'&&now-conn.lastConfession<750){
    send(socket,'confessions',{error:'Wait a moment before refreshing.'});return
   }
   conn.lastConfession=now;
   await confessions(identity,p.admin,data,now,result=>send(socket,'confessions',result));
   return;
  }
  if(type==='buy'){stockHandlers.buy(conn,data,now);return}
  if(type==='admin'){if(p.admin&&data)admin.handle(conn,data,now);return}
  if((type==='equip'&&data==='compa'||type==='move'&&data?.item==='compa')&&!conn.inventory.bottles)p.item='hand';
  const handler=dispatch[type];
  if(handler)await handler(conn,data,now,type);
 }
 return {handle,dispatch};
}
