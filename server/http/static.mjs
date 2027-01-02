import {createReadStream,existsSync,statSync} from 'node:fs';
import {resolve,extname,sep} from 'node:path';
import {mediaRequest} from '../room-media.mjs';

const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.glb':'model/gltf-binary','.png':'image/png','.wav':'audio/wav','.mp3':'audio/mpeg','.mp4':'video/mp4'};

export function createHttpHandler({residents,config}){
 const root=resolve(config.distRoot),rootPrefix=root+sep;
 const handler=(req,res)=>{
  let pathname;
  try{pathname=new URL(req.url,'http://game').pathname}catch{res.writeHead(400).end();return}
  if(pathname.startsWith('/room-media')||/^\/(music|movies)\//.test(pathname)){
   if(config.frontendOrigin)res.setHeader('Vary','Origin');
   if(config.frontendOrigin&&req.headers.origin===config.frontendOrigin){
    res.setHeader('Access-Control-Allow-Origin',config.frontendOrigin);
    if(req.method==='OPTIONS'){
     res.setHeader('Access-Control-Allow-Methods','GET, HEAD, POST');
     res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Upload-Key, X-Media-Title');
     res.writeHead(204).end();return;
    }
   }
   if(pathname.startsWith('/room-media')){void mediaRequest(req,res,residents);return}
  }
  if(config.backendOnly){
   if(pathname==='/'&&(req.method==='GET'||req.method==='HEAD')){
    res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});
    res.end(req.method==='GET'?'City server online\n':undefined);
    return;
   }
   res.writeHead(404).end();
   return;
  }
  let file;try{file=resolve(root,'.'+decodeURIComponent(pathname))}catch{res.writeHead(400).end();return}
  if(file===root)file=resolve(root,'index.html');
  if(!file.startsWith(rootPrefix)||!existsSync(file)){res.writeHead(404).end();return}
  const stats=statSync(file);
  if(!stats.isFile()){res.writeHead(404).end();return}
  res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
  let range;
  if(['.mp4','.mp3'].includes(extname(file))){
   const size=stats.size;
   res.setHeader('Accept-Ranges','bytes');
   if(req.headers.range){
    const match=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    const start=match?.[1]?Number(match[1]):Math.max(0,size-Number(match?.[2]));
    const end=match?.[1]&&match[2]?Math.min(size-1,Number(match[2])):size-1;
    if(!match||!(match[1]||match[2])||!Number.isSafeInteger(start)||start>end){
     res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return
    }
    range={start,end};res.statusCode=206;
    res.setHeader('Content-Range',`bytes ${start}-${end}/${size}`)
   }
   res.setHeader('Content-Length',range?range.end-range.start+1:size)
  }
  if(req.method==='HEAD'){res.end();return}
  const stream=createReadStream(file,range);
  res.on('close',()=>stream.destroy());stream.on('error',()=>res.destroy());stream.pipe(res)
 };
 return handler
}
