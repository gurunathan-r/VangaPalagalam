import {randomUUID} from 'node:crypto';
import {arenaExit,insideArenaPad} from '../../shared/arena-site.mjs';
import {safe,send,sendRaw} from '../safe.mjs';

export function arena({residents}){
 let round=null,deadline=0;
 function updateArenaQueue(){
  const waiting=[...residents.values()].filter(({p})=>p.space==='street'&&!p.driver&&insideArenaPad(p.x,p.z));
  const now=Date.now();
  if(round||!waiting.length)deadline=0;
  else if(!deadline&&(waiting.length>=2||waiting.some(r=>r.arenaRequested)))deadline=now+10000;
  if(!deadline||now<deadline||waiting.length<2){
   const seconds=Math.max(0,Math.ceil((deadline-now)/1000));
   const status=round?'Match in progress · waiting for next round':seconds?`Starting in ${seconds}s · ${waiting.length} queued`:deadline?'Ready · waiting for an opponent':'Start arena countdown';
   const waitingSet=new Set(waiting);
   for(const resident of residents.values()){
    const next=waitingSet.has(resident)?status:'';
    if(!next)resident.arenaRequested=false;
    if(next!==resident.queueStatus){
     resident.queueStatus=next;
     send(resident.socket,'arena-status',next)
    }
   }
   return
  }
  deadline=0;
  const entrants=waiting.map(({p})=>p.id);
  round={alive:new Set(entrants)};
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
  if(!round||round.alive.size>1)return;
  const winner=residents.get([...round.alive][0]);
  round=null;
  if(!winner)return;
  returnToCity(winner,true);
  const raw=JSON.stringify({type:'arena-winner',data:{name:winner.p.nick}});
  for(const {socket} of residents.values())sendRaw(socket,raw);
 }
 function isAlive(id){
  return !!round?.alive.has(id)
 }
 function remove(id){
  return round?.alive.delete(id)??false
 }
 function leaveArena(id){
  if(!round)return;
  round.alive.delete(id);
  finishArena();
 }
 function requestQueue(conn,data){
  const {id,p,socket}=conn;
  if(p.space!=='street')return;
  // The interaction can arrive before the first periodic movement update.
  if(data&&Number.isFinite(data.x)&&Number.isFinite(data.z)&&insideArenaPad(data.x,data.z)&&Math.hypot(data.x-p.x,data.z-p.z)<8){
   p.x=data.x;p.z=data.z
  }
  if(!insideArenaPad(p.x,p.z)){send(socket,'notice','Stand on the marked Bat Arena pad to join.');return}
  residents.get(id).arenaRequested=true;
  residents.get(id).queueStatus=null;
  updateArenaQueue();return
 }
 function ringOut(resident){
  const {p}=resident;
  if(p.space!=='arena'||!(Math.abs(p.x)>9||Math.abs(p.z)>7)||!round?.alive.delete(resident.p.id))return false;
  returnToCity(resident,false);
  finishArena();
  return true
 }
 function bat(conn,type,now){
  const {id,p}=conn;
  if(!(((type==='swing'&&p.space==='street'&&p.item==='bat')||
      (type==='fall'&&p.space==='arena'&&isAlive(id))||
      (type==='arena-swing'&&p.space==='arena'&&p.item==='bat'&&isAlive(id)))&&now-conn.lastBat>=650))return;
  conn.lastBat=now;
  const room=p.space,entry=p.entry;
  function announce(event){
   const raw=JSON.stringify({type:'bat',data:{actor:id,space:room,...event}});
   for(const other of residents.values())if(other.p.space===room)sendRaw(other.socket,raw);
  }
  if(type==='fall')announce({target:id});
  else{
   announce({swing:true});
   setTimeout(safe('arena-bat',()=>{
    if(!residents.has(id)||p.entry!==entry||p.space!==room||(room==='arena'&&!isAlive(id)))return;
    let target=null,closest=1.75;
    for(const {p:other} of residents.values()){
     if(other.driver||other.id===id||other.space!==room||(room==='arena'&&!isAlive(other.id)))continue;
     const dx=other.x-p.x,dz=other.z-p.z,distance=Math.hypot(dx,dz);
     if(distance<closest&&dx*Math.sin(p.yaw)+dz*Math.cos(p.yaw)>=distance*.25){target=other;closest=distance}
    }
    if(target){
     const angle=closest>.001?Math.atan2(target.x-p.x,target.z-p.z):p.yaw;
     target.hit=randomUUID();
     announce({target:target.id,hit:target.hit,impact:true,angle,x:target.x,z:target.z});
    }
   }),230)
  }
 }
 return {updateArenaQueue,returnToCity,finishArena,requestQueue,bat,ringOut,isAlive,remove,leaveArena,get active(){return !!round}}
}
