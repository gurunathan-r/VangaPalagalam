import * as T from 'three';
import {scooterSkids} from './scooter-skids';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {shortestAngle} from '../utils/math';

type Rider={id:string,scooter?:string,driver?:string,passenger?:string,x:number,z:number,yaw:number,kph:number,lean?:number,wheel?:number,drift?:boolean};
type Vehicle={owner:string,driver:string|null,locked:boolean,x:number,z:number,yaw:number};
type Clip={source:AudioBufferSourceNode,gain:GainNode};
type Bike={model:T.Group,mixer:T.AnimationMixer,materials:T.Material[],lastEngineLevel:number,lastPlaybackRate:number,steering?:T.Group,engine?:Clip,start?:Clip,horn?:Clip};
export function garage(city:T.Group,send:Function,toast:Function,blocked:(x:number,z:number,floorY?:number)=>boolean,enabled:()=>boolean){
 const bikes=new Map<string,Bike>(),skids=scooterSkids(city);
 let audioContext:AudioContext|undefined;
 const context=()=>audioContext;
 const hud=document.createElement('div');hud.id='speedo';hud.hidden=true;
 const hornLabel=()=>document.body.classList.contains('touch-controls')?'Horn':'Horn · H';
 hud.innerHTML='<small>CITY SCOOTER</small><div><b>0</b> km/h</div><meter min="0" max="54"></meter><button></button>';
 document.body.append(hud);
 const title=hud.querySelector('small')!;
 const speed=hud.querySelector('b')!,meter=hud.querySelector('meter')!,horn=hud.querySelector('button')!;
 horn.textContent=hornLabel();
 const asset=new GLTFLoader().loadAsync('/scooter/scooter.glb').catch(()=>null);
 let riders:Rider[]=[],vehicles:Vehicle[]=[],me='',driver='',velocity=0,heading=0,travelHeading=0,wheel=0,drifting=false;
 const bikeId=(r:Rider)=>r.scooter??r.id;
 const driving=()=>!!driver&&driver===me;
 const leave=()=>send('scooter',{action:'leave'});
 function honk(){if(driving()){preload();send('scooter',{action:'horn'})}}
 horn.onclick=honk;
 type Sound='start'|'ride'|'horn';
 const buffers=new Map<Sound,Promise<AudioBuffer|null>>();
 function loadSound(name:Sound,ctx:AudioContext){
  let pending=buffers.get(name);
  if(!pending){
   pending=fetch('/scooter/'+name+'.wav').then(response=>{
    if(!response.ok)throw new Error('HTTP '+response.status);
    return response.arrayBuffer();
   }).then(data=>ctx.decodeAudioData(data)).catch(error=>{
    buffers.delete(name);console.warn('Scooter audio:',name,error);return null;
   });
   buffers.set(name,pending);
  }
  return pending;
 }
 function preload(){
  if(!enabled())return;
  try{
   const ctx=audioContext??=new AudioContext();
   if(ctx.state!=='running')void ctx.resume().catch(()=>{});
   for(const sound of ['start','ride','horn'] as const)void loadSound(sound,ctx);
  }catch(error){console.warn('Could not open scooter audio:',error)}
 }
 function play(buffer:AudioBuffer,ctx:AudioContext,volume:number,loop=false):Clip{
  const source=ctx.createBufferSource(),gain=ctx.createGain();
  source.buffer=buffer;source.loop=loop;gain.gain.value=volume;
  source.connect(gain);gain.connect(ctx.destination);
  source.onended=()=>{source.disconnect();gain.disconnect()};
  source.start();
  return {source,gain};
 }
 function stop(clip?:Clip){if(clip){try{clip.source.stop()}catch{}}}
 async function oneShot(id:string,bike:Bike,key:'start'|'horn',level:number){
  const ctx=context();
  if(!ctx||!enabled()||attenuation(id)<=.005)return;
  const buffer=await loadSound(key,ctx);
  if(!buffer||!enabled()||bikes.get(id)!==bike||attenuation(id)<=.005)return;
  stop(bike[key]);bike[key]=play(buffer,ctx,level*attenuation(id));
 }
 const pendingEngines=new Set<Bike>();
 async function startEngine(id:string,bike:Bike,ctx:AudioContext){
  if(pendingEngines.has(bike))return;
  pendingEngines.add(bike);
  const buffer=await loadSound('ride',ctx);
  pendingEngines.delete(bike);
  if(buffer&&bikes.get(id)===bike&&enabled())bike.engine=play(buffer,ctx,0,true);
 }
 function remove(id:string){
  const bike=bikes.get(id);if(!bike)return;
  bike.model.removeFromParent();
  bike.mixer.stopAllAction();
  bike.mixer.uncacheRoot(bike.model);
  for(const material of bike.materials)material.dispose();
  bike.materials.length=0;
  for(const clip of [bike.engine,bike.start,bike.horn])stop(clip);
  bikes.delete(id);skids.forget(id)
 }
 async function add(id:string){
  const glb=await asset;
  if(!glb||bikes.has(id)||!hasBike(id))return;
  const model=glb.scene.clone(true),mixer=new T.AnimationMixer(model);
  const materials:T.Material[]=[];
  const lamps:T.SpotLight[]=[];
  model.traverse(o=>{if(o instanceof T.SpotLight)lamps.push(o);if(o instanceof T.Mesh){
   const tune=(material:T.Material)=>{
    const m=material.clone();
    if(m instanceof T.MeshStandardMaterial){
     m.roughness=Math.max(m.roughness,.62);
     m.metalness=Math.min(m.metalness,.12);
     m.emissive.set(0,0,0);
     m.emissiveIntensity=0;
    }
    materials.push(m);
    return m
   };
   o.material=Array.isArray(o.material)?o.material.map(tune):tune(o.material);
   o.castShadow=true;o.receiveShadow=true
  }});
  for(const lamp of lamps){
   const target=new T.Object3D();target.position.set(0,1.01,1.75);model.add(target);
   lamp.target=target;lamp.distance=16;lamp.intensity=10
  }
  model.scale.setScalar(1);
  mixer.clipAction(glb.animations[0]).play();
  const front=model.getObjectByName('FrontWheel');
  let steering:T.Group|undefined;
  if(front?.parent){
   steering=new T.Group();steering.position.copy(front.position);
   front.parent.add(steering);front.position.set(0,0,0);steering.add(front)
  }
  const bike:Bike={model,mixer,materials,lastEngineLevel:-1,lastPlaybackRate:-1,steering};
  bikes.set(id,bike);city.add(model);
  if(riders.some(r=>r.driver===r.id&&bikeId(r)===id))void oneShot(id,bike,'start',.7)
 }
 function attenuation(id:string){
  const rider=riders.find(r=>r.driver===r.id&&bikeId(r)===id),listener=riders.find(r=>r.id===me);
  if(!rider||!listener)return 0;
  const d=Math.hypot(rider.x-listener.x,rider.z-listener.z);
  return d>34?0:1/(1+(d/8)**2)
 }
 function hasBike(id:string){
  return vehicles.some(vehicle=>vehicle.owner===id)||riders.some(r=>r.driver===r.id&&bikeId(r)===id)
 }
 function reconcile(){
  for(const id of bikes.keys())if(!hasBike(id))remove(id);
  for(const vehicle of vehicles)if(!bikes.has(vehicle.owner))void add(vehicle.owner);
  for(const rider of riders)if(rider.driver===rider.id&&!bikes.has(bikeId(rider)))void add(bikeId(rider))
 }
 function syncVehicles(snapshot:Vehicle[]){vehicles=snapshot;reconcile()}
 function sync(players:Rider[],self:string){
  riders=players;me=self;
  const local=players.find(p=>p.id===me),next=local?.driver||'';
  const changed=driver!==next;
  if(changed){driver=next;velocity=0;heading=travelHeading=local?.yaw??0;wheel=0;drifting=false}
  hud.hidden=!driver;horn.hidden=!driving();
  horn.textContent=hornLabel();
  reconcile();
  return changed
 }
 function clear(x:number,z:number,a:number,floorY?:number){
  for(const offset of [-.65,-.2,.3,.8,1.07]){
   if(blocked(x+offset*Math.sin(a),z+offset*Math.cos(a),floorY))return false
  }
  return true
 }
 function drive(dt:number,gas:number,steer:number,handbrake:boolean,actor:T.Group){
  if(!driving())return 0;
  const p=actor.position;
  const floorY:number|undefined=actor.userData.floorY;
  wheel=T.MathUtils.damp(wheel,-steer*.5,14,dt);
  const target=handbrake?0:gas>0?15:gas<0?-3:0;
  const rate=handbrake?(!steer?13:6):gas===0?5:velocity*gas<0?15:7;
  velocity+=T.MathUtils.clamp(target-velocity,-rate*dt,rate*dt);
  if(target===0&&Math.abs(velocity)<.35)velocity=0;
  drifting=handbrake&&Math.abs(velocity)>2.5;
  if(Math.abs(velocity)<=.07){
   travelHeading=heading;actor.rotation.y=heading;actor.userData.scooterLean=0;
   return 0
  }
  let turn=wheel*dt*(drifting?5.8:3.7)*Math.min(1,Math.abs(velocity)/2)*Math.sign(velocity);
  if(!clear(p.x,p.z,heading+turn,floorY))turn=0;
  const nextHeading=heading+turn;
  const grip=drifting?2.8:18;
  const slip=shortestAngle(nextHeading-travelHeading);
  const nextTravel=travelHeading+slip*(1-Math.exp(-grip*dt));
  const startX=p.x,startZ=p.z;
  const steps=Math.ceil(Math.abs(velocity)*dt/.16);
  for(let i=0;i<steps;i++){
   const step=velocity*dt/steps,x=p.x+step*Math.sin(nextTravel),z=p.z+step*Math.cos(nextTravel);
   if(!clear(x,z,nextHeading,floorY)){velocity=0;drifting=false;break}
   p.x=x;p.z=z
  }
  if(p.x!==startX||p.z!==startZ){heading=nextHeading;travelHeading=nextTravel}
  else{turn=0;travelHeading=heading}
  actor.rotation.y=heading;
  actor.userData.scooterLean=T.MathUtils.clamp(wheel*.84*(Math.abs(velocity)/5),-.42,.42);
  return turn
 }
 function update(dt:number,actor:(id:string)=>T.Group|undefined,floor:(x:number,z:number,previous?:number)=>number){
  skids.update(dt);
  for(const v of vehicles){
   if(v.driver)continue;
   const b=bikes.get(v.owner);if(!b)continue;
   b.model.position.set(v.x+.2*Math.sin(v.yaw),floor(v.x,v.z),v.z+.2*Math.cos(v.yaw));
   b.model.rotation.y=v.yaw;
   if(b.steering)b.steering.rotation.y=0;
   skids.forget(v.owner);
   for(const clip of [b.engine,b.start,b.horn])stop(clip);
   b.engine=b.start=b.horn=undefined;
   b.lastEngineLevel=-1;b.lastPlaybackRate=-1
  }
  for(const r of riders){
   if(!r.driver||r.driver!==r.id)continue;
   const g=actor(r.id);if(!g)continue;
   const kph=r.id===me?Math.abs(velocity)*3.6:r.kph;
   const a=g.rotation.y,{x,z}=g.position;
   const prevFloor:number|undefined=g.userData.floorY;
   if(r.passenger){
    const rear=actor(r.passenger);
    if(rear){rear.position.set(x-.45*Math.sin(a),g.position.y+.025,z-.45*Math.cos(a));rear.rotation.y=a}
   }
   if(driver===r.id){
    const value=String(Math.round(kph));
    if(speed.textContent!==value){speed.textContent=value;meter.value=Math.round(kph)}
    const label=driving()?(r.passenger?'TWO RIDERS':'CITY SCOOTER'):'PASSENGER';
    if(title.textContent!==label)title.textContent=label
   }
   if(r.id===me)r.lean=g.userData.scooterLean||0;
   const id=bikeId(r),b=bikes.get(id);if(!b)continue;
   b.model.position.set(x+.2*Math.sin(a),floor(x,z,prevFloor),z+.2*Math.cos(a));b.model.rotation.y=a;
   if(b.steering)b.steering.rotation.y=r.id===me?wheel:r.wheel??0;
   const skid=r.id===me?drifting:!!r.drift;
   b.mixer.update(skid?0:dt*(r.id===me?velocity:kph/3.6)/1.48);
   const rearX=x-.35*Math.sin(a),rearZ=z-.35*Math.cos(a);
   skids.track(id,rearX,floor(rearX,rearZ,prevFloor),rearZ,skid);
   const volume=enabled()?attenuation(id):0;
   if(b.start)b.start.gain.gain.value=volume*.7;
   if(b.horn)b.horn.gain.gain.value=volume*.75;
   const engineLevel=volume*.4*Math.min(1,kph/6);
   const ctx=context();
   if(ctx){
    if(b.engine){
     if(Math.abs(engineLevel-b.lastEngineLevel)>=.002){
      b.lastEngineLevel=engineLevel;
      b.engine.gain.gain.setTargetAtTime(engineLevel,ctx.currentTime,.06);
     }
     const rate=.7+.55*Math.min(1,kph/54);
     if(Math.abs(rate-b.lastPlaybackRate)>=.005){
      b.lastPlaybackRate=rate;
      b.engine.source.playbackRate.value=rate;
     }
    }else if(engineLevel>.004)void startEngine(id,b,ctx);
   }
  }
 }
 return {sync,syncVehicles,drive,update,honk,preload,get active(){return !!driver},get isDriving(){return driving()},get kph(){return Math.abs(velocity)*3.6},get wheel(){return wheel},get drifting(){return drifting},
  beep(id:string){
   const rider=riders.find(r=>r.id===id),key=rider?bikeId(rider):id;
   const b=bikes.get(key);if(b)void oneShot(key,b,'horn',.75)
  },
  menu(actor:T.Group,yaw:number,available:boolean){
   const owned=vehicles.find(v=>v.owner===me);
   const lock=owned?{label:owned.locked?'Unlock scooter':'Lock scooter',run:()=>send('scooter',{action:'lock',locked:!owned.locked})}:undefined;
   if(driver)return {label:'Get off scooter',run:leave,lock};
   return {label:owned?'Spawn new scooter':'Spawn scooter',lock,async run(){
    if(!available)return toast('Stand outside on a clear street first.');
    const {x,z}=actor.position;
    if(!clear(x,z,yaw+Math.PI,actor.userData.floorY))return toast('Move to an open stretch of road.');
    preload();
    if(!await asset)return toast('Scooter model unavailable.');
    send('scooter',{action:'spawn',yaw:yaw+Math.PI})
   }}
  },
  prompt(x:number,z:number){
   if(driver)return {label:'Get off scooter',run:leave};
   const close=(r:{x:number,z:number})=>Math.hypot(x-r.x,z-r.z)<2.35;
   const parked=vehicles.find(v=>!v.driver&&close(v));
   if(parked){
    if(parked.locked&&parked.owner!==me)return {label:'Scooter locked',run:()=>toast('That scooter is locked.')};
    return {label:'Ride scooter',run:()=>{preload();send('scooter',{action:'join',owner:parked.owner})}}
   }
   const d=riders.find(r=>r.driver===r.id&&!r.passenger&&r.kph<=1&&close(r));
   if(d){
    const vehicle=vehicles.find(v=>v.owner===bikeId(d));
    if(vehicle?.locked&&vehicle.owner!==me)return {label:'Scooter locked',run:()=>toast('That scooter is locked.')};
    return {label:'Ride on back',run:()=>{preload();send('scooter',{action:'join',driver:d.id})}}
   }
  }
 }
}
