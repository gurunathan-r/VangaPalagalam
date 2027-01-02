import {imposterShots} from './shots.js';
// three.js glue for imposter_room.glb: seats players, shuts the door, runs the timer screens, shows the reveal.
import * as THREE from 'three';

export function createImposterAnimator(roomGltf, capacity = 10) {
  const root = roomGltf.scene, mixer = new THREE.AnimationMixer(root), players = new Map(), talking = new Map();
  const shots=imposterShots(root);
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 256;
  const g = canvas.getContext('2d'), tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  root.traverse(o => { if (o.material?.name === 'ImposterTimerScreen') o.material.map = tex; });
  let phase = 'waiting', left = 0, shown = '', result = null;
  const play = (m, clips, name, loop = false) => {
    const a = m.clipAction(THREE.AnimationClip.findByName(clips, name));
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.play(); return a;
  };
  function pose(seat, name, loop = true) {
    const p = players.get(seat); if (!p || p.pose === name) return;
    if(p.gltf.play){p.gltf.play(name);p.pose=name;return}
    p.mixer.stopAllAction(); play(p.mixer, p.gltf.animations, name, loop); p.pose = name;
  }
  function draw() {
    const clock = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    const [top, big] = phase === 'discuss' ? ['DISCUSS', clock] : phase === 'vote' ? ['VOTE NOW', clock]
      : phase === 'reveal' ? [result.caught ? 'CAUGHT!' : 'ESCAPED!', result.name] : ['JOIN IN', `3-${capacity}`];
    if (top + big === shown) return;
    shown = top + big;
    g.fillStyle = '#0b0d10'; g.fillRect(0, 0, 512, 256); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#7ee787'; g.font = 'bold 64px monospace'; g.fillText(top, 256, 62);
    g.fillStyle = '#ffb52e'; g.font = `bold ${big.length > 6 ? 56 : 120}px monospace`; g.fillText(big, 256, 172, 490);
    tex.needsUpdate = true;
  }
  return {
    frame:shots.frame,
    addPlayer(seat, gltf) {
      root.getObjectByName(`PlayerAnchor_${seat}`).add(gltf.scene);
      players.set(seat, { gltf, mixer: gltf.play ? null : new THREE.AnimationMixer(gltf.scene), pose: '' }); pose(seat, 'SitIdle');
    },
    removePlayer(seat) {
      talking.delete(seat);
      const p = players.get(seat);
      if (p) {
        p.mixer?.stopAllAction();
        p.mixer?.uncacheRoot(p.gltf.scene);
        p.gltf.scene.removeFromParent();
        p.gltf.dispose?.();
        players.delete(seat);
      }
    },
    talk(seat) { shots.talk(seat);talking.set(seat, 2.5); },                       // call from onChat
    voteGesture(seat) { pose(seat, 'SitVote', false); },
    apply({ state, secondsLeft }) {                                // call from onUpdate
      shots.apply(state);
      left = secondsLeft ?? 0; result = state.result;
      if (state.phase !== phase) {
        const was = phase; phase = state.phase;
        if (was === 'waiting') {mixer.stopAllAction();play(mixer, roomGltf.animations, 'DoorsClose')}
        if (phase === 'vote') {talking.clear();players.forEach((_,i)=>pose(i,'SitIdle'))}
        if (phase === 'waiting') { talking.clear(); mixer.stopAllAction(); play(mixer, roomGltf.animations, 'DoorsOpen'); players.forEach((_, i) => pose(i, 'SitIdle')); }
        if (phase === 'reveal') {
          play(mixer,roomGltf.animations,`Reveal_${result.imposter}`);
          players.forEach((_,i)=>pose(i,(i===result.imposter)===result.caught?'SitCaught':'Celebrate'))
        }
      }
      if (phase === 'vote') state.voted.forEach(i => pose(i, 'SitVote', false));
    },
    doorOpen: () => phase === 'waiting',                           // pass to step() as imposterDoorOpen
    update(dt) {
      shots.update(dt);
      if (left > 0) left = Math.max(0, left - dt);
      talking.forEach((t, seat) => {
        if (phase === 'discuss' && t > 0) pose(seat, 'SitTalk'); else if (phase === 'discuss') pose(seat, 'SitIdle');
        if (t <= 0) talking.delete(seat); else talking.set(seat, t - dt);
      });
      draw(); mixer.update(dt); players.forEach(p => p.gltf.update ? p.gltf.update(dt) : p.mixer.update(dt));
    },
  };
}
