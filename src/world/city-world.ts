import {arenaPad} from '../../shared/arena-site.mjs';
import {rankingTrailerX} from '../ui/street-ranking';
import {addTrees} from './trees';
import {createCafe} from '../venues/cafe.js';
import {cafeMenuNames} from '../entities/town-activities';
import {createTheatre} from '../venues/theatre.js';
import {createClub} from '../venues/club.js';
import {compaBottle} from '../entities/compa';
import * as T from 'three';
import {streetFixture,interiorFixture,illuminateWindows,lightKctFacade} from './lighting';
import {surface,trail} from './surfaces';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {kctNavigation} from './kct-walk';
import {kctInteract} from './kct-interact';
import kctBuildingUrl from '../../media/kct-main-building.glb?url';
import {createCanvasTexture} from '../utils/canvas';
export const sites=[
 {id:'amber',name:'Amber Apartments',x:-21,z:-15,type:'apartments',model:'buildingtypea'},
 {id:'ivy',name:'Ivy Court',x:19,z:-15,type:'apartments',model:'buildingtypej'},
 {id:'club',name:'Club Violet',x:-21,z:16,type:'club',model:'buildingtypee'},
 {id:'cafe',name:'Juniper Café',x:19,z:16,type:'cafe',model:'buildingtypec'},
 {id:'library',name:'Eastside Library',x:62,z:-16,type:'library',model:'buildingtypej'},
 {id:'theater',name:'Movie Theater',x:38,z:19,type:'theater',model:'buildingtypee'},
 {id:'station',name:'West End Station',x:-64,z:16,type:'station',model:'buildingtypee'}
];
import {stageSite,northernLimit,southernLimit,streetHalfWidth,concertFence} from '../../shared/concert-site.mjs';
export {stageSite};
export const landmarks=[{id:'concert',name:'Violet Live',x:stageSite.x,z:stageSite.z+17},{id:'park',name:'Linden Park',x:0,z:-32},{id:'market',name:'Market Square',x:64,z:11},{id:'court',name:'West End Court',x:-65,z:-11}];
export let geometryRevision=0;
export const city=new T.Group(),room=new T.Group();
export type Rect={x:number,z:number,w:number,d:number};
let barriers:Rect[]=[];
export type Seat={x:number,z:number,height:number,yaw:number,label:string,solid:Rect};
const outsideSeats:Seat[]=[],insideSeats:Seat[]=[];
function registerSeats(list:Seat[],solid:Rect,height:number,dir:number,label:string){
 const count=Math.max(1,Math.floor(solid.w/.85));
 for(let i=0;i<count;i++)list.push({x:solid.x+solid.w*((i+.5)/count-.5),z:solid.z+dir*solid.d*.16,height,yaw:dir>0?0:Math.PI,label,solid})
}
export function nearestSeat(space:string,x:number,z:number,radius=1.5){
 let hit:Seat|undefined;
 for(const seat of space==='street'?outsideSeats:insideSeats){
  const d=Math.hypot(seat.x-x,seat.z-z);if(d<=radius){hit=seat;radius=d}
 }
 return hit
}
let catalog:Record<string,Record<string,string>>={};
declare global {interface Window {LINDEN?:{catalog:typeof catalog,files:Record<string,string>}}}
const manager=new T.LoadingManager();manager.setURLModifier(url=>window.LINDEN?.files[url]||url);
const loader=new GLTFLoader(manager),cache=new Map<string,Promise<T.Group>>();
const ownedMaterials=new WeakSet<T.Material>();
const southRoadEnd=53;
const kctSite={x:0,z:99.2,w:331.2,d:86.4};
const kctTreeClearance=[
 {x:kctSite.x,z:kctSite.z,w:kctSite.w+12,d:kctSite.d+12},
 {x:0,z:southRoadEnd-4,w:40,d:28}
];
let kctModel:ReturnType<typeof kctNavigation>|undefined;
export const campus=kctInteract();

export function kctFloor(x:number,z:number,previous=.13){
 if(z>=southRoadEnd&&z<kctSite.z-kctSite.d/2&&Math.abs(x)<6)return .13;
 if(z<kctSite.z-kctSite.d/2||Math.abs(x)>kctSite.w/2)return undefined;
 if(campus.riding(x,z,previous))return campus.position().y;
 return kctModel?.floor(x,z,previous)??.13;
}

export function kctWall(x:number,y:number,z:number){
 return campus.wall(x,y,z)||(!campus.clearsModelWall(x,y,z)&&!!kctModel?.wall(x,y,z));
}

export function onKctGround(x:number,z:number){
 return z>=kctSite.z-kctSite.d/2-.5&&z<=kctSite.z+kctSite.d/2+.5&&Math.abs(x)<=kctSite.w/2+.5;
}

