type Stock={coins:number,bottles:number,sips:number};
const key='compa-stock';
const valid=(value:unknown)=>Number.isSafeInteger(value)&&Number(value)>=0;
export function marketStock():Stock{
 try{
  const stock=JSON.parse(localStorage.getItem(key)??'null');
  if(stock&&valid(stock.coins)&&valid(stock.bottles))return {...stock,sips:stock.bottles&&[1,2].includes(stock.sips)?stock.sips:0}
 }catch{}
 const coins=Number(localStorage.getItem('compa-coins')??10);
 return {coins:valid(coins)?coins:10,bottles:0,sips:0}
}
function save(stock:Stock){localStorage.setItem(key,JSON.stringify(stock))}
export function buyBottle(){
 const stock=marketStock();if(stock.coins<2)return false;
 save({...stock,coins:stock.coins-2,bottles:stock.bottles+1});return true
}
export function drinkBottle(){
 const stock=marketStock();if(!stock.bottles)return false;
 const sips=(stock.sips+1)%3;
 save({...stock,sips,bottles:stock.bottles-(sips===0?1:0)});return true
}
export function earnBasketCoins(){const stock=marketStock();save({...stock,coins:stock.coins+2})}
