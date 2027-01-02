import * as T from 'three';
import type { Effects } from '../audio/effects';
import { $, toast } from './dom';
import type { AppState } from './state';

export interface InputDeps {
  canvas: HTMLCanvasElement;
  coarsePointer: MediaQueryList;
  effects: Effects;
  paintball: {
    scope: (on: boolean) => void;
    shoot: (yaw: number, pitch: number) => void;
  };
  rail: { active: () => unknown };
  scooter: { active: boolean; honk: () => void };
  isPhoneOpen: () => boolean;
  onSwingBat: () => void;
  onRefreshInventory: () => void;
  onUseNearby: () => void;
  onShootBall: () => void;
  onJump: () => void;
  onThrowPapers: () => void;
  onUseItem: () => void;
  onFall: () => void;
  onEquipSlot: (index: number) => void;
}

export function createInputController(state: AppState, deps: InputDeps) {
  const { canvas, coarsePointer, effects, paintball, rail, scooter } = deps;

  function focusWorld(): void {
    canvas.focus({ preventScroll: true });
  }

  const mouseLock = $<HTMLButtonElement>('mouse-lock');
  mouseLock.hidden =
    !canvas.requestPointerLock || !matchMedia('(any-pointer:fine)').matches;

  function lockCamera(): void {
    if (mouseLock.hidden || document.pointerLockElement === canvas) return;
    try {
      canvas
        .requestPointerLock()
        ?.catch(() =>
          toast('Click the game to lock the mouse, or drag to look around.')
        );
    } catch {
      toast('Drag to look around.');
    }
  }

  function toggleMouseLock(): void {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock();
      return;
    }
    lockCamera();
  }

  function look(dx: number, dy: number): void {
    state.yaw -= dx * 0.0035;
    state.pitch = T.MathUtils.clamp(
      state.pitch + dy * 0.003,
      state.space === 'paintball' ? -1.2 : -0.08,
      state.space === 'paintball' ? 1.2 : 1.12
    );
    state.basis = state.yaw;
  }

  let prevX = 0;
  let prevY = 0;
  let dragDistance = 0;
  let lookPointer: number | null = null;

  const joy = $<HTMLElement>('joy');
  const knob = joy.firstElementChild as HTMLElement;
  let movePointer: number | null = null;

  function stick(e: PointerEvent): void {
    const rect = joy.getBoundingClientRect();
    const radius = rect.width / 2;
    const x = (e.clientX - rect.left - radius) / radius;
    const y = (e.clientY - rect.top - radius) / radius;
    const length = Math.hypot(x, y);
    const scale = length > 0.14 ? Math.min(1, (length - 0.14) / 0.86) / length : 0;
    state.side = x * scale;
    state.forward = -y * scale;
    knob.style.transform =
      'translate(' +
      state.side * radius * 0.58 +
      'px,' +
      -state.forward * radius * 0.58 +
      'px)';
  }

  function resetStick(): void {
    movePointer = null;
    state.forward = state.side = 0;
    knob.style.transform = '';
  }

  const boost = $<HTMLButtonElement>('touch-boost');
  const mobileMenu = $<HTMLButtonElement>('mobile-menu');
  const touchToggle = $<HTMLButtonElement>('touch-controls-toggle');
  let touchPreference = localStorage.getItem('vp-touch-controls');

  function syncBoost(): void {
    boost.textContent = state.driftMode
      ? 'Drift'
      : state.sprintToggled
        ? 'Sprint on'
        : 'Sprint off';
    boost.setAttribute('aria-label', state.driftMode ? 'Drift' : 'Sprint');
    boost.setAttribute(
      'aria-pressed',
      String(state.driftMode ? state.boostPointer !== null : state.sprintToggled)
    );
  }

  function resetBoost(): void {
    state.boostPointer = null;
    syncBoost();
  }

  function resetTouchInput(): void {
    resetStick();
    resetBoost();
    lookPointer = null;
  }

  function isTypingOrModal(
    e: KeyboardEvent,
    opts?: { blockInteractive?: boolean }
  ): boolean {
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return true;
    if (document.querySelector('dialog[open]')) return true;
    if (e.target instanceof HTMLElement) {
      if (e.target.isContentEditable) return true;
      const selector = opts?.blockInteractive
        ? 'input,textarea,select,[contenteditable="true"],button,summary,a'
        : 'input,textarea,select,[contenteditable="true"]';
      if (e.target.closest(selector)) return true;
    }
    return false;
  }

  function clearAllInput(): void {
    state.keys.clear();
    state.forward = 0;
    state.side = 0;
    effects.sprint(false);
    paintball.scope(false);
    resetTouchInput();
  }

  function showTouchControls(): void {
    const active =
      touchPreference === null
        ? coarsePointer.matches || navigator.maxTouchPoints > 0
        : touchPreference === 'on';
    document.body.classList.toggle('touch-controls', active);
    touchToggle.setAttribute('aria-pressed', String(active));
    if (!active) {
      state.sprintToggled = false;
      resetTouchInput();
      syncBoost();
    }
  }

  const fullscreenButton = $<HTMLButtonElement>('game-fullscreen');
  const portraitMode = matchMedia('(orientation: portrait)');
  const mobileInput = matchMedia('(pointer: coarse)');
  const rotateScreen = $<HTMLElement>('rotate-screen');

  function mobileDevice(): boolean {
    return (
      mobileInput.matches ||
      (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) <= 1024)
    );
  }

  function updateLandscapeGate(): void {
    const mobile = mobileDevice();
    document.body.classList.toggle('mobile-device', mobile);
    const blocked = state.worldRequested && mobile && portraitMode.matches;
    if (blocked === state.landscapeBlocked) return;
    state.landscapeBlocked = blocked;
    rotateScreen.hidden = !blocked;
    if (blocked) {
      clearAllInput();
      if (document.pointerLockElement) document.exitPointerLock?.();
      $('gameui').inert = true;
      for (const el of document.querySelectorAll<HTMLElement>(
        '#controls,.ph,#speedo,#paintball-hud,#rail-game'
      )) {
        el.inert = true;
      }
      rotateScreen.focus();
    } else if (state.entered) {
      $('gameui').inert = false;
      for (const el of document.querySelectorAll<HTMLElement>(
        '#controls,.ph,#speedo,#paintball-hud,#rail-game'
      )) {
        el.inert = false;
      }
      focusWorld();
    }
  }

  const fullscreenRoot = document.documentElement as HTMLElement & {
    webkitRequestFullscreen?: () => void;
  };
  const fullscreenDocument = document as Document & {
    webkitFullscreenElement?: Element;
    webkitFullscreenEnabled?: boolean;
    webkitExitFullscreen?: () => void;
  };
  const requestFullscreen =
    fullscreenRoot.requestFullscreen ?? fullscreenRoot.webkitRequestFullscreen;
  const exitFullscreen =
    document.exitFullscreen ?? fullscreenDocument.webkitExitFullscreen;
  const inFullscreen = () =>
    !!(document.fullscreenElement || fullscreenDocument.webkitFullscreenElement);
  const canFullscreen =
    !!requestFullscreen &&
    !!exitFullscreen &&
    fullscreenDocument.fullscreenEnabled !== false &&
    fullscreenDocument.webkitFullscreenEnabled !== false;

  function fullscreenLabel(): void {
    fullscreenButton.textContent = inFullscreen() ? 'Exit fullscreen' : 'Fullscreen';
  }
  fullscreenButton.hidden = !canFullscreen;

  async function changeFullscreen(open: boolean, userInitiated = false): Promise<void> {
    if (!canFullscreen) return;
    try {
      if (open && !inFullscreen()) await requestFullscreen?.call(fullscreenRoot);
      if (!open && inFullscreen()) await exitFullscreen?.call(document);
    } catch {
      if (open && userInitiated) toast('Fullscreen is not available in this browser.');
      if (!open) toast('Use your browser controls to exit fullscreen.');
    }
  }

  function bind(): void {
    onkeydown = (e) => {
      if (state.entered && !isTypingOrModal(e)) {
        state.keys.add(e.code);
      }
    };
    onkeyup = (e) => state.keys.delete(e.code);
    onblur = clearAllInput;
    document.addEventListener('focusin', (e) => {
      if (
        e.target instanceof HTMLElement &&
        (e.target.isContentEditable ||
          e.target.closest('input,textarea,select,[contenteditable="true"]'))
      ) {
        clearAllInput();
      }
    });

    // Only direct HUD action buttons should hand keyboard focus back to the world.
    $('gameui').addEventListener('click', (event) => {
      if (
        event.detail > 0 &&
        event.target instanceof Element &&
        event.target.closest('#jump,#fall,#swing,#shoot,#use')
      ) {
        focusWorld();
      }
    });

    mouseLock.onclick = toggleMouseLock;
    document.addEventListener('keydown', (e) => {
      if (
        !state.entered ||
        mouseLock.hidden ||
        e.code !== 'KeyL' ||
        e.repeat ||
        isTypingOrModal(e)
      ) {
        return;
      }
      e.preventDefault();
      toggleMouseLock();
    });
    document.addEventListener('pointerlockchange', () => {
      mouseLock.textContent =
        document.pointerLockElement === canvas
          ? 'Unlock mouse (L)'
          : 'Lock mouse (L)';
    });

    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === canvas) look(e.movementX, e.movementY);
    });

    canvas.onpointerdown = (e) => {
      if (
        !state.entered ||
        lookPointer !== null ||
        (state.space === 'paintball' && e.button === 2)
      ) {
        return;
      }
      dragDistance = 0;
      if (document.pointerLockElement === canvas) return;
      focusWorld();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {}
      lookPointer = e.pointerId;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    canvas.addEventListener('contextmenu', (e) => {
      if (state.space === 'paintball') e.preventDefault();
    });
    // Fire immediately when pointer-locked; outside pointer lock wait for click so drags don't shoot.
    canvas.addEventListener('mousedown', (e) => {
      if (
        state.space !== 'paintball' ||
        !state.entered ||
        deps.isPhoneOpen() ||
        document.querySelector('dialog[open]')
      ) {
        return;
      }
      if (e.button === 2) paintball.scope(true);
      else if (e.button === 0 && document.pointerLockElement === canvas) {
        paintball.shoot(state.yaw, state.pitch);
      }
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) paintball.scope(false);
    });
    window.addEventListener('blur', () => paintball.scope(false));
    canvas.addEventListener('click', (e) => {
      if (
        !state.entered ||
        e.button !== 0 ||
        rail.active() ||
        deps.isPhoneOpen() ||
        document.querySelector('dialog[open]')
      ) {
        return;
      }
      const locked = document.pointerLockElement === canvas;
      if (state.space === 'paintball') {
        if (!locked && dragDistance < 6) paintball.shoot(state.yaw, state.pitch);
        if (!locked && e.pointerType === 'mouse') lockCamera();
        return;
      }
      const wantsLock =
        !locked && e.pointerType === 'mouse' && !mouseLock.hidden && state.space !== 'theater';
      if (state.held === 'bat' && !wantsLock && (locked || dragDistance < 6)) {
        deps.onSwingBat();
      }
      if (wantsLock) lockCamera();
    });
    canvas.onpointermove = (e) => {
      if (document.pointerLockElement === canvas || lookPointer !== e.pointerId) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      dragDistance += Math.hypot(dx, dy);
      look(dx, dy);
      prevX = e.clientX;
      prevY = e.clientY;
    };
    canvas.onlostpointercapture = (e) => {
      if (e.pointerId === lookPointer) lookPointer = null;
    };

    joy.onpointerdown = (e) => {
      if (movePointer !== null) return;
      try {
        joy.setPointerCapture(e.pointerId);
      } catch {}
      movePointer = e.pointerId;
      stick(e);
    };
    joy.onpointermove = (e) => {
      if (movePointer === e.pointerId) stick(e);
    };
    joy.onlostpointercapture = (e) => {
      if (movePointer === e.pointerId) resetStick();
    };

    boost.onclick = () => {
      if (state.driftMode || scooter.active) return;
      state.sprintToggled = !state.sprintToggled;
      syncBoost();
    };
    boost.onpointerdown = (e) => {
      if (!state.driftMode || state.boostPointer !== null) return;
      try {
        boost.setPointerCapture(e.pointerId);
      } catch {}
      state.boostPointer = e.pointerId;
      syncBoost();
    };
    boost.onlostpointercapture = (e) => {
      if (state.boostPointer === e.pointerId) resetBoost();
    };

    touchToggle.onclick = () => {
      touchPreference = document.body.classList.contains('touch-controls') ? 'off' : 'on';
      localStorage.setItem('vp-touch-controls', touchPreference);
      showTouchControls();
      deps.onRefreshInventory();
      mobileMenu.setAttribute('aria-expanded', 'false');
    };
    coarsePointer.addEventListener('change', showTouchControls);
    showTouchControls();
    syncBoost();
    addEventListener('blur', clearAllInput);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearAllInput();
    });

    mobileMenu.onclick = () =>
      mobileMenu.setAttribute(
        'aria-expanded',
        String(mobileMenu.getAttribute('aria-expanded') !== 'true')
      );
    $('game-menu').addEventListener('click', (event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('#phone,#open-map,#board,#passport-open,#admin')
      ) {
        mobileMenu.setAttribute('aria-expanded', 'false');
      }
    });

    portraitMode.addEventListener('change', updateLandscapeGate);
    mobileInput.addEventListener('change', updateLandscapeGate);
    updateLandscapeGate();

    fullscreenButton.onclick = () => {
      void changeFullscreen(!inFullscreen(), true);
    };
    document.addEventListener('fullscreenchange', fullscreenLabel);
    document.addEventListener('webkitfullscreenchange', fullscreenLabel);

    // Hotkeys
    addEventListener('keydown', (e) => {
      if (!state.entered || e.repeat || isTypingOrModal(e)) {
        return;
      }
      const match = /^(?:Digit|Numpad)([12345])$/.exec(e.code);
      if (match) {
        e.preventDefault();
        deps.onEquipSlot(Number(match[1]) - 1);
      }
    });

    addEventListener('keydown', (e) => {
      if (
        state.entered &&
        e.code === 'Space' &&
        !isTypingOrModal(e, { blockInteractive: true })
      ) {
        e.preventDefault();
        if (!e.repeat && !scooter.active) deps.onJump();
      }
    });

    addEventListener('keydown', (e) => {
      if (
        state.entered &&
        e.code === 'KeyB' &&
        !e.repeat &&
        !isTypingOrModal(e)
      ) {
        deps.onShootBall();
      }
    });

    addEventListener('keydown', (e) => {
      if (
        state.entered &&
        e.code === 'KeyE' &&
        !e.repeat &&
        !isTypingOrModal(e)
      ) {
        e.preventDefault();
        deps.onUseNearby();
      }
    });

    addEventListener('keydown', (e) => {
      if (!state.entered || e.repeat || isTypingOrModal(e)) {
        return;
      }
      if (e.code === 'KeyG') {
        deps.onThrowPapers();
      }
      if (e.code === 'KeyH' && !deps.isPhoneOpen()) scooter.honk();
      if (e.code === 'KeyF') deps.onUseItem();
      if (e.code === 'KeyR') deps.onFall();
    });
  }

  return {
    lockCamera,
    toggleMouseLock,
    focusWorld,
    syncBoost,
    resetBoost,
    resetTouchInput,
    clearAllInput,
    updateLandscapeGate,
    mobileDevice,
    changeFullscreen,
    bind,
  };
}