export function underKctRoof(x:number,z:number){
 return !!kctModel&&onKctGround(x,z)&&kctModel.covered(x,z);
}

async function loadKctBuilding(){
 try{
  const {scene}=await loader.loadAsync(kctBuildingUrl);
  const exterior=new T.Group();
  scene.updateMatrixWorld(true);
  const collisionMeshes:T.Mesh[]=[];
  const finishes=new Map<T.Material,T.BufferGeometry[]>();
  for(const name of ['Exterior','Roof','Structure']){
   scene.getObjectByName(name)?.traverse(object=>{
    if(!(object instanceof T.Mesh)||Array.isArray(object.material))return;
    // The game mounts the interactive door panels separately.
    if(/^Door_/.test(object.name))return;
    if(!/_light$/.test(object.name)&&(!/^Window_/.test(object.name)||/_glass$/.test(object.name)))collisionMeshes.push(object);
    const geometry=object.geometry.clone().applyMatrix4(object.matrixWorld);
    const group=finishes.get(object.material)??[];
    group.push(geometry);
    finishes.set(object.material,group);
   });
  }
  for(const [material,geometries] of finishes){
   campus.maskShaft(material);
   const merged=mergeGeometries(geometries);
   for(const geometry of merged?[merged]:geometries){
    const mesh=new T.Mesh(geometry,material);
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    exterior.add(mesh);
   }
   if(merged)for(const geometry of geometries)geometry.dispose();
  }
  const bounds=new T.Box3().setFromObject(exterior);
  const center=bounds.getCenter(new T.Vector3()),size=bounds.getSize(new T.Vector3());
  const scale=Math.min(kctSite.w/size.x,kctSite.d/size.z);
  const verticalScale=scale*1.2;
  exterior.scale.set(scale,verticalScale,scale);
  exterior.rotation.y=Math.PI;
  exterior.position.set(kctSite.x+center.x*scale,.13-bounds.min.y*verticalScale,kctSite.z+center.z*scale);
  exterior.updateMatrix();
  const navigation=kctNavigation();
  for(const mesh of collisionMeshes)navigation.add(mesh,exterior.matrix);
  kctModel=navigation;
  city.add(exterior);
  campus.mount(city);
  lightKctFacade(city,southRoadEnd);
  geometryRevision++;
 }catch(error){
  console.error('KCT building failed to load',error);
  document.getElementById('assets')!.textContent='KCT building unavailable.';
 }
}

