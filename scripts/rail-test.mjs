import assert from 'node:assert/strict';
import {railService} from '../server/rail/service.mjs';
import {games,platform,timetable,benches,inCar} from '../server/rail/route.mjs';
let now=2000;
const residents=new Map();
const players=Array.from({length:10},(_,i)=>{
 const p={id:String(i),nick:'Rider'+i,admin:i===0,style:{body:i%2,outfit:i%5},space:'street',x:0,z:0};
 residents.set(p.id,{p,socket:[]});return p
});
const service=railService(residents,(socket,type,data)=>socket.push(structuredClone({type,data})),s=>s,()=>now);
const act=(p,action,size,extra)=>service.request(p,{action,size,...extra});
const last=(p,type='game')=>residents.get(p.id).socket.findLast(m=>m.type===type)?.data;
const advance=ms=>{now+=ms;service.tick()};
for(const p of players){
 act(p,'board');assert.equal(p.space,'street');
 Object.assign(p,platform.street);act(p,'board');assert.equal(p.space,'ride')
}
assert.equal(new Set(players.map(p=>p.x)).size,10);
const [a,b]=players;
for(const p of [a,b])service.walk(p,{x:benches[0].x,z:0});
act(a,'sit',undefined,{seat:0});act(b,'sit',undefined,{seat:0});
assert.equal(a.trainSeat,0);assert.equal(b.trainSeat,undefined);
service.walk(a,{x:9,z:0});assert.equal(a.x,benches[0].x);
service.walk(b,{x:90,z:9});assert.equal(b.x,benches[0].x);
for(const bench of benches){assert(!inCar(bench.x,bench.z));assert(inCar(bench.x,0))}
for(let x=-14;x<=12;x+=.1)assert(inCar(x,0));
advance(32000);
act(a,'exit');assert.equal(a.space,'ride');
advance(14000);
assert.equal(a.trainSeat,0);assert.equal(a.space,'ride');assert.equal(last(a,'train-arrival').origin,'hall');
act(a,'exit');assert.equal(a.space,'ride');
advance(1500);
act(a,'stand');assert.equal(a.trainSeat,undefined);
act(b,'sit',undefined,{seat:0});assert.equal(b.trainSeat,0);
for(const p of players){
 assert.equal(p.space,'ride');act(p,'exit');assert.equal(p.space,'hall');assert.equal(p.trainSeat,undefined)
}
for(const {size,x,z,r} of games){
 const seats=players.slice(0,size||3);
 for(const p of seats){
  Object.assign(p,{x,z:z+r+1});
  act(p,'join',size);assert.equal(p.game,size);
 }
 const visible=last(seats[0]).state.seats;
 seats.forEach((p,i)=>{
  assert.deepEqual(visible[i].style,p.style);
  assert.equal(visible[i].admin,p.admin)
 });
 act(seats[0],'start',size);
 if(size){
  let state=last(seats[0]).state;
  assert.equal(state.phase,'playing');
  if(size===2){
   const late=players[9];
   late.space='ride';act(late,'exit');
   const snapshot=residents.get(late.id).socket.findLast(m=>m.type==='game'&&m.data.size===size).data;
   assert(snapshot.snapshot);assert.equal(snapshot.state.turn,0);assert.equal(snapshot.seat,-1);
   assert(!('loaded' in snapshot.state))
  }
  advance(2000);act(seats[1],'pull',size);assert.equal(last(seats[1],'notice'),'not your turn');
  act(seats[0],'pull',size);
  for(let i=0;i<60&&last(seats[0]).state.phase==='playing';i++)advance(21000);
  state=last(seats[0]).state;
  assert.equal(state.phase,'finished');assert.equal(state.seats.filter(s=>s?.alive).length,1);
  advance(8000);assert.equal(last(seats[0]).state.phase,'waiting')
 }else{
  assert.equal(new Set(seats.map(p=>last(p).word)).size,2);
  assert.equal(last(players[9]).word,null);
  assert(!('votes' in last(seats[0]).state));
  act(seats[0],'say',0,{text:'clue'});assert.equal(last(seats[1],'discussion').text,'clue');assert(!last(players[9],'discussion'));
  advance(120000);assert.equal(last(seats[1]).state.phase,'vote');
  assert.equal(last(seats[1]).end-last(seats[1]).time,30000);
  seats.forEach((p,i)=>act(p,'vote',0,{seat:(i+1)%3}));
  assert.equal(last(seats[0]).state.result.caught,false);
  advance(12000);assert.equal(last(seats[0]).state.phase,'waiting');
  act(seats[0],'start',0);service.leave(seats[1]);
  assert(['waiting','reveal'].includes(last(seats[0]).state.phase))
 }
 seats.forEach(p=>service.leave(p))
}
while(!timetable(now/1000).open||timetable(now/1000).origin!=='hall')advance(1000);
for(const p of players){Object.assign(p,platform.hall);act(p,'board');assert.equal(p.space,'ride')}
advance(48000);
while(!timetable(now/1000).open||timetable(now/1000).origin!=='street')advance(1000);
for(const p of players){assert.equal(p.space,'ride');act(p,'exit');assert.equal(p.space,'street')}
console.log('10 riders, all table sizes, private words/chat, votes, idle turns, disconnect and return passed');
