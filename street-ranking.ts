import * as T from 'three';
import {dress,initial,pose} from './avatar';
import trailerUrl from './media/leaderboard-trailer.mp4?url';

type Row={name:string,ms:number};
export const rankingTrailerX=-3.95;
const gold=0xffbf50,ink=0x133139;
function panel(parent:T.Group,w:number,h:number,x:number,y:number,z:number){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=Math.round(1024*h/w);
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 const face=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map:texture}));
 face.position.set(x,y,z);parent.add(face);
 return {ctx:canvas.getContext('2d')!,texture}
}
export function streetRanking(city:T.Group){
 const board=new T.Group(),base=new T.Group();
 board.position.set(-10.55,0,-7.1);base.position.set(-7.3,0,-8.45);
 board.rotation.y=.42;base.rotation.y=.55;city.add(board,base);
 function block(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,color:number){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial({color,roughness:.58}));
  mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh)
 }
 for(const x of [-1.7,1.7]){
  block(board,x,.45,0,.18,.9,.22,ink);
  block(board,x,.12,0,.46,.24,.58,0x526664)
 }
 block(board,0,2.15,0,4.6,3.22,.24,ink);
 block(board,0,3.79,0,4.72,.085,.37,gold);
 const {ctx:c,texture}=panel(board,4.4,3,0,2.15,.123);
 const trailer=new T.Group();
 trailer.position.x=rankingTrailerX;
 board.add(trailer);
 block(trailer,0,.55,0,.2,1.1,.22,ink);
 block(trailer,0,.12,0,.55,.24,.58,0x526664);
 block(trailer,0,1.8,0,2.64,1.56,.24,ink);
 block(trailer,0,2.6,0,2.7,.06,.3,gold);
 const video=document.createElement('video');
 video.preload='none';
 video.muted=true;
 video.loop=true;
 video.playsInline=true;
 const trailerTexture=new T.VideoTexture(video);
 trailerTexture.colorSpace=T.SRGBColorSpace;
 const screen=new T.Mesh(new T.PlaneGeometry(2.48,2.48*9/16),new T.MeshBasicMaterial({map:trailerTexture,toneMapped:false}));
 screen.position.set(0,1.8,.123);
 trailer.add(screen);
 const trailerPosition=trailer.getWorldPosition(new T.Vector3());
 let trailerNearby=false;
 function updateTrailer(viewer:T.Vector3|null){
  const shouldPlay=!!viewer&&viewer.distanceToSquared(trailerPosition)<(trailerNearby?22**2:18**2);
  if(shouldPlay===trailerNearby)return;
  trailerNearby=shouldPlay;
  if(!shouldPlay){video.pause();return}
  if(!video.src)video.src=trailerUrl;
  void video.play().catch(()=>{});
 }
 let previous='';
 function render(rows:Row[]){
  const lines=rows.slice(0,5).map(r=>[r.name,(r.ms/3600000).toFixed(2)+' h']);
  const key=JSON.stringify(lines);if(previous===key)return;previous=key;
  c.fillStyle='#10282e';c.fillRect(0,0,1024,700);
  c.fillStyle='#ffca65';c.font='bold 27px Arial';c.fillText('MARKET STREET    /    ALL TIME',40,53);
  c.font='900 69px Arial';c.fillStyle='#fff7e1';c.fillText('Leaderboard',36,134);
  c.textAlign='right';c.font='bold 29px Arial';c.fillStyle='#88dfce';c.fillText('HOURS PLAYED',980,132);c.textAlign='left';
  for(let i=0;i<5;i++){
   const y=168+i*103;
   c.fillStyle=i===0?'#ffc65a':i%2?'#204348':'#18373d';c.beginPath();c.roundRect(28,y,968,92,16);c.fill();
   c.fillStyle=i?'#8ddbc8':'#613909';c.font='bold 38px Arial';c.fillText('0'+(i+1),54,y+60);
   c.fillStyle=i?'#fff7e1':'#142b30';c.font='bold 46px Arial';c.fillText(lines[i]?.[0]??'—',145,y+61,585);
   c.textAlign='right';c.font='bold 39px Arial';c.fillText(lines[i]?.[1]??'',966,y+60,202);c.textAlign='left'
  }
  texture.needsUpdate=true
 }
 render([]);
 block(base,0,.12,0,2.14,.24,2.14,ink);
 block(base,0,.55,0,1.85,.72,1.85,0x28484b);
 block(base,0,.95,0,2,.09,2,gold);
 const plaque=panel(base,1.65,.55,0,.55,.93),p=plaque.ctx;
 p.fillStyle='#122629';p.fillRect(0,0,1024,342);p.textAlign='center';
 p.fillStyle='#ffd47b';p.font='bold 78px Arial';p.fillText('DEVELOPER',512,105);
 p.fillStyle='#fff5db';p.font='bold 170px Arial';p.fillText('4k4za',512,282);
 const statue=new T.Group();dress(statue,initial,true);statue.scale.setScalar(1.55);statue.userData.floorY=1;base.add(statue);
 const halo=new T.Group();base.add(halo);halo.position.set(0,3.15,-.54);
 const shine=new T.MeshBasicMaterial({color:0xffda7b});
 halo.add(new T.Mesh(new T.TorusGeometry(1.02,.024,6,64),shine));
 const gems=new T.InstancedMesh(new T.OctahedronGeometry(.085),shine,12);
 for(let i=0;i<12;i++)gems.setMatrixAt(i,new T.Matrix4().makeTranslation(1.17*Math.cos(i*Math.PI/6),1.17*Math.sin(i*Math.PI/6),0));
 halo.add(gems);
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let near=false,waveUntil=0;
 return {render,updateTrailer,update(t:number,dt:number,player:T.Vector3){
  const distance=player.distanceTo(base.position);
  if(distance>35){near=false;return}
  if(!near&&distance<7){waveUntil=t+2.5;near=true}
  if(distance>9)near=false;
  const motion=!reduced.matches;
  if(motion)halo.rotation.z=t*.35;
  statue.rotation.y=motion ? .23*Math.sin(t*.85):0;
  pose(statue,!motion?'Stand':t<waveUntil?'Wave':t%16<3?'Cheer':t%16<6?'Salute':'Stand',t,0,dt)
 }}
}
