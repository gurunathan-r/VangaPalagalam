import assert from 'node:assert/strict';
import {createLudo,finish,ludoAreas,square} from '../shared/rail/ludo.mjs';
import {railService} from '../server/rail/service.mjs';
import {WORD_PAIRS} from '../server/rail/imposterRules.js';

assert(new Set(WORD_PAIRS.flat().map(w=>w.toLowerCase())).size>1000);
assert(WORD_PAIRS.every(([a,b])=>a.toLowerCase()!==b.toLowerCase()));
assert.equal(new Set(Array.from({length:51},(_,step)=>square(0,step).join(','))).size,51);

let die=6;
const game=createLudo(()=>die);
game.join('red','Red');assert(game.start().error);
game.join('green','Green');game.start();
assert(game.roll('green').error);
game.roll('red');assert.deepEqual(game.state.legal,[0,1,2,3]);
game.move('red',0);assert.equal(game.state.seats[0].tokens[0],0);
assert.equal(game.state.turn,0);
game.state.seats[0].tokens[0]=13;
game.state.seats[1].tokens[0]=2;
die=2;game.roll('red');game.move('red',0);
assert.equal(game.state.seats[1].tokens[0],-1);
assert.equal(game.state.cue.captured,true);
game.state.seats[0].tokens=[finish,finish,finish,finish-1];
game.roll('red');assert.equal(game.state.phase,'pass');
game.advance();assert.equal(game.state.turn,1);
die=1;game.roll('green');game.advance();game.roll('red');game.move('red',3);
assert.equal(game.state.phase,'finished');assert.equal(game.state.winner,0);
game.start();assert.deepEqual(game.state.seats[0].tokens,[-1,-1,-1,-1]);
game.leave('red');assert.equal(game.state.phase,'waiting');

let now=3000;
const residents=new Map(),latest=new Map();
const service=railService(residents,(socket,type,data)=>{
 if(type==='game')latest.set(socket+':'+data.size,structuredClone(data));
},s=>s,()=>now);
const groups=ludoAreas.map((area,index)=>Array.from({length:index?4:2},(_,i)=>{
 const id=area.size+'-'+i;
 const p={id,nick:id,x:area.x,z:area.z+9,space:'hall'};
 residents.set(id,{socket:id,p});return p;
}));
const request=(p,area,action,extra={})=>service.request(p,{size:area.size,action,...extra});
ludoAreas.forEach((area,i)=>{
 groups[i].forEach(p=>{request(p,area,'join');assert.equal(p.game,area.size)});
 request(groups[i][0],area,'start');
 assert.equal(latest.get(groups[i][0].id+':'+area.size).state.seats.filter(Boolean).length,i?4:2);
});
assert.equal(latest.get(groups[0][0].id+':'+ludoAreas[1].size).seat,-1);
for(let i=0;i<5000;i++){
 now+=31000;service.tick();
 if(ludoAreas.every((area,j)=>latest.get(groups[j][0].id+':'+area.size).state.phase==='finished'))break;
}
ludoAreas.forEach((area,i)=>{
 const {state}=latest.get(groups[i][0].id+':'+area.size);
 assert.equal(state.phase,'finished');
 assert(state.seats[state.winner].tokens.every(step=>step===finish));
});
console.log('Both Ludo tables completed simultaneous multiplayer rounds (2 and 4 players). Dice, captures, exact finishes, and disconnect reset passed.');
console.log('Unique Imposter prompts:',new Set(WORD_PAIRS.flat().map(w=>w.toLowerCase())).size);
