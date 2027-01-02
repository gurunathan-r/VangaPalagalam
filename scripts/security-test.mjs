import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,scryptSync} from 'node:crypto';
import {accounts} from '../server/accounts.mjs';
import {mediaRequest} from '../server/room-media.mjs';
import {hugs} from '../server/game/hugs.mjs';
import {stock} from '../server/game/stock.mjs';
import {arena} from '../server/game/arena.mjs';

// 1. Upload key & streaming byte-limit enforcement
{
 function mockRes(){
  return {
   statusCode:200,headersSent:false,ended:false,destroyed:false,body:'',
   writeHead(code){this.statusCode=code;this.headersSent=true;return this},
   end(chunk=''){this.body+=chunk;this.ended=true;this.headersSent=true;return this},
   destroy(){this.destroyed=true}
  };
 }
 const residents=new Map([
  ['a',{uploadKey:'secret-key-1',p:{id:'a',space:'theater',admin:false}}]
 ]);
 const noKeyReq=Object.assign(Readable.from([]),{url:'/room-media',method:'POST',headers:{'content-type':'video/mp4','content-length':'4'}});
 const noKeyRes=mockRes();
 await mediaRequest(noKeyReq,noKeyRes,residents);
 assert.equal(noKeyRes.statusCode,401);

 const emptyKeyReq=Object.assign(Readable.from([]),{url:'/room-media',method:'POST',headers:{'x-upload-key':'','content-type':'video/mp4','content-length':'4'}});
 const emptyKeyRes=mockRes();
 await mediaRequest(emptyKeyReq,emptyKeyRes,residents);
 assert.equal(emptyKeyRes.statusCode,401);

 const spoofReq=Object.assign(Readable.from([Buffer.alloc(1024)]),{
  url:'/room-media?v=1',method:'POST',
  headers:{'x-upload-key':'secret-key-1','content-type':'video/mp4','content-length':'4'}
 });
 const spoofRes=mockRes();
 await mediaRequest(spoofReq,spoofRes,residents);
 assert.ok(spoofRes.statusCode===413||spoofRes.destroyed,'oversized upload stream must abort');

 const okReq=Object.assign(Readable.from([Buffer.from('1234')]),{
  url:'/room-media?v=1',method:'POST',
  headers:{'x-upload-key':'secret-key-1','content-type':'video/mp4','content-length':'4'}
 });
 const okRes=mockRes();
 await mediaRequest(okReq,okRes,residents);
 assert.equal(okRes.statusCode,200);
 assert.match(okRes.body,/^\/room-media\/[a-f0-9-]+$/);
}

// 2. Accounts: 8-char registration, 6-char legacy sign-in, busy error
{
 const dir=mkdtempSync(join(tmpdir(),'vp-sec-'));
 const dbPath=join(dir,'acc.sqlite');
 try{
  delete process.env.ADMIN_PASSWORD;
  const store=accounts(dbPath);
  assert.ok(!await store.login({nick:'ShortPw',password:'123456',register:true}));
  assert.equal(await store.login({nick:'LongPwUser',password:'12345678',register:true}),'LongPwUser');

  // Seed legacy 6-char user directly and confirm sign-in still works
  const db=new DatabaseSync(dbPath);
  const salt=randomUUID();
  db.prepare('INSERT INTO users(name,salt,hash) VALUES(?,?,?)').run('LegacySix',salt,scryptSync('abc123',salt,64));
  db.close();
  assert.equal(await store.login({nick:'LegacySix',password:'abc123',register:false}),'LegacySix');

  // Exhaust concurrency slots -> city/auth-busy
  const pending=Array.from({length:4},()=>store.login({nick:'LongPwUser',password:'12345678'}));
  await assert.rejects(()=>store.login({nick:'LongPwUser',password:'12345678'}),err=>err.code==='city/auth-busy');
  await Promise.all(pending);

  // Account roles & DB-backed apartment homes
  assert.equal(store.role('LongPwUser'),'player');
  const savedHome=store.homes.set('id-1',{id:'home:abc',building:'amber'});
  assert.deepEqual(savedHome,{id:'home:abc',building:'amber'});
  const ignoredOverwrite=store.homes.set('id-1',{id:'home:xyz',building:'ivy'});
  assert.deepEqual(ignoredOverwrite,{id:'home:abc',building:'amber'});
  const reopened=accounts(dbPath);
  assert.deepEqual(reopened.homes.all(),{'id-1':{id:'home:abc',building:'amber'}});
  process.env.ADMIN_PASSWORD=randomUUID();
  const withAdmin=accounts(dbPath);
  assert.equal(withAdmin.role('4k4za'),'admin');
  delete process.env.ADMIN_PASSWORD;
 }finally{rmSync(dir,{recursive:true,force:true})}
}

// 3. Cross-floor hug rejection
{
 const a={id:'a',space:'street',x:0,z:100,floorY:0};
 const b={id:'b',space:'street',x:0.5,z:100,floorY:7.7};
 const c={id:'c',space:'street',x:0.5,z:100,floorY:0.2};
 const game=hugs({residents:new Map()});
 assert.equal(game.within(a,b),false);
 assert.equal(game.within(a,c),true);
}

// 4. Stock stall proximity + compaDrink cooldown
{
 const calls=[];
 const sent=[];
 const socket={readyState:1,send:m=>sent.push(JSON.parse(m))};
 const p={id:'a',nick:'Alice',space:'street',x:0,z:0,item:'compa'};
 const residents=new Map([['a',{p,socket}]]);
 const users={
  buy:{run:async()=>{calls.push('buy');return {changes:1,stock:{coins:0,bottles:1,sips:0,coffees:0,coffeeSips:0}}}},
  sip:{run:async()=>{calls.push('sip');return {changes:1,stock:{coins:0,bottles:1,sips:1,coffees:0,coffeeSips:0}}}},
  stock:{get:async()=>({coins:0,bottles:1,sips:0,coffees:0,coffeeSips:0})}
 };
 const s=stock({residents,users});
 const conn={id:'a',p,socket,pendingStock:0,lastBuy:0,lastCompa:0,inventory:{coins:1,bottles:1,sips:0,coffees:0,coffeeSips:0}};
 s.handlers.buy(conn,null,5000);
 assert.equal(calls.length,0);
 p.x=64;p.z=21.65;
 s.handlers.buy(conn,null,5000);
 s.handlers.buy(conn,null,5200);
 s.handlers.compaDrink(conn,null,5000);
 s.handlers.compaDrink(conn,null,5500);
 await new Promise(r=>setTimeout(r,20));
 assert.deepEqual(calls,['buy','sip']);
}

// 5. Arena-queue rejects cross-map spoof
{
 const sent=[];
 const socket={readyState:1,send:m=>sent.push(JSON.parse(m))};
 const p={id:'a',space:'street',x:0,z:100};
 const residents=new Map([['a',{p,socket}]]);
 const a=arena({residents});
 a.requestQueue({id:'a',p,socket},{x:-46,z:-20});
 assert.equal(p.x,0);
 assert.equal(p.z,100);
 assert.equal(sent.at(-1)?.type,'notice');
}

console.log('Security, upload limit, auth busy/min-length, cross-floor hugs, stall proximity, and arena anti-spoof passed');
