type Stock={coins:number,coffees:number,coffeeSips:number,bottles:number,sips:number};
let stock:Stock={coins:0,coffees:0,coffeeSips:0,bottles:0,sips:0};
export function syncStock(next:Stock){stock=next}
export function marketStock(){return stock}
export function buyBottle(){
 if(!stock.coins)return false;
 stock.coins--;stock.bottles++;
 window.dispatchEvent(new Event('buy-compa'));return true
}
export function drinkBottle(){
 if(!stock.bottles)return false;
 stock.sips=(stock.sips+1)%3;
 if(!stock.sips)stock.bottles--;
 return true
}
