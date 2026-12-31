const VIDEO_ID='JNl1_hRwpXE';
const API='https://www.youtube.com/iframe_api';

export class ConcertYouTube{
 private player:any=null;
 private host:HTMLDivElement;
 private ready=false;
 private stateCode=-1;
 private wantPlay=false;
 private muted=false;
 private volume=.45;
 private sentVolume=-1;
 private loading=false;
 private poll=0;
 constructor(private onFail:()=>void){
  this.host=document.createElement('div');
  this.host.setAttribute('aria-hidden','true');
  Object.assign(this.host.style,{position:'fixed',left:'-10000px',top:'0',width:'320px',height:'180px',opacity:'0',pointerEvents:'none'});
  document.body.append(this.host);
  const retry=()=>{if(this.wantPlay&&this.ready&&this.stateCode!==1)this.resume()};
  window.addEventListener('pointerdown',retry,true);
  window.addEventListener('keydown',retry,true);
 }
 get playing(){return this.ready&&this.stateCode===1}
 get playhead(){
  if(!this.ready||typeof this.player?.getCurrentTime!=='function')return 0;
  const time=Number(this.player.getCurrentTime());
  return Number.isFinite(time)?time:0
 }
 setMuted(muted:boolean){
  this.muted=muted;
  if(!this.ready)return;
  if(muted)this.player.mute();else this.player.unMute()
 }
 setVolume(volume:number){
  this.volume=Math.max(0,Math.min(1,volume));
  this.applyVolume()
 }
 setPlaying(play:boolean){
  if(play){
   const changed=!this.wantPlay;
   this.wantPlay=true;
   if(!this.player&&!this.loading)this.load();
   if(this.ready&&(changed||[0,2,5].includes(this.stateCode)))this.resume()
  }else{
   const changed=this.wantPlay;
   this.wantPlay=false;
   if(this.ready&&(changed||[1,3].includes(this.stateCode)))this.player.pauseVideo()
  }
 }
 private applyVolume(){
  if(!this.ready||typeof this.player?.setVolume!=='function')return;
  const percent=Math.round(this.volume*100);
  if(percent===this.sentVolume)return;
  this.sentVolume=percent;
  this.player.setVolume(percent)
 }
 private resume(){
  try{this.player.playVideo()}catch{}
 }
 private load(){
  this.loading=true;
  const create=()=>{
   const YT=(window as any).YT;
   if(!YT?.Player)return false;
   this.create(YT);return true
  };
  if(create())return;
  if(!document.querySelector(`script[src="${API}"]`)){
   const script=document.createElement('script');script.src=API;document.head.append(script)
  }
  let attempts=0;
  this.poll=window.setInterval(()=>{
   if(create())return;
   if(++attempts>150){clearInterval(this.poll);this.loading=false;this.onFail()}
  },100)
 }
 private create(YT:any){
  clearInterval(this.poll);
  const playerVars:Record<string,string|number>={
   controls:0,disablekb:1,playsinline:1,loop:1,playlist:VIDEO_ID,rel:0,modestbranding:1
  };
  if(location.protocol.startsWith('http'))playerVars.origin=location.origin;
  this.player=new YT.Player(this.host,{
   videoId:VIDEO_ID,
   playerVars,
   events:{
    onReady:()=>{
     this.ready=true;this.loading=false;
     this.sentVolume=-1;this.applyVolume();
     if(this.muted)this.player.mute();else this.player.unMute();
     if(this.wantPlay)this.resume()
    },
    onStateChange:(event:any)=>{this.stateCode=event.data},
    onAutoplayBlocked:()=>{},
    onError:()=>{this.ready=false;this.stateCode=-1;this.onFail()}
   }
  })
 }
}
