import { Voice } from '../audio/voice';
import type { Effects } from '../audio/effects';
import { $ } from './dom';
import type { AppState } from './state';

export function createVoiceController(
  state: AppState,
  send: (type: string, data: unknown) => void,
  effects: Effects
) {
  const mic = $<HTMLButtonElement>('mic');

  const voice = new Voice(send, () => {
    if (state.connected && !state.calling) {
      $('status').textContent = voice.stream
        ? voice.microphoneInterrupted
          ? 'Microphone paused by your device. Check your audio input.'
          : 'Connected · microphone on'
        : 'Microphone disconnected. Select Enable voice to reconnect.';
    }
    updateMic();
  });

  function updateMic(): void {
    mic.disabled = !state.connected || state.calling || state.requestingMic;
    const label = voice.needsPlaybackGesture
      ? 'Enable voice audio'
      : voice.stream
        ? 'Turn voice off'
        : 'Enable voice';
    if (mic.textContent !== label) mic.textContent = label;
    mic.setAttribute('aria-pressed', String(!!voice.stream));
    mic.title = voice.stream
      ? voice.connectedPeers + ' nearby voice connections'
      : 'Enable your microphone for nearby voice chat';
  }

  async function toggleVoice(): Promise<void> {
    if (voice.stream) {
      effects.play('click');
      voice.stop();
      $('status').textContent = 'Connected · voice off';
      updateMic();
      return;
    }
    const status = $('status');
    if (!window.isSecureContext) {
      status.textContent =
        'Open the HTTPS game link printed by the server to use voice.';
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      status.textContent =
        'Open the game directly in a browser with microphone support.';
      return;
    }
    if (state.requestingMic) return;
    state.requestingMic = true;
    updateMic();
    status.textContent = 'Waiting for microphone permission…';
    try {
      await voice.start();
      if (voice.stream) effects.play('voice');
      if (state.connected) {
        status.textContent = voice.stream
          ? 'Connected · microphone on'
          : 'Connected · voice off';
      }
    } catch (error) {
      if (state.connected) {
        const name = error instanceof Error ? error.name : '';
        const reasons: Record<string, string> = {
          NotAllowedError:
            'Allow the microphone in this site’s permissions and in your device’s browser privacy settings. Then select Enable voice again.',
          NotFoundError: 'No audio input found. Connect a microphone and try again.',
          NotReadableError:
            'The microphone could not start. Check the selected input and close any app using it exclusively.',
          SecurityError:
            'Microphone access is disabled by this browser or its administrator.',
        };
        status.textContent =
          reasons[name] ||
          'Microphone could not start (' +
            (name || 'unknown error') +
            '). Check your audio input and retry.';
      }
    } finally {
      state.requestingMic = false;
      updateMic();
    }
  }

  function bind(): void {
    for (const event of ['pointerdown', 'keydown', 'touchend']) {
      document.addEventListener(
        event,
        (e) => {
          if (!e.composedPath().includes(mic) && voice.needsPlaybackGesture) {
            voice.resumePlayback();
          }
        },
        { passive: true }
      );
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) voice.resumePlayback();
    });
    mic.onclick = () => {
      if (voice.needsPlaybackGesture) {
        voice.resumePlayback();
        return;
      }
      localStorage.setItem('vp-voice', voice.stream ? 'off' : 'on');
      void toggleVoice();
    };
  }

  return { voice, updateMic, toggleVoice, bind };
}
