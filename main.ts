import {cityPassport} from './city-passport';
import {drinkBottle,marketStock} from './market-stock';
import * as T from 'three';
import {dress,pose,tumble,initial,options,releaseAvatar,styleLabels,type Style} from './avatar';
import {createSky} from './sky';
import {sites,landmarks,stageSite,registerStage,cafeInterior,cinemaInterior,clubInterior,nearestSeat,type Seat,city,room,initWorld,furnish,blocked,geometryRevision} from './city-world';
import {say,forget,clearBadges,positionBadge} from './overhead';
import {Voice} from './voice';
import {ClubRadio} from './club-radio';
import {onCourt,courtFloor,createBasketballs} from './court';
import {addWinterScenery} from './winter';
import {cityMap} from './city-map';
import {townActivities} from './town-activities';
import {Theater} from './theater';
import {Effects,type Ground} from './effects';
import {RoomMedia} from './room-media';
const clubMedia=new RoomMedia('club',send),cinemaMedia=new RoomMedia('theater',send);
import {beatStrobe} from './beat-strobe';
import {concertFireworks} from './concert-fireworks';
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
const fireworks=concertFireworks(concert.group,()=>{
 const distance=Math.hypot(avatar.position.x-stageSite.x,avatar.position.z-stageSite.z+17);
 effects.play('impact','paving',.5/(1+(distance/28)**2))
},radio.fireworkBeat);let entered=false;
const scene = new T.Scene();
scene.add(theater.screenOpening);
scene.background = new T.Color(0xf3dfbf);
scene.fog = new T.FogExp2(0xf3dfbf, .0028);
const camera = new T.PerspectiveCamera(56,1,.12,1600);
const renderer = new T.WebGLRenderer({antialias:true,alpha:true});
renderer.domElement.className='game-canvas';
document.body.append(renderer.domElement);
function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.25:1.6));
  renderer.setSize(innerWidth,innerHeight);
  camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix();
}
resize(); addEventListener('resize',resize);
const ambient=new T.HemisphereLight(0xfff6d9,0xa2ad86,2);scene.add(ambient);
const sun=new T.DirectionalLight(0xffdfae,2); sun.position.set(-60,90,40);scene.add(sun);
renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;renderer.shadowMap.type=T.PCFShadowMap;
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-54,right:54,top:49,bottom:-49,far:210});sun.shadow.camera.updateProjectionMatrix();sun.shadow.normalBias=.025;
const updateSky=createSky(scene,sun,ambient);
const avatar=new T.Group();scene.add(avatar);
const $=<E extends HTMLElement=HTMLInputElement>(id:string)=>document.getElementById(id) as E;
let style:Style={...initial};try{Object.assign(style,JSON.parse(localStorage.getItem('linden-style')||'{}'))}catch{}
const preview=new T.WebGLRenderer({canvas:$<HTMLCanvasElement>('preview'),antialias:true});preview.setPixelRatio(Math.min(devicePixelRatio,1.65));
const studio=new T.Scene();studio.background=new T.Color(0xb6c6ae);studio.add(new T.HemisphereLight(0xfff6e3,0xa6aa87,2.5));
const mannequin=new T.Group();studio.add(mannequin);const portrait=new T.PerspectiveCamera(32,280/150,.1,20);portrait.position.set(.6,1.25,4.55);portrait.lookAt(0,.95,0);
const plinth=new T.Mesh(new T.CylinderGeometry(.87,.97,.15,48),new T.MeshStandardMaterial({color:0xdcc19e}));plinth.position.y=-.07;studio.add(plinth);
const keyLight=new T.DirectionalLight(0xffedd2,2.2);keyLight.position.set(-3,5,4);studio.add(keyLight);
const portraitCanvas=$<HTMLCanvasElement>('preview');
function resizePortrait(){const {width,height}=portraitCanvas.getBoundingClientRect();if(width<1||height<1)return;preview.setSize(width,height,false);portrait.aspect=width/height;portrait.updateProjectionMatrix();preview.render(studio,portrait)}
const portraitObserver=new ResizeObserver(resizePortrait);portraitObserver.observe(portraitCanvas);
let portraitX=0;portraitCanvas.onpointerdown=e=>{portraitCanvas.setPointerCapture(e.pointerId);portraitX=e.clientX};
portraitCanvas.onpointermove=e=>{if(portraitCanvas.hasPointerCapture(e.pointerId)){mannequin.rotation.y+=(e.clientX-portraitX)*.015;portraitX=e.clientX;preview.render(studio,portrait)}};
let nickname=localStorage.getItem('vp-nickname')||'Resident';
$('nick').value=nickname;


