import * as T from 'three';
import { initial, type Style } from '../entities/avatar';
import type { Seat } from '../world/city-world';
import type { streetRanking } from '../ui/street-ranking';
import { defaults } from '../../shared/show.mjs';

export type Item = 'hand' | 'bat' | 'popcorn' | 'compa' | 'coffee';

export interface Peer {
  g: T.Group;
  action: string;
  key: string;
  speed: number;
  updated: number;
  x: number;
  z: number;
  yaw: number;
  speaking: boolean;
}

export type ShowState = typeof defaults;
export interface Leader { name: string; ms: number; }
export interface HomeRef { id: string; building: string; }

export interface AppState {
  entered: boolean;
  worldRequested: boolean;
  landscapeBlocked: boolean;
  space: string;
  actionName: string;
  home: HomeRef | null;
  held: Item;
  bites: number;
  style: Style;
  nickname: string;
  keys: Set<string>;
  yaw: number;
  basis: number;
  pitch: number;
  lastInput: number;
  forward: number;
  side: number;
  streetPos: T.Vector3;
  seated: Seat | undefined;
  standSpot: T.Vector3;
  jumpStart: number;
  landedHit: string;
  lastShot: number;
  baskets: number;
  connected: boolean;
  reconnecting: boolean;
  resumeToken: string;
  contextLost: boolean;
  self: string;
  calling: boolean;
  resumeProximity: boolean;
  requestingMic: boolean;
  arenaStatus: string;
  arenaJoinPending: boolean;
  mapColor: number;
  concertEpoch: number;
  displayedSecond: number;
  lastPersonalFlash: number;
  show: ShowState;
  leaders: Leader[];
  roadside: ReturnType<typeof streetRanking> | undefined;
  peers: Map<string, Peer>;
  muted: Set<string>;
  hugToken: string;
  scooterSound: boolean;
  sprintToggled: boolean;
  driftMode: boolean;
  boostPointer: number | null;
  theaterCameraFloor: number | undefined;
  strideDistance: number;
  aboardCampusLift: boolean;
  last: number;
  lastTick: number;
  lastMap: number;
  lastGeometry: number;
  speaking: boolean;
  renderScale: number;
  frameWindow: number;
  frameCount: number;
}

export function createAppState(): AppState {
  const style: Style = { ...initial };
  try {
    Object.assign(style, JSON.parse(localStorage.getItem('linden-style') || '{}'));
  } catch {}

  let home: HomeRef | null = null;
  try {
    home = JSON.parse(localStorage.getItem('linden-home') || 'null');
  } catch {}

  const savedBites = Number(
    localStorage.getItem('vp-popcorn-bites') ??
      (localStorage.getItem('vp-popcorn') === 'yes' ? 7 : 0)
  );
  const bites = Number.isInteger(savedBites) ? Math.max(0, Math.min(7, savedBites)) : 0;

  return {
    entered: false,
    worldRequested: false,
    landscapeBlocked: false,
    space: 'street',
    actionName: 'Stand',
    home,
    held: 'hand',
    bites,
    style,
    nickname: localStorage.getItem('vp-nickname') || 'Resident',
    keys: new Set<string>(),
    yaw: 0,
    basis: 0,
    pitch: 0.32,
    lastInput: NaN,
    forward: 0,
    side: 0,
    streetPos: new T.Vector3(0, 0, 6),
    seated: undefined,
    standSpot: new T.Vector3(),
    jumpStart: -Infinity,
    landedHit: '',
    lastShot: -Infinity,
    baskets: 0,
    connected: false,
    reconnecting: false,
    resumeToken: '',
    contextLost: false,
    self: '',
    calling: false,
    resumeProximity: false,
    requestingMic: false,
    arenaStatus: '',
    arenaJoinPending: false,
    mapColor: 0,
    concertEpoch: 0,
    displayedSecond: -1,
    lastPersonalFlash: -Infinity,
    show: { ...defaults },
    leaders: [],
    roadside: undefined,
    peers: new Map<string, Peer>(),
    muted: new Set<string>(),
    hugToken: '',
    scooterSound: localStorage.getItem('vp-scooter-sound') !== 'off',
    sprintToggled: false,
    driftMode: false,
    boostPointer: null,
    theaterCameraFloor: undefined,
    strideDistance: 0,
    aboardCampusLift: false,
    last: performance.now(),
    lastTick: 0,
    lastMap: 0,
    lastGeometry: -1,
    speaking: false,
    renderScale: 1,
    frameWindow: 0,
    frameCount: 0,
  };
}
