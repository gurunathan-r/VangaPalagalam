import * as T from 'three';
import {
  sites,
  landmarks,
  city,
  room,
  furnish,
  blocked,
  campus,
  nearestSeat,
  type Seat,
} from '../world/city-world';
import { onCourt } from '../entities/court';
import { townActivities } from '../entities/town-activities';
import { cityPassport } from '../ui/city-passport';
import { cityMap } from '../ui/city-map';
import { clearBadges } from '../ui/overhead';
import { arenaPad, arenaExit, insideArenaPad } from '../../shared/arena-site.mjs';
import { paintballPads } from '../../shared/rail/paintball.mjs';
import type { Effects } from '../audio/effects';
import type { RoomMedia } from '../audio/room-media';
import type { ClubRadio } from '../audio/club-radio';
import { $, openPanel, toast } from './dom';
import type { AppState } from './state';

const ACTIONS = [
  'Stand', 'Hug', 'Wave', 'Dance', 'Sit', 'Clap', 'Point', 'Laugh', 'Salute',
  'Cheer', 'Shuffle', 'Kuthu step', 'Disco point', 'Running man', 'Bhangra bounce',
  'Twist', 'Charleston', 'Robot', 'Heel tap', 'Arm wave', 'Floss', 'Spin', 'Bow',
  'Shrug', 'Facepalm',
];

export interface InteractionsDeps {
  scene: T.Scene;
  avatar: T.Group;
  renderer: T.WebGLRenderer;
  canvas: HTMLCanvasElement;
  effects: Effects;
  radio: ClubRadio;
  clubMedia: RoomMedia;
  cinemaMedia: RoomMedia;
  theater: { enter: (on: boolean) => void; watching?: boolean };
  paintball: { enter: (on: boolean) => void; available: boolean };
  rail: {
    enter: (id: string) => void;
    active: () => unknown;
    prompt: (x: number, z: number, yaw: number) => { label: string; run: (...args: any[]) => any } | undefined;
    sit: (x: number, z: number, yaw: number) => void;
  };
  scooter: {
    active: boolean;
    isDriving: boolean;
    prompt: (x: number, z: number) => { label: string; run: () => void } | null;
  };
  papers: { clear: () => void };
  finale: { clear: () => void };
  basketballs: {
    shoot: (x: number, y: number, z: number, yaw: number, local: boolean, power: number) => void;
  };
  send: (type: string, data: unknown) => void;
  voiceUpdate: (ids: string[]) => Promise<void>;
  refreshInventory: () => void;
  saveBites: () => void;
  equip: (item: 'popcorn') => void;
  focusWorld: () => void;
  resetBoost: () => void;
  canTeleport: () => boolean;
  connectNeighbors: () => void;
}

