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
 assert.equal(rotated.board.all()[0].ms,60000);
 delete process.env.ADMIN_PASSWORD;
 const reopened=accounts(path);
 assert.equal(await reopened.login({nick:'player',password}),'Player');
 console.log('Reserved name, login, password rotation and saved progress passed')
}finally{rmSync(dir,{recursive:true,force:true})}
