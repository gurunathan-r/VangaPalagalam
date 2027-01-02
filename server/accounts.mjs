import {DatabaseSync} from 'node:sqlite';
import {randomUUID,scrypt,scryptSync,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
const derive=promisify(scrypt);
export function accounts(path){
 const db=new DatabaseSync(path);
 db.exec('CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY COLLATE NOCASE,salt TEXT,hash BLOB,ms INTEGER DEFAULT 0,coins INTEGER DEFAULT 0,bottles INTEGER DEFAULT 0,sips INTEGER DEFAULT 0)');
 const columns=new Set(db.prepare('PRAGMA table_info(users)').all().map(column=>column.name));
 if(!columns.has('coffees'))db.exec('ALTER TABLE users ADD COLUMN coffees INTEGER NOT NULL DEFAULT 0');
 if(!columns.has('coffeeSips'))db.exec('ALTER TABLE users ADD COLUMN coffeeSips INTEGER NOT NULL DEFAULT 0');
 if(!columns.has('role'))db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'player'");
 db.exec('CREATE TABLE IF NOT EXISTS homes(identity TEXT PRIMARY KEY,id TEXT NOT NULL,building TEXT NOT NULL)');
 const add=db.prepare("INSERT OR IGNORE INTO users(name,salt,hash,role) VALUES(?,?,?,'player')");
 const password=process.env.ADMIN_PASSWORD;
 if(password){
  if(password.length<12||password.length>128)throw new Error('ADMIN_PASSWORD must be 12–128 characters');
  const salt=randomUUID();
  db.prepare("INSERT INTO users(name,salt,hash,role) VALUES(?,?,?,'admin') ON CONFLICT(name) DO UPDATE SET salt=excluded.salt,hash=excluded.hash,role='admin'")
   .run('4k4za',salt,scryptSync(password,salt,64))
 }else{
  db.prepare("UPDATE users SET role='admin' WHERE lower(name)='4k4za' AND role!='admin'").run();
  if(!db.prepare('SELECT 1 FROM users WHERE name=?').get('4k4za')){
   console.warn('Admin login unavailable. Set ADMIN_PASSWORD to initialize the reserved account.')
  }
 }
 const getRole=db.prepare('SELECT role FROM users WHERE name=?');
 const allHomes=db.prepare('SELECT identity,id,building FROM homes');
 const insertHome=db.prepare('INSERT OR IGNORE INTO homes(identity,id,building) VALUES(?,?,?)');
 const getHome=db.prepare('SELECT id,building FROM homes WHERE identity=?');
 const leaderboard=db.prepare("SELECT name,ms FROM users WHERE role!='admin' AND lower(name) NOT IN ('test1') ORDER BY ms DESC,name LIMIT ?");
 let busy=0;
 return {
  async login({nick,password,register}={}){
   const minLength=register===true?8:6;
   if(typeof nick!=='string'||!/^[a-z0-9_]{3,22}$/i.test(nick)||typeof password!=='string'||password.length<minLength||password.length>128)return;
   if(busy>=4)throw Object.assign(new Error('Sign-in is busy'),{code:'city/auth-busy'});
   if(register===true&&nick.toLowerCase()==='4k4za')return;
   const row=db.prepare('SELECT name,salt,hash FROM users WHERE name=?').get(nick);
   const salt=row?.salt??randomUUID();
   busy++;
   try{
    const hash=await derive(password,salt,64);
    if(register===true)return !row&&add.run(nick,salt,hash).changes?nick:null;
    if(row&&timingSafeEqual(hash,row.hash))return row.name
   }finally{busy--}
  },
  role(name){return getRole.get(name)?.role??'player'},
  homes:{
   all(){
    const result={};
    for(const row of allHomes.all())result[row.identity]={id:row.id,building:row.building};
    return result
   },
   set(identity,home){
    insertHome.run(identity,home.id,home.building);
    const row=getHome.get(identity);
    return row?{id:row.id,building:row.building}:home
   }
  },
  save:db.prepare('UPDATE users SET ms=ms+? WHERE name=?'),
  board:{all:(limit=100)=>leaderboard.all(limit)},
  stock:db.prepare('SELECT coins,bottles,sips,coffees,coffeeSips FROM users WHERE name=?'),
  score:db.prepare('UPDATE users SET coins=coins+1 WHERE name=?'),
  buyCoffee:db.prepare('UPDATE users SET coins=coins-1,coffees=coffees+1 WHERE name=? AND coins>=1'),
  drinkCoffee:db.prepare('UPDATE users SET coffees=coffees-(coffeeSips=4),coffeeSips=(coffeeSips+1)%5 WHERE name=? AND coffees>0'),
  buy:db.prepare('UPDATE users SET coins=coins-1,bottles=bottles+1 WHERE name=? AND coins>=1'),
  sip:db.prepare('UPDATE users SET bottles=bottles-(sips=2),sips=(sips+1)%3 WHERE name=? AND bottles>0')
 }
}
