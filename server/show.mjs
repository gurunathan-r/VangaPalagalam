export const defaults={
 stage:true,club:true,stageLights:true,clubLights:true,stageLasers:true,clubLasers:true,
 strobe:true,clubStrobe:true,stageChill:false,clubChill:false,disco:true,floor:true,
 autoFireworks:true,burst:0,citywide:false,shape:'mixed',duration:12,snow:true,sky:'auto',slow:900,pin:''
};
export const shapes=['mixed','ring','willow','crackle','double','peony'];
export const durations=[6,12,30,60];
export function updateShow(show,data,now){
 for(const key of Object.keys(defaults)){
  if(key!=='citywide'&&typeof defaults[key]==='boolean'&&typeof data[key]==='boolean')show[key]=data[key]
 }
 if(data.burst===true){
  show.burst=now;
  show.citywide=data.citywide===true;
  show.shape=shapes.includes(data.shape)?data.shape:'mixed';
  show.duration=durations.includes(data.duration)?data.duration:12
 }else if(data.burst===false){show.burst=0;show.autoFireworks=false}
}
