import * as T from 'three';
import { gameOrigin } from '../config/game-origin';
import { dress, initial, releaseAvatar, tumble } from '../entities/avatar';
import { marketStock, syncStock } from '../entities/market-stock';
import { blocked, campus } from '../world/city-world';
import { forget, say } from '../ui/overhead';
import { withinVoiceRange } from '../audio/voice';
import type { Voice } from '../audio/voice';
import type { Effects } from '../audio/effects';
import type { RoomMedia } from '../audio/room-media';
import type { ClubRadio } from '../audio/club-radio';
import { benches } from '../../shared/rail/route.mjs';
import { styleKey } from '../utils/style-key';
import {
  $,
  openPanel,
  toast,
  logChat,
  createBroadcaster,
  celebrateWinner,
} from './dom';
import type { AppState, Item } from './state';

const MAX_RECONNECT_ATTEMPTS = 8;
const SILENT_TYPES = new Set(['move', 'voice', 'signal', 'paintball-ping', 'phone-view']);
const isTouch = () => document.body.classList.contains('touch-controls');

export interface NetworkDeps {
  scene: T.Scene;
  avatar: T.Group;
  personalStrobe: T.PointLight;
  performer: { group: T.Group };
  concert: { state: Record<string, unknown> };
  radio: ClubRadio;
  clubMedia: RoomMedia;
  cinemaMedia: RoomMedia;
  theater: { refresh: () => void };
  effects: Effects;
  voice: Voice;
  updateMic: () => void;
  scooter: {
    active: boolean;
    syncVehicles: (data: any) => void;
    sync: (data: any[], self: string) => boolean;
    beep: (id: string) => void;
  };
  rail: {
    sync: (time: number) => void;
    dome: (enabled: boolean) => void;
    game: (data: any) => void;
    chat: (data: any) => void;
    active: () => unknown;
    occupancy: (players: any[]) => void;
    parent: (id: string) => T.Object3D;
    trainBlocked: (x: number, z: number) => boolean;
  };
  paintball: {
    apply: (data: any) => void;
    shot: (data: any) => void;
    pong: (data: any) => void;
    playerLabel: (id: string, name: string) => string;
  };
  papers: { toss: (actor: T.Group) => void };
  basketballs: {
    shoot: (x: number, y: number, z: number, yaw: number, local: boolean, power: number) => void;
  };
  adminUI: {
    status: (data: any) => void;
    list: (data: any, self: string) => void;
    sync: (show: any) => void;
  };
  confessionApp: { render: (data: any) => void };
  map: { update: (data: any) => void };
  phone: {
    roster: (data: any, self: string) => void;
    message: (data: any) => void;
  };
  stamp: (id: string) => void;
  activities: { coffeeReady: () => void };
  action: HTMLSelectElement;
  dressAdmin: () => void;
  completeLaunchScreen: () => void;
  visit: (id: string, notifyServer?: boolean) => void;
  nameOf: (id: string) => string;
  refreshHome: () => void;
  refreshInventory: () => void;
  showItem: (g: T.Group, item: Item) => void;
  equip: (item: Item) => void;
  stand: () => void;
  sit: (seat: any) => void;
  updateDoor: () => void;
  onArenaPad: () => boolean;
  joinArena: () => void;
  closeHugPrompt: () => void;
}

