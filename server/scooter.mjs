export function scooters(residents,send){
 const vehicles=new Map();
 const player=id=>residents.get(id)?.p;
 const vehicleOf=p=>vehicles.get(p.scooter);
 function follow(p){
  const driver=player(p.driver);
  if(!driver||driver===p)return;
  p.x=driver.x-.45*Math.sin(driver.yaw);
  p.z=driver.z-.45*Math.cos(driver.yaw);
  p.yaw=driver.yaw;p.kph=driver.kph
 }
 function clearSeat(p){
  delete p.driver;delete p.scooter;delete p.kph;delete p.lean;delete p.wheel;delete p.drift
 }
 function leave(p){
  const driver=player(p.driver);
  if(!driver){clearSeat(p);return}
  if(driver!==p){
   follow(p);delete driver.passenger;clearSeat(p);return
  }
  const rear=player(p.passenger);
  if(rear){follow(rear);clearSeat(rear)}
  delete p.passenger;
  const vehicle=vehicleOf(p);
  if(vehicle)Object.assign(vehicle,{driver:null,x:p.x,z:p.z,yaw:p.yaw});
  clearSeat(p)
 }
 function removeOwned(owner){
  const vehicle=vehicles.get(owner);
  const driver=player(vehicle?.driver);
  if(driver)leave(driver);
  vehicles.delete(owner)
 }
 function disconnect(p){
  leave(p);
  removeOwned(p.id)
 }
 function mount(p,vehicle){
  vehicle.driver=p.id;
  p.driver=p.id;p.scooter=vehicle.owner;p.kph=0;
  p.x=vehicle.x;p.z=vehicle.z;p.yaw=vehicle.yaw
 }
 function request(p,data,now){
  const r=residents.get(p.id);
  const notice=text=>send(r.socket,'notice',text);
  if(data?.action==='lock'){
   const owned=vehicles.get(p.id);
   if(!owned||typeof data.locked!=='boolean')return;
   owned.locked=data.locked;
   return notice(owned.locked?'Scooter locked.':'Scooter unlocked.')
  }
  if(p.space!=='street'||p.game!=null)return;
  if(data?.action==='leave'){leave(p);return}
  if(data?.action==='horn'&&p.driver===p.id&&now-(r.hornAt??-Infinity)>800){
   r.hornAt=now;
   for(const other of residents.values())if(other.p.space==='street'&&Math.hypot(other.p.x-p.x,other.p.z-p.z)<35)
    send(other.socket,'horn',{id:p.id});
   return
  }
  if(p.driver)return;
  if(data?.action==='spawn'){
   if(now-(r.spawnAt??-Infinity)<2000)return notice('Wait a moment before spawning again.');
   r.spawnAt=now;
   const locked=vehicles.get(p.id)?.locked??false;
   removeOwned(p.id);
   const vehicle={owner:p.id,driver:null,locked,x:p.x,z:p.z,yaw:Number.isFinite(data.yaw)?data.yaw:p.yaw};
   vehicles.set(p.id,vehicle);mount(p,vehicle)
  }else if(data?.action==='join'){
   const driver=player(data.driver);
   const vehicle=vehicles.get(data.owner)??(driver?vehicleOf(driver):null);
   if(!vehicle)return notice('That scooter is no longer nearby.');
   if(vehicle.locked&&vehicle.owner!==p.id)return notice('That scooter is locked.');
   if(vehicle.driver){
    const current=player(vehicle.driver);
    if(!current||current.space!=='street'||current.passenger||current.kph>1||Math.hypot(p.x-current.x,p.z-current.z)>2.6)
     return notice('Move closer to a stopped scooter with a free seat.');
    current.passenger=p.id;p.driver=current.id;p.scooter=vehicle.owner;follow(p)
   }else{
    if(Math.hypot(p.x-vehicle.x,p.z-vehicle.z)>2.6)return notice('Move closer to the parked scooter.');
    mount(p,vehicle)
   }
  }else return;
  p.item='hand';p.action='Stand';p.lift=0;r.arenaRequested=false
 }
 return {request,follow,leave,disconnect,snapshot:()=>Array.from(vehicles.values())}
}
