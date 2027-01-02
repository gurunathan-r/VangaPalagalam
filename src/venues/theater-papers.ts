import * as T from 'three';

const colors=['#ffd143','#ff557b','#79f4e0','#fff6d9','#ad91ff','#ff803f'];
const count=1024;
export function theaterPapers(scene:T.Scene){
 const mesh=new T.InstancedMesh(new T.PlaneGeometry(.094,.055),new T.MeshBasicMaterial({side:T.DoubleSide}),count);
 mesh.frustumCulled=false;mesh.visible=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
 const pending=new Map<T.Group,number>();
 const particles=Array.from({length:count},()=>({x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:0,spin:0}));
 const transform=new T.Object3D(),color=new T.Color(),origin=new T.Vector3();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let cursor=0;
 const overlay=document.createElement('div');overlay.id='paper-overlay';overlay.setAttribute('aria-hidden','true');document.body.append(overlay);
 function toss(actor:T.Group){
  const now=performance.now();
  actor.userData.paperAt=now;pending.set(actor,now+310)
 }
 function launch(actor:T.Group,focused:boolean){
  const rig=actor.userData.joints;
  const hand=rig?.popcorn.visible?rig.handL:rig?.handR;
  if(!actor.parent||!hand)return;
  hand.getWorldPosition(origin);
  const angle=actor.rotation.y;
  for(let i=0;i<(reduced.matches?12:52);i++){
   const p=particles[cursor++%count],a=angle+(Math.random()-.5)*2.7,speed=1+Math.random()*4;
   p.x=origin.x;p.y=origin.y;p.z=origin.z;
   p.vx=Math.sin(a)*speed;p.vz=Math.cos(a)*speed;p.vy=4+Math.random()*4;
   p.age=0;p.life=2.5+Math.random()*1.6;p.spin=4+Math.random()*8
  }
  if(focused&&!reduced.matches){
   const x=50+Math.max(-36,Math.min(36,actor.position.x*3));
   for(let i=0;i<22&&overlay.childElementCount<110;i++){
    const bit=document.createElement('i'),dx=Math.random()*50-25;
    bit.style.left=x+'%';bit.style.background=colors[i%colors.length];overlay.append(bit);
    const animation=bit.animate([
     {transform:'translateY(0)',easing:'ease-out'},
     {transform:'translate('+dx*.7+'vw,-'+(35+Math.random()*60)+'vh) rotate(380deg)',offset:.32,easing:'ease-in'},
     {transform:'translate('+dx+'vw,5vh) rotate(960deg)'}
    ],1700+Math.random()*1100);
    animation.onfinish=()=>bit.remove()
   }
  }
 }
 return {toss,clear(){
  for(const actor of pending.keys())delete actor.userData.paperAt;
  pending.clear();overlay.replaceChildren();mesh.visible=false;
  for(const p of particles)p.life=0
 },update(dt:number,focused:boolean,floor:(z:number,x:number)=>number){
  for(const [actor,time] of pending)if(performance.now()>=time){pending.delete(actor);launch(actor,focused)}
  if(!mesh.visible&&!cursor)return;
  let n=0;
  for(const p of particles){
   if(p.age>=p.life)continue;
   p.age+=dt;
   const phase=p.age*p.spin,drag=Math.exp(-1.65*dt);
   p.vx*=drag;p.vz*=drag;p.vy=Math.max(-1.55,p.vy-9.8*dt);
   p.x+=(p.vx+.46*Math.sin(phase))*dt;p.y+=p.vy*dt;p.z+=(p.vz+.32*Math.cos(phase))*dt;
   if(p.y<floor(p.z,p.x)+.05||p.y>10.8){p.life=0;continue}
   transform.position.set(p.x,p.y,p.z);transform.rotation.set(phase,p.spin,phase*.74);
   transform.scale.setScalar(T.MathUtils.clamp((p.life-p.age)*3,0,1));transform.updateMatrix();
   mesh.setMatrixAt(n,transform.matrix);mesh.setColorAt(n++,color.set(colors[Math.floor(p.spin*10)%colors.length]))
  }
  mesh.count=n;mesh.visible=n>0;
  if(n){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor!.needsUpdate=true}else cursor=0
 }}
}
