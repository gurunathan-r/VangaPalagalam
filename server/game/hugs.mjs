import {randomUUID} from 'node:crypto';
import {send,sendRaw} from '../safe.mjs';

export function hugs({residents}){
 const invites=new Map();
 function clearHug(invite,message){
  clearTimeout(invite.timer);
  for(const id of [invite.from,invite.to]){
   invites.delete(id);
   const resident=residents.get(id);
   if(resident)send(resident.socket,'hug-closed',{token:invite.token,message})
  }
 }
 function end(id,message){
  if(invites.has(id))clearHug(invites.get(id),message);
 }
 function withinHug(a,b){
  return a.space===b.space&&a.space!=='arena'&&Math.abs((a.floorY??0)-(b.floorY??0))<2.5&&Math.hypot(a.x-b.x,a.z-b.z)<=2
 }
 function request(conn,data){
  const {id,p,socket}=conn;
  if(invites.has(id)){send(socket,'notice','You already have a pending hug request.');return}
  const other=residents.get(data);
  if(!other||other.p.id===id||!withinHug(p,other.p)){send(socket,'notice','Stand closer to the player to request a hug.');return}
  if(invites.has(data)){send(socket,'notice','That player has a pending hug request.');return}
  const invite={from:id,to:data,token:randomUUID(),fromEntry:p.entry,toEntry:other.p.entry};
  invite.timer=setTimeout(()=>clearHug(invite,'Hug request expired.'),12000);
  invites.set(id,invite);invites.set(data,invite);
  send(other.socket,'hug-invite',{from:id,name:p.nick,token:invite.token});
  send(socket,'notice','Hug requested from '+other.p.nick+'.');
 }
 function answer(conn,data){
  const {id,p}=conn;
  const invite=invites.get(id);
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
  const raw=JSON.stringify({type:'hug',data:{space:p.space,pair}});
  for(const r of residents.values())if(r.p.space===p.space)sendRaw(r.socket,raw);
 }
 return {invites,clear:clearHug,end,within:withinHug,request,answer}
}
