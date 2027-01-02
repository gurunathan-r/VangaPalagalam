import {timetable,exterior,cityStop} from '../../shared/rail/route.mjs';
import {safe,sendRaw} from '../safe.mjs';

const MAX_BUFFERED_BYTES=65536;

export function startTicks({residents,paintball,rail,arena,fleet,phone}){
 let lastScootersRaw='';
 let scootersSentTo=new WeakSet();
 let lastMapRaw='';
 let lastMapQuietRaw='';
 let mapSentTo=new WeakSet();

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
  if(!residents.size)return;
  const now=Date.now();
  const motionCutoff=now-500;
  const passengers=[];
  for(const r of residents.values()){
   if(r.p.driver)fleet.follow(r.p);
   if(r.p.speaking&&r.lastMotion<motionCutoff){r.p.speaking=false;r.p.speechLevel=0}
   passengers.push(r.p);
  }
  const {x}=timetable(now/1000),world=exterior(x);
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
   return raw;
  }

  const scootersRaw=JSON.stringify({type:'scooters',data:fleet.snapshot()});
  const scootersChanged=scootersRaw!==lastScootersRaw;
  if(scootersChanged){
   lastScootersRaw=scootersRaw;
   scootersSentTo=new WeakSet();
  }

  for(const {p,socket} of residents.values()){
   if(socket.bufferedAmount>=MAX_BUFFERED_BYTES)continue;
   if(p.space==='street'&&!scootersSentTo.has(socket)){
    sendRaw(socket,scootersRaw);
    scootersSentTo.add(socket);
   }
   const platformView=nearby(p);
   const key=p.space==='ride'?'ride':platformView?'platform':'space:'+p.space;
   sendRaw(socket,peoplePayload(key));
  }
 }),100).unref();

 setInterval(safe('map',()=>{
  if(!residents.size){lastMapRaw='';lastMapQuietRaw='';mapSentTo=new WeakSet();return}
  const dots=Array.from(residents.values(),({p,color,building})=>({
   id:p.id,nick:p.nick,busy:phone.busy(p.id),color,space:p.space.startsWith('home:')?building:p.space,
   x:p.space==='street'||p.space==='hall'?Math.round(p.x*10)/10:0,
   z:p.space==='street'||p.space==='hall'?Math.round(p.z*10)/10:0
  }));
  const raw=JSON.stringify({type:'map',data:dots});
  let hasAdmin=false;
  for(const {p} of residents.values())if(p.admin){hasAdmin=true;break}
  const quietRaw=hasAdmin?JSON.stringify({type:'map',data:dots.map(d=>({...d,quiet:!!residents.get(d.id)?.quiet}))}):'';
  if(raw!==lastMapRaw||quietRaw!==lastMapQuietRaw){
   lastMapRaw=raw;lastMapQuietRaw=quietRaw;
   mapSentTo=new WeakSet();
  }
  for(const {socket,p} of residents.values()){
   if(mapSentTo.has(socket)||socket.bufferedAmount>=MAX_BUFFERED_BYTES)continue;
   sendRaw(socket,p.admin?quietRaw:raw);
   mapSentTo.add(socket);
  }
 }),800).unref();
}
