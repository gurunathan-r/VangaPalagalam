import {send} from '../safe.mjs';

export function stock({residents,users}){
 const stockWrites=new Map();
 function changeStock(conn,action,onResult){
  const {p,socket}=conn;
  if(conn.pendingStock>=16)return;
  conn.pendingStock++;
  const name=p.nick;
  const write=(stockWrites.get(name)??Promise.resolve()).then(async()=>{
   const result=await users[action].run(name);
   conn.inventory=result.stock??await users.stock.get(name);
   send(socket,'stock',conn.inventory);
   if(socket.readyState===1)onResult?.(result.changes);
  }).catch(error=>{
   console.error('Could not update inventory:',error.code??error.message);
   send(socket,'notice','Could not update inventory. Try again.');
  }).finally(()=>{
   conn.pendingStock--;
   if(stockWrites.get(name)===write)stockWrites.delete(name);
  });
  stockWrites.set(name,write);
 }
 function buy(conn,data,now=Date.now()){
  const {p,socket}=conn;
  if(p.space!=='street'||Math.hypot(p.x-64,p.z-21.65)>4.5)return send(socket,'notice','Buy Compa at the Market Square stall.');
  if(now-(conn.lastBuy??0)<700)return;
  conn.lastBuy=now;
  changeStock(conn,'buy');
 }
 function buyCoffee(conn,data,now){
  const {p,socket}=conn;
  if(p.space!=='cafe'||Math.hypot(p.x-.4,p.z+6.28)>2.85)return send(socket,'notice','Order coffee at Mira’s counter.');
  if(now-conn.lastOrder<700)return;
  conn.lastOrder=now;
  changeStock(conn,'buyCoffee',changed=>{
   if(!changed)return send(socket,'notice','Filter coffee costs 1 coin. Score a basket to earn one.');
   p.item='coffee';send(socket,'coffeeReady',null);
  });
 }
 function drinkCoffee(conn,data,now){
  const {id,p}=conn;
  if(p.item!=='coffee'||now-conn.lastCoffee<1450)return;
  conn.lastCoffee=now;
  changeStock(conn,'drinkCoffee',changed=>{
   if(!changed)return;
   if(!conn.inventory.coffees&&p.item==='coffee')p.item='hand';
   for(const other of residents.values())if(other.p.space===p.space)send(other.socket,'coffeeSip',{id,space:p.space});
  });
 }
 function compaDrink(conn,data,now){
  const {id,p}=conn;
  if(p.item!=='compa'||now-(conn.lastCompa??0)<1300)return;
  conn.lastCompa=now;
  changeStock(conn,'sip',changed=>{
   if(!changed)return;
   if(!conn.inventory.bottles&&p.item==='compa')p.item='hand';
   for(const other of residents.values())if(other.p.id!==id&&other.p.space===p.space)send(other.socket,'compaDrink',{id,space:p.space,item:5});
  });
 }
 return {stockWrites,changeStock,handlers:{buy,buyCoffee,drinkCoffee,compaDrink}}
}
