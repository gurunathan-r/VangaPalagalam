import { dashboard } from '../ui/admin';
import { confessionFeed } from '../ui/confession-feed';
import type { RoomMedia } from '../audio/room-media';
import { $ } from './dom';
import type { AppState } from './state';

export interface AdminUIDeps {
  send: (type: string, data: unknown) => void;
  focusWorld: () => void;
  clubMedia: RoomMedia;
  reducedMotion: MediaQueryList;
  useItem: () => void;
  clearInput?: () => void;
}

export function initAdminUI(state: AppState, deps: AdminUIDeps) {
  const { send, focusWorld, clubMedia, reducedMotion, useItem, clearInput } = deps;

  const canTeleport = () => state.connected && !$('admin').hidden;
  const adminUI = dashboard(
    send,
    focusWorld,
    () => state.entered && state.connected,
    clearInput
  );
  const confessionApp = confessionFeed(
    send,
    () => state.connected,
    () => !$('admin').hidden
  );

  let uploadingTrack = false;
  const canChangeConcert = () =>
    state.connected &&
    !$('admin').hidden &&
    (state.space === 'street' || state.space === 'club') &&
    !!clubMedia.state;

  function syncConcertButtons(): void {
    const allowed = canChangeConcert();
    $<HTMLButtonElement>('admin-concert-track').disabled = !allowed || uploadingTrack;
    $<HTMLButtonElement>('admin-concert-default').disabled = !allowed || uploadingTrack;
  }

  function bind(): void {
    const liftDialog = $<HTMLDialogElement>('kct-lift');
    liftDialog.onclick = (event) => {
      const button = (event.target as HTMLElement).closest<HTMLButtonElement>(
        'button[data-floor]'
      );
      if (!button || button.disabled) return;
      send('kct-lift', Number(button.dataset.floor));
      liftDialog.close();
    };

    const concertFile = $('admin-concert-file');
    syncConcertButtons();
    new MutationObserver(syncConcertButtons).observe($('controls'), {
      attributes: true,
      attributeFilter: ['hidden'],
    });
    new MutationObserver(syncConcertButtons).observe($('admin'), {
      attributes: true,
      attributeFilter: ['hidden'],
    });

    $('admin-concert-track').onclick = () => {
      if (canChangeConcert()) concertFile.click();
      else adminUI.status('Enter the street or club to change the concert track.');
    };
    $('admin-concert-default').onclick = () => {
      if (canChangeConcert()) clubMedia.select('default');
      else adminUI.status('Enter the street or club to restore the default track.');
    };
    concertFile.onchange = async () => {
      const file = concertFile.files?.[0];
      concertFile.value = '';
      if (!file || !canChangeConcert()) return;
      uploadingTrack = true;
      syncConcertButtons();
      adminUI.status('Uploading concert track…');
      try {
        await clubMedia.upload(file);
        adminUI.status('Concert track uploaded.');
      } catch {
        adminUI.status('Could not upload the track. Choose an audio file under 256 MB.');
      } finally {
        uploadingTrack = false;
        syncConcertButtons();
      }
    };
    $('admin-personal-strobe').onclick = () => {
      if (!state.entered || !state.connected || $('admin').hidden || reducedMotion.matches) {
        return;
      }
      const now = performance.now();
      if (now - state.lastPersonalFlash >= 350) state.lastPersonalFlash = now;
    };

    window.addEventListener('buy-coffee', () => send('buyCoffee', null));
    window.addEventListener('drink-coffee', () => {
      if (state.held === 'coffee') useItem();
    });
    window.addEventListener('buy-compa', () => send('buy', null));
  }

  return { adminUI, confessionApp, canTeleport, syncConcertButtons, bind };
}
