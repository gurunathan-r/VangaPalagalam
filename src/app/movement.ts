import * as T from 'three';
import { shortestAngle } from '../utils/math';
import { courtFloor } from '../entities/court';
import { insideArenaPad } from '../../shared/arena-site.mjs';
import { railFloor, railBlocked } from '../../shared/rail/geometry.mjs';
import { inCar } from '../../shared/rail/route.mjs';
import { paintballBlocked } from '../../shared/rail/paintball.mjs';
import {
  sites,
  cinemaInterior,
  blocked,
  kctFloor,
  onKctGround,
} from '../world/city-world';
import type { Ground } from '../audio/effects';
import type { AppState } from './state';

export function floorAt(
  x: number,
  z: number,
  spaceId: string,
  previous = 0.13
): number {
  if (spaceId === 'ride') return 1.08;
  if (spaceId === 'paintball') return 0;
  if (spaceId === 'hall') return railFloor(x, z);
  if (spaceId === 'street' && Math.abs(x + 64) < 17 && Math.abs(z - 32) < 2.2) return 0.15;
  if (spaceId === 'theater' && cinemaInterior) return cinemaInterior.floorAt(z, x);
  if (spaceId === 'cafe') return 0;
  if (spaceId !== 'street') return 0.1;
  const campusFloor = kctFloor(x, z, previous);
  if (campusFloor !== undefined) return campusFloor;
  if (insideArenaPad(x, z)) return 0.27;
  if (courtFloor(x, z)) return 0.14;
  if (Math.abs(z) >= 3 && Math.abs(z) <= 5.3 && Math.abs(x) >= 4) return 0.132;
  if (Math.abs(x) >= 4 && Math.abs(x) <= 6.2 && z >= -24 && Math.abs(z) >= 5.3) return 0.132;
  if (
    sites.some(
      (s) =>
        Math.abs(x - s.x) < 1.15 &&
        Math.sign(z) === Math.sign(s.z) &&
        Math.abs(z) >= 5.3 &&
        Math.abs(z) <= Math.abs(s.z) - 6
    )
  ) {
    return 0.131;
  }
  return 0.03;
}

export function walkingSurface(x: number, z: number, space: string): Ground {
  if (space.startsWith('home:') || space === 'cafe') return 'wood';
  if (space !== 'street') return 'tile';
  if (Math.abs(z) < 5.4 || (Math.abs(x) < 6.2 && z > -24) || floorAt(x, z, space) > 0.1) {
    return 'paving';
  }
  return 'grass';
}

export function advanceShove(
  person: T.Group,
  dt: number,
  state: AppState,
  avatar: T.Group,
  trainBlocked: (x: number, z: number) => boolean
): number {
  const shove = person.userData.shove;
  if (!shove) return 0;
  const duration = 0.92;
  const progress = Math.min(1, shove.age / duration);
  shove.age += dt;
  const next = Math.min(1, shove.age / duration);
  const distance = 4.6 * ((1 - progress) ** 2 - (1 - next) ** 2);
  const steps = Math.max(1, Math.ceil(distance / 0.08));
  const p = person.position;
  for (let i = 0; !shove.stopped && i < steps; i++) {
    const x = p.x + (Math.sin(shove.angle) * distance) / steps;
    const z = p.z + (Math.cos(shove.angle) * distance) / steps;
    if (
      state.space !== 'arena' &&
      (blocked(x, z, state.space, undefined, person.userData.floorY) || trainBlocked(x, z))
    ) {
      shove.stopped = true;
      break;
    }
    p.x = x;
    p.z = z;
  }
  if (next === 1) {
    if (person === avatar) {
      state.landedHit = shove.hit;
      delete person.userData.shove;
    } else if (shove.confirmed) {
      delete person.userData.shove;
    }
  }
  return 9.6 * next * (1 - next);
}

export function arenaDrop(person: T.Group, dt: number, space: string): number {
  const outside =
    space === 'arena' && (Math.abs(person.position.x) > 9 || Math.abs(person.position.z) > 7);
  const age = outside ? Math.min(1, (person.userData.dropAge || 0) + dt) : 0;
  person.userData.dropAge = age;
  return -12 * age * age;
}

export interface StepLocalDeps {
  avatar: T.Group;
  scooter: {
    active: boolean;
    drive: (dt: number, f: number, s: number, brake: boolean, avatar: T.Group) => number;
  };
  rail: {
    active: () => unknown;
    prepare: (p: T.Vector3) => void;
    trainBlocked: (x: number, z: number) => boolean;
  };
  paintball: { eliminated: (id: string) => boolean };
  theater: { watching: boolean };
  effects: {
    sprint: (moving: boolean) => void;
    play: (cue: 'step', ground: Ground, strength?: number) => void;
  };
  phoneOpen: () => boolean;
  stand: () => void;
  setActionValue: (value: string) => void;
  liftTravelling: boolean;
}

