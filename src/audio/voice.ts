// A short RMS window drives the jaw. Keep the longer hold for the voice badge only.
export function speechMeter(stream:MediaStream){
 const context=new AudioContext(),meter=context.createAnalyser(),samples=new Float32Array(512);
 meter.fftSize=samples.length;
 context.createMediaStreamSource(stream).connect(meter);
 void context.resume().catch(()=>{});
 return {
  read(){
   const track=stream.getAudioTracks()[0];
   if(!stream.active||!track?.enabled||track.muted||context.state!=='running')return 0;
   meter.getFloatTimeDomainData(samples);
   let energy=0;for(const v of samples)energy+=v*v;
   const rms=Math.sqrt(energy/samples.length);
   return rms<.0187?0:Math.min(1,Math.sqrt((rms-.014)*9))
  },
  close(){meter.disconnect();void context.close().catch(()=>{})}
 }
}

export function withinVoiceRange(dx:number,dz:number,dy:number,alreadyNearby:boolean){
 return Math.abs(dy)<5 && Math.hypot(dx,dz,dy)<(alreadyNearby?20:18)
}

type Signal={ready?:boolean,sdp?:RTCSessionDescriptionInit,ice?:RTCIceCandidateInit};
export class Voice{
 stream:MediaStream|null=null;ice:RTCIceServer[]=[];self='';peers=new Map<string,RTCPeerConnection>();audio=new Map<string,HTMLAudioElement>();allowed=new Set<string>();pending=new Map<string,RTCIceCandidateInit[]>();muted=new Set<string>();epoch=0;
 private meter:ReturnType<typeof speechMeter>|null=null;
 private holdUntil=0;
 private nextOffer=0;
 private nextReady=0;
 private retryAt=new Map<string,number>();
 private recoverTimers=new Map<string,Set<ReturnType<typeof setTimeout>>>();
 private blockedAudio=new Set<string>();
 private makingOffer=new Set<string>();
 private ignoreOffer=new Set<string>();
 private captureState:(()=>void)|undefined;
 get connectedPeers(){return [...this.peers.values()].filter(pc=>pc.connectionState==='connected'||['connected','completed'].includes(pc.iceConnectionState)).length}
 get microphoneInterrupted(){return this.stream?.getAudioTracks().every(track=>track.muted||track.readyState==='ended')??false}
 get needsPlaybackGesture(){return this.blockedAudio.size>0}
 resumePlayback(){
  for(const [id,element] of this.audio){
   if(!element.paused&&!this.blockedAudio.has(id))continue;
   const audio=this.audio.get(id);
   if(audio)this.playAudio(id,audio);
  }
 }
 private playAudio(id:string,audio:HTMLAudioElement){
  void audio.play().then(()=>{
   if(this.audio.get(id)===audio)this.blockedAudio.delete(id);
  }).catch(error=>{
   if(this.audio.get(id)===audio&&error.name==='NotAllowedError')this.blockedAudio.add(id);
  });
 }
 sample(now:number){
  const level=this.meter?.read()??0;
  if(level)this.holdUntil=now+230;
  return level
 }
 speaking(now:number){return !!this.stream?.active&&now<this.holdUntil}
 constructor(private send:(type:string,data:unknown)=>void,onCaptureState?:()=>void){this.captureState=onCaptureState}
 async start(){const epoch=++this.epoch;const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});if(epoch!==this.epoch){stream.getTracks().forEach(t=>t.stop());return}this.stream=stream;
 try{this.meter=speechMeter(stream)}catch{this.meter=null}
 for(const track of stream.getAudioTracks()){
  track.addEventListener('ended',()=>{
   if(this.stream!==stream||stream.getAudioTracks().some(t=>t.readyState==='live'))return;
   this.stop();this.captureState?.();
  });
  for(const event of ['mute','unmute'])track.addEventListener(event,()=>{
   if(this.stream===stream)this.captureState?.();
  });
 }
 this.send('voice',true)}
 private clearRecoverTimers(id:string){
  const timers=this.recoverTimers.get(id);
  if(!timers)return;
  for(const timer of timers)clearTimeout(timer);
  this.recoverTimers.delete(id);
 }
 private scheduleRecover(id:string,delay:number,fn:()=>void){
  let timers=this.recoverTimers.get(id);
  if(!timers){timers=new Set();this.recoverTimers.set(id,timers)}
  const timer=setTimeout(()=>{
   timers!.delete(timer);
   if(!timers!.size)this.recoverTimers.delete(id);
   fn();
  },delay);
  timers.add(timer);
 }
 stop(){this.epoch++;this.meter?.close();this.meter=null;this.holdUntil=0;this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.send('voice',false);for(const id of [...this.peers.keys()])this.drop(id);for(const id of [...this.recoverTimers.keys()])this.clearRecoverTimers(id);this.allowed.clear();this.retryAt.clear()}
 drop(id:string){this.clearRecoverTimers(id);this.makingOffer.delete(id);this.ignoreOffer.delete(id);this.peers.get(id)?.close();this.peers.delete(id);const audio=this.audio.get(id);if(audio){audio.pause();audio.srcObject=null;audio.remove()}this.audio.delete(id);this.pending.delete(id);this.blockedAudio.delete(id)}
 mute(id:string){this.muted.add(id);this.drop(id)}
 peer(id:string){let pc=this.peers.get(id);if(pc)return pc;pc=new RTCPeerConnection({iceServers:this.ice});this.peers.set(id,pc);for(const track of this.stream!.getAudioTracks())pc.addTrack(track,this.stream!);
 const recover=()=>{
  if(this.peers.get(id)!==pc||pc.connectionState==='connected'||['connected','completed'].includes(pc.iceConnectionState))return;
  this.drop(id);
  this.retryAt.set(id,performance.now()+1500);
 };
 this.scheduleRecover(id,10000,recover);
 pc.oniceconnectionstatechange=()=>{if(pc.iceConnectionState==='failed')recover()};
 pc.onconnectionstatechange=()=>{
  if(pc.connectionState==='failed')recover();
  if(pc.connectionState==='disconnected')this.scheduleRecover(id,4000,recover)
 };
 pc.onicecandidate=e=>{if(this.peers.get(id)===pc&&e.candidate)this.send('signal',{to:id,packet:{ice:e.candidate.toJSON()}})};pc.ontrack=e=>{if(this.peers.get(id)!==pc)return;const a=document.createElement('audio');a.autoplay=true;a.setAttribute('playsinline','');a.srcObject=e.streams[0]??new MediaStream([e.track]);const prev=this.audio.get(id);if(prev){prev.pause();prev.srcObject=null;prev.remove()}document.body.append(a);this.audio.set(id,a);
 e.track.onended=()=>{if(this.peers.get(id)===pc){this.drop(id);this.retryAt.delete(id)}};
 e.track.onunmute=()=>{if(this.audio.get(id)===a)this.playAudio(id,a)};
 a.onpause=()=>{if(this.audio.get(id)===a)this.blockedAudio.add(id)};
 this.playAudio(id,a)};return pc}
 async update(ids:string[]){
  this.allowed=new Set(ids.filter(id=>!this.muted.has(id)).slice(0,8));
  for(const id of this.peers.keys())if(!this.allowed.has(id))this.drop(id);
  for(const id of this.pending.keys())if(!this.allowed.has(id))this.pending.delete(id);
  for(const id of this.retryAt.keys())if(!this.allowed.has(id))this.retryAt.delete(id);
  if(!this.stream)return;
  const now=performance.now();
  for(const id of this.allowed){
   if(this.peers.has(id)||now<(this.retryAt.get(id)??0))continue;
   this.retryAt.set(id,now+4000);
   if(this.self>id){
    if(now<this.nextReady){this.retryAt.delete(id);continue}
    this.nextReady=now+100;
    this.send('signal',{to:id,packet:{ready:true}});
    continue;
   }
   // Spread SDP and ICE bursts across city message budget windows.
   if(now<this.nextOffer){this.retryAt.delete(id);continue}
   this.nextOffer=now+350;
   const pc=this.peer(id);
   void this.offer(id,pc);
  }
 }
 private async offer(id:string,pc:RTCPeerConnection){
  this.makingOffer.add(id);
  try{
   await pc.setLocalDescription(await pc.createOffer());
   if(this.peers.get(id)===pc)this.send('signal',{to:id,packet:{sdp:pc.localDescription}});
  }catch{if(this.peers.get(id)===pc)this.drop(id)}
  finally{this.makingOffer.delete(id)}
 }
 async signal(id:string,packet:Signal){if(!this.stream||!this.allowed.has(id)||this.muted.has(id)||!packet)return;
 if(packet.ready){
  if(this.self<id&&this.allowed.has(id)){
   // The answerer may have lost its peer while ours still looks connected.
   const previous=this.peers.get(id);
   if(previous&&(previous.remoteDescription||performance.now()>=(this.retryAt.get(id)??0)))this.drop(id);
   if(!this.peers.has(id))this.retryAt.delete(id);
  }
  return
 }
 if(!this.peers.has(id)&&packet.sdp?.type!=='offer'){
  if(packet.ice&&this.allowed.has(id)){
   const queued=this.pending.get(id)??[];
   if(queued.length<64){queued.push(packet.ice);this.pending.set(id,queued)}
  }
  return;
 }
 const pc=this.peer(id);
 try{
  if(packet.sdp){
   const polite=this.self<id;
   const offerCollision=packet.sdp.type==='offer'&&(this.makingOffer.has(id)||pc.signalingState!=='stable');
   const ignore=!polite&&offerCollision;
   if(ignore){this.ignoreOffer.add(id);return}
   this.ignoreOffer.delete(id);
   if(offerCollision){
    await pc.setLocalDescription({type:'rollback'} as RTCSessionDescriptionInit).catch(()=>{});
   }
   await pc.setRemoteDescription(packet.sdp);
   if(this.peers.get(id)!==pc)return;
   for(const candidate of this.pending.get(id)||[]){
    // ICE from an earlier attempt can arrive after the replacement offer.
    await pc.addIceCandidate(candidate).catch(()=>{});
   }
   this.pending.delete(id);
   if(packet.sdp.type==='offer'){
    await pc.setLocalDescription(await pc.createAnswer());
    if(this.peers.get(id)===pc)this.send('signal',{to:id,packet:{sdp:pc.localDescription}})
   }
  }else if(packet.ice){
   if(pc.remoteDescription){
    await pc.addIceCandidate(packet.ice).catch(()=>{});
   }else{
    const queued=this.pending.get(id)??[];
    if(queued.length<64){queued.push(packet.ice);this.pending.set(id,queued)}
   }
  }
 }catch{if(this.peers.get(id)===pc&&!this.ignoreOffer.has(id))this.drop(id)}}
}
