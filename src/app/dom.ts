import { $ } from '../utils/dom';

export { $ };

let toastTimer = 0;
let celebrationTimer = 0;

export function openPanel(
  id: string,
  keys?: Set<string>,
  clearInput?: () => void
): void {
  const prevFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  document.exitPointerLock?.();
  keys?.clear();
  clearInput?.();
  const dialog = $<HTMLDialogElement>(id);
  dialog.addEventListener(
    'close',
    () => {
      if (prevFocus?.isConnected && !prevFocus.closest('[hidden],[inert]')) {
        prevFocus.focus({ preventScroll: true });
      }
    },
    { once: true }
  );
  dialog.showModal();
}

export function toast(msg: string): void {
  $('toast').textContent = msg;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    $('toast').textContent = '';
  }, 3500);
}

export function logChat(msg: string): void {
  const history = $('messages');
  const atEnd =
    history.scrollHeight - history.scrollTop - history.clientHeight < 6 ||
    !history.clientHeight;
  const line = document.createElement('div');
  line.textContent = msg;
  history.append(line);
  while (history.children.length > 200) history.firstChild!.remove();
  if (atEnd) history.scrollTop = history.scrollHeight;
}

export function createBroadcaster() {
  const broadcasts: string[] = [];
  let timer = 0;

  function next(): void {
    const message = broadcasts.shift();
    $('server-banner').hidden = !message;
    $('broadcast-text').textContent = message ?? '';
    timer = message
      ? window.setTimeout(next, Math.max(6500, message.length * 65))
      : 0;
  }

  return {
    push(message: string): void {
      broadcasts.push(message);
      if (!timer) next();
    },
    clear(): void {
      clearTimeout(timer);
      timer = 0;
      broadcasts.length = 0;
      next();
    },
  };
}

export function celebrateWinner(
  name: string,
  playFireworks: () => void,
  baskets: number,
  basket = false
): void {
  playFireworks();
  const banner = $('arena-celebration');
  banner.replaceChildren();
  banner.hidden = false;
  const title = document.createElement('strong');
  const caption = document.createElement('span');
  caption.textContent = basket
    ? 'West End Court · ' + baskets + ' scored'
    : 'Bat Arena champion';
  title.textContent = basket ? 'Basket! +1 coin' : name + ' wins!';
  banner.append(caption, title);
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    for (let burst = 0; burst < (basket ? 2 : 5); burst++) {
      const origin = document.createElement('i');
      origin.style.left = 10 + burst * 20 + '%';
      origin.style.top = (burst % 2 ? 72 : 24) + '%';
      banner.append(origin);
      for (let ray = 0; ray < 16; ray++) {
        const spark = document.createElement('b');
        const angle = (ray * Math.PI) / 8;
        const distance = 48 + Math.random() * 50;
        spark.style.setProperty('--dx', Math.cos(angle) * distance + 'px');
        spark.style.setProperty('--dy', Math.sin(angle) * distance + 'px');
        spark.style.background = ['#ffdc73', '#ff957a', '#8ee9db'][ray % 3];
        spark.style.animationDelay = burst * 0.32 + 's';
        origin.append(spark);
      }
    }
  }
  clearTimeout(celebrationTimer);
  celebrationTimer = window.setTimeout(() => {
    banner.hidden = true;
    banner.replaceChildren();
  }, 4500);
}

export interface HudControlsCallbacks {
  isEffectsEnabled: () => boolean;
  toggleEffects: () => void;
  playClick: () => void;
  isScooterSound: () => boolean;
  toggleScooterSound: () => void;
  isConnected?: () => boolean;
  onBoard: () => void;
  onSignIn: (username: string) => void;
  onMute: (id: string) => void;
  onChat: (text: string) => boolean;
}

export function bindHudControls(cb: HudControlsCallbacks): void {
  const soundToggle = $('sound-toggle');
  const soundLabel = () => {
    const on = cb.isEffectsEnabled();
    soundToggle.textContent = on ? 'Sound effects on' : 'Sound effects off';
    soundToggle.setAttribute('aria-pressed', String(on));
  };
  soundLabel();
  soundToggle.onclick = () => {
    cb.toggleEffects();
    soundLabel();
    cb.playClick();
  };

  const scooterToggle = $('scooter-sound-toggle');
  const scooterLabel = () => {
    const on = cb.isScooterSound();
    scooterToggle.textContent = on ? 'Scooter sound on' : 'Scooter sound off';
    scooterToggle.setAttribute('aria-pressed', String(on));
  };
  scooterLabel();
  scooterToggle.onclick = () => {
    cb.toggleScooterSound();
    scooterLabel();
  };

  $('login').oncancel = (e) => e.preventDefault();
  $('mode').onchange = () => {
    $('password').autocomplete =
      $('mode').value === 'Sign in' ? 'current-password' : 'new-password';
  };
  $('power').oninput = () => {
    $('percent').textContent = $('power').value + '%';
  };
  $('board').onclick = () => {
    if (cb.isConnected && !cb.isConnected()) {
      toast('Connect to the city to view the leaderboard.');
      return;
    }
    cb.onBoard();
  };
  $('join').onclick = () => location.reload();
  $('signin').onsubmit = (e) => {
    e.preventDefault();
    cb.onSignIn($('username').value);
  };
  const people = $<HTMLSelectElement>('people');
  const mute = $<HTMLButtonElement>('mute');
  const syncMute = () => {
    mute.disabled = people.options.length === 0 || !people.value;
  };
  syncMute();
  people.addEventListener('change', syncMute);
  new MutationObserver(syncMute).observe(people, { childList: true });
  mute.onclick = () => {
    const id = people.value;
    if (id) cb.onMute(id);
  };
  $('roomchat').addEventListener('toggle', () => {
    if ($<HTMLDetailsElement>('roomchat').open) {
      $('messages').scrollTop = $('messages').scrollHeight;
    }
  });
  $('chat').onsubmit = (e) => {
    e.preventDefault();
    if (cb.onChat($('msg').value)) $('msg').value = '';
  };
}
