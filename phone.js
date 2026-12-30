// In-game phone with Call, Camera and Garage. Press P to open or close.


const CSS = `
.ph{position:fixed;right:20px;bottom:20px;width:270px;height:540px;max-height:calc(100vh - 40px);background:#101216;border:9px solid #24272e;border-radius:36px;
 box-shadow:0 14px 40px #0008;color:#fff;font:14px system-ui,sans-serif;display:none;flex-direction:column;overflow:hidden;z-index:1000;user-select:none}
.ph.open{display:flex}.ph-bar{display:flex;justify-content:space-between;padding:8px 16px 4px;font-size:12px;opacity:.75}
.ph-body{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px;overflow:auto}
.ph button{border:0;border-radius:14px;background:#2c313b;color:#fff;font:inherit;padding:10px 14px;cursor:pointer}
.ph .app{width:100%;flex:1;font-size:20px;border-radius:24px}.ph .green{background:#1f9d4d}.ph .red{background:#d1453b}
.ph .row{display:flex;gap:10px;align-items:center;justify-content:center;width:100%;flex-shrink:0}
.ph .who{width:100%;display:flex;justify-content:space-between;flex-shrink:0}.ph .who:disabled{opacity:.45}
.ph .big{font-size:24px;margin-top:60px}.ph .grow{flex:1}
.ph canvas.view,.ph img.shot{width:100%;flex:1;min-height:0;object-fit:cover;border-radius:12px;background:#000}
.ph .shutter{width:58px;height:58px;border-radius:50%;background:#fff;border:5px solid #888}
.ph-home{border-radius:8px!important;width:90px;height:6px;padding:0!important;margin:6px auto 9px;background:#fff6!important;flex-shrink:0}`;

