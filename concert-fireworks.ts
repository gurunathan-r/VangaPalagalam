import * as T from 'three';
import {createFireworks} from './fireworks.js';

import {finaleSeconds} from './new-year.ts';

const interval=120,duration=15,fps=30;

export function concertFireworks(stage:T.Group,onBurst:()=>void,beatOffset:(secondsAgo:number)=>number|null){
 let seed=0,cycle=-1,holiday=false,frame=0,history=0,audible=false;
 const show=createFireworks(T,{
  random:()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296},
  flightTime:(t:number)=>t+(beatOffset(history-t)??0),
  onBurst:()=>{if(audible)onBurst()}
 });
 stage.add(show.group);show.group.visible=false;
 return (elapsed:number,newYearAge:number|null=null)=>{
  const celebrating=newYearAge!==null&&newYearAge>=0&&newYearAge<finaleSeconds;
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
  while(frame<target){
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