export function stepLocalPlayer(
  state: AppState,
  dt: number,
  deps: StepLocalDeps
): number {
  const { avatar, scooter, rail, paintball, theater, effects, liftTravelling } = deps;
  const p = avatar.position;
  const phoneOpen = deps.phoneOpen();
  const f =
    state.forward +
    Number(state.keys.has('KeyW') || state.keys.has('ArrowUp')) -
    Number(state.keys.has('KeyS') || state.keys.has('ArrowDown'));
  const s =
    state.side +
    Number(state.keys.has('KeyD') || state.keys.has('ArrowRight')) -
    Number(state.keys.has('KeyA') || state.keys.has('ArrowLeft'));

  if (scooter.active) {
    state.yaw += scooter.drive(
      dt,
      phoneOpen ? 0 : f,
      phoneOpen ? 0 : s,
      !phoneOpen && (state.keys.has('Space') || state.boostPointer !== null),
      avatar
    );
  }
  if (state.seated && (f || s)) deps.stand();

  const inputAngle = Math.atan2(s, f);
  if (!(s || f)) state.lastInput = NaN;
  else if (!Number.isFinite(state.lastInput) || Math.abs(shortestAngle(inputAngle - state.lastInput)) > 0.16) {
    state.basis = state.yaw;
    state.lastInput = inputAngle;
  }

  rail.prepare(p);
  const startX = p.x;
  const startZ = p.z;
  const running =
    state.keys.has('ShiftLeft') ||
    state.keys.has('ShiftRight') ||
    (!scooter.active && !phoneOpen && state.sprintToggled);
  const eliminatedInPaintball = state.space === 'paintball' && paintball.eliminated(state.self);
  const blockedMovement =
    liftTravelling ||
    scooter.active ||
    rail.active() ||
    eliminatedInPaintball ||
    avatar.userData.fall ||
    theater.watching ||
    (state.space === 'arena' && avatar.userData.dropAge);
  const speed =
    ((blockedMovement ? 0 : 1) * (state.space === 'ride' ? 2.8 : running ? 8 : 4.5) * dt) /
    Math.max(1, Math.hypot(f, s));
  const dx = (s * Math.cos(state.basis) - f * Math.sin(state.basis)) * speed;
  const dz = (-s * Math.sin(state.basis) - f * Math.cos(state.basis)) * speed;

  if (state.space === 'paintball') {
    if (!paintballBlocked(p.x + dx, p.z)) p.x += dx;
    if (!paintballBlocked(p.x, p.z + dz)) p.z += dz;
  } else if (state.space === 'hall') {
    if (!railBlocked(p.x + dx, p.z, p.x, p.z)) p.x += dx;
    if (!railBlocked(p.x, p.z + dz, p.x, p.z)) p.z += dz;
  } else if (state.space === 'ride') {
    if (inCar(p.x + dx, p.z)) p.x += dx;
    if (inCar(p.x, p.z + dz)) p.z += dz;
  } else if (state.space === 'street' && (dx || dz) && onKctGround(p.x + dx, p.z + dz)) {
    // Follow each stair tread before checking the next part of the movement.
    const steps = Math.ceil(Math.hypot(dx, dz) / 0.09);
    let feet = avatar.userData.floorY ?? 0.13;
    for (let i = 0; i < steps; i++) {
      const x = p.x + dx / steps;
      const z = p.z + dz / steps;
      if (dx && !blocked(x, p.z, state.space, undefined, feet)) {
        p.x = x;
        feet = floorAt(p.x, p.z, state.space, feet);
      }
      if (dz && !blocked(p.x, z, state.space, undefined, feet)) {
        p.z = z;
        feet = floorAt(p.x, p.z, state.space, feet);
      }
    }
    avatar.userData.floorY = feet;
  } else {
    if (
      !blocked(p.x + dx, p.z, state.space, undefined, avatar.userData.floorY) &&
      !rail.trainBlocked(p.x + dx, p.z)
    ) {
      p.x += dx;
    }
    if (
      !blocked(p.x, p.z + dz, state.space, undefined, avatar.userData.floorY) &&
      !rail.trainBlocked(p.x, p.z + dz)
    ) {
      p.z += dz;
    }
  }

  const moved = Math.hypot(p.x - startX, p.z - startZ);
  effects.sprint(!scooter.active && running && moved > 0.00001);
  if (!scooter.active && moved > 0.00001) {
    state.strideDistance += moved;
    const stepLength = running ? 1.85 : 1.48;
    if (state.strideDistance >= stepLength) {
      effects.play('step', walkingSurface(p.x, p.z, state.space), running ? 1 : 0.74);
      state.strideDistance %= stepLength;
    }
    const heading = Math.atan2(p.x - startX, p.z - startZ);
    avatar.rotation.y += shortestAngle(heading - avatar.rotation.y) * (1 - Math.exp(-15 * dt));
    if (state.actionName === 'Sit') {
      state.actionName = 'Stand';
      deps.setActionValue('Stand');
    }
  } else {
    state.strideDistance = 0;
  }
  return moved;
}
