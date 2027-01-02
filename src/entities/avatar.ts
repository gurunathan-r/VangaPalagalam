import {compaBottle} from './compa';
import {phoneModel} from './phone-model';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const wardrobes=[
 {outfit:['tshirt_jeans','formal_suit','hoodie_joggers','kurta_pyjama','shirt_shorts'],hair:['crew_cut','side_part','spiky','mohawk','man_bun'],footwear:['sneaker','oxford','boot','loafer','sandal'],glasses:['none','rectangle','thick_square','aviator','round','sport_shades']},
 {outfit:['aline_dress','evening_gown','office_wear','top_jeans','kurti_leggings'],hair:['long_straight','bob','ponytail','top_bun','pigtails'],footwear:['flat','heel','boot','sneaker','sandal'],glasses:['none','cat_eye','round_gold','oversized_shades','slim_oval','hexagon']}
];
export const options={
 body:['Boy','Girl'],head:['Oval','Round','Square','Long','Diamond'],...wardrobes[0],
 skin:['#be805c','#edc19d','#9b6044','#744834','#dba57f'],shirt:['#147865','#d56d4d','#426ead','#dbad45','#835987'],pants:['#263f53','#735941','#54674c','#66556e','#959799'],shoes:['#fff0cc','#383b40','#ab523a','#397870','#5365a8']
};
export type Style=Record<keyof typeof options,number>;
export const initial:Style={body:0,head:0,outfit:0,footwear:0,glasses:0,hair:0,skin:0,shirt:0,pants:0,shoes:0};
export function styleLabels(key:keyof Style,body:number){
 const values=(wardrobes[body] as Record<string,string[]>)[key]||options[key];
 return values.map(v=>v.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()))
}
const loader=new GLTFLoader();
const models=await Promise.all(['male','female','admin'].map(sex=>{
 const path='/models/residents/'+sex+'.glb';
 return loader.loadAsync(window.LINDEN?.files[path]||path)
}));
const moves:Record<string,string>={
 Stand:'idle',Wave:'wave',Dance:'dance_bounce',Clap:'clap',Point:'point',Salute:'salute',Cheer:'cheer',
 Shuffle:'dance_side_step','Kuthu step':'dance_bounce','Disco point':'dance_disco','Running man':'sprint',
 'Bhangra bounce':'dance_raise_roof',Twist:'dance_twist',Charleston:'dance_jacks',Robot:'dance_robot',
 'Heel tap':'dance_side_step','Arm wave':'dance_wave_arms',Floss:'dance_floss',Spin:'dance_spin',
 Bow:'bow',Shrug:'shrug',Facepalm:'facepalm'
};
export function releaseAvatar(group:T.Group){
 group.userData.mixer?.stopAllAction();
 group.userData.mixer?.uncacheRoot(group);
 group.userData.skeleton?.dispose();
 group.traverse(o=>{
  if(o instanceof T.Sprite)o.material.dispose();
  if(o instanceof T.Mesh&&!o.userData.sharedBottle&&!o.userData.sharedPhone){
   if(!(o instanceof T.SkinnedMesh))o.geometry.dispose();
   o.material.dispose()
  }
 });
 group.clear()
}
let steamMap:T.CanvasTexture|undefined;
function coffeeSteam(mug:T.Object3D){
 if(!steamMap){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d')!,g=ctx.createRadialGradient(32,32,0,32,32,32);
  g.addColorStop(0,'#fff');g.addColorStop(1,'#ffffff00');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);steamMap=new T.CanvasTexture(c)
 }
 return Array.from({length:6},()=>{
  const wisp=new T.Sprite(new T.SpriteMaterial({map:steamMap,transparent:true,depthWrite:false}));
  mug.add(wisp);return wisp
 })
}
export function dress(group:T.Group,s:Style,admin=false){
 if(admin)s=initial;
 const old=group.userData.joints;
 const bat=old?.grip.visible??false,popcorn=old?.popcorn.visible??false;
 releaseAvatar(group);
 const model=models[admin?2:s.body],wardrobe=wardrobes[s.body];
 const selected=new Set(['body','outfit_'+wardrobe.outfit[s.outfit],'shoes_'+wardrobe.footwear[s.footwear],
  'hair_'+wardrobe.hair[s.hair],'glasses_'+wardrobe.glasses[s.glasses]]);
 const root=model.scene.getObjectByName('hips')!.clone(true);group.add(root);
 const bone=(name:string)=>root.getObjectByName(name) as T.Bone;
 const source=(model.scene.getObjectByName(admin?'admin_body_2':'body_2') as T.SkinnedMesh);
 const skeleton=new T.Skeleton(source.skeleton.bones.map(b=>bone(b.name)),source.skeleton.boneInverses);
 const skin=(source.material as T.MeshStandardMaterial).color;
 for(const original of model.scene.children){
  if(!(original instanceof T.SkinnedMesh)||!admin&&!selected.has(original.name.replace(/_\d+$/,'')))continue;
  // The admin GLB includes the complete unclothed base under the jacket and pants.
  if(admin&&/^admin_body_(0|1|6|7|8|11|12|13)$/.test(original.name))continue;
  // Prevent skin showing through the full sleeves, torso and joggers.
  if(!admin&&s.body===0&&s.outfit===2&&/^body_(0|1|7|8|12|13)$/.test(original.name))continue;
  // The office jacket fully covers these base meshes. Keep the neck and hands.
  if(!admin&&s.body===1&&wardrobe.outfit[s.outfit]==='office_wear'&&/^body_(1|7|8|12|13)$/.test(original.name))continue;
  const mesh=original.clone(false);
  const material=mesh.material=original.material.clone();
  // Clip covered skin in bind space, so the cut follows the leg through each stride.
  if((s.body===1||s.outfit===2)&&(mesh.name==='body_6'||mesh.name==='body_11')){
   const hem=s.body===0?.115:[.5225,.076,.494,.095,.095][s.outfit]+.018;
   material.onBeforeCompile=(shader:T.WebGLProgramParametersWithUniforms)=>{
    shader.vertexShader='varying float legHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlegHeight=position.y;');
    shader.fragmentShader='varying float legHeight;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(legHeight>'+hem.toFixed(4)+') discard;')
   };
   material.customProgramCacheKey=()=>'leg-hem-'+hem
  }
  if(!admin&&material.color.equals(skin))material.color.set(options.skin[s.skin]);
  else if(mesh.name.startsWith('outfit_')){
   mesh.geometry.computeBoundingBox();
   const bounds=mesh.geometry.boundingBox!;
   material.color.lerp(new T.Color(bounds.max.y<1.05?options.pants[s.pants]:options.shirt[s.shirt]),.33)
  }else if(mesh.name.startsWith('shoes_'))material.color.lerp(new T.Color(options.shoes[s.shoes]),.32);
  mesh.bind(skeleton,original.bindMatrix);mesh.frustumCulled=false;group.add(mesh)
 }
 const head=bone('head');
 const shape=[[1,1],[1.08,.95],[1.09,1],[.95,1.1],[.91,1.03]][s.head];
 head.scale.set(shape[0],shape[1],1);
 // Keep the lip line attached to the head through emotes and head scaling.
 const mouth=new T.Mesh(new T.SphereGeometry(1,16,10),new T.MeshBasicMaterial({color:0x431e20}));
 mouth.name='mouth';
 const face=s.body===1 ? .95 : 1;
 mouth.userData.faceScale=face;
 mouth.position.set(0,.039*face,.092*face);
 mouth.scale.set(.025*face,.0035*face,.003);
 head.add(mouth);
 const rig:Record<string,T.Object3D>={mouth,right:bone('upperarm_R'),left:bone('upperarm_L'),handR:bone('hand_R'),handL:bone('hand_L'),foreL:bone('forearm_L'),foreR:bone('forearm_R'),chest:bone('chest'),head};
 const handset=new T.Group();handset.position.set(.008,.029,.026);
 handset.rotation.set(.35,Math.PI,0);handset.visible=false;
 rig.handL.add(handset);rig.handset=handset;
 const screenGlow=new T.Mesh(new T.PlaneGeometry(.067,.143),new T.MeshBasicMaterial({
  color:0x9bd9ff,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending
 }));
 screenGlow.position.set(0,-.001,.005);
 handset.add(screenGlow);rig.phoneScreenGlow=screenGlow;
 if(group.userData.localPlayer){
  const light=new T.PointLight(0xa9ddff,0,.9);
  light.position.set(0,.05,.07);handset.add(light);rig.phoneLight=light
 }
 group.userData.joints=rig;group.userData.skeleton=skeleton;
 group.userData.mixer=new T.AnimationMixer(group);
 group.userData.clips=Object.fromEntries(model.animations.map(c=>[c.name,c]));
 group.userData.activeClip='';group.userData.overrides=[];
 const box=(x:number,y:number,z:number)=>new T.BoxGeometry(x,y,z);
 const ball=(r:number)=>new T.SphereGeometry(r,12,8);
 function part(geo:T.BufferGeometry,color:string,x:number,y:number,z:number){
  const m=new T.Mesh(geo,new T.MeshStandardMaterial({color}));m.position.set(x,y,z);return m
 }
 const grip=new T.Group();grip.position.set(0,0,.02);grip.rotation.x=Math.PI/2.8;rig.handR.add(grip);rig.grip=grip;
 grip.add(part(new T.CylinderGeometry(.025,.033,.22,10),'#503829',0,.07,0));
 grip.add(part(new T.CylinderGeometry(.066,.032,.50,12),'#bc834a',0,.43,0));
 const tub=new T.Group();tub.position.set(0,-.06,.04);rig.handR.add(tub);rig.popcorn=tub;
 tub.add(part(new T.CylinderGeometry(.117,.08,.2,10),'#be3842',0,.06,0));
 tub.add(part(new T.CylinderGeometry(.12,.115,.028,10),'#fff0cd',0,.15,0));
 for(let i=0;i<7;i++)tub.add(part(ball(.046),'#ffe4a0',.076*Math.sin(i),.18+.018*Math.cos(i*2),.076*Math.cos(i)));
 const kernel=part(ball(.027),'#ffe7a1',0,-.045,.035);rig.handL.add(kernel);rig.kernel=kernel;kernel.visible=false;
 const servings=[
  part(new T.CylinderGeometry(.055,.055,.24,10),'#d99545',0,0,.05),
  part(box(.18,.07,.17),'#dfb76c',0,0,.05),
  part(box(.14,.12,.14),'#aa723f',0,0,.05),
  part(new T.CylinderGeometry(.073,.058,.13,24),'#f6e4bf',-.074,0,.055),
  part(new T.CylinderGeometry(.06,.05,.18,12),'#b8cf69',0,0,.05),
  compaBottle()
 ];
 const mug=servings[3];
 group.userData.steam=coffeeSteam(mug);
 mug.add(part(new T.CylinderGeometry(.065,.065,.005,24),'#522614',0,.065,0));
 mug.add(part(new T.CylinderGeometry(.071,.069,.022,24),'#218079',0,.028,0));
 mug.add(part(new T.TorusGeometry(.036,.009,8,20),'#f6e4bf',.074,0,0));
 servings[5].position.set(0,-.09,.025);
 servings[0].rotation.z=Math.PI/2;
 for(const serving of servings){rig.handL.add(serving);serving.visible=false}
 group.userData.servings=servings;
 grip.visible=bat;tub.visible=popcorn;
 pose(group,"Stand",0,0,0)
}
export function tumble(group:T.Group,backwards=false){
 if(group.userData.fall&&!backwards)return;
 group.userData.fall={age:0,backwards}
}
const _reachDir=new T.Vector3(),_reachPole=new T.Vector3(),_reachElbow=new T.Vector3();
const _reachNorm=new T.Vector3(),_reachVec=new T.Vector3(),_reachInv=new T.Quaternion(),_reachTilt=new T.Quaternion();
const _xAxis=new T.Vector3(1,0,0);
const _phonePocket=new T.Vector3(),_phoneLift=new T.Vector3();
const _phoneBase=[new T.Quaternion(),new T.Quaternion(),new T.Quaternion()];
const _target=new T.Vector3(),_temp=new T.Vector3(),_rim=new T.Vector3();
export function pose(group:T.Group,action:string,t:number,velocity=0,dt=1/60,airborne=false){
 const data=group.userData,rig=data.joints;
 if(data.scooter){action="Sit";airborne=false}
 const level=data.speechLevel??0;
 const open=data.mouthOpen=T.MathUtils.lerp(data.mouthOpen??0,level,1-Math.exp(-dt*(level>(data.mouthOpen??0)?30:16)));
 const face=rig.mouth.userData.faceScale;
 rig.mouth.scale.set((.025-.005*open)*face,(.0035+.0125*open)*face,.003);
 rig.mouth.position.y=(.039-.005*open)*face;
 const fall=data.fall;
 const canHoldPhone=!fall&&!airborne&&data.space!=='paintball';
 const takingPhone=data.phoneOpen===true&&canHoldPhone;
 const phoneProgress=data.phoneProgress=canHoldPhone
  ?T.MathUtils.clamp((data.phoneProgress??0)+dt*(takingPhone?1/.58:-1/.48),0,1)
  :0;
 const screenAmount=T.MathUtils.smoothstep(phoneProgress,.57,1);
 rig.handset.visible=phoneProgress>.22&&rig.handset.userData.ready===true;
 const glowMaterial=rig.phoneScreenGlow.material as T.MeshBasicMaterial;
 glowMaterial.opacity=.25*screenAmount;
 if(rig.phoneLight)rig.phoneLight.intensity=.24*screenAmount;
 if(takingPhone&&!rig.handset.userData.loading){
  const handset=rig.handset;
  handset.userData.loading=true;
  void phoneModel().then(model=>{
   if(!model||group.userData.joints?.handset!==handset)return;
   const copy=model.clone(true);
   copy.traverse(object=>{object.userData.sharedPhone=true});
   handset.add(copy);handset.userData.ready=true
  })
 }
 let name=action==='Stand'&&velocity>.25?(velocity>5.7?'sprint':'walk'):moves[action]||'idle';
 if(airborne)name='jump';
 if(fall){
  fall.age+=dt;
  name=fall.age<.92?(fall.backwards?'fall_backward':'fall_forward'):(fall.backwards?'get_up_from_back':'get_up_from_front')
 }
 const clip=data.clips[name] as T.AnimationClip,mixer=data.mixer as T.AnimationMixer;
 const current=mixer.clipAction(clip);
 if(data.activeClip!==name){
  mixer.stopAllAction();current.reset().play();data.activeClip=name
 }
 // Re-evaluate the authored bones before layering seat and held-item poses.
 // Mixer bindings skip unchanged keys, so restore the unmodified previous pose first.
 const overrides:T.Object3D[]=data.overrides??[];
 for(const b of overrides)b.quaternion.copy(b.userData.animatedRotation);
 overrides.length=0;data.overrides=overrides;
 if(fall)current.time=clip.duration*(fall.age<.92?fall.age/.92:Math.min(.999,(fall.age-.92)/.93));
 current.timeScale=name==='jump'?clip.duration/.72:1;
 mixer.update(fall?0:dt);
 function overlay(b:T.Object3D){
  if(!overrides.includes(b)){(b.userData.animatedRotation??=new T.Quaternion()).copy(b.quaternion);overrides.push(b)}
  return b.rotation
 }
 group.position.y=data.floorY??0;
 if(fall){if(fall.age>=1.85)delete data.fall;return}
 if(airborne){const hips=group.getObjectByName('hips')!;group.position.y+= (data.clips.idle.tracks[0].values[1]-hips.position.y)}
 if(action==='Sit'){
  for(const side of ['L','R']){
   const thigh=overlay(group.getObjectByName('thigh_'+side)!);
   const riding=!!data.scooter;
   thigh.x=riding?-1.30:-Math.PI/2;
   if(riding)thigh.z=(side==='L'?1:-1)*(data.scooter==='driver'?.30:.5);
   overlay(group.getObjectByName('shin_'+side)!).x=riding?1.3:Math.PI/2
  }
  if(data.scooter)group.position.y+=data.scooter==='driver'?-.035:-.01;
  else group.position.y=(data.seatHeight??group.position.y+.45)-.86
 }
 if(action==='Laugh')overlay(group.getObjectByName('chest')!).x+=.12+.07*Math.sin(t*14);
 const now=performance.now(),mealAge=now-(data.mealAt??-Infinity),snackAge=now-(data.snackAt??-Infinity);
 const still=name==='idle'&&(action==='Stand'||action==='Sit')&&!airborne;
 if(still){
  const breath=Math.sin(t*1.8),shift=Math.sin(t*.74);
  overlay(rig.chest).x+=breath*.018;overlay(rig.chest).z+=shift*.024;
  overlay(rig.head).y+=.065*Math.sin(t*.61);
  for(const [arm,fore,wrist,side] of [[rig.left,rig.foreL,rig.handL,1],[rig.right,rig.foreR,rig.handR,-1]] as const){
   overlay(arm).set(-.035+side*shift*.044,side*.035,side*(-.29+.025*breath));
   overlay(fore).set(-.14-.035*breath,0,-side*.07);
   overlay(wrist).set(.055,side*.12,side*.04)
  }
 }
 const cafeDrink=data.meal===3||data.meal===4;
 const eating=mealAge>=0&&mealAge<(data.meal===3?1500:cafeDrink?3900:1300);
 const coffee=eating&&data.meal===3;
 const carrying=data.holdingCoffee===true&&!eating;
 const snacking=rig.popcorn.visible&&snackAge>=0&&snackAge<1300&&!eating;
 const hasBottle=data.holdingCompa===true||(eating&&data.meal===5);
 data.servings.forEach((m:T.Mesh,i:number)=>m.visible=i===5?hasBottle&&(!eating||data.meal===5):(eating&&i===data.meal)||(carrying&&i===3));
 const smooth=T.MathUtils.smoothstep;
 const sipAge=data.meal===4?mealAge%1300:mealAge;
 const raise=eating?smooth(sipAge,0,500)*(1-smooth(sipAge,850,1300)):0;
 const drinking=eating&&(cafeDrink||data.meal===5);
 const dip=snacking?smooth(snackAge,0,310)*(1-smooth(snackAge,330,710)):0;
 const bite=snacking?smooth(snackAge,330,710)*(1-smooth(snackAge,890,1300)):0;
 rig.kernel.visible=snacking&&snackAge>=295&&snackAge<755;
 // Aim both arm segments in chest space. The elbow bends outward while the hand reaches its target.
 function reach(upper:T.Object3D,fore:T.Object3D,hand:T.Object3D,target:T.Vector3,side:number,tilt:number){
  _reachDir.copy(target).sub(upper.position);
  const upperLen=fore.position.length(),lowerLen=hand.position.length();
  const length=T.MathUtils.clamp(_reachDir.length(),.03,upperLen+lowerLen-.001);_reachDir.normalize();
  _reachPole.set(side*.7,-1,-.2);_reachPole.addScaledVector(_reachDir,-_reachPole.dot(_reachDir)).normalize();
  const along=(upperLen**2-lowerLen**2+length**2)/(2*length);
  _reachElbow.copy(_reachDir).multiplyScalar(along).addScaledVector(_reachPole,Math.sqrt(Math.max(0,upperLen**2-along**2)));
  _reachNorm.copy(fore.position).normalize();
  _reachVec.copy(_reachElbow).normalize();
  overlay(upper);upper.quaternion.setFromUnitVectors(_reachNorm,_reachVec);
  _reachVec.copy(_reachDir).multiplyScalar(length).sub(_reachElbow).applyQuaternion(_reachInv.copy(upper.quaternion).invert()).normalize();
  _reachNorm.copy(hand.position).normalize();
  overlay(fore);fore.quaternion.setFromUnitVectors(_reachNorm,_reachVec);
  overlay(hand);hand.quaternion.copy(upper.quaternion).multiply(fore.quaternion).invert()
   .multiply(_reachTilt.setFromAxisAngle(_xAxis,tilt))
 }
 function holdPhone(){
  if(phoneProgress<=0)return;
  const lifted=T.MathUtils.smoothstep(phoneProgress,.23,1);
  const target=_phonePocket.set(.24,data.scooter?-.31:-.46,.035).lerp(_phoneLift.set(.13,-.045,.31),lifted);
  target.x+=Math.sin(lifted*Math.PI)*.075;
  const arm=[rig.left,rig.foreL,rig.handL];
  for(let i=0;i<3;i++)_phoneBase[i].copy(arm[i].quaternion);
  reach(rig.left,rig.foreL,rig.handL,target,1,0);
  const blend=T.MathUtils.smoothstep(phoneProgress,0,.23);
  arm.forEach((bone,i)=>bone.quaternion.slerp(_phoneBase[i],1-blend));
  rig.handset.rotation.set(T.MathUtils.lerp(.08,.35,lifted),Math.PI,T.MathUtils.lerp(-.28,.025,lifted));
  overlay(rig.head).x+=.21*screenAmount
 }
 if(data.scooter){
  const driver=data.scooter==='driver';
  const lean=Number(data.scooterLean)||0;
  overlay(rig.chest).z+=lean*.45;
  overlay(rig.head).z+=lean*.19;
  overlay(rig.chest).x+=driver ? .24 : .06;
  for(const side of [-1,1]){
   const target=_target.set(side*(driver ? .30 : .21),driver?1.07:1.03,driver ? .57 : .30);
   rig.chest.worldToLocal(group.localToWorld(target));
   if(side===1)reach(rig.left,rig.foreL,rig.handL,target,side,0);
   else reach(rig.right,rig.foreR,rig.handR,target,side,0)
  }
  const outside=lean>.09?1:lean<-.09?-1:0;
  if(outside){
   const leg=outside===1?'thigh_L':'thigh_R',shin=outside===1?'shin_L':'shin_R';
   overlay(group.getObjectByName(leg)!).z+=outside*.58;
   overlay(group.getObjectByName(leg)!).x-=.28;
   overlay(group.getObjectByName(shin)!).x+=.47
  }
  holdPhone();return
 }
 if(data.paintballId&&data.space==='paintball'&&action!=='Cheer'){
  const pitch=Number(data.paintPitch)||0;
  for(const side of [-1,1]){
   const target=_target.set(side<0?-.18:.02,1.17-Math.sin(pitch)*(side<0?.16:.32),side<0?.35:.49);
   rig.chest.worldToLocal(group.localToWorld(target));
   if(side<0)reach(rig.right,rig.foreR,rig.handR,target,side,0);
   else reach(rig.left,rig.foreL,rig.handL,target,side,0);
  }
 }
 if(data.tablePose){
  const age=data.tableAge,gesture=data.tablePose;
  const pulling=gesture==='PullLever';
  const lean=pulling?Math.sin(Math.PI*Math.min(1,age/1.15)):0;
  const caught=gesture==='SitCaught'||gesture==='Eliminated';
  const cheer=gesture==='Celebrate';
  overlay(group.getObjectByName('spine')!).x+=lean*.44;
  overlay(rig.chest).x+=lean*.18+(caught ? .34 : gesture==='Nervous' ? .13 : 0);
  overlay(rig.head).x+=caught ? .32 : gesture==='SitTalk' ? .12*Math.sin(t*10) : 0;
  for(const sign of [-1,1]){
   const right=sign<0;
   const target=_target.set(sign*.22,-.28,.29);
   if(right&&pulling&&data.tableLever){
    const grip=data.tableLever.localToWorld(_temp.set(0,.24,0));
    target.lerp(rig.chest.worldToLocal(grip),smooth(age,0,.23)*(1-smooth(age,.87,1.17)))
   }
   if(right&&gesture==='SitVote')target.set(-.2,.01,.57);
   if(cheer)target.set(sign*.39,.4+.08*Math.sin(t*7),.11);
   reach(right?rig.right:rig.left,right?rig.foreR:rig.foreL,right?rig.handR:rig.handL,target,sign,0)
  }
 }
 if(rig.popcorn.visible)reach(rig.right,rig.foreR,rig.handR,_target.set(-.12,-.15,.24),-1,0);
 if(coffee||carrying){
  // Rotate about the lip of the mug, keeping its handle in the left hand.
  const lift=coffee?smooth(mealAge,0,510)*(1-smooth(mealAge,950,1500)):0;
  const sip=coffee?smooth(mealAge,430,680)*(1-smooth(mealAge,810,1020)):0;
  const tilt=-.62*sip;
  const wisps:T.Sprite[]=data.steam;
  for(let i=0;i<wisps.length;i++){
   const w=wisps[i],u=(now/1550+i/wisps.length)%1;
   w.position.set(.022*Math.sin(u*7+now*.003),.08+.245*u,.012*Math.cos(u*8+now*.002));
   w.scale.set(.059+.09*u,.12+.12*u,1);
   w.material.opacity=.38*Math.sin(u*Math.PI)*(1-.85*lift)
  }
  overlay(rig.head).x-=.11*sip;
  const lip=rig.chest.worldToLocal(rig.head.localToWorld(_temp.set(0,.032,.121)));
  const rim=_rim.set(-.074,.065,.055-.071).applyAxisAngle(_xAxis,tilt);
  const target=_target.set(.25,-.135,.29).lerp(lip.sub(rim),lift);
  reach(rig.left,rig.foreL,rig.handL,target,1,tilt)
 }else if(hasBottle||eating||snacking){
  const target=_target.set(.22,-.22,.21);
  if(snacking)target.lerp(_temp.set(-.10,-.025,.28),dip);
  const tilt=drinking?-1.18*raise:0;
  const mouth=rig.chest.worldToLocal(rig.head.localToWorld(_temp.set(0,.065,.105)));
  if(drinking){mouth.y-=.145*Math.cos(tilt);mouth.z-=.145*Math.sin(tilt)+.025}
  target.lerp(mouth,snacking?bite:raise);
  reach(rig.left,rig.foreL,rig.handL,target,1,tilt)
 }
 const paperAge=now-(data.paperAt??-Infinity);
 if(paperAge<820){
  const up=T.MathUtils.smoothstep(paperAge,70,340)*(1-T.MathUtils.smoothstep(paperAge,405,820));
  const arm=rig.popcorn.visible?1:-1;
  const target=_target.set(arm*.26,-.27+up*.88,.24+Math.sin(up*Math.PI)*.24);
  if(arm===1)reach(rig.left,rig.foreL,rig.handL,target,1,0);
  else reach(rig.right,rig.foreR,rig.handR,target,-1,0)
 }
 const hugAge=now-(data.hugAt??-Infinity);
 if(velocity>2||airborne)delete data.hugAt;
 if(data.hugAt!==undefined&&hugAge<2100){
  const weight=T.MathUtils.smoothstep(hugAge,0,260)*(1-T.MathUtils.smoothstep(hugAge,1750,2100));
  overlay(rig.left).set(-1.27*weight,-.32*weight,-.24*weight,'YXZ');
  overlay(rig.right).set(-1.42*weight,.32*weight,.24*weight,'YXZ');
  return
 }

 holdPhone();
 const age=now-(data.swingAt??-Infinity);
 rig.grip.rotation.x=Math.PI/2.8;
 if(rig.grip.visible&&age<610){
  const weight=T.MathUtils.smoothstep(age,0,145)*(1-T.MathUtils.smoothstep(age,335,610));
  overlay(rig.right).set(-1.45*weight,(1.24-2.48*T.MathUtils.smoothstep(age,145,325))*weight,0,'YXZ');
  rig.grip.rotation.x+=1.75*weight
 }
}
