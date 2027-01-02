import * as T from 'three';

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
