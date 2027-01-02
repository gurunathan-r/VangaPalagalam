import {Matrix4, Mesh, Vector3} from 'three';

type Face={a:Vector3,b:Vector3,c:Vector3,normalY:number,walkable:boolean,canopy:boolean};
const cellSize=2;
const radius=.23;
const stepUp=.76;
const stepDown=.76;
const cellKey=(x:number,z:number)=>(x+16384)*32768+(z+16384);
const scratchAB=new Vector3();
const scratchAC=new Vector3();
const scratchMatrix=new Matrix4();

export function kctNavigation(){
 const floorCells=new Map<number,Face[]>();
 const wallCells=new Map<number,Face[]>();
 const canopyCells=new Map<number,Face[]>();
 const coveredCells=new Map<number,boolean>();
 function insert(map:Map<number,Face[]>,key:number,face:Face){
  const list=map.get(key);
  if(list)list.push(face);else map.set(key,[face]);
 }
 function add(mesh:Mesh,transform:Matrix4){
  const geometry=mesh.geometry,positions=geometry.attributes.position,index=geometry.index;
  const walkable=/^(?:Exterior_(?:plinth|marble|granite|paving)|Structure_(?:marble|granite|tile)|(?:GrandStair|Stair)_\d+_(?:marble|granite|tile))$/.test(mesh.name);
  const canopy=/^Roof_|^(?:Exterior|Structure)_ceiling$|^Exterior_terracotta$/.test(mesh.name);
  scratchMatrix.multiplyMatrices(transform,mesh.matrixWorld);
  const read=(i:number)=>new Vector3().fromBufferAttribute(positions,index?index.getX(i):i).applyMatrix4(scratchMatrix);
  for(let i=0,count=index?.count??positions.count;i+2<count;i+=3){
   const a=read(i),b=read(i+1),c=read(i+2);
   scratchAB.subVectors(b,a);
   scratchAC.subVectors(c,a);
   scratchAB.cross(scratchAC).normalize();
   const normalY=scratchAB.y;
   if(normalY===0&&a.distanceToSquared(b)<1e-10)continue;
   const isFloor=walkable&&normalY>=.65;
   const isCanopy=canopy&&Math.abs(normalY)>.1;
   const isWall=Math.abs(normalY)<=.65;
   if(!isFloor&&!isCanopy&&!isWall)continue;
   const face={a,b,c,normalY,walkable,canopy};
   const left=Math.floor((Math.min(a.x,b.x,c.x)-radius)/cellSize),right=Math.floor((Math.max(a.x,b.x,c.x)+radius)/cellSize);
   const front=Math.floor((Math.min(a.z,b.z,c.z)-radius)/cellSize),back=Math.floor((Math.max(a.z,b.z,c.z)+radius)/cellSize);
   for(let x=left;x<=right;x++)for(let z=front;z<=back;z++){
    const key=cellKey(x,z);
    if(isFloor)insert(floorCells,key,face);
    if(isWall)insert(wallCells,key,face);
    if(isCanopy)insert(canopyCells,key,face);
   }
  }
 }
 function heightAt(x:number,z:number,{a,b,c}:Face){
  const det=(b.z-c.z)*(a.x-c.x)+(c.x-b.x)*(a.z-c.z);
  if(Math.abs(det)<1e-8)return;
  const u=((b.z-c.z)*(x-c.x)+(c.x-b.x)*(z-c.z))/det;
  const v=((c.z-a.z)*(x-c.x)+(a.x-c.x)*(z-c.z))/det;
  const w=1-u-v;
  if(Math.min(u,v,w)>=-1e-5)return u*a.y+v*b.y+w*c.y;
 }
 function covered(x:number,z:number){
  const ix=Math.floor(x*2),iz=Math.floor(z*2),key=cellKey(ix,iz);
  const cached=coveredCells.get(key);
  if(cached!==undefined)return cached;
  const cx=(ix+.5)/2,cz=(iz+.5)/2;
  const list=canopyCells.get(cellKey(Math.floor(cx/cellSize),Math.floor(cz/cellSize)));
  const result=!!list&&list.some(face=>(heightAt(cx,cz,face)??0)>1.5);
  if(coveredCells.size>10000)coveredCells.clear();
  coveredCells.set(key,result);
  return result;
 }
 function floor(x:number,z:number,previous:number){
  const list=floorCells.get(cellKey(Math.floor(x/cellSize),Math.floor(z/cellSize)));
  if(!list)return undefined;
  let highest:number|undefined;
  for(const face of list){
   const y=heightAt(x,z,face);
   if(y===undefined)continue;
   if(y<=previous+stepUp&&y>=previous-stepDown&&(highest===undefined||y>highest))highest=y;
  }
  return highest;
 }
 function wall(x:number,y:number,z:number){
  const list=wallCells.get(cellKey(Math.floor(x/cellSize),Math.floor(z/cellSize)));
  if(!list)return false;
  for(const {a,b,c} of list){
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
