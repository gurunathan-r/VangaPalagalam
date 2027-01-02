import * as T from 'three';
import { shortestAngle } from '../utils/math';
import { pose } from '../entities/avatar';
import {
  campus,
  blocked,
  kctWall,
  underKctRoof,
  nearestSeat,
  cinemaInterior,
  clubInterior,
  cafeInterior,
  geometryRevision,
} from '../world/city-world';
import { positionBadge } from '../ui/overhead';
import { countdownText, newYearAt } from '../venues/new-year';
import { benches } from '../../shared/rail/route.mjs';
import type { Voice } from '../audio/voice';
import type { Effects } from '../audio/effects';
import type { RoomMedia } from '../audio/room-media';
import type { ClubRadio } from '../audio/club-radio';
import { floorAt, advanceShove, arenaDrop, stepLocalPlayer } from './movement';
import { $, toast } from './dom';
import type { AppState } from './state';

export interface LoopDeps {
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  renderer: T.WebGLRenderer;
  avatar: T.Group;
  personalStrobe: T.PointLight;
  coarsePointer: MediaQueryList;
  reducedMotion: MediaQueryList;
  pixelRatio: () => number;
  updateSky: (camera: T.Camera, world: string, now: number, sky: any) => boolean;
  updateCityView: (isStreet: boolean, renderScale: number, isCoarse: boolean, dt: number) => void;
  concert: {
    beatPhase: () => number;
    setCountdown: (text: { heading: string; time: string }) => void;
    update: (time: number, pulse: number, bins: Uint8Array | null, flash: boolean, cue: any) => void;
  };
  performer: { update: (dt: number, phase: number, playing: boolean) => void };
  strobe: (time: number, pulse: number, on: boolean) => boolean;
  radio: ClubRadio;
  clubMedia: RoomMedia;
  cinemaMedia: RoomMedia;
  theater: {
    watching: boolean;
    playhead: number;
    playing: boolean;
    render: (camera: T.Camera) => void;
  };
  effects: Effects;
  voice: Voice;
  fireworks: (t: number, finaleAge: number | null, switchedAt: number, age: number) => void;
  reactiveFirecrackers: (dt: number, active: boolean, crackle: boolean) => void;
  updateStageEffects: (
    dt: number,
    clock: number,
    onStreet: boolean,
    kick: number,
    paperAt: number,
    reduced: boolean,
    crackle: boolean
  ) => void;
  launchFX: (show: any, clock: number, world: string, pos: T.Vector3) => boolean;
  silentConcertCue: {
    beat: boolean;
    kick: boolean;
    crackle: boolean;
    pulse: number;
    laser: boolean;
    flash: boolean;
  };
  paintball: {
    scoped: boolean;
    eliminated: (id: string) => boolean;
    celebrates: (id: string) => boolean;
    celebration: () => boolean;
    showsReplayTarget: (id: string) => boolean;
    update: (
      dt: number,
      camera: T.Camera,
      yaw: number,
      pitch: number,
      actor: (id: string) => T.Group | undefined
    ) => void;
  };
  rail: {
    active: () => unknown;
    prepare: (p: T.Vector3) => void;
    trainBlocked: (x: number, z: number) => boolean;
    cameraBlocked: (x: number, z: number, y: number) => boolean;
    update: (
      dt: number,
      camera: T.Camera,
      p: T.Vector3,
      yaw: number,
      pitch: number,
      seated: boolean
    ) => void;
    world: () => string;
  };
  scooter: {
    active: boolean;
    kph: number;
    wheel: number;
    drifting: boolean;
    drive: (dt: number, f: number, s: number, brake: boolean, avatar: T.Group) => number;
    update: (
      dt: number,
      actor: (id: string) => T.Group | undefined,
      floorFn: (x: number, z: number, previous?: number) => number
    ) => void;
  };
  basketballs: { update: (dt: number, onScore: () => void) => void };
  snow: (time: number, x: number, z: number, enabled: boolean, roof: (x: number, z: number) => boolean) => void;
  finale: {
    update: (
      playhead: number,
      playing: boolean,
      watching: boolean,
      floorFn: (z: number, x: number) => number,
      show: any,
      clock: number
    ) => number;
  };
  papers: {
    update: (dt: number, watching: boolean, floorFn: (z: number, x: number) => number) => void;
  };
  activities: { animate: (time: number, dt: number) => void };
  map: { render: () => void };
  phone: {
    isOpen: () => boolean;
    speech: (id: string) => number;
    update: () => void;
  };
  action: HTMLSelectElement;
  stand: () => void;
  updateDoor: () => void;
  send: (type: string, data: unknown) => void;
}

