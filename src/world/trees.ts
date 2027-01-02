import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {northernLimit} from '../../shared/concert-site.mjs';

const species=['shade_tree','birch_tree','pine_tree','coconut_palm'] as const;
type Tree={x:number,z:number,scale:number,angle:number,kind:number};
type Footprint={x:number,z:number,w:number,d:number};

export function layout(){
 // Identical placement on every client, including trunk collisions.
 let seed=71231;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const town:Tree[]=[],forest:Tree[]=[];
 function plant(x:number,z:number,kind:number,scale=.85+random()*.29){
  town.push({x,z,kind,scale,angle:random()*Math.PI*2})
 }
 // Frame the park loop, leaving the trail to the concert open.
 for(const side of [-1,1]){
  for(const [x,z,k] of [[9,-36,1],[18,-33,0],[14,-44,2],[7,-44,1],[22,-40,0],[24,-28,1],[12,-26,0],[19,-48,2]])plant(side*x,z,k);
  for(const z of [27,35,43])plant(side*10,z,1);
 }
 // Street pockets between frontages, palms around Market Square.
 for(const [x,z] of [[-82,-12],[-46,-12],[-35,-11],[33,-10],[45,-12],[82,-13],[-82,13],[-46,13],[-35,11],[29,9],[48,10]])plant(x,z,0);
 for(const [x,z] of [[81,10],[81,19],[81,29],[48,22],[48,31],[55,39],[66,39],[76,39]])plant(x,z,3);
 // Loose groves beyond buildings, the rail line and court.
 for(let x=-85;x<=85;x+=8){
  for(const z of [-46,-36,-28,30,45]){
   const px=x+random()*3-1.5,pz=z+random()*3-1.5;
   if(Math.abs(px)<12||z<0&&Math.abs(px)<27||z===-28&&px< -49||z===30&&(px< -40||px>44))continue;
   if(town.some(t=>Math.hypot(t.x-px,t.z-pz)<6)||random()<.18)continue;
   plant(px,pz,Math.floor(random()*3))
  }
 }
 // Jittered grid keeps the skyline dense without stacking trunks.
 for(let x=-148;x<=148;x+=7)for(let z=-140;z<=112;z+=7){
  const px=x+random()*4-2,pz=z+random()*4-2;
  if(Math.abs(px)<95&&pz<56&&pz>Math.min(northernLimit(px-5),northernLimit(px+5))-5)continue;
  forest.push({x:px,z:pz,kind:2,scale:.85+random()*.85,angle:random()*Math.PI*2})
 }
 // The train runs west from the track end at x=-34, beyond the city boundary.
 // Filter after generation so removing trees never reshuffles the other groves.
 const clearOfRails=({x,z}:Tree)=>Math.hypot(Math.max(0,x+34),z-36.7)>8;
 return {town:town.filter(clearOfRails),forest:forest.filter(clearOfRails)}
}

// Bake the pack's flat material colors and node transforms into one draw per species.
function bake(root:T.Group){
 root.updateMatrixWorld(true);
 const parts:T.BufferGeometry[]=[];
 root.traverse(node=>{
  if(!(node instanceof T.Mesh))return;
  const part=node.geometry.clone().applyMatrix4(node.matrixWorld);
  const count=part.attributes.position.count,colors=new Float32Array(count*3);
  for(let i=0;i<count;i++)node.material.color.toArray(colors,i*3);
  part.setAttribute('color',new T.BufferAttribute(colors,3));parts.push(part)
 });
 const merged=mergeGeometries(parts)!;
 for(const part of parts)part.dispose();
 return merged
}

export async function addTrees(city:T.Group,load:(file:string)=>Promise<T.Group>,props:Footprint[],clearings:Footprint[]){
 const {town,forest}=layout();
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
 const pose=new T.Object3D();
 await Promise.all(species.map(async(name,kind)=>{
  const geometry=bake(await load('/models/trees/'+name+'.glb'));
  geometry.computeBoundingBox();
  const bounds=new T.Box3();
  function overlapsClearing({x,z,scale,angle}:Tree){
   pose.position.set(x,0,z);pose.scale.setScalar(scale);pose.rotation.y=angle;pose.updateMatrix();
   bounds.copy(geometry.boundingBox!).applyMatrix4(pose.matrix);
   return clearings.some(({x,z,w,d})=>bounds.max.x>=x-w/2&&bounds.min.x<=x+w/2&&
    bounds.max.z>=z-d/2&&bounds.min.z<=z+d/2);
  }
  function draw(list:Tree[],near:boolean){
   const visible=list.filter(tree=>!overlapsClearing(tree));
   if(!visible.length)return;
   const batch=new T.InstancedMesh(geometry,material,visible.length);
   batch.name=name;batch.castShadow=near;batch.receiveShadow=near;
   visible.forEach(({x,z,scale,angle},i)=>{
    pose.position.set(x,0,z);pose.scale.setScalar(scale);pose.rotation.y=angle;pose.updateMatrix();
    batch.setMatrixAt(i,pose.matrix);
    if(near){
     const width=(kind===0?.65:.45)*scale;
     props.push({x,z,w:width,d:width})
    }
   });
   batch.computeBoundingSphere();
   city.add(batch)
  }
  draw(town.filter(t=>t.kind===kind),true);
  if(kind===2){
   // Separate forest patches so the camera can cull them independently.
   const patches=new Map<string,Tree[]>();
   for(const tree of forest){
    const key=Math.floor(tree.x/44)+','+Math.floor(tree.z/44);
    const patch=patches.get(key)??[];
    patch.push(tree);patches.set(key,patch);
   }
   for(const patch of patches.values())draw(patch,false);
  }
 }))
}