export function createNetworkClient(state: AppState, deps: NetworkDeps) {
  let socket: WebSocket | null = null;
  let reconnectAttempt = 0;
  let reconnectTimer = 0;
  let deniedReceived = false;
  let malformedLogged = false;
  let lastOfflineWarn = -Infinity;
  let reconnectOverlay: HTMLDivElement | null = null;
  let reconnectText: HTMLSpanElement | null = null;
  let reconnectBtn: HTMLButtonElement | null = null;
  const broadcaster = createBroadcaster();

  function showReconnectOverlay(message: string, actionLabel?: string, onAction?: () => void): void {
    if (!reconnectOverlay) {
      reconnectOverlay = document.createElement('div');
      reconnectOverlay.id = 'reconnect-status';
      reconnectOverlay.setAttribute('role', 'status');
      reconnectOverlay.setAttribute('aria-live', 'polite');
      Object.assign(reconnectOverlay.style, {
        position: 'fixed',
        top: '14px',
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: '1200',
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '8px 14px',
        borderRadius: '12px',
        background: 'rgba(18, 22, 30, 0.92)',
        color: '#fff6df',
        font: '600 13px system-ui, sans-serif',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
        border: '1px solid rgba(255, 232, 180, 0.25)',
      });
      reconnectText = document.createElement('span');
      reconnectBtn = document.createElement('button');
      reconnectBtn.type = 'button';
      Object.assign(reconnectBtn.style, {
        border: '0',
        borderRadius: '8px',
        background: '#e0a94d',
        color: '#1b160d',
        font: '600 12px system-ui, sans-serif',
        padding: '4px 10px',
        cursor: 'pointer',
      });
      reconnectOverlay.append(reconnectText, reconnectBtn);
      document.body.append(reconnectOverlay);
    }
    reconnectOverlay.hidden = false;
    reconnectOverlay.style.display = 'flex';
    reconnectText!.textContent = message;
    if (actionLabel && onAction) {
      reconnectBtn!.hidden = false;
      reconnectBtn!.textContent = actionLabel;
      reconnectBtn!.onclick = onAction;
    } else {
      reconnectBtn!.hidden = true;
    }
  }

  function hideReconnectOverlay(): void {
    if (reconnectOverlay) {
      reconnectOverlay.hidden = true;
      reconnectOverlay.style.display = 'none';
    }
  }

  function openLoginAgain(): void {
    clearTimeout(reconnectTimer);
    reconnectTimer = 0;
    state.reconnecting = false;
    state.connected = false;
    state.resumeToken = '';
    reconnectAttempt = 0;
    hideReconnectOverlay();
    $('authenticate').disabled = false;
    openPanel('login', state.keys);
  }

  function scheduleReconnect(): void {
    clearTimeout(reconnectTimer);
    if (reconnectAttempt >= MAX_RECONNECT_ATTEMPTS) {
      state.reconnecting = false;
      showReconnectOverlay('Server is offline. Could not reconnect.', 'Retry', () => {
        reconnectAttempt = 0;
        scheduleReconnect();
      });
      return;
    }
    const base = Math.min(15000, 1000 * 2 ** reconnectAttempt);
    const delay = base + Math.floor(Math.random() * 500);
    reconnectAttempt++;
    state.reconnecting = true;
    showReconnectOverlay(`Reconnecting… (${reconnectAttempt}/${MAX_RECONNECT_ATTEMPTS})`);
    reconnectTimer = window.setTimeout(() => {
      connectNeighbors(0, true);
    }, delay);
  }

  function send(type: string, data: unknown): void {
    if (socket?.readyState === 1) {
      socket.send(JSON.stringify({ type, data }));
      return;
    }
    if (!SILENT_TYPES.has(type) && (state.connected || state.reconnecting)) {
      const now = performance.now();
      if (now - lastOfflineWarn > 2500) {
        lastOfflineWarn = now;
        toast(state.reconnecting ? 'Reconnecting to server…' : 'Not connected to server.');
      }
    }
  }

  function removePeer(id: string): void {
    forget(id);
    const e = state.peers.get(id);
    if (!e) return;
    e.g.removeFromParent();
    releaseAvatar(e.g);
    state.peers.delete(id);
  }

  function applyShow(data: any): void {
    state.show = data.show ?? data;
    deps.performer.group.visible = state.show.stage;
    deps.radio.venues(state.show.stage, state.show.club);
    deps.rail.dome(state.show.domeLasers);
    Object.assign(deps.concert.state, {
      mode: state.show.stageChill ? 'chill' : 'party',
      lights: state.show.stageLights,
      lasers: state.show.stageLasers,
    });
    deps.adminUI.sync(state.show);
  }

  function applyMeal(data: any): void {
    if (data.space !== state.space) return;
    const peer = state.peers.get(data.id);
    if (peer) {
      peer.g.userData.meal = data.item;
      peer.g.userData.mealAt = performance.now();
    }
  }

  const handlers: Record<string, (data: any) => void> = {
    'admin-status': (data) => deps.adminUI.status(data),
    map: (data) => {
      deps.adminUI.list(data, state.self);
      deps.map.update(data);
      deps.phone.roster(data, state.self);
    },
    phone: (data) => deps.phone.message(data),
    'hug-invite': (data) => {
      if (state.muted.has(data.from)) {
        send('hug-answer', { token: data.token, accept: false });
        return;
      }
      state.hugToken = data.token;
      $('hug-question').textContent = data.name + ' would like a hug.';
      $('hug-invite').hidden = false;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    'hug-closed': (data) => {
      if (state.hugToken === data.token) deps.closeHugPrompt();
      if (data.message) toast(data.message);
    },
    hug: (data) => {
      if (state.space !== data.space) return;
      for (const member of data.pair) {
        const g = member.id === state.self ? deps.avatar : state.peers.get(member.id)?.g;
        if (!g) continue;
        if (g === deps.avatar) deps.stand();
        g.position.set(member.x, 0, member.z);
        g.rotation.y = member.yaw;
        g.userData.hugAt = performance.now();
      }
    },
    'arena-teleport': (data) => {
      deps.visit('arena');
      deps.equip('bat');
      deps.avatar.position.set(data.x, 0, data.z);
      state.yaw = state.basis = Math.atan2(data.x, data.z);
      toast('Knock opponents off the platform to win!');
    },
    'arena-return': (data) => {
      if (state.space !== 'arena') return;
      state.streetPos.set(data.x, 0, data.z);
      delete deps.avatar.userData.fall;
      deps.avatar.userData.dropAge = 0;
      state.held = 'hand';
      deps.visit('street', false);
      if (!data.won) toast('Ring-out! You’re back in the city.');
    },
    'arena-status': (data) => {
      state.arenaStatus = data;
    },
    'arena-winner': (data) => {
      celebrateWinner(
        data.name,
        () => deps.effects.play('fireworks'),
        state.baskets
      );
    },
    'train-arrival': (data) => {
      if (state.space !== 'ride') return;
      deps.rail.sync(data.time);
      toast(
        (data.origin === 'hall' ? 'Games Arena' : 'West End') +
          ' · Get off when the doors open or stay aboard'
      );
    },
    'train-seat': (data) => {
      if (state.space !== 'ride') return;
      const b = benches[data];
      deps.sit({ ...b, label: 'Train bench', solid: { x: b.x, z: b.z, w: 0.7, d: 1 } });
      state.standSpot.set(b.x, 0, 0);
      state.yaw = state.basis = b.yaw + Math.PI;
      state.pitch = 0.07;
      toast(isTouch() ? 'Seated · Tap Stand or move to stand' : 'Seated · Press E or move to stand');
    },
    'paintball-state': (data) => deps.paintball.apply(data),
    'paintball-shot': (data) => deps.paintball.shot(data),
    'paintball-pong': (data) => deps.paintball.pong(data),
    'paintball-motion': (data) => {
      if (state.space !== 'paintball') return;
      for (const [id, x, z, yaw, pitch, lift, entry] of data) {
        const peer = state.peers.get(id);
        if (!peer) continue;
        if (peer.g.userData.paintEntry !== entry) {
          peer.g.userData.paintEntry = entry;
          peer.g.position.x = x;
          peer.g.position.z = z;
        }
        peer.x = x;
        peer.z = z;
        peer.yaw = yaw;
        peer.g.userData.paintPitch = pitch;
        peer.g.userData.lift = lift;
      }
    },
    'paintball-spawn': (data) => {
      if (state.space !== 'paintball') return;
      deps.avatar.position.set(data.x, 0, data.z);
      state.yaw = state.basis = data.yaw;
      state.pitch = 0;
      state.lastInput = NaN;
    },
    'rail-stop': (data) => {
      deps.rail.sync(data.time);
      state.held = 'hand';
      deps.visit(data.space, false);
      deps.avatar.position.set(data.x, 0, data.z);
      state.yaw = state.basis =
        data.space === 'ride' || data.space === 'hall' ? -Math.PI / 2 : 0;
      state.pitch = data.space === 'ride' ? 0.05 : 0.28;
      if (data.space === 'paintball') {
        toast(
          isTouch()
            ? 'Ready up for Paintball'
            : 'Ready up for Paintball · Click or press F to shoot'
        );
        return;
      }
      if (data.teleport) {
        toast('Teleported · ' + deps.nameOf(data.space));
        return;
      }
      toast(
        data.space === 'ride'
          ? isTouch()
            ? 'Walk down the aisle · Exit at an open door'
            : 'Walk down the aisle · E to sit or exit at an open door'
          : data.space === 'hall'
            ? 'Follow the ramp to the games · Return here for West End'
            : 'Welcome back to West End'
      );
    },
    game: (data) => {
      deps.rail.game(data);
      if (deps.rail.active()) {
        state.keys.clear();
        state.forward = state.side = 0;
        state.jumpStart = -Infinity;
      }
      deps.updateDoor();
    },
    discussion: (data) => deps.rail.chat(data),
    denied: (data) => {
      deniedReceived = true;
      clearTimeout(reconnectTimer);
      reconnectTimer = 0;
      $('error').textContent = data;
      if (state.reconnecting || state.connected) {
        state.reconnecting = false;
        state.resumeToken = '';
        showReconnectOverlay(String(data || 'Session expired. Sign in again.'), 'Sign in', openLoginAgain);
      }
      socket?.close();
    },
    show: (data) => applyShow(data),
    welcome: (data) => {
      const resumed = !!data.resumed;
      clearTimeout(reconnectTimer);
      reconnectTimer = 0;
      reconnectAttempt = 0;
      deniedReceived = false;
      state.reconnecting = false;
      state.resumeToken = typeof data.resumeToken === 'string' ? data.resumeToken : '';
      hideReconnectOverlay();
      applyShow(data);
      if (data.kct) {
        campus.syncDoors(data.kct.doors);
        campus.liftState(data.kct.trip, data.time);
      }
      syncStock(data.stock ?? data);
      deps.refreshInventory();
      deps.rail.sync(data.time);
      $('admin').hidden = !data.admin;
      if (data.admin) {
        deps.scene.add(deps.personalStrobe);
        deps.dressAdmin();
      }
      state.concertEpoch = data.concertEpoch ?? state.concertEpoch;
      deps.clubMedia.key = deps.cinemaMedia.key = data.uploadKey;
      state.mapColor = data.color ?? 0;
      state.connected = true;
      state.self = deps.voice.self = data.id;
      deps.voice.ice = data.ice;
      state.home = data.home;
      if (!resumed) {
        $('password').value = '';
        $('nick').value = state.nickname;
        deps.completeLaunchScreen();
        $<HTMLDialogElement>('login').close();
        forget('local');
        deps.effects.play('join');
        if (state.space.startsWith('home:')) deps.visit('street');
        if (state.arenaJoinPending && deps.onArenaPad()) deps.joinArena();
        state.arenaJoinPending = false;
      } else {
        toast('Reconnected to the city');
      }
      send('enter', state.space);
      send('equip', state.held);
      $('status').textContent = 'Connected · voice off';
      deps.updateMic();
      deps.refreshHome();
    },
    broadcast: (data) => broadcaster.push(data),
    announcement: (data) => {
      toast('Admin · ' + data);
      logChat('Admin · ' + data);
    },
    'kct-door': (data) => campus.syncDoor(data),
    'kct-lift': (data) => campus.liftState(data.trip, data.time),
    confessions: (data) => deps.confessionApp.render(data),
    'street-board': (data) => {
      state.leaders = data;
      state.roadside?.render(state.leaders);
    },
    board: (data) => {
      state.leaders = data;
      state.roadside?.render(state.leaders);
      $('leaders').replaceChildren(
        ...data.map((r: any) => {
          const li = document.createElement('li');
          li.textContent = r.name + ' · ' + (r.ms / 3600000).toFixed(3) + ' h';
          return li;
        })
      );
      openPanel('ranking', state.keys);
    },
    coffeeReady: () => {
      deps.equip('coffee');
      deps.stamp('cafe');
      deps.activities.coffeeReady();
    },
    coffeeSip: (data) => {
      if (data.space !== state.space) return;
      const actor = data.id === state.self ? deps.avatar : state.peers.get(data.id)?.g;
      if (actor) {
        actor.userData.meal = 3;
        actor.userData.mealAt = performance.now();
      }
      if (actor === deps.avatar) {
        setTimeout(() => deps.effects.play('sip'), 560);
        const { coffees, coffeeSips } = marketStock();
        toast(
          coffeeSips
            ? 'Coffee · ' + (5 - coffeeSips) + ' sips left'
            : 'Cup finished · ' + coffees + ' left'
        );
        if (!coffees) deps.equip('hand');
      }
    },
    basket: () => {
      deps.stamp('court');
      state.baskets++;
      celebrateWinner(
        '',
        () => deps.effects.play('fireworks'),
        state.baskets,
        true
      );
    },
    stock: (data) => {
      syncStock(data.stock ?? data);
      deps.refreshInventory();
    },
    cafeSnack: applyMeal,
    compaDrink: applyMeal,
    papers: (data) => {
      if (state.space !== 'theater') return;
      const actor = data.id === state.self ? deps.avatar : state.peers.get(data.id)?.g;
      if (actor) deps.papers.toss(actor);
    },
    snack: (data) => {
      if (data.space !== state.space) return;
      const peer = state.peers.get(data.id);
      if (peer) peer.g.userData.snackAt = performance.now();
    },
    bat: (data) => {
      if (data.space !== state.space) return;
      const actor = state.peers.get(data.actor);
      if (actor && data.swing) actor.g.userData.swingAt = performance.now();
      const target = data.target === state.self ? deps.avatar : state.peers.get(data.target)?.g;
      const impact = data.impact || (data.swing && target);
      if (impact) {
        const x = data.x ?? target?.position.x;
        const z = data.z ?? target?.position.z;
        const distance = Math.hypot(x - deps.avatar.position.x, z - deps.avatar.position.z);
        if (distance < 18) deps.effects.play('impact', 'paving', 1 - distance / 20);
        if (target) {
          if (target === deps.avatar && state.seated) deps.stand();
          const hitter = data.actor === state.self ? deps.avatar : actor?.g;
          const angle =
            data.angle ??
            (hitter
              ? Math.atan2(x - hitter.position.x, z - hitter.position.z)
              : target.rotation.y + Math.PI);
          target.position.x = x;
          target.position.z = z;
          target.userData.shove = {
            age: 0,
            angle,
            stopped: false,
            hit: data.hit || '',
            confirmed: !data.hit,
          };
          target.rotation.y = angle + Math.PI;
          tumble(target, true);
        }
      } else if (target) {
        if (target === deps.avatar && state.seated) deps.stand();
        tumble(target);
      }
    },
    basketball: (data) => {
      if (state.space === 'street') {
        deps.basketballs.shoot(data.x, data.y, data.z, data.yaw, false, data.power);
      }
    },
    media: (data) => {
      if (data.room !== state.space && !(state.space === 'street' && data.room === 'club')) {
        return;
      }
      if (data.room === 'club') {
        deps.clubMedia.apply(data);
        deps.radio.refresh();
      }
      if (state.space === 'theater') {
        deps.cinemaMedia.apply(data);
        deps.theater.refresh();
      }
    },
    screening: (data) => {
      if (state.space === 'theater' && data.spawn) {
        deps.avatar.position.set(data.spawn.x, 0, data.spawn.z);
      }
    },
    home: (data) => {
      deps.effects.play('key');
      state.home = data;
      deps.refreshHome();
      toast('Apartment claimed. Your key is saved on the server.');
    },
    notice: (data) => toast(data),
    chat: (data) => {
      if (state.muted.has(data.from)) return;
      deps.effects.play('chat');
      logChat(data.nick + ' · ' + data.text);
      say(data.from, data.text);
    },
    signal: (data) => {
      if (data.space === state.space) {
        void deps.voice.signal(data.from, data.packet);
      }
    },
    horn: (data) => deps.scooter.beep(data.id),
    scooters: (data) => deps.scooter.syncVehicles(data),
    people: (data) => {
      const changedRide = deps.scooter.sync(state.space === 'street' ? data : [], state.self);
      if (changedRide) {
        deps.action.disabled = deps.scooter.active;
        for (const id of ['jump', 'fall']) $(id).hidden = deps.scooter.active;
        if (deps.scooter.active) {
          deps.stand();
          state.held = 'hand';
          state.jumpStart = -Infinity;
          delete deps.avatar.userData.fall;
          delete deps.avatar.userData.mealAt;
          const local = data.find((p: any) => p.id === state.self);
          if (local) {
            deps.avatar.position.x = local.x;
            deps.avatar.position.z = local.z;
            deps.avatar.userData.scooter = local.driver === state.self ? 'driver' : 'rear';
            state.yaw = local.yaw - Math.PI;
          }
          state.pitch = 0.22;
          send('equip', 'hand');
        } else {
          if (deps.avatar.userData.scooter && state.space === 'street') {
            const p = deps.avatar.position;
            const a = deps.avatar.rotation.y;
            for (const side of [1, -1]) {
              const x = p.x + side * Math.cos(a);
              const z = p.z - side * Math.sin(a);
              if (!blocked(x, z, state.space, undefined, deps.avatar.userData.floorY) && !deps.rail.trainBlocked(x, z)) {
                p.x = x;
                p.z = z;
                break;
              }
            }
          }
          delete deps.avatar.userData.scooter;
        }
        deps.refreshInventory();
      }
      if (state.space === 'ride') deps.rail.occupancy(data);
      const people = $<HTMLSelectElement>('people');
      const previous = people.value;
      const roster = data.filter((p: any) => p.id !== state.self && p.space === state.space);
      const signature = roster.map((p: any) => p.id).join(',');
      const changed = people.dataset.ids !== signature;
      if (changed) {
        people.replaceChildren();
        people.dataset.ids = signature;
      }
      const ids = new Set<string>();
      const nearby: { id: string; dist: number }[] = [];
      for (const player of data) {
        if (player.id === state.self) continue;
        const local = player.space === state.space;
        if (
          !local &&
          !(state.space === 'ride' && ['hall', 'street'].includes(player.space)) &&
          !(player.space === 'ride' && ['hall', 'street'].includes(state.space))
        ) {
          continue;
        }
        ids.add(player.id);
        if (local && changed) people.add(new Option(player.nick, player.id));
        const dx = player.x - deps.avatar.position.x;
        const dz = player.z - deps.avatar.position.z;
        const dy =
          state.space === 'street'
            ? (player.floorY ?? 0) - (deps.avatar.userData.floorY ?? 0)
            : 0;
        if (
          local &&
          player.voice &&
          withinVoiceRange(dx, dz, dy, deps.voice.allowed.has(player.id))
        ) {
          nearby.push({ id: player.id, dist: Math.hypot(dx, dz, dy) });
        }
        let e = state.peers.get(player.id);
        if (!e) {
          e = {
            g: new T.Group(),
            key: '',
            action: 'Stand',
            speed: 0,
            updated: 0,
            x: player.x,
            z: player.z,
            yaw: player.yaw,
            speaking: false,
          };
          state.peers.set(player.id, e);
        }
        if (e.g.userData.space !== player.space) {
          e.g.userData.space = player.space;
          e.updated = 0;
          deps.rail.parent(player.space).add(e.g);
        }
        e.g.userData.phoneOpen = player.phoneOpen === true;
        e.g.userData.scooter = player.driver
          ? player.driver === player.id
            ? 'driver'
            : 'rear'
          : undefined;
        e.g.userData.scooterLean = Number(player.lean) || 0;
        e.g.visible = player.game == null;
        e.g.userData.lift = player.lift || 0;
        e.g.userData.remoteFloor = player.floorY;
        e.g.userData.paintballId = player.id;
        e.g.userData.nick =
          state.space === 'paintball'
            ? deps.paintball.playerLabel(player.id, player.nick)
            : player.nick;
        const key = styleKey(player.style, player.admin);
        if (e.key !== key) {
          dress(e.g, { ...initial, ...player.style }, player.admin);
          e.key = key;
        }
        deps.showItem(e.g, player.item ?? 'hand');
        const stamp = performance.now();
        const travel = Math.hypot(e.x - player.x, e.z - player.z);
        const flight = e.g.userData.shove;
        if (
          flight &&
          (player.landedHit === flight.hit || (flight.age >= 0.92 && travel > 0.02))
        ) {
          flight.confirmed = true;
        }
        if (!e.g.userData.shove && (!e.updated || travel > 3)) {
          e.g.position.set(player.x, 0, player.z);
          e.g.rotation.y = player.yaw;
        }
        e.x = player.x;
        e.z = player.z;
        e.yaw = player.yaw;
        e.speaking = player.voice && player.speaking;
        e.g.userData.remoteLevel = e.speaking ? player.speechLevel : 0;
        e.updated = stamp;
        e.action = player.action;
      }
      for (const id of state.peers.keys()) {
        if (!ids.has(id)) removePeer(id);
      }
      if (ids.has(previous)) people.value = previous;
      nearby.sort((a, b) => a.dist - b.dist);
      void deps.voice.update(nearby.map((p) => p.id));
      deps.updateMic();
    },
  };

  function connectNeighbors(attempt = 0, isResume = false): void {
    if (socket && socket.readyState < 2) return;
    if (!isResume) {
      $('error').textContent = '';
      deniedReceived = false;
    }
    if (location.protocol === 'file:') {
      $('error').textContent = 'Open the hosted city to sign in.';
      return;
    }
    if (!isResume) $('authenticate').disabled = true;
    socket = new WebSocket((gameOrigin || location.origin).replace(/^http/, 'ws') + '/live');
    const client = socket;
    const deadline = setTimeout(() => {
      if (client.readyState === 0) client.close();
    }, 12000);
    client.onopen = () => {
      clearTimeout(deadline);
      if (isResume && state.resumeToken) {
        send('resume', { token: state.resumeToken });
        return;
      }
      send('join', {
        nick: state.nickname,
        password: $('password').value,
        register: $('mode').value === 'Create account',
      });
    };
    client.onclose = (event) => {
      clearTimeout(deadline);
      if (socket !== client) return;
      if (
        !state.connected &&
        !state.reconnecting &&
        !deniedReceived &&
        !$('error').textContent &&
        event.code === 1006 &&
        attempt < 2 &&
        $('mode').value !== 'Create account'
      ) {
        $('error').textContent = 'Retrying connection…';
        setTimeout(() => {
          if (socket === client) connectNeighbors(attempt + 1, false);
        }, 800 * (attempt + 1));
        return;
      }
      deps.scooter.syncVehicles([]);
      deps.scooter.sync([], state.self);
      delete deps.avatar.userData.scooter;
      deps.action.disabled = false;
      for (const id of ['jump', 'fall']) $(id).hidden = false;
      broadcaster.clear();
      if (state.connected || state.reconnecting) {
        deps.voice.stop();
        if (deniedReceived) return;
        if (event.code === 4001) {
          state.reconnecting = false;
          state.resumeToken = '';
          showReconnectOverlay('Disconnected by admin.', 'Reload', () => location.reload());
          return;
        }
        if (state.resumeToken) {
          scheduleReconnect();
          return;
        }
        state.reconnecting = false;
        showReconnectOverlay('Disconnected from server.', 'Sign in', openLoginAgain);
        return;
      }
      $('authenticate').disabled = false;
      if (!$('error').textContent) {
        $('error').textContent =
          event.code === 1008
            ? 'Use https://vangapalagalam.vercel.app to join the city.'
            : event.code === 1013
              ? 'Many players are signing in. Try again shortly.'
              : 'Could not reach the city server. Check your network and retry.';
      }
    };
    client.onmessage = (e) => {
      let msg: { type?: string; data?: any };
      try {
        msg = JSON.parse(e.data);
      } catch (err) {
        if (!malformedLogged) {
          malformedLogged = true;
          console.warn('Ignored malformed server message:', err);
        }
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      const handler = handlers[msg.type];
      if (handler) handler(msg.data);
    };
  }

  return { send, connectNeighbors, removePeer, getSocket: () => socket };
}
