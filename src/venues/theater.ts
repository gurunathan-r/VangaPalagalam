import {gameOrigin,gameUrl} from '../config/game-origin';
import {theaterWatchlist} from './theater-watchlist';
import {cinemaScreen} from './theatre.js';
import {RoomMedia} from '../audio/room-media';
import * as T from 'three';
import {CSS3DObject,CSS3DRenderer} from 'three/addons/renderers/CSS3DRenderer.js';

function videoId(value:string){
 try{
  const url=new URL(value),host=url.hostname.toLowerCase().replace(/^(www\.|m\.)/,'');
  if(!['https:','http:'].includes(url.protocol))return null;
  const id=host==='youtu.be'?url.pathname.slice(1):host==='youtube.com'?
   (url.pathname==='/watch'?url.searchParams.get('v'):url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)$/)?.[1]):null;
  return id&&/^[\w-]{11}$/.test(id)?id:null
 }catch{return null}
}

export class Theater{
 // A depth-tested transparent opening reveals the DOM player behind the game canvas.
 readonly screenOpening=new T.Mesh(
  new T.PlaneGeometry(cinemaScreen.width,cinemaScreen.height),
  new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:0,blending:T.NoBlending,depthTest:true,depthWrite:true,fog:false})
 );
 private projection=new CSS3DRenderer();
 private world=new T.Scene();
 private frame=document.createElement('iframe');
 private movie=document.createElement('video');
 private defaultMovieUrl=window.LINDEN?'public/movies/operation-mole.mp4':gameOrigin?'':'/movies/operation-mole.mp4';
 private movieUrl=this.defaultMovieUrl;
 private watchlist=theaterWatchlist(id=>this.playVideo(id));
 private playVideo(id:string){
  if(this.shared.state)this.shared.select('yt:'+id);
  else{this.id=id;this.load()}
 }
 private pickedUrl='';
 private yt:any;
 private ytReady=false;
 private sharedSource='';
 private alignTimer=0;
 private ytLoadTimer=0;
 private resume=document.createElement('button');
 private playbackStatus=document.createElement('span');
 private filmRunning=false;
 get playhead(){
  if(!this.movie.hidden)return this.movie.currentTime;
  return this.ytReady?this.yt.getCurrentTime():0
 }
 get playing(){return this.filmRunning}
 private playMovie(){
  void this.movie.play().catch(error=>{
   if(error.name==='NotAllowedError'&&!this.selection.hidden&&!this.movie.hidden)this.resume.hidden=false
  })
 }
 private selection=document.createElement('form');
 private width=0;
 private height=0;
 private id='';
 private focused=false;
 private viewingCamera=new T.PerspectiveCamera(50,1,.1,200);
 private view=document.createElement('button');
 get watching(){return this.focused}
 private setFocus(on:boolean){
  if(on||this.focused)this.faceScreen();
  this.focused=on;this.projection.domElement.classList.toggle('cinema-focus',on);
  this.view.textContent=on?'Return to room':'Screen view';
  if(on&&document.pointerLockElement)document.exitPointerLock()
 }
 constructor(readonly shared:RoomMedia,private faceScreen:()=>void,private notify?:(msg:string)=>void){
  this.screenOpening.position.set(0,cinemaScreen.y,cinemaScreen.z);this.screenOpening.visible=false;
  const layer=this.projection.domElement;layer.className='theater-projection';layer.hidden=true;
  document.body.append(layer);
  this.frame.title='Movie theater YouTube player';this.frame.width='960';this.frame.height='420';
  this.frame.allow='autoplay; fullscreen; encrypted-media; picture-in-picture';this.frame.allowFullscreen=true;
  this.frame.referrerPolicy='strict-origin-when-cross-origin';
  const panel=document.createElement('div');panel.className='cinema-panel';
  this.movie.addEventListener('loadedmetadata',()=>{
   // The bundled widescreen film is tagged as 16:9 despite its 1280×536 frames.
   this.movie.toggleAttribute('data-wide',this.movie.currentSrc.endsWith('/movies/operation-mole.mp4'));
   this.align()
  });
  this.resume.type='button';this.resume.className='playback-resume';this.resume.textContent='Enable playback';this.resume.hidden=true;
  this.resume.onclick=()=>{if(this.ytReady)this.yt.playVideo();else this.playMovie()};
  this.playbackStatus.className='playback-status';
  this.playbackStatus.setAttribute('role','status');
  this.movie.onpause=this.movie.onended=this.movie.onemptied=()=>{if(!this.movie.hidden)this.filmRunning=false};
  this.movie.onplaying=()=>{if(!this.movie.hidden)this.filmRunning=true;this.resume.hidden=true;this.playbackStatus.textContent=''};
  this.movie.onerror=()=>{if(!this.movie.hidden)this.playbackStatus.textContent='This video could not be played. Choose another video file.'};
  this.movie.onloadstart=()=>{this.playbackStatus.textContent='';this.resume.hidden=true};
  this.movie.controls=true;this.movie.playsInline=true;this.movie.width=960;this.movie.height=420;
  this.movie.hidden=true;
  panel.append(this.frame,this.movie);
  const screen=new CSS3DObject(panel);screen.position.copy(this.screenOpening.position);screen.scale.setScalar(cinemaScreen.width/960);
  this.world.add(screen);
  this.selection.hidden=true;this.selection.className='theater-controls';
  const input=document.createElement('input'),button=document.createElement('button');
  input.type='url';input.required=true;input.placeholder='YouTube video link';input.setAttribute('aria-label',input.placeholder);
  button.textContent='Load video';this.selection.append(input,button);
  this.view.type='button';this.view.onclick=()=>this.setFocus(!this.focused);
  this.selection.prepend(this.view);
  const picker=document.createElement('input'),pick=document.createElement('button');
  picker.type='file';picker.accept='video/*';picker.hidden=true;
  pick.type='button';pick.textContent='Choose video file';pick.onclick=()=>picker.click();
  picker.onchange=async()=>{
   const file=picker.files?.[0];if(!file)return;
   if(shared.state){
    try{await shared.upload(file)}
    catch{
     const msg='Could not share this video file (256 MB limit).';
     this.playbackStatus.textContent=msg;
     this.notify?.(msg);
    }
    picker.value='';return
   }
   if(this.pickedUrl)URL.revokeObjectURL(this.pickedUrl);
   this.movie.loop=false;this.movieUrl=this.pickedUrl=URL.createObjectURL(file);this.id='';this.load();picker.value=''
  };
  this.selection.append(pick,picker,this.resume,this.playbackStatus);shared.mount(this.selection);
  document.addEventListener('keydown',e=>{
   if(e.key!=='Escape'||!this.focused)return;
   if(document.querySelector('dialog[open]')||document.querySelector('.ph.open'))return;
   this.setFocus(false)
  });
  document.getElementById('gameui')!.append(this.selection,this.watchlist);
  input.oninput=()=>input.setCustomValidity('');
  this.selection.onsubmit=e=>{
   e.preventDefault();const id=videoId(input.value.trim());
   if(!id){input.setCustomValidity('Enter a YouTube video link.');input.reportValidity();return}
   this.playVideo(id);input.blur()
  }
 }
 private load(){
  this.resetShared();
  const useMovie=!!this.movieUrl&&!this.id;
  this.frame.hidden=!this.id;this.movie.hidden=!useMovie;
  this.watchlist.hidden=!!this.id||useMovie;
  if(useMovie){
   this.frame.removeAttribute('src');
   if(this.movie.getAttribute('src')!==this.movieUrl)this.movie.src=this.movieUrl!;
   this.playMovie();
   return
  }
  this.movie.pause();
  if(!this.id){this.frame.removeAttribute('src');return}
  this.loadYoutube(this.id,false)}
 private loadYoutube(id:string,shared:boolean){
    clearTimeout(this.ytLoadTimer);this.ytLoadTimer=0;
    const start=()=>{
     clearTimeout(this.ytLoadTimer);this.ytLoadTimer=0;
     if(this.selection.hidden||(shared?this.sharedSource!=='yt:'+id:this.shared.state||this.id!==id))return;
     const YT=(window as any).YT;
     this.frame.removeAttribute('src');
     const holder=document.createElement('div');this.frame.replaceWith(holder);
     this.yt=new YT.Player(holder,{width:960,height:420,videoId:id,playerVars:{controls:shared?0:1,disablekb:shared?1:0,playsinline:1,loop:shared?1:0,playlist:id},events:{onReady:()=>{this.ytReady=true;this.align()},onAutoplayBlocked:()=>{this.resume.hidden=false},onStateChange:(event:any)=>{if(event.target!==this.yt)return;if(event.data===1){this.filmRunning=true;this.resume.hidden=true}else if(event.data!==3)this.filmRunning=false},onError:()=>{this.filmRunning=false;this.playbackStatus.textContent='YouTube could not play this video here. Choose another link or file.'}}});
     this.frame=this.yt.getIframe();this.frame.style.pointerEvents=shared?'none':'auto';this.frame.allow='autoplay; encrypted-media; fullscreen'
    };
    if((window as any).YT?.Player)start();else{
     (window as any).onYouTubeIframeAPIReady=start;
     if(!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')){const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';document.head.append(script)}
     this.ytLoadTimer=window.setTimeout(()=>{
      if(!this.ytReady&&!this.selection.hidden){
       this.playbackStatus.textContent='YouTube player timed out. Check your connection or choose a video file.'
      }
     },15000);
    }
 }
 private resetShared(){
  this.filmRunning=false;clearInterval(this.alignTimer);clearTimeout(this.ytLoadTimer);this.ytLoadTimer=0;this.resume.hidden=true;this.playbackStatus.textContent='';
  if(this.yt){const anchor=document.createElement('iframe');this.frame.before(anchor);this.yt.destroy();this.frame=anchor;anchor.allow='autoplay; fullscreen; encrypted-media; picture-in-picture';anchor.title='Movie theater YouTube player';this.yt=null}
  this.sharedSource='';this.ytReady=false;this.movie.controls=true
 }
 refresh(){
  const state=this.shared.state;
  if(!state){this.resetShared();if(!this.selection.hidden)this.load();return}
  if(this.sharedSource!==state.source){
   this.resetShared();this.sharedSource=state.source;
   this.movie.controls=false;this.movie.loop=true;
   const youtube=state.source.startsWith('yt:');
   this.watchlist.hidden=state.source!=='default'||!!this.defaultMovieUrl;
   if(!this.watchlist.hidden){
    this.movie.pause();this.movie.hidden=true;this.frame.hidden=true;
    this.frame.removeAttribute('src');this.shared.timeline(0,0);return;
   }
   this.movie.hidden=youtube;this.frame.hidden=!youtube;
   if(youtube){
    this.movie.pause();
    this.loadYoutube(state.source.slice(3),true)
   }else{
    this.frame.removeAttribute('src');this.movie.src=state.source==='default'?this.defaultMovieUrl:gameUrl(state.source)
   }
   this.alignTimer=window.setInterval(()=>this.align(),800)
  }
  this.align()
 }
 private align(){
  const state=this.shared.state;if(!state||this.selection.hidden||!this.watchlist.hidden)return;
  const youtube=state.source.startsWith('yt:');
  if(youtube&&!this.ytReady)return;
  const duration=youtube?this.yt.getDuration():this.movie.duration;
  const target=this.shared.position()%(duration>0?duration:Infinity);
  this.shared.timeline(duration,target);
  if(youtube){
   if(Math.abs(this.yt.getCurrentTime()-target)>.8)this.yt.seekTo(target,true);
   if(state.playing&&this.yt.getPlayerState()!==1)this.yt.playVideo();
   if(!state.playing)this.yt.pauseVideo()
  }else if(this.movie.readyState){
   if(!this.movie.seeking&&Math.abs(this.movie.currentTime-target)>(this.movie.readyState<3?3:.85))this.movie.currentTime=target;
   if(state.playing&&this.movie.paused&&this.resume.hidden)this.playMovie();
   if(!state.playing)this.movie.pause()
  }
 }
 enter(active:boolean){
  this.resetShared();this.screenOpening.visible=active;
  this.projection.domElement.hidden=this.selection.hidden=!active;
  this.movie.loop=false;
  if(active){this.faceScreen();this.setFocus(false);this.load()}else{this.movie.pause();this.focused=false;this.watchlist.hidden=true;this.projection.domElement.classList.remove('cinema-focus');this.frame.removeAttribute('src')}
 }
 render(camera:T.PerspectiveCamera){
  if(this.width!==innerWidth||this.height!==innerHeight){
   this.width=innerWidth;this.height=innerHeight;this.projection.setSize(this.width,this.height)
  }
  if(this.focused){
   const lens=this.viewingCamera;lens.aspect=this.width/this.height;lens.updateProjectionMatrix();
   const halfHeight=Math.max(cinemaScreen.height/2,cinemaScreen.width/(2*lens.aspect));
   lens.position.set(0,cinemaScreen.y,cinemaScreen.z+halfHeight/(.88*Math.tan(T.MathUtils.degToRad(lens.fov/2))));
   this.projection.render(this.world,lens)
  }else this.projection.render(this.world,camera)
 }
}
