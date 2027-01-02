// In-game phone with Call, Camera and Garage. Press P to open or close.


const CSS = `
.ph{position:fixed;right:20px;bottom:20px;width:270px;height:540px;max-height:calc(100vh - 40px);background:#101216;border:9px solid #24272e;border-radius:36px;
 box-shadow:0 14px 40px #0008;color:#fff;font:14px system-ui,sans-serif;display:none;flex-direction:column;overflow:hidden;z-index:1000;user-select:none}
.ph.open{display:flex}.ph-bar{display:flex;justify-content:space-between;padding:8px 16px 4px;font-size:12px;opacity:.75}
.ph-body{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px;overflow:auto}
.ph button{border:0;border-radius:14px;background:#2c313b;color:#fff;font:inherit;padding:10px 14px;cursor:pointer}
body .ph.ph-model{width:min(270px,calc(50dvh - 12px));height:auto;aspect-ratio:1/2;border:0;background-color:transparent;background-position:center;background-repeat:no-repeat;background-size:100% 100%;padding:12px 12px 10px;box-shadow:none;border-radius:0}
.ph-model .ph-body{border-radius:10px;background:#111722df;padding:6px}
.ph .ph-launcher{position:relative;isolation:isolate;container-type:inline-size;background:#1d1a45;padding:0;gap:0}
.ph-launcher-art svg{display:block;width:100%;height:100%}
.ph-launcher-art{position:absolute;inset:0;z-index:-1;width:100%;height:100%;pointer-events:none}
.ph-launcher .ph-time{margin:8% 0 0;color:#fff;font:600 clamp(26px,20cqw,80px)/1.15 system-ui,sans-serif;font-variant-numeric:tabular-nums}
.ph-apps{width:100%;box-sizing:border-box;padding:0 4%;margin-top:11%;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2%}
.ph .ph-app{display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;padding:0;background:none;color:#fff;font:600 clamp(7px,3.35cqw,13px)/1.15 system-ui,sans-serif;overflow-wrap:anywhere}
.ph-app-icon{width:83%;aspect-ratio:1;display:grid;place-items:center;border-radius:30%;background:var(--app-color)}
.ph-app-icon svg{width:52%;height:52%}
.ph-model .ph-bar{padding:5px 3px;align-items:center;gap:4px}
.ph-model .ph-bar button{padding:4px 7px}.ph-model .ph-bar span{overflow:hidden;text-overflow:ellipsis}.ph .green{background:#1f9d4d}.ph .red{background:#d1453b}
.ph .row{display:flex;gap:10px;align-items:center;justify-content:center;width:100%;flex-shrink:0}
.ph .who{width:100%;display:flex;justify-content:space-between;flex-shrink:0}.ph .who:disabled{opacity:.45}
.ph .big{font-size:24px;margin-top:60px}.ph .grow{flex:1}
.ph canvas.view,.ph img.shot{width:100%;flex:1;min-height:0;object-fit:cover;border-radius:12px;background:#000}
.ph .shutter{width:58px;height:58px;border-radius:50%;background:#fff;border:5px solid #888}
.ph-home{border-radius:8px!important;width:90px;height:6px;padding:0!important;margin:6px auto 9px;background:#fff6!important;flex-shrink:0}`;

