// East of West End Court. Keep the exit off the automatic queue trigger.
export const arenaPad={x:-46,z:-20,w:7,d:5,name:'Bat Arena queue'};
export const arenaExit={x:arenaPad.x,z:arenaPad.z+4};
export function insideArenaPad(x,z){
 return Math.abs(x-arenaPad.x)<=arenaPad.w/2&&Math.abs(z-arenaPad.z)<=arenaPad.d/2
}
