type Player={id:string,nick:string,space:string,quiet:boolean};
import {defaults,shapes,durations} from '../../shared/show.mjs';
type Settings=typeof defaults;
const switches=['domeLasers','movieCues','autoFireworks','stage','club','stageLights','clubLights','stageLasers','clubLasers','stageChill','clubChill','disco','floor','snow','strobe','clubStrobe','stageFlames'] as const;
export function dashboard(send:Function,focus:()=>void,enabled:()=>boolean,onOpen?:()=>void){
 const get=<T extends HTMLElement=HTMLButtonElement>(id:string)=>document.getElementById(id) as T;
 const panel=get('controls'),launch=get('admin'),roster=get<HTMLSelectElement>('admin-player');
 const message=get<HTMLInputElement>('announcement'),feedback=get('admin-feedback');
 const sky=get<HTMLSelectElement>('admin-sky'),slow=get<HTMLSelectElement>('admin-slow');
 let players:Player[]=[],signature='',confirmId='',settings:Settings;
 const selected=()=>players.find(p=>p.id===roster.value);
 function cancel(){
  confirmId='';get('admin-kick').textContent='Disconnect'
 }
 function refresh(){
  cancel();
  const player=selected();
  get('admin-quiet').textContent=player?.quiet?'Restore room chat':'Mute room chat';
  for(const id of ['admin-quiet','admin-kick','admin-note','admin-bring'])get(id).disabled=!player
 }
 function toggle(open:boolean){
  if(launch.hidden||!enabled())return;
  if(open){
   if(document.pointerLockElement)document.exitPointerLock();
   onOpen?.();
  }
  panel.hidden=!open;launch.setAttribute('aria-expanded',String(open));cancel();
  if(!open)focus()
 }
 launch.onclick=()=>toggle(panel.hidden);
 get('admin-hide').onclick=()=>toggle(false);
 addEventListener('keydown',e=>{
  if(e.repeat||launch.hidden||!enabled())return;
  if(e.key==='F2'){
   e.preventDefault();e.stopPropagation();toggle(panel.hidden);return;
  }
  if(e.key==='Escape'&&!panel.hidden){
   if(document.querySelector('dialog[open]')||document.querySelector('.ph.open'))return;
   if(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable="true"]'))return;
   e.preventDefault();e.stopPropagation();toggle(false)
  }
 },true);
 panel.addEventListener('keydown',e=>{if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)e.stopPropagation()});
 panel.onpointerdown=()=>{if(document.pointerLockElement)document.exitPointerLock()};
 const apply=(data:object)=>{cancel();send('admin',data)};
 roster.onchange=refresh;
 get('admin-kick').onclick=()=>{
  const p=selected();if(!p)return;
  if(confirmId===p.id){apply({target:p.id,disconnect:true});return}
  confirmId=p.id;get('admin-kick').textContent='Confirm disconnect';
  setTimeout(()=>{if(confirmId===p.id)cancel()},5000)
 };
 get('admin-bring').onclick=()=>{const player=selected();if(player)apply({target:player.id,bring:true})};
 get('admin-quiet').onclick=()=>apply({target:roster.value,quiet:!selected()?.quiet});
 get('broadcast').onsubmit=e=>{
  e.preventDefault();
  const text=message.value.trim();if(!text)return;
  const mode=(e as SubmitEvent).submitter?.id;
  if(mode==='admin-note')apply({target:roster.value,note:text});
  else apply(mode==='admin-pin'?{pin:text}:{message:text});
  message.value=''
 };
 get('admin-unpin').onclick=()=>apply({pin:''});
 for(const key of switches)get('admin-'+key).onclick=()=>apply({[key]:!settings[key]});
 const shape=get<HTMLSelectElement>('admin-shape'),duration=get<HTMLSelectElement>('admin-duration');
 for(const name of shapes)shape.add(new Option(name[0].toUpperCase()+name.slice(1),name));
 for(const seconds of durations)duration.add(new Option(seconds+' seconds',String(seconds)));
 duration.value='12';
 const launchShow=(citywide:boolean)=>apply({burst:true,citywide,shape:shape.value,duration:Number(duration.value)});
 for(const theater of ['papers','lights','sequence','stop']){
  get('theater-'+theater).onclick=()=>apply({theater})
 }
 get('burst').onclick=()=>launchShow(true);
 get('stage-burst').onclick=()=>launchShow(false);
 get('stage-papers').onclick=()=>apply({stagePapers:true});
 get('stop-burst').onclick=()=>apply({burst:false});
 sky.onchange=()=>apply({sky:sky.value});
 slow.onchange=()=>apply({slow:Number(slow.value)});
 return {
  status(text:string){feedback.textContent=text},
  sync(s:Settings){
   settings=s;
   get('admin-stage').textContent=s.stage?'Stop concert':'Start concert';
   get('admin-club').textContent=s.club?'Stop club':'Start club';
   const banner=get('pinned');banner.hidden=!s.pin;banner.textContent=s.pin;
   sky.value=s.sky;slow.value=String(s.slow);
   get('admin-unpin').hidden=!s.pin;
   for(const key of switches)get('admin-'+key).setAttribute('aria-pressed',String(s[key]))
  },
  list(data:Player[],me:string){
   if(launch.hidden)return;
   const key=JSON.stringify(data.map(p=>[p.id,p.nick,p.space,p.quiet]));
   if(key===signature)return;
   signature=key;
   const old=roster.value;
   players=data.filter(p=>p.id!==me);
   get('admin-count').textContent=data.length+' online';
   roster.replaceChildren(...players.map(p=>new Option(p.nick+' · '+p.space+(p.quiet?' · muted':''),p.id)));
   if(!players.length)roster.add(new Option('No other players',''));
   if(players.some(p=>p.id===old))roster.value=old;
   refresh()
  }
 }
}
