import * as T from 'three';

export function addWinterScenery(city:T.Group){
 const seeds=Float32Array.from({length:1350},()=>Math.random());
 const coords=new T.BufferAttribute(new Float32Array(seeds.length),3).setUsage(T.DynamicDrawUsage);
 const geo=new T.BufferGeometry();geo.setAttribute('position',coords);
 const snow=new T.Points(geo,new T.PointsMaterial({color:0xf5faff,size:.055,transparent:true,opacity:.9,depthWrite:false}));
 snow.frustumCulled=false;city.add(snow);
 return (time:number,x:number,z:number,enabled=true)=>{
  snow.visible=enabled;if(!enabled)return;
  const wrap=(n:number)=>T.MathUtils.euclideanModulo(n,30)-15;
  for(let i=0;i<coords.count;i++){
   const k=i*3;
   coords.setXYZ(i,x+wrap(seeds[k]*30+time*.32-x),T.MathUtils.euclideanModulo(seeds[k+1]*15-time*(.8+seeds[k]),15),z+wrap(seeds[k+2]*30+Math.sin(time+seeds[k]*8)*.35-z))
  }
  coords.needsUpdate=true
 }
}
