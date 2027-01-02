import {gameOrigin,gameUrl} from '../config/game-origin';
import {ConcertAudio} from './concert-audio';
import {ConcertYouTube} from './concert-youtube';
import envelope from '../assets/concert-envelope.txt?raw';
import {RoomMedia} from './room-media';
// Wall-clock playback lets visitors join the rotation already in progress.
type Track={title:string,url:string,seconds:number};
const defaultTrackUrl=window.LINDEN?'public/music/visual-uday-mashup-2026.mp3':'/music/visual-uday-mashup-2026.mp3';
const bundled=import.meta.glob('/club-music/*.{mp3,ogg,m4a,wav}',{eager:true,query:'?url&inline',import:'default'}) as Record<string,string>;
function readTrack(title:string,url:string):Promise<Track|null>{
 return new Promise(resolve=>{
  const probe=new Audio();
  probe.onloadedmetadata=()=>resolve(Number.isFinite(probe.duration)&&probe.duration>0?{title,url,seconds:probe.duration}:null);
  probe.onerror=()=>resolve(null);probe.preload='metadata';probe.src=url
 })
}
export class ClubRadio{
 private tracks:Track[]=gameOrigin?[]:[{
  title:'1 Hour Non Stop Mashup 2026 · Visual Uday',
  url:defaultTrackUrl,
  seconds:5084.112
 }];
 private soloTracks:Track[]=[];
 private soloUrls:string[]=[];
 private lastTrackText='';
 private player=new Audio();
 private yt=__DISABLE_CONCERT_YOUTUBE__?null:new ConcertYouTube(()=>{this.ytFailed=true;this.sync(true)});
 private ytActive=false;
 private ytFailed=false;
 readonly mix:ConcertAudio;
 get playing(){return !__DISABLE_CONCERT_YOUTUBE__&&this.ytActive&&this.yt?this.yt.playing:!this.player.paused&&!this.player.ended}
 get playhead(){return !__DISABLE_CONCERT_YOUTUBE__&&this.ytActive&&this.yt?this.yt.playhead:this.player.currentTime}
 get uploadedConcert(){
  return this.venue==='street'&&/^\/room-media\/[a-f0-9-]{36}$/i.test(this.shared.state?.source??'')
 }
 updateConcert(x:number,z:number,yaw:number,dt:number){
  if(!__DISABLE_CONCERT_YOUTUBE__&&this.ytActive&&this.yt){
   this.mix.update(x,z,yaw,dt,false);
   const time=this.yt.playhead,bins=this.mix.bins;
   if(this.yt.playing){
    const beat=Math.pow(Math.max(0,Math.cos(time*Math.PI*4)),5);
    this.mix.pulse=Math.max(.02,beat*.85);
    for(let i=0;i<bins.length;i++)bins[i]=Math.round(255*Math.exp(-i/85)*beat*(.7+.3*Math.sin(time*2.1+i*.37)))
   }else{
    this.mix.pulse=0;bins.fill(0)
   }
   let distance=Infinity;
   for(let i=0;i<this.stacks.length;i++){
    const s=this.stacks[i],d=Math.hypot(x-s.x,z-s.z);
    if(d<distance)distance=d
   }
   this.yt.setVolume(.6/(1+Math.pow(distance/23,1.85)));
   return
  }
  this.mix.update(x,z,yaw,dt,this.current===defaultTrackUrl,this.uploadedConcert)
 }
 private beatEnvelope=Uint8Array.from(atob(envelope),c=>c.charCodeAt(0));
 readonly fireworkBeat=(secondsAgo:number)=>{
  if((!__DISABLE_CONCERT_YOUTUBE__&&this.ytActive)||this.current!==defaultTrackUrl)return null;
  if(this.player.paused||this.player.readyState<2)return 0;
  // Pick the clearest bass onset in the short window after the shell reaches the skyline.
  const samples=this.beatEnvelope,first=Math.round((this.playhead-secondsAgo)*20);
  let best=0,offset=0;
  for(let i=0;i<=15;i++){
   const index=((first+i)%samples.length+samples.length)%samples.length;
   const strength=samples[index]-.85*samples[(index+samples.length-1)%samples.length];
   if(strength>best){best=strength;offset=i*.05}
  }
  return offset
 };
 private active=false;
 private muted=localStorage.getItem('vp-club-mute')==='on';
 private current='';
 private timer=0;
 constructor(readonly shared:RoomMedia,private stacks:{x:number,z:number}[]){
  if(gameOrigin&&location.protocol!=='file:')this.player.crossOrigin='anonymous';
  this.mix=new ConcertAudio(this.player,stacks);
  if(location.protocol==='file:')this.mix.setEnvelope(this.beatEnvelope);
  shared.mount(document.getElementById('club-radio')!);
  this.player.volume=.36;
  this.player.onended=()=>this.sync(true);
  const toggle=document.querySelector<HTMLButtonElement>('#music-toggle')!;
  const outdoor=document.querySelector<HTMLButtonElement>('#concert-mute')!;
  const label=()=>{toggle.textContent=this.muted?'Play music':'Mute music';outdoor.textContent=this.muted?'Unmute concert':'Mute concert';outdoor.setAttribute('aria-pressed',String(this.muted))};
  outdoor.onclick=()=>toggle.click();
  label();toggle.onclick=()=>{this.muted=!this.muted;localStorage.setItem('vp-club-mute',this.muted?'on':'off');label();this.sync(true)};
  const picker=document.querySelector<HTMLInputElement>('#songs')!;
  picker.onchange=async()=>{
   if(this.shared.state&&picker.files?.length){
    try{await this.shared.upload(picker.files[0])}catch{document.getElementById('track')!.textContent='Could not share this audio file (256 MB limit).'}
    picker.value='';return
   }
   const additions=await Promise.all(Array.from(picker.files||[]).map(async file=>{
    const url=URL.createObjectURL(file),track=await readTrack(file.name.replace(/\.[^.]+$/,''),url);
    if(!track)URL.revokeObjectURL(url);
    else this.soloUrls.push(url);
    return track
   }));
   this.soloTracks.push(...additions.filter((t):t is Track=>!!t));picker.value='';this.sync(true)
  };
  void Promise.all(Object.entries(bundled).sort(([a],[b])=>a.localeCompare(b)).map(([path,url])=>
   readTrack(path.split('/').pop()!.replace(/\.[^.]+$/,''),url)
  )).then(items=>{this.tracks.unshift(...items.filter((t):t is Track=>!!t));this.sync(true)});
 }
 private venue='';
 private stageOn=true;
 private clubOn=true;
 venues(stage:boolean,club:boolean){
  if(stage===this.stageOn&&club===this.clubOn)return;
  this.stageOn=stage;this.clubOn=club;this.sync(true)
 }
 enter(space:string){
  this.venue=space;
  const active=space==='club'||space==='street';this.mix.setSpace(space);
  document.getElementById('concert-mute')!.hidden=space!=='street';
  this.active=active;document.getElementById('club-radio')!.hidden=space!=='club';
  clearInterval(this.timer);this.refresh();
  if(active)this.timer=window.setInterval(()=>this.sync(false),400)
 }
 refresh(){
  document.querySelector<HTMLInputElement>('#songs')!.multiple=!this.shared.state;
  this.sync(true)
 }
 private setTrackText(status:HTMLElement,text:string){
  if(this.lastTrackText!==text){this.lastTrackText=text;status.textContent=text}
 }
 dispose(){
  clearInterval(this.timer);
  this.player.pause();
  for(const url of this.soloUrls)URL.revokeObjectURL(url);
  this.soloUrls.length=0;
  this.soloTracks.length=0;
 }
 private sync(force:boolean){
  if(!this.active||!(this.venue==='club'?this.clubOn:this.stageOn)){
   this.player.pause();
   this.ytActive=false;this.yt?.setPlaying(false);
   return
  }
  this.mix.setMuted(this.muted);
  const state=this.shared.state;
  const status=document.getElementById('track')!;
  const concertDefault=!__DISABLE_CONCERT_YOUTUBE__&&!!this.yt&&this.venue==='street'&&!this.ytFailed&&(!state||state.source==='default'||state.source.endsWith('/city-soundtrack'));
  if(concertDefault&&this.yt){
   if(!this.ytActive){this.ytActive=true;this.player.pause()}
   this.yt.setMuted(this.muted);
   this.yt.setPlaying(!state||state.playing!==false);
   return
  }
  if(this.ytActive){this.ytActive=false;this.yt?.setPlaying(false)}
  const tracks=state?this.tracks:[...this.tracks,...this.soloTracks];
  const sharedTrack=state&&state.source!=='default'?{url:gameUrl(state.source),title:state.title}:null;
  if(!sharedTrack&&!tracks.length){
   this.player.pause();
   if(this.current){this.player.removeAttribute('src');this.player.load();this.current=''}
   if(state)this.shared.timeline(0,0);
   this.setTrackText(status,'Choose an audio file to start playback.');
   return
  }
  let offset=sharedTrack
   ?this.shared.position()%(this.current===sharedTrack.url&&this.player.duration>0?this.player.duration:Infinity)
   :(state?this.shared.position():Date.now()/1000)%tracks.reduce((sum,t)=>sum+t.seconds,0);
  const track=sharedTrack??tracks.find(t=>{if(offset<t.seconds)return true;offset-=t.seconds;return false})!;
  if(state)this.shared.timeline(this.current===track.url?this.player.duration:0,offset);
  this.player.loop=!!state&&state.source!=='default'||tracks.length===1;
  if(this.current===track.url&&!force&&(!state||Math.abs(this.player.currentTime-offset)<1))return;
  if(this.current!==track.url){this.mix.resetCues();this.player.src=track.url;this.current=track.url}
  if(this.player.readyState){
   if(Math.abs(this.player.currentTime-offset)>.12)this.mix.resetCues();
   this.player.currentTime=offset;
  }else this.player.onloadedmetadata=()=>this.sync(true);
  this.setTrackText(status,track.title);
  if(state&&!state.playing){this.player.pause();return}
  void this.player.play().catch(()=>{if(this.active&&this.current===track.url)this.setTrackText(status,'Playback paused. Use the music toggle to resume.')})
 }
}
