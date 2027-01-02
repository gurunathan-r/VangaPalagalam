import kctDoors from '../../shared/kct-doors.json' with {type:'json'};
import {insideKctLift,kctLift,kctLiftPosition} from '../../shared/kct-lift.mjs';
import {send,sendRaw} from '../safe.mjs';

export function kct({residents}){
 const openKctDoors=new Set();
 let trip={from:0,to:0,start:0,duration:0};
 function snapshot(){
  return {doors:[...openKctDoors],trip}
 }
 function door(conn,data){
  const {p,socket}=conn;
  if(p.space!=='street'||!Number.isInteger(data?.id)||typeof data.open!=='boolean'||!Object.hasOwn(kctDoors,data.id))return;
  const [x,y,z,width]=kctDoors[data.id];
  if(Math.hypot(p.x-x,p.z-z)>2.5||Math.abs((p.floorY??0)-y)>.8)return;
  if(!data.open&&[...residents.values()].some(({p:player})=>player.space==='street'&&
    Math.abs(player.x-x)<width/2+.25&&Math.abs(player.z-z)<.32&&Math.abs((player.floorY??0)-y)<.8)){
   send(socket,'notice','Clear the doorway before closing it.');return;
  }
  if(data.open)openKctDoors.add(data.id);else openKctDoors.delete(data.id);
  const raw=JSON.stringify({type:'kct-door',data:{id:data.id,open:data.open}});
  for(const {socket:peer} of residents.values())sendRaw(peer,raw);
 }
 function lift(conn,data,now){
  const {p}=conn;
  if(p.space!=='street'||!Number.isInteger(data)||data<0||data>=kctLift.floors.length||
     Math.abs(p.x-kctLift.x)>2.35||Math.abs(p.z-(kctLift.z-kctLift.halfDepth))>3)return;
  const current=kctLiftPosition(trip,now);
  if(current.moving||current.floor===data)return;
  const floor=kctLift.floors.findIndex(y=>Math.abs((p.floorY??0)-y)<.8);
  if(floor<0)return;
  const aboard=insideKctLift(p.x,p.z)&&floor===current.floor;
  if(!aboard&&data!==floor)return;
  trip={from:current.floor,to:data,start:now,duration:1200+Math.abs(data-current.floor)*850};
  const raw=JSON.stringify({type:'kct-lift',data:{trip,time:now}});
  for(const {socket:peer} of residents.values())sendRaw(peer,raw);
 }
 return {snapshot,door,lift}
}
