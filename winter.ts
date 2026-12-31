import * as T from 'three';

export function addWinterScenery(city:T.Group,count=450){
 const seeds=Float32Array.from({length:count*3},()=>Math.random());
 const coords=new T.BufferAttribute(new Float32Array(seeds.length),3).setUsage(T.DynamicDrawUsage);
 const geo=new T.BufferGeometry();geo.setAttribute('position',coords);
 const snow=new T.Points(geo,new T.PointsMaterial({color:0xf5faff,size:.055,transparent:true,opacity:.9,depthWrite:false}));
 snow.frustumCulled=false;city.add(snow);
 return (time:number,x:number,z:number,enabled=true,sheltered?:(x:number,z:number)=>boolean)=>{
  snow.visible=enabled;if(!enabled)return;
  const wrap=(n:number)=>T.MathUtils.euclideanModulo(n,30)-15;
  for(let i=0;i<coords.count;i++){
   const k=i*3;
   const px=x+wrap(seeds[k]*30+time*.32-x),pz=z+wrap(seeds[k+2]*30+Math.sin(time+seeds[k]*8)*.35-z);
   const py=sheltered?.(px,pz)?-10:T.MathUtils.euclideanModulo(seeds[k+1]*15-time*(.8+seeds[k]),15);
   coords.setXYZ(i,px,py,pz)
  }
  coords.needsUpdate=true
 }
}
