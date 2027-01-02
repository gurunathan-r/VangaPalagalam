import * as T from 'three';
import {square} from '../../shared/rail/ludo.mjs';

const _box=new T.Box3();
const _center=new T.Vector3();
const _point=new T.Vector3();
const _from=new T.Vector3();
const _to=new T.Vector3();
const _focus=new T.Vector3();
const _eye=new T.Vector3();
const _offset=new T.Vector3();
const _euler=new T.Euler();
const _normalVec=new T.Vector3();

function residentKey(person:any){
 if(!person)return undefined;
 const st=person.style;
 return st
  ?`${person.id}|${person.admin?1:0}|${st.body},${st.skin},${st.hair},${st.shirt},${st.pants},${st.shoes},${st.accessory}`
  :`${person.id}|${person.admin?1:0}|`;
}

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
   const key=residentKey(person);
   const old=occupants.get(i);
   if(old?.key===key)return;
   if(old){old.actor.scene.parent?.removeFromParent();old.actor.dispose();occupants.delete(i)}
   if(!person)return;
   const stool=root.getObjectByName(stools[i]);
   if(!stool)return;
   _box.setFromObject(stool).getCenter(_center);
   root.worldToLocal(_center);
   const actor=makeResident(person);
   const anchor=new T.Group();
   anchor.position.set(_center.x,0,_center.z);
   anchor.rotation.y=Math.atan2(-_center.x,-_center.z);
   actor.scene.userData.seatHeight=.64;
   anchor.add(actor.scene);root.add(anchor);
   actor.update(0);
   occupants.set(i,{key:key!,actor});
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
 const position=(color:number,token:number,step:number,out:T.Vector3)=>{
  const {center}=tokens[color][token];
  if(step<0)return out.copy(center);
  const [x,z]=square(color,step);
  return out.set((x-7)*.6+(token%2-.5)*.13,center.y,(z-7)*.6+(Math.floor(token/2)-.5)*.13);
 };
 function apply(m:any){
  state=m.state;syncSeats(state.seats);
  const cue=state.cue;
  if(cue&&cue.serial!==serial){
   serial=cue.serial;age=m.snapshot?10:0;
   if(cue.type==='roll'){
    const normal=normals[faces.indexOf(cue.die)];
    if(normal)landing.setFromUnitVectors(_normalVec.set(normal[0],normal[1],normal[2]),up);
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
  spin.setFromEuler(_euler.set(turn*2,turn,turn));
  die.quaternion.copy(spin).multiply(landing);
  const bounce=Math.abs(Math.sin(progress*Math.PI*3))*settle;
  die.position.set(5.6-.65*settle,.325+bounce*.9+Math.sin(progress*Math.PI)*.12,-.6*settle);
  occupants.forEach(({actor})=>actor.update(dt));
  const cue=state?.cue;
  tokens.forEach((team,color)=>team.forEach(({mesh,center},i)=>{
   const player=state?.seats[color];
   mesh.visible=!state||!!player||state.phase==='waiting';
   const step=player?.tokens[i]??-1;
   position(color,i,step,_point);
   if(cue?.type==='move'&&cue.color===color&&cue.token===i&&step===cue.to&&age<1.25){
    const count=Math.max(1,cue.to-cue.from);
    const t=Math.min(count,age/1.25*count);
    const from=cue.from+Math.floor(t),part=t%1;
    position(color,i,from,_from);
    position(color,i,Math.min(cue.to,from+1),_to);
    _point.lerpVectors(_from,_to,part);
    _point.y+=Math.sin(Math.PI*part)*.42;
   }
   mesh.position.copy(_point.sub(center));
  }));
 }
 function frame(camera:T.Camera,aspect:number,still:boolean,local=-1){
  const cue=state?.cue;
  _focus.set(0,.1,0);_eye.set(.01,14,5.2);
  if(aspect<1.3)_eye.multiplyScalar(1.3/Math.max(.65,aspect));
  if(!still&&cue?.type==='roll'&&age<1.25){
   _focus.copy(die.position);_eye.copy(_focus).add(_offset.set(-2.4,2.8,2));
  }else if(!still&&cue?.type==='move'&&age<1.65){
   const {center,mesh}=tokens[cue.color][cue.token];
   _focus.copy(center).add(mesh.position);
   _eye.copy(_focus).add(_offset.set(cue.color<2?2.4:-2.4,4.5,2.7));
  }else if(state?.phase==='waiting'&&occupants.has(local)){
   const seat=occupants.get(local)!.actor.scene.parent!.position;
   _focus.copy(seat).multiplyScalar(.8);_focus.y=1;
   _eye.copy(seat).multiplyScalar(.35);_eye.y=4.2;_eye.x+=seat.z>0?1.2:-1.2;
  }else if(!still&&state?.phase==='finished'){
   _eye.set(-4.6,8,5);
  }
  camera.position.copy(root.localToWorld(_eye));camera.lookAt(root.localToWorld(_focus));
  return true;
 }
 return {apply,update,frame};
}
