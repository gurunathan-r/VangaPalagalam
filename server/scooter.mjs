export function scooters(residents,send){
 const player=id=>residents.get(id)?.p;
 function follow(p){
  const driver=player(p.driver);
  if(!driver||driver===p)return;
  p.x=driver.x-.45*Math.sin(driver.yaw);
  p.z=driver.z-.45*Math.cos(driver.yaw);
  p.yaw=driver.yaw;p.kph=driver.kph
 }
 function leave(p){
  const driver=player(p.driver);
  if(!driver){delete p.driver;delete p.kph;return}
  const rear=player(driver.passenger);
  if(rear){follow(rear);delete rear.driver;delete rear.kph;delete driver.passenger}
  if(driver===p){delete p.driver;delete p.kph}
 }
 function request(p,data,now){
  const r=residents.get(p.id);
  const notice=text=>send(r.socket,'notice',text);
  if(p.space!=='street'||p.game!=null)return;
  if(data?.action==='leave'){leave(p);return}
  if(data?.action==='horn'&&p.driver===p.id&&now-(r.hornAt||0)>800){
   r.hornAt=now;
   for(const other of residents.values())if(other.p.space==='street'&&Math.hypot(other.p.x-p.x,other.p.z-p.z)<35)
    send(other.socket,'horn',{id:p.id});
   return
  }
  if(p.driver)return;
  if(data?.action==='spawn'){
   if(now-(r.spawnAt||0)<2000)return notice('Wait a moment before spawning again.');
   r.spawnAt=now;p.driver=p.id;p.kph=0;
   if(Number.isFinite(data.yaw))p.yaw=data.yaw
  }else if(data?.action==='join'){
   const d=player(data.driver);
   if(!d||d===p||d.driver!==d.id||d.space!=='street'||d.passenger||d.kph>1||Math.hypot(p.x-d.x,p.z-d.z)>2.6)
    return notice('Move closer to a stopped scooter with a free seat.');
   d.passenger=p.id;p.driver=d.id;follow(p)
  }else return;
  p.item='hand';p.action='Stand';p.lift=0;r.arenaRequested=false
 }
 return {request,follow,leave}
}
