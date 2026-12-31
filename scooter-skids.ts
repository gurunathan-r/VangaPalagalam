import * as T from 'three';

export function scooterSkids(city:T.Group){
 const count=256;
 const marks=new T.InstancedMesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
  color:0x272625,transparent:true,opacity:.46,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
 }),count);
 marks.count=0;marks.frustumCulled=false;city.add(marks);
 const pose=new T.Object3D(),trails=new Map<string,{x:number,z:number}>();
 let index=0;
 const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
 const ctx=canvas.getContext('2d')!;
 const gradient=ctx.createRadialGradient(16,16,0,16,16,16);
 gradient.addColorStop(0,'rgba(220,224,225,.8)');
 gradient.addColorStop(1,'rgba(220,224,225,0)');
 ctx.fillStyle=gradient;ctx.fillRect(0,0,32,32);
 const texture=new T.CanvasTexture(canvas);
 const clouds=Array.from({length:32},()=>{
  const sprite=new T.Sprite(new T.SpriteMaterial({map:texture,transparent:true,depthWrite:false}));
  sprite.visible=false;city.add(sprite);
  return {sprite,age:1}
 });
 let nextCloud=0;
 function track(id:string,x:number,y:number,z:number,drifting:boolean){
  if(!drifting){trails.delete(id);return}
  const previous=trails.get(id);
  if(!previous){trails.set(id,{x,z});return}
  const dx=x-previous.x,dz=z-previous.z,distance=Math.hypot(dx,dz);
  if(distance<.24)return;
  trails.set(id,{x,z});
  if(distance>2)return;
  pose.position.set(x-dx/2,y+.025,z-dz/2);
  pose.rotation.set(-Math.PI/2,0,Math.atan2(dx,dz));
  pose.scale.set(.14,distance+.06,1);pose.updateMatrix();
  marks.setMatrixAt(index,pose.matrix);marks.instanceMatrix.needsUpdate=true;
  marks.count=Math.min(count,marks.count+1);index=(index+1)%count;
  const cloud=clouds[nextCloud];nextCloud=(nextCloud+1)%clouds.length;
  cloud.age=0;cloud.sprite.visible=true;cloud.sprite.position.set(x,y+.16,z)
 }
 function update(dt:number){
  for(const cloud of clouds){
   if(!cloud.sprite.visible)continue;
   cloud.age+=dt;
   if(cloud.age>=.7){cloud.sprite.visible=false;continue}
   cloud.sprite.position.y+=dt*.55;
   cloud.sprite.scale.setScalar(.3+cloud.age*1.5);
   cloud.sprite.material.opacity=(1-cloud.age/.7)*.6
  }
 }
 return {track,update,forget:(id:string)=>trails.delete(id)}
}
