import {gameUrl} from '../config/game-origin';
export type Playback={room:string,source:string,title:string,position:number,playing:boolean,version:number,serverTime?:number,switchedAt?:number};
export class RoomMedia{
 state:Playback|null=null;
 private received=0;
 private controls=document.createElement('span');
 private seek=document.createElement('input');
 private base=0;
 private dragging=false;
 private toggle=document.createElement('button');
 key='';
 constructor(readonly room:string,private send:(type:string,data:unknown)=>void){
  this.controls.hidden=true;this.controls.className='room-playback';
  this.seek.type='range';this.seek.min='0';this.seek.step='0.1';this.seek.setAttribute('aria-label','Shared playback position');
  this.seek.oninput=()=>{this.dragging=true};
  this.seek.onpointercancel=()=>{this.dragging=false};
  this.seek.onchange=()=>{this.dragging=false;const s=this.state;if(s)this.send('media',{room,version:s.version,playing:s.playing,position:this.base+Number(this.seek.value)})};
  this.controls.append(this.seek);
  for(const [label,delta] of [['−15 s',-15],['Pause',0],['+15 s',15]] as const){
   const button=delta?document.createElement('button'):this.toggle;
   button.type='button';button.textContent=label;
   button.onclick=()=>{const s=this.state;if(s)this.send('media',{room,version:s.version,position:Math.max(0,this.position()+delta),playing:delta?s.playing:!s.playing})};
   this.controls.append(button)
  }
 }
 timeline(duration:number,offset:number){
  if(this.dragging)return;
  this.seek.disabled=!Number.isFinite(duration)||duration<=0;
  if(!this.seek.disabled){this.base=Math.max(0,this.position()-offset);this.seek.max=String(duration);this.seek.value=String(offset)}
 }
 mount(parent:HTMLElement){parent.append(this.controls)}
 clock(){return this.state?.serverTime!==undefined?(this.state.serverTime+performance.now()-this.received)/1000:Date.now()/1000}
 position(){return this.state?this.state.position+(this.state.playing?(performance.now()-this.received)/1000:0):0}
 apply(state:Playback|null){this.dragging=false;this.state=state;this.received=performance.now();this.controls.hidden=!state;this.toggle.textContent=state?.playing?'Pause':'Play'}
 select(source:string){this.send('media',{room:this.room,action:'select',source})}
 async upload(file:File){
  const key=this.key;
  const response=await fetch(gameUrl('/room-media'),{method:'POST',headers:{'x-upload-key':key,'x-media-title':encodeURIComponent(file.name)},body:file});
  if(!response.ok)throw Error('Upload failed');
  const source=await response.text();if(this.key===key&&this.state)this.select(source)
 }
}
