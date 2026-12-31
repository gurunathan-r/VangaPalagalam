import {startLaunchScreen} from './launch-screen';
import {paintballView} from './rail/paintball';
import {paintballBlocked,paintballPads} from './server/rail/paintball.mjs';
import {streetRanking} from './street-ranking';
import {cinemaFinale} from './cinema-finale';
import {theaterPapers} from './theater-papers';
import {garage} from './scooter';
import {dashboard} from './admin';
import {createPhone} from './phone.js';
import {inCar,benches} from './server/rail/route.mjs';
import {railway} from './rail';
import {railBlocked,railFloor} from './server/rail/geometry.mjs';
import {arenaPad,arenaExit,insideArenaPad} from './server/arena-site.mjs';
import {cityPassport} from './city-passport';
import {drinkBottle,marketStock,syncStock} from './market-stock';
import * as T from 'three';
import {dress,pose,tumble,initial,options,releaseAvatar,styleLabels,type Style} from './avatar';
import {createSky} from './sky';
import {cityView} from './city-view';
import {sites,landmarks,stageSite,registerStage,cafeInterior,cinemaInterior,clubInterior,nearestSeat,type Seat,city,room,initWorld,furnish,blocked,campus,kctFloor,kctWall,onKctGround,underKctRoof,geometryRevision} from './city-world';
import {say,forget,clearBadges,positionBadge} from './overhead';
import {Voice,withinVoiceRange} from './voice';
import {ClubRadio} from './club-radio';
import {onCourt,courtFloor,createBasketballs} from './court';
import {addWinterScenery} from './winter';
import {cityMap} from './city-map';
import {townActivities} from './town-activities';
import {Theater} from './theater';
import {Effects,type Ground} from './effects';
import {RoomMedia} from './room-media';
import {gameOrigin} from './game-origin';
import {confessionFeed} from './confession-feed';
const clubMedia=new RoomMedia('club',send),cinemaMedia=new RoomMedia('theater',send);
import {beatStrobe} from './beat-strobe';
import {audioFirecrackers,manualFireworks,concertFireworks} from './concert-fireworks';
import {concertStageEffects} from './concert-stage-effects';
import {createPerformer} from './performer.js';
import {countdownText,newYearAt} from './new-year';
import {createConcert} from './concert.js';
const concert=createConcert(T);
const performer=createPerformer(T,{floorY:concert.stageHeight});
concert.group.add(performer.group);
let displayedSecond=-1;
const strobe=beatStrobe();
let concertEpoch=0;
concert.group.position.set(stageSite.x,0,stageSite.z);
city.add(concert.group);registerStage(concert.colliders);
const radio=new ClubRadio(clubMedia,concert.speakerPoints.map(point=>({x:stageSite.x+point.x,z:stageSite.z+point.z})));
const theater=new Theater(cinemaMedia,()=>{
 avatar.rotation.y=Math.atan2(-avatar.position.x,-14.78-avatar.position.z);
 yaw=avatar.rotation.y+Math.PI;basis=yaw;pitch=.10;lastInput=NaN;keys.clear();forward=side=0
});
const effects=new Effects();
const concertBurstSound=()=>{
 const distance=Math.hypot(avatar.position.x-stageSite.x,avatar.position.z-stageSite.z+17);
 effects.play('impact','paving',.5/(1+(distance/28)**2))
};
const fireworks=concertFireworks(concert.group,concertBurstSound,radio.fireworkBeat);
const reactiveFirecrackers=audioFirecrackers(concert.group,concertBurstSound);
const updateStageEffects=concertStageEffects(concert.group,concert.stageHeight);
const silentConcertCue={beat:false,kick:false,crackle:false,pulse:0,laser:false,flash:false};
let entered=false;
const scene = new T.Scene();
const paintball=paintballView(scene,data=>send('paintball',data),()=>self,t=>send('paintball-ping',t));
const launchFX=manualFireworks(scene,stageSite,(distance)=>effects.play('impact','paving',.45/(1+(distance/32)**2)));
scene.add(theater.screenOpening);
scene.background = new T.Color(0xf3dfbf);
const cityFog=new T.FogExp2(0xf3dfbf,.0028);
scene.fog=cityFog;
const camera = new T.PerspectiveCamera(56,1,.12,1600);
const updateCityView=cityView(camera,cityFog);
const coarsePointer=matchMedia('(any-pointer:coarse)');
function createCityRenderer(){
 try{return new T.WebGLRenderer({antialias:!coarsePointer.matches,alpha:true})}
 catch(error){
  window.dispatchEvent(new CustomEvent('city-startup-error',{detail:'The city needs WebGL 2. Enable hardware acceleration or try another browser.'}));
  throw error
 }
}
const renderer=createCityRenderer();
let renderScale=1,frameWindow=0,frameCount=0;
function pixelRatio(){
 const cap=Math.min(devicePixelRatio||1,coarsePointer.matches?1:1.6,Math.sqrt((coarsePointer.matches?1100000:2400000)/Math.max(1,innerWidth*innerHeight)));
 return Math.max(.55,cap*renderScale)
}
renderer.domElement.className='game-canvas';
document.body.append(renderer.domElement);
function resize(){
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
}
resize(); addEventListener('resize',resize);
const ambient=new T.HemisphereLight(0xfff6d9,0xa2ad86,2);scene.add(ambient);
const sun=new T.DirectionalLight(0xffdfae,2); sun.position.set(-60,90,40);scene.add(sun);
renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=T.PCFShadowMap;
sun.castShadow=true;sun.shadow.mapSize.setScalar(coarsePointer.matches?512:1024);Object.assign(sun.shadow.camera,{left:-54,right:54,top:49,bottom:-49,far:210});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.025;
const updateSky=createSky(scene,sun,ambient);
const avatar=new T.Group();avatar.userData.localPlayer=true;scene.add(avatar);
const personalStrobe=new T.PointLight(0xfff4df,0,13);
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let lastPersonalFlash=-Infinity;
const $=<E extends HTMLElement=HTMLInputElement>(id:string)=>document.getElementById(id) as E;
let style:Style={...initial};try{Object.assign(style,JSON.parse(localStorage.getItem('linden-style')||'{}'))}catch{}
const portraitCanvas=$<HTMLCanvasElement>('preview');
const portraitPanel=portraitCanvas.parentElement!;
let preview:T.WebGLRenderer|null=null;
try{
 preview=new T.WebGLRenderer({canvas:portraitCanvas,antialias:!coarsePointer.matches});
 preview.setPixelRatio(Math.min(devicePixelRatio||1,1.35));
}catch{portraitCanvas.hidden=true}
const studio=new T.Scene();studio.background=new T.Color(0xb6c6ae);studio.add(new T.HemisphereLight(0xfff6e3,0xa6aa87,2.5));
const mannequin=new T.Group();studio.add(mannequin);const portrait=new T.PerspectiveCamera(32,280/150,.1,20);portrait.position.set(.6,1.25,4.55);portrait.lookAt(0,.95,0);
const plinth=new T.Mesh(new T.CylinderGeometry(.87,.97,.15,48),new T.MeshStandardMaterial({color:0xdcc19e}));plinth.position.y=-.07;studio.add(plinth);
const keyLight=new T.DirectionalLight(0xffedd2,2.2);keyLight.position.set(-3,5,4);studio.add(keyLight);
let portraitWidth=0,portraitHeight=0;
function resizePortrait(){
 if(!preview)return;
 const width=portraitPanel.clientWidth,height=portraitPanel.clientHeight;
 if(!width||!height||(width===portraitWidth&&height===portraitHeight))return;
 portraitWidth=width;portraitHeight=height;
 preview.setSize(width,height,false);
 portrait.aspect=width/height;portrait.updateProjectionMatrix();
 preview.render(studio,portrait)
}
const portraitObserver=new ResizeObserver(resizePortrait);portraitObserver.observe(portraitPanel);
let portraitX=0;portraitCanvas.onpointerdown=e=>{portraitCanvas.setPointerCapture(e.pointerId);portraitX=e.clientX};
portraitCanvas.onpointermove=e=>{if(portraitCanvas.hasPointerCapture(e.pointerId)){mannequin.rotation.y+=(e.clientX-portraitX)*.015;portraitX=e.clientX;preview?.render(studio,portrait)}};
let nickname=localStorage.getItem('vp-nickname')||'Resident';
$('nick').value=nickname;


