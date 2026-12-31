import * as T from 'three';

const flameX=[-8.5,8.5];
const colors=[0xffdb59,0xff5280,0x76fff0,0xfff6dd,0xaf95ff,0xff893a];
const papersPerBlast=288;
const paperLifetime=5.8;

export function concertStageEffects(stage:T.Group,height:number){
 const nozzles=new T.MeshStandardMaterial({color:0x26232d,metalness:.55,roughness:.45});
 const geometry=new T.PlaneGeometry(1,1);geometry.translate(0,.5,0);
 const flames=flameX.map((x,i)=>{
  const root=new T.Group();root.position.set(x,height+.19,3.55);stage.add(root);
  const holder=new T.Mesh(new T.CylinderGeometry(.22,.31,.35,12),nozzles);
  holder.position.y=-.015;root.add(holder);
  const jet=new T.Group();jet.position.y=.165;jet.visible=false;root.add(jet);
  const material=new T.ShaderMaterial({
   uniforms:{clock:{value:0},seed:{value:i*17},power:{value:0}},
   transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 v;
    uniform float clock,seed,power;
    void main(){
     float y=v.y;
     float bend=(sin(y*12.0-clock*21.0+seed)+sin(y*24.0-clock*31.0))*.044*y;
     float width=pow(1.0-y,.72)*(.39+.05*sin(y*31.0+clock*22.0+seed));
     float edge=1.0-smoothstep(width*.37,width+.025,abs(v.x-.5-bend));
     float flutter=.72+.28*sin(y*38.0-clock*24.0+seed);
     float fade=edge*(1.0-smoothstep(.7,1.0,y))*flutter*power;
     vec3 color=mix(vec3(1.0,.91,.45),vec3(1.0,.16,.015),smoothstep(.03,.95,y));
     gl_FragColor=vec4(color,fade);
     #include <colorspace_fragment>
    }`
  });
  for(const angle of [0,Math.PI/2]){
   const sheet=new T.Mesh(geometry,material);sheet.rotation.y=angle;jet.add(sheet);
  }
  const glow=new T.PointLight(0xff922a,0,8,2);glow.position.y=1.1;root.add(glow);
  return {jet,material,glow};
 });
 const paper=new T.InstancedMesh(new T.PlaneGeometry(.14,.075),new T.MeshBasicMaterial({side:T.DoubleSide}),papersPerBlast*2);
 paper.frustumCulled=false;paper.visible=false;paper.instanceMatrix.setUsage(T.DynamicDrawUsage);stage.add(paper);
 const transform=new T.Object3D(),color=new T.Color();
 let heat=0,lastPaperAt=0;
 let blasts:{at:number,particles:{delay:number,vx:number,vy:number,vz:number,spin:number,side:number,color:number}[]}[]=[];
 function addBlast(at:number,reduced:boolean){
  let seed=at>>>0;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  const count=reduced?72:papersPerBlast;
  const particles=Array.from({length:count},(_,index)=>({
   delay:Math.floor(index/(count/3))*.24,
   vx:(random()-.5)*6,vy:7+random()*5,vz:1+random()*5,
   spin:(random()+.5)*6,side:index%2,color:colors[index%colors.length]
  }));
  blasts=[...blasts.slice(-1),{at,particles}];
 }
 return (dt:number,clock:number,visible:boolean,flameHit:number,paperAt:number,reduced:boolean)=>{
  heat=visible&&!reduced?Math.max(heat*Math.exp(-dt*5.8),flameHit):0;
  flames.forEach(({jet,material,glow},i)=>{
   jet.visible=heat>.06;
   jet.scale.set(.52+heat*.83,.4+heat*3.15, .52+heat*.83);
   material.uniforms.clock.value=clock%1024;
   material.uniforms.power.value=heat*(i? .88:1);
   glow.intensity=heat*33;
  });
  if(paperAt&&paperAt!==lastPaperAt&&visible){
   lastPaperAt=paperAt;
   if(clock-paperAt/1000<paperLifetime)addBlast(paperAt,reduced);
  }
  blasts=blasts.filter(blast=>clock-blast.at/1000<paperLifetime);
  let count=0;
  if(visible)for(const blast of blasts)for(const p of blast.particles){
   const t=clock-blast.at/1000-p.delay;
   if(t<0||t>paperLifetime-p.delay)continue;
   const drift=(1-Math.exp(-.86*t))/.86;
   const phase=t*p.spin,y=height+.4+p.vy*t-3.2*t*t+.31*Math.sin(phase*.8);
   if(y<.15)continue;
   transform.position.set(flameX[p.side]+p.vx*drift+.55*Math.sin(phase),y,3.6+p.vz*drift+.44*Math.cos(phase));
   transform.rotation.set(phase,phase*.69,p.spin+phase*.44);
   transform.updateMatrix();
   paper.setMatrixAt(count,transform.matrix);paper.setColorAt(count++,color.setHex(p.color));
  }
  paper.count=count;paper.visible=count>0;
  if(count){paper.instanceMatrix.needsUpdate=true;paper.instanceColor!.needsUpdate=true}
 };
}
