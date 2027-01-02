import {ludoAreas,createLudo} from '../../shared/rail/ludo.mjs';
import {games,platform,canBoard,nearGame,timetable,benches,doors,inCar} from '../../shared/rail/route.mjs';
import {createImposterGame,PHASE_SECONDS} from './imposterRules.js';
import {randomInt} from 'node:crypto';
const random=()=>randomInt(2**32)/2**32;
export function railService(residents,send,clean,clock=Date.now){
 const rooms=[
  ...games.map(area=>({...area,game:createImposterGame(random,area.size),end:0})),
  ...ludoAreas.map(area=>({...area,ludo:true,game:createLudo(()=>randomInt(1,7)),end:0}))
 ];
 function publish(r,events=[],only=null){
  const {game,size,end}=r;
  const visible=game.publicState();
  const state={...visible,seats:visible.seats.map((seat,i)=>{
   const owner=residents.get(game.state.seats[i]?.id)?.p;
   return owner&&seat?{...seat,style:{...owner.style},admin:owner.admin===true}:seat
  })};
  for(const {p,socket} of residents.values()){
   if(p.space!=='hall'||only&&p!==only)continue;
   const seat=game.state.seats.findIndex(s=>s?.id===p.id);
   send(socket,'game',{size,ludo:r.ludo,name:r.name,state,events,seat,end,time:clock(),snapshot:!!only,word:game.wordFor(p.id)})
  }
 }
 function change(r,fn,p){
  const before=r.game.state.phase;
  const result=fn()??{};
  if(result.error){if(p)send(residents.get(p.id).socket,'notice',result.error);return}
  const phase=r.game.state.phase,events=result.events??[],now=clock();
  if(r.ludo){
   const seconds={roll:30,move:30,pass:2}[phase];
   r.end=seconds?now+seconds*1000:0;
  }else if(phase!==before||events.some(e=>e.type==='turn')){
   r.end=PHASE_SECONDS[phase]?now+1000*PHASE_SECONDS[phase]:0
  }
  publish(r,events)
 }
 function leave(p){
  const r=rooms.find(r=>r.size===p.game);
  if(!r)return;
  r.last?.delete(p.id);delete p.game;change(r,()=>r.game.leave(p.id))
 }
 function move(p,space,x,z,teleport=false){
  Object.assign(p,{space,x,z,lift:0,item:'hand',action:'Stand',entry:(p.entry||0)+1,hit:null,landedHit:null});
  const {socket}=residents.get(p.id);
  send(socket,'rail-stop',{space,x,z,time:clock(),teleport});
  if(space==='hall')rooms.forEach(r=>publish(r,[],p))
 }
 function arrive(p,where){
  delete p.trainSeat;
  const stop=platform[where];
  move(p,where,stop.x,stop.z)
 }
 let stop=timetable(clock()/1000).origin;
 function tick(){
  const now=clock(),{origin}=timetable(now/1000);
  if(origin!==stop){
   stop=origin;
   for(const {p,socket} of residents.values())if(p.space==='ride')send(socket,'train-arrival',{time:now,origin})
  }

  for(const r of rooms)if(r.end&&r.end<=now){
   const g=r.game;
   change(r,()=>g.advance())
  }
 }
 function request(p,d){
  const {socket}=residents.get(p.id),now=clock(),train=timetable(now/1000);
  const notice=text=>send(socket,'notice',text);
  if(p.space==='ride'){
   if(d?.action==='exit'){
    if(!train.open)return notice('Wait for the doors to open.');
    return arrive(p,train.origin)
   }
   if(d?.action==='stand'&&p.trainSeat!=null){
    p.z=0;p.action='Stand';delete p.trainSeat
   }
   if(d?.action==='sit'&&p.trainSeat==null){
    const b=Number.isInteger(d.seat)&&benches[d.seat];
    if(!b||Math.hypot(b.x-p.x,b.z-p.z)>2.25)return notice('Move closer to a seat.');
    if([...residents.values()].some(r=>r.p.trainSeat===d.seat))return notice('That seat is taken.');
    Object.assign(p,{trainSeat:d.seat,x:b.x,z:b.z,yaw:b.yaw,action:'Sit',lift:0});
    send(socket,'train-seat',d.seat)
   }
   return
  }
  if(d?.action==='board'){
   if(p.game!=null||!canBoard(p.space,p.x,p.z)||!train.open||train.origin!==p.space)return notice('Wait on the platform for open doors.');
   const occupied=new Set([...residents.values()].filter(r=>r.p.space==='ride').map(r=>r.p.x));
   const x=[...doors,...Array.from({length:36},(_,i)=>-13.75+i*.68)].find(x=>!occupied.has(x));
   if(x===undefined)return notice('Train full. Please wait for the next service.');

   return move(p,'ride',x,0)
  }
  if(p.space!=='hall')return;
  const r=rooms.find(r=>r.size===d?.size);
  if(!r)return;
  const g=r.game;
  if(d.action==='join'){
   if(p.game!=null||!nearGame(r,p.x,p.z))return notice('Move closer to the game.');
   const result=g.join(p.id,p.nick)??{};
   if(result.error)return notice(result.error);
   p.game=r.size;publish(r,result.events);return
  }
  if(p.game!==r.size)return;
  if(d.action==='leave')leave(p);
  if(d.action==='start')change(r,()=>g.start(p.id),p);
  if(r.ludo){
   if(d.action==='roll')change(r,()=>g.roll(p.id),p);
   if(d.action==='move')change(r,()=>g.move(p.id,d.token),p);
   return;
  }
  if(d.action==='vote')change(r,()=>g.vote(p.id,d.seat),p);
  if(g.state.phase==='discuss'&&d.action==='say'&&typeof d.text==='string'&&now-(r.last?.get(p.id)??0)>600){
   r.last??=new Map();r.last.set(p.id,now);
   const text=clean(d.text);
   if(text)for(const other of residents.values())if(other.p.game===r.size)send(other.socket,'discussion',{size:r.size,name:p.nick,text,seat:g.seatOf(p.id)})
  }
 }
 function walk(p,data){
  const b=benches[p.trainSeat];
  if(b){p.action='Sit';p.yaw=b.yaw}
  else{
   if(inCar(data.x,data.z)){p.x=data.x;p.z=data.z}
   if(p.action==='Sit')p.action='Stand'
  }
  p.lift=0
 }
 return {tick,request,leave,walk,teleport(p,space,x,z){
  leave(p);delete p.trainSeat;p.speaking=false;p.speechLevel=0;move(p,space,x,z,true)
 }}
}
