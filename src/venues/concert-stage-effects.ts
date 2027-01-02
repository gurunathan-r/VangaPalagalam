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
  const holder=new T.Mesh(new T.BoxGeometry(.66,.34,.58),nozzles);
  holder.position.y=-.015;root.add(holder);
  const outlet=new T.Mesh(new T.CylinderGeometry(.105,.145,.11,12),nozzles);
  outlet.position.y=.18;root.add(outlet);
  const jet=new T.Group();jet.position.y=.23;jet.visible=false;root.add(jet);
  const material=new T.ShaderMaterial({
   uniforms:{clock:{value:0},seed:{value:i*17},power:{value:0},liftOff:{value:0}},
   transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
   vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec2 v;
    uniform float clock,seed,power,liftOff;
    float hash(vec2 cell){
     return fract(sin(dot(cell,vec2(127.1,311.7))+seed)*43758.5453);
    }
    float noise(vec2 p){
     vec2 cell=floor(p),f=fract(p);
     vec2 u=f*f*(3.0-2.0*f);
     return mix(mix(hash(cell),hash(cell+vec2(1,0)),u.x),
                mix(hash(cell+vec2(0,1)),hash(cell+1.0),u.x),u.y);
    }
    float turbulence(vec2 p){
     return .56*noise(p)+.29*noise(p*2.05+13.0)+.15*noise(p*4.1-9.0);
    }
    void main(){
     float y=v.y;
     float flow=y*10.0-clock*12.0;
     float curl=(turbulence(vec2(4.0,flow))-.48)*.58*y;
     float detail=turbulence(vec2(v.x*8.5,flow));
     float width=mix(.033,.33,smoothstep(0.0,.62,y))*(1.0-.68*smoothstep(.73,1.0,y));
     width*=mix(.53,1.34,noise(vec2(7.0,flow*1.6)));
     float distance=abs(v.x-.5-curl)+(detail-.50)*y*.26;
     float rim=1.0-smoothstep(width*.68,width+.055+y*.035,distance);
     float core=1.0-smoothstep(width*.14,width*.72,distance);
     float tip=1.0-smoothstep(.72,.99,y+(.5-detail)*.39);
     float feed=smoothstep(liftOff-.03,liftOff+.045,y);
     float alpha=rim*tip*feed*power*(.44+.56*detail);
     vec3 color=mix(vec3(1.0,.15,.012),vec3(1.0,.7,.17),rim);
     color=mix(color,vec3(1.0,.96,.76),core);
     gl_FragColor=vec4(color,alpha);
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
 const burstDuration=.48;
 let flameAge=burstDuration,strength=0,angled=false,lastPaperAt=0;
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
 return (dt:number,clock:number,visible:boolean,flameHit:number,paperAt:number,reduced:boolean,crossBurst=false)=>{
  if(!visible||reduced)flameAge=burstDuration;
  else if(flameHit>0){flameAge=0;strength=flameHit;angled=crossBurst}
  else flameAge=Math.min(burstDuration,flameAge+dt);
  const rise=.25+.75*T.MathUtils.smoothstep(flameAge,0,.11);
  const fade=1-T.MathUtils.smoothstep(flameAge,.23,burstDuration);
  const heat=(.62+.38*strength)*fade;
  flames.forEach(({jet,material,glow},i)=>{
   jet.visible=flameAge<burstDuration;
   const width=(1.35+strength*1.65)*(.7+rise*.3);
   jet.scale.set(width,rise*(angled?12.8:7.8+strength*2.1),width);
   jet.rotation.z=angled?(i===0?-1:1)*Math.PI*.25:0;
   material.uniforms.clock.value=clock%1024;
   material.uniforms.power.value=heat;
   material.uniforms.liftOff.value=.74*T.MathUtils.smoothstep(flameAge,.15,burstDuration);
   glow.intensity=heat*65;
  });
  if(paperAt&&paperAt!==lastPaperAt&&visible){
   lastPaperAt=paperAt;
   if(clock-paperAt/1000<paperLifetime)addBlast(paperAt,reduced);
  }
  if(blasts.length)blasts=blasts.filter(blast=>clock-blast.at/1000<paperLifetime);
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