const wardrobeSelects=new Map<keyof Style,HTMLSelectElement>();
function updateStyle(){for(const [k,select] of wardrobeSelects){const labels=styleLabels(k,style.body);labels.forEach((label,i)=>select.options[i].text=label)}dress(avatar,style);dress(mannequin,style);preview?.render(studio,portrait);localStorage.setItem('linden-style',JSON.stringify(style))}
for(const k of Object.keys(options) as (keyof Style)[]){
 if(!Number.isInteger(style[k])||!options[k][style[k]])style[k]=0;
 const label=document.createElement('label');label.textContent=k[0].toUpperCase()+k.slice(1);
 const select=document.createElement('select');options[k].forEach((v,i)=>select.add(new Option(v.startsWith('#')?({skin:['Copper','Sand','Chestnut','Umber','Honey'],shirt:['Jade','Clay','Ocean','Gold','Plum'],pants:['Navy','Mocha','Moss','Violet','Stone'],shoes:['Cream','Charcoal','Brick','Green','Blue']} as any)[k][i]:v,String(i))));
 select.value=String(style[k]);select.onchange=()=>{style[k]=Number(select.value);updateStyle();effects.unlock();effects.play('click')};
 if(options[k][0].startsWith('#')){
  const palette=document.createElement('div');palette.className='palette';palette.setAttribute('role','group');palette.setAttribute('aria-label',k);
  for(const [i,color] of options[k].entries()){
   const swatch=document.createElement('button');swatch.type='button';swatch.className='swatch';swatch.title=select.options[i].text;swatch.setAttribute('aria-label',k+' '+swatch.title);swatch.style.setProperty('--swatch',color);swatch.setAttribute('aria-pressed',String(i===style[k]));
   swatch.onclick=()=>{select.value=String(i);select.dispatchEvent(new Event('change'));[...palette.children].forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))};palette.append(swatch)
  }
  const row=document.createElement('div');row.className='palette-row';row.append(document.createTextNode(label.textContent||k),palette);$('styles').append(row)
 }else{wardrobeSelects.set(k,select);label.append(select);$('styles').append(label)}
}
updateStyle();
const keys=new Set<string>();let yaw=0,forward=0,side=0;
onkeydown=e=>{if(entered&&!(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement))keys.add(e.code)};onkeyup=e=>keys.delete(e.code);onblur=()=>{effects.sprint(false);keys.clear();forward=side=0};
const canvas=renderer.domElement;
canvas.tabIndex=-1;
canvas.setAttribute('aria-label','Game world');
function focusWorld(){canvas.focus({preventScroll:true})}
// Pointer-operated controls should hand keyboard movement back to the world.
$('gameui').addEventListener('click',event=>{
 if(event.detail>0&&event.target instanceof Element&&event.target.closest('button'))focusWorld()
});
let basis=yaw,lastInput=NaN,pitch=.32;
const mouseLock=$<HTMLButtonElement>('mouse-lock');
mouseLock.hidden=!canvas.requestPointerLock||!matchMedia('(any-pointer:fine)').matches;
function lockCamera(){
 if(mouseLock.hidden||document.pointerLockElement===canvas)return;
 try{canvas.requestPointerLock()?.catch(()=>toast('Click the game to lock the mouse, or drag to look around.'))}
 catch{toast('Drag to look around.')}
}
function toggleMouseLock(){
 if(document.pointerLockElement===canvas){document.exitPointerLock();return}
 lockCamera();
}
mouseLock.onclick=toggleMouseLock;
document.addEventListener('keydown',e=>{
 if(!entered||mouseLock.hidden||e.code!=='KeyL'||e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.target instanceof HTMLElement&&(e.target.isContentEditable||e.target.closest('input,textarea,select')))return;
 e.preventDefault();toggleMouseLock()
});
document.addEventListener('pointerlockchange',()=>{
 mouseLock.textContent=document.pointerLockElement===canvas?'Unlock mouse (L)':'Lock mouse (L)';
});
function look(dx:number,dy:number){yaw-=dx*.0035;pitch=T.MathUtils.clamp(pitch+dy*.003,space==='paintball'?-1.2:-.08,space==='paintball'?1.2:1.12);basis=yaw}
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)look(e.movementX,e.movementY)});
let prevX=0,prevY=0,dragDistance=0,lookPointer:number|null=null;
canvas.onpointerdown=e=>{
 if(lookPointer!==null||(space==='paintball'&&e.button===2))return;
 dragDistance=0;
 if(document.pointerLockElement===canvas)return;
 focusWorld();canvas.setPointerCapture(e.pointerId);lookPointer=e.pointerId;prevX=e.clientX;prevY=e.clientY
};
canvas.addEventListener('contextmenu',e=>{if(space==='paintball')e.preventDefault()});
// Mouse events also fire for a second mouse button pressed during a chord.
canvas.addEventListener('mousedown',e=>{
 if(space!=='paintball'||!entered||phone.isOpen())return;
 if(e.button===2)paintball.scope(true);
 else if(e.button===0)paintball.shoot(yaw,pitch);
});
window.addEventListener('mouseup',e=>{if(e.button===2)paintball.scope(false)});
window.addEventListener('blur',()=>paintball.scope(false));
canvas.addEventListener('click',e=>{
 if(!entered||e.button!==0)return;
 if(rail.active()||phone.isOpen())return;
 if(held==='bat'&&(document.pointerLockElement===canvas||dragDistance<6))playBat('swing');
 if(e.pointerType==='mouse')lockCamera()
});
canvas.onpointermove=e=>{
 if(document.pointerLockElement===canvas||lookPointer!==e.pointerId)return;
 const dx=e.clientX-prevX,dy=e.clientY-prevY;
 dragDistance+=Math.hypot(dx,dy);
 look(dx,dy);prevX=e.clientX;prevY=e.clientY
};
canvas.onlostpointercapture=e=>{if(e.pointerId===lookPointer)lookPointer=null};
const joy=$<HTMLElement>('joy'),knob=joy.firstElementChild as HTMLElement;
let movePointer:number|null=null;
function stick(e:PointerEvent){
 const rect=joy.getBoundingClientRect(),radius=rect.width/2;
 const x=(e.clientX-rect.left-radius)/radius,y=(e.clientY-rect.top-radius)/radius;
 const length=Math.hypot(x,y),scale=length>.14?Math.min(1,(length-.14)/.86)/length:0;
 side=x*scale;forward=-y*scale;
 knob.style.transform='translate('+side*radius*.58+'px,'+(-forward*radius*.58)+'px)'
}
function resetStick(){movePointer=null;forward=side=0;knob.style.transform=''}
joy.onpointerdown=e=>{
 if(movePointer!==null)return;
 joy.setPointerCapture(e.pointerId);movePointer=e.pointerId;stick(e);
};
joy.onpointermove=e=>{if(movePointer===e.pointerId)stick(e)};
joy.onlostpointercapture=e=>{if(movePointer===e.pointerId)resetStick()};
const boost=$<HTMLButtonElement>('touch-boost'),mobileMenu=$<HTMLButtonElement>('mobile-menu');
const touchToggle=$<HTMLButtonElement>('touch-controls-toggle');
let touchPreference=localStorage.getItem('vp-touch-controls');
function showTouchControls(){
 const active=touchPreference===null?(coarsePointer.matches||navigator.maxTouchPoints>0):touchPreference==='on';
 document.body.classList.toggle('touch-controls',active);
 touchToggle.setAttribute('aria-pressed',String(active));
 if(!active){sprintToggled=false;resetTouchInput()}
}
let boostPointer:number|null=null,sprintToggled=false,driftMode=false;
function syncBoost(){
 boost.textContent=driftMode?'Drift':sprintToggled?'Sprint on':'Sprint off';
 boost.setAttribute('aria-label',driftMode?'Drift':'Sprint');
 boost.setAttribute('aria-pressed',String(driftMode?boostPointer!==null:sprintToggled))
}
function resetBoost(){boostPointer=null;syncBoost()}
boost.onclick=()=>{
 if(driftMode||scooter.active)return;
 sprintToggled=!sprintToggled;syncBoost()
};
boost.onpointerdown=e=>{
 if(!driftMode||boostPointer!==null)return;
 boost.setPointerCapture(e.pointerId);boostPointer=e.pointerId;syncBoost()
};
boost.onlostpointercapture=e=>{if(boostPointer===e.pointerId)resetBoost()};
function resetTouchInput(){resetStick();resetBoost();lookPointer=null}
touchToggle.onclick=()=>{
 touchPreference=document.body.classList.contains('touch-controls')?'off':'on';
 localStorage.setItem('vp-touch-controls',touchPreference);showTouchControls();refreshInventory();
 mobileMenu.setAttribute('aria-expanded','false')
};
coarsePointer.addEventListener('change',showTouchControls);
showTouchControls();syncBoost();
addEventListener('blur',resetTouchInput);
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetTouchInput()});
mobileMenu.onclick=()=>mobileMenu.setAttribute('aria-expanded',String(mobileMenu.getAttribute('aria-expanded')!=='true'));
$('game-menu').addEventListener('click',event=>{
 if(event.target instanceof HTMLElement&&event.target.closest('#phone,#open-map,#board,#passport-open,#admin'))mobileMenu.setAttribute('aria-expanded','false')
});
const fullscreenButton=$<HTMLButtonElement>('game-fullscreen');
const portraitMode=matchMedia('(orientation: portrait)');
const mobileInput=matchMedia('(pointer: coarse)');
const rotateScreen=$<HTMLElement>('rotate-screen');
let worldRequested=false,landscapeBlocked=false;
function mobileDevice(){
 return mobileInput.matches||(navigator.maxTouchPoints>0&&Math.min(screen.width,screen.height)<=1024)
}
function updateLandscapeGate(){
 const mobile=mobileDevice();
 document.body.classList.toggle('mobile-device',mobile);
 const blocked=worldRequested&&mobile&&portraitMode.matches;
 if(blocked===landscapeBlocked)return;
 landscapeBlocked=blocked;rotateScreen.hidden=!blocked;
 if(blocked){
  keys.clear();resetTouchInput();if(document.pointerLockElement)document.exitPointerLock?.();
  $('gameui').inert=true;rotateScreen.focus()
 }else if(entered){$('gameui').inert=false;focusWorld()}
}
portraitMode.addEventListener('change',updateLandscapeGate);
mobileInput.addEventListener('change',updateLandscapeGate);
updateLandscapeGate();
const fullscreenRoot=document.documentElement as HTMLElement&{webkitRequestFullscreen?:()=>void};
const fullscreenDocument=document as Document&{webkitFullscreenElement?:Element;webkitExitFullscreen?:()=>void};
const requestFullscreen=fullscreenRoot.requestFullscreen??fullscreenRoot.webkitRequestFullscreen;
const exitFullscreen=document.exitFullscreen??fullscreenDocument.webkitExitFullscreen;
const inFullscreen=()=>!!(document.fullscreenElement||fullscreenDocument.webkitFullscreenElement);
function fullscreenLabel(){fullscreenButton.textContent=inFullscreen()?'Exit fullscreen':'Fullscreen'}
fullscreenButton.hidden=!requestFullscreen||!exitFullscreen;
async function changeFullscreen(open:boolean){
 try{
  if(open&&!inFullscreen())await requestFullscreen?.call(fullscreenRoot);
  if(!open&&inFullscreen())await exitFullscreen?.call(document)
 }catch{if(!open)toast('Use your browser controls to exit fullscreen.')}
}
fullscreenButton.onclick=()=>{void changeFullscreen(!inFullscreen())};
document.addEventListener('fullscreenchange',fullscreenLabel);
document.addEventListener('webkitfullscreenchange',fullscreenLabel);
const rail=railway(scene,city,send,toast,(id:string)=>
 (id===self?avatar:peers.get(id)?.g)?.userData.speechLevel??0);
