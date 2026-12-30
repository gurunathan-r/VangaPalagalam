import * as T from 'three';
import {square} from '../server/rail/ludo.mjs';

export const ludoColors=['Red','Green','Yellow','Blue'];
export function ludoView(root:T.Group,makeResident?:(person:any)=>{scene:T.Group,update:(dt:number)=>void,dispose:()=>void}){
 // The imported floor and the hall floor occupy the same plane.
 root.getObjectByName('Floor_1')?.removeFromParent();
 // Resolve the room rotation and translation before sampling any mesh bounds.
 root.updateWorldMatrix(true,true);
 const occupants=new Map<number,{key:string,actor:ReturnType<NonNullable<typeof makeResident>>}>();
 const stools=['Seat0_129','Seat1_131','Seat2_133','Seat3_135'];
 function syncSeats(seats:any[]){
  if(!makeResident)return;
  root.updateWorldMatrix(true,true);
  seats.forEach((person,i)=>{
   const key=person&&JSON.stringify([person.id,person.style,person.admin]);
   const old=occupants.get(i);
   if(old?.key===key)return;
   if(old){old.actor.scene.parent?.removeFromParent();old.actor.dispose();occupants.delete(i)}
   if(!person)return;
   const stool=root.getObjectByName(stools[i]);
   if(!stool)return;
   const center=new T.Box3().setFromObject(stool).getCenter(new T.Vector3());
   root.worldToLocal(center);
   const actor=makeResident(person);
   const anchor=new T.Group();
   anchor.position.set(center.x,0,center.z);
   anchor.rotation.y=Math.atan2(-center.x,-center.z);
   actor.scene.userData.seatHeight=.64;
   anchor.add(actor.scene);root.add(anchor);
   actor.update(0);
   occupants.set(i,{key,actor});
  });
 }
 const numberMaps=Array.from({length:4},(_,i)=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=64;
  const context=canvas.getContext('2d')!;
  context.fillStyle='#182333';context.beginPath();context.arc(32,32,29,0,Math.PI*2);context.fill();
  context.fillStyle='#fff';context.font='bold 42px sans-serif';
  context.textAlign='center';context.textBaseline='middle';context.fillText(String(i+1),32,34);
  return new T.CanvasTexture(canvas);
 });
 const tokens=Array.from({length:4},(_,color)=>Array.from({length:4},(_,i)=>{
  const mesh=root.getObjectByName('Token_'+color+'_'+i)!;
  const center=new T.Box3().setFromObject(mesh).getCenter(new T.Vector3());
  root.worldToLocal(center);
  const label=new T.Sprite(new T.SpriteMaterial({map:numberMaps[i]}));
  label.position.copy(center);label.position.y+=.49;label.scale.setScalar(.27);
  mesh.add(label);
  return {mesh,center};
 }));
 // BoxGeometry face order is +X, -X, +Y, -Y, +Z, -Z.
 const faces=[3,4,1,6,2,5];
 const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
 const pips=[
  [[0,0]], [[-1,-1],[1,1]], [[-1,-1],[0,0],[1,1]],
  [[-1,-1],[1,-1],[-1,1],[1,1]],
  [[-1,-1],[1,-1],[0,0],[-1,1],[1,1]],
  [[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1]]
 ];
 const dieMaterials=faces.map(face=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#e2d5aa';ctx.fillRect(0,0,128,128);
  ctx.fillStyle='#fff5d6';ctx.fillRect(3,3,122,122);
  ctx.fillStyle='#30333b';
  for(const [x,y] of pips[face-1]){
   ctx.beginPath();ctx.arc(64+x*32,64+y*32,9,0,Math.PI*2);ctx.fill();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map,roughness:.65});
 });
 const die=new T.Mesh(new T.BoxGeometry(.6,.6,.6),dieMaterials);
 root.traverse(o=>{if(/^Dice(?:Pip)?_/.test(o.name))o.visible=false});
 die.position.set(5.6,.325,0);root.add(die);
 const up=new T.Vector3(0,1,0),landing=new T.Quaternion(),spin=new T.Quaternion();
 const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
 let state:any,age=10,serial=-1,rollAge=10;
 const position=(color:number,token:number,step:number)=>{
  const {center}=tokens[color][token];
  if(step<0)return center.clone();
  const [x,z]=square(color,step);
  return new T.Vector3((x-7)*.6+(token%2-.5)*.13,center.y,(z-7)*.6+(Math.floor(token/2)-.5)*.13);
 };
 function apply(m:any){
  state=m.state;syncSeats(state.seats);
  const cue=state.cue;
  if(cue&&cue.serial!==serial){
   serial=cue.serial;age=m.snapshot?10:0;
   if(cue.type==='roll'){
    const normal=normals[faces.indexOf(cue.die)];
    if(normal)landing.setFromUnitVectors(new T.Vector3(...normal),up);
    rollAge=m.snapshot?10:0;
   }
  }
  if(!cue){rollAge=10;landing.identity();age=10}
 }
 function update(dt:number){
  age+=dt;rollAge+=dt;
  const progress=reduced?.matches?1:Math.min(1,rollAge/.95);
  const settle=1-progress;
  const turn=2*Math.PI*(1-settle*settle);
  spin.setFromEuler(new T.Euler(turn*2,turn,turn));
  die.quaternion.copy(spin).multiply(landing);
  const bounce=Math.abs(Math.sin(progress*Math.PI*3))*settle;
  die.position.set(5.6-.65*settle,.325+bounce*.9+Math.sin(progress*Math.PI)*.12,-.6*settle);
  occupants.forEach(({actor})=>actor.update(dt));
  const cue=state?.cue;
  tokens.forEach((team,color)=>team.forEach(({mesh,center},i)=>{
   const player=state?.seats[color];
   mesh.visible=!state||!!player||state.phase==='waiting';
   const step=player?.tokens[i]??-1;
   let point=position(color,i,step);
   if(cue?.type==='move'&&cue.color===color&&cue.token===i&&step===cue.to&&age<1.25){
    const count=Math.max(1,cue.to-cue.from);
    const t=Math.min(count,age/1.25*count);
    const from=cue.from+Math.floor(t),part=t%1;
    point=position(color,i,from).lerp(position(color,i,Math.min(cue.to,from+1)),part);
    point.y+=Math.sin(Math.PI*part)*.42;
   }
   mesh.position.copy(point.sub(center));
  }));
 }
 function frame(camera:T.Camera,aspect:number,still:boolean,local=-1){
  const cue=state?.cue;
  const focus=new T.Vector3(0,.1,0),eye=new T.Vector3(.01,14,5.2);
  if(aspect<1.3)eye.multiplyScalar(1.3/Math.max(.65,aspect));
  if(!still&&cue?.type==='roll'&&age<1.25){
   focus.copy(die.position);eye.copy(focus).add(new T.Vector3(-2.4,2.8,2));
  }else if(!still&&cue?.type==='move'&&age<1.65){
   const {center,mesh}=tokens[cue.color][cue.token];
   focus.copy(center).add(mesh.position);
   eye.copy(focus).add(new T.Vector3(cue.color<2?2.4:-2.4,4.5,2.7));
  }else if(state?.phase==='waiting'&&occupants.has(local)){
   const seat=occupants.get(local)!.actor.scene.parent!.position;
   focus.copy(seat).multiplyScalar(.8);focus.y=1;
   eye.copy(seat).multiplyScalar(.35);eye.y=4.2;eye.x+=seat.z>0?1.2:-1.2;
  }else if(!still&&state?.phase==='finished'){
   eye.set(-4.6,8,5);
  }
  camera.position.copy(root.localToWorld(eye));camera.lookAt(root.localToWorld(focus));
  return true;
 }
 return {apply,update,frame};
}
