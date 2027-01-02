import {createClouds} from './clouds';
import {cafeInterior} from './city-world';
import * as T from 'three';
import {createNightLights} from './lighting';

// One twelve-minute orbit. Wall-clock phase keeps the outdoor sky consistent across visits.
export function createSky(scene:T.Scene,sun:T.DirectionalLight,ambient:T.HemisphereLight){
 const sky=new T.Group();scene.add(sky);
 const top=new T.Color(),horizon=new T.Color(),direction=new T.Vector3();
 const colors=['#111c44','#578bcc','#796c94','#263455','#c3dfec','#ffa077'].map(c=>new T.Color(c));
 const uniforms={top:{value:top},horizon:{value:horizon},lightDir:{value:direction}};
 const dome=new T.Mesh(new T.SphereGeometry(1350,36,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms,
 vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform vec3 top,horizon,lightDir;varying vec3 dir;void main(){vec3 d=normalize(dir);float h=clamp(d.y,0.,1.);vec3 col=mix(horizon,top,pow(h,.58));float glow=pow(max(dot(d,lightDir),0.),45.)*smoothstep(-.13,.04,lightDir.y);gl_FragColor=vec4(col+vec3(.85,.42,.16)*glow,1.);
 #include <colorspace_fragment>
 }`}));
 dome.renderOrder=-3;sky.add(dome);
 function disc(radius:number,color:number){const m=new T.Mesh(new T.SphereGeometry(radius,24,16),new T.MeshBasicMaterial({color,fog:false,depthWrite:false}));m.renderOrder=-2;sky.add(m);return m}
 const solar=disc(28,0xffe1a0),moon=disc(19.6,0xdae5f4);
 const points:number[]=[];for(let i=0;i<500;i++){const y=(i+.5)/500,a=i*2.39996,r=Math.sqrt(1-y*y);points.push(1220*r*Math.cos(a),1220*y,1220*r*Math.sin(a))}
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(points,3));
 const stars=new T.Points(geo,new T.PointsMaterial({color:0xfff7dc,size:2.33,transparent:true,depthWrite:false,fog:false}));stars.renderOrder=-2;sky.add(stars);
 const updateClouds=createClouds(sky);
 // Keep transparent sky details behind world geometry as the sky dome shrinks.
 for(const object of sky.children){
  if(!(object instanceof T.Sprite||object instanceof T.Points))continue;
  object.material.onBeforeCompile=shader=>{
   shader.vertexShader=shader.vertexShader.replace('#include <fog_vertex>',
    '#include <fog_vertex>\ngl_Position.z = gl_Position.w * 0.99999;');
  };
  object.material.customProgramCacheKey=()=>'city-distant-sky-depth';
 }
 const updateLights=createNightLights(scene);
 let lastLighting=-1,lastMode='auto';
 return (camera:T.PerspectiveCamera,space:string,now:number,mode="auto")=>{
  if(mode!==lastMode){lastMode=mode;lastLighting=-1}
  const outdoors=space==='street',club=space==='club';
  const clock=Date.now();
  const angle=mode==="day"?Math.PI/2:mode==="night"?-Math.PI/2:mode==="sunset"?Math.PI-.055:((clock%720000)/720000)*Math.PI*2,alt=Math.sin(angle);
  const venueLighting=space==='theater'||space==='cafe';
  updateLights(alt,outdoors,camera.position,venueLighting);
  sky.visible=outdoors;
  if(venueLighting){
   if(space==='cafe')cafeInterior?.setMode(alt>0?'day':'evening');
   ambient.intensity=0;sun.intensity=0;
   if(scene.background instanceof T.Color){scene.background.set(space==='cafe'?0x453b33:0x0b090e);scene.fog?.color.copy(scene.background)}
   lastLighting=-1;return false
  }
  if(!outdoors){const daylight=T.MathUtils.smoothstep(alt,-.14,.12);ambient.intensity=.88+.87*daylight;sun.intensity=.55+.85*daylight;sun.position.set(-50,80,30);sun.color.set(club?0xe4b4ed:0xffe6bf);if(scene.background instanceof T.Color){scene.background.set(club?0x392849:0xe5d5c0);scene.fog?.color.copy(scene.background)}lastLighting=-1;return false}

  direction.set(Math.cos(angle),alt*.8,-.32).normalize();sky.position.copy(camera.position);
  sky.scale.setScalar(camera.far/1600);
  stars.material.size=2.33*sky.scale.x;
  solar.position.copy(direction).multiplyScalar(1120);moon.position.copy(solar.position).negate();solar.visible=direction.y>-.04;moon.visible=direction.y<.04;
  const day=T.MathUtils.smoothstep(alt,-.19,.37),twilight=1-T.MathUtils.smoothstep(Math.abs(alt),.03,.36);
  updateClouds(clock/1000,day,twilight);
  top.copy(colors[0]).lerp(colors[1],day).lerp(colors[2],twilight*.7);horizon.copy(colors[3]).lerp(colors[4],day).lerp(colors[5],twilight);
  stars.material.opacity=1-day;stars.visible=day<.98;ambient.intensity=.5+day*1.35;sun.intensity=.25+day*1.75;
  sun.color.set(alt<-.12?0xb6caf2:twilight>.5?0xffc38d:0xffe9c9);if(scene.fog)scene.fog.color.copy(horizon);
  // Match the shadow map and light direction without re-rendering all shadows every frame.
  if(lastLighting<0||(mode==='auto'&&now-lastLighting>1000)){sun.position.copy(direction).multiplyScalar(alt<0?-105:105);sun.position.y=Math.max(6,sun.position.y);lastLighting=now;return true}return false
 }
}
