export const games=[
 {size:2,x:-26,z:6,r:3},{size:4,x:-10,z:6,r:3.5},
 {size:8,x:8,z:6,r:4.5},{size:10,x:28,z:6,r:5},
 {size:0,x:8,z:-10,r:5.5}
];
export const platform={street:{x:-64,z:32},hall:{x:-24,z:-16}};
export function canBoard(space,x,z){
 // Include the platform lip up to the carriage, but exclude the ramp.
 if(space==='hall')return x>=-41&&x<=-11&&z>=-17.95&&z<=-13.65;
 return space==='street'&&x>=-81&&x<=-47&&z>=29.8&&z<=34.7
}
export function nearGame(g,x,z){return Math.hypot(g.x-x,g.z-z)<=g.r+2.4}
// West End lies 38 m before the portal, with the arena stop 22 m past the far end.
export const cityStop=-384,portal=-346,tunnelLength=300;
export function exterior(trainX){return trainX<portal+tunnelLength/2?'street':'hall'}
export const cycle=94.4;
export function timetable(seconds){
 const t=((seconds%cycle)+cycle)%cycle;
 const outbound=t<47.2,local=t%47.2;
 const origin=outbound?'street':'hall',destination=outbound?'hall':'street';
 const open=local>=1.1&&local<31.1;
 const u=Math.max(0,(local-32.2)/15);
 const progress=u*u*(3-2*u);
 return {origin,destination,open,door:Math.max(0,Math.min(1,local/1.1,(32.2-local)/1.1)),
  x:cityStop+360*(outbound?progress:1-progress),local,
  arrival:47.2-local,departure:31.1-local}
}

// Train.glb has a one-metre offset along X. Coordinates below include it.
export const doors=[-14,-4,3,11];
export const benches=[-11.9,-10.1,-7.9,-6.1,4.7,5.9,8.1,9.3].flatMap((x,i)=>
 [-1.03,1.03].map(z=>({x,z,yaw:i%2?-Math.PI/2:Math.PI/2,height:1.59})));
export function inCar(x,z){
 if(!Number.isFinite(x)||!Number.isFinite(z)||x< -14.9||x>12.65||Math.abs(z)>1.29)return false;
 if(Math.abs(z)<=.34)return true;
 if(Math.abs(x)<.82||x<-.6&&x> -1.45&&z< -1||x>12.22&&z>1)return false;
 return !benches.some(b=>Math.abs(x-b.x)<.57)
}
export function nearDoor(x,z){
 return doors.some(d=>Math.abs(x-d)<1)&&z>=-.55
}
