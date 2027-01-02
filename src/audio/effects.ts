import sprintUrl from '../../audio/sprint.mp3?url&no-inline';
export type Cue='enter'|'door'|'seat'|'rise'|'chat'|'key'|'click'|'travel'|'clap'|'voice'|'join'|'step'|'impact'|'sip'|'crunch'|'fireworks';
export type Ground='paving'|'grass'|'wood'|'tile';
export class Effects{
 private context?:AudioContext;
 private noise?:AudioBuffer;
 private master?:GainNode;
 enabled=localStorage.getItem('vp-effects')!=='off';
 private sprintClip=new Audio();
 private sprinting=false;
 constructor(){this.sprintClip.preload='none';this.sprintClip.loop=true;this.sprintClip.volume=.4}
 sprint(moving:boolean){
  const active=moving&&this.enabled;
  if(active===this.sprinting)return;
  this.sprinting=active;
  if(active){
   if(!this.sprintClip.getAttribute('src'))this.sprintClip.src=sprintUrl;
   void this.sprintClip.play().catch(()=>{});
  }
  else{this.sprintClip.pause();this.sprintClip.currentTime=0}
 }
 unlock(){
  if(!this.enabled)return;
  try{
   if(!this.context){
    const ctx=this.context=new AudioContext();this.master=ctx.createGain();this.master.gain.value=.48;this.master.connect(ctx.destination);
    this.noise=ctx.createBuffer(1,ctx.sampleRate*.4,ctx.sampleRate);
    const data=this.noise.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
   }
   if(this.context.state==='suspended')void this.context.resume().catch(()=>{})
  }catch{/* Audio may be unavailable while WebGL play is still supported. */}
 }
 toggle(){this.enabled=!this.enabled;localStorage.setItem('vp-effects',this.enabled?'on':'off');if(this.master)this.master.gain.value=this.enabled?.48:0;if(this.enabled)this.unlock()}
 private burst(hz:number,duration:number,level:number,delay=0,noise=false,end=hz){
  const ctx=this.context;if(!ctx||!this.master||!this.enabled||ctx.state==='closed')return;
  const t=ctx.currentTime+delay,gain=ctx.createGain();gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(level,t+.005);gain.gain.exponentialRampToValueAtTime(.0001,t+duration);gain.connect(this.master);
  if(noise){
   const src=ctx.createBufferSource(),filter=ctx.createBiquadFilter();src.buffer=this.noise!;filter.type='lowpass';filter.frequency.value=hz;src.connect(filter);filter.connect(gain);src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect()};src.start(t,Math.random()*.12);src.stop(t+duration)
  }else{
   const src=ctx.createOscillator();src.type='sine';src.frequency.setValueAtTime(hz,t);src.frequency.exponentialRampToValueAtTime(end,t+duration);src.connect(gain);src.onended=()=>{src.disconnect();gain.disconnect()};src.start(t);src.stop(t+duration)
  }
 }
 play(cue:Cue,ground:Ground='paving',strength=1){
  if(!this.enabled)return;
  switch(cue){
   case 'step':{
    const rough=ground==='grass',wood=ground==='wood',pitch=wood?140:rough?70:100;
    this.burst(pitch*(.94+Math.random()*.12),.095,.18*strength,0,false,pitch*.56);
    this.burst(rough?1650:wood?850:ground==='tile'?3300:2500,rough?.13:.055,.19*strength,.015,true);break
   }
   case 'fireworks':
    for(let i=0;i<5;i++){this.burst(140,.18,.19,i*.32,false,48);this.burst(3600,.045,.19,i*.32+.04,true);this.burst(2400,.055,.14,i*.32+.12,true)}
    break;
   case 'sip':
    this.burst(1500,.16,.12,.49,true);this.burst(320,.1,.11,.64,false,195);
    this.burst(105,.14,.16,.75,false,68);break;
   case 'crunch':this.burst(2800,.055,.25,.69,true);this.burst(1900,.07,.18,.79,true);break;
   case 'impact':this.burst(170,.17,.56*strength,0,false,54);this.burst(1850,.055,.34*strength,.002,true);break;
   case 'door':this.burst(780,.065,.25,0,true);this.burst(115,.15,.19,.07,false,54);break;
   case 'seat':case 'rise':this.burst(1100,.18,.14,0,true);this.burst(cue==='seat'?120:74,.11,.1,.02,false,cue==='seat'?60:105);break;
   case 'clap':this.burst(3800,.09,.44,0,true);this.burst(3400,.09,.35,.20,true);break;
   case 'key':this.burst(2600,.10,.12);this.burst(3100,.13,.09,.04);break;
   case 'chat':this.burst(690,.10,.12,0,false,920);break;
   case 'travel':case 'enter':this.burst(1250,.24,.15,0,true);break;
   case 'join':case 'voice':this.burst(440,.115,.1,0,false,770);break;
   case 'click':this.burst(660,.045,.10,0,false,350);break
  }
 }
}
