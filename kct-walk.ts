import {Matrix4, Mesh, Vector3} from 'three';

type Face={a:Vector3,b:Vector3,c:Vector3,normalY:number,walkable:boolean,canopy:boolean};
const cellSize=2;
const radius=.23;
const stepUp=.76;
const stepDown=.76;

export function kctNavigation(){
 const cells=new Map<string,Face[]>();
 const coveredCells=new Map<string,boolean>();
 function add(mesh:Mesh,transform:Matrix4){
  const geometry=mesh.geometry,positions=geometry.attributes.position,index=geometry.index;
  const walkable=/^(?:Exterior_(?:plinth|marble|granite|paving)|Structure_(?:marble|granite|tile)|(?:GrandStair|Stair)_\d+_(?:marble|granite|tile))$/.test(mesh.name);
  const canopy=/^Roof_|^(?:Exterior|Structure)_ceiling$|^Exterior_terracotta$/.test(mesh.name);
  const matrix=new Matrix4().multiplyMatrices(transform,mesh.matrixWorld);
  const read=(i:number)=>new Vector3().fromBufferAttribute(positions,index?index.getX(i):i).applyMatrix4(matrix);
  for(let i=0,count=index?.count??positions.count;i+2<count;i+=3){
   const a=read(i),b=read(i+1),c=read(i+2);
   const normalY=b.clone().sub(a).cross(c.clone().sub(a)).normalize().y;
   if(normalY===0&&a.distanceToSquared(b)<1e-10)continue;
   const face={a,b,c,normalY,walkable,canopy};
   const left=Math.floor((Math.min(a.x,b.x,c.x)-radius)/cellSize),right=Math.floor((Math.max(a.x,b.x,c.x)+radius)/cellSize);
   const front=Math.floor((Math.min(a.z,b.z,c.z)-radius)/cellSize),back=Math.floor((Math.max(a.z,b.z,c.z)+radius)/cellSize);
   for(let x=left;x<=right;x++)for(let z=front;z<=back;z++){
    const key=x+','+z;
    const list=cells.get(key);
    if(list)list.push(face);else cells.set(key,[face]);
   }
  }
 }
 function faces(x:number,z:number){return cells.get(Math.floor(x/cellSize)+','+Math.floor(z/cellSize))??[]}
 function heightAt(x:number,z:number,{a,b,c}:Face){
  const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
  if(Math.abs(det)<1e-8)return;
  const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/det;
  const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/det;
  const w=1-u-v;
  if(Math.min(u,v,w)>=-1e-5)return u*a.y+v*b.y+w*c.y;
 }
 function covered(x:number,z:number){
  const ix=Math.floor(x*2),iz=Math.floor(z*2),key=ix+','+iz;
  const cached=coveredCells.get(key);
  if(cached!==undefined)return cached;
  const cx=(ix+.5)/2,cz=(iz+.5)/2;
  const result=faces(cx,cz).some(face=>face.canopy&&Math.abs(face.normalY)>.1&&(heightAt(cx,cz,face)??0)>1.5);
  coveredCells.set(key,result);
  return result;
 }
 function floor(x:number,z:number,previous:number){
  let highest:number|undefined;
  for(const face of faces(x,z)){
   if(!face.walkable||face.normalY<.65)continue;
   const y=heightAt(x,z,face);
   if(y===undefined)continue;
   if(y<=previous+stepUp&&y>=previous-stepDown&&(highest===undefined||y>highest))highest=y;
  }
  return highest;
 }
 function wall(x:number,y:number,z:number){
  for(const {a,b,c,normalY} of faces(x,z)){
   if(Math.abs(normalY)>.65)continue;
   let firstX=0,firstZ=0,found=false;
   for(const [start,end] of [[a,b],[b,c],[c,a]]){
    if((start.y>y)===(end.y>y))continue;
    const t=(y-start.y)/(end.y-start.y);
    const ix=start.x+(end.x-start.x)*t,iz=start.z+(end.z-start.z)*t;
    if(!found){firstX=ix;firstZ=iz;found=true;continue}
    const dx=ix-firstX,dz=iz-firstZ,length=dx*dx+dz*dz;
    const projection=length?Math.max(0,Math.min(1,((x-firstX)*dx+(z-firstZ)*dz)/length)):0;
    if((x-firstX-dx*projection)**2+(z-firstZ-dz*projection)**2<radius**2)return true;
   }
  }
  return false;
 }
 return {add,floor,wall,covered};
}
