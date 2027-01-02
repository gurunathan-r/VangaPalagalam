const stops = {
 cafe: ['Juniper Café', 'Order something from Mira and eat or drink it.'],
 library: ['Eastside Library', 'Borrow a book, sit down and open it.'],
 club: ['Club Violet', 'Pick Dance from the emote menu.'],
 park: ['Linden Park', 'Take a seat on a park bench.'],
 court: ['West End Court', 'Score a basket.'],
 theater: ['Movie Theater', 'Pick up popcorn at the counter.'],
 station: ['West End Station', 'Sit on a platform seat inside the station.']
} as const;
export type Stamp = keyof typeof stops;
const ids = Object.keys(stops) as Stamp[];
const dayLength = 86400000;
function localDay(){
 const d=new Date();
 return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/dayLength
}
type Album={day:number,today:Stamp[],stamps:Stamp[],cards:Stamp[]};
const key='linden-city-passport';
let dayTimer:number|undefined;
function load(day:number):Album{
 let saved:Partial<Album>={};
 try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
 const valid=(list:unknown)=>ids.filter(id=>Array.isArray(list)&&list.includes(id));
 return {day,today:saved.day===day?valid(saved.today):[],stamps:valid(saved.stamps),cards:valid(saved.cards)}
}
function outing(day:number){
 return [0,2,5].map(offset=>ids[(day+offset)%ids.length])
}
export function cityPassport(pause:()=>void,resume:()=>void,travel:(id:Stamp)=>void){
 const dialog=document.querySelector<HTMLDialogElement>('#passport')!;
 const button=document.querySelector<HTMLButtonElement>('#passport-open')!;
 function render(){
  const day=localDay(),album=load(day),route=outing(day);
  const list=dialog.querySelector('ol')!;
  list.replaceChildren(...route.map(id=>{
   const row=document.createElement('li'),name=document.createElement('strong'),hint=document.createElement('span'),go=document.createElement('button');
   name.textContent=stops[id][0];hint.textContent=stops[id][1];
   go.textContent=album.today.includes(id)?'Stamped':'Travel';go.disabled=album.today.includes(id);
   go.setAttribute('aria-label',go.textContent+' · '+name.textContent);
   go.onclick=()=>{dialog.close();travel(id)};row.append(name,hint,go);return row
  }));
  const count=route.filter(id=>album.today.includes(id)).length;
  dialog.querySelector('p')!.textContent=count===3?'Outing complete. Your next route arrives tomorrow.':count+' of 3 stops stamped. Finish today’s route for the '+stops[route[0]][0]+' postcard.';
  const collection=dialog.querySelector<HTMLElement>('.postcards')!;
  collection.replaceChildren(...ids.map(id=>{
   const card=document.createElement('span');card.className=album.cards.includes(id)?'collected':'';
   if(album.cards.includes(id)){
    card.dataset.venue=id;
    const motif=document.createElement('b');
    motif.textContent=({cafe:'☕',library:'▤',club:'♫',park:'♧',court:'◎',theater:'★',station:'◷'})[id];
    motif.setAttribute('aria-hidden','true');card.append(motif,stops[id][0])
   }else{card.textContent=album.stamps.includes(id)?stops[id][0]:'◇';card.setAttribute('aria-label',stops[id][0]+(album.stamps.includes(id)?' stamped, postcard pending':' undiscovered'))}
   card.title=stops[id][0];return card
  }));
  dialog.querySelector('small')!.textContent=album.stamps.length+' / 7 places stamped · '+album.cards.length+' / 7 postcards'
 }
 button.onclick=()=>{pause();render();dialog.showModal()};
 dialog.querySelector('.passport-heading button')!.addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{
  if(button.isConnected&&!button.hidden)button.focus({preventScroll:true});
  else resume();
 });
 dialog.addEventListener('keydown',e=>e.stopPropagation());
 window.addEventListener('focus',()=>{if(dialog.open)render()});
 if(dayTimer!==undefined)window.clearInterval(dayTimer);
 dayTimer=window.setInterval(renderIfDayChanged,30000);
 let shownDay=localDay();
 function renderIfDayChanged(){const day=localDay();if(day!==shownDay){shownDay=day;refreshButton();if(dialog.open)render()}}
 function refreshButton(){
  const day=localDay(),album=load(day),count=outing(day).filter(stop=>album.today.includes(stop)).length;
  button.textContent=count===3?'Passport · outing complete':count?'Passport · '+count+'/3':'City passport'
 }
 refreshButton();
 window.addEventListener('storage',event=>{if(event.key===key){refreshButton();if(dialog.open)render()}});
 return (id:Stamp)=>{
  const day=localDay(),album=load(day),route=outing(day);
  if(album.today.includes(id))return;
  album.today.push(id);
  if(!album.stamps.includes(id))album.stamps.push(id);
  const complete=route.every(stop=>album.today.includes(stop));
  if(complete&&!album.cards.includes(route[0]))album.cards.push(route[0]);
  localStorage.setItem(key,JSON.stringify(album));
  refreshButton()
 }
}
