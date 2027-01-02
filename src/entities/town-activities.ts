import {marketStock,buyBottle} from './market-stock';
import * as T from 'three';
import {dress,pose,initial} from './avatar';
import books from '../assets/library-books.json';

import dosa from '../../audio/dialogue/dosa.mp3?url&no-inline';
import sandwich from '../../audio/dialogue/sandwich.mp3?url&no-inline';
import cake from '../../audio/dialogue/cake.mp3?url&no-inline';
import coffee from '../../audio/dialogue/coffee.mp3?url&no-inline';
import soda from '../../audio/dialogue/soda.mp3?url&no-inline';
import menuVoice from '../../audio/dialogue/menu.mp3?url&no-inline';
import dosaTip from '../../audio/dialogue/dosa-tip.mp3?url&no-inline';
import welcomeCafe from '../../audio/dialogue/welcome-cafe.mp3?url&no-inline';
import borrow from '../../audio/dialogue/borrow.mp3?url&no-inline';
import bookTip from '../../audio/dialogue/book-tip.mp3?url&no-inline';
import welcomeLibrary from '../../audio/dialogue/welcome-library.mp3?url&no-inline';

type SpokenLine={text:string,clip:string};
const menu=[
 {name:'Masala dosa',line:{text:'இதோ, சூடான மசாலா தோசை! சட்னியோட சாப்பிடுங்க.',clip:dosa},drink:false}, {name:'Vegetable sandwich',line:{text:'உங்க காய்கறி சாண்ட்விச் தயார். சூடா இருக்கும்போதே சாப்பிடுங்க!',clip:sandwich},drink:false},
 {name:'Banana cake',line:{text:'இதோ வாழைப்பழ கேக். இன்னைக்குக் காலையில்தான் செஞ்சோம்!',clip:cake},drink:false}, {name:'Filter coffee',line:{text:'உங்க ஃபில்டர் காபி தயார். சூடா இருக்கு, பாத்துக் குடிங்க.',clip:coffee},drink:true},
 {name:'Lime soda',line:{text:'இதோ, ஜில்லுனு ஒரு எலுமிச்சை சோடா!',clip:soda},drink:true}
];
export const cafeMenuNames=menu.map(item=>item.name);
type Choice=[string,()=>void];