export function createInteractions(state: AppState, deps: InteractionsDeps) {
  const {
    avatar,
    renderer,
    canvas,
    effects,
    radio,
    clubMedia,
    cinemaMedia,
    theater,
    paintball,
    rail,
    scooter,
    papers,
    finale,
    basketballs,
    send,
  } = deps;

  const use = $<HTMLButtonElement>('use');
  const homeButton = $<HTMLButtonElement>('home');
  const action = $<HTMLSelectElement>('action');
  const boost = $<HTMLButtonElement>('touch-boost');

  for (const a of ACTIONS) action.add(new Option(a));

  let interact: () => void = () => {};

  function nameOf(id: string): string {
    if (id === 'paintball') return 'Paintball Arena';
    if (id === 'ride') return 'TL-204 · On board';
    if (id === 'hall') return 'Games Arena';
    return (
      sites.find((s) => s.id === id)?.name ||
      (id === 'street' ? 'Market Street' : id === 'arena' ? 'Bat Arena' : 'Your apartment')
    );
  }

  function refreshHome(): void {
    const lobby = ['amber', 'ivy'].includes(state.space);
    homeButton.hidden = !lobby;
    homeButton.textContent = !state.home
      ? 'Claim apartment'
      : state.home.building === state.space
        ? 'Enter my apartment'
        : 'Home at ' + nameOf(state.home.building);
    homeButton.disabled = !!state.home && state.home.building !== state.space;
  }

  function teleport(space: string, x: number, z: number): void {
    if (!deps.canTeleport()) return;
    if (space === 'street' && blocked(x, z, space)) {
      toast('Choose an open spot outside.');
      return;
    }
    send('admin-teleport', { space, x, z });
  }

  function travelTo(id: string): void {
    if (deps.canTeleport()) {
      if (id === 'platform') return teleport('street', -64, 32);
      const place = id === 'arena-queue' ? arenaPad : [...sites, ...landmarks].find((p) => p.id === id);
      if (place) {
        const z = sites.some((s) => s.id === id) ? place.z - Math.sign(place.z) * 8 : place.z;
        return teleport('street', place.x, z);
      }
    }
    if (scooter.active) {
      toast('Get off the scooter first.');
      return;
    }
    if (state.space === 'hall' || state.space === 'ride') {
      toast('Take TL-204 back to West End Station.');
      return;
    }
    if (id === 'platform') {
      stand();
      if (state.space !== 'street') visit('street');
      avatar.position.set(-64, 0, 32);
      state.yaw = Math.PI;
      toast('West End · Games Arena train');
      return;
    }
    const place = (id === 'arena-queue' ? arenaPad : [...sites, ...landmarks].find((p) => p.id === id))!;
    effects.play('travel');
    stand();
    if (state.space !== 'street') visit('street');
    const z =
      id === 'arena-queue' || landmarks.some((l) => l.id === id)
        ? place.z
        : place.z - Math.sign(place.z) * 8;
    avatar.position.set(place.x, 0, z);
    state.yaw = place.z < 0 ? 0 : Math.PI;
    toast(place.name);
  }

  const stamp = cityPassport(
    () => {
      state.keys.clear();
      state.forward = state.side = 0;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    deps.focusWorld,
    travelTo
  );

  const map = cityMap(
    travelTo,
    () => ({
      id: state.self,
      nick: state.nickname,
      space: state.space.startsWith('home:') ? state.home?.building || 'street' : state.space,
      x: avatar.position.x,
      z: avatar.position.z,
      color: state.mapColor,
      yaw: avatar.rotation.y,
    }),
    () => {
      state.keys.clear();
      state.forward = state.side = 0;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    deps.focusWorld,
    deps.canTeleport,
    teleport
  );

  const activities = townActivities(
    deps.scene,
    () => {
      state.keys.clear();
      state.forward = state.side = 0;
      if (document.pointerLockElement) document.exitPointerLock();
    },
    deps.focusWorld,
    toast,
    (item, drink) => {
      avatar.userData.meal = item;
      avatar.userData.mealAt = performance.now();
      effects.play(drink ? 'sip' : 'crunch');
      stamp('cafe');
      send('cafeSnack', item);
    },
    () => effects.enabled,
    deps.refreshInventory,
    () => stamp('library')
  );

  function stand(): void {
    if (state.space === 'ride' && state.seated) send('rail', { action: 'stand' });
    activities.stand();
    if (state.seated) {
      effects.play('rise');
      avatar.position.copy(state.standSpot);
    }
    state.seated = undefined;
    avatar.userData.seatHeight = null;
    action.value = state.actionName = 'Stand';
  }

  function sit(seat: Seat): void {
    if (state.space === 'station') stamp('station');
    if (state.space === 'street' && Math.abs(seat.x) <= 7 && seat.z < -30) stamp('park');
    effects.play('seat');
    state.standSpot.copy(avatar.position);
    state.seated = seat;
    avatar.position.set(seat.x, 0, seat.z);
    avatar.rotation.y = seat.yaw;
    avatar.userData.seatHeight = seat.height;
    action.value = state.actionName = 'Sit';
  }

  function jump(): void {
    if (scooter.active || theater.watching) return;
    if (state.space === 'ride' || rail.active()) return;
    if (!state.entered || avatar.userData.fall || performance.now() - state.jumpStart < 720) {
      return;
    }
    if (state.seated || state.actionName === 'Sit') stand();
    state.jumpStart = performance.now();
  }

  function visit(id: string, notifyServer = true): void {
    effects.play('door');
    stand();
    clearBadges();
    renderer.shadowMap.needsUpdate = true;
    void deps.voiceUpdate([]);
    if (id === 'arena') state.streetPos.set(arenaExit.x, 0, arenaExit.z);
    else if (state.space === 'street') state.streetPos.copy(avatar.position);
    if (!['street', 'club'].includes(id)) clubMedia.apply(null);
    cinemaMedia.apply(null);
    state.space = id;
    paintball.enter(id === 'paintball');
    delete avatar.userData.hugAt;
    activities.enter(id);
    delete avatar.userData.shove;
    state.landedHit = '';
    state.jumpStart = -Infinity;
    radio.enter(id);
    if (state.held === 'bat' && id !== 'street') state.held = 'hand';
    deps.refreshInventory();
    delete avatar.userData.swingAt;
    if (id === 'theater' && document.pointerLockElement === canvas) {
      document.exitPointerLock();
    }
    city.visible = id === 'street';
    room.visible = !city.visible && id !== 'hall' && id !== 'ride' && id !== 'paintball';
    rail.enter(id);
    if (city.visible) {
      avatar.position.copy(state.streetPos);
    } else if (room.visible) {
      furnish(id);
      avatar.position.set(
        id === 'theater' ? 4.95 : id === 'cafe' ? -3 : 0,
        0,
        id === 'club' ? 17 : id === 'theater' ? 13.6 : id === 'cafe' ? 6.65 : 4.8
      );
      state.yaw = 0;
      state.pitch = 0.32;
    }
    if (id !== 'theater') {
      papers.clear();
      finale.clear();
    }
    theater.enter(id === 'theater');
    state.lastInput = NaN;
    $('location').textContent = nameOf(id);
    action.value = state.actionName = 'Stand';
    if (notifyServer && id !== 'arena') send('enter', id);
    refreshHome();
  }

  function onArenaPad(): boolean {
    const { x, z } = avatar.position;
    return state.space === 'street' && insideArenaPad(x, z);
  }

  function joinArena(): void {
    if (scooter.active) return;
    if (location.protocol === 'file:') {
      toast('Both players need to open the same hosted city to play Bat Arena.');
      return;
    }
    if (!state.connected) {
      state.arenaJoinPending = true;
      toast('Connecting to the city for Bat Arena…');
      deps.connectNeighbors();
      return;
    }
    const { x, z } = avatar.position;
    send('arena-queue', { x, z });
    toast(state.arenaStatus || 'Joining Bat Arena…');
  }

  function updateDoor(): void {
    const { x, z } = avatar.position;
    $('strength').hidden = $('shoot').hidden = state.space !== 'street' || !onCourt(x, z);
    const seat =
      state.space === 'hall' || state.space === 'ride'
        ? undefined
        : nearestSeat(state.space, x, z);
    const door =
      state.space === 'street'
        ? sites.find((s) => Math.hypot(x - s.x, z - (s.z - Math.sign(s.z) * 7.5)) < 5)
        : undefined;
    let text = '';
    const activity = activities.nearby(x, z, !!state.seated);
    const paintTeam =
      state.space === 'hall'
        ? paintballPads.findIndex((p) => Math.hypot(x - p.x, z - p.z) < 1.6)
        : -1;
    const train =
      paintTeam >= 0
        ? {
            label: 'Join Paintball · ' + (paintTeam === 0 ? 'Red' : 'Blue'),
            run: () =>
              paintball.available
                ? send('paintball', { action: 'join', team: paintTeam })
                : toast('Paintball assets are still unavailable.'),
          }
        : rail.prompt(x, z, state.yaw);
    const ride = state.space === 'street' && !state.seated ? scooter.prompt(x, z) : null;
    if (state.driftMode !== scooter.active) {
      state.driftMode = scooter.active;
      state.sprintToggled = false;
      deps.resetBoost();
    }
    boost.hidden = scooter.active && !scooter.isDriving;
    const campusAction =
      state.space === 'street' && !state.seated && !scooter.active
        ? campus.prompt(x, z, avatar.userData.floorY ?? 0.13)
        : undefined;

    if (campusAction) {
      text = campusAction.label;
      interact = () => {
        if (campusAction.kind === 'door') {
          send('kct-door', { id: campusAction.id, open: campusAction.open });
        } else if (campusAction.kind === 'call') {
          send('kct-lift', campusAction.floor);
        } else {
          const dialog = $<HTMLDialogElement>('kct-lift');
          for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-floor]')) {
            button.disabled = Number(button.dataset.floor) === campusAction.floor;
          }
          openPanel('kct-lift', state.keys);
        }
      };
    } else if (ride) {
      text = ride.label;
      interact = ride.run;
    } else if (train && !state.seated) {
      text = train.label;
      interact = train.run;
    } else if (state.space === 'station' && !state.seated && !activity) {
      text = 'Go to train platform';
      interact = () => travelTo('platform');
    } else if (activity) {
      text = activity.label;
      interact = activity.run;
    } else if (state.seated) {
      text = 'Stand up';
      interact = stand;
    } else if (door) {
      text = 'Enter ' + door.name;
      interact = () => visit(door.id);
    } else if (state.space === 'arena') {
      text = 'Leave Bat Arena';
      interact = () => {
        visit('street');
      };
    } else if (onArenaPad()) {
      text =
        state.arenaStatus ||
        (state.arenaJoinPending ? 'Connecting to Bat Arena…' : 'Join Bat Arena');
      interact = joinArena;
    } else if (state.space === 'theater' && Math.hypot(x - 8.6, z - 13.5) < 2.4) {
      text = state.bites ? 'Refill popcorn' : 'Pick up popcorn';
      interact = () => {
        stamp('theater');
        state.bites = 7;
        deps.saveBites();
        deps.equip('popcorn');
        toast(
          document.body.classList.contains('touch-controls')
            ? 'Popcorn equipped · Tap Eat to snack'
            : 'Popcorn equipped · F to eat'
        );
      };
    } else if (seat) {
      text = 'Sit on ' + seat.label;
      interact = () => sit(seat);
    } else if (state.space !== 'street') {
      text = state.space.startsWith('home:') ? 'Return to lobby' : 'Go outside';
      interact = () =>
        visit(state.space.startsWith('home:') ? state.home?.building || 'street' : 'street');
    } else {
      interact = () => {};
    }

    use.hidden = !text;
    const prompt = text
      ? document.body.classList.contains('touch-controls')
        ? text
        : '[E] ' + text
      : '';
    if (use.textContent !== prompt) use.textContent = prompt;
  }

  function shootBall(): void {
    if (scooter.active) return;
    const p = avatar.position;
    if (
      !state.entered ||
      state.space !== 'street' ||
      !onCourt(p.x, p.z) ||
      avatar.userData.fall ||
      performance.now() - state.lastShot < 650
    ) {
      return;
    }
    state.lastShot = performance.now();
    avatar.rotation.y = state.yaw + Math.PI;
    const y = p.y + 1.45;
    const power = Number($('power').value) / 100;
    basketballs.shoot(p.x, y, p.z, state.yaw, true, power);
    send('basketball', { yaw: state.yaw, power });
  }

  function useNearby(): void {
    updateDoor();
    interact();
    updateDoor();
  }

  function requestHug(): void {
    if (!state.connected) {
      toast('Connect to neighbors to request a hug.');
      return;
    }
    if (state.space === 'arena') {
      toast('Hugs are available outside the arena.');
      return;
    }
    let target = '';
    let distance = 2;
    for (const [id, peer] of state.peers) {
      if (peer.g.userData.space !== state.space) continue;
      const d = Math.hypot(peer.x - avatar.position.x, peer.z - avatar.position.z);
      if (!state.muted.has(id) && d <= distance) {
        target = id;
        distance = d;
      }
    }
    if (target) send('hug-request', target);
    else toast('Stand within two metres of another player to request a hug.');
  }

  function closeHugPrompt(): void {
    state.hugToken = '';
    $('hug-invite').hidden = true;
  }

  function answerHug(accept: boolean): void {
    if (state.hugToken) send('hug-answer', { token: state.hugToken, accept });
    closeHugPrompt();
    deps.focusWorld();
  }

  function bind(): void {
    $('jump').onclick = jump;
    $('shoot').onclick = shootBall;
    use.onclick = useNearby;
    $('hug-yes').onclick = () => answerHug(true);
    $('hug-no').onclick = () => answerHug(false);

    homeButton.onclick = () => {
      if (state.home) {
        visit(state.home.id);
        return;
      }
      if (state.connected) {
        send('claim', null);
        return;
      }
      effects.play('key');
      state.home = { id: 'home:solo', building: state.space };
      localStorage.setItem('linden-home', JSON.stringify(state.home));
      refreshHome();
      toast('Apartment claimed. Your key is saved on this browser.');
    };

    action.onchange = () => {
      const chosen = action.value;
      if (state.space === 'ride' && chosen === 'Sit') {
        action.value = state.actionName;
        if (!state.seated) rail.sit(avatar.position.x, avatar.position.z, state.yaw);
        return;
      }
      if (chosen === 'Hug') {
        action.value = state.actionName;
        requestHug();
        return;
      }
      if (state.space === 'club' && chosen === 'Dance') stamp('club');
      effects.play(chosen === 'Clap' ? 'clap' : 'click');
      if (state.seated) stand();
      const seat =
        chosen === 'Sit' && state.space !== 'hall'
          ? nearestSeat(state.space, avatar.position.x, avatar.position.z)
          : undefined;
      if (seat) sit(seat);
      else action.value = state.actionName = chosen;
      send('action', state.actionName);
    };
  }

  return {
    nameOf,
    visit,
    refreshHome,
    teleport,
    travelTo,
    updateDoor,
    useNearby,
    shootBall,
    onArenaPad,
    joinArena,
    requestHug,
    answerHug,
    closeHugPrompt,
    stand,
    sit,
    jump,
    activities,
    stamp,
    map,
    action,
    bind,
  };
}
