import assert from 'node:assert/strict';
import {railFloor,railBlocked,trainBody,insideTrain} from '../server/rail/geometry.mjs';
import {canBoard,timetable,exterior,portal,tunnelLength,cycle} from '../server/rail/route.mjs';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {createTableAnimator} from '../rail/tableAnimator.js';
import {createImposterAnimator} from '../rail/imposterAnimator.js';
import {trainModel} from '../rail/station.js';
import * as T from 'three';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
const load=name=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/models/rail/'+name+'.glb')).buffer,'');
const player=await load('player');
for(const size of [2,4,8,10,0]){
 const model=await load(size?'table_'+size:'imposter_room');
 const anim=size?createTableAnimator(model):createImposterAnimator(model);
 console.log(size,new T.Box3().setFromObject(model.scene).getSize(new T.Vector3()).toArray());
 for(let i=0;i<(size||10);i++)anim.addPlayer(i,{scene:player.scene.clone(),animations:player.animations});
 if(size)anim.handle([{type:'spin'},{type:'turn',seat:0},{type:'pulled',seat:0,chamber:1},{type:'eliminated',seat:0},{type:'winner',seat:1},{type:'reset'}]);
 else for(const phase of ['discuss','vote','reveal','waiting']){anim.apply({state:{phase,seats:Array(10).fill({name:'player'}),voted:[1],result:{imposter:0,name:'player'}}});anim.update(.1)}
 for(let i=0;i<100;i++)anim.update(.1)
}
for(const name of ['train','train_station','arena','tunnel','station_board','track_straight']){
 const model=await load(name);
 if(name.startsWith('train')){
  const update=trainModel(model);
  for(const door of ['GangwayDoor_A','GangwayDoor_B'])assert.equal(model.scene.getObjectByName(door).visible,false);
  assert(Math.abs(model.scene.getObjectByName('Instructor').position.z)>.7);
  for(const phase of [0,.5,1,.5,0]){
   update(0,phase);
   const box=new T.Box3().setFromObject(model.scene,true);
   assert(box.min.y> -1&&box.max.y<7&&box.max.z-box.min.z<3.6)
  }
 }
 if(name==='arena'){
  model.scene.updateMatrixWorld(true);
  for(const z of [-17.8,-16,-13.8])for(let x=-12;x<-4;x+=.05){
   const ray=new T.Raycaster(new T.Vector3(x,3,z),new T.Vector3(0,-1,0));
   const ground=ray.intersectObject(model.scene).find(h=>['stone','arena_floor'].includes(h.object.material.name));
   assert(Math.abs(ground.point.y-railFloor(x,z))<.025,'ramp height '+x+' '+z);
   assert(!railBlocked(x,z,x-.4,z)&&!railBlocked(x,z,x+.4,z))
  }
 }
 console.log(name,new T.Box3().setFromObject(model.scene).getSize(new T.Vector3()).toArray())
}

assert(railBlocked(-10,-13.5,-10,-13.7));
assert(!railBlocked(-5,-13.5,-5,-13.7));
assert(canBoard('street',-64,34.66)&&canBoard('hall',-24,-17.95));
assert(!canBoard('hall',-10,-16));
for(let i=0;i<945;i++){
 const t=timetable(i/10);
 assert(!insideTrain(trainBody('street',t),-64,34.2));
 assert(!insideTrain(trainBody('hall',t),-24,-17.95))
}
assert(!insideTrain(trainBody('street',timetable(60)),-64,36.7));
assert(insideTrain(trainBody('street',timetable(5)),-64,36.7));
console.log('Ramp, boarding, train clearance and door bounds passed');

// The same handoff must cover the entire carriage on the return trip.
let lastWorld='street',switches=0;
for(let i=0;i<=Math.round(cycle*100);i++){
 const t=timetable(i/100),world=exterior(t.x);
 if(t.open)assert.equal(world,t.origin);
 if(world!==lastWorld){
  assert(t.x-18>portal&&t.x+18<portal+tunnelLength);
  lastWorld=world;switches++
 }
}
assert.equal(switches,2);
console.log('Both gangways clear and both scene switches inside the tunnel');
