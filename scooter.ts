import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

type Rider={id:string,driver?:string,passenger?:string,x:number,z:number,yaw:number,kph:number,lean?:number};
type Clip={source:AudioBufferSourceNode,gain:GainNode};
type Bike={model:T.Group,mixer:T.AnimationMixer,engine?:Clip,start?:Clip,horn?:Clip};
export function garage(city:T.Group,send:Function,toast:Function,blocked:(x:number,z:number)=>boolean,enabled:()=>boolean){
 const bikes=new Map<string,Bike>();
 let audioContext:AudioContext|undefined;
 const context=()=>audioContext;
 const hud=document.createElement('div');hud.id='speedo';hud.hidden=true;
 hud.innerHTML='<small>CITY SCOOTER</small><div><b>0</b> km/h</div><meter min="0" max="54"></meter><button>Horn · H</button>';
 document.body.append(hud);
 const title=hud.querySelector('small')!;
 const speed=hud.querySelector('b')!,meter=hud.querySelector('meter')!,horn=hud.querySelector('button')!;
 const asset=new GLTFLoader().loadAsync('/scooter/scooter.glb').catch(()=>null);
 let riders:Rider[]=[],me='',driver='',velocity=0,heading=0;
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
  bike.model.removeFromParent();bike.mixer.stopAllAction();
  for(const clip of [bike.engine,bike.start,bike.horn])stop(clip);
  bikes.delete(id)
 }
 async function add(id:string){
  const glb=await asset;
  if(!glb||bikes.has(id)||!riders.some(r=>r.id===id&&r.driver===id))return;
  const model=glb.scene.clone(true),mixer=new T.AnimationMixer(model);
  const lamps:T.SpotLight[]=[];
  model.traverse(o=>{if(o instanceof T.SpotLight)lamps.push(o);if(o instanceof T.Mesh){
   const tune=(material:T.Material)=>{
    const m=material.clone();
    if('roughness' in m)m.roughness=Math.max(m.roughness,.62);
    if('metalness' in m)m.metalness=Math.min(m.metalness,.12);
    if('emissive' in m){m.emissive.set(0,0,0);m.emissiveIntensity=0}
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
  const bike:Bike={model,mixer};
  bikes.set(id,bike);city.add(model);
  void oneShot(id,bike,'start',.7)
 }
 function attenuation(id:string){
  const rider=riders.find(r=>r.id===id),listener=riders.find(r=>r.id===me);
  if(!rider||!listener)return 0;
  const d=Math.hypot(rider.x-listener.x,rider.z-listener.z);
  return d>34?0:1/(1+(d/8)**2)
 }
 function sync(players:Rider[],self:string){
  riders=players;me=self;
  const local=players.find(p=>p.id===me),next=local?.driver||'';
  const changed=driver!==next;
  if(changed){driver=next;velocity=0;heading=local?.yaw??0}
  hud.hidden=!driver;horn.hidden=!driving();
  for(const id of bikes.keys())if(!players.some(p=>p.id===id&&p.driver===id))remove(id);
  for(const p of players)if(p.driver===p.id&&!bikes.has(p.id))void add(p.id);
  return changed
 }
 function clear(x:number,z:number,a:number){
  for(const offset of [-.65,-.2,.3,.8,1.07]){
   if(blocked(x+offset*Math.sin(a),z+offset*Math.cos(a)))return false
  }
  return true
 }
 function drive(dt:number,gas:number,steer:number,actor:T.Group){
  if(!driving())return 0;
  const p=actor.position;
  const target=gas>0?15:gas<0?-3:0;
  const rate=gas===0?5:velocity*gas<0?15:7;
  velocity+=T.MathUtils.clamp(target-velocity,-rate*dt,rate*dt);
  let turn=-steer*dt*1.85*(velocity<0?-1:1);
  if(clear(p.x,p.z,heading+turn))heading+=turn;else turn=0;
  actor.rotation.y=heading;
  const lean=T.MathUtils.clamp(-steer*.42*(Math.abs(velocity)/5),-.42,.42);
  actor.userData.scooterLean=lean;
  const steps=Math.ceil(Math.abs(velocity)*dt/.16);
  for(let i=0;i<steps;i++){
   const step=velocity*dt/steps,x=p.x+step*Math.sin(heading),z=p.z+step*Math.cos(heading);
   if(!clear(x,z,heading)){velocity=0;break}
   p.x=x;p.z=z
  }
  return turn
 }
 function update(dt:number,actor:(id:string)=>T.Group|undefined,floor:(x:number,z:number)=>number){
  for(const r of riders){
   if(!r.driver||r.driver!==r.id)continue;
   const g=actor(r.id);if(!g)continue;
   const kph=r.id===me?Math.abs(velocity)*3.6:r.kph;
   const a=g.rotation.y,{x,z}=g.position;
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
   const b=bikes.get(r.id);if(!b)continue;
   b.model.position.set(x+.2*Math.sin(a),floor(x,z),z+.2*Math.cos(a));b.model.rotation.y=a;
   b.mixer.update(dt*(r.id===me?velocity:kph/3.6)/1.48);
   const volume=enabled()?attenuation(r.id):0;
   if(b.start)b.start.gain.gain.value=volume*.7;
   if(b.horn)b.horn.gain.gain.value=volume*.75;
   const engineLevel=volume*.4*Math.min(1,kph/6);
   const ctx=context();
   if(ctx){
    if(b.engine){
     b.engine.gain.gain.setTargetAtTime(engineLevel,ctx.currentTime,.06);
     b.engine.source.playbackRate.value=.7+.55*Math.min(1,kph/54);
    }else if(engineLevel>.004)void startEngine(r.id,b,ctx);
   }
  }
 }
 return {sync,drive,update,honk,preload,get active(){return !!driver},get kph(){return Math.abs(velocity)*3.6},
  beep(id:string){const b=bikes.get(id);if(b)void oneShot(id,b,'horn',.75)},
  menu(actor:T.Group,yaw:number,available:boolean){
   if(driver)return {label:driving()?'Return scooter':'Leave scooter',run:leave};
   return {label:'Spawn scooter',async run(){
    if(!available)return toast('Stand outside on a clear street first.');
    const {x,z}=actor.position;
    if(!clear(x,z,yaw+Math.PI))return toast('Move to an open stretch of road.');
    preload();
    if(!await asset)return toast('Scooter model unavailable.');
    send('scooter',{action:'spawn',yaw:yaw+Math.PI})
   }}
  },
  prompt(x:number,z:number){
   if(driver)return {label:driving()?'Return scooter':'Get off scooter',run:leave};
   const d=riders.find(r=>r.driver===r.id&&!r.passenger&&r.kph<=1&&Math.hypot(x-r.x,z-r.z)<2.35);
   if(d)return {label:'Ride on back',run:()=>{preload();send('scooter',{action:'join',driver:d.id})}}
  }
 }
}
