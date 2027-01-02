import {trainBody,insideTrain,railBlocked} from '../../shared/rail/geometry.mjs';
import {timetable,inCar} from '../../shared/rail/route.mjs';
import {northernLimit,southernLimit,streetHalfWidth} from '../../shared/concert-site.mjs';
import {updateShow} from '../../shared/show.mjs';
import {stagePlayback} from '../room-media.mjs';
import {clean,send,sendRaw,spaces} from '../safe.mjs';

export function admin({residents,homes,show,paintball,fleet,arena,hugs,rail}){
 function teleportPlayer(player,space,x,z){
  paintball.leave(player);
  fleet.leave(player);
  if(hugs.invites.has(player.id))hugs.clear(hugs.invites.get(player.id),'Hug request ended.');
  const wasFighting=arena.remove(player.id);
  rail.teleport(player,space,x,z);
  if(wasFighting)arena.finishArena();
 }
 function teleport(conn,data,now){
  const {identity,p,socket}=conn;
  if(!p.admin||!data||![data.x,data.z].every(Number.isFinite))return;
  const {space,x,z}=data;
  const inside=spaces.includes(space)&&space!=='street'||space===homes[identity]?.id;
  if(!inside&&!['street','hall','arena'].includes(space))return;
  const invalid=space==='hall'?railBlocked(x,z,x,z):
   space==='street'?(Math.abs(x)>streetHalfWidth(z)||z<northernLimit(x)||z>southernLimit(x)):
   space==='arena'?(Math.abs(x)>8||Math.abs(z)>6):Math.abs(x)>25||Math.abs(z)>25;
  if(invalid||insideTrain(trainBody(space,timetable(now/1000)),x,z)){
   return send(socket,'notice','Choose a clear spot within the map.');
  }
  teleportPlayer(p,space,x,z);
 }
 function handle(conn,data,now){
  const {p,socket}=conn;
  if(!p.admin||!data)return;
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
     if(space==='street')return Math.abs(a)<=streetHalfWidth(b)&&b>=northernLimit(a)&&b<=southernLimit(a);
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
  const showRaw=JSON.stringify({type:'show',data:show});
  const broadcastRaw=message?JSON.stringify({type:'broadcast',data:message}):null;
  for(const r of residents.values()){
   sendRaw(r.socket,showRaw);
   if(broadcastRaw)sendRaw(r.socket,broadcastRaw)
  }
  if(data.theater==='papers')return status('Theater paper blast launched');
  if(data.theater==='lights')return status('Theater lights pulsing for 25 seconds');
  if(data.theater==='sequence')return status('Theater celebration started');
  if(data.theater==='stop')return status('Manual theater effects stopped');
  if(data.stagePapers===true)return status('Concert paper blast launched');
  status(message?'Sent to everyone':data.burst?'Fireworks launched':data.burst===false?'Stopped · scheduled fireworks off':'Settings updated');
 }
 return {teleportPlayer,teleport,handle}
}
