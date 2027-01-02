export class ConcertYouTube {
  constructor(_onFail: () => void) {}
  get playing(): boolean { return false; }
  get playhead(): number { return 0; }
  setMuted(_muted: boolean): void {}
  setVolume(_volume: number): void {}
  setPlaying(_play: boolean): void {}
}
