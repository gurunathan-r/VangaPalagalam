import * as T from 'three';
import anchors from '../../shared/kct-doors.json';
import {insideKctLift,kctLift,kctLiftPosition} from '../../shared/kct-lift.mjs';
import {createCanvasTexture} from '../utils/canvas';

type Trip={from:number,to:number,start:number,duration:number};
type Toggle={id:number,open:boolean};
type Door={id:number,x:number,y:number,z:number,width:number,height:number,root:T.Group,angle:number,cos:number,sin:number,open:boolean,swing:number};
const doorCellSize=4;
const doorCellKey=(cx:number,cz:number)=>(cx+16384)*32768+(cz+16384);

export function kctInteract(){
 const doors:Door[]=[];
 const doorGrid=new Map<number,Door[]>();
 const state=new Set<number>();
 let trip:Trip={from:0,to:0,start:0,duration:0};
 let clockOffset=Date.now()-performance.now(),ready=false;
 const rig=new T.Group(),car=new T.Group();
 const metal=new T.MeshStandardMaterial({color:0x414e51,roughness:.5});
 const gold=new T.MeshStandardMaterial({color:0xd6af65,roughness:.4});
 const landingDoors:T.Mesh[]=[];
 const doorMaterials=[
  new T.MeshStandardMaterial({color:0x543626,roughness:.64}),
  new T.MeshStandardMaterial({color:0x7f583d,roughness:.6})
 ];
 const doorGeo=new T.BoxGeometry(1,1,1),knobGeo=new T.SphereGeometry(.07,8,6);
 const box=(parent:T.Group,w:number,h:number,d:number,x:number,y:number,z:number,material:T.Material)=>{
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
 };
 const shaftFront=kctLift.z-kctLift.halfDepth;
 const halfWidth=kctLift.halfWidth;
 function mount(parent:T.Group){
  for(const [id,[x,y,z,width,height]] of Object.entries(anchors)){
   const root=new T.Group();root.position.set(x-width/2,y,z);
   const panel=new T.Mesh(doorGeo,doorMaterials[Number(id)%2]);
   panel.scale.set(width-.035,height-.08,.09);
   panel.position.set(width/2,height/2,0);root.add(panel);
   for(const side of [-1,1]){
    const knob=new T.Mesh(knobGeo,gold);
    knob.position.set(width-.19,1.13,side*.095);root.add(knob);
   }
   // The two rows of classroom doors swing away from the corridor.
   const swing=z<104.75?1:-1;
   const open=state.has(Number(id)),angle=open?swing*Math.PI*.55:0;
   root.rotation.y=angle;rig.add(root);
   const door:Door={id:Number(id),x,y,z,width,height,root,open,angle,cos:Math.cos(angle),sin:Math.sin(angle),swing};
   doors.push(door);
   const pad=width+.22;
   const x0=Math.floor((x-pad)/doorCellSize),x1=Math.floor((x+pad)/doorCellSize);
   const z0=Math.floor((z-pad)/doorCellSize),z1=Math.floor((z+pad)/doorCellSize);
   for(let cx=x0;cx<=x1;cx++)for(let cz=z0;cz<=z1;cz++){
    const key=doorCellKey(cx,cz);
    const list=doorGrid.get(key);
    if(list)list.push(door);else doorGrid.set(key,[door]);
   }
  }
  const {x,z,halfDepth,floors}=kctLift;
  const height=floors.at(-1)!-floors[0]+3.2,mid=floors[0]+height/2;
  for(const side of [-1,1])box(rig,.14,height,halfDepth*2,x+side*halfWidth,mid,z,metal);
  box(rig,halfWidth*2,height,.14,x,mid,z+halfDepth,metal);
  box(rig,halfWidth*2,.12,halfDepth*2,x,floors[0]-.08,z,metal);
  box(car,halfWidth*2-.16,.17,halfDepth*2-.16,0,-.085,0,gold);
  box(car,halfWidth*2-.16,.14,halfDepth*2-.16,0,2.85,0,metal);
  car.position.set(x,floors[0],z);rig.add(car);
  const floorLabel=(label:string)=>{
   const map=createCanvasTexture(256,64,ctx=>{
    ctx.fillStyle='#253438';ctx.fillRect(0,0,256,64);
    ctx.fillStyle='#fff1cb';ctx.textAlign='center';ctx.font='600 30px system-ui';ctx.fillText(label,128,43);
   });
   return new T.Mesh(new T.PlaneGeometry(1.9,.475),new T.MeshBasicMaterial({map,side:T.DoubleSide}));
  };
  floors.forEach((y,i)=>{
   box(rig,halfWidth*2,.16,.19,x,y+4.32,shaftFront,gold);
   const sign=floorLabel(i===0?'LIFT · G':'LIFT · '+i);
   sign.position.set(x,y+4.64,shaftFront-.11);rig.add(sign);
   landingDoors.push(box(rig,halfWidth*2,4.24,.10,x,y+2.12,shaftFront,metal));
  });
  parent.add(rig);ready=true;
 }
 function maskShaft(material:T.Material){
  material.onBeforeCompile=shader=>{
   shader.uniforms.kctShaftXZ={value:new T.Vector4(kctLift.x,kctLift.z,halfWidth,kctLift.halfDepth)};
   shader.uniforms.kctShaftY={value:new T.Vector2(kctLift.floors[0]-.16,kctLift.floors.at(-1)!+4.25)};
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 kctWorld;')
    .replace('#include <worldpos_vertex>','#include <worldpos_vertex>\nkctWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
    '#include <common>\nvarying vec3 kctWorld;\nuniform vec4 kctShaftXZ;\nuniform vec2 kctShaftY;')
    .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
    if(all(lessThan(abs(kctWorld.xz-kctShaftXZ.xy),kctShaftXZ.zw)) &&
       kctWorld.y>kctShaftY.x && kctWorld.y<kctShaftY.y) discard;`);
  };
  material.customProgramCacheKey=()=>'kct-lift-shaft';
 }
 function liftState(next:Trip,serverTime:number){
  trip=next;clockOffset=serverTime-performance.now();
 }
 function syncDoors(open:number[]){
  state.clear();for(const id of open)state.add(id);
  for(const door of doors)door.open=state.has(door.id);
 }
 function syncDoor({id,open}:Toggle){
  if(open)state.add(id);else state.delete(id);
  const door=doors.find(d=>d.id===id);if(door)door.open=open;
 }
 const position=()=>kctLiftPosition(trip,performance.now()+clockOffset);
 function update(dt:number,viewer:T.Vector3,feet:number){
  if(!ready)return;
  const lift=position();car.position.y=lift.y;
  landingDoors.forEach((gate,i)=>gate.visible=lift.moving||i!==lift.floor);
  for(const door of doors){
   door.root.visible=Math.abs(viewer.x-door.x)<=45&&Math.abs(viewer.z-door.z)<=45&&Math.abs(feet-door.y)<=13;
   const target=door.open?door.swing*Math.PI*.55:0;
   const nextAngle=door.root.visible?T.MathUtils.damp(door.angle,target,11,dt):target;
   if(nextAngle!==door.angle){
    door.angle=nextAngle;
    door.cos=Math.cos(nextAngle);
    door.sin=Math.sin(nextAngle);
    door.root.rotation.y=nextAngle;
   }
  }
 }
 function inside(x:number,z:number){return ready&&insideKctLift(x,z)}
 function clearsModelWall(x:number,y:number,z:number){
  return inside(x,z)||(ready&&Math.abs(x-kctLift.x)<halfWidth-.23&&
   z>=shaftFront-.36&&z<=shaftFront&&kctLift.floors.some(floor=>y>floor&&y<floor+2.7));
 }
 function riding(x:number,z:number,feet:number){
  const lift=position();
  return inside(x,z)&&(Math.abs(feet-lift.y)<1.4||Math.abs(feet-kctLift.floors[trip.from])<.55);
 }
 function wall(x:number,y:number,z:number){
  if(!ready)return false;
  if(y>=kctLift.floors[0]-.15&&y<kctLift.floors.at(-1)!+2.9){
   const dx=Math.abs(x-kctLift.x),dz=z-kctLift.z;
   if(dx<halfWidth+.2&&dz> -kctLift.halfDepth-.2&&dz<kctLift.halfDepth+.2){
    if(dx>halfWidth-.25||dz>kctLift.halfDepth-.25)return true;
    if(dz< -kctLift.halfDepth+.25){
     const lift=position();
     if(lift.moving||y<lift.y||y>lift.y+2.7)return true;
    }
   }
  }
  const near=doorGrid.get(doorCellKey(Math.floor(x/doorCellSize),Math.floor(z/doorCellSize)));
  if(!near)return false;
  for(const door of near){
   if(y<door.y||y>door.y+door.height||Math.abs(z-door.z)>door.width+.22||Math.abs(x-door.x)>door.width+.22)continue;
   const dx=x-door.root.position.x,dz=z-door.z;
   const u=dx*door.cos-dz*door.sin,v=dx*door.sin+dz*door.cos;
   if(u>-.19&&u<door.width+.19&&Math.abs(v)<.23)return true;
  }
  return false;
 }
 function prompt(x:number,z:number,y:number){
  if(!ready)return;
  const lift=position();
  const floor=kctLift.floors.findIndex(height=>Math.abs(height-y)<.55);
  if(floor>=0&&Math.abs(x-kctLift.x)<2.2&&Math.abs(z-shaftFront)<2.8){
   if(lift.moving)return;
   if(inside(x,z)&&floor===lift.floor)return {label:'Choose lift floor',floor,kind:'choose'} as const;
   if(floor!==lift.floor)return {label:'Call lift',floor,kind:'call'} as const;
  }
  let nearest:Door|undefined,distance=1.95;
  for(const door of doors){
   if(Math.abs(y-door.y)>.65)continue;
   const d=Math.hypot(x-door.x,z-door.z);
   if(d<distance){nearest=door;distance=d}
  }
  if(nearest)return {label:nearest.open?'Close door':'Open door',id:nearest.id,open:!nearest.open,kind:'door'} as const;
 }
 return {mount,maskShaft,syncDoors,syncDoor,liftState,update,inside,clearsModelWall,riding,wall,prompt,position};
}
