import * as T from 'three';

// Adapted from the supplied cloud pack. The sky group follows the camera.
export function createClouds(sky:T.Group){
 const loader=new T.TextureLoader();
 const textures=Array.from({length:6},(_,i)=>{
  const path='/models/clouds/cumulus_'+(i+1)+'.png';
  const map=loader.load(window.LINDEN?.files[path]||path);
  map.colorSpace=T.SRGBColorSpace;
  return map
 });
 const night=new T.Color(0x52658e),daylight=new T.Color(0xffffff);
 const sunset=new T.Color(0xffb189),tint=new T.Color();
 let seed=7;
 const random=()=> (seed=seed*16807%2147483647)/2147483647;
 const clouds=Array.from({length:48},(_,i)=>{
  const material=new T.SpriteMaterial({map:textures[i%6],transparent:true,depthWrite:false,fog:false});
  const sprite=new T.Sprite(material);
  const size=100+random()*105;
  sprite.scale.set(size,size/2,1);
  const z=(((i*17)%48+random())/48-.5)*1280;
  // Keep a low bank visible above the treeline and leave space above the player.
  sprite.position.set(0,Math.abs(z)>380?78+random()*55:115+random()*85,z);
  sky.add(sprite);
  return {sprite,offset:(i+random())/48,period:300+random()*160}
 });
 return (seconds:number,day:number,twilight:number)=>{
  tint.copy(night).lerp(daylight,day).lerp(sunset,.86*twilight);
  for(const {sprite,offset,period} of clouds){
   const p=sprite.position;
   p.x=(((seconds/period+offset)%1)-.5)*1440;
   const distance=Math.hypot(p.x,p.z);
   const edge=1-T.MathUtils.smoothstep(Math.abs(p.x),570,720);
   sprite.material.opacity=edge*(.48+.46*day)*(1-.32*T.MathUtils.smoothstep(distance,420,800));
   sprite.material.color.copy(tint)
  }
 }
}
