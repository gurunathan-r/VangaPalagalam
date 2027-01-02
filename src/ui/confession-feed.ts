type Post={id:string,text:string,createdAt:number,up:number,down:number,comments:number,vote:number,category:string|null,color:string|null,reports?:number};
type Reaction=Pick<Post,'id'|'up'|'down'|'vote'>;
type Thread={id:string,count:number,entries:{text:string,createdAt:number}[]};
type Update={action?:string,error?:string,id?:string,posts?:Post[],reaction?:Reaction,thread?:Thread};

const aliases=['Fox','Owl','Moth','Otter','Hare','Lynx'];
const colors=['peach','mint','lilac','butter'];
const categories:Record<string,string>={crush:'Crush',racing:'Racing',secrets:'Secrets'};

export function confessionFeed(send:(type:string,data:unknown)=>void,online:()=>boolean,admin:()=>boolean){
 const byId=<E extends HTMLElement>(id:string)=>document.getElementById(id) as E;
 const form=byId<HTMLFormElement>('confession-form'),input=byId<HTMLTextAreaElement>('confession-text');
 const status=byId('confession-status'),list=byId('confession-list');
 const view=byId('confession-feed-view'),about=byId('confession-about');
 const category=byId<HTMLSelectElement>('confession-category');
 const feedNav=byId<HTMLButtonElement>('confessions-refresh');
 const aboutNav=byId<HTMLButtonElement>('confession-info');
 const postSubmit=form.querySelector<HTMLButtonElement>('button[type=submit]');
 const filters=[...view.querySelectorAll<HTMLButtonElement>('[data-category]')];
 const swatches=[...form.querySelectorAll<HTMLButtonElement>('[data-color]')];
 const cards=new Map<string,{react:(reaction:Reaction)=>void,thread:(thread:Thread,posted:boolean)=>void,reported:()=>void}>();
 const pendingReplies=new Set<HTMLButtonElement>();
 let posting=false;
 let activeCategory='all',color='lilac';
 function setPosting(busy:boolean){
  posting=busy;
  if(postSubmit)postSubmit.disabled=busy;
 }
 function filter(){
  let visible=0;
  for(const card of list.children as HTMLCollectionOf<HTMLElement>){
   card.hidden=activeCategory!=='all'&&card.dataset.category!==activeCategory;
   if(!card.hidden)visible++
  }
  status.textContent=visible?'':activeCategory==='all'?'No confessions yet.':'No confessions in this category yet.'
 }
 function screen(next:'feed'|'compose'|'about'){
  view.hidden=next!=='feed';form.hidden=next!=='compose';about.hidden=next!=='about';status.textContent='';
  feedNav.setAttribute('aria-pressed',String(next==='feed'));
  aboutNav.setAttribute('aria-pressed',String(next==='about'));
  view.closest('.confession-content')?.scrollTo(0,0)
 }
 for(const tab of filters)tab.onclick=()=>{
  activeCategory=tab.dataset.category??'all';
  for(const entry of filters)entry.setAttribute('aria-pressed',String(entry===tab));
  filter();
 };
 for(const swatch of swatches)swatch.onclick=()=>{
  color=swatch.dataset.color??'lilac';input.dataset.confessionColor=color;
  for(const entry of swatches)entry.setAttribute('aria-pressed',String(entry===swatch))
 };

 const date=(at:number)=>new Date(at).toLocaleDateString(undefined,{month:'short',day:'numeric'});
 function button(label:string,click:()=>void){
  const control=document.createElement('button');control.type='button';control.textContent=label;control.onclick=click;
  return control
 }
 function request(action:string,extra={}){
  if(!online()){status.textContent='Sign in to use the board.';return false}
  status.textContent=action==='read'?'Loading…':'';
  send('confessions',{action,...extra});
  return true
 }
 feedNav.onclick=()=>{screen('feed');request('read')};
 byId('confession-new').onclick=()=>screen('compose');
 byId('confession-cancel').onclick=()=>{screen('feed');filter()};
 aboutNav.onclick=()=>screen('about');
 form.onsubmit=e=>{
  e.preventDefault();
  if(posting)return;
  const text=input.value.trim();
  if(!text){status.textContent='Write a confession first.';input.focus();return}
  setPosting(true);
  if(!request('post',{text,category:category.value,color}))setPosting(false)
 };
 function card(post:Post){
  const item=document.createElement('li'),header=document.createElement('header'),text=document.createElement('p');
  const badge=document.createElement('span'),author=document.createElement('strong'),time=document.createElement('small');
  const seed=Number.parseInt(post.id.slice(0,6),16)||0;
  const accent=post.color??colors[seed%colors.length];
  item.dataset.category=post.category??'';
  item.dataset.confessionColor=accent;
  badge.setAttribute('aria-hidden','true');
  author.textContent='Anonymous '+aliases[seed%aliases.length];
  time.textContent=[date(post.createdAt),post.category?categories[post.category]:'',post.reports?post.reports+' reports':''].filter(Boolean).join(' · ');
  const byline=document.createElement('div');byline.append(author,time);
  let reportTimer=0;
  const resetReport=()=>{
   clearTimeout(reportTimer);reportTimer=0;
   if(report.disabled)return;
   report.dataset.confirm='false';report.textContent='⚑';report.setAttribute('aria-label','Report post')
  };
  const report=button('⚑',()=>{
   if(report.dataset.confirm==='true'){clearTimeout(reportTimer);reportTimer=0;request('report',{id:post.id})}
   else{
    report.dataset.confirm='true';report.textContent='Report';report.setAttribute('aria-label','Confirm report');
    clearTimeout(reportTimer);reportTimer=window.setTimeout(resetReport,5000)
   }
  });
  report.addEventListener('blur',resetReport);
  report.className='confession-report';report.setAttribute('aria-label','Report post');
  header.append(badge,byline,report);
  text.className='confession-post-text';text.textContent=post.text;
  const actions=document.createElement('div');actions.className='confession-post-actions';
  const up=button('',()=>request('vote',{id:post.id,value:1}));
  const down=button('',()=>request('vote',{id:post.id,value:-1}));
  const details=document.createElement('details'),summary=document.createElement('summary');
  function react(value:Reaction){
   up.textContent='👍 '+value.up;up.setAttribute('aria-label','Thumbs up, '+value.up);
   down.textContent='👎 '+value.down;down.setAttribute('aria-label','Thumbs down, '+value.down);
   up.setAttribute('aria-pressed',String(value.vote===1));down.setAttribute('aria-pressed',String(value.vote===-1))
  }
  react(post);actions.append(up,down);
  if(admin()){
   let removeTimer=0;
   const resetRemove=()=>{clearTimeout(removeTimer);removeTimer=0;remove.textContent='Remove'};
   const remove=button('Remove',()=>{
    if(remove.textContent==='Confirm'){clearTimeout(removeTimer);removeTimer=0;request('remove',{id:post.id})}
    else{remove.textContent='Confirm';clearTimeout(removeTimer);removeTimer=window.setTimeout(resetRemove,5000)}
   });
   remove.addEventListener('blur',resetRemove);
   actions.append(remove)
  }
  const comments=document.createElement('ol');comments.className='confession-thread';
  const compose=document.createElement('form'),field=document.createElement('textarea');
  field.rows=2;field.maxLength=300;field.required=true;field.placeholder='Add a comment…';
  field.setAttribute('aria-label','Anonymous comment');
  const submit=document.createElement('button');submit.textContent='Reply';
  compose.append(field,submit);
  compose.onsubmit=e=>{
   e.preventDefault();
   if(submit.disabled)return;
   const reply=field.value.trim();
   if(!reply){field.focus();return}
   submit.disabled=true;pendingReplies.add(submit);
   if(!request('comment',{id:post.id,text:reply})){submit.disabled=false;pendingReplies.delete(submit)}
  };
  const label=(count:number)=>{summary.textContent=count===1?'1 comment':count+' comments'};
  label(post.comments);details.append(summary,comments,compose);
  details.ontoggle=()=>{if(details.open)request('comments',{id:post.id})};
  cards.set(post.id,{react,reported(){clearTimeout(reportTimer);reportTimer=0;report.textContent='Reported';report.disabled=true},thread(thread,posted){
   if(posted){field.value='';submit.disabled=false;pendingReplies.delete(submit)}
   label(thread.count);comments.replaceChildren();
   for(const reply of thread.entries){
    const row=document.createElement('li'),name=document.createElement('strong'),body=document.createElement('p');
    name.textContent='Anonymous';body.textContent=reply.text;
    row.append(name,body);comments.append(row)
   }
  }});
  item.append(header,text,actions,details);
  return item
 }
 return {open:()=>{screen('feed');request('read')},render(data:Update){
  if(data.error){
   setPosting(false);
   for(const b of pendingReplies)b.disabled=false;
   pendingReplies.clear();
   status.textContent=data.error;return
  }
  if(data.reaction)cards.get(data.reaction.id)?.react(data.reaction);
  if(data.thread)cards.get(data.thread.id)?.thread(data.thread,data.action==='comment');
  if(data.action==='report'&&data.id){cards.get(data.id)?.reported();status.textContent='Report sent.'}
  if(data.action==='post'){
   setPosting(false);
   input.value='';activeCategory='all';screen('feed');
   for(const tab of filters)tab.setAttribute('aria-pressed',String(tab.dataset.category==='all'))
  }
  if(data.posts){
   cards.clear();pendingReplies.clear();list.replaceChildren(...data.posts.map(card));
   filter();
   if(data.action==='post')status.textContent='Posted anonymously.'
  }
 }}
}
