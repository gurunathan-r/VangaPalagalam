import * as T from 'three';

// Frame from the active chair's axes so every table size shares the same cuts.
export function tableShots(root){
 const eye=new T.Vector3(),target=new T.Vector3(),base=new T.Vector3(),forward=new T.Vector3(),side=new T.Vector3();
 const up=new T.Vector3(0,1,0);
 let event=null,age=0;
 function cue(e){
  if(['spin','turn','pulled','eliminated','winner','reset'].includes(e.type)){
   event=e;age=0
  }
 }
 function frame(camera,aspect,still){
  if(!event||still||event.type==='reset')return false;
  const {type,seat}=event;
  const anchor=root.getObjectByName('PlayerAnchor_'+seat);
  if(type==='spin'){
   const angle=age*.85;
   eye.set(1.18*Math.sin(angle),2.05,1.18*Math.cos(angle)).add(root.position);
   target.set(0,.94,0).add(root.position)
  }else{
   if(!anchor)return false;
   anchor.getWorldPosition(base);
   anchor.getWorldDirection(forward);forward.y=0;forward.normalize();
   side.crossVectors(forward,up);
   base.y=root.position.y;
   const place=(v,h,d,s)=>v.copy(base).addScaledVector(up,h).addScaledVector(forward,d).addScaledVector(side,s);
   const progress=T.MathUtils.smoothstep(age,0,1.2);
   if(type==='pulled'&&age<.67){
    place(eye,1.45,.84,1.06-.25*progress);
    place(target,1.08,.39,.14)
   }else if(type==='eliminated'){
    const fall=T.MathUtils.smoothstep(age,0,1.6);
    place(eye,1.86+fall*.75,1.94,.9+fall*.38);
    place(target,1.42-fall*1.08,.03,0)
   }else if(type==='turn'){
    place(eye,1.85,1.54,.66-.2*progress);
    place(target,1.21,.18,0)
   }else{
    const win=type==='winner';
    place(eye,win?1.12:1.37,win?1.72:1.03,win ? .55*Math.cos(age) : .37-.24*progress);
    place(target,1.3,.06,0)
   }
  }
  if(aspect<1)eye.lerp(target,1-1/Math.max(.55,aspect));
  camera.position.copy(eye);camera.lookAt(target);return true
 }
 return {cue,frame,update(dt){age+=dt}}
}

// Stay between the central timer and the ring of chairs. Only public events
// choose the subject, so framing never hints at a secret word or vote target.
export function imposterShots(root){
 const base=new T.Vector3(),front=new T.Vector3(),side=new T.Vector3();
 const eye=new T.Vector3(),target=new T.Vector3(),up=new T.Vector3(0,1,0);
 let phase='waiting',subject=-1,age=0,roster=[],voted=[],reveal=-1;
 function apply(state){
  roster=state.seats.flatMap((s,i)=>s?[i]:[]);
  if(phase!==state.phase){
   phase=state.phase;subject=-1;age=0;voted=[];
   reveal=state.result?.imposter??-1
  }
  if(phase==='vote'){
   const voter=state.voted.find(i=>!voted.includes(i));
   if(voter!==undefined){subject=voter;age=0}
   voted=state.voted
  }
 }
 function frame(camera,aspect,still,local){
  const finale=phase==='reveal';
  const focus=finale?reveal:subject;
  const featured=roster.includes(focus)&&(finale?age>=.9:age<2.6);
  const seat=featured?focus:local;
  const anchor=root.getObjectByName('PlayerAnchor_'+seat);
  if(!anchor)return false;
  anchor.getWorldPosition(base);anchor.getWorldDirection(front);
  front.y=0;front.normalize();side.crossVectors(front,up);
  const push=still?0:T.MathUtils.smoothstep(age,finale ? .9 : 0,finale?3.6:2.6);
  const close=featured||phase==='discuss'&&age<1.7;
  const distance=close?1.65-.34*push:1.96;
  eye.copy(base).addScaledVector(front,distance).addScaledVector(side,close ? .42-.35*push : .66);
  eye.y+=close?1.55:2.14;
  target.copy(base).addScaledVector(front,.12);
  target.y+=close?1.19:1.02;
  if(aspect>1.15&&globalThis.innerWidth>700)target.addScaledVector(side,.32);
  else target.y-=.23;
  camera.position.copy(eye);camera.lookAt(target);
  return true
 }
 return {apply,frame,talk(seat){if(phase==='discuss'){subject=seat;age=0}},update(dt){age+=dt}}
}
