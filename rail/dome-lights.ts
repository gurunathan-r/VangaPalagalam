import * as T from 'three';

export function domeLights(tunnel:T.Group){
 // First summit of Tunnel_static_3 in the tunnel model's local coordinates.
 const rig=new T.Group();rig.position.set(40,51,6);tunnel.add(rig);
 const rim=new T.MeshBasicMaterial({color:0xb4fffa,toneMapped:false});
 const beacon=new T.Mesh(new T.CylinderGeometry(.85,1.55,1.7,12),rim);
 rig.add(beacon);
 const core=new T.CylinderGeometry(.085,.13,1,6);
 const haze=new T.CylinderGeometry(.95,.24,1,8);
 core.translate(0,.5,0);haze.translate(0,.5,0);
 const fan=Array.from({length:9},(_,i)=>{
  const beam=new T.Group(),color=[0x15fff4,0xba5aff,0xff499c,0xffc542][i%4];
  beam.add(new T.Mesh(core,new T.MeshBasicMaterial({color,toneMapped:false})),
   new T.Mesh(haze,new T.MeshBasicMaterial({color,transparent:true,opacity:.14,depthWrite:false})));
  beam.scale.y=54-Math.abs(i-4)*4;
  rig.add(beam);return beam
 });
 return (time:number,enabled:boolean,reduced:boolean)=>{
  rig.visible=enabled;if(!enabled)return;
  const t=reduced?0:time% (Math.PI*20);
  rig.rotation.y=.45*Math.sin(t*.4);
  fan.forEach((beam,i)=>{
   beam.rotation.x=(i-4)*(.23+.065*Math.sin(t*1.2))+.13*Math.sin(t*.8);
   beam.rotation.z=.21*Math.sin(t+i*.65)
  })
 }
}
