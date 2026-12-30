// The indoor and outdoor mixes share one transport. Analyse before distance filtering.
export class ConcertAudio{
 private context:AudioContext|null=null;
 private analyser:AnalyserNode|null=null;
 private indoor:GainNode|null=null;
 private stacks:{filter:BiquadFilter,gain:GainNode,pan:StereoPannerNode,x:number,z:number}[]=[];
 readonly bins=new Uint8Array(512);
 private bassFloor=0;
 pulse=0;
 private outside=false;
 private sub:HTMLAudioElement|null=null;
 private envelope:Uint8Array|null=null;
 constructor(readonly player:HTMLAudioElement,private positions:{x:number,z:number}[]){}
 unlock(){
  if(location.protocol==='file:'){
   // Local-file media cannot feed a Web Audio analyser in several browsers.
   if(!this.sub){this.sub=new Audio('public/music/concert-sub.mp3');this.sub.volume=0;this.sub.loop=true}
   return
  }
  if(!this.context){
   const ctx=this.context=new AudioContext();
   const source=ctx.createMediaElementSource(this.player);
   const analyser=this.analyser=ctx.createAnalyser();analyser.fftSize=1024;analyser.smoothingTimeConstant=.25;
   source.connect(analyser);
   this.indoor=ctx.createGain();this.indoor.gain.value=0;analyser.connect(this.indoor).connect(ctx.destination);
   for(const {x,z} of this.positions){
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    filter.type='lowpass';filter.Q.value=.65;gain.gain.value=0;
    analyser.connect(filter).connect(gain).connect(pan).connect(ctx.destination);
    this.stacks.push({filter,gain,pan,x,z})
   }
  }
  void this.context.resume().catch(()=>{})
 }
 setSpace(space:string){
  this.outside=space==='street';
  if(this.indoor)this.indoor.gain.setTargetAtTime(space==='club'?1:0,this.context!.currentTime,.04);
  if(!this.outside){
   for(const {gain} of this.stacks)gain.gain.setTargetAtTime(0,this.context!.currentTime,.04);
   this.sub?.pause();this.player.volume=.36
  }
 }
 setEnvelope(bytes:Uint8Array){this.envelope=bytes}
 update(x:number,z:number,yaw:number,dt:number,defaultTrack:boolean){
  const ctx=this.context;
  if(ctx&&this.analyser){
   this.analyser.getByteFrequencyData(this.bins);
   let bass=0;for(let i=1;i<=4;i++)bass+=this.bins[i]/1020;
   this.bassFloor+=(bass-this.bassFloor)*(1-Math.exp(-dt*2.7));
   this.pulse=Math.max(this.pulse*Math.exp(-dt*8),Math.min(1,Math.max(0,bass-this.bassFloor)*4+bass*.2));
   if(!this.outside)return;
   for(const stack of this.stacks){
    const dx=stack.x-x,dz=stack.z-z,d=Math.hypot(dx,dz,2);
    const clarity=Math.max(0,Math.min(1,(46-d)/32));
    stack.filter.frequency.setTargetAtTime(110*Math.pow(165,clarity),ctx.currentTime,.08);
    stack.gain.gain.setTargetAtTime(.5/(1+Math.pow(d/23,1.85)),ctx.currentTime,.08);
    stack.pan.pan.setTargetAtTime((dx*Math.cos(yaw)-dz*Math.sin(yaw))/d,ctx.currentTime,.08)
   }
  }else if(this.sub){
   this.pulse=defaultTrack&&!this.player.paused?(this.envelope?.[Math.floor(this.player.currentTime*20)]??0)/255:0;
   if(!this.outside)return;
   const d=Math.min(...this.positions.map(p=>Math.hypot(x-p.x,z-p.z)));
   const near=Math.max(0,Math.min(1,(46-d)/32)),volume=.36/(1+(d/23)**1.85);
   this.player.volume=volume*(defaultTrack?near:1);
   this.sub.volume=defaultTrack?volume*(1-near):0;
   this.sub.muted=this.player.muted;
   if(this.sub.volume>0&&!this.player.paused){
    if(this.sub.readyState&&Math.abs(this.sub.currentTime-this.player.currentTime)>.18)this.sub.currentTime=this.player.currentTime;
    if(this.sub.paused)void this.sub.play().catch(()=>{})
   }else this.sub.pause();
  }
 }
}
