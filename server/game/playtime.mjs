import {safe,send,sendRaw} from '../safe.mjs';

export function playtime({residents,users,send:sendMessage=send}){
 const pendingPlaytime=new Map();
 let savingPlaytime=null;
 function checkpoint(r){
  if(!r)return;
  const now=performance.now(),elapsed=Math.round(now-r.start);
  r.start=now;
  if(elapsed>0)pendingPlaytime.set(r.p.nick,(pendingPlaytime.get(r.p.nick)??0)+elapsed);
 }
 async function savePlaytime(){
  if(savingPlaytime)return savingPlaytime;
  const batch=[...pendingPlaytime];
  pendingPlaytime.clear();
  savingPlaytime=Promise.all(batch.map(async ([name,ms])=>{
   try{await users.save.run(ms,name)}
   catch(error){
    pendingPlaytime.set(name,(pendingPlaytime.get(name)??0)+ms);
    console.error('Could not save playtime:',error.code??error.message);
   }
  }));
  try{await savingPlaytime}finally{savingPlaytime=null}
 }
 async function flush(){
  for(const r of residents.values())checkpoint(r);
  await savingPlaytime;
  await savePlaytime();
 }
 async function streetBoard(socket){
  try{
   const top=await users.board.all(5);
   if(socket)sendMessage(socket,'street-board',top);
   else{
    const raw=JSON.stringify({type:'street-board',data:top});
    for(const r of residents.values())sendRaw(r.socket,raw);
   }
  }catch(error){console.error('Could not load leaderboard:',error.code??error.message)}
 }
 setInterval(safe('playtime-flush',flush),5000).unref();
 setInterval(safe('street-board',()=>{if(residents.size)void streetBoard()}),15000).unref();
 return {pendingPlaytime,checkpoint,savePlaytime,flush,streetBoard}
}
