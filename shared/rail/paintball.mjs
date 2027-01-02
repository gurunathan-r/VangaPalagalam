import {cover} from './paintball-cover.mjs';

export const paintballEntrance={x:0,z:16};
export const paintballPads=[{x:-2.35,z:16},{x:2.35,z:16}];
export function paintballBlocked(x,z,pad=.23){
 return Math.abs(x)>14.85-pad||Math.abs(z)>9.85-pad||
  cover.some(([a,b,c,d,low])=>low<1.65&&x>a-pad&&x<b+pad&&z>c-pad&&z<d+pad);
}

export function paintballMatch(residents,send,travel,clock=Date.now){
 const players=new Map();
 let phase='waiting',round=0,end=0,scores=[0,0],results=[],lastHit=null,replay=null,winner=-1;
 function broadcast(type,data){
  for(const id of players.keys()){
   const resident=residents.get(id);
   if(resident)send(resident.socket,type,data);
  }
 }
 function publish(){
  const roster=[...players].map(([id,r])=>({id,team:r.team,ready:r.ready,health:r.health,name:residents.get(id)?.p.nick}));
  broadcast('paintball-state',{phase,round,end,now:clock(),scores,results,roster,replay,winner});
 }
 function spawn(p,r,index){
  r.until=clock()+1800;r.health=100;
  const side=r.team===0?-1:1;
  const x=side*12,z=[-6,6,-3,7][index%4];
  Object.assign(p,{x,z,lift:0,entry:(p.entry||0)+1});
  send(residents.get(p.id).socket,'paintball-spawn',{x,z,yaw:-side*Math.PI/2});
 }
 function startRound(){
  round++;scores=[0,0];lastHit=replay=null;phase='round';end=clock()+60000;
  const slots=[0,0];
  for(const [id,r] of players){
   const p=residents.get(id).p;
   if(p.space!=='paintball')travel(p,'paintball',0,0);
   spawn(p,r,slots[r.team]++);
  }
  publish();
 }
 function reset(){
  phase='waiting';round=0;end=0;scores=[0,0];results=[];lastHit=replay=null;winner=-1;
  for(const r of players.values())r.ready=false;
 }
 function returnToHall(p,team){
  const pad=paintballPads[team];
  travel(p,'hall',pad.x,pad.z-2);
 }
 function returnAll(){
  const members=[...players];players.clear();reset();
  for(const [id,r] of members){
   const p=residents.get(id)?.p;
   if(p?.space==='paintball')returnToHall(p,r.team);
   else if(p)send(residents.get(id).socket,'paintball-state',{phase:'waiting',roster:[],scores:[0,0],results:[]});
  }
 }
 function leave(p){
  if(!players.delete(p.id))return;
  if(!players.size)reset();
  else if(phase!=='waiting'&&!playersHaveTeams()){returnAll();return}
  if(phase==='round'&&survivors().includes(0))finishRound();
  else publish();
 }
 function playersHaveTeams(){
  return new Set([...players.values()].map(r=>r.team)).size===2;
 }
 function survivors(){
  const alive=[0,0];
  for(const player of players.values())if(player.health>0)alive[player.team]++;
  return alive;
 }
 function finishRound(){
  if(phase!=='round')return;
  const alive=survivors(),health=[0,0];
  for(const player of players.values())health[player.team]+=player.health;
  const difference=alive[0]-alive[1]||health[0]-health[1];
  results.push([Number(difference>0),Number(difference<0)]);
  phase=round===3?'finished':'break';
  replay=lastHit?{...lastHit,round,at:clock()}:null;
  if(round===3){
   const wins=results.reduce(([red,blue],[r,b])=>[red+r,blue+b],[0,0]);
   winner=wins[0]===wins[1]?-1:wins[0]>wins[1]?0:1;
  }
  end=clock()+(round===3?10000:4500);publish();
 }
 function tick(){
  if(!end||clock()<end)return;
  if(phase==='round')finishRound();
  else if(phase==='break')startRound();
  else if(phase==='finished')returnAll();
 }
 function request(p,d){
  const resident=residents.get(p.id);
  const notice=text=>send(resident.socket,'notice',text);
  if(d?.action==='join'){
   const team=d.team,pad=paintballPads[team];
   if(!Number.isInteger(team)||!pad||p.space!=='hall'||p.game!=null||Math.hypot(p.x-pad.x,p.z-pad.z)>1.65)return;
   if(phase!=='waiting')return notice('A paintball match is already running.');
   if(players.get(p.id)?.team===team)return;
   if([...players.values()].filter(r=>r.team===team).length>=4)return notice('That team is full.');
   players.set(p.id,{team,ready:false,health:100,until:0,shot:0});publish();return;
  }
  const r=players.get(p.id);
  if(!r)return;
  if(d?.action==='leave'){
   const inMatch=p.space==='paintball';
   leave(p);
   if(inMatch)returnToHall(p,r.team);
   else send(resident.socket,'paintball-state',{phase:'waiting',roster:[],scores:[0,0],results:[]});
   return;
  }
  if(d?.action==='ready'&&phase==='waiting'&&p.space==='hall'){
   const pad=paintballPads[r.team];
   if(Math.hypot(p.x-pad.x,p.z-pad.z)>1.65)return notice('Stand in your team’s circle to ready up.');
   r.ready=!r.ready;
   if(playersHaveTeams()&&[...players.values()].every(player=>player.ready))startRound();
   else publish();
   return;
  }
  if(p.space!=='paintball')return;
  const now=clock();
  if(d?.action!=='fire'||phase!=='round'||r.health<=0||now>=end||now<r.until||now-r.shot<240||!Number.isFinite(d.yaw))return;
  r.shot=now;
  const pitch=Number.isFinite(d.pitch)?Math.max(-1.2,Math.min(1.2,d.pitch)):0;
  const dx=Math.sin(d.yaw)*Math.cos(pitch),dz=Math.cos(d.yaw)*Math.cos(pitch),dy=-Math.sin(pitch);
  const targets=[];
  for(const [id,opponent] of players){
   const target=residents.get(id)?.p;
   if(opponent.team!==r.team&&opponent.health>0&&opponent.until<=now&&target)targets.push([id,opponent,target]);
  }
  let x=p.x,y=1.25,z=p.z,hit=null;
  for(let distance=.18;distance<=22;distance+=.18){
   x=p.x+dx*distance;z=p.z+dz*distance;
   y=1.25+dy*distance-4.9*(distance/37)**2;
   if(y<=0||Math.abs(x)>14.85||Math.abs(z)>9.85||
      cover.some(([a,b,c,d,low,high])=>x>a&&x<b&&z>c&&z<d&&y>=low&&y<=high))break;
   hit=targets.find(([, ,target])=>y>=.12&&y<=1.72+(target.lift||0)&&Math.hypot(x-target.x,z-target.z)<.48);
   if(hit)break;
  }
  const shot={shooterId:p.id,x:p.x,z:p.z,toX:x,toY:Math.max(.02,y),toZ:z,team:r.team,hit:!!hit};
  broadcast('paintball-shot',shot);
  if(hit){
   lastHit={...shot,shooter:p.nick,target:residents.get(hit[0]).p.nick,targetId:hit[0]};
   hit[1].health=Math.max(0,hit[1].health-5);
   if(hit[1].health===0){
    scores[r.team]++;
    if(survivors().includes(0)){finishRound();return}
   }
   publish();
  }
 }
 function move(p,x,z){
  if(!(players.get(p.id)?.health>0)||paintballBlocked(x,z))return;
  const distance=Math.hypot(x-p.x,z-p.z);
  if(distance>2)return;
  for(let t=.2;t<1;t+=.2)if(paintballBlocked(p.x+(x-p.x)*t,p.z+(z-p.z)*t))return;
  p.x=x;p.z=z;
 }
 return {request,tick,leave,move,queuePosition(p,x,z){
  const r=players.get(p.id);
  if(phase!=='waiting'||!r)return;
  const pad=paintballPads[r.team];
  if(Math.hypot(x-pad.x,z-pad.z)<=1.9)return;
  leave(p);
  send(residents.get(p.id).socket,'paintball-state',{phase:'waiting',roster:[],scores:[0,0],results:[]});
 }};
}
