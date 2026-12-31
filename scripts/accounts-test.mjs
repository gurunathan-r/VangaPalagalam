import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {accounts} from '../server/accounts.mjs';

const dir=mkdtempSync(join(tmpdir(),'vp-accounts-'));
const path=join(dir,'test.sqlite');
try{
 delete process.env.ADMIN_PASSWORD;
 const password=randomUUID(),nick='4k4za';
 const fresh=accounts(path);
 assert.ok(!await fresh.login({nick:'4K4ZA',password,register:true}));
 assert.equal(await fresh.login({nick:'Player',password,register:true}),'Player');
 process.env.ADMIN_PASSWORD=password;
 const first=accounts(path);
 assert.equal(await first.login({nick,password}),nick);
 first.score.run(nick);
 first.save.run(60000,nick);
 process.env.ADMIN_PASSWORD=randomUUID();
 const rotated=accounts(path);
 assert.ok(!await rotated.login({nick,password}));
 assert.equal(await rotated.login({nick,password:process.env.ADMIN_PASSWORD}),nick);
 assert.equal(rotated.stock.get(nick).coins,1);
 assert.equal(rotated.buyCoffee.run(nick).changes,1);
 assert.equal(rotated.buyCoffee.run(nick).changes,0);
 assert.equal(rotated.stock.get(nick).coins,0);
 assert.deepEqual(rotated.board.all(1).map(row=>row.name),['Player']);
 delete process.env.ADMIN_PASSWORD;
 const reopened=accounts(path);
 assert.equal(reopened.stock.get(nick).coffees,1);
 assert.equal(reopened.drinkCoffee.run(nick).changes,1);
 const resumed=accounts(path);
 assert.equal(resumed.stock.get(nick).coffeeSips,1);
 for(let i=1;i<5;i++){
  assert.equal(resumed.stock.get(nick).coffees,1);
  assert.equal(resumed.drinkCoffee.run(nick).changes,1)
 }
 assert.equal(resumed.stock.get(nick).coffeeSips,0);
 assert.equal(resumed.stock.get(nick).coffees,0);
 assert.equal(resumed.drinkCoffee.run(nick).changes,0);
 assert.equal(await reopened.login({nick:'player',password}),'Player');
 console.log('Reserved name, login, password rotation and saved progress passed')
}finally{rmSync(dir,{recursive:true,force:true})}