const basketballs=createBasketballs(city),snow=addWinterScenery(city,coarsePointer.matches?160:450);
scene.add(city,room);room.visible=false;
$('arrival').onsubmit=async e=>{
 e.preventDefault();if(entered||$<HTMLButtonElement>('enter-world').disabled)return;
 worldRequested=true;updateLandscapeGate();
 nickname=$('nick').value.trim().slice(0,22)||'Resident';localStorage.setItem('vp-nickname',nickname);
 if(!document.body.classList.contains('touch-controls'))lockCamera();
 $<HTMLButtonElement>('enter-world').disabled=true;radio.mix.unlock();radio.enter('street');effects.unlock();scooter.preload();effects.play('enter');
 if(mobileDevice())void changeFullscreen(true);

 $('welcome').hidden=true;$('loading').hidden=false;
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 void paintball.load().catch(error=>console.error('Paintball assets unavailable:',error));
 await Promise.all([rail.load().catch(err=>{console.error(err);$('assets').textContent='Train assets unavailable. Reload to retry.'}),initWorld((ready,total)=>{const bar=$<HTMLProgressElement>('loadbar');bar.max=Math.max(1,total);bar.value=ready;$('loadstatus').textContent='Loading city models · '+ready+' / '+total})]);
 roadside=streetRanking(city);roadside.render(leaders);
 $('loadstatus').textContent='Preparing your first view…';keys.clear();entered=true;last=performance.now();portraitObserver.disconnect();preview?.dispose();preview?.forceContextLoss();preview=null;$('gameui').hidden=false;$('gameui').inert=landscapeBlocked;
 if(!landscapeBlocked)focusWorld();if(localStorage.getItem('vp-voice')!=='off')void toggleVoice();
};
function soundLabel(){const b=$('sound-toggle');b.textContent=effects.enabled?'Sound effects on':'Sound effects off';b.setAttribute('aria-pressed',String(effects.enabled))}
soundLabel();$('sound-toggle').onclick=()=>{effects.toggle();soundLabel();effects.play('click')};
const use=$<HTMLButtonElement>('use'),homeButton=$<HTMLButtonElement>('home'),action=$<HTMLSelectElement>('action');
let space='street',actionName='Stand',home:{id:string,building:string}|null=null;
type Item='hand'|'bat'|'popcorn'|'compa'|'coffee';
let held:Item='hand';
const savedBites=Number(localStorage.getItem('vp-popcorn-bites')??(localStorage.getItem('vp-popcorn')==='yes'?7:0));
let bites=Number.isInteger(savedBites)?Math.max(0,Math.min(7,savedBites)):0;
function saveBites(){localStorage.setItem('vp-popcorn-bites',String(bites))}
const finale=cinemaFinale(scene);
const papers=theaterPapers(scene);
const throwButton=document.createElement('button');
throwButton.type='button';throwButton.id='throw-papers';throwButton.textContent='Throw papers (G)';
function throwPapers(){
 if(!entered||space!=='theater'||throwButton.disabled||avatar.userData.fall)return;
 throwButton.disabled=true;
 setTimeout(()=>throwButton.disabled=false,1800);
 if(connected)send('papers',null);else papers.toss(avatar)
}
throwButton.onclick=throwPapers;
document.querySelector('.theater-controls')!.append(throwButton);
const cinemaEat=document.createElement('button');
cinemaEat.type='button';cinemaEat.onclick=e=>{e.preventDefault();useItem()};
document.querySelector('.theater-controls')!.append(cinemaEat);

const slots=Array.from(document.querySelectorAll<HTMLButtonElement>('#inventory button'));
let scooterSound=localStorage.getItem('vp-scooter-sound')!=='off';
const scooter=garage(city,send,toast,(x:number,z:number)=>blocked(x,z,'street')||rail.trainBlocked(x,z)||insideArenaPad(x,z),()=>scooterSound);
const scooterSoundButton=$('scooter-sound-toggle');
function scooterSoundLabel(){
 scooterSoundButton.textContent=scooterSound?'Scooter sound on':'Scooter sound off';
 scooterSoundButton.setAttribute('aria-pressed',String(scooterSound));
}
scooterSoundLabel();
scooterSoundButton.onclick=()=>{
 scooterSound=!scooterSound;
 localStorage.setItem('vp-scooter-sound',scooterSound?'on':'off');
 scooterSoundLabel();
 if(scooterSound)scooter.preload();
};
function showItem(g:T.Group,item:Item){
 g.userData.holdingCoffee=item==='coffee';
 g.userData.holdingCompa=item==='compa';
 g.userData.joints.grip.visible=item==='bat'&&(space==='street'||space==='arena');
 g.userData.joints.popcorn.visible=item==='popcorn'
}
function refreshInventory(){
 showItem(avatar,held);
 avatar.userData.joints.popcorn.children.slice(2).forEach((kernel:T.Object3D,i:number)=>kernel.visible=i<bites);
 const {bottles,sips}=marketStock();
 const cups=marketStock().coffees;
 const touch=document.body.classList.contains('touch-controls');
 slots[4].hidden=!cups;slots[4].textContent=(touch?'':'5 ')+'Coffee · '+cups;
 slots[3].textContent=(touch?'':'4 ')+'Compa · '+bottles;
 cinemaEat.hidden=held!=='popcorn'&&held!=='compa';cinemaEat.textContent=held==='compa'?'Sip Compa ('+(3-sips)+'/3 left)':'Eat popcorn ('+bites+')';
 slots[2].textContent=(touch?'':'3 ')+'Popcorn'+(bites?' · '+bites:'');
 for(const slot of slots){
  const item=slot.dataset.item;
  slot.disabled=scooter.active||(item==='bat'&&space!=='street'&&space!=='arena')||(item==='popcorn'&&!bites)||(item==='compa'&&!bottles);
  slot.setAttribute('aria-pressed',String(item===held))
 }
 $('swing').hidden=held==='hand';$('swing').textContent=held==='coffee'?'Sip coffee · '+(5-marketStock().coffeeSips)+'/5 left (F)':held==='compa'?'Sip Compa · '+(3-sips)+'/3 left (F)':held==='popcorn'?'Eat popcorn (F)':'Swing bat (Click / F)';
 if(touch)$('swing').textContent=held==='coffee'||held==='compa'?'Sip':held==='popcorn'?'Eat':'Swing'
}
function equip(item:Item){
 if(scooter.active)return;
 if(item==='bat'&&space!=='street'&&space!=='arena'){toast('Bats are for outdoors');return}
 if(item==='coffee'&&!marketStock().coffees){toast('Order coffee from Mira at Juniper Café');return}
 if(item==='compa'&&!marketStock().bottles){toast('Buy Compa at Market Square');return}
 if(item==='popcorn'&&!bites){toast('Pick up popcorn at the theater counter');return}
 held=item;refreshInventory();send('equip',held)
}
for(const slot of slots)slot.onclick=()=>equip(slot.dataset.item as Item);
addEventListener('keydown',e=>{
 if(!entered||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable=true]'))return;
 const match=/^(?:Digit|Numpad)([12345])$/.exec(e.code);
 if(match){e.preventDefault();equip(slots[Number(match[1])-1].dataset.item as Item)}
});
refreshInventory();
try{home=JSON.parse(localStorage.getItem('linden-home')||'null')}catch{}
let roadside:ReturnType<typeof streetRanking>|undefined;
let leaders:{name:string,ms:number}[]=[];
const streetPos=new T.Vector3(0,0,6);avatar.position.copy(streetPos);
for(const a of ['Stand','Hug','Wave','Dance','Sit','Clap','Point','Laugh','Salute','Cheer','Shuffle','Kuthu step','Disco point','Running man','Bhangra bounce','Twist','Charleston','Robot','Heel tap','Arm wave','Floss','Spin','Bow','Shrug','Facepalm'])action.add(new Option(a));
let seated:Seat|undefined;
const standSpot=new T.Vector3();
let jumpStart=-Infinity;
let landedHit='';
function advanceShove(person:T.Group,dt:number){
 const shove=person.userData.shove;
 if(!shove)return 0;
 const duration=.92,progress=Math.min(1,shove.age/duration);
 shove.age+=dt;
 const next=Math.min(1,shove.age/duration);
 const distance=4.6*((1-progress)**2-(1-next)**2);
 const steps=Math.max(1,Math.ceil(distance/.08)),p=person.position;
 for(let i=0;!shove.stopped&&i<steps;i++){
  const x=p.x+Math.sin(shove.angle)*distance/steps,z=p.z+Math.cos(shove.angle)*distance/steps;
  if(space!=='arena'&&(blocked(x,z,space,undefined,person.userData.floorY)||rail.trainBlocked(x,z))){shove.stopped=true;break}
  p.x=x;p.z=z;
 }
 if(next===1){
  if(person===avatar){landedHit=shove.hit;delete person.userData.shove}
  else if(shove.confirmed)delete person.userData.shove
 }
 return 9.6*next*(1-next)
}
function arenaDrop(person:T.Group,dt:number){
 const outside=space==='arena'&&(Math.abs(person.position.x)>9||Math.abs(person.position.z)>7);
 const age=outside?Math.min(1,(person.userData.dropAge||0)+dt):0;
 person.userData.dropAge=age;
 return -12*age*age
}
function jump(){
 if(scooter.active)return;
 if(space==='ride'||rail.active())return;
 if(!entered||avatar.userData.fall||performance.now()-jumpStart<720)return;
 if(seated||actionName==='Sit')stand();
 jumpStart=performance.now();
}
$('jump').onclick=jump;
addEventListener('keydown',e=>{
 if(entered&&e.code==='Space'&&!(e.target instanceof HTMLElement&&e.target.closest('input,select,button,summary'))){
  e.preventDefault();if(!e.repeat&&!scooter.active)jump();
 }
});
const activities=townActivities(scene,()=>{
 keys.clear();forward=side=0;if(document.pointerLockElement)document.exitPointerLock()
},focusWorld,toast,(item,drink)=>{
 avatar.userData.meal=item;avatar.userData.mealAt=performance.now();effects.play(drink?'sip':'crunch');
 stamp('cafe');send('cafeSnack',item)
},()=>effects.enabled,refreshInventory,()=>stamp('library'));
function stand(){if(space==='ride'&&seated)send('rail',{action:'stand'});activities.stand();if(seated){effects.play('rise');avatar.position.copy(standSpot)}seated=undefined;avatar.userData.seatHeight=null;action.value=actionName='Stand'}
function sit(seat:Seat){
 if(space==='station')stamp('station');
 if(space==='street'&&Math.abs(seat.x)<=7&&seat.z< -30)stamp('park');
 effects.play('seat');standSpot.copy(avatar.position);seated=seat;avatar.position.set(seat.x,0,seat.z);avatar.rotation.y=seat.yaw;avatar.userData.seatHeight=seat.height;action.value=actionName='Sit'
}
action.onchange=()=>{focusWorld();const chosen=action.value;
 if(space==='ride'&&chosen==='Sit'){action.value=actionName;if(!seated)rail.sit(avatar.position.x,avatar.position.z,yaw);return}
 if(chosen==='Hug'){action.value=actionName;requestHug();return}if(space==='club'&&chosen==='Dance')stamp('club');effects.play(chosen==='Clap'?'clap':'click');if(seated)stand();const seat=chosen==='Sit'&&space!=='hall'?nearestSeat(space,avatar.position.x,avatar.position.z):undefined;if(seat)sit(seat);else action.value=actionName=chosen;send('action',actionName)};
