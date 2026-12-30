import * as T from 'three';
export function trainModel(gltf){
 const root=gltf.scene,rig=root.getObjectByName('TrainRig')||root;
 // Retract the internal partitions permanently. The source clip leaves a
 // panel in the passage on one of the two train exports.
 for(const name of ['GangwayDoor_A','GangwayDoor_B']){
  const panel=rig.getObjectByName(name);
  if(panel)panel.visible=false
 }
 const instructor=rig.getObjectByName('Instructor');
 if(instructor){instructor.position.x=10.95;instructor.position.z=-1}
 // Some source translation tracks overwrite Y and Z with the door's X.
 // Slide only along the coach, preserving the original height and side.
 const doors=[];
 rig.traverse(o=>{
  if(/^Door_Coach[AB]_R_-?\d+_[ab]$/.test(o.name))
   doors.push({node:o,x:o.position.x,delta:o.name.endsWith('_a')?-.68:.68})
 });
 const wheels=[];
 rig.traverse(o=>{if(o.name.startsWith('Wheelset_')&&!o.isMesh)wheels.push(o)});
 return (x,door)=>{
  rig.position.x=x;
  for(const w of wheels)w.rotation.z=-x/.38;
  for(const d of doors)d.node.position.x=d.x+d.delta*door
 }
}
export function board(root){
 const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
 const ctx=canvas.getContext('2d'),map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 root.traverse(o=>{if(o.material?.name==='ArrivalBoardScreen')o.material=new T.MeshBasicMaterial({map})});
 let last='';
 return (title,status)=>{
  if(last===title+status)return;
  last=title+status;
  ctx.fillStyle='#0b1019';ctx.fillRect(0,0,1024,256);
  ctx.textAlign='center';ctx.fillStyle='#7ee7bb';ctx.font='bold 60px monospace';ctx.fillText(title,512,82,990);
  ctx.fillStyle='#ffbd55';ctx.font='bold 84px monospace';ctx.fillText(status,512,202,990);map.needsUpdate=true
 }
}
