import * as T from 'three';

export const rims=[-77.1,-52.9];
export function onCourt(x:number,z:number){return Math.abs(x+65)<=12&&Math.abs(z+22)<=7}
export function courtFloor(x:number,z:number){
 return onCourt(x,z)||(Math.abs(x+65)<=1.5&&z>=-15&&z<=-5.3)
}
export function createBasketballs(city:T.Group){
 const geometry=new T.SphereGeometry(.155,20,16);
 const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
 const ctx=canvas.getContext('2d')!;
 ctx.fillStyle='#dc782c';ctx.fillRect(0,0,256,128);ctx.strokeStyle='#53331e';ctx.lineWidth=3;
 for(const x of [0,64,128,192,256]){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,128);ctx.stroke()}
 for(const bend of [0,32,-32]){
  ctx.beginPath();for(let x=0;x<=256;x++){const y=64+bend*Math.sin(x*Math.PI/128);if(x)ctx.lineTo(x,y);else ctx.moveTo(x,y)}ctx.stroke()
 }
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshStandardMaterial({map:texture,roughness:.85});
 function ball(x:number,y:number,z:number){
  const mesh=new T.Mesh(geometry,material);mesh.position.set(x,y,z);city.add(mesh);return mesh
 }
 for(let i=0;i<4;i++)ball(-68+i*.38,.295,-15.5);
 const shots:{mesh:T.Mesh,v:T.Vector3,age:number,own:boolean,scored:boolean}[]=[];
 function shoot(x:number,y:number,z:number,yaw:number,own:boolean,power=1){
  const dx=-Math.sin(yaw),dz=-Math.cos(yaw);
  const hoop=rims.reduce((a,b)=>(b-x)*dx>(a-x)*dx?b:a);
  const time=1.12,distance=Math.max(1,Math.hypot(hoop-x,-22-z))*power;
  shots.push({mesh:ball(x,y,z),v:new T.Vector3(dx*distance/time,(2.96-y)/time+4.9*time,dz*distance/time),age:0,own,scored:false})
 }
 function update(dt:number,score:()=>void){
  for(let i=shots.length-1;i>=0;i--){
   const shot=shots[i],p=shot.mesh.position,v=shot.v,oldY=p.y,oldX=p.x,oldZ=p.z;
   p.addScaledVector(v,dt);p.y-=4.9*dt*dt;v.y-=9.8*dt;shot.mesh.rotation.x+=dt*7;shot.age+=dt;
   if(!shot.scored&&oldY>=2.96&&p.y<2.96){
    const f=(oldY-2.96)/(oldY-p.y);
    if(rims.some(x=>Math.hypot(oldX+(p.x-oldX)*f-x,oldZ+(p.z-oldZ)*f+22)<.18)){
     shot.scored=true;if(shot.own)score()
    }
   }
   const floor=(courtFloor(p.x,p.z)?.14:.03)+.155;
   if(p.y<floor){p.y=floor;v.y=Math.abs(v.y)*.43;v.x*=.65;v.z*=.65}
   if(shot.age>4){city.remove(shot.mesh);shots.splice(i,1)}
  }
 }
 return {shoot,update}
}
