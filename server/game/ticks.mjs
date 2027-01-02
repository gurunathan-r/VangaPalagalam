import {timetable,exterior,cityStop} from '../../shared/rail/route.mjs';
import {safe,sendRaw} from '../safe.mjs';

export function startTicks({residents,paintball,rail,arena,fleet,phone}){
 setInterval(safe('paintball-motion',()=>{
  const match=[...residents.values()].filter(({p})=>p.space==='paintball');
  if(!match.length)return;
  const motion=match.map(({p})=>[p.id,p.x,p.z,p.yaw,p.paintPitch||0,p.lift||0,p.entry||0]);
  const raw=JSON.stringify({type:'paintball-motion',data:motion});
  for(const {socket} of match)if(socket.bufferedAmount<8192)sendRaw(socket,raw);
 }),33).unref();
 setInterval(safe('paintball.tick',()=>paintball.tick()),100).unref();
 setInterval(safe('rail.tick',()=>rail.tick()),100).unref();
 setInterval(safe('arena-queue',()=>arena.updateArenaQueue()),250).unref();
 setInterval(safe('people',()=>{
  const motionCutoff=Date.now()-500;
  const passengers=[...residents.values()].map(r=>{
   if(r.p.driver)fleet.follow(r.p);
   if(r.p.speaking&&r.lastMotion<motionCutoff){r.p.speaking=false;r.p.speechLevel=0}
   return r.p
  });
  const {x}=timetable(Date.now()/1000),world=exterior(x);
  const cx=world==='street'?-64-(x-cityStop):x,cz=world==='street'?36.7:-20;
  const nearby=p=>p.space===world&&Math.hypot(p.x-cx,p.z-cz)<65;
  const groups=new Map();
  for(const other of passengers){
   let list=groups.get(other.space);
   if(!list)groups.set(other.space,list=[]);
   list.push(other);
  }
  const profiles=new Map();
  function peoplePayload(key){
   let raw=profiles.get(key);
   if(raw!==undefined)return raw;
   let list;
   if(key==='ride')list=passengers.filter(other=>other.space==='ride'||nearby(other));
   else if(key==='platform')list=passengers.filter(other=>other.space===world||other.space==='ride');
   else list=groups.get(key.slice(6))??[];
   raw=JSON.stringify({type:'people',data:list});
   profiles.set(key,raw);
   return raw
  }
  const scootersRaw=JSON.stringify({type:'scooters',data:fleet.snapshot()});
  for(const {p,socket} of residents.values()){
   sendRaw(socket,scootersRaw);
   const platformView=nearby(p);
   const key=p.space==='ride'?'ride':platformView?'platform':'space:'+p.space;
   sendRaw(socket,peoplePayload(key))
  }
 }),100).unref();
 setInterval(safe('map',()=>{
  const dots=Array.from(residents.values(),({p,color,building})=>({
   id:p.id,nick:p.nick,busy:phone.busy(p.id),color,space:p.space.startsWith('home:')?building:p.space,
   x:p.space==='street'||p.space==='hall'?p.x:0,z:p.space==='street'||p.space==='hall'?p.z:0
  }));
  const raw=JSON.stringify({type:'map',data:dots});
  let quietRaw=null;
  for(const {socket,p} of residents.values()){
   if(p.admin){
    quietRaw??=JSON.stringify({type:'map',data:dots.map(d=>({...d,quiet:!!residents.get(d.id)?.quiet}))});
    sendRaw(socket,quietRaw)
   }else sendRaw(socket,raw)
  }
 }),300).unref();
}
