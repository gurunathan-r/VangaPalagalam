import {createServer} from 'node:http';
import {createServer as createHttpsServer} from 'node:https';
import {existsSync,readFileSync} from 'node:fs';
import {config} from './config.mjs';
import {send,clean} from './safe.mjs';
import {accounts} from './accounts.mjs';
import {firebaseAccounts} from './firebase-accounts.mjs';
import {confessionBoard} from './confessions.mjs';
import {lanAddresses,lanTls} from './lan-tls.mjs';
import {defaults} from '../shared/show.mjs';
import {scooters} from './scooter.mjs';
import {phones} from './phone.mjs';
import {railService} from './rail/service.mjs';
import {paintballMatch} from '../shared/rail/paintball.mjs';
import {joinMedia} from './room-media.mjs';
import {createHttpHandler} from './http/static.mjs';
import {playtime} from './game/playtime.mjs';
import {stock} from './game/stock.mjs';
import {arena} from './game/arena.mjs';
import {hugs} from './game/hugs.mjs';
import {kct} from './game/kct.mjs';
import {admin} from './game/admin.mjs';
import {createHandlers} from './game/handlers.mjs';
import {startTicks} from './game/ticks.mjs';
import {connections} from './ws/connection.mjs';

function loadHomes(path){
 for(const candidate of [path,path+'.tmp']){
  if(!existsSync(candidate))continue;
  try{
   const value=JSON.parse(readFileSync(candidate,'utf8'));
   if(value&&typeof value==='object'&&!Array.isArray(value))return value;
   console.error('Ignoring invalid homes file:',candidate);
  }catch(error){
   console.error('Could not load homes:',candidate,error.message);
  }
 }
 return {}
}

const users=config.firebaseProjectId?await firebaseAccounts():accounts(config.homesDbPath+'.sqlite');
const homes=await users.homes.all();
for(const [identity,home] of Object.entries(loadHomes(config.homesDbPath))){
 if(!homes[identity]&&typeof home?.id==='string'&&typeof home?.building==='string'){
  try{homes[identity]=await users.homes.set(identity,home)}
  catch(error){console.error('Could not migrate apartment:',identity,error.message)}
 }
}
const confessions=confessionBoard(config.homesDbPath+'.sqlite',!!config.firebaseProjectId);
const show={...defaults};
const residents=new Map();
const lifecycle={shuttingDown:false};

const play=playtime({residents,users});
const inventory=stock({residents,users});
const fleet=scooters(residents,send);
const phone=phones(residents,send,clean);
const rail=railService(residents,(socket,type,data)=>{
 send(socket,type,data);
 if(type==='rail-stop'&&(data.teleport||data.space==='street'))joinMedia(socket,data.space,send)
},clean);
const paintball=paintballMatch(residents,send,(p,space,x,z)=>rail.teleport(p,space,x,z));
const arenaGame=arena({residents});
const hugGame=hugs({residents});
const kctGame=kct({residents});
const adminGame=admin({residents,homes,show,paintball,fleet,arena:arenaGame,hugs:hugGame,rail});
const handlers=createHandlers({
 homes,residents,users,confessions,show,playtime:play,stock:inventory,
 phone,fleet,rail,paintball,arena:arenaGame,hugs:hugGame,kct:kctGame,admin:adminGame
});
const handler=createHttpHandler({residents,config});
const server=config.secure?createHttpsServer(lanTls(),handler):createServer(handler);
const ws=connections({server,config,residents,homes,users,show,playtime:play,stock:inventory,kct:kctGame,handlers,fleet,phone,rail,paintball,arena:arenaGame,hugs:hugGame,lifecycle});
startTicks({residents,paintball,rail,arena:arenaGame,fleet,phone});

let exiting=false;
async function shutdown(){
 if(exiting)return;
 exiting=true;
 lifecycle.shuttingDown=true;
 const timeout=setTimeout(()=>process.exit(1),8000);
 try{
  ws.cleanup();
  server.close();
  await Promise.all([play.flush(),...inventory.stockWrites.values()]);
 }catch(error){console.error('Could not save state:',error)}
 clearTimeout(timeout);
 process.exit(play.pendingPlaytime.size?1:0);
}
async function fatal(error){
 console.error('Fatal error:',error);
 if(exiting)return;
 exiting=true;
 lifecycle.shuttingDown=true;
 const timeout=setTimeout(()=>process.exit(1),8000);
 try{
  ws.cleanup();
  server.close();
  await Promise.all([play.flush(),...inventory.stockWrites.values()]);
 }catch{}
 clearTimeout(timeout);
 process.exit(1);
}
process.on('unhandledRejection',error=>{console.error('Unhandled rejection:',error)});
process.on('uncaughtException',error=>{void fatal(error)});
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{void shutdown()});

server.listen(config.port,config.host,()=>{
 const scheme=config.secure?'https':'http';
 for(const host of ['localhost',...lanAddresses()])console.log(scheme+'://'+host+':'+server.address().port);
});
