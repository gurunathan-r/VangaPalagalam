const VIDEO_ID='JNl1_hRwpXE';
const API='https://www.youtube.com/iframe_api';

export class ConcertYouTube{
 private player:any=null;
 private panel:HTMLElement;
 private host:HTMLDivElement;
 private ready=false;
 private stateCode=-1;
 private wantPlay=false;
 private muted=false;
 private volume=.45;
 private sentVolume=-1;
 private loading=false;
 private poll=0;
 private disposed=false;
 private readonly retry=()=>{if(this.wantPlay&&this.ready&&this.stateCode!==1)this.resume()};
 constructor(private onFail:()=>void){
  this.panel=document.createElement('section');
  this.panel.className='concert-video';this.panel.hidden=true;
  this.panel.setAttribute('aria-label','Concert YouTube player');
  const bar=document.createElement('div');bar.className='concert-video-bar';
  const title=document.createElement('strong');title.textContent='Violet Live';
  const link=document.createElement('a');
  link.href='https://www.youtube.com/watch?v='+VIDEO_ID;
  link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open on YouTube ↗';
  const toggle=document.createElement('button');
  toggle.type='button';toggle.textContent='−';
  toggle.setAttribute('aria-label','Minimize concert video');
  toggle.setAttribute('aria-expanded','true');
  toggle.onclick=()=>{
   const minimized=this.panel.classList.toggle('minimized');
   toggle.textContent=minimized?'Show':'−';
   toggle.setAttribute('aria-label',minimized?'Show concert video':'Minimize concert video');
   toggle.setAttribute('aria-expanded',String(!minimized));
  };
  bar.append(title,link,toggle);
  this.host=document.createElement('div');this.host.className='concert-video-frame';
  this.panel.append(bar,this.host);
  (document.getElementById('gameui')??document.body).append(this.panel);
  window.addEventListener('pointerdown',this.retry,true);
  window.addEventListener('keydown',this.retry,true);
 }
 private clearPoll(){
  if(this.poll){clearInterval(this.poll);this.poll=0}
 }
 dispose(){
  this.disposed=true;
  this.clearPoll();
  this.wantPlay=false;
  this.loading=false;
  this.ready=false;
  this.stateCode=-1;
  window.removeEventListener('pointerdown',this.retry,true);
  window.removeEventListener('keydown',this.retry,true);
  try{if(typeof this.player?.destroy==='function')this.player.destroy()}catch{}
  this.player=null;
  this.panel.remove();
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
  this.panel.hidden=!play;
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
  if(this.disposed)return;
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
  this.clearPoll();
  this.poll=window.setInterval(()=>{
   if(this.disposed){this.clearPoll();return}
   if(create())return;
   if(++attempts>150){this.clearPoll();this.loading=false;this.onFail()}
  },100)
 }
 private create(YT:any){
  this.clearPoll();
  if(this.disposed)return;
  const playerVars:Record<string,string|number>={
   playsinline:1,loop:1,playlist:VIDEO_ID,rel:0,modestbranding:1
  };
  if(location.protocol.startsWith('http'))playerVars.origin=location.origin;
  this.player=new YT.Player(this.host,{
   videoId:VIDEO_ID,
   width:320,height:180,
   playerVars,
   events:{
    onReady:()=>{
     if(this.disposed)return;
     this.ready=true;this.loading=false;
     const iframe=this.player.getIframe?.();
     if(iframe)Object.assign(iframe.style,{display:'block',width:'100%',height:'auto',aspectRatio:'16/9',border:'0'});
     this.sentVolume=-1;this.applyVolume();
     if(this.muted)this.player.mute();else this.player.unMute();
     if(this.wantPlay)this.resume()
    },
    onStateChange:(event:any)=>{this.stateCode=event.data},
    onAutoplayBlocked:()=>{},
    onError:()=>{this.clearPoll();this.loading=false;this.ready=false;this.stateCode=-1;this.onFail()}
   }
  })
 }
}
