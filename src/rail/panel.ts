import {ludoColors} from './ludo';
export function panel(send:Function){
 const root=document.createElement('section');
 root.id='rail-game';root.hidden=true;root.setAttribute('aria-label','Table game');document.body.append(root);
 root.addEventListener('keydown',e=>e.stopPropagation());
 const title=document.createElement('strong'),clock=document.createElement('small'),info=document.createElement('p');
 const actions=document.createElement('div'),chat=document.createElement('div'),form=document.createElement('form'),input=document.createElement('input');
 input.maxLength=160;input.placeholder='Give a clue…';input.setAttribute('aria-label','Clue message');chat.className='clues';
 const submit=document.createElement('button');submit.textContent='Send';form.append(input,submit);
 root.append(title,clock,info,chat,form,actions);
 let current:any;
 let prevFocus:HTMLElement|null=null;
 function act(action:string,extra={}){send('rail',{size:current.size,action,...extra})}
 form.onsubmit=e=>{
  e.preventDefault();
  const text=input.value.trim();
  if(!text)return;
  act('say',{text});
  input.value=''
 };
 function button(label:string,fn:()=>void){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;actions.append(b);return b
 }
 let revealAt=0;
 function reveal(){
  revealAt=0;root.hidden=!current;
  document.body.classList.remove('table-cut')
 }
 function close(){
  const restore=prevFocus;prevFocus=null;
  reveal();document.body.classList.remove('playing-rail-game');current=null;root.hidden=true;chat.replaceChildren();input.value='';
  if(restore?.isConnected&&!restore.closest('[hidden],[inert]'))restore.focus({preventScroll:true});
 }
 return {close,active:()=>current,
  apply(m:any){
   if(m.seat<0){if(current?.size===m.size)close();return}
   if(!current){
    prevFocus=document.activeElement instanceof HTMLElement?document.activeElement:null;
    if(document.pointerLockElement)document.exitPointerLock();
   }
   document.body.classList.add('playing-rail-game');
   if(m.ludo){
    current=m;reveal();actions.replaceChildren();form.hidden=chat.hidden=true;
    const {state,seat}=m;
    const yours=state.turn===seat;
    title.textContent=m.name+' · '+state.seats.filter(Boolean).length+'/4';
    const roster=state.seats.flatMap((p:any,i:number)=>p?[ludoColors[i]+' · '+p.name]:[]).join(' / ');
    let status='';
    if(state.phase==='waiting'||state.phase==='finished'){
     status=state.phase==='finished'?state.seats[state.winner]?.name+' wins!':'Roll a six to enter. Reach home with all four tokens.';
     button(state.phase==='finished'?'Play again':'Start game',()=>act('start')).disabled=state.seats.filter(Boolean).length<2;
    }else{
     status=(yours?'Your turn':state.seats[state.turn]?.name+'’s turn')+(state.die?' · Rolled '+state.die:'');
     if(state.phase==='pass')status+=' · No legal move';
     if(yours&&state.phase==='roll')button('Roll dice',()=>act('roll'));
     if(yours&&state.phase==='move')for(const token of state.legal){
      const step=state.seats[seat].tokens[token];
      button('Token '+(token+1)+(step<0?' · Enter board':''),()=>act('move',{token}));
     }
    }
    info.textContent=roster+'\n'+status;
    button('Leave game',()=>act('leave'));
    return;
   }
   if(m.state.phase==='reveal'&&current?.state.phase!=='reveal'){
    revealAt=performance.now()+2400;
    document.body.classList.add('table-cut')
   }
   current=m;root.hidden=false;actions.replaceChildren();
   const {state:s,size,seat}=m,players=s.seats.filter(Boolean);
   if(s.phase==='waiting')reveal();
   root.hidden=!!revealAt;
   title.textContent='Guess the Imposter · '+players.length+'/'+size;
   form.hidden=s.phase!=='discuss';
   chat.hidden=!['discuss','vote'].includes(s.phase);
   if(s.phase==='waiting'){
    chat.replaceChildren();
    info.textContent=players.map((p:any)=>p.name).join(' · ')+'\nGive clues, then vote for the imposter.';
    button('Start · 3+ players',()=>act('start')).disabled=players.length<3
   }else if(s.phase==='reveal'){
    const r=s.result;info.textContent=r.name+(r.caught?' was caught!':' escaped!')+'\nGroup · '+r.words.crew+' / Imposter · '+r.words.imposter
   }else{
    info.textContent='Your word · '+m.word+'\n'+(s.phase==='discuss'?'Discuss without saying the word':s.voted.includes(seat)?'Vote recorded':'Choose the imposter');
    if(s.phase==='vote')s.seats.forEach((p:any,i:number)=>{if(p&&i!==seat)button(p.name,()=>act('vote',{seat:i}))})
   }
   button('Leave game',()=>act('leave'))
  },
  tick(now:number){
   if(!current)return;
   if(revealAt&&performance.now()>=revealAt)reveal();
   const text=current.end?' · '+Math.max(0,Math.ceil((current.end-now)/1000))+'s':'';
   if(clock.textContent!==text)clock.textContent=text;
  },
  chat(m:any){const line=document.createElement('div');line.textContent=m.name+' · '+m.text;chat.append(line);chat.scrollTop=chat.scrollHeight}
 }
}
