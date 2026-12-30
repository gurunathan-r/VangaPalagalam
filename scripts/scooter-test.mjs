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
console.log('Scooter seat limit, motion, location, horn, exit and disconnect checks passed')
