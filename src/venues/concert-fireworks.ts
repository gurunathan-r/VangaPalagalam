import * as T from 'three';
import {createFireworks} from './fireworks.js';

import {finaleSeconds} from './new-year.ts';

const interval=120,duration=15,fps=30,maxCatchup=15;

export function audioFirecrackers(stage:T.Group,onBurst:()=>void){
 const bursts=createFireworks(T,{max:2400,onBurst,flashRange:22});
 let tail=0,volley=0;
 stage.add(bursts.group);bursts.group.visible=false;
 return (dt:number,active:boolean,hit:boolean)=>{
  if(!active){
   if(tail>0){bursts.reset();bursts.group.visible=false;tail=0}
   return;
  }
  if(hit){
   const x=(volley%2===0?-1:1)*(7+volley%3);
   bursts.burstAt('crackle',x,3.9,-5.5,(volley++*.17)%1);
   tail=2.4;bursts.group.visible=true;
  }
  if(tail<=0)return;
  bursts.update(dt);
  tail=Math.max(0,tail-dt);
  if(tail===0){bursts.reset();bursts.group.visible=false}
 }
}

export function concertFireworks(stage:T.Group,onBurst:()=>void,beatOffset:(secondsAgo:number)=>number|null){
 let seed=0,cycle=-1,holiday=false,frame=0,history=0,audible=false;
 const show=createFireworks(T,{
  random:()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296},
  flightTime:(t:number)=>t+(beatOffset(history-t)??0),
  onBurst:()=>{if(audible)onBurst()}
 });
 stage.add(show.group);show.group.visible=false;
 let lastSwitch=0;
 return (elapsed:number,newYearAge:number|null=null,trackSwitch=0,switchAge=Infinity)=>{
  const celebrating=newYearAge!==null&&newYearAge>=0&&newYearAge<finaleSeconds;
  const switching=!celebrating&&trackSwitch>0&&switchAge>=0&&switchAge<6;
  if(switching){
   const target=Math.floor(switchAge*fps)+1;
   if(cycle!==-2||lastSwitch!==trackSwitch||target<frame){
    show.reset();show.group.visible=true;seed=trackSwitch>>>0;show.finale();
    lastSwitch=trackSwitch;cycle=-2;holiday=false;frame=0
   }
   audible=target-frame<=4;
   const limit=Math.min(target,frame+maxCatchup);
   while(frame<limit){history=switchAge-frame/fps;show.update(1/fps);frame++}
   return
  }
  const next=celebrating?0:Math.floor(elapsed/interval);
  const phase=celebrating?newYearAge!:elapsed-next*interval;
  if(!celebrating&&(next<1||phase>=duration)){
   if(show.group.visible){show.reset();show.group.visible=false}
   cycle=-1;return
  }
  const target=Math.floor(phase*fps)+1;
  if(next!==cycle||target<frame||celebrating!==holiday||(celebrating&&target-frame>10*fps)){
   show.reset();show.group.visible=true;show.start();
   cycle=next;holiday=celebrating;seed=cycle;
   // Rebuild only the volleys whose sparks could still be visible on late arrival.
   frame=celebrating?Math.max(0,Math.floor(phase/4)-2)*4*fps:0
  }
  // Fixed steps give late arrivals the current shells without replaying past bangs.
  const previous=frame;
  const limit=Math.min(target,frame+maxCatchup);
  while(frame<limit){
   history=phase-frame/fps;
   audible=target-previous<=4;
   if(celebrating){
    if(frame%(4*fps)===0){seed=frame+2027;show.finale()}
   }else{
    if(frame===8*fps&&cycle%15===0)show.finale();
    if(frame===12*fps)show.stop()
   }
   show.update(1/fps);frame++
  }
 }
}

// Use one particle pool for the whole skyline, even during simultaneous volleys.
export function manualFireworks(scene:T.Scene,stage:{x:number,z:number},sound:(distance:number)=>void){
 let seed=0,id=0,frame=0;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 let nearest=Infinity;
 const ear=new T.Vector3();
 const fx=createFireworks(T,{random,max:14000,onBurst:(x:number,z:number)=>{
  nearest=Math.min(nearest,Math.hypot(ear.x-x,ear.z-z))
 }});
 scene.add(fx.group);fx.group.visible=false;
 return (s:typeof import('../../shared/show.mjs').defaults,clock:number,world:string,listener:T.Vector3)=>{
  const age=clock-s.burst/1000;
  if(!s.burst||age<0||age>=s.duration+3||!(world==='street'||(s.citywide&&world==='hall'))){
   if(id){fx.reset();fx.group.visible=false;id=0}
   return false
  }
  const target=Math.floor(age*fps)+1;
  if(id!==s.burst||frame>target||target-frame>fps*6){
   id=s.burst;fx.reset();fx.group.visible=true;
   frame=Math.max(0,target-6*fps)
  }
  ear.copy(listener);nearest=Infinity;
  const audible=target-frame<=4;
  const limit=Math.min(target,frame+maxCatchup);
  while(frame<limit){
   seed=(id+frame*9973)>>>0;
   if(frame%15===0&&frame<s.duration*fps){
    const volley=frame/15;
    for(let i=0;i<(s.citywide?4:2);i++){
     const x=s.citywide?(i-1.5)*52+random()*26-13:stage.x+random()*36-18;
     const z=s.citywide?((volley+i)%3-1)*48+random()*18-9:stage.z-12-random()*12;
     fx.launch(s.shape==='mixed'?undefined:s.shape,{x,z,height:s.citywide?14:0})
    }
   }
   fx.update(1/fps);frame++
  }
  if(audible&&Number.isFinite(nearest))sound(nearest);
  return true
 }
}