const wardrobeSelects=new Map<keyof Style,HTMLSelectElement>();
function updateStyle(){for(const [k,select] of wardrobeSelects){const labels=styleLabels(k,style.body);labels.forEach((label,i)=>select.options[i].text=label)}dress(avatar,style);dress(mannequin,style);preview.render(studio,portrait);localStorage.setItem('linden-style',JSON.stringify(style))}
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
function look(dx:number,dy:number){yaw-=dx*.0035;pitch=T.MathUtils.clamp(pitch+dy*.003,-.08,1.12);basis=yaw}
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===canvas)look(e.movementX,e.movementY)});
let activePointer=-1,prevX=0,prevY=0;canvas.onpointerdown=e=>{if(document.pointerLockElement===canvas)return;focusWorld();activePointer=e.pointerId;canvas.setPointerCapture(e.pointerId);prevX=e.clientX;prevY=e.clientY};
canvas.addEventListener('click',e=>{if(entered&&e.pointerType==='mouse')lockCamera()});
canvas.onpointermove=e=>{if(document.pointerLockElement!==canvas&&canvas.hasPointerCapture(e.pointerId)){look(e.clientX-prevX,e.clientY-prevY);prevX=e.clientX;prevY=e.clientY}};
const joy=document.querySelector<HTMLElement>('#joy')!;
function stick(e:PointerEvent){const rect=joy.getBoundingClientRect();side=(e.clientX-rect.left-rect.width/2)/(rect.width/2);forward=(rect.top+rect.height/2-e.clientY)/(rect.height/2)}
joy.onpointerdown=e=>{joy.setPointerCapture(e.pointerId);stick(e)};joy.onpointermove=e=>{if(joy.hasPointerCapture(e.pointerId))stick(e)};joy.onlostpointercapture=()=>{forward=side=0};
const basketballs=createBasketballs(city),snow=addWinterScenery(city);
scene.add(city,room);room.visible=false;
$('arrival').onsubmit=async e=>{
 e.preventDefault();if(entered||$<HTMLButtonElement>('enter-world').disabled)return;
 nickname=$('nick').value.trim().slice(0,22)||'Resident';localStorage.setItem('vp-nickname',nickname);
 lockCamera();
 $<HTMLButtonElement>('enter-world').disabled=true;radio.mix.unlock();radio.enter('street');effects.unlock();effects.play('enter');

 $('welcome').hidden=true;$('loading').hidden=false;
 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
 await initWorld((ready,total)=>{const bar=$<HTMLProgressElement>('loadbar');bar.max=Math.max(1,total);bar.value=ready;$('loadstatus').textContent='Loading city models · '+ready+' / '+total});
 $('loadstatus').textContent='Preparing your first view…';keys.clear();entered=true;concertEpoch=Date.now();last=performance.now();portraitObserver.disconnect();$('gameui').hidden=false;$('gameui').inert=false;
 focusWorld();if(location.protocol!=='file:')connectNeighbors();
};
function soundLabel(){const b=$('sound-toggle');b.textContent=effects.enabled?'Sound effects on':'Sound effects off';b.setAttribute('aria-pressed',String(effects.enabled))}
soundLabel();$('sound-toggle').onclick=()=>{effects.toggle();soundLabel();effects.play('click')};
const use=$<HTMLButtonElement>('use'),homeButton=$<HTMLButtonElement>('home'),action=$<HTMLSelectElement>('action');
let space='street',actionName='Stand',home:{id:string,building:string}|null=null;
type Item='hand'|'bat'|'popcorn'|'compa';
let held:Item='hand';
const savedBites=Number(localStorage.getItem('vp-popcorn-bites')??(localStorage.getItem('vp-popcorn')==='yes'?7:0));
let bites=Number.isInteger(savedBites)?Math.max(0,Math.min(7,savedBites)):0;
function saveBites(){localStorage.setItem('vp-popcorn-bites',String(bites))}
const cinemaEat=document.createElement('button');
cinemaEat.type='button';cinemaEat.onclick=e=>{e.preventDefault();useItem()};
document.querySelector('.theater-controls')!.append(cinemaEat);

