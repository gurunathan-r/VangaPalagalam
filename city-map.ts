import {ludoAreas} from './server/rail/ludo.mjs';
import {games} from './server/rail/route.mjs';
import {arenaPad} from './server/arena-site.mjs';
import {sites,landmarks,stageSite} from './city-world';

type Dot={id:string,nick:string,space:string,x:number,z:number,color:number,yaw?:number};
const places=[...sites,...landmarks];
const ns='http://www.w3.org/2000/svg';
function shape(tag:string,attrs:Record<string,string|number>,parent:Element){
 const el=document.createElementNS(ns,tag);
 for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
 parent.append(el);return el
}
const px=(x:number)=>340+x*3.35,pz=(z:number)=>205+z*3.35;
export function cityMap(travel:(id:string)=>void,local:()=>Dot,pause:()=>void,resume:()=>void,isAdmin:()=>boolean,teleport:(space:string,x:number,z:number)=>void){
 const dialog=document.createElement('dialog');dialog.className='city-map';dialog.setAttribute('aria-label','City map');
 const header=document.createElement('div'),heading=document.createElement('h2'),done=document.createElement('button');
 heading.textContent='City map';done.textContent='Close';done.onclick=()=>dialog.close();header.append(heading,done);
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 -96 680 506');
 const roster=document.createElement('ul');roster.setAttribute('aria-label','Players on the map');
 dialog.append(header,svg,roster);document.body.append(dialog);
 const plot=(x:number,z:number,w:number,h:number,color:string)=>shape('rect',{x:px(x-w/2),y:pz(z-h/2),width:w*3.35,height:h*3.35,rx:4,fill:color},svg);
 plot(0,0,180,6,'#d1c4ac');plot(0,10,8,68,'#d1c4ac');
 plot(stageSite.x,stageSite.z+8,32,32,'#d4c5b1');
 plot(stageSite.x,stageSite.z,21,9,'#6c596f');
 const names:Record<string,string>={ride:'TL-204',hall:'Games Arena',concert:'Violet Live',amber:'Amber',ivy:'Ivy Court',cafe:'Juniper Café',club:'Club Violet',theater:'Theater',station:'Station',library:'Library',court:'West End Court',market:'Market · Compa',park:'Linden Park'};
 for(const p of places){
  const pin=shape('g',{role:'button',tabindex:0,'aria-label':'Travel to '+p.name},svg);
  const building=sites.some(site=>site.id===p.id);
  const x=px(p.x),y=pz(p.id==='court'?-22:p.id==='market'?20:p.z);
  shape('rect',{x:x-22,y:y-17,width:44,height:34,rx:6,fill:building?'#8f6653':'#74916b'},pin);
  const text=shape('text',{x,y:y+(p.id==='station'?-23:29),'text-anchor':'middle'},pin);text.textContent=names[p.id];
  const go=()=>{dialog.close();travel(p.id)};
  pin.addEventListener('click',go);pin.addEventListener('keydown',e=>{if(e instanceof KeyboardEvent&&['Enter',' '].includes(e.key)){e.preventDefault();go()}})
 }

 const train=shape('g',{role:'button',tabindex:0,'aria-label':'West End train platform'},svg);
 shape('rect',{x:px(-64)-61,y:pz(32)-13,width:122,height:26,rx:8,fill:'#f2c36d'},train);
 shape('text',{x:px(-64),y:pz(32)+4,'text-anchor':'middle'},train).textContent='Arena train';
 const platform=()=>{dialog.close();travel('platform')};
 train.addEventListener('click',platform);
 train.addEventListener('keydown',e=>{if(e instanceof KeyboardEvent&&['Enter',' '].includes(e.key)){e.preventDefault();platform()}});
 const queue=shape('g',{role:'button',tabindex:0,'aria-label':'Travel to Bat Arena queue'},svg),qx=px(arenaPad.x),qy=pz(arenaPad.z);
 shape('circle',{cx:qx,cy:qy,r:8,fill:'#d8aa39',stroke:'white','stroke-width':2},queue);
 const queueText=shape('text',{x:qx,y:qy-15,'text-anchor':'middle'},queue);queueText.textContent='Arena queue';
 const joinQueue=()=>{dialog.close();travel('arena-queue')};
 queue.addEventListener('click',joinQueue);
 queue.addEventListener('keydown',e=>{if(e instanceof KeyboardEvent&&['Enter',' '].includes(e.key)){e.preventDefault();joinQueue()}});
 const mini=document.getElementById('open-map') as HTMLButtonElement;
 mini.className='mini-map';mini.setAttribute('aria-label','Open full city map');mini.title='Open full city map';
 document.getElementById('gameui')!.append(mini);
 const inset=svg.cloneNode(true) as SVGSVGElement;
 inset.setAttribute('aria-hidden','true');inset.setAttribute('focusable','false');
 for(const pin of inset.querySelectorAll('[role=button]')){
  pin.removeAttribute('role');pin.removeAttribute('tabindex');pin.removeAttribute('aria-label')
 }
 const guide=document.createElementNS(ns,'svg');
 guide.setAttribute('viewBox','0 0 198 126');
 shape('rect',{x:5,y:9,width:188,height:106,rx:9,fill:'#c5d9cb'},guide);
 shape('rect',{x:9,y:16,width:69,height:14,rx:4,fill:'#f8c76b'},guide);
 shape('text',{x:44,y:26,'text-anchor':'middle'},guide).textContent='Train →';
 shape('path',{d:'M 78 23 H 88 V 66 H 49 M 88 66 H 149 M 49 66 V 53 M 99 66 V 53 M 149 66 V 53',fill:'none',stroke:'#fffcde','stroke-width':5},guide);
 for(const g of games){
  const x=99+2*g.x,y=55+g.z*2;
  shape('circle',{cx:x,cy:y,r:11,fill:'#ab89ba'},guide);
  shape('text',{x,y:y+3,'text-anchor':'middle'},guide).textContent=String(g.size)
 }
 for(const area of ludoAreas){
  const x=99+2*area.x,y=55+2*area.z;
  shape('rect',{x:x-18,y:y-8,width:36,height:16,rx:5,fill:'#e5b671'},guide);
  shape('text',{x,y:y+3,'text-anchor':'middle'},guide).textContent='Ludo';
 }
 shape('rect',{x:77,y:79,width:44,height:16,rx:5,fill:'#f29983'},guide);
 shape('text',{x:99,y:90,'text-anchor':'middle'},guide).textContent='Paintball';
 shape('text',{x:99,y:110,'text-anchor':'middle'},guide).textContent='Imposter · seats / Ludo · 2–4';
 const localDots=shape('g',{},guide);
 const targets=document.createElement('div');
 const hint=document.createElement('p');
 const arenaMap=guide.cloneNode(true) as SVGSVGElement;
 let targetSpace='street';
 function showDestination(space:string){
  targetSpace=space;
  svg.style.display=space==='street'?'':'none';
  arenaMap.style.display=space==='hall'?'':'none';
  hint.textContent=space==='hall'?'Click a clear spot in the Games Arena.':'Click a spot on the city map or choose a destination.';
 }
 function sendTo(space:string,x:number,z:number){
  if(!isAdmin())return;
  dialog.close();teleport(space,x,z);
 }
 function mapClick(event:MouseEvent,map:SVGSVGElement,space:string){
  if(!isAdmin()||targetSpace!==space||!(event.target instanceof Element)||event.target.closest('[role=button]'))return;
  const matrix=map.getScreenCTM();
  if(!matrix)return;
  const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  if(space==='street')sendTo(space,(point.x-340)/3.35,(point.y-205)/3.35);
  else sendTo(space,(point.x-99)/2,(point.y-55)/2);
 }
 svg.addEventListener('click',e=>mapClick(e,svg,'street'));
 arenaMap.addEventListener('click',e=>mapClick(e,arenaMap,'hall'));
 const button=(label:string,click:()=>void)=>{
  const b=document.createElement('button');b.textContent=label;b.onclick=click;targets.append(b);
 };
 button('City map',()=>showDestination('street'));
 button('Games Arena map',()=>showDestination('hall'));
 button('Games Arena entrance',()=>sendTo('hall',-5,-12.5));
 button('Bat Arena',()=>sendTo('arena',0,0));
 const interiors=document.createElement('select');
 interiors.setAttribute('aria-label','Teleport to building');
 interiors.add(new Option('Teleport to building…',''));
 for(const site of sites)interiors.add(new Option(site.name,site.id));
 interiors.onchange=()=>{
  const space=interiors.value;if(!space)return;
  const x=space==='theater'?4.95:space==='cafe'?-3:0;
  const z=space==='club'?17:space==='theater'?13.6:space==='cafe'?6.65:4.8;
  interiors.value='';sendTo(space,x,z);
 };
 targets.append(interiors,hint);
 svg.before(targets);svg.after(arenaMap);
 targets.hidden=true;showDestination('street');
 const nearby=shape('g',{},inset);
 const headingMarker=shape('path',{d:'M 0 8 L -5 -5 L 0 -3 L 5 -5 Z',fill:'#153e35',stroke:'white','stroke-width':1.8},inset);
 const north=document.createElement('span');north.textContent='N';mini.replaceChildren(inset,north);
 const layer=shape('g',{'pointer-events':'none'},svg);
 let players:Dot[]=[],signature='';
 function render(){
  const me=local(),all=[me,...players.filter(p=>p.id!==me.id)];
  const hall=me.space==='hall';
  mini.hidden=me.space==='ride'&&!isAdmin();
  if(hall!==guide.isConnected){
   mini.classList.remove('expanded');mini.replaceChildren(hall?guide:inset,north);
   mini.title=hall?'Games Arena · Follow the ramp back to the train':'Open full city map';
   mini.setAttribute('aria-label',mini.title)
  }
  if(hall){
   localDots.replaceChildren();
   for(const p of all.filter(p=>p.space==='hall').reverse()){
    shape('circle',{cx:99+2*p.x,cy:55+2*p.z,r:p===me?4:3,stroke:'white',fill:p===me?'#093849':color(p)},localDots)
   }
   return
  }
  const used:{x:number,y:number}[]=[];
  nearby.replaceChildren();if(dialog.open)layer.replaceChildren();
  for(const p of all){
   const site=sites.find(s=>s.id===p.space);
   const away=p.space==='hall'||p.space==='ride';
   const baseX=px(away?-64:site?.x??p.x),baseY=pz(away?32:site?.z??p.z);
   let x=baseX,y=baseY;
   for(let i=1;used.some(q=>Math.hypot(q.x-x,q.y-y)<11);i++){
    x=baseX+6*Math.sqrt(i)*Math.cos(i*2.4);y=baseY+6*Math.sqrt(i)*Math.sin(i*2.4)
   }
   used.push({x,y});
   if(p.id===me.id){
    inset.setAttribute('viewBox',[(x-110),(y-70),220,140].join(' '));
    headingMarker.setAttribute('transform','translate('+x+' '+y+') rotate('+(-(me.yaw??0)*180/Math.PI)+')')
   }else shape('circle',{cx:x,cy:y,r:4.7,fill:color(p),stroke:'white','stroke-width':1.6},nearby);
   if(!dialog.open)continue;
   const dot=shape('circle',{cx:x,cy:y,r:5,fill:color(p),stroke:p.id===me.id?'#182f30':'white','stroke-width':2},layer);
   shape('title',{},dot).textContent=p.nick
  }
  if(!dialog.open)return;
  const key=JSON.stringify(all.map(p=>[p.id,p.nick,p.color,p.space]));
  if(key===signature)return;signature=key;roster.replaceChildren();
  for(const p of all){
   const li=document.createElement('li'),swatch=document.createElement('i');swatch.style.background=color(p);
   li.append(swatch,document.createTextNode((p.id===me.id?'You':p.nick)+' · '+(names[p.space]||'Street')));roster.append(li)
  }
 }
 function color(p:Dot){return 'hsl('+Math.round((p.color*137.508)%360)+' 73% 45%)'}
 document.getElementById('open-map')!.onclick=()=>{if(local().space==='hall'&&!isAdmin()){mini.classList.toggle('expanded');return}targets.hidden=!isAdmin();showDestination(isAdmin()&&local().space==='hall'?'hall':'street');pause();dialog.showModal();render()};
 dialog.addEventListener('close',resume);
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 return {update(dots:Dot[]){players=dots;render()},render}
}
