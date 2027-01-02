import { startLaunchScreen } from './ui/launch-screen';
import { streetRanking } from './ui/street-ranking';
import { forget } from './ui/overhead';
import { createPhone } from './entities/phone.js';
import { city, initWorld } from './world/city-world';
import { createAppState } from './app/state';
import { $, bindHudControls, openPanel, toast } from './app/dom';
import { createSceneRig } from './app/scene';
import { initWardrobe } from './app/wardrobe';
import { createInventoryController } from './app/inventory';
import { createVoiceController } from './app/voice-ui';
import { initAdminUI } from './app/admin-ui';
import { createInputController } from './app/input';
import { createInteractions } from './app/interactions';
import { createNetworkClient } from './app/network';
import { startAnimationLoop } from './app/loop';

const state = createAppState();
let net!: ReturnType<typeof createNetworkClient>;
let interactions!: ReturnType<typeof createInteractions>;
let inventory!: ReturnType<typeof createInventoryController>;
let input!: ReturnType<typeof createInputController>;

const send = (type: string, data: unknown) => net.send(type, data);

const rig = createSceneRig(state, { send, toast });
const wardrobe = initWardrobe(state, rig.avatar, rig.coarsePointer, rig.effects);
const voiceCtrl = createVoiceController(state, send, rig.effects);
const adminCtrl = initAdminUI(state, {
  send,
  focusWorld: rig.focusWorld,
  clubMedia: rig.clubMedia,
  reducedMotion: rig.reducedMotion,
  useItem: () => inventory.useItem(),
  clearInput: () => input.clearAllInput(),
});

inventory = createInventoryController(state, {
  ...rig,
  send,
  stand: () => interactions.stand(),
});

interactions = createInteractions(state, {
  ...rig,
  send,
  voiceUpdate: (ids) => voiceCtrl.voice.update(ids),
  refreshInventory: () => inventory.refreshInventory(),
  saveBites: () => inventory.saveBites(),
  equip: (item) => inventory.equip(item),
  resetBoost: () => input.resetBoost(),
  canTeleport: adminCtrl.canTeleport,
  connectNeighbors: () => net.connectNeighbors(),
});

const phone = createPhone({
  garage: () =>
    rig.scooter.menu(
      rig.avatar,
      state.yaw,
      state.space === 'street' && !state.seated && !rig.avatar.userData.fall && !rig.avatar.userData.shove
    ),
  renderer: rig.renderer,
  send: (message: unknown) => send('phone', message),
  iceServers: () => voiceCtrl.voice.ice,
  toast,
  onConfessions: () => adminCtrl.confessionApp.open(),
  enabled: () => state.entered && state.connected,
  blocked: (id: string) => state.muted.has(id),
  onToggle(open: boolean) {
    rig.avatar.userData.phoneOpen = open;
    send('phone-view', open);
    input.clearAllInput();
    if (!open) rig.focusWorld();
  },
  onCall(active: boolean) {
    state.calling = active;
    if (active) {
      state.resumeProximity = !!voiceCtrl.voice.stream;
      voiceCtrl.voice.stop();
      $('status').textContent = 'Proximity voice paused during call';
    } else {
      $('status').textContent = 'Connected · voice off';
      if (state.resumeProximity && state.connected) {
        toast('Call ended · Resuming proximity voice');
        void voiceCtrl.toggleVoice();
      }
    }
    $('phone').textContent = active ? 'In call · P' : 'Phone · P';
    voiceCtrl.updateMic();
  },
});

input = createInputController(state, {
  ...rig,
  isPhoneOpen: () => phone.isOpen(),
  onSwingBat: () => inventory.playBat('swing'),
  onRefreshInventory: () => inventory.refreshInventory(),
  onUseNearby: () => interactions.useNearby(),
  onShootBall: () => interactions.shootBall(),
  onJump: () => interactions.jump(),
  onThrowPapers: () => inventory.throwPapers(),
  onUseItem: () => inventory.useItem(),
  onFall: () => inventory.playBat('fall'),
  onEquipSlot: (index) => inventory.equipSlot(index),
});

