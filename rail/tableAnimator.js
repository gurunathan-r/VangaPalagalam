import {tableShots} from './shots.js';
// three.js glue: plays the table and player clips when server events arrive.
import * as THREE from 'three';

export function createTableAnimator(tableGltf) {
  const root = tableGltf.scene, size = tableGltf.scene.getObjectByName('Table').userData.seats;
  const mixer = new THREE.AnimationMixer(root), players = new Map(), queue = [];
  const node = n => root.getObjectByName(n);
  const shots=tableShots(root);
  let wait = 0;
  const play = (m, clips, name, loop = false) => {
    const a = m.clipAction(THREE.AnimationClip.findByName(clips, name));
    a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce); a.clampWhenFinished = true; a.play(); return a;
  };
  function pose(seat, name, loop) {
    const p = players.get(seat); if (!p) return;
    if(p.gltf.play){p.gltf.play(name);p.pose=name;return}
    p.mixer.stopAllAction(); play(p.mixer, p.gltf.animations, name, loop); p.pose = name;
  }
  function addPlayer(seat, playerGltf) {
    node(`PlayerAnchor_${seat}`).add(playerGltf.scene);
    players.set(seat, { gltf: playerGltf, mixer: new THREE.AnimationMixer(playerGltf.scene) });
    pose(seat, 'SitIdle', true);
  }
  function removePlayer(seat) { const p = players.get(seat); if (p) { p.gltf.scene.removeFromParent(); p.gltf.dispose?.(); players.delete(seat); } }
  function run(e) {
    shots.cue(e);
    if (e.type === 'spin') { play(mixer, tableGltf.animations, 'DrumSpin'); return 1.6; }
    if (e.type === 'turn') {
      node('Pointer').rotation.y = -e.seat / size * Math.PI * 2;
      players.forEach((p, i) => { if (p.pose !== 'Eliminated') pose(i, i === e.seat ? 'Nervous' : 'SitIdle', true); });
      return 0.3;
    }
    if (e.type === 'pulled') { mixer.existingAction(THREE.AnimationClip.findByName(tableGltf.animations, 'DrumSpin'))?.stop(); node('Drum').rotation.y = e.chamber * Math.PI / 3; play(mixer, tableGltf.animations, `PullLever_${e.seat}`); pose(e.seat, 'PullLever'); return 1.2; }
    if (e.type === 'eliminated') { play(mixer, tableGltf.animations, `Eliminate_${e.seat}`); pose(e.seat, 'Eliminated'); return 2.2; }
    if (e.type === 'winner' && e.seat !== null) { pose(e.seat, 'Celebrate', true); return 3; }
    if (e.type === 'reset') { mixer.stopAllAction(); node('Pointer').rotation.y=0; node('Drum').rotation.y=0; players.forEach((_, i) => pose(i, 'SitIdle', true)); }
    return 0;
  }
  return {
    addPlayer, removePlayer, frame:shots.frame,
    restore(events) {
      queue.length = 0; wait = 0;
      for (const event of events) run(event);
      mixer.update(5);
    },
    handle: events => queue.push(...events),           // pass update.events from the server
    update(dt) {                                       // call every frame
      wait -= dt;
      while (wait <= 0 && queue.length) wait = run(queue.shift());
      shots.update(dt); mixer.update(dt); players.forEach(p => p.gltf.update ? p.gltf.update(dt) : p.mixer.update(dt));
    },
  };
}
