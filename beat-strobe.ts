export function beatStrobe(){
 const motion=matchMedia('(prefers-reduced-motion: reduce)');
 let previous=0,lastTime=-1,lastFlash=-Infinity;
 return (time:number,pulse:number,playing:boolean)=>{
  const jump=time<lastTime||time-lastTime>1;
  if(jump)lastFlash=-Infinity;
  const onset=pulse>.22&&pulse>previous+.018;
  previous=pulse;lastTime=time;
  if(!playing||motion.matches){lastFlash=-Infinity;return false}
  // Choose occasional beat windows consistently across listeners on the same track.
  const hash=Math.imul(Math.floor(time*2)^0x3ca1,0x45d9f3b)>>>0;
  if(!jump&&onset&&time-lastFlash>1.4&&((hash^(hash>>>16))>>>0)%5===0)lastFlash=time;
  return time-lastFlash<.09
 }
}