export function startAnimationLoop(state: AppState, deps: LoopDeps): void {
  const {
    scene,
    camera,
    renderer,
    avatar,
    personalStrobe,
    coarsePointer,
    reducedMotion,
    radio,
    clubMedia,
    cinemaMedia,
    theater,
    effects,
    voice,
    paintball,
    rail,
    scooter,
    basketballs,
    snow,
    finale,
    papers,
    activities,
    map,
    phone,
  } = deps;

  let lastFrameErrorAt = -Infinity;
  let consecutiveFrameErrors = 0;

  renderer.setAnimationLoop((now: number) => {
    try {
      if (!state.entered || state.landscapeBlocked || state.contextLost) return;
      if (!state.frameWindow || now - state.last > 500) {
        state.frameWindow = now;
        state.frameCount = 0;
      }
      if (now - state.frameWindow >= 2000) {
        const fps = (state.frameCount * 1000) / (now - state.frameWindow);
        const next =
          fps < 35
            ? Math.max(0.6, state.renderScale - 0.15)
            : fps > 53
              ? Math.min(1, state.renderScale + 0.05)
              : state.renderScale;
        if (next !== state.renderScale) {
          state.renderScale = next;
          renderer.setPixelRatio(deps.pixelRatio());
        }
        state.frameWindow = now;
        state.frameCount = 0;
      }
      state.frameCount++;

      const dt = Math.min(0.05, (now - state.last) / 1000);
      state.last = now;
      const p = avatar.position;

      campus.update(dt, p, avatar.userData.floorY ?? 0.13);
      state.aboardCampusLift =
        state.space === 'street' &&
        campus.inside(p.x, p.z) &&
        (state.aboardCampusLift || campus.riding(p.x, p.z, avatar.userData.floorY ?? 0.13));
      const liftPosition = state.aboardCampusLift ? campus.position() : undefined;
      if (liftPosition) avatar.userData.floorY = liftPosition.y;
      const liftTravelling = liftPosition?.moving === true;
      if (liftTravelling) state.jumpStart = -Infinity;

      const moved = stepLocalPlayer(state, dt, {
        avatar,
        scooter,
        rail,
        paintball,
        theater,
        effects,
        phoneOpen: () => phone.isOpen(),
        stand: deps.stand,
        setActionValue: (value) => {
          deps.action.value = value;
        },
        liftTravelling,
      });

      if (avatar.userData.fall || state.actionName === 'Sit') state.jumpStart = -Infinity;
      const phase = Math.max(0, Math.min(1, (now - state.jumpStart) / 720));
      const lift =
        4.4 * phase * (1 - phase) +
        advanceShove(avatar, dt, state, avatar, rail.trainBlocked);
      const speechLevel = voice.sample(now);
      avatar.userData.speechLevel = state.calling ? phone.speech(state.self) : speechLevel;
      avatar.userData.floorY = floorAt(p.x, p.z, state.space, avatar.userData.floorY);
      pose(
        avatar,
        state.space === 'paintball' && paintball.celebrates(state.self)
          ? 'Cheer'
          : state.actionName,
        now / 1000,
        moved / Math.max(0.001, dt),
        dt,
        phase > 0 && phase < 1
      );
      activities.animate(now / 1000, dt);
      avatar.position.y += lift + arenaDrop(avatar, dt, state.space);

      const blend = 1 - Math.exp(-17 * dt);
      for (const [id, e] of state.peers) {
        e.g.userData.speechLevel = state.muted.has(id)
          ? 0
          : state.calling
            ? phone.speech(id)
            : now - e.updated < 450
              ? e.g.userData.remoteLevel
              : 0;
        const rate = e.g.userData.space === 'paintball' ? 1 - Math.exp(-34 * dt) : blend;
        const dx = (e.x - e.g.position.x) * rate;
        const dz = (e.z - e.g.position.z) * rate;
        const flying = !!e.g.userData.shove;
        const flightLift = flying
          ? advanceShove(e.g, dt, state, avatar, rail.trainBlocked)
          : 0;
        if (!flying) {
          e.g.position.x += dx;
          e.g.position.z += dz;
          e.g.rotation.y += shortestAngle(e.yaw - e.g.rotation.y) * rate;
        }
        const peerSpace = e.g.userData.space;
        if (peerSpace === 'paintball') {
          e.g.visible =
            !paintball.eliminated(id) ||
            paintball.showsReplayTarget(id) ||
            paintball.celebrates(id);
        }
        e.g.userData.seatHeight =
          e.action === 'Sit'
            ? peerSpace === 'ride'
              ? benches[0].height
              : peerSpace === 'hall'
                ? null
                : nearestSeat(peerSpace, e.x, e.z, 0.08)?.height
            : null;
        e.g.userData.floorY =
          peerSpace === 'street' &&
          campus.inside(e.g.position.x, e.g.position.z) &&
          Number.isFinite(e.g.userData.remoteFloor)
            ? e.g.userData.remoteFloor
            : floorAt(e.g.position.x, e.g.position.z, peerSpace, e.g.userData.remoteFloor);
        pose(
          e.g,
          peerSpace === 'paintball' && paintball.celebrates(e.g.userData.paintballId)
            ? 'Cheer'
            : e.action,
          now / 1000,
          Math.min(8, Math.hypot(dx, dz) / Math.max(dt, 0.001)),
          dt,
          !flying && e.g.userData.lift > 0.01
        );
        e.g.userData.renderLift = flying
          ? flightLift
          : T.MathUtils.lerp(e.g.userData.renderLift || 0, e.g.userData.lift, blend);
        e.g.position.y += e.g.userData.renderLift + arenaDrop(e.g, dt, peerSpace);
      }

      scooter.update(
        dt,
        (id) => (id === state.self ? avatar : state.peers.get(id)?.g),
        (x, z, previous) => floorAt(x, z, state.space, previous)
      );

      const behindX = Math.sin(state.yaw);
      const behindZ = Math.cos(state.yaw);
      const range = (state.space === 'street' ? 6.0 : 4.0) * Math.cos(state.pitch);
      let distance = range;
      let cameraFloor = avatar.userData.floorY;

      if (state.space === 'theater' && cinemaInterior) {
        const bounds = cinemaInterior.bounds;
        // The chase camera looks over seat backs. Only walls shorten its boom.
        for (const [origin, dir, limits] of [
          [p.x, behindX, bounds.x],
          [p.z, behindZ, bounds.z],
        ] as const) {
          if (Math.abs(dir) > 0.0001) {
            distance = Math.min(distance, ((dir > 0 ? limits[1] : limits[0]) - origin) / dir);
          }
        }
        distance = Math.max(0.15, distance);
        state.theaterCameraFloor ??= cameraFloor;
        state.theaterCameraFloor += (cameraFloor - state.theaterCameraFloor) * (1 - Math.exp(-9 * dt));
        cameraFloor = state.theaterCameraFloor;
      } else {
        state.theaterCameraFloor = undefined;
        if (state.space !== 'arena' && state.space !== 'ride' && state.space !== 'cafe') {
          for (let d = 0.2; d <= range; d += 0.12) {
            const x = p.x + behindX * d;
            const z = p.z + behindZ * d;
            if (
              rail.cameraBlocked(x, z, cameraFloor + 1.45 + d * Math.tan(state.pitch)) ||
              (state.space === 'street' &&
                kctWall(x, cameraFloor + 1.45 + d * Math.tan(state.pitch), z)) ||
              (state.space !== 'hall' &&
                blocked(x, z, state.space, state.seated?.solid, cameraFloor, true))
            ) {
              distance = Math.max(0.18, d - 0.16);
              break;
            }
          }
        }
      }

      const cx = p.x + behindX * distance;
      const cz = p.z + behindZ * distance;
      let cy = cameraFloor + lift * 0.35 + 1.45 + distance * Math.tan(state.pitch);
      if (state.space === 'theater' && cinemaInterior) {
        // A continuous rake keeps the camera above the uphill rows while descending.
        const rake = cinemaInterior.cameraRake(cz);
        cy = Math.max(cy, rake + 1.65);
      }

      const viewFov = state.space === 'paintball' && paintball.scoped ? 28 : 56;
      if (camera.fov !== viewFov) {
        camera.fov = viewFov;
        camera.updateProjectionMatrix();
      }

      if (state.space === 'paintball') {
        camera.position.set(p.x, 1.25, p.z);
        camera.lookAt(
          p.x - behindX * Math.cos(state.pitch),
          1.25 - Math.sin(state.pitch),
          p.z - behindZ * Math.cos(state.pitch)
        );
        paintball.update(dt, camera, state.yaw, state.pitch, (id) =>
          id === state.self ? avatar : state.peers.get(id)?.g
        );
      } else if (state.space === 'cafe' && cafeInterior) {
        cafeInterior.orbit(camera, p, state.yaw, state.pitch, !!state.seated, lift);
      } else {
        camera.position.set(cx, cy, cz);
        camera.lookAt(p.x, cameraFloor + lift * 0.35 + 1.25, p.z);
      }

      if (now - state.lastTick > (state.space === 'paintball' ? 32 : 80)) {
        state.speaking = voice.speaking(now);
        if (!coarsePointer.matches || now - state.lastMap > 200) {
          map.render();
          state.lastMap = now;
        }
        deps.updateDoor();
        deps.send('move', {
          space: state.space,
          pitch: state.pitch,
          kph: scooter.kph,
          wheel: scooter.wheel,
          drift: scooter.drifting,
          lean: avatar.userData.scooterLean || 0,
          speaking: state.speaking,
          speechLevel,
          landedHit: state.landedHit,
          lift,
          floorY: avatar.userData.floorY,
          x: p.x,
          z: p.z,
          yaw: state.space === 'paintball' ? state.yaw + Math.PI : avatar.rotation.y,
          action: state.actionName,
          item: state.held,
          style: state.style,
        });
        state.lastTick = now;
      }

      if (state.space === 'club' || state.space === 'street') {
        radio.updateConcert(p.x, p.z, state.yaw, dt);
      }
      // The lighting rig keeps its own rhythm while the music is paused.
      const playing = radio.playing;
      const uploadedShow = state.space === 'street' && radio.uploadedConcert;
      const concertCue = uploadedShow ? (radio.mix.cue ?? deps.silentConcertCue) : null;
      const lightTime = playing
        ? radio.playhead
        : clubMedia.clock() - state.concertEpoch / 1000;
      const lightPulse = playing
        ? radio.mix.pulse
        : 0.34 * Math.pow(Math.max(0, Math.cos(lightTime * 4 * Math.PI)), 4);
      personalStrobe.intensity =
        !reducedMotion.matches && now - state.lastPersonalFlash < 110 ? 85 : 0;
      if (personalStrobe.intensity) {
        personalStrobe.position.set(p.x, cameraFloor + lift + 2.1, p.z);
      }
      const flash =
        (state.space === 'club' ? state.show.clubStrobe : state.show.strobe) &&
        (state.space === 'club' || state.space === 'street') &&
        (concertCue
          ? concertCue.flash && !reducedMotion.matches
          : deps.strobe(lightTime, lightPulse, true));
      if (state.space === 'club' && clubInterior) {
        Object.assign(clubInterior.state, {
          mode: state.show.clubChill ? 'chill' : 'party',
          lights: state.show.clubLights,
          lasers: state.show.clubLasers,
          disco: state.show.disco,
          floor: state.show.floor,
        });
        clubInterior.update(dt, lightTime, lightPulse, playing, flash);
      }

      basketballs.update(dt, () => {});
      rail.update(dt, camera, p, state.yaw, state.pitch, !!state.seated);
      const world = rail.world();
      state.roadside?.updateTrailer(world === 'street' ? camera.position : null);
      const manual = deps.launchFX(state.show, clubMedia.clock(), world, camera.position);
      deps.updateStageEffects(
        dt,
        clubMedia.clock(),
        world === 'street',
        state.show.stage && state.show.stageFlames && playing && concertCue?.kick
          ? Math.max(0.6, concertCue.pulse)
          : 0,
        state.show.stagePaperAt,
        reducedMotion.matches,
        !!concertCue?.crackle
      );
      deps.reactiveFirecrackers(
        dt,
        world === 'street' &&
          uploadedShow &&
          playing &&
          state.show.stage &&
          state.show.autoFireworks &&
          !manual &&
          !reducedMotion.matches,
        !!concertCue?.crackle
      );

      if (world === 'street') {
        state.roadside?.update(now / 1000, dt, p);
        snow(
          now / 1000,
          state.space === 'ride' ? camera.position.x : p.x,
          state.space === 'ride' ? camera.position.z : p.z,
          state.show.snow,
          underKctRoof
        );
        const clock = clubMedia.clock();
        const newYear = newYearAt(clock);
        if (Math.floor(clock) !== state.displayedSecond) {
          state.displayedSecond = Math.floor(clock);
          deps.concert.setCountdown(countdownText(newYear));
        }
        const scheduled = state.show.autoFireworks && !manual && !uploadedShow;
        const switchedAt = scheduled && state.show.stage ? clubMedia.state?.switchedAt ?? 0 : 0;
        deps.fireworks(
          scheduled && state.show.stage ? clock - state.concertEpoch / 1000 : 0,
          scheduled ? newYear.finaleAge : null,
          switchedAt,
          clock - switchedAt / 1000
        );
        const stagePulse = concertCue
          ? reducedMotion.matches
            ? concertCue.pulse * 0.23
            : concertCue.pulse
          : lightPulse;
        const stageCue =
          concertCue && reducedMotion.matches
            ? { ...concertCue, beat: false, laser: false }
            : concertCue;
        deps.concert.update(
          lightTime,
          stagePulse,
          !playing || location.protocol === 'file:' ? null : radio.mix.bins,
          flash,
          stageCue
        );
        if (state.show.stage) {
          deps.performer.update(dt, deps.concert.beatPhase(), radio.playing);
        }
      }

      if (state.space === 'cafe') cafeInterior?.update(dt);
      deps.updateCityView(world === 'street', state.renderScale, coarsePointer.matches, dt);
      if (deps.updateSky(camera, world, now, state.show.sky)) {
        renderer.shadowMap.needsUpdate = true;
      }

      avatar.visible =
        state.space !== 'ride' &&
        (state.space !== 'paintball' ||
          paintball.showsReplayTarget(state.self) ||
          paintball.celebration()) &&
        !rail.active() &&
        (!['hall', 'street'].includes(state.space) || distance > 0.52);

      camera.updateMatrixWorld();
      if (state.space === 'theater' && cinemaInterior) {
        papers.update(dt, theater.watching, cinemaInterior.floorAt);
        const pulse = finale.update(
          theater.playhead,
          theater.playing,
          theater.watching,
          cinemaInterior.floorAt,
          state.show,
          cinemaMedia.clock()
        );
        cinemaInterior.update(dt, theater.playing, pulse);
        theater.render(camera);
      }

      avatar.userData.nick = state.nickname;
      positionBadge(
        state.connected ? state.self : 'local',
        avatar,
        camera,
        !!voice.stream && state.speaking,
        now
      );
      for (const [id, e] of state.peers) {
        positionBadge(
          id,
          e.g,
          camera,
          e.g.userData.space === state.space &&
            !state.muted.has(id) &&
            e.speaking &&
            Math.hypot(e.x - p.x, e.z - p.z) < 18,
          now
        );
      }

      if (state.lastGeometry !== geometryRevision) {
        renderer.shadowMap.needsUpdate = true;
        state.lastGeometry = geometryRevision;
      }
      renderer.render(scene, camera);
      phone.update();
      consecutiveFrameErrors = 0;
      if (!$('loading').hidden) $('loading').hidden = true;
    } catch (error) {
      if (!$('loading').hidden) $('loading').hidden = true;
      consecutiveFrameErrors++;
      if (now - lastFrameErrorAt > 1000) {
        lastFrameErrorAt = now;
        console.error('Animation frame error:', error);
        if (consecutiveFrameErrors === 5) {
          toast('Display error occurred. Reload if the world stops updating.');
        }
      }
    }
  });
}
