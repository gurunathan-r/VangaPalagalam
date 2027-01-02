import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export function paintballView(scene:T.Scene,send:(data:object)=>void,self:()=>string,ping:(stamp:number)=>void){
 const world=new T.Group(),hands=new T.Group();
 world.visible=false;scene.add(world);world.add(hands);
 const ui=document.createElement('section');ui.id='paintball-hud';ui.hidden=true;
 const title=document.createElement('strong'),score=document.createElement('span'),hint=document.createElement('small');
 const ready=document.createElement('button'),fire=document.createElement('button'),exit=document.createElement('button'),scopeButton=document.createElement('button');
 const health=document.createElement('div');health.className='paintball-health';
 let scoped=false;
 function scope(value:boolean){
  scoped=value&&active&&state?.phase==='round';
  scopeButton.setAttribute('aria-pressed',String(scoped));sight.classList.toggle('scoped',scoped);
 }
 scopeButton.textContent='Scope';scopeButton.onclick=()=>scope(!scoped);scopeButton.hidden=true;
 fire.textContent='Fire · F';exit.textContent='Leave paintball';
 ready.onclick=()=>send({action:'ready'});exit.onclick=()=>send({action:'leave'});
 ui.append(title,score,hint,health,ready,fire,scopeButton,exit);document.body.append(ui);
 const sight=document.createElement('div');sight.id='paintball-sight';sight.textContent='+';sight.hidden=true;document.body.append(sight);
 const loader=new GLTFLoader();
 const guns:T.Group[]=[];
 const remoteGuns=new Map<string,{team:number,mesh:T.Group}>();
 const flashes=new Map<string,number>();
 let lastPing=0,rtt:number|undefined;
 function pong(stamp:number){
  const sample=performance.now()-stamp;
  if(sample>=0&&sample<5000)rtt=rtt===undefined?sample:rtt*.7+sample*.3;
 }
 let replayStart=0,finishStart=0;
 const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
 const replayBall=new T.Mesh(new T.SphereGeometry(.13,12,8),new T.MeshBasicMaterial());
 replayBall.visible=false;world.add(replayBall);
 let state:any,active=false,available=false,lastShot=0,aim=0,aimPitch=0,localEnd=0,recoil=0;
 const paint=[0xf04c60,0x4fa4ff];
 const paintMaterials=paint.map(color=>new T.MeshBasicMaterial({color}));
 const splatMaterials=paint.map(color=>new T.MeshBasicMaterial({color,side:T.DoubleSide}));
 const ballGeometry=new T.SphereGeometry(.075,8,8);
 const splatGeometry=new T.CircleGeometry(.19,12);
 const balls:{mesh:T.Mesh,from:T.Vector3,to:T.Vector3,age:number,duration:number,team:number,hit:boolean}[]=[];
 const marks:{mesh:T.Mesh,life:number,vx?:number,vy?:number,vz?:number}[]=[];
 const presentSet=new Set<string>();
 const tmpStart=new T.Vector3(),tmpEnd=new T.Vector3(),tmpDir=new T.Vector3();
 const tmpSide=new T.Vector3(),tmpFocus=new T.Vector3(),tmpLocal=new T.Vector3(),tmpLook=new T.Vector3();
 const controlHint=()=>document.body.classList.contains('touch-controls')?'Tap Fire to shoot · Tap Scope to zoom':'Click or F to shoot · Right-click to scope';
 async function load(){
  const [arena,...models]=await Promise.all(['arena','gun-red','gun-blue'].map(name=>loader.loadAsync('/models/paintball/paintball-'+name+'.glb')));
  world.add(arena.scene);
  for(const model of models){
   model.scene.scale.setScalar(.65);model.scene.position.set(.29,-.26,-.52);
   guns.push(model.scene);hands.add(model.scene);
  }
  available=true;
 }
 function shoot(yaw=aim,pitch=aimPitch){
  if(!active||state?.phase!=='round'||eliminated(self())||performance.now()-lastShot<240)return;
  lastShot=performance.now();recoil=.09;flashes.set(self(),lastShot);send({action:'fire',yaw:yaw+Math.PI,pitch});
 }
 fire.onclick=()=>shoot();
 function enter(on:boolean){
  active=on;scope(false);world.visible=on;ui.hidden=!on;sight.hidden=!on;
  if(!on){
   state=null;replayBall.visible=false;
   for(const {mesh} of remoteGuns.values())mesh.removeFromParent();
   remoteGuns.clear();flashes.clear();rtt=undefined;lastPing=0;replayStart=finishStart=0;for(const {mesh} of [...balls,...marks]){mesh.removeFromParent()}
   balls.length=marks.length=0;
  }
 }
 function apply(data:any){
  const mine=data.roster.find((p:any)=>p.id===self());
  ui.hidden=!mine;
  if(!mine){state=null;health.replaceChildren();return}
  if(data.replay&&data.replay.at!==state?.replay?.at)replayStart=performance.now()-Math.max(0,data.now-data.replay.at);
  if(data.phase==='finished'&&state?.phase!=='finished')finishStart=performance.now();
  state=data;localEnd=Date.now()+data.end-data.now;
  guns.forEach((gun,i)=>gun.visible=i===mine?.team);
  title.textContent=(mine?.team===0?'Red team':'Blue team')+' · Paintball';
  ready.hidden=data.phase!=='waiting';
  ready.textContent=mine?.ready?'Cancel ready':data.phase==='finished'?'Ready for rematch':'Ready';
  fire.hidden=data.phase!=='round'||mine.health<=0;scopeButton.hidden=fire.hidden;sight.hidden=fire.hidden;
  if(fire.hidden)scope(false);
  health.replaceChildren(...data.roster.map((p:any)=>{
   const label=document.createElement('label');
   label.className=p.team===0?'red':'blue';
   const meter=document.createElement('meter');meter.min=0;meter.max=100;meter.value=p.health;
   label.append(p.name+(p.id===self()?' (you)':'')+' · '+p.health+' HP',meter);
   return label;
  }));
  const wins=[0,0];
  for(const [red,blue] of data.results){if(red!==blue)wins[red>blue?0:1]++}
  hint.textContent=data.phase==='finished'?(wins[0]===wins[1]?'Match tied':(wins[0]>wins[1]?'Red':'Blue')+' wins')+' · Rounds '+wins.join('–'):
   data.phase==='waiting'?data.roster.length+'/8 players · Both teams must have players ready':controlHint();
 }
 function shot(data:any){
  if(!active)return;
  if(data.shooterId!==self())flashes.set(data.shooterId,performance.now());
  const to=new T.Vector3(data.toX,data.toY??1.25,data.toZ);
  const from=new T.Vector3(data.x,1.25,data.z);
  const offset=tmpDir.subVectors(to,from).normalize().multiplyScalar(Math.min(.36,from.distanceTo(to)/2));
  from.add(offset);
  const mesh=new T.Mesh(ballGeometry,paintMaterials[data.team]??paintMaterials[0]);
  mesh.position.copy(from);world.add(mesh);
  balls.push({mesh,from,to,age:0,duration:Math.max(.035,from.distanceTo(to)/37),team:data.team,hit:data.hit});
 }
 function eliminated(id:string){return state?.roster.some((p:any)=>p.id===id&&p.health<=0)??false}
 function replaying(){return !!state?.replay&&performance.now()-replayStart<2900}
 function showsReplayTarget(id:string){return replaying()&&state.replay.targetId===id}
 function celebration(){
  return state?.phase==='finished'&&state.winner>=0&&!replaying()&&
   performance.now()-finishStart<(state.replay?9300:6400);
 }
 function celebrates(id:string){return celebration()&&state.roster.some((p:any)=>p.id===id&&p.team===state.winner)}
 function update(dt:number,camera:T.Camera,yaw:number,pitch:number,actor:(id:string)=>T.Group|undefined){
  if(!active)return;
  const now=performance.now();
  if(now-lastPing>1500){lastPing=now;ping(now)}
  presentSet.clear();
  for(const player of state?.roster??[]){
   if(player.id===self())continue;
   const avatar=actor(player.id),model=guns[player.team];
   if(!avatar||!model)continue;
   presentSet.add(player.id);
   let marker=remoteGuns.get(player.id);
   if(!marker||marker.team!==player.team){
    marker?.mesh.removeFromParent();
    const mesh=model.clone(true);world.add(mesh);
    marker={team:player.team,mesh};remoteGuns.set(player.id,marker);
   }
   const recoil=Math.max(0,1-(now-(flashes.get(player.id)??-Infinity))/120)*.09;
   marker.mesh.visible=!celebrates(player.id)&&!eliminated(player.id);
   marker.mesh.position.copy(avatar.localToWorld(tmpLocal.set(-.18,1.19,.34-recoil)));
   marker.mesh.rotation.set(-(avatar.userData.paintPitch||0),avatar.rotation.y+Math.PI,0,'YXZ');
  }
  for(const [id,marker] of remoteGuns)if(!presentSet.has(id)){
   marker.mesh.removeFromParent();remoteGuns.delete(id);flashes.delete(id);
  }
  const replay=state?.replay;
  const inReplay=replaying(),inCelebration=celebration();
  hands.visible=!inReplay&&!inCelebration&&!scoped&&!eliminated(self());
  replayBall.visible=inReplay;
  if(inReplay){
   tmpStart.set(replay.x,1.25,replay.z);tmpEnd.set(replay.toX,replay.toY??1.25,replay.toZ);
   tmpDir.subVectors(tmpEnd,tmpStart).normalize();
   tmpSide.set(-tmpDir.z,0,tmpDir.x);
   const t=reduceMotion.matches?1:Math.min(1,(performance.now()-replayStart)/2100);
   replayBall.position.copy(tmpStart).lerp(tmpEnd,t);
   replayBall.material.color.setHex(paint[replay.team]);
   camera.position.copy(replayBall.position).addScaledVector(tmpDir,-2.5).addScaledVector(tmpSide,1.35);
   camera.position.y+=2.45;
   camera.lookAt(replayBall.position);
  }else if(inCelebration){
   let winner:T.Group|undefined;
   for(const p of state.roster){
    if(p.team===state.winner){
     const found=actor(p.id);
     if(found){winner=found;break}
    }
   }
   if(winner){
    tmpFocus.copy(winner.position);tmpFocus.y+=1.15;
    tmpDir.set(Math.sin(winner.rotation.y),0,Math.cos(winner.rotation.y));
    camera.position.copy(tmpFocus).addScaledVector(tmpDir,2.5);camera.position.y+=.75;
    camera.lookAt(tmpFocus);
   }
  }
  aim=yaw;aimPitch=pitch;recoil=Math.max(0,recoil-dt*.6);
  hands.position.copy(camera.position);hands.quaternion.copy(camera.quaternion);
  hands.translateZ(recoil);
  if(state){
   if(inReplay)hint.textContent='Final scoring shot · '+replay.shooter+' tagged '+replay.target;
   else if(inCelebration)hint.textContent=(state.winner===0?'Red':'Blue')+' team wins the match!';
   else if(eliminated(self()))hint.textContent='Eliminated · Spectating until next round';
   else if(state.phase==='round')hint.textContent=controlHint();
   const clock=state.end?' · '+Math.max(0,Math.ceil((localEnd-Date.now())/1000))+'s':'';
   score.textContent=state.round?'Round '+state.round+'/3 · Red '+state.scores[0]+' – '+state.scores[1]+' Blue'+clock+(rtt===undefined?'':' · '+Math.round(rtt)+' ms'):'Three rounds · Red vs Blue';
  }
  for(let i=balls.length-1;i>=0;i--){
   const ball=balls[i];ball.age+=dt;
   const progress=Math.min(1,ball.age/ball.duration);
   ball.mesh.position.lerpVectors(ball.from,ball.to,progress);
   ball.mesh.position.y+=.5*9.8*ball.duration*ball.duration*progress*(1-progress);
   if(ball.age<ball.duration)continue;
   ball.mesh.removeFromParent();balls.splice(i,1);
   tmpDir.subVectors(ball.to,ball.from).normalize();
   const mesh=new T.Mesh(splatGeometry,splatMaterials[ball.team]??splatMaterials[0]);
   mesh.position.copy(ball.to).addScaledVector(tmpDir,-.045);
   tmpLook.copy(mesh.position).sub(tmpDir);
   mesh.lookAt(tmpLook);
   mesh.scale.set(1.25,.75,1);world.add(mesh);marks.push({mesh,life:ball.hit?.35:5});
   for(let drop=0;drop<6;drop++){
    const particle=new T.Mesh(ballGeometry,paintMaterials[ball.team]??paintMaterials[0]);
    particle.position.copy(mesh.position);particle.scale.setScalar(.25+Math.random()*.4);world.add(particle);
    marks.push({
     mesh:particle,life:.36,
     vx:-tmpDir.x*.8+(Math.random()-.5),
     vy:-tmpDir.y*.8+.6+Math.random(),
     vz:-tmpDir.z*.8+(Math.random()-.5),
    });
   }
  }
  for(let i=marks.length-1;i>=0;i--){
   const mark=marks[i];mark.life-=dt;
   if(mark.vy!==undefined){
    mark.vy-=9.8*dt;
    mark.mesh.position.x+=mark.vx!*dt;
    mark.mesh.position.y+=mark.vy*dt;
    mark.mesh.position.z+=mark.vz!*dt;
   }
   if(mark.life>0&&marks.length<=60)continue;
   mark.mesh.removeFromParent();marks.splice(i,1);
  }
 }
 return {load,enter,apply,shot,update,shoot,scope,pong,get scoped(){return scoped},eliminated,showsReplayTarget,celebrates,celebration,playerLabel(id:string,name:string){
  const player=state?.roster.find((p:any)=>p.id===id);
  return player?(player.team===0?'🔴 ':'🔵 ')+name:name;
 },get available(){return available}};
}
