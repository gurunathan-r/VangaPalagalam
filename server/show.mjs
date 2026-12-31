export const defaults={
 movieCues:true,paperAt:0,lightsAt:0,encoreAt:0,
 domeLasers:true,stage:true,club:true,stageLights:true,clubLights:true,stageLasers:true,clubLasers:true,
 strobe:true,clubStrobe:true,stageChill:false,clubChill:false,disco:true,floor:true,stageFlames:true,stagePaperAt:0,
 autoFireworks:true,burst:0,citywide:false,shape:'mixed',duration:12,snow:true,sky:'auto',slow:900,pin:''
};
export const shapes=['mixed','ring','willow','crackle','double','peony'];
export const durations=[6,12,30,60];
export function updateShow(show,data,now){
 for(const key of Object.keys(defaults)){
  if(key!=='citywide'&&typeof defaults[key]==='boolean'&&typeof data[key]==='boolean')show[key]=data[key]
 }
 switch(data.theater){
  case 'papers': show.paperAt=now;break;
  case 'lights': show.lightsAt=now;break;
  case 'sequence': show.paperAt=show.lightsAt=now;show.encoreAt=now+19000;break;
  case 'stop': show.paperAt=show.lightsAt=show.encoreAt=0;break
 }
 if(data.stagePapers===true&&now-show.stagePaperAt>=250)show.stagePaperAt=now;
 if(data.burst===true){
  show.burst=now;
  show.citywide=data.citywide===true;
  show.shape=shapes.includes(data.shape)?data.shape:'mixed';
  show.duration=durations.includes(data.duration)?data.duration:12
 }else if(data.burst===false){show.burst=0;show.autoFireworks=false}
}
