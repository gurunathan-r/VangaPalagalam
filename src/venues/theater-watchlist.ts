const videos=[
 ['Paal Dabba – Aeroplane','LT9kzvUfvsk'],
 ['Aeroplane Lyric Video | SCENE','jturxcajQgg'],
 ['Rathinamo – Official Music Video','Wjew3Rc1PYI'],
 ['Pesamale – Official Lyric/Music Video','4r9r6Fhm9I0'],
 ['SaiAbhyankkar – Pavazha Malli','b68HETiNO98'],
 ['Love Birds | Purushan','eeSiFPfzcQs'],
 ['SaiAbhyankkar – Aasa Kooda','a3Ue-LN5B9U'],
 ['Aura 10/10 | Meesaya Murukku 2','5bKFXFgotOI'],
 ['Nallaru Po | Dude','QxWoYkrgpJE'],
 ['Pattampoochi Full Video Song | Vishwanath and Sons','C1LN4cWjMl0'],
 ['Alaakaa Loova Lyrical (Tamil) | OM','7VsejGzcJmM'],
 ['Mutta Kalakki | Youth','jZEA2mMwL1k'],
 ['Kalyana Virundhu | DOROTHY','c3H8GjrklCk'],
 ['Pottala Muttaye | Thalaivan Thalaivii','sWT7S6T0Qzw'],
 ['Sambavakaari | Gatta Kusthi 2','cQwux_H3F1I'],
 ['Sirai – Neelothi','nMUmySghIL0'],
 ['Pattampoochi Lyric Video | Vishwanath and Sons','Bm9lLpmPM0A'],
 ['O.M – Senjudare Lyrical','h2tpWArcato'],
 ['Theekkoluthi | Bison Kaalamaadan','AyYyZUI0Rgk']
];

export function theaterWatchlist(play:(id:string)=>void){
 const panel=document.createElement('section');
 panel.className='cinema-watchlist';
 panel.setAttribute('aria-label','Theater watchlist');
 panel.hidden=true;
 const title=document.createElement('h2');
 title.textContent='Theater watchlist';
 const select=document.createElement('select');
 select.setAttribute('aria-label','Choose a music video');
 const watch=document.createElement('button');
 watch.type='button';
 watch.textContent='Play on screen';
 const artist=document.createElement('a');
 artist.target='_blank';
 artist.rel='noopener noreferrer';
 artist.href='https://music.youtube.com/@racewallmosquitoes';
 artist.textContent='Racewall Mosquitoes artist channel ↗';
 for(const [label,id] of videos)select.add(new Option(label,id));
 const start=()=>{if(select.selectedIndex>=0)play(select.value)};
 const shuffle=document.createElement('button');
 shuffle.type='button';
 shuffle.textContent='Shuffle play';
 const pickRandom=()=>{
  const current=select.selectedIndex;
  const next=Math.floor(Math.random()*(videos.length-Number(current>=0)));
  select.selectedIndex=current>=0&&next>=current?next+1:next;
 };
 shuffle.onclick=()=>{pickRandom();start()};
 watch.onclick=start;
 select.selectedIndex=-1;
 pickRandom();
 panel.append(title,select,watch,shuffle,artist);
 return panel;
}