export function townActivities(scene:T.Scene,pauseInput:()=>void,resumeInput:()=>void,notify:(s:string)=>void,consume:(item:number,drink:boolean)=>void,soundEnabled:()=>boolean,onPurchase:()=>void,onRead:()=>void){
 const dialog=document.createElement('dialog');
 dialog.className='town-dialog';
 dialog.setAttribute('aria-labelledby','activity-title');
 document.body.append(dialog);
 let choices:Choice[]=[];
 let space='street',book:typeof books[number]|undefined,page=0,reading=false;
 const dialogueAudio=new Audio();
 let playback=0;
 function stopSpeech(){playback++;dialogueAudio.pause()}
 function close(){stopSpeech();if(dialog.open)dialog.close();reading=false}
 dialog.addEventListener('close',()=>{if(!dialog.open){stopSpeech();resumeInput()}});
 function panel(title:string,message:string,options:Choice[],tamil?:SpokenLine){
  stopSpeech();
  choices=options;
  const heading=document.createElement('h2'),body=document.createElement('p');
  heading.id='activity-title';heading.textContent=title;body.textContent=message;
  const buttons=options.map(([label,run],i)=>{
   const b=document.createElement('button');b.textContent=(i+1)+'. '+label;b.onclick=run;return b
  });
  const done=document.createElement('button');done.textContent='Close';done.onclick=close;
  dialog.replaceChildren(heading,body,...buttons,done);
  if(!dialog.open){pauseInput();dialog.showModal()}
  if(tamil){
   const subtitle=document.createElement('p');subtitle.lang='ta';subtitle.textContent=tamil.text;
   body.before(subtitle);
   const replay=document.createElement('button');replay.textContent='Replay Tamil voice';
   const status=document.createElement('small');status.setAttribute('role','status');
   done.before(replay,status);
   const speak=()=>{
    stopSpeech();status.textContent='';
    if(!soundEnabled()){status.textContent='Turn on game sound to hear dialogue.';return}
    const current=playback;
    if(dialogueAudio.getAttribute('src')!==tamil.clip)dialogueAudio.src=tamil.clip;
    else dialogueAudio.currentTime=0;
    void dialogueAudio.play().catch(()=>{
     if(current===playback)status.textContent='Tap Replay Tamil voice to play this line.'
    })
   };
   replay.onclick=speak;speak()
  }
  dialog.scrollTop=0;(buttons[0]||done).focus({preventScroll:true})
 }
 window.addEventListener('keydown',e=>{
  if(!dialog.open)return;
  e.stopImmediatePropagation();
  const digit=/^(?:Digit|Numpad)([1-9])$/.exec(e.code);
  if(digit){e.preventDefault();if(!e.repeat)choices[Number(digit[1])-1]?.[1]()}
 },true);
 function coffeeOrder(){
  const coins=marketStock().coins;
  panel('Filter coffee','1 coin per cup · 5 sips · Your balance is '+coins+' coins. '+(coins?'Carry it to a seat or drink it here.':'Score a basket at West End Court to earn a coin.'),
   [...(coins?[['Buy coffee · 1 coin',()=>{close();window.dispatchEvent(new Event('buy-coffee'))}] as Choice]:[]),['Back to menu',order]])
 }
 function order(){
  panel('Juniper Café','What can I get you?',menu.map((item,index)=>[index===3?item.name+" · 1 coin":item.name,()=>{
   if(index===3)return coffeeOrder();
   panel(item.name,'Fresh from the counter.',[[item.drink?'Drink':'Eat',()=>{
    close();consume(index,item.drink);notify((item.drink?'You drank the ':'You ate the ')+item.name.toLowerCase()+'.')
   }],['Choose something else',order]],item.line)
  }]),{text:'என்ன சாப்பிடுறீங்க? தோசை, சாண்ட்விச், கேக் இருக்கு. குடிக்க காபியும் சோடாவும் இருக்கு.',clip:menuVoice})
 }
 function cafe(){
  panel('Mira · Barista','Welcome in. What sounds good?',[
   ['See the menu',order],['Order filter coffee · 1 coin',coffeeOrder],
   ['What do you recommend?',()=>panel('Mira · Barista','Try the dosa while it’s crisp. I like it with filter coffee.',[['Order something',order]],{text:'தோசை மொறுமொறுன்னு இருக்கு. கூட ஒரு ஃபில்டர் காபி குடிச்சா ரொம்ப நல்லா இருக்கும்!',clip:dosaTip})],
   ['Say goodbye',close]
  ],{text:'வாங்க! நான் மீரா. என்ன சாப்பிட விரும்புறீங்க?',clip:welcomeCafe})
 }
 function library(){
  panel('Dev · Librarian','Looking for something to read?',[
   ['How do I borrow a book?',()=>panel('Dev · Librarian','Pick a book from a shelf, then take a seat at the reading table. I’ll put it back when you leave.',[['Thanks',close]],{text:'அலமாரியிலிருந்து ஒரு புத்தகத்தை எடுத்துக்கோங்க. அங்க மேசைக்குப் பக்கத்துல உட்கார்ந்து படிக்கலாம். நீங்க கிளம்பும்போது நானே அதைத் திருப்பி வச்சிடுவேன்.',clip:borrow})],
   ['Recommend a story',()=>panel('Dev · Librarian','Try The Tale of Two Bad Mice. Two mice find a perfect little dinner with one rather large problem.',[['Thanks',close]],{text:'இரண்டு சுட்டி எலிகளோட கதையைப் படிச்சுப் பாருங்க. பொம்மை வீட்டுல அவங்களுக்கு ஒரு விருந்து கிடைக்குது. ஆனா அதுல ஒரு சிக்கல்!',clip:bookTip})],
   ['Say goodbye',close]
  ],{text:'வணக்கம்! என் பெயர் தேவ். படிக்க ஏதாவது புத்தகம் தேடுறீங்களா?',clip:welcomeLibrary})
 }
 function shelf(){
  const options:Choice[]=books.map(b=>[b.title,()=>{book=b;page=0;close();notify('Borrowed '+b.title+'. Sit at the reading table to open it.')}]);
  if(book)options.push(['Return '+book.title,()=>{book=undefined;close();notify('Book returned.')}]);
  panel('Library shelves',book?'Carrying '+book.title+'. Choose another to exchange it.':'Choose a book to take to the reading table.',options)
 }
 function read(){
  if(!book||space!=='library')return;
  reading=true;onRead();
  const paragraphs=book.text.split('\n\n'),pages=Math.ceil(paragraphs.length/3);
  const options:Choice[]=[];
  if(page+1<pages)options.push(['Next page',()=>{page++;read()}]);
  if(page>0)options.push(['Previous page',()=>{page--;read()}]);
  panel(book.title,book.author+' · '+(page+1)+' / '+pages+'\n\n'+paragraphs.slice(page*3,page*3+3).join('\n\n'),options)
 }
 function market(){
  const {coins}=marketStock();
  const options:Choice[]=coins>=1?[['Buy a bottle · 1 coin',()=>{
   if(!buyBottle()){market();return}
   close();onPurchase();notify('Compa added to inventory · '+marketStock().coins+' coins left')
  }]]:[];
  panel('Compa stall','Cold cola · 1 coin a bottle. You have '+coins+' coins.'+(coins<1?' Score a basket at West End Court to earn 1 coin.':''),options)
 }
 const residents=[
  {room:'cafe',name:'Mira',x:.4,z:-6.28,chat:cafe},
  {room:'library',name:'Dev',x:1.5,z:3.4,chat:library},
  {room:'street',name:'Compa',x:64,z:21.65,chat:market}
 ].map((n,i)=>{
  const g=new T.Group();dress(g,{...initial,body:i?0:1,outfit:i?1:4,hair:i?2:3,shirt:i?2:1,glasses:i?1:0});
  g.userData.floorY=n.room==='cafe'?0:.1;g.position.set(n.x,g.userData.floorY,n.z);g.visible=n.room===space;if(n.room==='street')g.rotation.y=Math.PI;scene.add(g);return {...n,g}
 });
 return {

  coffeeReady(){
   const touch=document.body.classList.contains('touch-controls');
   if(space==='cafe')panel('Filter coffee',touch?'Cup in hand. Tap Use for each sip, or take it to a seat.':'Cup in hand. Press F for each sip, or take it to a seat.',[['Take a sip',()=>{close();window.dispatchEvent(new Event('drink-coffee'))}],['Take my cup',close]],menu[3].line)
  },
  animate(t:number,dt:number){for(const {g} of residents)if(g.visible)pose(g,'Stand',t,0,dt)},
  enter(id:string){close();if(book&&id!=='library'){book=undefined;notify('Your library book was returned.')}space=id;for(const n of residents)n.g.visible=n.room===id},
  stand(){if(reading)close()},
  nearby(x:number,z:number,seated:boolean){
   if(seated)return space==='library'&&book?{label:'Read '+book.title,run:read}:undefined;
   const n=residents.find(n=>n.room===space&&Math.hypot(n.x-x,n.z-z)<2.6);
   if(n)return {label:n.chat===market?'Buy Compa':'Chat with '+n.name,run:n.chat};
   if(space==='library'&&[-6,-3,0].some(sx=>[-3.8,0].some(sz=>Math.hypot(sx-x,sz-z)<1.65)))return {label:'Browse books',run:shelf}
  }
 }
}