let timer=0;
const broadcasts:string[]=[];
let broadcastTimer=0;
function nextBroadcast(){
 const message=broadcasts.shift();
 $('server-banner').hidden=!message;
 $('broadcast-text').textContent=message??'';
 broadcastTimer=message?window.setTimeout(nextBroadcast,Math.max(6500,message.length*65)):0
}
function toast(msg:string){$('toast').textContent=msg;clearTimeout(timer);timer=window.setTimeout(()=>{$('toast').textContent=''},3500)}
let celebrationTimer=0;
function celebrateWinner(name:string,basket=false){
 effects.play('fireworks');
 const banner=$('arena-celebration');
 banner.replaceChildren();banner.hidden=false;
 const title=document.createElement('strong'),caption=document.createElement('span');
 caption.textContent=basket?'West End Court · '+baskets+' scored':'Bat Arena champion';title.textContent=basket?'Basket! +1 coin':name+' wins!';
 banner.append(caption,title);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(let burst=0;burst<(basket?2:5);burst++){
   const origin=document.createElement('i');
   origin.style.left=(10+burst*20)+'%';origin.style.top=(burst%2?72:24)+'%';banner.append(origin);
   for(let ray=0;ray<16;ray++){
    const spark=document.createElement('b'),angle=ray*Math.PI/8,distance=48+Math.random()*50;
    spark.style.setProperty('--dx',Math.cos(angle)*distance+'px');
    spark.style.setProperty('--dy',Math.sin(angle)*distance+'px');
    spark.style.background=['#ffdc73','#ff957a','#8ee9db'][ray%3];
    spark.style.animationDelay=(burst*.32)+'s';origin.append(spark)
   }
  }
 }
 clearTimeout(celebrationTimer);
 celebrationTimer=window.setTimeout(()=>{banner.hidden=true;banner.replaceChildren()},4500)
}
function nameOf(id:string){if(id==='paintball')return 'Paintball Arena';if(id==='ride')return 'TL-204 · On board';if(id==='hall')return 'Games Arena';return sites.find(s=>s.id===id)?.name||(id==='street'?'Market Street':id==='arena'?'Bat Arena':'Your apartment')}
function visit(id:string,notifyServer=true){effects.play('door');stand();clearBadges();renderer.shadowMap.needsUpdate=true;void voice.update([]);if(id==='arena')streetPos.set(arenaExit.x,0,arenaExit.z);else if(space==='street')streetPos.copy(avatar.position);if(!['street','club'].includes(id))clubMedia.apply(null);cinemaMedia.apply(null);space=id;paintball.enter(id==='paintball');delete avatar.userData.hugAt;activities.enter(id);delete avatar.userData.shove;landedHit='';jumpStart=-Infinity;radio.enter(id);if(held==='bat'&&id!=='street')held='hand';refreshInventory();delete avatar.userData.swingAt;if(id==='theater'&&document.pointerLockElement===canvas)document.exitPointerLock();city.visible=id==='street';room.visible=!city.visible&&id!=='hall'&&id!=='ride'&&id!=='paintball';rail.enter(id);
 if(city.visible)avatar.position.copy(streetPos);else if(room.visible){furnish(id);avatar.position.set(id==='theater'?4.95:id==='cafe'?-3:0,0,id==='club'?17:id==='theater'?13.6:id==='cafe'?6.65:4.8);yaw=0;pitch=.32}if(id!=='theater'){papers.clear();finale.clear()}theater.enter(id==='theater');lastInput=NaN;
 $('location').textContent=nameOf(id);action.value=actionName='Stand';if(notifyServer&&id!=='arena')send('enter',id);refreshHome()}
function refreshHome(){const lobby=['amber','ivy'].includes(space);homeButton.hidden=!lobby;homeButton.textContent=!home?'Claim apartment':home.building===space?'Enter my apartment':'Home at '+nameOf(home.building);homeButton.disabled=!!home&&home.building!==space}
homeButton.onclick=()=>{if(home){visit(home.id);return}if(connected){send('claim',null);return}effects.play('key');home={id:'home:solo',building:space};localStorage.setItem('linden-home',JSON.stringify(home));refreshHome();toast('Apartment claimed. Your key is saved on this browser.')};
let mapColor=0;
const canTeleport=()=>connected&&!$('admin').hidden;
function teleport(space:string,x:number,z:number){
 if(!canTeleport())return;
 if(space==='street'&&blocked(x,z,space))return toast('Choose an open spot outside.');
 send('admin-teleport',{space,x,z});
}
function travelTo(id:string){
 if(canTeleport()){
  if(id==='platform')return teleport('street',-64,32);
  const place=id==='arena-queue'?arenaPad:[...sites,...landmarks].find(p=>p.id===id);
  if(place){
   const z=sites.some(s=>s.id===id)?place.z-Math.sign(place.z)*8:place.z;
   return teleport('street',place.x,z);
  }
 }
 if(scooter.active)return toast('Get off the scooter first.');
 if(space==='hall'||space==='ride'){toast('Take TL-204 back to West End Station.');return}
 if(id==='platform'){stand();if(space!=='street')visit('street');avatar.position.set(-64,0,32);yaw=Math.PI;toast('West End · Games Arena train');return}
 const place=id==='arena-queue'?arenaPad:[...sites,...landmarks].find(p=>p.id===id)!;
 effects.play('travel');stand();if(space!=='street')visit('street');
 const z=id==='arena-queue'||landmarks.some(l=>l.id===id)?place.z:place.z-Math.sign(place.z)*8;
 avatar.position.set(place.x,0,z);yaw=place.z<0?0:Math.PI;toast(place.name)
}
const stamp=cityPassport(()=>{keys.clear();forward=side=0;if(document.pointerLockElement)document.exitPointerLock()},focusWorld,travelTo);
const map=cityMap(travelTo,()=>({id:self,nick:nickname,space:space.startsWith('home:')?(home?.building||'street'):space,x:avatar.position.x,z:avatar.position.z,color:mapColor,yaw:avatar.rotation.y}),()=>{
 keys.clear();forward=side=0;if(document.pointerLockElement)document.exitPointerLock()
},focusWorld,canTeleport,teleport);
let arenaStatus='',arenaJoinPending=false;
function onArenaPad(){
 const {x,z}=avatar.position;
 return space==='street'&&insideArenaPad(x,z)
}
function joinArena(){
 if(scooter.active)return;
 if(location.protocol==='file:'){toast('Both players need to open the same hosted city to play Bat Arena.');return}
 if(!connected){
  arenaJoinPending=true;toast('Connecting to the city for Bat Arena…');connectNeighbors();return
 }
 const {x,z}=avatar.position;
 send('arena-queue',{x,z});
 toast(arenaStatus||'Joining Bat Arena…')
}
let interact:()=>void=()=>{};
function updateDoor(){
 const {x,z}=avatar.position;
 $('strength').hidden=$('shoot').hidden=space!=='street'||!onCourt(x,z);
 const seat=space==='hall'||space==='ride'?undefined:nearestSeat(space,x,z);
 const door=space==='street'?sites.find(s=>Math.hypot(x-s.x,z-(s.z-Math.sign(s.z)*7.5))<5):undefined;
 let text='';
 const activity=activities.nearby(x,z,!!seated);
 const paintTeam=space==='hall'?paintballPads.findIndex(p=>Math.hypot(x-p.x,z-p.z)<1.6):-1;
 const train=paintTeam>=0?{label:'Join Paintball · '+(paintTeam===0?'Red':'Blue'),run:()=>paintball.available?send('paintball',{action:'join',team:paintTeam}):toast('Paintball assets are still unavailable.')}:rail.prompt(x,z,yaw);
 const ride=space==='street'&&!seated?scooter.prompt(x,z):null;
 if(driftMode!==scooter.active){driftMode=scooter.active;sprintToggled=false;resetBoost()}
 boost.hidden=scooter.active&&!scooter.isDriving;
 const campusAction=space==='street'&&!seated&&!scooter.active?campus.prompt(x,z,avatar.userData.floorY??.13):undefined;
 if(campusAction){
  text=campusAction.label;
  interact=()=>{
   if(campusAction.kind==='door')send('kct-door',{id:campusAction.id,open:campusAction.open});
   else if(campusAction.kind==='call')send('kct-lift',campusAction.floor);
   else{
    const dialog=$<HTMLDialogElement>('kct-lift');
    for(const button of dialog.querySelectorAll<HTMLButtonElement>('[data-floor]')){
     button.disabled=Number(button.dataset.floor)===campusAction.floor;
    }
    openPanel('kct-lift');
   }
  };
 }
 else if(ride){text=ride.label;interact=ride.run}
 else if(train&&!seated){text=train.label;interact=train.run}
 else if(space==='station'&&!seated&&!activity){text='Go to train platform';interact=()=>travelTo('platform')}
 else if(activity){text=activity.label;interact=activity.run}
 else if(seated){text='Stand up';interact=stand}
 else if(door){text='Enter '+door.name;interact=()=>visit(door.id)}
 else if(space==='arena'){text='Leave Bat Arena';interact=()=>{visit('street')}}
 else if(onArenaPad()){text=arenaStatus||(arenaJoinPending?'Connecting to Bat Arena…':'Join Bat Arena');interact=joinArena}
 else if(space==='theater'&&Math.hypot(x-8.6,z-13.5)<2.4){text=bites?'Refill popcorn':'Pick up popcorn';interact=()=>{stamp('theater');bites=7;saveBites();equip('popcorn');toast('Popcorn equipped · F to eat')}}
 else if(seat){text='Sit on '+seat.label;interact=()=>sit(seat)}
 else if(space!=='street'){text=space.startsWith('home:')?'Return to lobby':'Go outside';interact=()=>visit(space.startsWith('home:')?home?.building||'street':'street')}
 else interact=()=>{};
 use.hidden=!text;const prompt=text?(document.body.classList.contains('touch-controls')?text:'[E] '+text):'';if(use.textContent!==prompt)use.textContent=prompt
}
let lastShot=-Infinity,baskets=0;
function shootBall(){
 if(scooter.active)return;
 const p=avatar.position;
 if(!entered||space!=='street'||!onCourt(p.x,p.z)||avatar.userData.fall||performance.now()-lastShot<650)return;
 lastShot=performance.now();avatar.rotation.y=yaw+Math.PI;
 const y=p.y+1.45;const power=Number($('power').value)/100;basketballs.shoot(p.x,y,p.z,yaw,true,power);send('basketball',{yaw,power})
}
$('shoot').onclick=shootBall;
addEventListener('keydown',e=>{
 if(e.code==='KeyB'&&!e.repeat&&!(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select')))shootBall()
});
function useNearby(){updateDoor();interact();updateDoor()}
use.onclick=useNearby;
addEventListener('keydown',e=>{if(entered&&e.code==='KeyE'&&!e.repeat&&!(e.target instanceof HTMLInputElement)&&!(e.target instanceof HTMLSelectElement)){e.preventDefault();useNearby()}});
let socket:WebSocket|null=null,connected=false,self='';
function send(type:string,data:unknown){if(socket?.readyState===1)socket.send(JSON.stringify({type,data}))}
const voice=new Voice(send,()=>{
 if(connected&&!calling)$('status').textContent=voice.stream
  ?voice.microphoneInterrupted?'Microphone paused by your device. Check your audio input.':'Connected · microphone on'
  :'Microphone disconnected. Select Enable voice to reconnect.';
 updateMic();
});const mic=$<HTMLButtonElement>('mic');
let calling=false,resumeProximity=false;
const phone=createPhone({
 garage:()=>scooter.menu(avatar,yaw,space==='street'&&!seated&&!avatar.userData.fall&&!avatar.userData.shove),
 renderer,send:(message:unknown)=>send('phone',message),iceServers:()=>voice.ice,toast,
 onConfessions:()=>confessionApp.open(),
 enabled:()=>entered&&connected,blocked:(id:string)=>muted.has(id),
 onToggle(open:boolean){
  avatar.userData.phoneOpen=open;send('phone-view',open);
  keys.clear();forward=side=0;
  if(!open)focusWorld()
 },
 onCall(active:boolean){
  calling=active;
  if(active){
   resumeProximity=!!voice.stream;voice.stop();$('status').textContent='Proximity voice paused during call'
  }else{
   $('status').textContent='Connected · voice off';
   if(resumeProximity&&connected){toast('Call ended · Resuming proximity voice');void toggleVoice()}
  }
  $('phone').textContent=active?'In call · P':'Phone · P';
  updateMic()
 }
});
$('phone').onclick=phone.toggle;
let requestingMic=false;
for(const event of ['pointerdown','keydown','touchend'])document.addEventListener(event,e=>{
 if(!e.composedPath().includes(mic)&&voice.needsPlaybackGesture)voice.resumePlayback()
},{passive:true});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)voice.resumePlayback()});
function updateMic(){mic.disabled=!connected||calling||requestingMic;const label=voice.needsPlaybackGesture?'Enable voice audio':voice.stream?'Turn voice off':'Enable voice';
 if(mic.textContent!==label)mic.textContent=label;
 mic.title=voice.stream?voice.connectedPeers+' nearby voice connections':'Enable your microphone for nearby voice chat';}
