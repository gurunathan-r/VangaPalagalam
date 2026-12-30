export const ludoAreas=[
 {size:101,x:-23,z:13,r:8.2,name:'Ludo West'},
 {size:102,x:23,z:13,r:8.2,name:'Ludo East'}
];
const quarter=[[1,6],[2,6],[3,6],[4,6],[5,6],[6,5],[6,4],[6,3],[6,2],[6,1],[6,0],[7,0],[8,0]];
const rotate=([x,z],count)=>{
 for(let i=0;i<count;i++)[x,z]=[14-z,x];
 return [x,z];
};
export const finish=56;
export function square(color,step){
 if(step>50)return rotate([step-50,7],color);
 return rotate(quarter[step%13],(color+Math.floor(step/13))%4);
}
const safe=new Set([0,8,13,21,26,34,39,47]);
export function createLudo(rollDie){
 const state={phase:'waiting',seats:Array(4).fill(null),turn:-1,die:0,legal:[],winner:-1,cue:null};
 let serial=0;
 const reset=()=>{
  Object.assign(state,{phase:'waiting',turn:-1,die:0,legal:[],winner:-1,cue:null});
  state.seats.forEach(s=>{if(s)s.tokens.fill(-1)});
 };
 const seatOf=id=>state.seats.findIndex(s=>s?.id===id);
 const cue=(type,detail)=>{state.cue={type,serial:++serial,...detail}};
 function next(extra=false){
  if(!extra)do{state.turn=(state.turn+1)%4}while(!state.seats[state.turn]);
  state.die=0;state.legal=[];state.phase='roll';
 }
 return {
  state,seatOf,publicState:()=>state,wordFor:()=>null,
  join(id,name){
   const index=state.seats.indexOf(null);
   if(state.phase!=='waiting'||index<0)return {error:'This Ludo table is busy or full.'};
   state.seats[index]={id,name,tokens:Array(4).fill(-1)};
  },
  leave(id){
   const index=seatOf(id);
   if(index<0)return;
   state.seats[index]=null;
   if(state.phase==='finished'||state.seats.filter(Boolean).length<2)reset();
   else if(state.turn===index)next();
  },
  start(){
   if(!['waiting','finished'].includes(state.phase)||state.seats.filter(Boolean).length<2)return {error:'Ludo needs at least two players.'};
   reset();next();
  },
  roll(id){
   if(state.phase!=='roll'||seatOf(id)!==state.turn)return {error:'Wait for your roll.'};
   const color=state.turn,die=rollDie();
   cue('roll',{die,color});
   state.die=die;
   state.legal=state.seats[color].tokens.flatMap((step,i)=>(step<0?die===6:step+die<=finish)?[i]:[]);
   state.phase=state.legal.length?'move':'pass';
  },
  move(id,token){
   if(state.phase!=='move'||seatOf(id)!==state.turn||!state.legal.includes(token))return {error:'Choose a legal token on your turn.'};
   const color=state.turn,player=state.seats[color],from=player.tokens[token];
   const to=from<0?0:from+state.die;
   player.tokens[token]=to;
   const cell=(color*13+to)%52;
   let captured=false;
   if(to<=50&&!safe.has(cell))state.seats.forEach((other,i)=>{
    if(i===color||!other)return;
    other.tokens.forEach((step,j)=>{
     if(step>=0&&step<=50&&(i*13+step)%52===cell){other.tokens[j]=-1;captured=true}
    });
   });
   cue('move',{color,token,from,to,captured});
   if(player.tokens.every(step=>step===finish)){
    state.phase='finished';state.winner=color;state.legal=[];
   }else next(state.die===6||captured||to===finish);
  },
  advance(){
   const player=state.seats[state.turn];
   if(state.phase==='move')this.move(player.id,state.legal[0]);
   else if(state.phase==='roll')this.roll(player.id);
   else if(state.phase==='pass')next(state.die===6);
  }
 };
}
