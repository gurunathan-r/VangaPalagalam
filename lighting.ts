import * as T from 'three';

const fixtures:T.Vector3[]=[];
const lampMaterial=new T.MeshStandardMaterial({color:0xf1dfb1,emissive:0xffbc69,emissiveIntensity:0});
const windowMaterials=new Set<T.MeshStandardMaterial>();
const facadeLights:{light:T.SpotLight,power:number}[]=[];
const floodlightHousing=new T.MeshStandardMaterial({color:0x343e3c,roughness:.65});
const floodlightLens=new T.MeshStandardMaterial({color:0xffe1aa,emissive:0xffc680,emissiveIntensity:0});
const maskPixels=new Uint8Array(8*8*4);
for(let i=0;i<64;i++){const glass=i%8===5&&[2,3].includes(Math.floor(i/8));maskPixels.set(glass?[255,255,255,255]:[0,0,0,255],i*4)}
const windowMask=new T.DataTexture(maskPixels,8,8);windowMask.needsUpdate=true;
export function illuminateWindows(mesh:T.Mesh){
 const original=mesh.material;if(!(original instanceof T.MeshStandardMaterial))return;
 if(original.emissiveMap===windowMask)return;
 original.emissiveMap=windowMask;original.emissive.set(0xffba65);original.emissiveIntensity=0;original.needsUpdate=true;windowMaterials.add(original)
}
export function streetFixture(parent:T.Group,x:number,z:number){
 fixtures.push(new T.Vector3(x,3.39,z));const bulb=new T.Mesh(new T.BoxGeometry(.42,.28,.42),lampMaterial);bulb.position.set(x,3.39,z);parent.add(bulb)
}
export function interiorFixture(parent:T.Group,x:number,z:number){
 const bulb=new T.Mesh(new T.SphereGeometry(.18,12,8),lampMaterial);bulb.position.set(x,2.45,z);parent.add(bulb)
}

export function lightKctFacade(parent:T.Group,roadEnd:number){
 const addSpot=(x:number,z:number,height:number,targetX:number,targetY:number,targetZ:number,power:number,angle:number)=>{
  const light=new T.SpotLight(0xffdfad,0,targetY>45?125:86,angle,.65,2);
  light.position.set(x,height,z);
  light.target.position.set(targetX,targetY,targetZ);
  parent.add(light,light.target);
  facadeLights.push({light,power});
  const housing=new T.Mesh(new T.BoxGeometry(.65,.45,.52),floodlightHousing);
  housing.position.copy(light.position);
  housing.lookAt(light.target.position);
  const lens=new T.Mesh(new T.PlaneGeometry(.49,.30),floodlightLens);
  lens.position.z=.265;
  housing.add(lens);
  const post=new T.Mesh(new T.BoxGeometry(.18,height,.18),floodlightHousing);
  post.position.set(x,height/2,z);
  parent.add(post,housing);
 };
 for(const x of [-126,-64,64,126]){
  addSpot(x,roadEnd+4,2.8,x,19,83,3700,.72);
 }
 addSpot(-9,roadEnd-2,3.4,0,14,78,4300,.66);
 addSpot(9,roadEnd-2,3.4,0,57,96,13500,.43);
}

export function createNightLights(scene:T.Scene){
 const lights=[0,1].map(()=>{const light=new T.PointLight(0xffc483,0,12,2);scene.add(light);return light});
 let pools:T.InstancedMesh|undefined;
 const poolMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{power:{value:0}},
 vertexShader:'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
 fragmentShader:'varying vec2 v;uniform float power;void main(){float f=max(0.,1.-2.*length(v));gl_FragColor=vec4(1.,.70,.34,power*f*f*.53);}'});
 return (height:number,outdoors:boolean,p:T.Vector3,theater:boolean)=>{
  const night=1-T.MathUtils.smoothstep(height,-.14,.12);
  for(const {light,power} of facadeLights)light.intensity=outdoors?power*night:0;
  floodlightLens.emissiveIntensity=outdoors?night*1.8:0;
  lampMaterial.emissiveIntensity=night*2.3;for(const m of windowMaterials)m.emissiveIntensity=1.65*night;
  if(!pools&&fixtures.length){
   const plane=new T.PlaneGeometry(7,7);plane.rotateX(-Math.PI/2);pools=new T.InstancedMesh(plane,poolMaterial,fixtures.length);
   fixtures.forEach((f,i)=>pools!.setMatrixAt(i,new T.Matrix4().makeTranslation(f.x,.16,f.z)));pools.instanceMatrix.needsUpdate=true;scene.add(pools)
  }
  if(pools){pools.visible=outdoors&&night>.01;poolMaterial.uniforms.power.value=night}
  let first:T.Vector3|undefined,second:T.Vector3|undefined,d1=Infinity,d2=Infinity;
  if(outdoors&&night>0)for(const f of fixtures){const d=f.distanceToSquared(p);if(d<d1){second=first;d2=d1;first=f;d1=d}else if(d<d2){second=f;d2=d}}
  lights.forEach((light,i)=>{
   if(outdoors){const f=i===0?first:second;if(f)light.position.copy(f);const d=Math.sqrt(i===0?d1:d2);light.intensity=night*42*(1-T.MathUtils.smoothstep(d,8,14))}
   else{light.position.set(i?4:-4,2.45,-6.35);light.intensity=theater?0:night*48}
  })
 }
}