mic.onclick=()=>{
 if(voice.needsPlaybackGesture){voice.resumePlayback();return}
 localStorage.setItem('vp-voice',voice.stream?'off':'on');
 void toggleVoice();
};
async function toggleVoice(){
 if(voice.stream){effects.play('click');voice.stop();$('status').textContent='Connected · voice off';updateMic();return}
 const status=$('status');
 if(!window.isSecureContext){status.textContent='Open the HTTPS game link printed by the server to use voice.';return}
 if(!navigator.mediaDevices?.getUserMedia){status.textContent='Open the game directly in a browser with microphone support.';return}
 if(requestingMic)return;
 requestingMic=true;updateMic();status.textContent='Waiting for microphone permission…';
 try{await voice.start();if(voice.stream)effects.play('voice');if(connected)status.textContent=voice.stream?'Connected · microphone on':'Connected · voice off'}
 catch(error){
  if(connected){const name=error instanceof Error?error.name:'';
   const reasons:Record<string,string>={
    NotAllowedError:'Allow the microphone in this site’s permissions and in your device’s browser privacy settings. Then select Enable voice again.',
    NotFoundError:'No audio input found. Connect a microphone and try again.',
    NotReadableError:'The microphone could not start. Check the selected input and close any app using it exclusively.',
    SecurityError:'Microphone access is disabled by this browser or its administrator.'
   };
   status.textContent=reasons[name]||'Microphone could not start ('+(name||'unknown error')+'). Check your audio input and retry.'
  }
 }finally{requestingMic=false;updateMic()}
};
const peers=new Map<string,{g:T.Group,action:string,key:string,speed:number,updated:number,x:number,z:number,yaw:number,speaking:boolean}>(),muted=new Set<string>();
let hugToken='';
function requestHug(){
 if(!connected){toast('Connect to neighbors to request a hug.');return}
 if(space==='arena'){toast('Hugs are available outside the arena.');return}
 let target='',distance=2;
 for(const [id,peer] of peers){
  if(peer.g.userData.space!==space)continue;
  const d=Math.hypot(peer.x-avatar.position.x,peer.z-avatar.position.z);
  if(!muted.has(id)&&d<=distance){target=id;distance=d}
 }
 if(target)send('hug-request',target);else toast('Stand within two metres of another player to request a hug.')
}
function closeHugPrompt(){hugToken='';$('hug-invite').hidden=true}
function answerHug(accept:boolean){
 if(hugToken)send('hug-answer',{token:hugToken,accept});
 closeHugPrompt();focusWorld()
}
$('hug-yes').onclick=()=>answerHug(true);
$('hug-no').onclick=()=>answerHug(false);
function playBat(action:'swing'|'fall'){
 if(scooter.active)return;
 if(!entered||avatar.userData.fall||(action==='swing'&&(held!=='bat'||(space!=='street'&&space!=='arena'))))return;
 if(action==='swing'&&performance.now()-(avatar.userData.swingAt??-Infinity)<650)return;
 if(seated)stand();
 if(action==='swing')avatar.userData.swingAt=performance.now();else tumble(avatar);
 send(action==='swing'&&space==='arena'?'arena-swing':action,{});
}
function useItem(){
 if(space==='paintball'){paintball.shoot(yaw,pitch);return}
 if(rail.active())return;
 if(!entered||avatar.userData.fall)return;
 if(held==='coffee'){
  if(avatar.userData.meal!==3||performance.now()-(avatar.userData.mealAt??-Infinity)>=1500)send('drinkCoffee',null);
  return
 }
 if(held==='compa'&&performance.now()-(avatar.userData.mealAt??-Infinity)>1300){
  if(!drinkBottle()){equip('hand');return}
  avatar.userData.meal=5;avatar.userData.mealAt=performance.now();send('compaDrink',{item:5,space});
  const {bottles,sips}=marketStock();
  effects.play('sip');refreshInventory();
  if(!bottles)setTimeout(()=>{if(held==='compa'&&!marketStock().bottles)equip('hand')},1300);
  toast(sips?'Compa · '+(3-sips)+' sips left':'Bottle finished · '+bottles+' left')
 }
 if(held==='bat')playBat('swing');
 if(held==='popcorn'&&bites&&performance.now()-(avatar.userData.snackAt??-Infinity)>1300){
  avatar.userData.snackAt=performance.now();send('snack',null);effects.play('crunch');
  bites--;saveBites();refreshInventory();
  toast(bites?'Popcorn · '+bites+' bites left':'Tub empty · refill at the theater counter');
  if(!bites)setTimeout(()=>{if(!bites&&held==='popcorn')equip('hand')},1300)
 }
}
$('swing').onclick=useItem;
$('fall').onclick=()=>playBat('fall');
addEventListener('keydown',e=>{
 if(e.repeat||e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
 if(e.code==='KeyG'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!document.querySelector('dialog[open]'))throwPapers();
 if(e.code==='KeyH'&&!phone.isOpen())scooter.honk();
 if(e.code==='KeyF')useItem();
 if(e.code==='KeyR')playBat('fall');
});
function removePeer(id:string){forget(id);const e=peers.get(id);if(!e)return;e.g.removeFromParent();releaseAvatar(e.g);peers.delete(id)}
function log(s:string){const history=$('messages');const atEnd=history.scrollHeight-history.scrollTop-history.clientHeight<6||!history.clientHeight;const d=document.createElement('div');d.textContent=s;history.append(d);while(history.children.length>200)history.firstChild!.remove();if(atEnd)history.scrollTop=history.scrollHeight}
let show={...defaults};
import {defaults} from './server/show.mjs';
const liftDialog=$<HTMLDialogElement>('kct-lift');
liftDialog.onclick=event=>{
 const button=(event.target as HTMLElement).closest<HTMLButtonElement>('button[data-floor]');
 if(!button||button.disabled)return;
 send('kct-lift',Number(button.dataset.floor));liftDialog.close();
};
function openPanel(id:string){document.exitPointerLock?.();keys.clear();$<HTMLDialogElement>(id).showModal()}
const confessionApp=confessionFeed(send,()=>connected,()=>!$('admin').hidden);
$('login').oncancel=e=>e.preventDefault();
$('mode').onchange=()=>{$('password').autocomplete=$('mode').value==='Sign in'?'current-password':'new-password'};
$('power').oninput=()=>{$('percent').textContent=$('power').value+'%'};
$('board').onclick=()=>send('board',null);
const adminUI=dashboard(send,focusWorld,()=>entered&&connected);
const concertFile=$('admin-concert-file');
const canChangeConcert=()=>connected&&!$('admin').hidden&&(space==='street'||space==='club')&&!!clubMedia.state;
$('admin-concert-track').onclick=()=>{
 if(canChangeConcert())concertFile.click();
 else adminUI.status('Enter the street or club to change the concert track.');
};
$('admin-concert-default').onclick=()=>{
 if(canChangeConcert())clubMedia.select('default');
 else adminUI.status('Enter the street or club to restore the default track.');
};
concertFile.onchange=async()=>{
 const file=concertFile.files?.[0];
 concertFile.value='';
 if(!file||!canChangeConcert())return;
 const button=$<HTMLButtonElement>('admin-concert-track');
 button.disabled=true;adminUI.status('Uploading concert track…');
 try{await clubMedia.upload(file);adminUI.status('Concert track uploaded.')}
 catch{adminUI.status('Could not upload the track. Choose an audio file under 256 MB.')}
 finally{button.disabled=false}
};
$('admin-personal-strobe').onclick=()=>{
 if(!entered||!connected||$('admin').hidden||reducedMotion.matches)return;
 const now=performance.now();
 if(now-lastPersonalFlash>=350)lastPersonalFlash=now
};
window.addEventListener('buy-coffee',()=>send('buyCoffee',null));
window.addEventListener('drink-coffee',()=>{if(held==='coffee')useItem()});
window.addEventListener('buy-compa',()=>send('buy',null));
$('join').onclick=()=>location.reload();
$('signin').onsubmit=e=>{e.preventDefault();nickname=$('username').value;connectNeighbors()};
function connectNeighbors(attempt=0){
 if(socket&&socket.readyState<2)return;
 $('error').textContent='';
 if(location.protocol==='file:'){$('error').textContent='Open the hosted city to sign in.';return}
 $('authenticate').disabled=true;
 socket=new WebSocket((gameOrigin||location.origin).replace(/^http/,'ws')+'/live');
 const client=socket;
 const deadline=setTimeout(()=>{if(client.readyState===0)client.close()},12000);
 client.onopen=()=>{clearTimeout(deadline);send('join',{nick:nickname,password:$('password').value,register:$('mode').value==='Create account'})};
 client.onclose=event=>{
  clearTimeout(deadline);
  if(socket!==client)return;
  if(!connected&&!$('error').textContent&&event.code===1006&&attempt<2&&$('mode').value!=='Create account'){
   setTimeout(()=>{if(socket===client)connectNeighbors(attempt+1)},800*(attempt+1));
   return
  }
  scooter.syncVehicles([]);scooter.sync([],self);delete avatar.userData.scooter;action.disabled=false;
  for(const id of ['jump','fall'])$(id).hidden=false;
  clearTimeout(broadcastTimer);broadcasts.length=0;nextBroadcast();
  if(connected){voice.stop();location.reload();return}
  $('authenticate').disabled=false;
  if(!$('error').textContent)$('error').textContent=event.code===1008?'Use https://vangapalagalam.vercel.app to join the city.':event.code===1013?'Many players are signing in. Try again shortly.':'Could not reach the city server. Check your network and retry.'
 };
 socket.onmessage=e=>{const {type,data}=JSON.parse(e.data);
 if(type==='admin-status')adminUI.status(data);
 if(type==='map'){adminUI.list(data,self);map.update(data);phone.roster(data,self)}
 if(type==='phone')phone.message(data);
 if(type==='hug-invite'){
  if(muted.has(data.from)){send('hug-answer',{token:data.token,accept:false});return}
  hugToken=data.token;$('hug-question').textContent=data.name+' would like a hug.';
  $('hug-invite').hidden=false;if(document.pointerLockElement)document.exitPointerLock()
 }
 if(type==='hug-closed'){
  if(hugToken===data.token)closeHugPrompt();if(data.message)toast(data.message)
 }
 if(type==='hug'&&space===data.space){
  for(const member of data.pair){
   const g=member.id===self?avatar:peers.get(member.id)?.g;if(!g)continue;
   if(g===avatar)stand();
   g.position.set(member.x,0,member.z);g.rotation.y=member.yaw;g.userData.hugAt=performance.now()
  }
 }
 if(type==='arena-teleport'){visit('arena');equip('bat');avatar.position.set(data.x,0,data.z);yaw=basis=Math.atan2(data.x,data.z);toast('Knock opponents off the platform to win!')}
 if(type==='arena-return'&&space==='arena'){
  streetPos.set(data.x,0,data.z);delete avatar.userData.fall;avatar.userData.dropAge=0;
  held='hand';visit('street',false);
  if(!data.won)toast('Ring-out! You’re back in the city.')
 }
 if(type==='arena-status')arenaStatus=data;
 if(type==='arena-winner')celebrateWinner(data.name);
 if(type==='train-arrival'&&space==='ride'){
  rail.sync(data.time);
  toast((data.origin==='hall'?'Games Arena':'West End')+' · Get off when the doors open or stay aboard')
 }
 if(type==='train-seat'&&space==='ride'){
  const b=benches[data];
  sit({...b,label:'Train bench',solid:{x:b.x,z:b.z,w:.7,d:1}});
  standSpot.set(b.x,0,0);yaw=basis=b.yaw+Math.PI;pitch=.07;
  toast('Seated · Press E or move to stand')
 }
 if(type==='paintball-state')paintball.apply(data);
 if(type==='paintball-shot')paintball.shot(data);
 if(type==='paintball-pong')paintball.pong(data);
 if(type==='paintball-motion'&&space==='paintball'){
  for(const [id,x,z,yaw,pitch,lift,entry] of data){
   const peer=peers.get(id);if(!peer)continue;
   if(peer.g.userData.paintEntry!==entry){
    peer.g.userData.paintEntry=entry;peer.g.position.x=x;peer.g.position.z=z;
   }
   peer.x=x;peer.z=z;peer.yaw=yaw;peer.g.userData.paintPitch=pitch;peer.g.userData.lift=lift;
  }
 }
 if(type==='paintball-spawn'&&space==='paintball'){
  avatar.position.set(data.x,0,data.z);yaw=basis=data.yaw;pitch=0;lastInput=NaN;
 }
 if(type==='rail-stop'){
  rail.sync(data.time);held='hand';visit(data.space,false);
  avatar.position.set(data.x,0,data.z);yaw=basis=data.space==='ride'||data.space==='hall'?-Math.PI/2:0;pitch=data.space==='ride' ? .05 : .28;
  if(data.space==='paintball'){toast('Ready up for Paintball · Click or press F to shoot');return}
  if(data.teleport){toast('Teleported · '+nameOf(data.space));return}
  toast(data.space==='ride'?'Walk down the aisle · E to sit or exit at an open door':data.space==='hall'?'Follow the ramp to the games · Return here for West End':'Welcome back to West End')
 }
 if(type==='game'){
  rail.game(data);
  if(rail.active()){keys.clear();forward=side=0;jumpStart=-Infinity}
  updateDoor()
 }
 if(type==='discussion')rail.chat(data);
 if(type==='denied'){$('error').textContent=data;socket?.close();return}
 if(type==='show'||type==='welcome'){
  show=data.show??data;performer.group.visible=show.stage;
  radio.venues(show.stage,show.club);rail.dome(show.domeLasers);
  Object.assign(concert.state,{mode:show.stageChill?'chill':'party',lights:show.stageLights,lasers:show.stageLasers});
  adminUI.sync(show)
 }
 if(type==='broadcast'){
  broadcasts.push(data);
  if(!broadcastTimer)nextBroadcast()
 }
 if(type==='announcement'){toast('Admin · '+data);log('Admin · '+data)}
 if(type==='kct-door')campus.syncDoor(data);
 if(type==='kct-lift')campus.liftState(data.trip,data.time);
 if(type==='welcome'&&data.kct){
  campus.syncDoors(data.kct.doors);
  campus.liftState(data.kct.trip,data.time);
 }
 if(type==='confessions')confessionApp.render(data);
 if(type==='street-board'||type==='board'){leaders=data;roadside?.render(leaders)}
 if(type==='board'){
  $('leaders').replaceChildren(...data.map((r:any)=>{const li=document.createElement('li');li.textContent=r.name+' · '+(r.ms/3600000).toFixed(3)+' h';return li}));
  openPanel('ranking')
 }
 if(type==='coffeeReady'){equip('coffee');stamp('cafe');activities.coffeeReady()}
 if(type==='coffeeSip'&&data.space===space){
  const actor=data.id===self?avatar:peers.get(data.id)?.g;
  if(actor){actor.userData.meal=3;actor.userData.mealAt=performance.now()}
  if(actor===avatar){
   setTimeout(()=>effects.play('sip'),560);
   const {coffees,coffeeSips}=marketStock();
   toast(coffeeSips?'Coffee · '+(5-coffeeSips)+' sips left':'Cup finished · '+coffees+' left');
   if(!coffees)equip('hand')
  }
 }
 if(type==='basket'){stamp('court');baskets++;celebrateWinner('',true)}
 if(type==='stock'||type==='welcome'){syncStock(data.stock??data);refreshInventory()}
 if(type==='welcome'){
 rail.sync(data.time);$('password').value='';$('nick').value=nickname;
 $('admin').hidden=!data.admin;
 if(data.admin){scene.add(personalStrobe);$('styles').hidden=true;dress(avatar,initial,true);if(!entered){dress(mannequin,initial,true);preview?.render(studio,portrait)}}
 completeLaunchScreen();$<HTMLDialogElement>('login').close();
 concertEpoch=data.concertEpoch??concertEpoch;clubMedia.key=cinemaMedia.key=data.uploadKey;mapColor=data.color??0;forget('local');effects.play('join');if(space.startsWith('home:'))visit('street');connected=true;self=voice.self=data.id;voice.ice=data.ice;home=data.home;send('enter',space);send('equip',held);if(arenaJoinPending&&onArenaPad())joinArena();arenaJoinPending=false;$('status').textContent='Connected · voice off';updateMic();refreshHome();}
 if((type==='cafeSnack'&&data.space===space)||type==='compaDrink'&&data.space===space){const peer=peers.get(data.id);if(peer){peer.g.userData.meal=data.item;peer.g.userData.mealAt=performance.now()}}
 if(type==='papers'&&space==='theater'){
  const actor=data.id===self?avatar:peers.get(data.id)?.g;
  if(actor)papers.toss(actor)
 }
 if(type==='snack'&&data.space===space){const peer=peers.get(data.id);if(peer)peer.g.userData.snackAt=performance.now()}
 if(type==='bat'&&data.space===space){
  const actor=peers.get(data.actor);
  if(actor&&data.swing)actor.g.userData.swingAt=performance.now();
  const target=data.target===self?avatar:peers.get(data.target)?.g;
  const impact=data.impact||(data.swing&&target);
  if(impact){
   const x=data.x??target?.position.x,z=data.z??target?.position.z;
   const distance=Math.hypot(x-avatar.position.x,z-avatar.position.z);
   if(distance<18)effects.play('impact','paving',1-distance/20);
   if(target){
    if(target===avatar&&seated)stand();
    const hitter=data.actor===self?avatar:actor?.g;
    const angle=data.angle??(hitter?Math.atan2(x-hitter.position.x,z-hitter.position.z):target.rotation.y+Math.PI);
    target.position.x=x;target.position.z=z;
    target.userData.shove={age:0,angle,stopped:false,hit:data.hit||'',confirmed:!data.hit};
    target.rotation.y=angle+Math.PI;tumble(target,true)
   }
  }else if(target){if(target===avatar&&seated)stand();tumble(target)}
 }
 if(type==='basketball'&&space==='street')basketballs.shoot(data.x,data.y,data.z,data.yaw,false,data.power);
 if(type==='media'&&(data.room===space||(space==='street'&&data.room==='club'))){
  if(data.room==='club'){clubMedia.apply(data);radio.refresh()}
  if(space==='theater'){cinemaMedia.apply(data);theater.refresh()}
 }
 if(type==='screening'&&space==='theater'){
  if(data.spawn)avatar.position.set(data.spawn.x,0,data.spawn.z);

 }
 if(type==='home'){effects.play('key');home=data;refreshHome();toast('Apartment claimed. Your key is saved on the server.')}
 if(type==='notice')toast(data);
 if(type==='chat'&&!muted.has(data.from)){effects.play('chat');log(data.nick+' · '+data.text);say(data.from,data.text)}
 if(type==='signal'&&data.space===space)void voice.signal(data.from,data.packet);
 if(type==='horn')scooter.beep(data.id);
 if(type==='scooters')scooter.syncVehicles(data);
 if(type==='people'){
 const changedRide=scooter.sync(space==='street'?data:[],self);
 if(changedRide){
  action.disabled=scooter.active;
  for(const id of ['jump','fall'])$(id).hidden=scooter.active;
  if(scooter.active){
   stand();held='hand';jumpStart=-Infinity;delete avatar.userData.fall;delete avatar.userData.mealAt;
   const local=data.find((p:any)=>p.id===self);
   avatar.position.x=local.x;avatar.position.z=local.z;
   avatar.userData.scooter=local.driver===self?'driver':'rear';
   yaw=local.yaw-Math.PI;pitch=.22;
  }else{
   if(avatar.userData.scooter&&space==='street'){
    const p=avatar.position,a=avatar.rotation.y;
    for(const side of [1,-1]){
     const x=p.x+side*Math.cos(a),z=p.z-side*Math.sin(a);
     if(!blocked(x,z,space)&&!rail.trainBlocked(x,z)){p.x=x;p.z=z;break}
    }
   }
   delete avatar.userData.scooter
  }
  refreshInventory()
 }
 if(space==='ride')rail.occupancy(data);const people=$<HTMLSelectElement>('people'),previous=people.value;const roster=data.filter((p:any)=>p.id!==self&&p.space===space);const signature=roster.map((p:any)=>p.id).join(',');const changed=people.dataset.ids!==signature;if(changed){people.replaceChildren();people.dataset.ids=signature}const ids=new Set<string>(),nearby:string[]=[];
 for(const player of data){if(player.id===self)continue;
 const local=player.space===space;
 if(!local&&!(space==='ride'&&['hall','street'].includes(player.space))&&!(player.space==='ride'&&['hall','street'].includes(space)))continue;
 ids.add(player.id);if(local&&changed)people.add(new Option(player.nick,player.id));if(local&&player.voice&&withinVoiceRange(player.x-avatar.position.x,player.z-avatar.position.z,space==='street'?(player.floorY??0)-(avatar.userData.floorY??0):0,voice.allowed.has(player.id)))nearby.push(player.id);
 let e=peers.get(player.id);if(!e){e={g:new T.Group(),key:'',action:'Stand',speed:0,updated:0,x:player.x,z:player.z,yaw:player.yaw,speaking:false};peers.set(player.id,e)}
 if(e.g.userData.space!==player.space){
  e.g.userData.space=player.space;e.updated=0;rail.parent(player.space).add(e.g)
 }
 e.g.userData.phoneOpen=player.phoneOpen===true;
 e.g.userData.scooter=player.driver?(player.driver===player.id?'driver':'rear'):undefined;e.g.userData.scooterLean=Number(player.lean)||0;
 e.g.visible=player.game==null;e.g.userData.lift=player.lift||0;e.g.userData.remoteFloor=player.floorY;e.g.userData.paintballId=player.id;e.g.userData.nick=space==='paintball'?paintball.playerLabel(player.id,player.nick):player.nick;const key=JSON.stringify(player.style);if(e.key!==key){dress(e.g,{...initial,...player.style},player.admin);e.key=key}showItem(e.g,player.item??'hand');const stamp=performance.now();const travel=Math.hypot(e.x-player.x,e.z-player.z);
 const flight=e.g.userData.shove;
 if(flight&&(player.landedHit===flight.hit||(flight.age>=.92&&travel>.02)))flight.confirmed=true;
 if(!e.g.userData.shove&&(!e.updated||travel>3)){e.g.position.set(player.x,0,player.z);e.g.rotation.y=player.yaw}
 e.x=player.x;e.z=player.z;e.yaw=player.yaw;e.speaking=player.voice&&player.speaking;e.g.userData.remoteLevel=e.speaking?player.speechLevel:0;e.updated=stamp;e.action=player.action}
 for(const id of peers.keys())if(!ids.has(id))removePeer(id);if(ids.has(previous))people.value=previous;void voice.update(nearby);updateMic()}
 }
};
$('mute').onclick=()=>{const id=$('people').value;if(id){effects.play('click');muted.add(id);forget(id);voice.mute(id);toast('Player muted')}};
$('roomchat').addEventListener('toggle',()=>{if($<HTMLDetailsElement>('roomchat').open)$('messages').scrollTop=$('messages').scrollHeight});
$('chat').onsubmit=e=>{e.preventDefault();if(!connected)return toast('Connect to send a message');send('chat',$('msg').value);$('msg').value=''};
function floorAt(x:number,z:number,spaceId=space,previous=.13){
 const space=spaceId;
 if(space==='ride')return 1.08;
 if(space==='paintball')return 0;
 if(space==='hall')return railFloor(x,z);
 if(space==='street'&&Math.abs(x+64)<17&&Math.abs(z-32)<2.2)return .15;
 if(space==='theater'&&cinemaInterior)return cinemaInterior.floorAt(z,x);
 if(space==='cafe')return 0;
 if(space!=='street')return .10;
 const campusFloor=kctFloor(x,z,previous);
 if(campusFloor!==undefined)return campusFloor;
 if(insideArenaPad(x,z))return .27;
 if(courtFloor(x,z))return .14;
 if(Math.abs(z)>=3&&Math.abs(z)<=5.3&&Math.abs(x)>=4)return .132;
 if(Math.abs(x)>=4&&Math.abs(x)<=6.2&&z>=-24&&Math.abs(z)>=5.3)return .132;
 if(sites.some(s=>Math.abs(x-s.x)<1.15&&Math.sign(z)===Math.sign(s.z)&&Math.abs(z)>=5.3&&Math.abs(z)<=Math.abs(s.z)-6))return .131;
 return .03
}
function shortest(a:number){return Math.atan2(Math.sin(a),Math.cos(a))}
function walkingSurface(x:number,z:number):Ground{
 if(space.startsWith('home:')||space==='cafe')return 'wood';if(space!=='street')return 'tile';
 if(Math.abs(z)<5.4||(Math.abs(x)<6.2&&z>-24)||floorAt(x,z)>.1)return 'paving';
 return 'grass'
}
let theaterCameraFloor:number|undefined;
let strideDistance=0,aboardCampusLift=false;
let last=performance.now(),lastTick=0,lastMap=0,lastGeometry=-1,speaking=false;
renderer.setAnimationLoop((now:number)=>{
 if(!entered||landscapeBlocked)return;
 if(!frameWindow||now-last>500){frameWindow=now;frameCount=0}
 if(now-frameWindow>=2000){
  const fps=frameCount*1000/(now-frameWindow);
  const next=fps<35?Math.max(.6,renderScale-.15):fps>53?Math.min(1,renderScale+.05):renderScale;
  if(next!==renderScale){renderScale=next;renderer.setPixelRatio(pixelRatio())}
  frameWindow=now;frameCount=0
 }
 frameCount++;
 const dt=Math.min(.05,(now-last)/1000);last=now;const p=avatar.position;
 campus.update(dt,p,avatar.userData.floorY??.13);
 aboardCampusLift=space==='street'&&campus.inside(p.x,p.z)&&(aboardCampusLift||campus.riding(p.x,p.z,avatar.userData.floorY??.13));
 const liftPosition=aboardCampusLift?campus.position():undefined;
 if(liftPosition)avatar.userData.floorY=liftPosition.y;
 const liftTravelling=liftPosition?.moving===true;
 if(liftTravelling)jumpStart=-Infinity;
 const f=forward+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),s=side+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 if(scooter.active)yaw+=scooter.drive(dt,phone.isOpen()?0:f,phone.isOpen()?0:s,!phone.isOpen()&&(keys.has('Space')||boostPointer!==null),avatar);
 if(seated&&(f||s))stand();
 const inputAngle=Math.atan2(s,f);
 if(!(s||f)) lastInput=NaN;
 else if(!Number.isFinite(lastInput)||Math.abs(shortest(inputAngle-lastInput))>.16){basis=yaw;lastInput=inputAngle}
 rail.prepare(p);
 const startX=p.x,startZ=p.z;
 const running=keys.has('ShiftLeft')||keys.has('ShiftRight')||(!scooter.active&&!phone.isOpen()&&sprintToggled);
 const eliminatedInPaintball=space==='paintball'&&paintball.eliminated(self);
 const speed=(liftTravelling||scooter.active||rail.active()||eliminatedInPaintball||avatar.userData.fall||theater.watching||(space==='arena'&&avatar.userData.dropAge)?0:1)*(space==='ride'?2.8:running?8:4.5)*dt/Math.max(1,Math.hypot(f,s));const dx=(s*Math.cos(basis)-f*Math.sin(basis))*speed,dz=(-s*Math.sin(basis)-f*Math.cos(basis))*speed;
 if(space==='paintball'){
  if(!paintballBlocked(p.x+dx,p.z))p.x+=dx;
  if(!paintballBlocked(p.x,p.z+dz))p.z+=dz;
 }else if(space==='hall'){
  if(!railBlocked(p.x+dx,p.z,p.x,p.z))p.x+=dx;
  if(!railBlocked(p.x,p.z+dz,p.x,p.z))p.z+=dz
 }else if(space==='ride'){
  if(inCar(p.x+dx,p.z))p.x+=dx;
  if(inCar(p.x,p.z+dz))p.z+=dz
 }else if(space==='street'&&(dx||dz)&&onKctGround(p.x+dx,p.z+dz)){
  // Follow each stair tread before checking the next part of the movement.
  const steps=Math.ceil(Math.hypot(dx,dz)/.09);
  let feet=avatar.userData.floorY??.13;
  for(let i=0;i<steps;i++){
   const x=p.x+dx/steps,z=p.z+dz/steps;
   if(dx&&!blocked(x,p.z,space,undefined,feet)){
    p.x=x;feet=floorAt(p.x,p.z,space,feet);
   }
   if(dz&&!blocked(p.x,z,space,undefined,feet)){
    p.z=z;feet=floorAt(p.x,p.z,space,feet);
   }
  }
  avatar.userData.floorY=feet;
 }else{
  if(!blocked(p.x+dx,p.z,space,undefined,avatar.userData.floorY)&&!rail.trainBlocked(p.x+dx,p.z))p.x+=dx;
  if(!blocked(p.x,p.z+dz,space,undefined,avatar.userData.floorY)&&!rail.trainBlocked(p.x,p.z+dz))p.z+=dz;
 }
 const moved=Math.hypot(p.x-startX,p.z-startZ);
 effects.sprint(!scooter.active&&running&&moved>.00001);
 if(!scooter.active&&moved>.00001){
  strideDistance+=moved;const stepLength=running?1.85:1.48;
  if(strideDistance>=stepLength){effects.play('step',walkingSurface(p.x,p.z),running?1:.74);strideDistance%=stepLength}
  const heading=Math.atan2(p.x-startX,p.z-startZ);
  avatar.rotation.y+=shortest(heading-avatar.rotation.y)*(1-Math.exp(-15*dt));
  if(actionName==='Sit')action.value=actionName='Stand';
 }else strideDistance=0;
 if(avatar.userData.fall||actionName==='Sit')jumpStart=-Infinity;
 const phase=Math.max(0,Math.min(1,(now-jumpStart)/720)),lift=4.4*phase*(1-phase)+advanceShove(avatar,dt);
 const speechLevel=voice.sample(now);
 avatar.userData.speechLevel=calling?phone.speech(self):speechLevel;
 avatar.userData.floorY=floorAt(p.x,p.z,space,avatar.userData.floorY);pose(avatar,space==='paintball'&&paintball.celebrates(self)?'Cheer':actionName,now/1000,moved/Math.max(.001,dt),dt,phase>0&&phase<1);
 activities.animate(now/1000,dt);
 avatar.position.y+=lift+arenaDrop(avatar,dt);
 const blend=1-Math.exp(-17*dt);
 for(const [id,e] of peers){
  e.g.userData.speechLevel=muted.has(id)?0:calling?phone.speech(id):now-e.updated<450?e.g.userData.remoteLevel:0;
  const rate=e.g.userData.space==='paintball'?1-Math.exp(-34*dt):blend;
  const dx=(e.x-e.g.position.x)*rate,dz=(e.z-e.g.position.z)*rate;
  const flying=!!e.g.userData.shove;
  const flightLift=flying?advanceShove(e.g,dt):0;
  if(!flying){e.g.position.x+=dx;e.g.position.z+=dz;e.g.rotation.y+=shortest(e.yaw-e.g.rotation.y)*rate}
  const peerSpace=e.g.userData.space;
  if(peerSpace==='paintball')e.g.visible=!paintball.eliminated(id)||paintball.showsReplayTarget(id)||paintball.celebrates(id);
  e.g.userData.seatHeight=e.action==='Sit'?(peerSpace==='ride'?benches[0].height:peerSpace==='hall'?null:nearestSeat(peerSpace,e.x,e.z,.08)?.height):null;
  e.g.userData.floorY=peerSpace==='street'&&campus.inside(e.g.position.x,e.g.position.z)&&Number.isFinite(e.g.userData.remoteFloor)?e.g.userData.remoteFloor:floorAt(e.g.position.x,e.g.position.z,peerSpace,e.g.userData.remoteFloor);pose(e.g,peerSpace==='paintball'&&paintball.celebrates(e.g.userData.paintballId)?'Cheer':e.action,now/1000,Math.min(8,Math.hypot(dx,dz)/Math.max(dt,.001)),dt,!flying&&e.g.userData.lift>.01);
  e.g.userData.renderLift=flying?flightLift:T.MathUtils.lerp(e.g.userData.renderLift||0,e.g.userData.lift,blend);e.g.position.y+=e.g.userData.renderLift+arenaDrop(e.g,dt)
 }
 scooter.update(dt,id=>id===self?avatar:peers.get(id)?.g,floorAt);
 const behindX=Math.sin(yaw),behindZ=Math.cos(yaw),range=(space==='street'?6.0:4.0)*Math.cos(pitch);
 let distance=range,cameraFloor=avatar.userData.floorY;
 if(space==='theater'&&cinemaInterior){
  const bounds=cinemaInterior.bounds;
  // The chase camera looks over seat backs. Only walls shorten its boom.
  for(const [origin,dir,limits] of [[p.x,behindX,bounds.x],[p.z,behindZ,bounds.z]] as const){
   if(Math.abs(dir)>.0001)distance=Math.min(distance,((dir>0?limits[1]:limits[0])-origin)/dir)
  }
  distance=Math.max(.15,distance);
  theaterCameraFloor??=cameraFloor;
  theaterCameraFloor+=(cameraFloor-theaterCameraFloor)*(1-Math.exp(-9*dt));cameraFloor=theaterCameraFloor
 }else{
  theaterCameraFloor=undefined;
  if(space!=='arena'&&space!=='ride'&&space!=='cafe')for(let d=.2;d<=range;d+=.12){
   const x=p.x+behindX*d,z=p.z+behindZ*d;
   if(rail.cameraBlocked(x,z,cameraFloor+1.45+d*Math.tan(pitch))||
      (space==='street'&&kctWall(x,cameraFloor+1.45+d*Math.tan(pitch),z))||
      (space!=='hall'&&blocked(x,z,space,seated?.solid,cameraFloor,true))){
    distance=Math.max(.18,d-.16);break
   }
  }
 }
 const cx=p.x+behindX*distance,cz=p.z+behindZ*distance;
 let cy=cameraFloor+lift*.35+1.45+distance*Math.tan(pitch);
 if(space==='theater'&&cinemaInterior){
  // A continuous rake keeps the camera above the uphill rows while descending.
  const rake=cinemaInterior.cameraRake(cz);
  cy=Math.max(cy,rake+1.65)
 }
 const viewFov=space==='paintball'&&paintball.scoped?28:56;
 if(camera.fov!==viewFov){camera.fov=viewFov;camera.updateProjectionMatrix()}
 if(space==='paintball'){
  camera.position.set(p.x,1.25,p.z);camera.lookAt(p.x-behindX*Math.cos(pitch),1.25-Math.sin(pitch),p.z-behindZ*Math.cos(pitch));
  paintball.update(dt,camera,yaw,pitch,id=>id===self?avatar:peers.get(id)?.g);
 }else if(space==='cafe'&&cafeInterior)cafeInterior.orbit(camera,p,yaw,pitch,!!seated,lift);
 else{camera.position.set(cx,cy,cz);camera.lookAt(p.x,cameraFloor+lift*.35+1.25,p.z)}
 if(now-lastTick>(space==='paintball'?32:80)){speaking=voice.speaking(now);if(!coarsePointer.matches||now-lastMap>200){map.render();lastMap=now}updateDoor();send('move',{space,pitch,kph:scooter.kph,wheel:scooter.wheel,drift:scooter.drifting,lean:avatar.userData.scooterLean||0,speaking,speechLevel,landedHit,lift,floorY:avatar.userData.floorY,x:p.x,z:p.z,yaw:space==='paintball'?yaw+Math.PI:avatar.rotation.y,action:actionName,item:held,style});lastTick=now}
 if(space==='club'||space==='street')radio.updateConcert(p.x,p.z,yaw,dt);
 // The lighting rig keeps its own rhythm while the music is paused.
 const playing=radio.playing;
 const uploadedShow=space==='street'&&radio.uploadedConcert;
 const concertCue=uploadedShow?(radio.mix.cue??silentConcertCue):null;
 const lightTime=playing?radio.playhead:clubMedia.clock()-concertEpoch/1000;
 const lightPulse=playing?radio.mix.pulse:.34*Math.pow(Math.max(0,Math.cos(lightTime*4*Math.PI)),4);
 personalStrobe.intensity=!reducedMotion.matches&&now-lastPersonalFlash<110?85:0;
 if(personalStrobe.intensity)personalStrobe.position.set(p.x,cameraFloor+lift+2.1,p.z);
 const flash=(space==='club'?show.clubStrobe:show.strobe)&&(space==='club'||space==='street')&&
  (concertCue?concertCue.flash&&!reducedMotion.matches:strobe(lightTime,lightPulse,true));
 if(space==='club'&&clubInterior){
  Object.assign(clubInterior.state,{mode:show.clubChill?'chill':'party',lights:show.clubLights,lasers:show.clubLasers,disco:show.disco,floor:show.floor});
  clubInterior.update(dt,lightTime,lightPulse,playing,flash)
 }
 basketballs.update(dt,()=>{});
 rail.update(dt,camera,p,yaw,pitch,!!seated);
 const world=rail.world();
 roadside?.updateTrailer(world==='street'?camera.position:null);
 const manual=launchFX(show,clubMedia.clock(),world,camera.position);
 updateStageEffects(dt,clubMedia.clock(),world==='street',
  show.stage&&show.stageFlames&&playing&&concertCue?.kick?Math.max(.6,concertCue.pulse):0,
  show.stagePaperAt,reducedMotion.matches,!!concertCue?.crackle);
 reactiveFirecrackers(dt,world==='street'&&uploadedShow&&playing&&show.stage&&show.autoFireworks&&!manual&&!reducedMotion.matches,!!concertCue?.crackle);
 if(world==='street'){
  roadside?.update(now/1000,dt,p);
  snow(now/1000,space==='ride'?camera.position.x:p.x,space==='ride'?camera.position.z:p.z,show.snow,underKctRoof);
  const clock=clubMedia.clock(),newYear=newYearAt(clock);
  if(Math.floor(clock)!==displayedSecond){displayedSecond=Math.floor(clock);concert.setCountdown(countdownText(newYear))}
  const scheduled=show.autoFireworks&&!manual&&!uploadedShow;
  const switchedAt=scheduled&&show.stage?clubMedia.state?.switchedAt??0:0;
  fireworks(scheduled&&show.stage?clock-concertEpoch/1000:0,scheduled?newYear.finaleAge:null,switchedAt,clock-switchedAt/1000);
  const stagePulse=concertCue?(reducedMotion.matches?concertCue.pulse*.23:concertCue.pulse):lightPulse;
  const stageCue=concertCue&&reducedMotion.matches?{...concertCue,beat:false,laser:false}:concertCue;
  concert.update(lightTime,stagePulse,!playing||location.protocol==='file:'?null:radio.mix.bins,flash,stageCue);
  performer.update(dt,concert.beatPhase(),radio.playing)
 }
 if(space==='cafe')cafeInterior?.update(dt);
 updateCityView(world==='street',renderScale,coarsePointer.matches,dt);
 if(updateSky(camera,world,now,show.sky))renderer.shadowMap.needsUpdate=true;
 avatar.visible=space!=='ride'&&(space!=='paintball'||paintball.showsReplayTarget(self)||paintball.celebration())&&!rail.active()&&(!['hall','street'].includes(space)||distance>.52);
 camera.updateMatrixWorld();
 if(space==='theater'&&cinemaInterior){
  papers.update(dt,theater.watching,cinemaInterior.floorAt);
  const pulse=finale.update(theater.playhead,theater.playing,theater.watching,cinemaInterior.floorAt,show,cinemaMedia.clock());
  cinemaInterior.update(dt,theater.playing,pulse);
  theater.render(camera)
 }
 avatar.userData.nick=nickname;positionBadge(connected?self:'local',avatar,camera,!!voice.stream&&speaking,now);
 for(const [id,e] of peers)positionBadge(id,e.g,camera,e.g.userData.space===space&&!muted.has(id)&&e.speaking&&Math.hypot(e.x-p.x,e.z-p.z)<18,now);
 if(lastGeometry!==geometryRevision){renderer.shadowMap.needsUpdate=true;lastGeometry=geometryRevision}
 renderer.render(scene,camera);phone.update();if(!$('loading').hidden)$('loading').hidden=true
});

const intro=$<HTMLDialogElement>('intro');
intro.close();intro.remove();
const completeLaunchScreen=startLaunchScreen(()=>openPanel('login'));
