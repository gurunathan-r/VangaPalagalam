import * as T from 'three';

type Finish='road'|'paving'|'gravel'|'grass'|'timber'|'tile';
const maps=new Map<Finish,T.DataTexture>();
const palettes:Record<Finish,number[]>={road:[70,75,76],paving:[199,190,171],gravel:[199,171,130],grass:[137,157,109],timber:[177,133,91],tile:[203,198,183]};
function grain(kind:Finish){
 if(maps.has(kind))return maps.get(kind)!;
 const n=128,bytes=new Uint8Array(n*n*4),base=palettes[kind];let seed=109;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  let tone=(seed/4294967296-.5)*(kind==='gravel'?30:17);
  if(kind==='paving'&&(y%32<1||(x+(Math.floor(y/32)%2)*32)%64<1))tone-=28;
  if(kind==='tile'&&(x%32===0||y%32===0))tone-=27;
  if(kind==='timber'){tone+=4*Math.sin(x*.15+2*Math.sin(y*.08));if(x%16===0||(y+Math.floor(x/16)*29)%128===0)tone-=30}
  for(let c=0;c<3;c++)bytes[(y*n+x)*4+c]=base[c]+tone;
  bytes[(y*n+x)*4+3]=255;
 }
 const tex=new T.DataTexture(bytes,n,n);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.needsUpdate=true;maps.set(kind,tex);return tex;
}
export function surface(parent:T.Group,kind:Finish,x:number,z:number,w:number,d:number,y:number){
 const geo=new T.PlaneGeometry(w,d);geo.rotateX(-Math.PI/2);const uv=geo.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/2,uv.getY(i)*d/2);
 const m=new T.Mesh(geo,new T.MeshStandardMaterial({map:grain(kind),roughness:.94}));m.position.set(x,y,z);m.receiveShadow=true;m.userData.slab=true;parent.add(m);
}
export function trail(parent:T.Group,points:number[][],width:number,y:number){
 const spline=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)));
 const vertices:number[]=[],uv:number[]=[],indices:number[]=[];let length=0,prev=spline.getPoint(0);
 for(let i=0;i<=72;i++){
  const p=spline.getPoint(i/72),t=spline.getTangent(i/72);length+=p.distanceTo(prev);prev=p;
  for(const sign of [-1,1]){vertices.push(p.x+sign*t.z*width/2,y,p.z-sign*t.x*width/2);uv.push((sign+1)*width/4,length/2)}
  if(i){const k=i*2;indices.push(k-2,k,k-1,k-1,k,k+1)}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(indices);geo.computeVertexNormals();
 const m=new T.Mesh(geo,new T.MeshStandardMaterial({map:grain('gravel'),side:T.DoubleSide}));m.receiveShadow=true;parent.add(m)
}
