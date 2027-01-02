export interface StockSnapshot {
  coins: number;
  bottles: number;
  sips: number;
  coffees: number;
  coffeeSips: number;
}

export interface HomeInfo {
  id: string;
  building: 'amber' | 'ivy' | string;
}

export interface KctTrip {
  from: number;
  to: number;
  start: number;
  duration: number;
}

export interface KctSnapshot {
  doors: number[];
  trip: KctTrip;
}

export interface LeaderboardEntry {
  name: string;
  ms: number;
}

export interface MapDot {
  id: string;
  nick: string;
  busy: boolean;
  color: number;
  space: string;
  x: number;
  z: number;
  quiet?: boolean;
}

export interface ServerEnvelope<T = unknown> {
  type: string;
  data: T;
}

export interface WelcomePayload {
  time: number;
  kct: KctSnapshot;
  show: Record<string, unknown>;
  admin: boolean;
  stock: StockSnapshot;
  concertEpoch: number;
  uploadKey: string;
  id: string;
  color: number;
  home: HomeInfo | null;
  ice: RTCIceServer[];
  resumeToken: string;
  resumed?: boolean;
}

export interface JoinRequest {
  nick: string;
  password: string;
  register?: boolean;
}

export interface ResumeRequest {
  token: string;
}

export interface MoveRequest {
  space: string;
  x: number;
  z: number;
  yaw: number;
  pitch?: number;
  floorY?: number;
  lift?: number;
  action?: string;
  item?: string;
  style?: Record<string, number>;
  speaking?: boolean;
  speechLevel?: number;
  landedHit?: string;
  kph?: number;
  wheel?: number;
  drift?: boolean;
  lean?: number;
}
