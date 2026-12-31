import {DatabaseSync} from 'node:sqlite';
import {accountEmail,accountId,connectFirebase,emptyStock} from '../server/firebase-accounts.mjs';

const source=process.argv[2];
if(!source)throw new Error('Usage: node scripts/migrate-firebase.mjs <residents.sqlite>');
const db=new DatabaseSync(source,{readOnly:true});
const rows=db.prepare('SELECT * FROM users').all();
db.close();
const {auth,profiles}=connectFirebase();
let imported=0;
for(const row of rows){
 const uid=accountId(row.name),email=accountEmail(row.name);
 let existing;
 try{existing=await auth.getUser(uid)}
 catch(error){if(error.code!=='auth/user-not-found')throw error}
 if(existing&&existing.email!==email)throw new Error('Conflicting Firebase account for '+row.name);
 if(!existing){
  const result=await auth.importUsers([{
   uid,email,displayName:row.name,passwordHash:Buffer.from(row.hash),passwordSalt:Buffer.from(row.salt,'utf8')
  }],{hash:{algorithm:'STANDARD_SCRYPT',memoryCost:16384,parallelization:1,blockSize:8,derivedKeyLength:64}});
  if(result.failureCount)throw new Error('Firebase Auth import failed for '+row.name+': '+result.errors[0].error.code);
 }
 const stock=Object.fromEntries(Object.entries(emptyStock).map(([key,value])=>[key,row[key]??value]));
 try{await profiles.doc(uid).create({name:existing?.displayName??row.name,ms:row.ms??0,...stock});imported++}
 catch(error){if(error.code!==6)throw error}
}
console.log(`Processed ${rows.length} accounts and created ${imported} profiles.`);
