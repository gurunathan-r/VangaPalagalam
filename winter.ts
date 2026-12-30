import {stageSite,lawnHalfWidth} from './server/concert-site.mjs';
import * as T from 'three';

export function addWinterScenery(city:T.Group){
 const count=480,trees=new T.InstancedMesh(new T.ConeGeometry(1,1,7),new T.MeshStandardMaterial({roughness:1}),count);
 const pose=new T.Object3D(),color=new T.Color();
 for(let i=0;i<count;i++){
  const side=i%4,depth=5+Math.random()*55,along=Math.random()*2-1,height=5+Math.random()*10;
  const x=side<2?(side?1:-1)*(90+depth):along*154;
  const forestEdge=side===3&&Math.abs(x-stageSite.x)<lawnHalfWidth+5?-stageSite.z+12:51;
  const z=side<2?along*115:(side===2?1:-1)*(forestEdge+depth);
  pose.position.set(x,height/2,z);pose.scale.set(height*.26,height,height*.26);pose.rotation.y=i;pose.updateMatrix();
  trees.setMatrixAt(i,pose.matrix);trees.setColorAt(i,color.setHSL(.35+Math.random()*.06,.25,.18+Math.random()*.1))
 }
 city.add(trees);
 const seeds=Float32Array.from({length:1350},()=>Math.random());
 const coords=new T.BufferAttribute(new Float32Array(seeds.length),3).setUsage(T.DynamicDrawUsage);
 const geo=new T.BufferGeometry();geo.setAttribute('position',coords);
 const snow=new T.Points(geo,new T.PointsMaterial({color:0xf5faff,size:.055,transparent:true,opacity:.9,depthWrite:false}));
 snow.frustumCulled=false;city.add(snow);
 return (time:number,x:number,z:number)=>{
  const wrap=(n:number)=>T.MathUtils.euclideanModulo(n,30)-15;
  for(let i=0;i<coords.count;i++){
   const k=i*3;
   coords.setXYZ(i,x+wrap(seeds[k]*30+time*.32-x),T.MathUtils.euclideanModulo(seeds[k+1]*15-time*(.8+seeds[k]),15),z+wrap(seeds[k+2]*30+Math.sin(time+seeds[k]*8)*.35-z))
  }
  coords.needsUpdate=true
 }
}
