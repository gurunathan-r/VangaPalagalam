import {concertOnsets,type ConcertCue} from './concert-onsets';
// The indoor and outdoor mixes share one transport. Analyse before distance filtering.
export class ConcertAudio{
 private context:AudioContext|null=null;
 private analyser:AnalyserNode|null=null;
 private onsetAnalyser:AnalyserNode|null=null;
 private indoor:GainNode|null=null;
 private master:GainNode|null=null;
 private muted=false;
 private beats=concertOnsets();
 cue:ConcertCue|null=null;
 private stacks:{filter:BiquadFilterNode,gain:GainNode,pan:StereoPannerNode,x:number,z:number,lastFreq:number,lastGain:number,lastPan:number}[]=[];
 private lastMaster=-1;
 private lastIndoor=-1;
 readonly bins=new Uint8Array(512);
 private spectrum=new Uint8Array(1024);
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
   const analyser=this.analyser=ctx.createAnalyser();
   analyser.fftSize=1024;analyser.smoothingTimeConstant=.25;
   const onsetAnalyser=this.onsetAnalyser=ctx.createAnalyser();
   onsetAnalyser.fftSize=2048;onsetAnalyser.smoothingTimeConstant=0;
   onsetAnalyser.minDecibels=-77;onsetAnalyser.maxDecibels=-16;
   this.master=ctx.createGain();
   this.master.gain.value=this.muted?0:1;
   this.master.connect(ctx.destination);
   this.player.muted=false;
   source.connect(onsetAnalyser).connect(analyser);
   this.indoor=ctx.createGain();this.indoor.gain.value=0;analyser.connect(this.indoor).connect(this.master);
   for(const {x,z} of this.positions){
    const filter=ctx.createBiquadFilter(),gain=ctx.createGain(),pan=ctx.createStereoPanner();
    filter.type='lowpass';filter.Q.value=.65;gain.gain.value=0;
    analyser.connect(filter).connect(gain).connect(pan).connect(this.master);
    this.stacks.push({filter,gain,pan,x,z,lastFreq:-1,lastGain:-1,lastPan:-2})
   }
  }
  void this.context.resume().catch(()=>{})
 }
 setMuted(muted:boolean){
  this.muted=muted;
  const target=muted?0:1;
  if(this.master){
   if(Math.abs(target-this.lastMaster)>=.002){
    this.lastMaster=target;
    this.master.gain.setTargetAtTime(target,this.context!.currentTime,.025);
   }
  }else this.player.muted=muted;
 }
 resetCues(){this.beats.reset();this.cue=null}
 setSpace(space:string){
  this.resetCues();
  this.outside=space==='street';
  const indoorTarget=space==='club'?1:0;
  if(this.indoor&&Math.abs(indoorTarget-this.lastIndoor)>=.002){
   this.lastIndoor=indoorTarget;
   this.indoor.gain.setTargetAtTime(indoorTarget,this.context!.currentTime,.04);
  }
  if(!this.outside){
   for(const stack of this.stacks){
    if(Math.abs(stack.lastGain)>=.002){
     stack.lastGain=0;
     stack.gain.gain.setTargetAtTime(0,this.context!.currentTime,.04);
    }
   }
   this.sub?.pause();this.player.volume=.36
  }
 }
 setEnvelope(bytes:Uint8Array){this.envelope=bytes}
 update(x:number,z:number,yaw:number,dt:number,defaultTrack:boolean,reactive=false){
  const ctx=this.context;
  if(ctx&&this.analyser){
   this.analyser.getByteFrequencyData(this.bins);
   if(reactive&&this.onsetAnalyser&&ctx.state==='running'&&!this.player.paused&&!this.player.ended&&!this.player.seeking&&this.player.readyState>=2){
    this.onsetAnalyser.getByteFrequencyData(this.spectrum);
    this.cue=this.beats.sample(this.player.currentTime,this.spectrum,ctx.sampleRate/this.onsetAnalyser.fftSize);
   }else if(this.cue)this.resetCues();
   let bass=0;for(let i=1;i<=4;i++)bass+=this.bins[i]/1020;
   this.bassFloor+=(bass-this.bassFloor)*(1-Math.exp(-dt*2.7));
   this.pulse=Math.max(this.pulse*Math.exp(-dt*8),Math.min(1,Math.max(0,bass-this.bassFloor)*4+bass*.2));
   if(!this.outside)return;
   const now=ctx.currentTime;
   for(const stack of this.stacks){
    const dx=stack.x-x,dz=stack.z-z,d=Math.hypot(dx,dz,2);
    const clarity=Math.max(0,Math.min(1,(46-d)/32));
    const freq=110*Math.pow(165,clarity);
    const gain=.5/(1+Math.pow(d/23,1.85));
    const pan=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/d;
    if(Math.abs(freq-stack.lastFreq)>=2){stack.lastFreq=freq;stack.filter.frequency.setTargetAtTime(freq,now,.08)}
    if(Math.abs(gain-stack.lastGain)>=.002){stack.lastGain=gain;stack.gain.gain.setTargetAtTime(gain,now,.08)}
    if(Math.abs(pan-stack.lastPan)>=.002){stack.lastPan=pan;stack.pan.pan.setTargetAtTime(pan,now,.08)}
   }
  }else if(this.sub){
   this.pulse=defaultTrack&&!this.player.paused?(this.envelope?.[Math.floor(this.player.currentTime*20)]??0)/255:0;
   if(!this.outside)return;
   let d=Infinity;
   for(let i=0;i<this.positions.length;i++){
    const p=this.positions[i],dist=Math.hypot(x-p.x,z-p.z);
    if(dist<d)d=dist
   }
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