import {speechMeter} from './voice';
function callMeter(stream){
 try{return speechMeter(stream)}catch{return null}
}
export function createPhone({garage,renderer,send,iceServers,onToggle,onCall,enabled,blocked,toast}) {
  const style = document.head.appendChild(Object.assign(document.createElement('style'), { textContent: CSS }));
  const el = (tag, cls, text, click) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (click) e.onclick = () => { e.blur(); click(); }; return e; };
  const root = el('div', 'ph'), bar = el('div', 'ph-bar'), clock = el('span'), net = el('span', null, 'connecting');
  const body = el('div', 'ph-body');
  const close=el('button','dismiss','×',()=>open(false));close.ariaLabel='Close phone';
  bar.append(clock,net,close); root.append(bar, body, el('button', 'ph-home', '', () => show('home'))); document.body.append(root);
  root.querySelector('.ph-home').ariaLabel='Phone home';
  root.addEventListener('keydown',e=>{if(e.key==='Escape')open(false);e.stopPropagation()});
  const remote = document.body.appendChild(Object.assign(document.createElement('audio'), { autoplay: true }));

  let screen = 'home', users = [], myId = '', call = null, note = '';
  const photos = [];
  const view = el('canvas', 'view'); view.width = 360; view.height = 480;
  const mark=new Image();
  mark.src='/phone-watermark.png';
  mark.onerror=()=>toast('Watermark failed to load. Please reload before taking photos.');
  const frame=document.createElement('canvas'), ctx=frame.getContext('2d');
  function download(url){
    const a=el('a');a.href=url;a.download='Vanga-'+Date.now()+'.jpg';a.click()
  }
  let lastFrame = 0, zoom = 1, timerLabel = null;

  /* ---------- screens ---------- */
  function show(s) { if(call)return; screen = s;lastFrame=0; render(); }
  function open(on) {
    root.classList.toggle('open', on);
    if(on&&document.pointerLockElement)document.exitPointerLock();
    onToggle?.(on);
  }
  const isOpen = () => root.classList.contains('open');
  function render() {
    body.replaceChildren(); timerLabel = null;
    if (call) return renderCall();
    if (screen === 'home') body.append(el('button', 'app green', '📞 Call', () => show('call')), el('button', 'app', '📷 Camera', () => show('camera')),el('button','app','🛵 Garage',()=>show('garage')));
    if(screen==='garage'){
      const vehicle=garage();
      const controls=el('p',null,'W / S    Accelerate and brake\nA / D    Steer\nH          Horn\nE          Get off');
      controls.style.cssText='white-space:pre-line;line-height:2;color:#bad2df';
      body.append(el('div','big','City scooter'),el('p',null,'Two seats · Market Street'),el('button','green',vehicle.label,()=>{
        open(false);screen='home';vehicle.run();render()
      }),controls)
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
      body.append(view,el('small',null,'Tap the shutter to download'),row);
    }
    if (screen === 'gallery') {
      let i = photos.length - 1;
      const img = el('img', 'shot'), row = el('div', 'row');
      const paint = () => { img.src = photos[i]; };
      row.append(el('button', null, '‹', () => { i = (i + photos.length - 1) % photos.length; paint(); }),
        el('button', null, 'Save', ()=>download(photos[i])),
        el('button', 'red', 'Delete', () => { photos.splice(i, 1); show(photos.length ? 'gallery' : 'camera'); }),
        el('button', null, '›', () => { i = (i + 1) % photos.length; paint(); }));
      paint(); body.append(img, row, el('button', null, 'Back to camera', () => show('camera')));
    if(screen==='garage'){
      const vehicle=garage();
      const controls=el('p',null,'W / S    Accelerate and brake\nA / D    Steer\nH          Horn\nE          Get off');
      controls.style.cssText='white-space:pre-line;line-height:2;color:#bad2df';
      body.append(el('div','big','City scooter'),el('p',null,'Two seats · Market Street'),el('button','green',vehicle.label,()=>{
        open(false);screen='home';vehicle.run();render()
      }),controls)
    }
    }
  }
  function renderCall(){
    const c=call,row=el('div','row');
    timerLabel=el('small',null,c.status);
    body.append(el('strong','peer',c.peer),timerLabel);
    if(c.live){
      const log=c.log=el('div','private-log'),form=el('form','row'),input=el('input');
      log.setAttribute('role','log');input.maxLength=160;input.placeholder='Private message';input.autocomplete='off';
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
  const unlock = () => { if(window.AudioContext){audioCtx ||= new AudioContext(); audioCtx.resume()} };
  addEventListener('pointerdown', unlock);
  function ring(on) {
    clearInterval(ringTimer);
    if (!on) return;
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
      for (const x of c.ice.splice(0)) await pc.addIceCandidate(x);
      if (data.sdp.type === 'offer') {
        const audio=pc.getTransceivers().find(t=>t.receiver.track.kind==='audio');
        if(c!==call||!audio)return;
        audio.direction='sendrecv';c.sender=audio.sender;void startCallMic(c);
        await pc.setLocalDescription(); send({ type: 'phone:signal', call: c.id, data: { sdp: pc.localDescription } }); }
    } else if (data.candidate) {
      if (pc.remoteDescription) await pc.addIceCandidate(data.candidate); else c.ice.push(data.candidate);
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
    clock.textContent=new Date().toTimeString().slice(0,5);
    if(timerLabel&&call?.since){
      const seconds=Math.floor((Date.now()-call.since)/1000);
      timerLabel.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
    }
    if(call||screen!=='camera'||!mark.naturalWidth||performance.now()-lastFrame<80)return;
    lastFrame=performance.now();
    // Copy immediately after the game render. DOM overlays are outside this canvas.
    const src=renderer.domElement,w=src.width,h=src.height;
    if(!w||!h)return;
    frame.width=w;frame.height=h;
    ctx.drawImage(src,(w-w/zoom)/2,(h-h/zoom)/2,w/zoom,h/zoom,0,0,w,h);
    const width=Math.min(w*.225,h*.42),height=width*mark.naturalHeight/mark.naturalWidth,pad=Math.min(w,h)*.025;
    ctx.shadowColor='#000b';ctx.shadowBlur=width*.04;
    ctx.drawImage(mark,w-width-pad,h-height-pad,width,height);
    view.width=480;view.height=Math.round(480*h/w);
    view.getContext('2d').drawImage(frame,0,0,view.width,view.height)
  }
  function toggle(){if(enabled())open(!isOpen())}
  addEventListener('keydown',e=>{
    if(e.target.closest?.('input,textarea,select,[contenteditable]')||e.repeat)return;
    if(e.code==='KeyP'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();toggle()}
    if(e.key==='Escape'&&isOpen())open(false)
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
