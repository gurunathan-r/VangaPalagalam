// Calls share the authenticated city socket. No separate identity or room join.
import {randomUUID} from 'node:crypto';
export function phones(residents,send,clean){
 const active=new Map();
 function notify(id,type,data){
  const r=residents.get(id);
  if(r)send(r.socket,'phone',{...data,type:'phone:'+type})
 }
 function end(c,reason){
  clearTimeout(c.timer);
  for(const id of [c.from,c.to]){
   active.delete(id);notify(id,'ended',{call:c.id,reason})
  }
 }
 function handle(id,m){
  const me=residents.get(id);
  if(!me||!m)return;
  const c=active.get(id),now=Date.now();
  if(m.type==='phone:call'){
   const target=residents.get(m.to);
   if(c)return;
   if(!target||m.to===id||active.has(m.to))return notify(id,'ended',{reason:'unavailable'});
   if(now-me.lastDial<2000)return notify(id,'ended',{reason:'cancelled · wait a moment'});
   me.lastDial=now;
   const call={id:randomUUID(),from:id,to:m.to,live:false};
   active.set(id,call);active.set(m.to,call);
   call.timer=setTimeout(()=>end(call,'unanswered'),30000);
   notify(id,'ringing',{call:call.id});
   notify(m.to,'incoming',{call:call.id,peer:me.p.nick,from:id});
   return
  }
  if(!c||m.call!==c.id)return;
  const other=id===c.from?c.to:c.from;
  if(m.type==='phone:hangup')return end(c,c.live?'ended':id===c.to?'declined':'cancelled');
  if(m.type==='phone:accept'&&id===c.to&&!c.live){
   clearTimeout(c.timer);c.live=true;
   for(const user of [c.from,c.to])notify(user,'connect',{call:c.id,offer:user===c.from});
   return
  }
  if(!c.live)return;
  if(m.type==='phone:signal'&&m.data)notify(other,'signal',{call:c.id,data:m.data});
  if(m.type==='phone:text'&&typeof m.text==='string'&&!(now-me.lastDM<200)){
   const text=clean(m.text);if(!text)return;
   me.lastDM=now;
   for(const user of [id,other])notify(user,'text',{call:c.id,text,name:me.p.nick})
  }
 }
 return {handle,busy:id=>active.has(id),leave(id){const c=active.get(id);if(c)end(c,'disconnected')}}
}
