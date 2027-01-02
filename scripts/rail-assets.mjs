import assert from 'node:assert/strict';
import {railFloor,railBlocked,trainBody,insideTrain} from '../shared/rail/geometry.mjs';
import {canBoard,timetable,exterior,portal,tunnelLength,cycle} from '../shared/rail/route.mjs';
import {readFileSync} from 'node:fs';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {ludoView} from '../src/rail/ludo.ts';
import {createImposterAnimator} from '../src/rail/imposterAnimator.js';
import {trainModel} from '../src/rail/station.js';
import * as T from 'three';
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1});
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},beginPath(){},arc(){},fill(){}})})};
const load=name=>new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('public/models/rail/'+name+'.glb')).buffer,'');
const player=await load('player');
for(const size of [4,7,10]){
 const model=await load('imposter_room');
 const anim=createImposterAnimator(model,size);
 for(let i=0;i<size;i++)anim.addPlayer(i,{scene:player.scene.clone(),animations:player.animations});
 for(const phase of ['discuss','vote','reveal','waiting']){
  anim.apply({state:{phase,seats:Array(size).fill({name:'player'}),voted:[1],result:{imposter:0,name:'player'}}});
  anim.update(.1);
 }
}
const ludo=await load('ludo-arena');
const view=ludoView(ludo.scene);
const camera=new T.PerspectiveCamera();
const seats=[{tokens:[0,-1,-1,-1]},null,null,null];
view.apply({state:{seats,phase:'move',cue:{type:'roll',serial:1,die:6}}});
view.update(.1);assert(view.frame(camera,1.6,false));
const diceShot=camera.position.clone();
seats[0].tokens[0]=4;
view.apply({state:{seats,phase:'roll',cue:{type:'move',serial:2,color:0,token:0,from:0,to:4}}});
view.update(.5);assert(view.frame(camera,1.6,false));
assert(camera.position.distanceTo(diceShot)>1);
assert(ludo.scene.getObjectByName('Token_0_0').position.length()>.1);
assert(view.frame(camera,1.6,true));assert(camera.position.y>10);
console.log('Ludo token animation, dice and move camera cuts, and reduced motion passed');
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