export function slab(parent:T.Group,x:number,z:number,w:number,d:number,h:number,color:string,y=0){
 const material=new T.MeshStandardMaterial({color});ownedMaterials.add(material);
 const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.position.set(x,y+h/2,z);m.userData.slab=true;m.receiveShadow=true;m.castShadow=h>.18;parent.add(m);return m
}
function label(parent:T.Group,text:string,x:number,y:number,z:number){
 const texture=createCanvasTexture(640,96,ctx=>{
  ctx.fillStyle='#142d35';ctx.fillRect(0,0,640,96);ctx.fillStyle='#f7efcf';ctx.font='600 42px system-ui';ctx.textAlign='center';ctx.fillText(text,320,62);
 });
 const face=new T.MeshBasicMaterial({map:texture}),edge=new T.MeshBasicMaterial({color:0x142d35});
 ownedMaterials.add(face);ownedMaterials.add(edge);
 const s=new T.Mesh(new T.BoxGeometry(1,1,.04),[edge,edge,edge,edge,face,face]);s.userData.sign=true;s.scale.set(6,.9,1);s.position.set(x,y,z);parent.add(s)
}
async function asset(parent:T.Group,pack:string,key:string,x:number,z:number,width:number,depth:number,rotation=0,height?:number,y=.11){
 const file=catalog[pack]?.[key];if(!file)return;
 if(!cache.has(file))cache.set(file,(window.LINDEN ? fetch(window.LINDEN.files[file]).then(r=>r.arrayBuffer()).then(buffer=>loader.parseAsync(buffer,file.slice(0,file.lastIndexOf('/')+1))) : loader.loadAsync(file)).then(v=>v.scene));
 try{const source=await cache.get(file)!;if(parent.userData.retired)return;const item=source.clone(true);item.rotation.y=rotation;const bounds=new T.Box3().setFromObject(item);const size=bounds.getSize(new T.Vector3());const scale=Math.min(width/Math.max(.01,size.x),depth/Math.max(.01,size.z));item.scale.multiplyScalar(scale);if(height)item.scale.y=height/Math.max(.001,size.y);bounds.setFromObject(item);const c=bounds.getCenter(new T.Vector3());item.position.set(x-c.x,y-bounds.min.y,z-c.z);item.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;if(pack==='city'&&key.startsWith('buildingtype'))illuminateWindows(o)}});parent.add(item);geometryRevision++}catch{document.getElementById('assets')!.textContent='Some model files could not be loaded.'}
}
// Build in street-facing coordinates so entrances stay aligned on both sides of the road.
function frontage(site:typeof sites[number]){
 const face=-Math.sign(site.z),edge=site.z+face*6;
 const block=(x:number,out:number,w:number,d:number,h:number,color:string,y:number)=>
  slab(city,site.x+x,edge+face*out,w,d,h,color,y);
 switch(site.id){
  case 'cafe':
   for(let i=0;i<11;i++){
    const color=i%2?'#f6e1b3':'#37755d';
    block((i-5)*.86,.28,.86,1.75,.16,color,3.05);
    block((i-5)*.86,1.1,.86,.12,.34,color,2.8)
   }
   break;
  case 'theater':
   block(0,.35,10,2.2,.95,'#752e40',3.25);
   block(0,1.49,9.6,.12,.60,'#f5dba4',3.42);
   for(let i=-7;i<=7;i++)block(i*.64,1.58,.18,.12,.16,'#fff0aa',3.27);
   for(let i=-2;i<=2;i++)block(i*.7,-.4,.65,.75,2.8-Math.abs(i)*.65,'#b78148',4.18);
   label(city,'C I N E M A',site.x,3.76,edge+face*1.65);
   break;
  case 'station':
   block(0,.25,13.8,2.4,.36,'#36545c',3.22);
   for(const x of [-6,-3,3,6])block(x,.12,.22,.22,3.15,'#acc5b9',.13);
   block(-4,-.5,2.4,2.4,6.4,'#b19470',.13);
   block(-4,-.5,2.8,2.8,.28,'#36545c',6.5);
   block(-4,.74,1.8,.12,1.8,'#f6e6c8',4.45);
   block(-4,.84,.11,.08,.69,'#334d51',5.28);block(-3.75,.84,.59,.08,.11,'#334d51',5.27);
   break;
  case 'library':
   for(const x of [-5,-3,3,5]){
    block(x,.15,.62,.7,3.65,'#dbccb0',.13);
    block(x,.15,.94,.96,.26,'#f4e4c3',3.66)
   }
   for(let i=0;i<4;i++)block(0,.15,12-i*2.6,1.55,.35,'#d5c3a4',3.9+i*.35);
   break;
  case 'club':
   for(let i=0;i<3;i++){
    const w=6-i*1.1,h=5-i*.6,c=['#82498b','#d889bb','#79c8c0'][i];
    for(const side of [-1,1])block(side*w/2,.15+i*.14,.21,.3,h,c,.13);
    block(0,.15+i*.14,w,.3,.2,c,h+.13)
   }
   break;
  case 'ivy':
   for(const x of [-4.8,4.8]){
    for(const dx of [-1,0,1])block(x+dx,.1,.12,.18,5,'#765e43',.13);
    for(let i=0;i<6;i++){
     block(x,.1,2.6,.18,.12,'#765e43',.6+i*.78);
     block(x+Math.sin(i)*.75,.26,1.3,.38,.65,i%2?'#517855':'#6b9165',.35+i*.78)
    }
   }
 }
}
export async function initWorld(progress:(ready:number,total:number)=>void=()=>{}){
 try{catalog=window.LINDEN?.catalog??await(await fetch('/models/catalog.json')).json()}catch{document.getElementById('assets')!.textContent='Model packs unavailable · run npm run models to cache them.'}
 surface(city,'grass',0,0,500,400,0);
 surface(city,'road',0,0,180,6,.025);
 surface(city,'road',0,(-24-3)/2,8,21,.025);
 surface(city,'road',0,(southRoadEnd+3)/2,8,southRoadEnd-3,.025);
 slab(city,kctSite.x,kctSite.z,kctSite.w+.4,kctSite.d+.4,.13,'#b6aa94');
 const plazaEnd=kctSite.z-kctSite.d/2;
 slab(city,0,(southRoadEnd+plazaEnd)/2,12,plazaEnd-southRoadEnd,.13,'#c3b9a5');
 outdoorProps.push(kctSite);
 const kctBuilding=loadKctBuilding();
 for(const side of [-1,1]){
  for(const x of [-47,47]){
   slab(city,x,side*4.15,86,2.3,.13,'#c3b9a5');surface(city,'paving',x,side*4.15,86,2.3,.132);
  }
  for(const [start,end] of [[-24,-5.3],[5.3,southRoadEnd]]){
   slab(city,side*5.1,(start+end)/2,2.2,end-start,.13,'#c3b9a5');surface(city,'paving',side*5.1,(start+end)/2,2.2,end-start,.132);
  }
  for(let x=12;x<90;x+=6)slab(city,x*side,0,2.6,.10,.009,'#e4dabb',.03);
  for(let x=-2.9;x<3.1;x+=.95)slab(city,x,side*6,.50,1.6,.009,'#eee5d4',.03);
  for(let z=-2.2;z<2.3;z+=.9)slab(city,side*7,z,1.55,.50,.009,'#eee5d4',.03);
 }
 for(let z=-19;z<southRoadEnd-2;z+=6)if(Math.abs(z)>8)slab(city,0,z,.10,2.5,.009,'#e4dabb',.03);
 for(const site of sites){
  const sign=Math.sign(site.z),front=site.z-sign*6;
  surface(city,'paving',site.x,(front+sign*5.3)/2,2.3,Math.abs(front-sign*5.3),.131);
  slab(city,site.x,site.z,14.1,12.1,.13,'#b6aa94');
  asset(city,'city',site.model,site.x,site.z,14,12,sign>0?Math.PI:0,({amber:10,ivy:8,club:5,cafe:5.2,library:6.3,theater:6.1,station:4.9} as Record<string,number>)[site.id],.13);
  frontage(site);
  signpost(site.name,site.x+3,front-sign*.7);
 }
 trail(city,[[0,-24],[0,-28],[3,-31],[8,-32],[13,-34],[14,-38],[8,-40],[0,-39],[-9,-40],[-14,-37],[-13,-33],[-7,-31],[0,-28]],2.25,.036);
 for(const x of [-1,1])trail(city,[[x*5,-24],[x*4,-26],[0,-28]],1.8,.039);
 surface(city,'gravel',stageSite.x,stageSite.z+14,30,17,.031);
 trail(city,[[0,-39],[0,-43],[stageSite.x,stageSite.z+24],[stageSite.x,stageSite.z+21]],3.4,.035);
 for(const [x1,z1,x2,z2] of concertFence){
  const dx=x2-x1,dz=z2-z1,length=Math.hypot(dx,dz);
  const x=stageSite.x+(x1+x2)/2,z=stageSite.z+(z1+z2)/2;
  const w=Math.abs(dx)||.09,d=Math.abs(dz)||.09;
  outdoorProps.push({x,z,w:w+.18,d:d+.18});
  for(const y of [.18,1.12])slab(city,x,z,w,d,.08,'#81939c',y);
  const panels=Math.ceil(length/2);
  for(let i=0;i<=panels*4;i++){
   const px=stageSite.x+x1+dx*i/(panels*4),pz=stageSite.z+z1+dz*i/(panels*4);
   const post=i%4===0;
   slab(city,px,pz,post?.1:.045,post?.1:.045,post?1.22:.95,'#677780',post?0:.18);
   if(post)slab(city,px,pz,dx?.16:.48,dx?.48:.16,.07,'#45525a')
  }
 }
 signpost('Violet Live',stageSite.x+3.6,stageSite.z+24.5);
 signpost('Linden Park',2.5,-24.7);
 for(const [x,z] of [[-6,-33],[6,-34]])bench(city,x,z);
 for(const x of [-38,-12,12,38])for(const z of [-4.6,4.6]){
  slab(city,x,z,.12,.12,3.2,'#475957',.13);streetFixture(city,x,z);slab(city,x,z,.51,.51,.08,'#465957',3.53);
 }
 // The east plaza has three open-fronted stalls and a through aisle to Market Street.
 surface(city,'paving',64,20,26,30,.14);signpost('Market Square',69,7);
 for(const x of [56,64,72]){
  const shade=x===64?'#658577':'#b76f50';
  slab(city,x,20,5,3.4,.17,shade,2.85);
  for(const dx of [-2.15,2.15])for(const dz of [-1.3,1.3]){slab(city,x+dx,20+dz,.13,.13,2.72,'#765b44',.14);outdoorProps.push({x:x+dx,z:20+dz,w:.13,d:.13})}
  slab(city,x,20.7,4.2,.9,.86,'#a9855f',.14);outdoorProps.push({x,z:20.7,w:4.2,d:.9});
 }
 label(city,'Compa · Cold cola',64,2.63,19.05);
 for(const dx of [-1.3,-.95,-.6,.6,.95,1.3]){
  const bottle=compaBottle();bottle.scale.setScalar(1.45);bottle.position.set(64+dx,1,20.6);city.add(bottle)
 }
 bench(city,56,28);bench(city,72,28);
 // Tracks are behind the station. The passenger walkway joins the station forecourt on its east side.
 surface(city,'paving',-54,19,3.4,28,.14);surface(city,'paving',-64,32,34,4.4,.15);
 outdoorProps.push({x:-55,z:33,w:3.5,d:.35});
 label(city,'TL-204 · GAMES ARENA',-64,3.6,34);
 for(const x of [-75,-59])bench(city,x,32);
 surface(city,'paving',-65,-10.15,3,9.7,.14);slab(city,-65,-22,24,14,.14,'#9f725d');
 for(const x of [-76,-65,-54])slab(city,x,-22,.09,12,.015,'#f5e6c7',.14);
 for(const z of [-28,-16])slab(city,-65,z,22,.09,.015,'#f5e6c7',.14);
 for(const x of [-77.5,-52.5]){
  slab(city,x,-22,.16,.16,3.2,'#55645d',.14);slab(city,x,-22,.12,1.48,.9,'#dfd8bd',2.8);
  const hoop=new T.Mesh(new T.TorusGeometry(.29,.04,6,18),new T.MeshStandardMaterial({color:0xde7741}));hoop.rotation.x=Math.PI/2;hoop.position.set(x+(x<-65?.4:-.4),2.96,-22);city.add(hoop);outdoorProps.push({x,z:-22,w:.3,d:.3})
 }
 signpost('West End Court',-69,-10);
 // Court-side queue, with a clear approach from the street.
 const {x:qx,z:qz,w:qw,d:qd}=arenaPad;
 slab(city,qx,qz,qw,qd,.27,'#356c69');
 for(const x of [qx-qw/2,qx+qw/2])for(const z of [qz-qd/2,qz+qd/2])slab(city,x,z,.12,.12,.85,'#f2d47d',.27);
 label(city,'BAT ARENA · QUEUE',qx,2.1,qz-qd/2);
 const ring=new T.Mesh(new T.TorusGeometry(1.05,.055,8,32),new T.MeshStandardMaterial({color:0xe1bd61,emissive:0x77521c}));
 ring.rotation.x=Math.PI/2;ring.position.set(qx,.30,qz);city.add(ring);
 // Leave both sidewalks clear around the Market Street display.
 for(let x=-2;x<=2;x+=.5)outdoorProps.push({x:-10.55+x*Math.cos(.42),z:-7.1-x*Math.sin(.42),w:.6,d:.5});
 outdoorProps.push({x:-10.55+rankingTrailerX*Math.cos(.42),z:-7.1-rankingTrailerX*Math.sin(.42),w:.55,d:.58});
 outdoorProps.push({x:-7.3,z:-8.45,w:2.45,d:2.45});
 batch(city);
 const trees=addTrees(city,file=>loader.loadAsync(file).then(model=>model.scene),outdoorProps,kctTreeClearance)
  .then(()=>{geometryRevision++})
  .catch(error=>{console.error(error);document.getElementById('assets')!.textContent='Tree models unavailable.'});
 const jobs=[...cache.values(),trees,kctBuilding];let ready=0;progress(0,jobs.length);
 await Promise.allSettled(jobs.map(job=>job.finally(()=>progress(++ready,jobs.length))));
}
const outdoorProps:Rect[]=[];
const propCellSize=8;
const propGrid=new Map<number,Rect[]>();
let indexedProps=0;
const propCellKey=(cx:number,cz:number)=>(cx+16384)*32768+(cz+16384);
function indexOutdoorProp(r:Rect){
 if(r===kctSite)return;
 const pad=.17;
 const x0=Math.floor((r.x-r.w/2-pad)/propCellSize),x1=Math.floor((r.x+r.w/2+pad)/propCellSize);
 const z0=Math.floor((r.z-r.d/2-pad)/propCellSize),z1=Math.floor((r.z+r.d/2+pad)/propCellSize);
 for(let cx=x0;cx<=x1;cx++)for(let cz=z0;cz<=z1;cz++){
  const key=propCellKey(cx,cz);
  const bucket=propGrid.get(key);
  if(bucket)bucket.push(r);else propGrid.set(key,[r]);
 }
}
function syncOutdoorPropGrid(){
 for(;indexedProps<outdoorProps.length;indexedProps++)indexOutdoorProp(outdoorProps[indexedProps]);
}
export function registerStage(boxes:T.Box3[]){
 for(const {min,max} of boxes)outdoorProps.push({x:stageSite.x+(min.x+max.x)/2,z:stageSite.z+(min.z+max.z)/2,w:max.x-min.x,d:max.z-min.z})
}
function signpost(text:string,x:number,z:number){
 slab(city,x,z,.12,.12,1.7,'#435348',.13);label(city,text,x,1.89,z);const s=city.children.at(-1)!;s.scale.set(3.4,.52,1)
}
function bench(g:T.Group,x:number,z:number){
 for(const dx of [-.7,.7])slab(g,x+dx,z,.13,.5,.38,'#46534c',.03);
 for(const dz of [-.18,0,.18])slab(g,x,z+dz,1.86,.15,.09,'#987052',.4);
 slab(g,x,z-.26,1.86,.09,.31,'#986f50',.52);const solid={x,z,w:1.86,d:.55};outdoorProps.push(solid);registerSeats(outsideSeats,solid,.49,1,'bench')
}
// Combine fixed architectural pieces sharing a finish into a single draw call.
function batch(parent:T.Group){
 const batches=new Map<string,T.Mesh[]>();
 for(const obj of parent.children){if(!(obj instanceof T.Mesh)||!obj.userData.slab||obj.material.map)continue;
 const key=obj.material.color.getHexString()+'-'+obj.castShadow;const group=batches.get(key)||[];group.push(obj);batches.set(key,group)}
 for(const group of batches.values()){if(group.length<2)continue;
  const geometries=group.map(o=>{o.updateMatrix();return o.geometry.applyMatrix4(o.matrix)});
  const geo=mergeGeometries(geometries);if(!geo)continue;
  const combined=new T.Mesh(geo,group[0].material);combined.castShadow=group[0].castShadow;combined.receiveShadow=true;combined.userData.slab=true;
  group.forEach((m,i)=>{parent.remove(m);m.geometry.dispose();if(i&&!Array.isArray(m.material))m.material.dispose()});parent.add(combined)
 }
}
function disposeInterior(){
 const cached=new Set<T.Object3D>();
 if(cafeInterior)cached.add(cafeInterior.group);
 if(cinemaInterior)cached.add(cinemaInterior.group);
 if(clubInterior)cached.add(clubInterior.group);
 const inCached=(o:T.Object3D)=>{for(let p:T.Object3D|null=o;p;p=p.parent)if(cached.has(p))return true;return false};
 const disposeMaterial=(material:T.Material,withMap:boolean)=>{
  if(withMap&&(material instanceof T.MeshBasicMaterial||material instanceof T.MeshStandardMaterial))material.map?.dispose();
  material.dispose()
 };
 for(const group of [...room.children]){
  group.userData.retired=true;room.remove(group);
  group.traverse(o=>{
   if(!(o instanceof T.Mesh)||inCached(o))return;
   const materials=Array.isArray(o.material)?o.material:[o.material];
   if(o.userData.slab){o.geometry.dispose();for(const material of new Set(materials))disposeMaterial(material,false);return}
   if(o.userData.sign){o.geometry.dispose();for(const material of new Set(materials))disposeMaterial(material,true);return}
   if(o.userData.ownedGeometry)o.geometry.dispose();
   for(const material of new Set(materials))if(ownedMaterials.has(material))disposeMaterial(material,true)
  })
 }
 barriers=[];insideSeats.length=0;
}
export let cafeInterior:ReturnType<typeof createCafe>|undefined;
export let cinemaInterior:ReturnType<typeof createTheatre>|undefined;
export let clubInterior:ReturnType<typeof createClub>|undefined;
export function furnish(id:string){
 disposeInterior();const g=new T.Group();room.add(g);const apt=id.startsWith('home:'),lobby=id==='amber'||id==='ivy';
 const floor=.1;
 if(id==='cafe'){
  const cafe=cafeInterior??=createCafe(cafeMenuNames);
  g.add(cafe.group);
  for(const [left,right,front,back] of cafe.colliders)barriers.push({x:(left+right)/2,z:(front+back)/2,w:right-left,d:back-front});
  for(const seat of cafe.seats){
   const solid=barriers.find(r=>Math.abs(seat.x-r.x)<=r.w/2&&Math.abs(seat.z-r.z)<=r.d/2)!;
   insideSeats.push({...seat,solid})
  }
  return
 }
 if(id==='club'){
  const club=clubInterior??=createClub(T);
  g.add(club.group);
  for(const {min,max} of club.colliders)barriers.push({x:(min.x+max.x)/2,z:(min.z+max.z)/2,w:max.x-min.x,d:max.z-min.z});
  for(const seat of club.seats)insideSeats.push({...seat,solid:barriers[seat.collider]});
  return
 }
 if(id==='arena'){
  slab(g,0,0,18,14,.65,'#384f59',-.55);
  slab(g,0,0,.09,13.5,.015,'#e7d8af',.1);
  for(const x of [-8.8,8.8]){
   slab(g,x,0,.16,14,.009,'#eac770',.1);
   slab(g,x*.55,0,1.6,2.8,.015,x<0?'#478c87':'#c47658',.1)
  }
  for(const z of [-6.8,6.8]){
   slab(g,0,z,18,.16,.009,'#eac770',.1)
  }
  label(g,'BAT ARENA',0,2,-7.3);batch(g);return
 }
 if(id==='theater'){
  const cinema=cinemaInterior??=createTheatre();
  cinema.raiseHouseLights();g.add(cinema.group);
  for(const [left,right,front,back] of cinema.colliders){
   const solid={x:(left+right)/2,z:(front+back)/2,w:right-left,d:back-front};
   barriers.push(solid);
   for(const seat of cinema.seats)if(seat.x>=left&&seat.x<=right&&seat.z>=front&&seat.z<=back){
    insideSeats.push({x:seat.x,z:seat.z,height:seat.y+.555,yaw:Math.PI,label:'cinema seat',solid})
   }
  }
  const popcorn=new T.Group();popcorn.position.set(0,cinema.floorAt(13.5),0);g.add(popcorn);
  slab(popcorn,8.6,13.5,3.4,.85,.9,'#815d45');slab(popcorn,8.6,13.5,3.55,.95,.1,'#e3d5b9',.9);
  barriers.push({x:8.6,z:13.5,w:3.55,d:.95});
  for(const x of [7.9,8.6,9.3]){
   slab(popcorn,x,13.5,.32,.29,.35,'#bf4040',1);
   slab(popcorn,x,13.5,.34,.31,.09,'#f6d987',1.35)
  }
  label(popcorn,'POPCORN',8.6,2,13.5);
  batch(g);return
 }
 for(const x of [-4,4]){
 interiorFixture(g,x,-6.35);
 const bulb=g.children.at(-1);
 if(bulb instanceof T.Mesh)bulb.userData.ownedGeometry=true;
}
 surface(g,lobby?'tile':'timber',0,0,18,14,floor);
 const paint=lobby?(id==='amber'?'#ac7656':'#758c79'):apt?'#b8b8a2':'#9bad94';
 for(const x of [-9,9]){slab(g,x,0,.20,14,2.9,paint,floor);slab(g,x*.987,0,.08,14,.14,'#695e4e',floor)}
 // Glazed bays share the rear wall plane, with a sill and lintel framing each opening.
 for(const x of [-6,0,6]){
  slab(g,x,-7,6,.2,.9,paint,floor);slab(g,x,-7,6,.2,.45,paint,2.55);
  slab(g,x-2.65,-7,.70,.2,1.55,paint,1);slab(g,x+2.65,-7,.70,.2,1.55,paint,1);
  slab(g,x,-7,4.60,.11,1.55,'#afcaca',1);slab(g,x,-6.88,.07,.10,1.55,'#495958',1);
  slab(g,x,-6.85,4.75,.32,.09,'#745c47',.95);
 }
 function obstacle(x:number,z:number,w:number,d:number){barriers.push({x,z,w,d})}
 function counter(x:number,z:number,w:number,d:number){
  slab(g,x,z,w-.12,d-.12,.84,'#815d45',floor);slab(g,x,z,w,d,.09,'#e3d5b9',.94);
  for(let dx=-w/2+.20;dx<w/2;dx+=.33)slab(g,x+dx,z+d/2-.025,.035,.05,.70,'#a7835a',.18);obstacle(x,z,w,d)
 }
 function seating(x:number,z:number,w:number,dir:number,color:string){
  slab(g,x,z,w,.86,.18,'#584a40',.20);slab(g,x,z,w-.10,.76,.19,color,.38);
  slab(g,x,z-dir*.39,w,.17,.57,color,.47);
  for(const dx of [-1,1]){slab(g,x+dx*(w/2-.08),z,.17,.86,.26,color,.49);for(const dz of [-.28,.28])slab(g,x+dx*(w/2-.18),z+dz,.09,.09,.13,'#54463b',floor)}
  const solid={x,z,w,d:.88};barriers.push(solid);registerSeats(insideSeats,solid,.57,dir,w<1.6?'chair':'sofa')
 }
 function table(x:number,z:number,w:number,d:number,h=.77){
  for(const dx of [-1,1])for(const dz of [-1,1])slab(g,x+dx*(w/2-.13),z+dz*(d/2-.13),.09,.09,h-.08,'#4c534c',floor);
  slab(g,x,z,w,d,.08,'#af845e',floor+h-.08);obstacle(x,z,w,d)
 }
 function rug(x:number,z:number,w:number,d:number,color:string){slab(g,x,z,w,d,.012,color,floor+.004);for(const side of [-1,1])slab(g,x,z+side*(d/2-.20),w-.26,.065,.006,'#d7bd95',floor+.018)}
 function plant(x:number,z:number){asset(g,'city','planter',x,z,1.2,1.2,0,undefined,floor);obstacle(x,z,1.2,1.2)}
 function partition(x:number,z:number,w:number,d:number){slab(g,x,z,w,d,2.45,paint,floor);obstacle(x,z,w,d)}
 if(apt){
  partition(-2.1,-4.7,.16,4.6);partition(-6.7,-.6,4.4,.16);
  slab(g,-5.6,-4.3,2.25,3.1,.32,'#755541',floor);slab(g,-5.6,-4.3,2.16,3,.22,'#f1e7d6',.42);
  slab(g,-5.6,-3.78,2.19,1.96,.10,'#708d88',.64);for(const x of [-6.12,-5.08])slab(g,x,-5.32,.81,.51,.14,'#eae0cb',.64);
  const bed={x:-5.6,z:-4.3,w:2.25,d:3.1};barriers.push(bed);insideSeats.push({x:bed.x,z:bed.z+1.33,height:.74,yaw:0,label:'bed',solid:bed});table(-7.48,-5.2,.79,.79,.54);
  rug(3,-2.8,6.3,4.6,'#ab765d');seating(3,-4.6,3,1,'#667d70');table(3,-2.85,1.55,.78,.43);
  counter(-6,4.9,4.2,1.1);slab(g,-6.9,4.9,.85,.70,.025,'#606e70',1.03);slab(g,-4.75,4.9,.66,.69,.025,'#394344',1.03);
  table(3.8,3.6,1.75,.95);seating(3.8,4.72,1.2,-1,'#9c7864');plant(7.65,-5.55)
 }else if(id==='library'){
  for(const x of [-6,-3,0]){for(const z of [-3.8,0]){
   slab(g,x,z,1.65,.54,1.75,'#7c634e',floor);obstacle(x,z,1.65,.54);
   for(let row=0;row<3;row++)for(let book=0;book<7;book++)slab(g,x-.69+book*.21,z+.29,.16,.12,.32,['#7c978a','#a76753','#c6ab75'][(row+book)%3],.26+row*.48)
  }}
  table(4,-1,2.5,1.25);seating(4,.4,2,-1,'#788f77');seating(4,-2.5,2,1,'#788f77');label(g,'READING ROOM',3.8,2.3,-6.65)
 }else if(id==='station'){
  counter(-4.7,-3.8,4.5,1);label(g,'TICKETS',-4.7,2.2,-6.65);
  for(const x of [1.7,5.7])for(const z of [-2.7,.8])seating(x,z,2.4,1,'#738781');plant(-7,3.7)
 }else if(id==='ivy'){
  rug(0,-1,5,7,'#648471');table(0,-2.7,2.8,1.25,.55);
  for(const x of [-4.8,4.8]){plant(x,-4.8);plant(x,1.3);seating(x,-1.8,2.2,1,'#748d64')}
  label(g,'WINTER GARDEN',0,2.25,-6.6)
 }else if(lobby){
  counter(-4.7,-3.8,4.1,1.1);rug(4,-2.4,5.6,4.8,'#a78e70');seating(4,-4.2,3.1,1,'#697f73');table(4,-2.5,1.5,.8,.44);
  plant(-7,-5.65);plant(7,3.8);label(g,id==='amber'?'AMBER RESIDENCES':'IVY COURT',-4.5,2.20,-6.6)

 }
 batch(g)
}
function kctMovementBlocked(x:number,z:number,feet:number){
 if(!kctModel||!onKctGround(x,z))return false;
 if(campus.inside(x,z)&&!campus.riding(x,z,feet))return true;
 const floor=campus.inside(x,z)?campus.position().y:kctModel.floor(x,z,feet);
 if(feet>1&&floor===undefined)return true;
 const y=floor??.13;
 return kctWall(x,y+.78,z)||kctWall(x,y+1.35,z);
}

