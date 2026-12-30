import * as T from 'three';

type Badge={name:HTMLSpanElement,node:HTMLDivElement,stack:HTMLDivElement,speaker:HTMLSpanElement,messages:{node:HTMLSpanElement,expires:number}[]};
const badges=new Map<string,Badge>();
const point=new T.Vector3();
function badge(id:string){
 let b=badges.get(id);
 if(!b){
  const node=document.createElement('div'),stack=document.createElement('div'),speaker=document.createElement('span');
  node.className='overhead';stack.className='speech-stack';speaker.className='voice-icon';speaker.textContent='🔊';speaker.setAttribute('aria-label','Speaking');
  speaker.hidden=node.hidden=true;const name=document.createElement('span');name.className='player-name';node.append(stack,speaker,name);document.body.append(node);
  b={name,node,stack,speaker,messages:[]};badges.set(id,b)
 }
 return b
}
export function say(id:string,message:string){
 const b=badge(id),node=document.createElement('span');node.textContent=message;b.stack.append(node);b.messages.push({node,expires:performance.now()+10000})
}
export function forget(id:string){badges.get(id)?.node.remove();badges.delete(id)}
export function clearBadges(){for(const id of badges.keys())forget(id)}
export function positionBadge(id:string,person:T.Group,camera:T.Camera,speaking:boolean,now:number){
 const b=badge(id),nick=person.userData.nick||'Resident';
 if(b.name.textContent!==nick)b.name.textContent=nick;
 while(b.messages.length&&b.messages[0].expires<=now)b.messages.shift()!.node.remove();
 b.speaker.hidden=!speaking;point.set(0,1.68,0);person.localToWorld(point);point.y+=.44;point.project(camera);
 b.node.hidden=!person.visible||person.parent?.visible===false||point.z< -1||point.z>1||Math.abs(point.x)>1||Math.abs(point.y)>1;
 if(!b.node.hidden)b.node.style.transform='translate('+Math.round((point.x+1)*innerWidth/2)+'px,'+Math.round((1-point.y)*innerHeight/2)+'px) translate(-50%,-100%)';
}
