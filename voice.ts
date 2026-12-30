type Signal={ready?:boolean,sdp?:RTCSessionDescriptionInit,ice?:RTCIceCandidateInit};
export class Voice{
 stream:MediaStream|null=null;ice:RTCIceServer[]=[];self='';peers=new Map<string,RTCPeerConnection>();audio=new Map<string,HTMLAudioElement>();allowed=new Set<string>();pending=new Map<string,RTCIceCandidateInit[]>();muted=new Set<string>();epoch=0;
 private context:AudioContext|null=null;private meter:AnalyserNode|null=null;
 private samples=new Float32Array(512);private holdUntil=0;
 speaking(now:number){
  if(!this.meter||!this.stream?.active)return false;
  this.meter.getFloatTimeDomainData(this.samples);let energy=0;
  for(const v of this.samples)energy+=v*v;
  if(energy/this.samples.length>.00035)this.holdUntil=now+230;
  return now<this.holdUntil
 }
 constructor(private send:(type:string,data:unknown)=>void){}
 async start(){const epoch=++this.epoch;const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});if(epoch!==this.epoch){stream.getTracks().forEach(t=>t.stop());return}this.stream=stream;
 try{const ctx=this.context=new AudioContext();this.meter=ctx.createAnalyser();this.meter.fftSize=this.samples.length;ctx.createMediaStreamSource(stream).connect(this.meter);void ctx.resume().catch(()=>{})}catch{this.meter=null}
 this.send('voice',true)}
 stop(){this.epoch++;this.meter?.disconnect();this.meter=null;this.holdUntil=0;if(this.context)void this.context.close().catch(()=>{});this.context=null;this.stream?.getTracks().forEach(t=>t.stop());this.stream=null;this.send('voice',false);for(const id of [...this.peers.keys()])this.drop(id);this.allowed.clear()}
 drop(id:string){this.peers.get(id)?.close();this.peers.delete(id);this.audio.get(id)?.remove();this.audio.delete(id);this.pending.delete(id)}
 mute(id:string){this.muted.add(id);this.drop(id)}
 peer(id:string){let pc=this.peers.get(id);if(pc)return pc;pc=new RTCPeerConnection({iceServers:this.ice});this.peers.set(id,pc);for(const track of this.stream!.getAudioTracks())pc.addTrack(track,this.stream!);
 const recover=()=>{
  if(this.peers.get(id)!==pc||pc.connectionState==='connected')return;
  this.drop(id);
  if(this.self>id&&this.allowed.has(id))this.send('signal',{to:id,packet:{ready:true}})
 };
 setTimeout(recover,10000);
 pc.onconnectionstatechange=()=>{
  if(pc.connectionState==='failed')recover();
  if(pc.connectionState==='disconnected')setTimeout(recover,2000)
 };
 pc.onicecandidate=e=>{if(this.peers.get(id)===pc&&e.candidate)this.send('signal',{to:id,packet:{ice:e.candidate.toJSON()}})};pc.ontrack=e=>{if(this.peers.get(id)!==pc)return;const a=document.createElement('audio');a.autoplay=true;a.srcObject=e.streams[0];document.body.append(a);this.audio.set(id,a);void a.play().catch(()=>{})};return pc}
 async update(ids:string[]){const previous=this.allowed;this.allowed=new Set(ids.filter(id=>!this.muted.has(id)));for(const id of [...this.peers.keys()])if(!this.allowed.has(id))this.drop(id);
 if(!this.stream)return;
 for(const id of this.allowed)if(this.self>id&&!previous.has(id)&&!this.peers.has(id))this.send('signal',{to:id,packet:{ready:true}});
 for(const id of this.allowed)if(this.self<id&&!this.peers.has(id)){const pc=this.peer(id);try{await pc.setLocalDescription(await pc.createOffer());if(this.peers.get(id)===pc)this.send('signal',{to:id,packet:{sdp:pc.localDescription}})}catch{if(this.peers.get(id)===pc)this.drop(id)}}}
 async signal(id:string,packet:Signal){if(!this.stream||this.muted.has(id)||!packet)return;
 if(packet.ready){if(this.self<id)this.drop(id);return}
 if(packet.sdp?.type==='offer')this.drop(id);
 else if(!this.peers.has(id))return;
 const pc=this.peer(id);
 try{if(packet.sdp){await pc.setRemoteDescription(packet.sdp);if(this.peers.get(id)!==pc)return;for(const candidate of this.pending.get(id)||[])await pc.addIceCandidate(candidate);this.pending.delete(id);
 if(packet.sdp.type==='offer'){await pc.setLocalDescription(await pc.createAnswer());if(this.peers.get(id)===pc)this.send('signal',{to:id,packet:{sdp:pc.localDescription}})}}
 else if(packet.ice){if(pc.remoteDescription)await pc.addIceCandidate(packet.ice);else this.pending.set(id,[...(this.pending.get(id)||[]),packet.ice])}}catch{if(this.peers.get(id)===pc)this.drop(id)}}
}
