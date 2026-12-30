import {ludoAreas} from './ludo.mjs';
import {games,cityStop,exterior} from './route.mjs';

// Dimensions measured on the top faces of the supplied platform and ramp.
const edge=-13.65, crest=-11, foot=-5.274, floor=-.45, deck=1.08;
export const platformBarrier={from:-41.5,to:-12.4,z:-13.92,base:deck,height:1.03};
function atBarrier(x,z,padding=.2){
 const rail=platformBarrier;
 return x>=rail.from-padding&&x<=rail.to+padding&&Math.abs(z-rail.z)<padding;
}
export function railFloor(x,z){
 if(z>edge||z< -18.25||x>=foot)return floor;
 return x<=crest?deck:floor+(deck-floor)*(foot-x)/(foot-crest)
}
export function railBlocked(x,z,px,pz){
 if(Math.abs(x)>43||z< -17.95||z>23)return true;
 // Slide along the elevated side instead of stepping through its vertical face.
 if((z>edge)!==(pz>edge)&&Math.abs(railFloor(x,z)-railFloor(px,pz))>.12)return true;
 if(atBarrier(x,z))return true;
 if(Math.abs(x+20)<1.94&&Math.abs(z+14.4)<.36)return true;
 return games.some(g=>Math.hypot(g.x-x,g.z-z)<g.r)||ludoAreas.some(g=>Math.hypot(g.x-x,g.z-z)<g.r)
}
export function trainBody(space,t){
 if(space==='hall')return {x:t.x,z:-20,left:16.64,right:17.125};
 if(space==='street'&&exterior(t.x)==='street')return {x:-64-(t.x-cityStop),z:36.7,left:17.125,right:16.64};
}
export function insideTrain(body,x,z,padding=.23){
 return !!body&&x>body.x-body.left-padding&&x<body.x+body.right+padding&&Math.abs(z-body.z)<1.775+padding
}
export function hallCameraBlocked(x,z,y){
 if(Math.abs(x)>44||z>34)return true;
 if(atBarrier(x,z,.14)&&y>=deck&&y<=deck+platformBarrier.height)return true;
 if(y<railFloor(x,z)+.18)return true;
 return [...games,...ludoAreas].some(g=>Math.hypot(x-g.x,z-g.z)<g.r&&y<3.9)
}
