import {cityOpensAt} from '../../shared/city-launch.mjs';

export function startLaunchScreen(openLogin:()=>void){
 const gate=document.querySelector<HTMLDialogElement>('#city-launch')!;
 const login=document.querySelector<HTMLDialogElement>('#login')!;
 const signIn=document.querySelector<HTMLFormElement>('#signin')!;
 const mode=document.querySelector<HTMLSelectElement>('#mode')!;
 const username=document.querySelector<HTMLInputElement>('#username')!;
 const password=document.querySelector<HTMLInputElement>('#password')!;
 const heading=signIn.querySelector('h2')!;
 const back=document.querySelector<HTMLButtonElement>('#launch-back')!;
 const host=gate.querySelector<HTMLButtonElement>('button')!;
 const clock=gate.querySelector<HTMLTimeElement>('time')!;
 const digits=[...clock.querySelectorAll('strong')];
 let interval:number|undefined;
 let opened=false;

 function finish(){
  if(opened)return;
  opened=true;
  window.clearInterval(interval);
  gate.close();
  heading.textContent='Welcome to the city';
  mode.closest('label')!.hidden=false;
  username.readOnly=false;
  back.hidden=true;
  if(!login.open)openLogin();
 }

 function tick(){
  const remaining=Math.max(0,Math.ceil((cityOpensAt-Date.now())/1000));
  if(!remaining){finish();return}
  const hours=Math.floor(remaining/3600);
  const minutes=Math.floor(remaining/60)%60;
  const seconds=remaining%60;
  const values=[hours,minutes,seconds].map(n=>String(n).padStart(2,'0'));
  digits.forEach((digit,i)=>{if(digit.textContent!==values[i])digit.textContent=values[i]});
  clock.dateTime=`PT${hours}H${minutes}M${seconds}S`;
 }

 host.onclick=()=>{
  gate.close();
  heading.textContent='Early sign-in';
  mode.selectedIndex=0;
  mode.closest('label')!.hidden=true;
  username.readOnly=false;
  password.autocomplete='current-password';
  back.hidden=false;
  openLogin();
  if(username.value.trim())password.focus();
  else username.focus();
 };
 back.onclick=()=>{
  login.close();
  password.value='';
  document.getElementById('error')!.textContent='';
  gate.showModal();
  tick();
 };
 gate.oncancel=event=>event.preventDefault();
 if(Date.now()<cityOpensAt)gate.showModal();
 tick();
 if(!opened)interval=window.setInterval(tick,250);
 return ()=>{
  opened=true;
  window.clearInterval(interval);
  gate.close();
 };
}