export function blocked(x:number,z:number,space:string,ignore?:Rect,feet=.13,camera=false){
 if(space==='arena')return false;
 if(space==='street'){
  if(Math.abs(x)>streetHalfWidth(z)||z<northernLimit(x)||z>southernLimit(x))return true;
  if(!camera&&kctMovementBlocked(x,z,feet))return true;
  syncOutdoorPropGrid();
  const bucket=propGrid.get(propCellKey(Math.floor(x/propCellSize),Math.floor(z/propCellSize)));
  if(bucket){
   for(const r of bucket){
    if(r===ignore||r===kctSite)continue;
    if(Math.abs(x-r.x)<r.w/2+.17&&Math.abs(z-r.z)<r.d/2+.17)return true
   }
  }
  for(const s of sites)if(Math.abs(x-s.x)<7.25&&Math.abs(z-s.z)<6.25)return true;
  return false
 }
 const club=space==='club'?clubInterior:undefined;
 const bounds=space==='theater'?cinemaInterior?.bounds:space==='cafe'?cafeInterior?.bounds:undefined;
 if(bounds){
  if(x<bounds.x[0]||x>bounds.x[1]||z<bounds.z[0]||z>bounds.z[1])return true
 }else if(Math.abs(x)>(club?club.size.width/2-.4:8.6)||Math.abs(z)>(club?club.size.depth/2-.4:6.6))return true;
 for(const r of barriers)if(r!==ignore&&Math.abs(x-r.x)<r.w/2+.18&&Math.abs(z-r.z)<r.d/2+.18)return true;
 return false
}
