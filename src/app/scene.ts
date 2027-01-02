import * as T from 'three';
import { createSky } from '../world/sky';
import { cityView } from '../world/city-view';
import {
  stageSite,
  registerStage,
  city,
  room,
  blocked,
} from '../world/city-world';
import { addWinterScenery } from '../world/winter';
import { createBasketballs } from '../entities/court';
import { garage } from '../entities/scooter';
import { Effects } from '../audio/effects';
import { RoomMedia } from '../audio/room-media';
import { ClubRadio } from '../audio/club-radio';
import { Theater } from '../venues/theater';
import { beatStrobe } from '../venues/beat-strobe';
import {
  audioFirecrackers,
  manualFireworks,
  concertFireworks,
} from '../venues/concert-fireworks';
import { concertStageEffects } from '../venues/concert-stage-effects';
import { createPerformer } from '../venues/performer.js';
import { createConcert } from '../venues/concert.js';
import { cinemaFinale } from '../venues/cinema-finale';
import { theaterPapers } from '../venues/theater-papers';
import { paintballView } from '../rail/paintball';
import { railway } from '../rail';
import { insideArenaPad } from '../../shared/arena-site.mjs';
import type { AppState } from './state';

export interface SceneCallbacks {
  send: (type: string, data: unknown) => void;
  toast: (msg: string) => void;
}

function createCityRenderer(coarsePointer: MediaQueryList): T.WebGLRenderer {
  try {
    return new T.WebGLRenderer({ antialias: !coarsePointer.matches, alpha: true });
  } catch (error) {
    window.dispatchEvent(
      new CustomEvent('city-startup-error', {
        detail: 'The city needs WebGL 2. Enable hardware acceleration or try another browser.',
      })
    );
    throw error;
  }
}

export function createSceneRig(state: AppState, callbacks: SceneCallbacks) {
  const { send, toast } = callbacks;
  const clubMedia = new RoomMedia('club', send);
  const cinemaMedia = new RoomMedia('theater', send);
  const concert = createConcert(T);
  const performer = createPerformer(T, { floorY: concert.stageHeight });
  concert.group.add(performer.group);

  const strobe = beatStrobe();
  concert.group.position.set(stageSite.x, 0, stageSite.z);
  city.add(concert.group);
  registerStage(concert.colliders);

  const radio = new ClubRadio(
    clubMedia,
    concert.speakerPoints.map((point: { x: number; z: number }) => ({
      x: stageSite.x + point.x,
      z: stageSite.z + point.z,
    }))
  );

  const avatar = new T.Group();
  avatar.userData.localPlayer = true;

  const theater = new Theater(
    cinemaMedia,
    () => {
      avatar.rotation.y = Math.atan2(-avatar.position.x, -14.78 - avatar.position.z);
      state.yaw = avatar.rotation.y + Math.PI;
      state.basis = state.yaw;
      state.pitch = 0.1;
      state.lastInput = NaN;
      state.keys.clear();
      state.forward = state.side = 0;
    },
    toast
  );

  const effects = new Effects();
  const concertBurstSound = () => {
    const distance = Math.hypot(
      avatar.position.x - stageSite.x,
      avatar.position.z - stageSite.z + 17
    );
    effects.play('impact', 'paving', 0.5 / (1 + (distance / 28) ** 2));
  };
  const fireworks = concertFireworks(concert.group, concertBurstSound, radio.fireworkBeat);
  const reactiveFirecrackers = audioFirecrackers(concert.group, concertBurstSound);
  const updateStageEffects = concertStageEffects(concert.group, concert.stageHeight);
  const silentConcertCue = {
    beat: false,
    kick: false,
    crackle: false,
    pulse: 0,
    laser: false,
    flash: false,
  };

  const scene = new T.Scene();
  const paintball = paintballView(
    scene,
    (data) => send('paintball', data),
    () => state.self,
    (t) => send('paintball-ping', t)
  );
  const launchFX = manualFireworks(scene, stageSite, (distance: number) =>
    effects.play('impact', 'paving', 0.45 / (1 + (distance / 32) ** 2))
  );
  scene.add(theater.screenOpening);
  scene.background = new T.Color(0xf3dfbf);
  const cityFog = new T.FogExp2(0xf3dfbf, 0.0028);
  scene.fog = cityFog;

  const camera = new T.PerspectiveCamera(56, 1, 0.12, 1600);
  const updateCityView = cityView(camera, cityFog);
  const coarsePointer = matchMedia('(any-pointer:coarse)');
  const renderer = createCityRenderer(coarsePointer);

  function pixelRatio(): number {
    const cap = Math.min(
      devicePixelRatio || 1,
      coarsePointer.matches ? 1 : 1.6,
      Math.sqrt(
        (coarsePointer.matches ? 1100000 : 2400000) / Math.max(1, innerWidth * innerHeight)
      )
    );
    return Math.max(0.55, cap * state.renderScale);
  }

  renderer.domElement.className = 'game-canvas';
  document.body.append(renderer.domElement);

  function resize(): void {
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();
  addEventListener('resize', resize);

  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    state.contextLost = true;
    toast('Graphics context lost — restoring view…');
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    state.contextLost = false;
    renderer.shadowMap.needsUpdate = true;
    resize();
    toast('Graphics restored.');
  });

  const ambient = new T.HemisphereLight(0xfff6d9, 0xa2ad86, 2);
  scene.add(ambient);
  const sun = new T.DirectionalLight(0xffdfae, 2);
  sun.position.set(-60, 90, 40);
  scene.add(sun);

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(coarsePointer.matches ? 512 : 1024);
  Object.assign(sun.shadow.camera, {
    left: -54,
    right: 54,
    top: 49,
    bottom: -49,
    far: 210,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.025;

  const updateSky = createSky(scene, sun, ambient);
  scene.add(avatar);
  const personalStrobe = new T.PointLight(0xfff4df, 0, 13);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  const canvas = renderer.domElement;
  canvas.tabIndex = -1;
  canvas.setAttribute('aria-label', 'Game world');
  function focusWorld(): void {
    canvas.focus({ preventScroll: true });
  }

  const rail = railway(
    scene,
    city,
    send,
    toast,
    (id: string) =>
      (id === state.self ? avatar : state.peers.get(id)?.g)?.userData.speechLevel ?? 0
  );
  const basketballs = createBasketballs(city);
  const snow = addWinterScenery(city, coarsePointer.matches ? 160 : 450);
  scene.add(city, room);
  room.visible = false;

  const finale = cinemaFinale(scene);
  const papers = theaterPapers(scene);
  const scooter = garage(
    city,
    send,
    toast,
    (x: number, z: number, floorY?: number) =>
      blocked(x, z, 'street', undefined, floorY) || rail.trainBlocked(x, z) || insideArenaPad(x, z),
    () => state.scooterSound
  );

  avatar.position.copy(state.streetPos);

  return {
    scene,
    camera,
    renderer,
    canvas,
    ambient,
    sun,
    updateSky,
    updateCityView,
    avatar,
    personalStrobe,
    concert,
    performer,
    strobe,
    radio,
    clubMedia,
    cinemaMedia,
    theater,
    effects,
    fireworks,
    reactiveFirecrackers,
    updateStageEffects,
    launchFX,
    paintball,
    rail,
    scooter,
    basketballs,
    snow,
    finale,
    papers,
    coarsePointer,
    reducedMotion,
    pixelRatio,
    resize,
    focusWorld,
    silentConcertCue,
  };
}
