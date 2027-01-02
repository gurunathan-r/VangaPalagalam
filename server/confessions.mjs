import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {FieldValue,getFirestore} from 'firebase-admin/firestore';

const pageSize=50,commentLimit=30;
const categories=['crush','racing','secrets'],colors=['lilac','peach','mint','butter'];
const postId=value=>typeof value==='string'&&/^[a-f0-9-]{36}$/.test(value);
const voterId=(identity,id)=>createHash('sha256').update(identity+':'+id).digest('hex');
const pack=(id,data,vote=0,admin=false)=>({
 id,text:data.text,createdAt:data.createdAt,category:categories.includes(data.category)?data.category:null,
 color:colors.includes(data.color)?data.color:null,...(admin?{reports:data.reports??0}:{}),
 up:data.up??0,down:data.down??0,comments:data.comments??0,vote
});
const reactions=(post,previous,next)=>({
 up:post.up+Number(next===1)-Number(previous===1),
 down:post.down+Number(next===-1)-Number(previous===-1)
});

function cloudStorage(){
 const db=getFirestore(),posts=db.collection('cityConfessions');
 const ballot=(post,identity)=>post.collection('votes').doc(voterId(identity,post.id));
 return {
  async list(identity,admin){
   const page=await posts.orderBy('createdAt','desc').limit(pageSize).get();
   const voted=page.docs.filter(doc=>doc.get('up')||doc.get('down'));
   const ballots=voted.length?await db.getAll(...voted.map(doc=>ballot(doc.ref,identity))):[];
   const votes=new Map(ballots.map(doc=>[doc.ref.parent.parent.id,doc.get('value')??0]));
   return page.docs.map(doc=>pack(doc.id,doc.data(),votes.get(doc.id),admin))
  },
  add:(id,text,createdAt,category,color)=>posts.doc(id).create({text,createdAt,category,color}),
  report(id,identity){
   const post=posts.doc(id),report=post.collection('reports').doc(voterId(identity,id));
   return db.runTransaction(async tx=>{
    const [entry,prior]=await tx.getAll(post,report);
    if(!entry.exists)return false;
    if(!prior.exists){tx.create(report,{createdAt:Date.now()});tx.update(post,{reports:FieldValue.increment(1)})}
    return true
   })
  },
  remove:id=>db.recursiveDelete(posts.doc(id)),
  async vote(id,identity,value){
   const ref=posts.doc(id),key=ballot(ref,identity);
   return db.runTransaction(async tx=>{
    const [post,vote]=await tx.getAll(ref,key);
    if(!post.exists)return null;
    const previous=vote.get('value')??0,next=previous===value?0:value;
    const changes=reactions(pack(id,post.data()),previous,next);
    if(next)tx.set(key,{value:next});else tx.delete(key);
    tx.update(ref,changes);
    return {id,...changes,vote:next}
   })
  },
  async comments(id){
   const ref=posts.doc(id),post=await ref.get();
   if(!post.exists)return null;
   const page=await ref.collection('comments').orderBy('createdAt','desc').limit(commentLimit).get();
   return {id,count:post.get('comments')??0,entries:page.docs.map(doc=>doc.data()).reverse()}
  },
  async comment(id,text,createdAt){
   const ref=posts.doc(id),entry=ref.collection('comments').doc();
   return db.runTransaction(async tx=>{
    if(!(await tx.get(ref)).exists)return false;
    tx.create(entry,{text,createdAt});
    tx.update(ref,{comments:FieldValue.increment(1)});
    return true
   })
  }
 }
}