const slots=Array.from(document.querySelectorAll<HTMLButtonElement>('#inventory button'));
function showItem(g:T.Group,item:Item){
 g.userData.holdingCompa=item==='compa';
 g.userData.joints.grip.visible=item==='bat'&&(space==='street'||space==='arena');
 g.userData.joints.popcorn.visible=item==='popcorn'
}
function refreshInventory(){
 showItem(avatar,held);
 avatar.userData.joints.popcorn.children.slice(2).forEach((kernel:T.Object3D,i:number)=>kernel.visible=i<bites);
 const {bottles,sips}=marketStock();
 slots[3].textContent='4 Compa · '+bottles;
 cinemaEat.hidden=held!=='popcorn'&&held!=='compa';cinemaEat.textContent=held==='compa'?'Sip Compa ('+(3-sips)+'/3 left)':'Eat popcorn ('+bites+')';
 slots[2].textContent=bites?'3 Popcorn · '+bites:'3 Popcorn';
 for(const slot of slots){
  const item=slot.dataset.item;
  slot.disabled=(item==='bat'&&space!=='street'&&space!=='arena')||(item==='popcorn'&&!bites)||(item==='compa'&&!bottles);
  slot.setAttribute('aria-pressed',String(item===held))
 }
 $('swing').hidden=held==='hand';$('swing').textContent=held==='compa'?'Sip Compa · '+(3-sips)+'/3 left (F)':held==='popcorn'?'Eat popcorn (F)':'Swing bat (F)'
}
function equip(item:Item){
 if(item==='bat'&&space!=='street'&&space!=='arena'){toast('Bats are for outdoors');return}
 if(item==='compa'&&!marketStock().bottles){toast('Buy Compa at Market Square');return}
 if(item==='popcorn'&&!bites){toast('Pick up popcorn at the theater counter');return}
 held=item;refreshInventory();send('equip',held)
}
for(const slot of slots)slot.onclick=()=>equip(slot.dataset.item as Item);
addEventListener('keydown',e=>{
 if(!entered||e.repeat||e.ctrlKey||e.altKey||e.metaKey||e.target instanceof HTMLElement&&e.target.closest('input,select,textarea,[contenteditable=true]'))return;
 const match=/^(?:Digit|Numpad)([1234])$/.exec(e.code);
 if(match){e.preventDefault();equip(slots[Number(match[1])-1].dataset.item as Item)}
});
refreshInventory();
try{home=JSON.parse(localStorage.getItem('linden-home')||'null')}catch{}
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
  if(space!=='arena'&&blocked(x,z,space)){shove.stopped=true;break}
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
 if(!entered||avatar.userData.fall||performance.now()-jumpStart<720)return;
 if(seated||actionName==='Sit')stand();
 jumpStart=performance.now();
}
$('jump').onclick=jump;
addEventListener('keydown',e=>{
 if(entered&&e.code==='Space'&&!(e.target instanceof HTMLElement&&e.target.closest('input,select,button,summary'))){
  e.preventDefault();if(!e.repeat)jump();
 }
});
const activities=townActivities(scene,()=>{
 keys.clear();forward=side=0;if(document.pointerLockElement)document.exitPointerLock()
},focusWorld,toast,(item,drink)=>{
 avatar.userData.meal=item;avatar.userData.mealAt=performance.now();effects.play(drink?'sip':'crunch');
 stamp('cafe');send('cafeSnack',item)
},()=>effects.enabled,refreshInventory,()=>stamp('library'));
function stand(){activities.stand();if(seated){effects.play('rise');avatar.position.copy(standSpot)}seated=undefined;avatar.userData.seatHeight=null;action.value=actionName='Stand'}
function sit(seat:Seat){
 if(space==='station')stamp('station');
 if(space==='street'&&Math.abs(seat.x)<=7&&seat.z< -30)stamp('park');
 effects.play('seat');standSpot.copy(avatar.position);seated=seat;avatar.position.set(seat.x,0,seat.z);avatar.rotation.y=seat.yaw;avatar.userData.seatHeight=seat.height;action.value=actionName='Sit'
}
action.onchange=()=>{focusWorld();const chosen=action.value;if(chosen==='Hug'){action.value=actionName;requestHug();return}if(space==='club'&&chosen==='Dance')stamp('club');effects.play(chosen==='Clap'?'clap':'click');if(seated)stand();const seat=chosen==='Sit'?nearestSeat(space,avatar.position.x,avatar.position.z):undefined;if(seat)sit(seat);else action.value=actionName=chosen;send('action',actionName)};
let timer=0;
function toast(msg:string){$('toast').textContent=msg;clearTimeout(timer);timer=window.setTimeout(()=>{$('toast').textContent=''},3500)}
let celebrationTimer=0;
function celebrateWinner(name:string){
 effects.play('fireworks');
 const banner=$('arena-celebration');
 banner.replaceChildren();banner.hidden=false;
 const title=document.createElement('strong'),caption=document.createElement('span');
 caption.textContent='Bat Arena champion';title.textContent=name+' wins!';
 banner.append(caption,title);
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  for(let burst=0;burst<5;burst++){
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
function nameOf(id:string){return sites.find(s=>s.id===id)?.name||(id==='street'?'Market Street':id==='arena'?'Bat Arena':'Your apartment')}
function visit(id:string,notifyServer=true){effects.play('door');stand();clearBadges();renderer.shadowMap.needsUpdate=true;void voice.update([]);if(id==='arena')streetPos.set(-65,0,28);else if(space==='street')streetPos.copy(avatar.position);if(!['street','club'].includes(id))clubMedia.apply(null);cinemaMedia.apply(null);space=id;delete avatar.userData.hugAt;activities.enter(id);delete avatar.userData.shove;landedHit='';jumpStart=-Infinity;radio.enter(id);if(held==='bat'&&id!=='street')held='hand';refreshInventory();delete avatar.userData.swingAt;if(id==='theater'&&document.pointerLockElement===canvas)document.exitPointerLock();city.visible=id==='street';room.visible=!city.visible;
 if(city.visible)avatar.position.copy(streetPos);else{furnish(id);avatar.position.set(id==='theater'?4.95:id==='cafe'?-3:0,0,id==='club'?17:id==='theater'?13.6:id==='cafe'?6.65:4.8);yaw=0;pitch=.32}theater.enter(id==='theater');lastInput=NaN;
 $('location').textContent=nameOf(id);action.value=actionName='Stand';if(notifyServer&&id!=='arena')send('enter',id);refreshHome()}
function refreshHome(){const lobby=['amber','ivy'].includes(space);homeButton.hidden=!lobby;homeButton.textContent=!home?'Claim apartment':home.building===space?'Enter my apartment':'Home at '+nameOf(home.building);homeButton.disabled=!!home&&home.building!==space}
homeButton.onclick=()=>{if(home){visit(home.id);return}if(connected){send('claim',null);return}effects.play('key');home={id:'home:solo',building:space};localStorage.setItem('linden-home',JSON.stringify(home));refreshHome();toast('Apartment claimed. Your key is saved on this browser.')};
let mapColor=0;
function travelTo(id:string){
 const place=id==='arena-queue'?{x:-65,z:32,name:'Bat Arena queue'}:[...sites,...landmarks].find(p=>p.id===id)!;
 effects.play('travel');stand();if(space!=='street')visit('street');
 const z=id==='arena-queue'||landmarks.some(l=>l.id===id)?place.z:place.z-Math.sign(place.z)*8;
 avatar.position.set(place.x,0,z);yaw=place.z<0?0:Math.PI;toast(place.name)
}
const stamp=cityPassport(()=>{keys.clear();forward=side=0;if(document.pointerLockElement)document.exitPointerLock()},focusWorld,travelTo);
const map=cityMap(travelTo,()=>({id:self,nick:nickname,space:space.startsWith('home:')?(home?.building||'street'):space,x:avatar.position.x,z:avatar.position.z,color:mapColor,yaw:avatar.rotation.y}),()=>{
 keys.clear();forward=side=0;if(document.pointerLockElement)document.exitPointerLock()
},focusWorld);
let arenaStatus='',arenaJoinPending=false;
function onArenaPad(){
 const {x,z}=avatar.position;
 return space==='street'&&Math.abs(x+65)<=3.5&&Math.abs(z-32)<=2.5
}
function joinArena(){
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
 $('shoot').hidden=space!=='street'||!onCourt(x,z);
 const seat=nearestSeat(space,x,z);
 const door=space==='street'?sites.find(s=>Math.hypot(x-s.x,z-(s.z-Math.sign(s.z)*7.5))<5):undefined;
 let text='';
 const activity=activities.nearby(x,z,!!seated);
 if(activity){text=activity.label;interact=activity.run}
 else if(seated){text='Stand up';interact=stand}
 else if(door){text='Enter '+door.name;interact=()=>visit(door.id)}
 else if(space==='arena'){text='Leave Bat Arena';interact=()=>{visit('street')}}
 else if(onArenaPad()){text=arenaStatus||(arenaJoinPending?'Connecting to Bat Arena…':'Join Bat Arena');interact=joinArena}
 else if(space==='theater'&&Math.hypot(x-8.6,z-13.5)<2.4){text=bites?'Refill popcorn':'Pick up popcorn';interact=()=>{stamp('theater');bites=7;saveBites();equip('popcorn');toast('Popcorn equipped · F to eat')}}
 else if(seat){text='Sit on '+seat.label;interact=()=>sit(seat)}
 else if(space!=='street'){text=space.startsWith('home:')?'Return to lobby':'Go outside';interact=()=>visit(space.startsWith('home:')?home?.building||'street':'street')}
 else interact=()=>{};
 use.hidden=!text;const prompt=text?'[E] '+text:'';if(use.textContent!==prompt)use.textContent=prompt
}
let lastShot=-Infinity,baskets=0;
function shootBall(){
 const p=avatar.position;
 if(!entered||space!=='street'||!onCourt(p.x,p.z)||avatar.userData.fall||performance.now()-lastShot<650)return;
 lastShot=performance.now();avatar.rotation.y=yaw+Math.PI;
 const y=p.y+1.45;basketballs.shoot(p.x,y,p.z,yaw,true);send('basketball',{yaw})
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
const voice=new Voice(send);const mic=$<HTMLButtonElement>('mic');
function updateMic(){mic.disabled=!connected;mic.textContent=voice.stream?'Turn voice off':'Enable voice'}
mic.onclick=()=>{
 localStorage.setItem('vp-voice',voice.stream?'off':'on');
 void toggleVoice();
};
async function toggleVoice(){
 if(voice.stream){effects.play('click');voice.stop();$('status').textContent='Connected · voice off';updateMic();return}
 const status=$('status');
 if(!window.isSecureContext){status.textContent='Open the HTTPS game link printed by the server to use voice.';return}
 if(!navigator.mediaDevices?.getUserMedia){status.textContent='Open the game directly in a browser with microphone support.';return}
 mic.disabled=true;status.textContent='Waiting for microphone permission…';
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
 }finally{updateMic()}
};
const peers=new Map<string,{g:T.Group,action:string,key:string,speed:number,updated:number,x:number,z:number,yaw:number,speaking:boolean}>(),muted=new Set<string>();
let hugToken='';
function requestHug(){
 if(!connected){toast('Connect to neighbors to request a hug.');return}
 if(space==='arena'){toast('Hugs are available outside the arena.');return}
 let target='',distance=2;
 for(const [id,peer] of peers){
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
 if(!entered||avatar.userData.fall||(action==='swing'&&(held!=='bat'||(space!=='street'&&space!=='arena'))))return;
 if(action==='swing'&&performance.now()-(avatar.userData.swingAt??-Infinity)<650)return;
 if(seated)stand();
 if(action==='swing')avatar.userData.swingAt=performance.now();else tumble(avatar);
 send(action==='swing'&&space==='arena'?'arena-swing':action,{});
}
function useItem(){
 if(!entered||avatar.userData.fall)return;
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
 if(e.code==='KeyF')useItem();
 if(e.code==='KeyR')playBat('fall');
});
function removePeer(id:string){forget(id);const e=peers.get(id);if(!e)return;scene.remove(e.g);releaseAvatar(e.g);peers.delete(id)}
function log(s:string){const history=$('messages');const atEnd=history.scrollHeight-history.scrollTop-history.clientHeight<6||!history.clientHeight;const d=document.createElement('div');d.textContent=s;history.append(d);while(history.children.length>200)history.firstChild!.remove();if(atEnd)history.scrollTop=history.scrollHeight}
$('join').onclick=connectNeighbors;
function connectNeighbors(){
 if(socket&&socket.readyState<2)return;
 if(location.protocol==='file:'){toast('Open the hosted game to connect to neighbors.');return}
 socket=new WebSocket(location.origin.replace(/^http/,'ws')+'/live');$('status').textContent='Connecting…';
 socket.onopen=()=>{
  let token=localStorage.getItem('linden-key');
  if(!token||!/^[a-f0-9-]{36}$/.test(token)){
   token=Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>n.toString(16).padStart(2,'0')).join('');
   localStorage.setItem('linden-key',token)
  }
  send('join',{token,nick:nickname})
 };
 socket.onclose=()=>{clubMedia.key=cinemaMedia.key='';clubMedia.apply(null);cinemaMedia.apply(null);radio.refresh();theater.refresh();closeHugPrompt();if(arenaJoinPending||onArenaPad())toast('Arena disconnected. Open the same hosted city as your friend and press E to reconnect.');arenaJoinPending=false;arenaStatus='';map.update([]);clearBadges();connected=false;voice.stop();updateMic();$('status').textContent='Offline · solo play';for(const id of [...peers.keys()])removePeer(id);home=JSON.parse(localStorage.getItem('linden-home')||'null');if(space==='arena'||space.startsWith('home:'))visit('street');refreshHome()};
 socket.onmessage=e=>{const {type,data}=JSON.parse(e.data);
 if(type==='map')map.update(data);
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
 if(type==='welcome'){concertEpoch=data.concertEpoch??concertEpoch;clubMedia.key=cinemaMedia.key=data.uploadKey;mapColor=data.color??0;forget('local');effects.play('join');if(space.startsWith('home:'))visit('street');connected=true;self=voice.self=data.id;voice.ice=data.ice;home=data.home;send('enter',space);send('equip',held);if(arenaJoinPending&&onArenaPad())joinArena();arenaJoinPending=false;$('status').textContent='Connected · voice off';updateMic();refreshHome();if(localStorage.getItem('vp-voice')!=='off')void toggleVoice()}
 if((type==='cafeSnack'&&data.space===space)||type==='compaDrink'&&data.space===space){const peer=peers.get(data.id);if(peer){peer.g.userData.meal=data.item;peer.g.userData.mealAt=performance.now()}}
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
 if(type==='basketball'&&space==='street')basketballs.shoot(data.x,data.y,data.z,data.yaw,false);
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
 if(type==='people'){const people=$<HTMLSelectElement>('people'),previous=people.value;const roster=data.filter((p:any)=>p.id!==self&&p.space===space);const signature=roster.map((p:any)=>p.id).join(',');const changed=people.dataset.ids!==signature;if(changed){people.replaceChildren();people.dataset.ids=signature}const ids=new Set<string>(),nearby:string[]=[];
 for(const player of data){if(player.id===self||player.space!==space)continue;ids.add(player.id);if(changed)people.add(new Option(player.nick,player.id));if(player.voice&&Math.hypot(player.x-avatar.position.x,player.z-avatar.position.z)<18)nearby.push(player.id);
 let e=peers.get(player.id);if(!e){e={g:new T.Group(),key:'',action:'Stand',speed:0,updated:0,x:player.x,z:player.z,yaw:player.yaw,speaking:false};peers.set(player.id,e);scene.add(e.g)}
 e.g.userData.lift=player.lift||0;e.g.userData.nick=player.nick;const key=JSON.stringify(player.style);if(e.key!==key){dress(e.g,{...initial,...player.style});e.key=key}showItem(e.g,player.item??'hand');const stamp=performance.now();const travel=Math.hypot(e.x-player.x,e.z-player.z);
 const flight=e.g.userData.shove;
 if(flight&&(player.landedHit===flight.hit||(flight.age>=.92&&travel>.02)))flight.confirmed=true;
 if(!e.g.userData.shove&&(!e.updated||travel>3)){e.g.position.set(player.x,0,player.z);e.g.rotation.y=player.yaw}
 e.x=player.x;e.z=player.z;e.yaw=player.yaw;e.speaking=player.voice&&player.speaking;e.updated=stamp;e.action=player.action}
 for(const id of peers.keys())if(!ids.has(id))removePeer(id);if(ids.has(previous))people.value=previous;void voice.update(nearby)}
 }
};
$('mute').onclick=()=>{const id=$('people').value;if(id){effects.play('click');muted.add(id);forget(id);voice.mute(id);toast('Player muted')}};
$('roomchat').addEventListener('toggle',()=>{if($<HTMLDetailsElement>('roomchat').open)$('messages').scrollTop=$('messages').scrollHeight});
$('chat').onsubmit=e=>{e.preventDefault();if(!connected)return toast('Connect to send a message');send('chat',$('msg').value);$('msg').value=''};
function floorAt(x:number,z:number){
 if(space==='theater'&&cinemaInterior)return cinemaInterior.floorAt(z,x);
 if(space==='cafe')return 0;
 if(space!=='street')return .10;
 if(Math.abs(x+65)<=3.5&&Math.abs(z-32)<=2.5)return .27;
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
let strideDistance=0;
let last=performance.now(),lastTick=0,lastGeometry=-1,speaking=false;
renderer.setAnimationLoop((now:number)=>{
 if(!entered)return;
 const dt=Math.min(.05,(now-last)/1000);last=now;const p=avatar.position;
 const f=forward+Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown')),s=side+Number(keys.has('KeyD')||keys.has('ArrowRight'))-Number(keys.has('KeyA')||keys.has('ArrowLeft'));
 if(seated&&(f||s))stand();
 const inputAngle=Math.atan2(s,f);
 if(!(s||f)) lastInput=NaN;
 else if(!Number.isFinite(lastInput)||Math.abs(shortest(inputAngle-lastInput))>.16){basis=yaw;lastInput=inputAngle}
 const startX=p.x,startZ=p.z;
 const running=keys.has('ShiftLeft')||keys.has('ShiftRight');
 const speed=(avatar.userData.fall||theater.watching||(space==='arena'&&avatar.userData.dropAge)?0:1)*(running?8:4.5)*dt/Math.max(1,Math.hypot(f,s));const dx=(s*Math.cos(basis)-f*Math.sin(basis))*speed,dz=(-s*Math.sin(basis)-f*Math.cos(basis))*speed;
 if(!blocked(p.x+dx,p.z,space))p.x+=dx;if(!blocked(p.x,p.z+dz,space))p.z+=dz;
 const moved=Math.hypot(p.x-startX,p.z-startZ);
 effects.sprint(running&&moved>.00001);
 if(moved>.00001){
  strideDistance+=moved;const stepLength=running?1.85:1.48;
  if(strideDistance>=stepLength){effects.play('step',walkingSurface(p.x,p.z),running?1:.74);strideDistance%=stepLength}
  const heading=Math.atan2(p.x-startX,p.z-startZ);
  avatar.rotation.y+=shortest(heading-avatar.rotation.y)*(1-Math.exp(-15*dt));
  if(actionName==='Sit')action.value=actionName='Stand';
 }else strideDistance=0;
 if(avatar.userData.fall||actionName==='Sit')jumpStart=-Infinity;
 const phase=Math.max(0,Math.min(1,(now-jumpStart)/720)),lift=4.4*phase*(1-phase)+advanceShove(avatar,dt);
 avatar.userData.floorY=floorAt(p.x,p.z);pose(avatar,actionName,now/1000,moved/Math.max(.001,dt),dt,phase>0&&phase<1);
 activities.animate(now/1000,dt);
 avatar.position.y+=lift+arenaDrop(avatar,dt);
 const blend=1-Math.exp(-17*dt);
 for(const e of peers.values()){
  const dx=(e.x-e.g.position.x)*blend,dz=(e.z-e.g.position.z)*blend;
  const flying=!!e.g.userData.shove;
  const flightLift=flying?advanceShove(e.g,dt):0;
  if(!flying){e.g.position.x+=dx;e.g.position.z+=dz;e.g.rotation.y+=shortest(e.yaw-e.g.rotation.y)*blend}
  e.g.userData.seatHeight=e.action==='Sit'?nearestSeat(space,e.x,e.z,.08)?.height:null;
  e.g.userData.floorY=floorAt(e.g.position.x,e.g.position.z);pose(e.g,e.action,now/1000,Math.min(8,Math.hypot(dx,dz)/Math.max(dt,.001)),dt,!flying&&e.g.userData.lift>.01);
  e.g.userData.renderLift=flying?flightLift:T.MathUtils.lerp(e.g.userData.renderLift||0,e.g.userData.lift,blend);e.g.position.y+=e.g.userData.renderLift+arenaDrop(e.g,dt)
 }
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
  for(let d=.35;d<=range;d+=.2)if(space!=='arena'&&blocked(p.x+behindX*d,p.z+behindZ*d,space,seated?.solid)){distance=Math.max(.32,d-.25);break}
 }
 const cx=p.x+behindX*distance,cz=p.z+behindZ*distance;
 let cy=cameraFloor+lift*.35+1.45+distance*Math.tan(pitch);
 if(space==='theater'&&cinemaInterior){
  // A continuous rake keeps the camera above the uphill rows while descending.
  const rake=cinemaInterior.cameraRake(cz);
  cy=Math.max(cy,rake+1.65)
 }
 camera.position.set(cx,cy,cz);camera.lookAt(p.x,cameraFloor+lift*.35+1.25,p.z);
 if(now-lastTick>80){speaking=voice.speaking(now);map.render();updateDoor();send('move',{space,speaking,landedHit,lift,x:p.x,z:p.z,yaw:avatar.rotation.y,action:actionName,item:held,style});lastTick=now}
 if(space==='club'||space==='street')radio.updateConcert(p.x,p.z,yaw,dt);
 const flash=(space==='club'||space==='street')&&strobe(radio.playhead,radio.mix.pulse,radio.playing);
 if(space==='club')clubInterior?.update(dt,radio.playhead,radio.mix.pulse,radio.playing,flash);
 basketballs.update(dt,()=>{stamp('court');baskets++;activities.earnBasket();toast('Basket! · '+baskets+' scored · +2 coins')});
 if(space==='street'){
  snow(now/1000,p.x,p.z);
  const clock=clubMedia.clock(),newYear=newYearAt(clock);
  if(Math.floor(clock)!==displayedSecond){displayedSecond=Math.floor(clock);concert.setCountdown(countdownText(newYear))}
  fireworks(clock-concertEpoch/1000,newYear.finaleAge);
  concert.update(radio.playhead,radio.mix.pulse,location.protocol==='file:'?null:radio.mix.bins,flash);
  performer.update(dt,concert.beatPhase(),radio.playing)
 }
 if(space==='cafe')cafeInterior?.update(dt);
 if(updateSky(camera,space,now))renderer.shadowMap.needsUpdate=true;
 camera.updateMatrixWorld();
 if(space==='theater'){cinemaInterior?.update(dt,theater.playing);theater.render(camera)}
 avatar.userData.nick=nickname;positionBadge(connected?self:'local',avatar,camera,!!voice.stream&&speaking,now);
 for(const [id,e] of peers)positionBadge(id,e.g,camera,!muted.has(id)&&e.speaking&&Math.hypot(e.x-p.x,e.z-p.z)<18,now);
 if(lastGeometry!==geometryRevision){renderer.shadowMap.needsUpdate=true;lastGeometry=geometryRevision}
 renderer.render(scene,camera);if(!$('loading').hidden)$('loading').hidden=true
});
