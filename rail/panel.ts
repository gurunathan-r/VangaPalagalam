export function panel(send:Function){
 const root=document.createElement('section');
 root.id='rail-game';root.hidden=true;document.body.append(root);
 const title=document.createElement('strong'),clock=document.createElement('small'),info=document.createElement('p');
 const actions=document.createElement('div'),chat=document.createElement('div'),form=document.createElement('form'),input=document.createElement('input');
 input.maxLength=160;input.placeholder='Give a clue…';chat.className='clues';
 const submit=document.createElement('button');submit.textContent='Send';form.append(input,submit);
 root.append(title,clock,info,chat,form,actions);
 let current:any;
 function act(action:string,extra={}){send('rail',{size:current.size,action,...extra})}
 form.onsubmit=e=>{e.preventDefault();if(input.value.trim())act('say',{text:input.value});input.value=''};
 function button(label:string,fn:()=>void){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;actions.append(b);return b
 }
 let pull:HTMLButtonElement|undefined;
 let revealAt=0;
 function reveal(){
  revealAt=0;root.hidden=!current;
  document.body.classList.remove('table-cut')
 }
 function close(){reveal();document.body.classList.remove('playing-rail-game');current=null;root.hidden=true;chat.replaceChildren();input.value=''}
 return {close,active:()=>current,
  apply(m:any){
   if(m.seat<0){if(current?.size===m.size)close();return}
   if(!current&&document.pointerLockElement)document.exitPointerLock();
   document.body.classList.add('playing-rail-game');
   if(!m.size&&m.state.phase==='reveal'&&current?.state.phase!=='reveal'){
    revealAt=performance.now()+2400;
    document.body.classList.add('table-cut')
   }
   current=m;root.hidden=false;actions.replaceChildren();pull=undefined;
   const {state:s,size,seat}=m,players=s.seats.filter(Boolean);
   if(size&&m.events.some((event:any)=>event.type==='pulled')){
    revealAt=performance.now()+(m.events.some((event:any)=>event.type==='eliminated')?3400:1200);
    document.body.classList.add('table-cut')
   }
   if(s.phase==='waiting')reveal();
   root.hidden=!!revealAt;
   title.textContent=size?'Balloon Drop · '+players.length+'/'+size:'Guess the Imposter · '+players.length+'/10';
   form.hidden=!!size||s.phase!=='discuss';
   chat.hidden=!!size||!['discuss','vote'].includes(s.phase);
   if(s.phase==='waiting'){
    chat.replaceChildren();
    info.textContent=players.map((p:any)=>p.name).join(' · ')+'\n'+(size?'Take turns pulling the lever. Last balloon wins.':'Give clues, then vote for the odd word.');
    button('Start · '+(size?2:3)+'+ players',()=>act('start')).disabled=players.length<(size?2:3)
   }else if(size){
    const turn=s.seats[s.turn];
    info.textContent=s.phase==='finished'?(s.winnerName??'Nobody')+' wins!':
     (s.seats[seat]?.alive?'':'Balloon popped! · ')+(seat===s.turn?'Your turn':turn.name+' to pull')+' · '+players.filter((p:any)=>p.alive).length+' left\n'+players.filter((p:any)=>p.alive).map((p:any)=>p.name).join(' · ');
    if(seat===s.turn){pull=button('Pull lever',()=>act('pull'));pull.disabled=true}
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
   if(pull)pull.disabled=now<current.ready
  },
  chat(m:any){const line=document.createElement('div');line.textContent=m.name+' · '+m.text;chat.append(line);chat.scrollTop=chat.scrollHeight}
 }
}