function localStorage(sqlitePath){
 const db=new DatabaseSync(sqlitePath);
 db.exec(`
  PRAGMA foreign_keys=ON;
  CREATE TABLE IF NOT EXISTS confessions(id TEXT PRIMARY KEY, text TEXT NOT NULL, createdAt INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS confessionVotes(post TEXT REFERENCES confessions(id) ON DELETE CASCADE, voter TEXT, value INTEGER, PRIMARY KEY(post,voter));
  CREATE TABLE IF NOT EXISTS confessionComments(id INTEGER PRIMARY KEY, post TEXT REFERENCES confessions(id) ON DELETE CASCADE, text TEXT, createdAt INTEGER);
  CREATE TABLE IF NOT EXISTS confessionReports(post TEXT REFERENCES confessions(id) ON DELETE CASCADE, reporter TEXT, PRIMARY KEY(post,reporter));
  CREATE INDEX IF NOT EXISTS confessionCommentsPost ON confessionComments(post,id);
 `);
 for(const name of ['category','color'])if(!db.prepare('PRAGMA table_info(confessions)').all().some(column=>column.name===name))db.exec('ALTER TABLE confessions ADD COLUMN '+name+' TEXT');
 db.function('cityVoterId',(identity,id)=>voterId(identity,id));
 const page=db.prepare(`SELECT c.id,c.text,c.createdAt,c.category,c.color,
  (SELECT COUNT(*) FROM confessionVotes v WHERE v.post=c.id AND v.value=1) AS up,
  (SELECT COUNT(*) FROM confessionVotes v WHERE v.post=c.id AND v.value=-1) AS down,
  (SELECT COUNT(*) FROM confessionComments cm WHERE cm.post=c.id) AS comments,
  (SELECT COUNT(*) FROM confessionReports rp WHERE rp.post=c.id) AS reports,
  COALESCE((SELECT v.value FROM confessionVotes v WHERE v.post=c.id AND v.voter=cityVoterId(?,c.id)),0) AS vote
  FROM confessions c ORDER BY c.createdAt DESC,c.id LIMIT ?`);
 const find=db.prepare('SELECT id FROM confessions WHERE id=?');
 const add=db.prepare('INSERT INTO confessions(id,text,createdAt,category,color) VALUES(?,?,?,?,?)');
 const report=db.prepare('INSERT OR IGNORE INTO confessionReports VALUES(?,?)');
 const remove=db.prepare('DELETE FROM confessions WHERE id=?');
 const vote=db.prepare('SELECT value FROM confessionVotes WHERE post=? AND voter=?');
 const upsert=db.prepare('INSERT OR REPLACE INTO confessionVotes VALUES(?,?,?)');
 const unvote=db.prepare('DELETE FROM confessionVotes WHERE post=? AND voter=?');
 const tally=db.prepare('SELECT COUNT(CASE WHEN value=1 THEN 1 END) AS up,COUNT(CASE WHEN value=-1 THEN 1 END) AS down FROM confessionVotes WHERE post=?');
 const count=db.prepare('SELECT COUNT(*) AS comments FROM confessionComments WHERE post=?');
 const entries=db.prepare('SELECT text,createdAt FROM confessionComments WHERE post=? ORDER BY id DESC LIMIT ?');
 const comment=db.prepare('INSERT INTO confessionComments(post,text,createdAt) VALUES(?,?,?)');
 return {
  list:(identity,admin)=>page.all(identity,pageSize).map(post=>pack(post.id,post,post.vote,admin)),
  report(id,identity){if(!find.get(id))return false;report.run(id,voterId(identity,id));return true},
  add:(...args)=>add.run(...args),
  remove:id=>remove.run(id),
  vote(id,identity,value){
   if(!find.get(id))return null;
   const key=voterId(identity,id);
   const next=vote.get(id,key)?.value===value?0:value;
   if(next)upsert.run(id,key,next);else unvote.run(id,key);
   return {id,...tally.get(id),vote:next}
  },
  comments:id=>find.get(id)?{id,count:count.get(id).comments,entries:entries.all(id,commentLimit).reverse()}:null,
  comment(id,text,createdAt){return !!find.get(id)&&!!comment.run(id,text,createdAt).changes}
 }
}

export function confessionBoard(sqlitePath,cloud){
 const storage=cloud?cloudStorage():localStorage(sqlitePath);
 const pending=new Set(),cooldowns=new Map();
 return async function handle(identity,admin,data,now,reply){
  const action=data?.action;
  if(!['read','post','remove','vote','comments','comment','report'].includes(action))return;
  if(action==='remove'&&!admin)return;
  const {id,text,value}=data;
  if(action!=='read'&&action!=='post'&&!postId(id))return;
  if(action==='vote'&&value!==1&&value!==-1)return;
  if(pending.has(identity)){reply({error:'Wait for the current request to finish.'});return}
  const writing=action==='post'||action==='comment';
  const limit=action==='post'?500:300,seconds=action==='post'?30:8;
  const cooldownKey=identity+':'+action;
  if(writing){
   if(typeof text!=='string'||!text.trim()||text.length>limit){reply({error:`Write a message of 1–${limit} characters.`});return}
   for(const [key,until] of cooldowns)if(until<=now)cooldowns.delete(key);
   if(cooldowns.has(cooldownKey)){reply({error:`Wait ${seconds} seconds between messages.`});return}
  }
  pending.add(identity);
  try{
   if(action==='report'){
    reply(await storage.report(id,identity)?{action,id}:{error:'This post is no longer available.'});return
   }
   if(action==='vote'){
    const reaction=await storage.vote(id,identity,value);
    reply(reaction?{action,reaction}:{error:'This post is no longer available.'});return
   }
   if(action==='comment'){
    if(!await storage.comment(id,text.trim(),now)){reply({error:'This post is no longer available.'});return}
    cooldowns.set(cooldownKey,now+seconds*1000)
   }
   if(action==='comments'||action==='comment'){
    const thread=await storage.comments(id);
    reply(thread?{action,thread}:{error:'This post is no longer available.'});return
   }
   if(action==='post'){
    await storage.add(randomUUID(),text.trim(),now,categories.includes(data.category)?data.category:null,colors.includes(data.color)?data.color:'lilac');
    cooldowns.set(cooldownKey,now+seconds*1000)
   }
   if(action==='remove')await storage.remove(id);
   reply({action,posts:await storage.list(identity,admin)})
  }catch(error){
   console.error('Confession board request failed:',error.code??'storage error');
   reply({error:'The confession board is temporarily unavailable.'})
  }finally{pending.delete(identity)}
 }
}
