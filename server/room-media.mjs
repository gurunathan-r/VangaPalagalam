import {createReadStream,createWriteStream,mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';

function byteLimiter(maxBytes){
 let seen=0;
 return new Transform({
  transform(chunk,_enc,callback){
   seen+=chunk.length;
   if(seen>maxBytes)callback(new Error('Upload exceeded declared limit'));
   else callback(null,chunk);
  }
 });
}

const directory=mkdtempSync(join(tmpdir(),'city-media-'));
process.once('exit',()=>rmSync(directory,{recursive:true,force:true}));
const files=new Map(),limit=256*1024*1024;
let reserved=0;
const soundtrackPath=process.env.CITY_SOUNDTRACK_MP3;
const soundtrackUrl='/room-media/city-soundtrack';
const soundtrack=soundtrackPath?{
 room:'club',path:soundtrackPath,size:statSync(soundtrackPath).size,type:'audio/mpeg',
 title:'New Year City Mix',ready:true
}:null;
const rooms=new Map(['club','theater'].map(room=>[room,{room,source:'default',title:'',position:0,playing:true,at:Date.now(),version:0}]));
if(soundtrack)Object.assign(rooms.get('club'),{source:soundtrackUrl,title:soundtrack.title});
function mediaFile(source){
 return source===soundtrackUrl?soundtrack:files.get(source)
}
function snapshot(state){
 const serverTime=Date.now();
 return {...state,serverTime,position:state.position+(state.playing?(serverTime-state.at)/1000:0)}
}
export function joinMedia(socket,room,send){
 const state=rooms.get(room==='street'?'club':room);
 if(state)send(socket,'media',snapshot(state))
}
export function changeMedia(room,data,residents,send){
 const state=rooms.get(room);
 if(!state||data?.room!==room)return;
 if(data.action==='select'){
  let source=data.source;if(typeof source!=='string')return;
  if(source==='default'&&room==='club'&&soundtrack)source=soundtrackUrl;
  const file=mediaFile(source);
  if(source!=='default'&&!(file?.room===room&&file.ready)&&!(room==='theater'&&/^yt:[\w-]{11}$/.test(source)))return;
  const switchedAt=room==='club'&&source!==state.source?Date.now():state.switchedAt;
  Object.assign(state,{source,title:file?.title||'',position:0,playing:true,version:state.version+1,switchedAt})
 }else{
  if(data.version!==state.version||!Number.isFinite(data.position)||data.position<0||data.position>1e10||typeof data.playing!=='boolean')return;
  Object.assign(state,{position:data.position,playing:data.playing})
 }
 state.at=Date.now();
 for(const {socket,p} of residents.values())if(p.space===room||(room==='club'&&p.space==='street'))send(socket,'media',snapshot(state))
}
export async function mediaRequest(req,res,residents){
 let path;
 try{path=new URL(req.url,'http://game').pathname}catch{res.writeHead(400).end();return}
 if(path==='/room-media'&&req.method==='POST'){
  const uploadKey=req.headers['x-upload-key'];
  if(typeof uploadKey!=='string'||!uploadKey){res.writeHead(401).end();return}
  const resident=[...residents.values()].find(r=>r.uploadKey===uploadKey);
  if(!resident){res.writeHead(403).end();return}
  const space=resident.p.space;
  const room=space==='street'&&resident.p.admin?'club':space;
  const type=(req.headers['content-type']||'').split(';')[0];
  if(room==='club'&&!resident.p.admin){res.writeHead(403).end();return}
  const valid=room==='club'?/^audio\/(mpeg|mp4|ogg|wav|x-wav|webm|aac|flac|x-m4a)$/:/^video\/(mp4|ogg|webm|quicktime)$/;
  const size=Number(req.headers['content-length']);
  if(!rooms.has(room)||!valid.test(type)){res.writeHead(403).end();return}
  for(const [url,file] of files)if(file.ready&&Date.now()-file.at>600000&&rooms.get(file.room).source!==url){
   rmSync(file.path,{force:true});reserved-=file.size;files.delete(url)
  }
  if(!Number.isSafeInteger(size)||size<=0||size>limit||reserved+size>4*limit||files.size>=256){res.writeHead(413).end();return}
  const id=randomUUID(),url='/room-media/'+id;
  let title;try{title=decodeURIComponent(req.headers['x-media-title']||'Shared file').slice(0,160)}catch{res.writeHead(400).end();return}
  const file={room,size,type,title,path:join(directory,id),at:Date.now(),ready:false};
  reserved+=size;files.set(url,file);
  try{await pipeline(req,byteLimiter(size),createWriteStream(file.path));file.ready=true;res.end(url)}
  catch{files.delete(url);reserved-=size;rmSync(file.path,{force:true});if(!res.headersSent)res.writeHead(413).end();else res.destroy()}
  return
 }
 const file=mediaFile(path);
 if(!file?.ready||!['GET','HEAD'].includes(req.method)){res.writeHead(404).end();return}
 let start=0,end=file.size-1,status=200;
 if(req.headers.range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
  if(m){start=m[1]?Number(m[1]):Math.max(0,file.size-Number(m[2]));if(m[1]&&m[2])end=Math.min(end,Number(m[2]))}
  if(!m||!(m[1]||m[2])||start>end){res.writeHead(416,{'Content-Range':'bytes */'+file.size}).end();return}
  res.setHeader('Content-Range',`bytes ${start}-${end}/${file.size}`);status=206
 }
 res.writeHead(status,{'Content-Type':file.type,'X-Content-Type-Options':'nosniff','Accept-Ranges':'bytes','Content-Length':end-start+1});
 if(req.method==='HEAD'){res.end();return}
 const stream=createReadStream(file.path,{start,end});res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
}

export function stagePlayback(playing,residents,send){
 const current=snapshot(rooms.get('club'));
 changeMedia('club',{...current,playing},residents,send)
}
