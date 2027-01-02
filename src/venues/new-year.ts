const istOffset=19800;
export const finaleSeconds=240;

export function newYearAt(clock:number){
 const year=new Date((clock+istOffset)*1000).getUTCFullYear();
 const midnight=Date.UTC(year,0,1)/1000-istOffset;
 const age=clock-midnight;
 if(age<finaleSeconds)return {year,remaining:0,finaleAge:age};
 return {year:year+1,remaining:Math.ceil(Date.UTC(year+1,0,1)/1000-istOffset-clock),finaleAge:null}
}

export function countdownText({year,remaining,finaleAge}:ReturnType<typeof newYearAt>){
  const days=Math.floor(remaining/86400);
  const time=[Math.floor(remaining/3600)%24,Math.floor(remaining/60)%60,remaining%60].map(n=>String(n).padStart(2,'0')).join(':');
  const heading=finaleAge===null?`NEW YEAR ${year} · IST`:`HAPPY NEW YEAR ${year}`;
  return {heading,time:(days?days+'d  ':'')+time}
}
