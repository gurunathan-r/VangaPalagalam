// Right-hand door of the lift bank beside the east wing staircase.
export const kctLift={x:96.1548,z:119.15,halfWidth:1.15,halfDepth:1.45,
 floors:[3.51013,11.20252,18.89490,26.58729,34.27968,41.97207]};

export function insideKctLift(x,z,margin=0){
 return Math.abs(x-kctLift.x)<kctLift.halfWidth+margin&&Math.abs(z-kctLift.z)<kctLift.halfDepth+margin;
}

export function kctLiftPosition(trip,now){
 const elapsed=now-trip.start;
 const progress=trip.duration?Math.max(0,Math.min(1,elapsed/trip.duration)):1;
 const eased=progress*progress*(3-2*progress);
 const from=kctLift.floors[trip.from],to=kctLift.floors[trip.to];
 return {y:from+(to-from)*eased,moving:progress<1,floor:trip.to};
}