import {phoneShell} from './phone-model';
import {speechMeter} from '../audio/voice';
const HOME_WALLPAPER = `<svg aria-hidden="true" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice"><rect fill="#1d1a45"></rect><circle cx="285" cy="270" r="62" fill="#ff9d6c"></circle><path d="M0 560L110 420L210 540L300 450L390 540V844H0Z" fill="#35296b"></path><path d="M0 640Q120 560 230 650T390 640V844H0Z" fill="#171433"></path><path d="M150 844C330 760 60 720 250 650" fill="none" stroke="#c9b8ff" stroke-width="10" stroke-dasharray="22 14"></path></svg>`;
const HOME_APPS = [
  ['garage', 'Garage', '#b85a0e', 'M3 10l9-6 9 6v10H3zM7 20v-7h10v7M7 16h10'],
  ['call', 'Call', '#1c7c40', 'M5 4h4l2 5-3 2a12 12 0 005 5l2-3 5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2'],
  ['camera', 'Camera', '#4a5063', 'M4 8h4l2-3h4l2 3h4v11H4zM12 10a3.5 3.5 0 100 7 3.5 3.5 0 000-7z'],
  ['confessions', 'Confession', '#7d3a9c', 'M4 5h16v11H9l-5 4zM9 9h6M9 12h4'],
];
function callMeter(stream){
 try{return speechMeter(stream)}catch{return null}
}
export function createPhone({garage,renderer,send,iceServers,onToggle,onCall,onConfessions,enabled,blocked,toast}) {
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  const el = (tag, cls, text, click) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (click) e.onclick = () => { e.blur(); click(); }; return e; };
  const root = el('div', 'ph'), bar = el('div', 'ph-bar'), clock = el('span'), net = el('span', null, 'connecting');
  const body = el('div', 'ph-body'),confessions=document.getElementById('confession-board');
  const homeClock = el('div', 'ph-time');
  const art = el('div', 'ph-launcher-art');
  art.innerHTML = HOME_WALLPAPER;
  let shellReady=false;
  const close=el('button','dismiss','×',()=>open(false));close.ariaLabel='Close phone';
  bar.append(clock,net,close); root.append(bar, body, el('button', 'ph-home', '', () => show('home'))); document.body.append(root);
  root.querySelector('.ph-home').ariaLabel='Phone home';
  root.addEventListener('keydown',e=>{if(e.key==='Escape')open(false);e.stopPropagation()});
  const remote = document.body.appendChild(Object.assign(document.createElement('audio'), { autoplay: true }));

  let screen = 'home', users = [], myId = '', call = null, note = '';
  const photos = [];
  const view = el('canvas', 'view'); view.width = 360; view.height = 480;
  const viewCtx = view.getContext('2d');
  const mark=new Image();
  mark.src='/phone-watermark.png';
  mark.onerror=()=>toast('Watermark failed to load. Please reload before taking photos.');
  const frame=document.createElement('canvas'), ctx=frame.getContext('2d');
  function download(url){
    const a=el('a');a.href=url;a.download='Vanga-'+Date.now()+'.jpg';a.click()
  }
  let lastFrame = 0, zoom = 1, timerLabel = null;

  /* ---------- screens ---------- */
  function show(s) { if(call)return; screen = s;lastFrame=0; render(); if(s==='confessions')onConfessions(); }
  function open(on) {
    if (!on) ring(false);
    root.classList.toggle('open', on);
    if(on&&!shellReady){shellReady=true;void phoneShell(root)}
    if(on&&document.pointerLockElement)document.exitPointerLock();
    onToggle?.(on);
  }
  const isOpen = () => root.classList.contains('open');
  function render() {
    if ((call || screen !== 'confessions') && confessions && confessions.parentElement === body) {
      confessions.hidden = true;
      document.body.append(confessions);
    }
    const onHome = !call && screen === 'home';
    body.classList.toggle('ph-launcher', onHome);
    clock.style.visibility = onHome ? 'hidden' : '';
    body.replaceChildren(); timerLabel = null;
    if (call) return renderCall();
    if (onHome) {
      const apps = el('div', 'ph-apps');
      for (const [page, label, color, path] of HOME_APPS) {
        const app = el('button', 'ph-app', null, () => show(page));
        const icon = el('span', 'ph-app-icon');
        icon.style.setProperty('--app-color', color);
        icon.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
        app.append(icon, el('span', null, label));
        apps.append(app);
      }
      homeClock.textContent = new Date().toTimeString().slice(0, 5);
      body.append(art, homeClock, apps);
    }
    if(screen==='confessions'&&confessions){confessions.hidden=false;body.append(confessions)}
    if(screen==='garage'){
      const vehicle=garage();
      const run=action=>{open(false);screen='home';action.run();render()};
      const touch=document.body.classList.contains('touch-controls');
      const controls=el('p',null,touch
        ?'Joystick   Accelerate and steer\nDrift        Hold while turning\nHorn        Tap Horn button'
        :'W / S    Accelerate and brake\nA / D    Steer\nSpace    Drift brake\nH          Horn\nE          Get off or ride');
      controls.style.cssText='white-space:pre-line;line-height:2;color:#bad2df';
      body.append(el('div','big','City scooter'),el('button','green',vehicle.label,()=>run(vehicle)));
      if(vehicle.lock)body.append(el('button',null,vehicle.lock.label,()=>run(vehicle.lock)));
      body.append(controls)
    }
    if (screen === 'call') {
      if (note) body.append(el('div', null, note));
      const others = users.filter(u => u.id !== myId);
      if (!others.length) body.append(el('div', 'big', 'Nobody else online'));
      for (const u of others) {
        const b = el('button', 'who', null, () => dial(u.id));
        b.append(el('span', null, u.name), el('span', null, u.busy ? 'busy' : '📞')); b.disabled = u.busy; body.append(b);
      }
    }
    if (screen === 'camera') {
      const row = el('div', 'row'), last = el('button', null, `Photos ${photos.length}`, () => photos.length && show('gallery'));
      const shutter=el('button','shutter','',()=>{
        if(!mark.naturalWidth||!lastFrame)return toast('Camera loading…');
        const url=frame.toDataURL('image/jpeg',.94);
        photos.push(url);if(photos.length>12)photos.shift();
        download(url);last.textContent='Photos '+photos.length;
        view.animate([{filter:'brightness(3)'},{filter:'brightness(1)'}],250)
      });
      shutter.ariaLabel='Take photo and download';
      row.append(last,shutter,el('button',null,zoom+'×',()=>{zoom=zoom===1?2:1;render()}));
      const touch=document.body.classList.contains('touch-controls');
      body.append(view,el('small',null,touch?'Tap shutter to save photo':'Tap the shutter to download'),row);
    }
    if (screen === 'gallery') {
      let i = photos.length - 1;
      const img = el('img', 'shot'), row = el('div', 'row');
      const paint = () => { img.src = photos[i]; };
      const prevBtn = el('button', null, '‹', () => { i = (i + photos.length - 1) % photos.length; paint(); });
      prevBtn.ariaLabel = 'Previous photo';
      const nextBtn = el('button', null, '›', () => { i = (i + 1) % photos.length; paint(); });
      nextBtn.ariaLabel = 'Next photo';
      row.append(prevBtn,
        el('button', null, 'Save', ()=>download(photos[i])),
        el('button', 'red', 'Delete', () => { photos.splice(i, 1); show(photos.length ? 'gallery' : 'camera'); }),
        nextBtn);
      paint(); body.append(img, row, el('button', null, 'Back to camera', () => show('camera')));
    }
  }
  function renderCall(){
    const c=call,row=el('div','row');
    timerLabel=el('small',null,c.status);
    body.append(el('strong','peer',c.peer),timerLabel);
    if(c.live){
      const log=c.log=el('div','private-log'),form=el('form','row'),input=el('input');
      log.setAttribute('role','log');input.maxLength=160;input.placeholder='Private message';input.autocomplete='off';
      input.ariaLabel='Private message';
      form.append(input,el('button','green','Send'));
      form.onsubmit=e=>{e.preventDefault();if(input.value.trim())send({type:'phone:text',call:c.id,text:input.value});input.value=''};
      body.append(el('small',null,'Private chat · Proximity voice paused'),log,form)
    }else{
      body.append(el('div','grow'));
      if(c.incoming)row.append(el('button','green','Accept',()=>{ring(false);send({type:'phone:accept',call:c.id})}))
    }
    row.append(el('button','red',c.incoming&&!c.live?'Decline':'Hang up',hangup));
    body.append(row)
  }

  /* ---------- ringing ---------- */
  let audioCtx, ringTimer;
  const unlock = () => {
    if (!window.AudioContext) return;
    if (!audioCtx) {
      audioCtx = new AudioContext();
      removeEventListener('pointerdown', unlock);
    }
    if (audioCtx.state !== 'running') void audioCtx.resume().catch(() => {});
  };
  addEventListener('pointerdown', unlock);
  root.addEventListener('pointerdown', unlock);
  function ring(on) {
    clearInterval(ringTimer);
    if (!on) return;
    unlock();
    const beep = () => {
      if (audioCtx?.state !== 'running') return;
      for (const at of [0, 0.3]) {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime + at;
        o.frequency.value = 880; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
        o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + 0.26);
      }
    };
    beep(); ringTimer = setInterval(beep, 1800);
  }

  /* ---------- calls ---------- */
  function dial(id){
    const u=users.find(x=>x.id===id);
    if(call||!u)return;
    note='';call={peerId:u.id,peer:u.name,status:'Calling…'};
    send({type:'phone:call',to:id});render()
  }
  function hangup() {
    if (!call) return;
    if (call.id) send({ type: 'phone:hangup', call: call.id });
    finish('ended');
  }
  function finish(reason) {
    ring(false);
    if (call) { call.localMeter?.close();call.remoteMeter?.close();call.pc?.close(); call.stream?.getTracks().forEach(t => t.stop()); }
    if(call?.live)onCall(false);
    call = null; remote.srcObject = null; note = `Call ${reason}`; screen = 'call'; render();
  }
  async function startCallMic(c){
    if(c!==call||!c.sender||c.micStarting)return;
    c.micStarting=true;
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
      if(c!==call){stream.getTracks().forEach(track=>track.stop());return}
      c.stream=stream;
      await c.sender.replaceTrack(stream.getAudioTracks()[0]);
      if(c===call)c.localMeter=callMeter(stream);
    }catch{
      c.stream?.getTracks().forEach(track=>track.stop());
      c.stream=null;
      if(c===call)toast('Microphone unavailable. You can still type.');
    }
  }
  function connect(c, offer) {
    c.live=true;c.since=Date.now();c.status='Connected';c.ice=[];
    onCall(true);ring(false);
    if(!window.RTCPeerConnection){render();toast('Voice unavailable. Private text still works.');return}
    let pc;
    try{pc=c.pc=new RTCPeerConnection({iceServers:iceServers()})}
    catch{render();toast('Voice unavailable. Private text still works.');return}
    if(offer){
      c.sender=pc.addTransceiver('audio',{direction:'sendrecv'}).sender;
      void startCallMic(c);
    }
    pc.ontrack = e => { if(call!==c)return;remote.srcObject = e.streams[0] || new MediaStream([e.track]);c.remoteMeter?.close();c.remoteMeter=callMeter(remote.srcObject); remote.play().catch(() => {}); };
    pc.onicecandidate = e => e.candidate && send({ type: 'phone:signal', call: c.id, data: { candidate: e.candidate } });
    pc.onconnectionstatechange=()=>{
      if(c===call&&pc.connectionState==='failed')toast('Voice could not connect. Private text still works.')
    };
    render()
  }
  async function negotiate(c, data) {
    const pc = c.pc;
    if (data.sdp) {
      await pc.setRemoteDescription(data.sdp);
      for (const x of c.ice.splice(0)) await pc.addIceCandidate(x).catch(() => {});
      if (data.sdp.type === 'offer') {
        const audio=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
        if(c!==call||!audio)return;
        audio.direction='sendrecv';c.sender=audio.sender;void startCallMic(c);
        await pc.setLocalDescription(); send({ type: 'phone:signal', call: c.id, data: { sdp: pc.localDescription } }); }
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate).catch(() => {});
      else if (c.ice.length < 64) c.ice.push(data.candidate);
    }
  }
  async function handle(m) {
    if (m.type === 'phone:ringing') { if (call && !call.id && !call.incoming) call.id = m.call; else send({ type: 'phone:hangup', call: m.call }); return; }
    if (m.type === 'phone:incoming') {
      if(blocked(m.from)||!enabled()){send({type:'phone:hangup',call:m.call});return}
      call = { id: m.call, peerId:m.from, peer: m.peer, incoming: true, status: 'Incoming call' };
      ring(true); open(true); render(); return;
    }
    if (m.type === 'phone:ended') { if (call && (!m.call || call.id === m.call)) finish(m.reason); return; }
    if (!call || m.call !== call.id) return;
    const c = call;
    if(m.type==='phone:text'&&c.live){
      c.log.append(el('div',null,m.name+' · '+m.text));
      if(c.log.childElementCount>100)c.log.firstChild.remove();
      c.log.scrollTop=c.log.scrollHeight;
      if(!isOpen())toast('New phone message from '+c.peer);
      return
    }
    if (m.type === 'phone:connect') {
      connect(c, m.offer);
      if (m.offer&&c.pc) { await c.pc.setLocalDescription(); send({ type: 'phone:signal', call: c.id, data: { sdp: c.pc.localDescription } }); }
    } else if (m.type === 'phone:signal' && c.pc) await negotiate(c, m.data);
  }
  let queue = Promise.resolve();
  function update(){
    if(!isOpen())return;
    const time = new Date().toTimeString().slice(0, 5);
    if (clock.textContent !== time) clock.textContent = time;
    if (homeClock.textContent !== time) homeClock.textContent = time;
    if(timerLabel&&call?.since){
      const seconds=Math.floor((Date.now()-call.since)/1000);
      timerLabel.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    }
    if(call||screen!=='camera'||!mark.naturalWidth||performance.now()-lastFrame<80)return;
    lastFrame=performance.now();
    // Copy immediately after the game render. DOM overlays are outside this canvas.
    const src=renderer.domElement,w=src.width,h=src.height;
    if(!w||!h)return;
    if (frame.width !== w || frame.height !== h) {
      frame.width = w;
      frame.height = h;
    } else {
      ctx.clearRect(0, 0, w, h);
    }
    ctx.drawImage(src,(w-w/zoom)/2,(h-h/zoom)/2,w/zoom,h/zoom,0,0,w,h);
    const width=Math.min(w*.225,h*.42),height=width*mark.naturalHeight/mark.naturalWidth,pad=Math.min(w,h)*.025;
    ctx.shadowColor='#000b';ctx.shadowBlur=width*.04;
    ctx.drawImage(mark,w-width-pad,h-height-pad,width,height);
    const vw = 480, vh = Math.round(480 * h / w);
    if (view.width !== vw || view.height !== vh) {
      view.width = vw;
      view.height = vh;
    } else {
      viewCtx.clearRect(0, 0, vw, vh);
    }
    viewCtx.drawImage(frame, 0, 0, vw, vh)
  }
  function toggle(){if(enabled())open(!isOpen())}
  addEventListener('keydown',e=>{
    if(e.target.closest?.('input,textarea,select,[contenteditable]')||e.repeat)return;
    const dialogOpen=!!document.querySelector('dialog[open]');
    if(e.code==='KeyP'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!dialogOpen){e.preventDefault();toggle()}
    if(e.key==='Escape'&&isOpen()&&!dialogOpen)open(false)
  });
  let signature='';
  render();
  return {toggle,update,isOpen,
    speech(id){
      if(!call?.live)return 0;
      const meter=id===myId?call.localMeter:id===call.peerId?call.remoteMeter:null;
      return meter?.read()??0
    },
    roster(data,self){
      const key=data.map(p=>p.id+Number(p.busy)).join(',');
      if(key===signature&&self===myId)return;
      signature=key;myId=self;users=data.map(p=>({...p,name:p.nick}));
      net.textContent=users.find(p=>p.id===self)?.name||'Online';
      if(!call&&screen==='call')render()
    },
    message(m){queue=queue.then(()=>handle(m)).catch(()=>toast('Phone connection issue. Try calling again.'))}
  }
}
