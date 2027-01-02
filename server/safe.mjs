export const actions=['Stand','Dance','Clap','Laugh','Wave','Sit','Point','Salute','Cheer','Shuffle','Kuthu step','Disco point','Running man','Bhangra bounce','Twist','Charleston','Robot','Heel tap','Arm wave','Floss','Spin','Bow','Shrug','Facepalm'];

export const spaces=['street','amber','ivy','club','cafe','library','station','theater'];

export function clean(v){
 return String(v||'').slice(0,160).replace(/\b(fuck\w*|shit\w*|bitch\w*)\b/gi,'•••').trim()
}

export function send(socket,type,data){
 if(socket.readyState===1)socket.send(JSON.stringify({type,data}))
}

export function sendRaw(socket,serialized){
 if(socket.readyState===1)socket.send(serialized)
}

export function safe(name,fn){
 const fail=error=>console.error(name,error);
 return function(...args){
  try{
   const result=fn.apply(this,args);
   if(result&&typeof result.then==='function')return Promise.resolve(result).catch(fail);
   return result
  }catch(error){
   fail(error)
  }
 }
}
