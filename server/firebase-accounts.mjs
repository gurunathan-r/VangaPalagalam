import {applicationDefault,cert,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {FieldValue,getFirestore} from 'firebase-admin/firestore';

const adminName='4k4za';
export const accountId=name=>'city_'+name.toLowerCase();
export const accountEmail=name=>accountId(name)+'@accounts.linden.invalid';
export const emptyStock={coins:0,bottles:0,sips:0,coffees:0,coffeeSips:0};
const stockFrom=data=>Object.fromEntries(Object.entries(emptyStock).map(([key,value])=>[key,data[key]??value]));

export function connectFirebase(){
 const projectId=process.env.FIREBASE_PROJECT_ID;
 if(!projectId)throw new Error('Set FIREBASE_PROJECT_ID.');
 const credential=process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  ?cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON))
  :applicationDefault();
 const app=initializeApp({projectId,credential});
 return {auth:getAuth(app),profiles:getFirestore(app).collection('cityResidents')};
}

async function findUser(auth,uid){
 try{return await auth.getUser(uid)}
 catch(error){if(error.code!=='auth/user-not-found')throw error}
}

export async function firebaseAccounts(){
 const apiKey=process.env.FIREBASE_WEB_API_KEY;
 if(!apiKey)throw new Error('Set FIREBASE_WEB_API_KEY.');
 const {auth,profiles}=connectFirebase();
 const db=profiles.firestore;
 const homesCol=db.collection('cityHomes');
 const ref=name=>profiles.doc(accountId(name));
 const ensureProfile=async user=>{
  const doc=profiles.doc(user.uid);
  const role=user.uid===accountId(adminName)?'admin':'player';
  try{await doc.create({name:user.displayName,ms:0,role,...emptyStock})}
  catch(error){
   if(error.code!==6)throw error;
   if(role==='admin')await doc.update({role:'admin'}).catch(()=>{});
  }
 };
 const password=process.env.ADMIN_PASSWORD;
 if(password){
  if(password.length<12||password.length>128)throw new Error('ADMIN_PASSWORD must be 12–128 characters');
  const uid=accountId(adminName),email=accountEmail(adminName);
  const user=await findUser(auth,uid)
   ?await auth.updateUser(uid,{email,password,displayName:adminName})
   :await auth.createUser({uid,email,password,displayName:adminName});
  await ensureProfile(user);
 }
 let busy=0;
 const mutate=async(name,change)=>profiles.firestore.runTransaction(async transaction=>{
  const doc=ref(name);
  const snapshot=await transaction.get(doc);
  if(!snapshot.exists)throw new Error('Missing city resident profile.');
  const stock=stockFrom(snapshot.data());
  const update=change(stock);
  if(update)transaction.update(doc,update);
  return {changes:update?1:0,stock:{...stock,...update}};
 });
 return {
  async login({nick,password,register}={}){
   const minLength=register===true?8:6;
   if(typeof nick!=='string'||!/^[a-z0-9_]{3,22}$/i.test(nick)||typeof password!=='string'||password.length<minLength||password.length>128)return;
   if(busy>=4)throw Object.assign(new Error('Sign-in is busy'),{code:'city/auth-busy'});
   const uid=accountId(nick),email=accountEmail(nick);
   if(register===true&&nick.toLowerCase()===adminName)return;
   busy++;
   try{
    let user;
    if(register===true){
     try{user=await auth.createUser({uid,email,password,displayName:nick})}
     catch(error){
      if(['auth/uid-already-exists','auth/email-already-exists','auth/invalid-password'].includes(error.code))return;
      throw error;
     }
    }else{
     const emulator=process.env.FIREBASE_AUTH_EMULATOR_HOST;
     const endpoint=(emulator?`http://${emulator}/identitytoolkit.googleapis.com`:'https://identitytoolkit.googleapis.com')+'/v1/accounts:signInWithPassword';
     const response=await fetch(endpoint+'?'+new URLSearchParams({key:apiKey}),{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email,password,returnSecureToken:true}),signal:AbortSignal.timeout(8000)
     });
     if(response.status===429)throw Object.assign(new Error('Firebase sign-in throttled'),{code:'city/auth-throttled'});
     if(response.status===400){
      const code=(await response.json()).error?.message;
      if(code?.startsWith('TOO_MANY_ATTEMPTS_TRY_LATER')){
       throw Object.assign(new Error('Firebase sign-in throttled'),{code:'city/auth-throttled'});
      }
      return;
     }
     if(!response.ok)throw new Error('Firebase sign-in failed with HTTP '+response.status);
     if((await response.json()).localId!==uid)return;
     user=await auth.getUser(uid);
    }
    if(user.disabled||accountId(user.displayName??'')!==uid)return;
    await ensureProfile(user);
    return user.displayName;
   }finally{busy--}
  },
  async role(name){
   const snapshot=await ref(name).get();
   if(!snapshot.exists)return 'player';
   const role=snapshot.get('role');
   return role==='admin'?'admin':'player';
  },
  homes:{
   async all(){
    const snapshot=await homesCol.get();
    const result={};
    for(const doc of snapshot.docs){
     const {id,building}=doc.data();
     if(typeof id==='string'&&typeof building==='string')result[doc.id]={id,building};
    }
    return result
   },
   async set(identity,home){
    const doc=homesCol.doc(identity);
    try{await doc.create({id:home.id,building:home.building});return home}
    catch(error){
     if(error.code!==6)throw error;
     const existing=(await doc.get()).data();
     return existing?{id:existing.id,building:existing.building}:home
    }
   }
  },
  save:{run:(ms,name)=>ref(name).update({ms:FieldValue.increment(ms)})},
  board:{async all(limit=100){
   const snapshot=await profiles.orderBy('ms','desc').limit(limit+5).get();
   return snapshot.docs.filter(doc=>doc.get('role')!=='admin'&&doc.id!==accountId(adminName)&&doc.id!==accountId('test1')).slice(0,limit)
    .map(doc=>{const {name,ms}=doc.data();return {name,ms}});
  }},
  stock:{async get(name){return stockFrom((await ref(name).get()).data())}},
  score:{run:name=>mutate(name,stock=>({coins:stock.coins+1}))},
  buyCoffee:{run:name=>mutate(name,stock=>stock.coins>=1&&{coins:stock.coins-1,coffees:stock.coffees+1})},
  drinkCoffee:{run:name=>mutate(name,stock=>stock.coffees>0&&{coffees:stock.coffees-Number(stock.coffeeSips===4),coffeeSips:(stock.coffeeSips+1)%5})},
  buy:{run:name=>mutate(name,stock=>stock.coins>=1&&{coins:stock.coins-1,bottles:stock.bottles+1})},
  sip:{run:name=>mutate(name,stock=>stock.bottles>0&&{bottles:stock.bottles-Number(stock.sips===2),sips:(stock.sips+1)%3})}
 };
}
