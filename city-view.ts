import {MathUtils,type FogExp2,type PerspectiveCamera} from 'three';

const interiorFar=1600;
const interiorFog=.0028;

export function outdoorViewDistance(renderScale:number,mobile:boolean){
 const quality=MathUtils.clamp((renderScale-.6)/.4,0,1);
 return MathUtils.lerp(145,mobile?220:400,quality);
}

export function cityView(camera:PerspectiveCamera,fog:FogExp2){
 let wasOutside:boolean|undefined;
 return (outside:boolean,renderScale:number,mobile:boolean,dt:number)=>{
  const target=outside?outdoorViewDistance(renderScale,mobile):interiorFar;
  const distance=outside===wasOutside?MathUtils.damp(camera.far,target,3,dt):target;
  wasOutside=outside;
  if(Math.abs(camera.far-distance)>.05){
   camera.far=distance;
   camera.updateProjectionMatrix();
  }
  // Visibility is under 1% at the far plane, so culling blends into the horizon.
  fog.density=outside?Math.max(interiorFog,2.2/camera.far):interiorFog;
 };
}
