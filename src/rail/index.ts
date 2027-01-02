import {paintballEntrance,paintballPads} from '../../shared/rail/paintball.mjs';
import {ludoAreas} from '../../shared/rail/ludo.mjs';
import {ludoView} from './ludo';
import {domeLights} from './dome-lights';
import {seatedResident} from './resident';
import {trainBody,insideTrain,hallCameraBlocked,platformBarrier} from '../../shared/rail/geometry.mjs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {games,timetable,canBoard,nearGame,benches,nearDoor,cityStop,portal,exterior} from '../../shared/rail/route.mjs';
import {trainModel,board} from './station.js';
import {createImposterAnimator} from './imposterAnimator.js';
import {panel} from './panel';
import {createCanvasTexture} from '../utils/canvas';

function seatKey(s:any){
 if(!s||s.id===null)return undefined;
 const st=s.style;
 return st
  ?`${s.id}|${s.name}|${s.admin?1:0}|${st.body},${st.skin},${st.hair},${st.shirt},${st.pants},${st.shoes},${st.accessory}`
  :`${s.id}|${s.name}|${s.admin?1:0}|`;
}

function clearOldArenaMarkers(arena:any){
 arena.scene.traverse((node:T.Object3D)=>{
  const mesh=arena.parser.associations.get(node)?.meshes;
  // Mesh zero is the hall banner. Meshes one through six are the old game signs.
  if((mesh>=1&&mesh<=6)||node.name==='Arena_static_13')node.visible=false;
  if(!(node instanceof T.Mesh))return;
  // Preserve platform steel and wall lighting while dropping old posts and floor rings.
  const keepVertex=node.name==='Arena_static_10'?(p:T.BufferAttribute,i:number)=>p.getZ(i)<-18:
   node.name==='Arena_static_6'?(p:T.BufferAttribute,i:number)=>p.getY(i)>0:
   // The first 36 vertices are the hall slab. The rest are old raised game pads.
   node.name==='Arena_static_0'?(_p:T.BufferAttribute,i:number)=>i<36:null;
  if(!keepVertex)return;
  const geometry=node.geometry;
  const position=geometry.getAttribute('position');
  const index=geometry.getIndex();
  const kept:number[]=[];
  for(let i=0;i<(index?.count??position.count);i+=3){
   const triangle=[0,1,2].map(j=>index?index.getX(i+j):i+j);
   if(triangle.every(vertex=>keepVertex(position,vertex)))kept.push(...triangle);
  }
  geometry.setIndex(kept);
 });
}
function entranceSign(room:T.Group,name:string,capacity:string,z:number,y:number,color:string){
 const texture=createCanvasTexture(768,192,(ctx)=>{
  ctx.fillStyle='#181b2b';ctx.fillRect(0,0,768,192);
  ctx.fillStyle=color;ctx.fillRect(0,0,768,9);ctx.fillRect(0,183,768,9);
  ctx.textAlign='center';ctx.fillStyle='#fff';ctx.font='bold 52px sans-serif';ctx.fillText(name,384,83);
  ctx.fillStyle=color;ctx.font='bold 38px sans-serif';ctx.fillText(capacity,384,144);
 });
 const sign=new T.Mesh(new T.PlaneGeometry(4,.99),new T.MeshBasicMaterial({map:texture,side:T.DoubleSide}));
 sign.position.set(0,y,z);room.add(sign);
}
function addPlatformBarricades(hall:T.Group){
 const {from,to,z,base,height}=platformBarrier;
 const steel=new T.MeshStandardMaterial({color:0x24343b,roughness:.73});
 const yellow=new T.MeshStandardMaterial({color:0xeebc48,roughness:.55});
 const group=new T.Group();group.name='Arena platform barricades';hall.add(group);
 function piece(w:number,h:number,d:number,x:number,y:number,material:T.Material){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,base+y,z);
  mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
 }
 const bays=11,span=(to-from)/bays;
 for(let i=0;i<=bays;i++){
  const x=from+i*span;
  piece(.12,height,.13,x,height/2,steel);
  piece(.22,.05,.24,x,.025,steel);
  piece(.16,.15,.17,x,height-.10,yellow);
 }
 for(let i=0;i<bays;i++){
  const x=from+(i+.5)*span;
  piece(span,.10,.10,x,height-.06,yellow);
  piece(span,.065,.075,x,.40,steel);
  for(let j=-1;j<=1;j++)piece(.042,.54,.048,x+j*span/4,.67,steel);
 }
}
export function railway(scene:T.Scene,city:T.Group,send:Function,toast:Function,speech:(id:string)=>number){
 const hall=new T.Group(),ride=new T.Group(),line=new T.Group();
 hall.visible=ride.visible=false;scene.add(hall,ride);city.add(line);
 let outside='street',domeEnabled=true;
 const loader=new GLTFLoader();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const tableLight=new T.PointLight(0xffebd2,0,10,1.6);hall.add(tableLight);
 const models=new Map<number,any>();
 const ui=panel(send);
 const exit=document.createElement('button');
 exit.hidden=true;exit.onclick=()=>send('rail',{action:'exit'});
 document.getElementById('hud')!.append(exit);
 const location=document.getElementById('location')!;
 const stopName=(s:string)=>s==='street'?'West End':'Games Arena';
 let occupied=new Set<number>();
 function seatNear(x:number,z:number,yaw:number){
  let best=-1,score=Infinity;
  benches.forEach((b,i)=>{
   const dx=b.x-x,dz=b.z-z,dist=Math.hypot(dx,dz);
   const rank=dist+.35*(dx*Math.sin(yaw)+dz*Math.cos(yaw));
   if(!occupied.has(i)&&dist<1.85&&rank<score){score=rank;best=i}
  });
  return best
 }
 let body:ReturnType<typeof trainBody>;
 let offset=0,space='street',updateModels:(t:any,dt:number)=>void=()=>{},ready=false;
 const now=()=>Date.now()+offset;
 const destination=(s:string)=>s==='hall'?'West End':'Games Arena';
 function status(s:string,t:any){
  if(t.origin!==s)return 'Arrives in '+Math.ceil(t.arrival)+'s';
  if(t.open)return 'Board · '+Math.ceil(t.departure)+'s';
  return t.local<1.1?'Doors opening':'Returns in '+Math.ceil(t.arrival+47.2)+'s'
 }
 async function load(){
  const loadOne=(name:string)=>{
   const path='/models/rail/'+name+'.glb';
   return loader.loadAsync(window.LINDEN?.files[path]||path)
  };
  const [train,rig,track,sign,arena,tunnel,ludo,...rooms]=await Promise.all(
   ['train','train_station','track_straight','station_board','arena','tunnel','ludo-arena',...games.map(()=> 'imposter_room')].map(loadOne));
  const cityTrain=trainModel(train),arenaTrain=trainModel(rig);
  line.rotation.y=Math.PI;line.position.set(-64,.22,36.7);
  line.add(train.scene);
  const approach=portal-cityStop;
  for(let x=-30;x<approach;x+=10){
   const piece=track.scene.clone();piece.position.x=x;
   piece.scale.x=Math.min(1,(approach-x)/10);line.add(piece)
  }
  const stop=sign.scene.clone();stop.position.set(-55,.15,33);stop.rotation.y=Math.PI;city.add(stop);
  sign.scene.position.set(-20,1.09,-14.4);
  clearOldArenaMarkers(arena);
  hall.add(arena.scene,sign.scene,rig.scene);
  addPlatformBarricades(hall);
  const paintballSign=new T.Group();
  paintballSign.position.set(paintballEntrance.x,-.45,paintballEntrance.z);
  paintballSign.rotation.y=Math.PI;
  entranceSign(paintballSign,'Paintball','Red vs Blue · 3 rounds',0,2.9,'#ff977c');
  const postMaterial=new T.MeshStandardMaterial({color:0x26343a});
  for(const x of [-1.8,1.8]){
   const post=new T.Mesh(new T.BoxGeometry(.10,2.45,.10),postMaterial);
   post.position.set(x,1.225,0);paintballSign.add(post);
  }
  hall.add(paintballSign);
  paintballPads.forEach((pad,team)=>{
   const color=team===0?0xff5268:0x57adff;
   const material=new T.MeshBasicMaterial({color,side:T.DoubleSide});
   const ring=new T.Mesh(new T.RingGeometry(1.2,1.42,48),material);
   ring.rotation.x=-Math.PI/2;ring.position.set(pad.x,-.438,pad.z);hall.add(ring);
   const sign=new T.Group();sign.position.set(pad.x,-.45,pad.z+1.42);sign.rotation.y=Math.PI;
   entranceSign(sign,team===0?'Red team':'Blue team','E · Join queue',0,1.05,team===0?'#ff5268':'#57adff');
   hall.add(sign);
  });
  const cityBoard=board(stop),hallBoard=board(sign.scene);
  const onboard=board(train.scene),onRig=board(rig.scene);
  // Both ends use the same tunnel geometry. Leave out the pack's placeholder
  // countryside and approach rails on the city side, where the live map runs.
  const approachTunnel=tunnel.scene.clone();
  approachTunnel.traverse(o=>{
   if(/^Tunnel_static_(4|5|6|7|8|9|10)$/.test(o.name))o.visible=false
  });
  approachTunnel.position.set(approach,0,0);line.add(approachTunnel);
  tunnel.scene.position.set(portal,0,-20);hall.add(tunnel.scene);
  const lasers=domeLights(approachTunnel);
  const carLight=new T.PointLight(0xffefce,4,8);ride.add(carLight);
  games.forEach((g,i)=>{
   const room=rooms[i];room.scene.position.set(g.x,-.45,g.z);hall.add(room.scene);
   room.scene.traverse(o=>{
    if(room.parser.associations.get(o)?.meshes===0||o.name==='ImposterRoom_static_5')o.visible=false;
   });
   entranceSign(room.scene,'Guess the Imposter','3–'+g.size+' players',5.29,3.95,'#e496ff');
   const anim=createImposterAnimator(room,g.size);
   const seats=new Map<number,string>();
   models.set(g.size,{anim,apply(m:any){
    m.state.seats.forEach((s:any,j:number)=>{
     const key=seatKey(s);
     if(seats.get(j)===key)return;
     if(seats.delete(j))anim.removePlayer(j);
     if(s&&s.id!==null){
      anim.addPlayer(j,seatedResident(s,room.scene.getObjectByName('Lever_'+j),speech));seats.set(j,key!)
     }
    });
    anim.apply({...m,secondsLeft:Math.max(0,(m.end-now())/1000)})
   }})
  });
  for(const area of ludoAreas){
   const room=ludo.scene.clone(true);
   room.position.set(area.x,-.45,area.z);
   room.rotation.y=Math.PI; // Face the central walkway.
   room.getObjectByName('Sign_125')!.visible=false;
   entranceSign(room,area.name,'2–4 players',8.2,4.1,'#73edff');
   hall.add(room);
   const anim=ludoView(room,person=>seatedResident(person,undefined,speech));
   models.set(area.size,{anim,apply:anim.apply});
  }
  updateModels=(t,dt)=>{
   if(city.visible)lasers(now()/1000,domeEnabled,reduced.matches);
   carLight.visible=space==='ride';
   const world=space==='ride'?exterior(t.x):space;
   if(space==='ride'){
    outside=world;city.visible=world==='street';hall.visible=world==='hall'
   }
   const localX=t.x-cityStop;
   if(world==='street'){
    train.scene.visible=exterior(t.x)==='street';cityTrain(localX,t.door);
    cityBoard('TL-204 / GAMES ARENA',status('street',t))
   }else if(world==='hall'){
    arenaTrain(t.x,t.door);hallBoard('TL-204 / WEST END',status('hall',t));
    models.forEach(m=>m.anim.update(dt));ui.tick(now())
   }
   if(world==='street'||world==='hall'){
    const west=world==='street';
    ride.rotation.y=west?Math.PI:0;
    if(west)ride.position.set(-64-localX,.22,36.7);
    else ride.position.set(t.x,0,-20);
    ride.updateMatrixWorld(true);
    const display=west?onboard:onRig;
    display(t.local<31.1?stopName(t.origin):destination(t.origin),
     t.open?'Doors open · '+Math.ceil(t.departure)+'s':t.local<1.1?'Opening':'Arrives in '+Math.ceil(t.arrival)+'s')
   }
   if(space==='ride'){
    const here=stopName(t.origin),next=stopName(t.destination);
    const status=t.open?here+' · Doors close in '+Math.ceil(t.departure)+'s':
     t.local<1.1?here+' · Doors opening':'Next · '+next+' in '+Math.ceil(t.arrival)+'s';
    if(location.textContent!==status)location.textContent=status;
    exit.hidden=!t.open||nearDoor(rideX,rideZ)&&!sitting;
    if(!exit.hidden)exit.textContent='Get off · '+here;
    carLight.position.set(rideX,2.8,0)
   }
  };
  ready=true
 }
 let rideX=0,rideZ=0,sitting=false;
 function prompt(x:number,z:number,yaw:number){
  const t=timetable(now()/1000);
  if(space==='ride'){
   if(t.open&&nearDoor(x,z))return {label:'Get off at '+stopName(t.origin),run:exit.onclick!};
   const seat=seatNear(x,z,yaw);
   if(seat>=0)return {label:'Sit · '+(benches[seat].z>0?'platform side':'far side'),run:()=>send('rail',{action:'sit',seat})};
   return {label:'',run:()=>{}}
  }
  if(canBoard(space,x,z))return {label:status(space,t)+' · '+destination(space),run:()=>{
   if(!ready)return toast('Loading train…');
   send('rail',{action:'board'})
  }};
  if(space==='hall'){
   const ludo=ludoAreas.find(area=>nearGame(area,x,z));
   if(ludo&&!ui.active())return {label:ludo.name+' · 2–4 players',run:()=>send('rail',{action:'join',size:ludo.size})};
   const g=games.find(g=>nearGame(g,x,z));
   if(g&&!ui.active())return {label:'Guess the Imposter · '+g.size+' seats',run:()=>send('rail',{action:'join',size:g.size})};
   return {label:'',run:()=>{}}
  }
 }
 return {load,prompt,
  dome(enabled:boolean){domeEnabled=enabled},
  world:()=>space==='ride'?outside:space,
  parent:(id:string)=>id==='ride'?ride:id==='hall'?hall:id==='street'?city:scene,
  prepare(p:T.Vector3){
   body=trainBody(space,timetable(now()/1000));
   // If a train arrives while someone is crossing, clear the swept path once.
   if(space==='street'&&body&&insideTrain(body,p.x,p.z))
    p.z=body.z+(p.z>body.z?2.1:-2.1)
  },
  trainBlocked(x:number,z:number){return insideTrain(body,x,z)},
  cameraBlocked(x:number,z:number,y:number){
   return insideTrain(body,x,z,.1)||space==='hall'&&hallCameraBlocked(x,z,y)
  },
  occupancy(players:any[]){occupied=new Set(players.map(p=>p.trainSeat).filter(Number.isInteger))},
  sit(x:number,z:number,yaw:number){
   const seat=seatNear(x,z,yaw);
   if(seat<0)return toast('Move closer to an empty bench.');
   send('rail',{action:'sit',seat})
  },
  sync(time:number){offset=time-Date.now()},
  enter(s:string){
   exit.hidden=true;space=s;hall.visible=s==='hall';ride.visible=['ride','street','hall'].includes(s);
   if(!hall.visible)ui.close()
  },
  game(m:any){if(Number.isFinite(m.time))offset=m.time-Date.now();models.get(m.size)?.apply(m);ui.apply(m)},
  chat(m:any){if(ui.active()?.size!==m.size)return;models.get(m.size)?.anim.talk(m.seat);ui.chat(m)},
  active:ui.active,
  update(dt:number,camera:T.Camera,p:T.Vector3,yaw:number,pitch:number,seated:boolean){
   rideX=p.x;rideZ=p.z;sitting=seated;updateModels(timetable(now()/1000),dt);
   if(space==='ride'){
    camera.position.set(p.x,seated?2.32:2.65,p.z);
    camera.position.applyMatrix4(ride.matrixWorld);
    camera.rotation.set(-pitch,yaw+ride.rotation.y,0,'YXZ')
   }
   const active=ui.active();
   if(space==='hall'&&active?.ludo){
    tableLight.intensity=0;
    models.get(active.size)?.anim.frame(camera,(camera as T.PerspectiveCamera).aspect,reduced.matches,active.seat);
    return;
   }
   const g=games.find(g=>g.size===active?.size);
   tableLight.intensity=g?12:0;
   if(space==='hall'&&g){
    tableLight.position.set(g.x,2.9,g.z);
    if(models.get(g.size).anim.frame(camera,(camera as T.PerspectiveCamera).aspect,reduced.matches,ui.active().seat))return;
    const radius=4.45;
    camera.position.set(g.x+radius*.42,2.8,g.z+radius);
    camera.lookAt(g.x,.8,g.z)
   }
  }}
}
