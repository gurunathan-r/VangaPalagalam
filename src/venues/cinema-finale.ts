import * as T from 'three';
import {cinemaScreen} from './theatre.js';

const palette=['#fff4d8','#ffc137','#ff548c','#66eed9','#ce94ff','#ff854c'];
const total=720;

// Evaluate the whole show from media time so seeks, pauses and late arrivals agree.
export function cinemaFinale(scene:T.Scene){
 const confetti=new T.InstancedMesh(new T.PlaneGeometry(.16,.095),new T.MeshBasicMaterial({side:T.DoubleSide}),total);
 const dummy=new T.Object3D();
 confetti.visible=false;confetti.frustumCulled=false;confetti.instanceMatrix.setUsage(T.DynamicDrawUsage);
 scene.add(confetti);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const overlay=document.createElement('canvas');
 overlay.width=1280;overlay.height=720;overlay.hidden=true;overlay.setAttribute('aria-hidden','true');
 Object.assign(overlay.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'5'});
 document.body.append(overlay);
 const ctx=overlay.getContext('2d')!;
 let seed=79;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const pieces=Array.from({length:total},(_,i)=>{
  confetti.setColorAt(i,new T.Color(palette[i%palette.length]));
  return {side:i%2?1:-1,delay:random()*.33,flight:7.3+random()*2.1,peak:5.7+4.3*random(),
   x:random()*20-10,z:-8+20*random(),spin:3+random()*6,phase:random()*6.28}
 });
 function clear(){confetti.visible=false;overlay.hidden=true}
 function update(time:number,playing:boolean,focused:boolean,floor:(z:number,x:number)=>number,
  show:typeof import('../../shared/show.mjs').defaults,clock:number){
  // Manual cues use server time so they also work with a paused movie.
  const now=clock*1000;
  const start=Math.max(show.paperAt,now>=show.encoreAt?show.encoreAt:0);
  const manualAge=(now-start)/1000;
  const movieAge=show.movieCues?time-(time>=79?79:60):-1;
  const age=start&&manualAge>=0&&manualAge<10?manualAge:movieAge;
  const lightAge=(now-show.lightsAt)/1000;
  const movieLights=show.movieCues&&playing&&time>=60&&time<85;
  const phase=show.lightsAt&&lightAge>=0&&lightAge<25?lightAge:movieLights?time:0;
  const pulse=reduced.matches?0:Math.pow(Math.sin(Math.PI*phase),6);
  const burst=age>=0&&age<10;
  overlay.hidden=!focused||(!burst&&!pulse);
  confetti.visible=burst&&!focused;
  if(!overlay.hidden){
   ctx.clearRect(0,0,1280,720);
   if(pulse){
    const glow=ctx.createRadialGradient(640,360,270,640,360,730);
    glow.addColorStop(0,'transparent');glow.addColorStop(1,'rgba(255,192,76,'+.36*pulse+')');
    ctx.fillStyle=glow;ctx.fillRect(0,0,1280,720)
   }
  }
  if(!burst)return pulse;
  let n=0;
  for(const p of pieces){
   const t=age-p.delay;
   if(t<0)continue;
   const u=Math.min(1,t/p.flight),rise=Math.min(1,t/1.45),fall=Math.max(0,(t-1.45)/(p.flight-1.45));
   const spread=1-(1-u)**2.5,phase=t*p.spin+p.phase;
   const sway=Math.sin(t*2+p.phase)*Math.sin(Math.PI*u);
   const x=T.MathUtils.lerp(p.side*7.4,p.x,spread)+sway*.55;
   const z=T.MathUtils.lerp(cinemaScreen.z+1,p.z,spread);
   const ground=floor(z,x)+.035;
   const y=T.MathUtils.lerp(1.1,p.peak,1-(1-rise)**3)-(p.peak-ground)*fall**1.15;
   const size=Math.min(1,(10-age)*2);
   if(focused){
    if(n++%4||reduced.matches)continue;
    ctx.save();ctx.translate(640+x*63,690-(y-ground)*65+u*42);
    ctx.rotate(phase);ctx.fillStyle=palette[Math.floor(n/4)%palette.length];ctx.globalAlpha=.88*size;
    ctx.fillRect(-6,-3,12,6*Math.cos(phase));ctx.restore()
   }else{
    dummy.position.set(x,y,z);dummy.rotation.set(T.MathUtils.lerp(phase,-Math.PI/2,Math.max(0,1-(1-u)*10)),0,phase);
    if(u===1)dummy.rotation.set(-Math.PI/2,0,p.phase);
    dummy.scale.setScalar(size);dummy.updateMatrix();confetti.setMatrixAt(n++,dummy.matrix)
   }
  }
  if(confetti.visible){confetti.count=n;confetti.instanceMatrix.needsUpdate=true}
  return pulse
 }
 return {clear,update}
}