const intro = $<HTMLDialogElement>('intro');
intro.close();
intro.remove();
const completeLaunchScreen = startLaunchScreen(() =>
  openPanel('login', state.keys, () => input.clearAllInput())
);

net = createNetworkClient(state, {
  ...rig,
  ...voiceCtrl,
  ...adminCtrl,
  ...interactions,
  ...inventory,
  phone,
  dressAdmin: wardrobe.dressAdmin,
  completeLaunchScreen,
});

inventory.bind();
interactions.bind();
input.bind();
voiceCtrl.bind();
adminCtrl.bind();
$('phone').onclick = phone.toggle;

bindHudControls({
  isConnected: () => state.connected,
  isEffectsEnabled: () => rig.effects.enabled,
  toggleEffects: () => rig.effects.toggle(),
  playClick: () => rig.effects.play('click'),
  isScooterSound: () => state.scooterSound,
  toggleScooterSound: () => {
    state.scooterSound = !state.scooterSound;
    localStorage.setItem('vp-scooter-sound', state.scooterSound ? 'on' : 'off');
    if (state.scooterSound) rig.scooter.preload();
  },
  onBoard: () => send('board', null),
  onSignIn: (username) => {
    state.nickname = username;
    net.connectNeighbors();
  },
  onMute: (id) => {
    rig.effects.play('click');
    state.muted.add(id);
    forget(id);
    voiceCtrl.voice.mute(id);
    toast('Player muted');
  },
  onChat: (text) => {
    if (!state.connected) {
      toast('Connect to send a message');
      return false;
    }
    send('chat', text);
    return true;
  },
});

$('arrival').onsubmit = async (e) => {
  e.preventDefault();
  if (state.entered || $<HTMLButtonElement>('enter-world').disabled) return;
  state.worldRequested = true;
  input.updateLandscapeGate();
  state.nickname = $('nick').value.trim().slice(0, 22) || 'Resident';
  localStorage.setItem('vp-nickname', state.nickname);
  $<HTMLButtonElement>('enter-world').disabled = true;
  rig.radio.mix.unlock();
  rig.radio.enter('street');
  rig.effects.unlock();
  rig.scooter.preload();
  rig.effects.play('enter');
  if (input.mobileDevice()) void input.changeFullscreen(true).catch(() => {});

  $('welcome').hidden = true;
  $('loading').hidden = false;
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  void rig.paintball.load().catch((error) => console.error('Paintball assets unavailable:', error));
  try {
    await Promise.all([
      rig.rail.load().catch((err) => {
        console.error(err);
        $('assets').textContent = 'Train assets unavailable. Reload to retry.';
      }),
      initWorld((ready, total) => {
        const bar = $<HTMLProgressElement>('loadbar');
        bar.max = Math.max(1, total);
        bar.value = ready;
        $('loadstatus').textContent = 'Loading city models · ' + ready + ' / ' + total;
      }),
    ]);
  } catch (error) {
    console.error('World load failed:', error);
    $('loadstatus').textContent = 'Could not load the city. Check your connection and retry.';
    const loading = $('loading');
    let retry = loading.querySelector<HTMLButtonElement>('#load-retry');
    if (!retry) {
      retry = document.createElement('button');
      retry.id = 'load-retry';
      retry.type = 'button';
      retry.textContent = 'Retry';
      retry.onclick = () => location.reload();
      loading.append(retry);
    }
    $<HTMLButtonElement>('enter-world').disabled = false;
    return;
  }
  state.roadside = streetRanking(city);
  state.roadside.render(state.leaders);
  $('loadstatus').textContent = 'Preparing your first view…';
  input.clearAllInput();
  state.entered = true;
  state.last = performance.now();
  wardrobe.disposePreview();
  $('gameui').hidden = false;
  $('gameui').inert = state.landscapeBlocked;
  if (!state.landscapeBlocked) {
    rig.focusWorld();
    if (!document.body.classList.contains('touch-controls')) input.lockCamera();
  }
  if (localStorage.getItem('vp-voice') !== 'off') void voiceCtrl.toggleVoice();
};

startAnimationLoop(state, {
  ...rig,
  ...interactions,
  voice: voiceCtrl.voice,
  phone,
  send,
});
