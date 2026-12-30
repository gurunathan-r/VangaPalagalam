import * as T from 'three';
import {dress,initial,pose,releaseAvatar} from '../avatar';

export function seatedResident(person:any,lever?:T.Object3D){
 const scene=new T.Group();
 dress(scene,{...initial,...person.style},person.admin===true);
 const data=scene.userData;
 data.seatHeight=.47;data.tableLever=lever;
 let age=0,clock=0;
 function play(name:string){data.tablePose=name;age=0}
 function update(dt:number){
  age+=dt;clock+=dt;data.tableAge=age;
  pose(scene,'Sit',clock,0,dt)
 }
 play('SitIdle');update(0);
 return {scene,play,update,dispose:()=>releaseAvatar(scene)}
}
