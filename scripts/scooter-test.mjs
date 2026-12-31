import assert from 'node:assert/strict';
import {scooters} from '../server/scooter.mjs';
const players=new Map(),messages=[];
function add(id,x=0,space='street'){
 const p={id,x,z:0,yaw:0,space};players.set(id,{p,socket:id});return p
}
const fleet=scooters(players,(id,type)=>messages.push({id,type}));
const driver=add('driver'),rear=add('rear'),third=add('third'),indoors=add('indoors',0,'club');
const request=(p,action)=>fleet.request(p,{action,driver:'driver',yaw:0},5000);
request(indoors,'spawn');assert(!indoors.driver);
request(driver,'spawn');assert.equal(driver.driver,driver.id);
driver.kph=30;request(rear,'join');assert(!rear.driver);
driver.kph=0;rear.x=5;request(rear,'join');assert(!rear.driver);
rear.x=1;request(rear,'join');request(third,'join');assert(!third.driver);
assert.equal(driver.passenger,rear.id);
driver.yaw=Math.PI/2;driver.x=10;fleet.follow(rear);assert.equal(rear.x,9.55);
request(driver,'horn');request(driver,'horn');
assert.equal(messages.filter(m=>m.type==='horn').length,3);
request(rear,'leave');assert(!rear.driver&&!driver.passenger&&driver.driver);
request(rear,'join');fleet.leave(driver);assert(!rear.driver&&!driver.driver);
const parked=()=>fleet.snapshot().find(vehicle=>vehicle.owner===driver.id);
assert.equal(parked().driver,null);
assert.equal(parked().x,10);
driver.x=12;
assert.equal(parked().x,10);
const lock=(p,locked)=>fleet.request(p,{action:'lock',locked},5500);
const board=p=>fleet.request(p,{action:'join',owner:driver.id},5500);
lock(rear,true);assert.equal(parked().locked,false);
lock(driver,true);board(rear);assert.equal(rear.driver,undefined);
board(driver);assert.equal(driver.driver,driver.id);
assert.equal(driver.x,10);
fleet.leave(driver);
lock(driver,false);board(rear);assert.equal(parked().driver,rear.id);
fleet.disconnect(rear);assert.equal(parked().driver,null);
driver.x=20;
fleet.request(driver,{action:'spawn',yaw:1},8000);
assert.equal(fleet.snapshot().length,1);
assert.equal(parked().x,20);
assert.equal(parked().driver,driver.id);
fleet.disconnect(driver);
assert.equal(fleet.snapshot().length,0);
console.log('Scooter seats, movement, parking, owner locks, replacement, and disconnect checks passed')
