export type ConcertCue={beat:boolean,kick:boolean,crackle:boolean,pulse:number,laser:boolean,flash:boolean};

const quiet:ConcertCue={beat:false,kick:false,crackle:false,pulse:0,laser:false,flash:false};
const bands=[[42,155],[160,1500],[1800,8500]] as const;

export function concertOnsets(){
 const previous=[0,0,0],floor=[0,0,0],noise=[0,0,0],levels=[0,0,0];
 let lastTime=-1,primedAt=0,lastBeat=-Infinity,lastKick=-Infinity,lastCrackle=-Infinity,lastFlash=-Infinity;
 let pulse=0;
 function reset(){
  previous.fill(0);floor.fill(0);noise.fill(0);
  lastTime=-1;lastBeat=lastKick=lastCrackle=lastFlash=-Infinity;pulse=0;
 }
 function sample(time:number,spectrum:Uint8Array,hzPerBin:number):ConcertCue{
  if(time===lastTime)return {...quiet,pulse,laser:time-lastBeat<.14,flash:time-lastFlash<.07};
  const jump=lastTime<0||time<lastTime||time-lastTime>.22;
  if(jump){reset();primedAt=time}
  const dt=jump?1/60:time-lastTime;
  lastTime=time;
  let bassHit=false,midHit=false,trebleHit=false,strong=false;
  for(let band=0;band<bands.length;band++){
   const [low,high]=bands[band];
   const first=Math.max(1,Math.ceil(low/hzPerBin));
   const end=Math.min(spectrum.length,Math.floor(high/hzPerBin)+1);
   let power=0,peak=0;
   for(let i=first;i<end;i++){
    const value=spectrum[i]/255;
    power+=value*value;
    peak=Math.max(peak,value);
   }
   const level=levels[band]=.65*Math.sqrt(power/Math.max(1,end-first))+.35*peak;
   const rise=Math.max(0,level-previous[band]);
   const threshold=Math.max(band===0?.055:.045,noise[band]*3.2+.017);
   const contrast=Math.max(.028,floor[band]*.11);
   const crossed=!jump&&time-primedAt>.08&&level>.105&&level>floor[band]+contrast&&rise>threshold;
   if(band===0){
    bassHit=crossed;
    strong=crossed&&rise>Math.max(.11,threshold*1.3)&&level>.24;
   }else if(band===1)midHit=crossed;
   else trebleHit=crossed;
   previous[band]=level;
   floor[band]+= (level-floor[band])*(1-Math.exp(-dt*(jump?35:2.4)));
   noise[band]+=(rise-noise[band])*(1-Math.exp(-dt*3));
  }
  const kick=bassHit&&time-lastKick>.21;
  if(kick)lastKick=time;
  const beat=(kick||midHit||trebleHit)&&time-lastBeat>.17;
  if(beat)lastBeat=time;
  const crackle=kick&&strong&&time-lastCrackle>.85;
  if(crackle)lastCrackle=time;
  if(beat&&time-lastFlash>.38)lastFlash=time;
  pulse=Math.max(pulse*Math.exp(-dt*10),beat?(kick ? .48 : .22)+levels[0]*.45:levels[0]*.15);
  return {beat,kick,crackle,pulse:Math.min(1,pulse),laser:time-lastBeat<.14,flash:time-lastFlash<.07};
 }
 return {sample,reset};
}
