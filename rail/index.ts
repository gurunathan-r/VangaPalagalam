import {seatedResident} from './resident';
import {trainBody,insideTrain,hallCameraBlocked} from '../server/rail/geometry.mjs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {games,timetable,canBoard,nearGame,benches,nearDoor,cityStop,portal,exterior} from '../server/rail/route.mjs';
import {trainModel,board} from './station.js';
import {createTableAnimator} from './tableAnimator.js';
import {createImposterAnimator} from './imposterAnimator.js';
import {panel} from './panel';

export function railway(scene:T.Scene,city:T.Group,send:Function,toast:Function){
 const hall=new T.Group(),ride=new T.Group(),line=new T.Group();
 hall.visible=ride.visible=false;scene.add(hall,ride);city.add(line);
 let outside='street';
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
  const [train,rig,track,sign,arena,tunnel,...rooms]=await Promise.all(
   ['train','train_station','track_straight','station_board','arena','tunnel',...games.map(g=>g.size?'table_'+g.size:'imposter_room')].map(loadOne));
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
  hall.add(arena.scene,sign.scene,rig.scene);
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
  const carLight=new T.PointLight(0xffefce,4,8);ride.add(carLight);
  games.forEach((g,i)=>{
   const room=rooms[i];room.scene.position.set(g.x,-.45,g.z);hall.add(room.scene);
   const anim=g.size?createTableAnimator(room):createImposterAnimator(room);
   const seats=new Map<number,string>();
   models.set(g.size,{anim,apply(m:any){
    m.state.seats.forEach((s:any,j:number)=>{
     const key=s&&s.id!==null?JSON.stringify([s.name,s.style,s.admin]):undefined;
     if(seats.get(j)===key)return;
     if(seats.delete(j))anim.removePlayer(j);
     if(s&&s.id!==null){
      anim.addPlayer(j,seatedResident(s,room.scene.getObjectByName('Lever_'+j)));seats.set(j,key!)
     }
    });
    if(g.size){
     if(m.snapshot){
      const events:any[]=[{type:'reset'}];
      m.state.seats.forEach((s:any,seat:number)=>{if(s&&!s.alive)events.push({type:'eliminated',seat})});
      if(m.state.turn>=0)events.push({type:'turn',seat:m.state.turn});
      if(m.state.phase==='finished')events.push({type:'winner',seat:m.state.winner});
      anim.restore(events)
     }else anim.handle(m.events)
    }
    else anim.apply({...m,secondsLeft:Math.max(0,(m.end-now())/1000)})
   }})
  });
  updateModels=(t,dt)=>{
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
   const g=games.find(g=>nearGame(g,x,z));
   if(g&&!ui.active())return {label:g.size?'Balloon Drop · '+g.size+' seats':'Guess the Imposter',run:()=>send('rail',{action:'join',size:g.size})};
   return {label:'',run:()=>{}}
  }
 }
 return {load,prompt,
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
  chat(m:any){models.get(0)?.anim.talk(m.seat);ui.chat(m)},
  active:ui.active,
  update(dt:number,camera:T.Camera,p:T.Vector3,yaw:number,pitch:number,seated:boolean){
   rideX=p.x;rideZ=p.z;sitting=seated;updateModels(timetable(now()/1000),dt);
   if(space==='ride'){
    camera.position.set(p.x,seated?2.32:2.65,p.z);
    camera.position.applyMatrix4(ride.matrixWorld);
    camera.rotation.set(-pitch,yaw+ride.rotation.y,0,'YXZ')
   }
   const g=games.find(g=>g.size===ui.active()?.size);
   tableLight.intensity=g?12:0;
   if(space==='hall'&&g){
    tableLight.position.set(g.x,2.9,g.z);
    if(models.get(g.size).anim.frame(camera,(camera as T.PerspectiveCamera).aspect,reduced.matches,ui.active().seat))return;
    const radius=g.size?g.r*.77+1.55:4.45;
    camera.position.set(g.x+radius*.42,g.size?radius*.88:2.8,g.z+radius);
    camera.lookAt(g.x,g.size ? .6 : .8,g.z)
   }
  }}
}
