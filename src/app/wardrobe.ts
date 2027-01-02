import * as T from 'three';
import {
  dress,
  initial,
  options,
  styleLabels,
  type Style,
} from '../entities/avatar';
import type { Effects } from '../audio/effects';
import { $ } from './dom';
import type { AppState } from './state';

const SWATCH_NAMES: Record<string, string[]> = {
  skin: ['Copper', 'Sand', 'Chestnut', 'Umber', 'Honey'],
  shirt: ['Jade', 'Clay', 'Ocean', 'Gold', 'Plum'],
  pants: ['Navy', 'Mocha', 'Moss', 'Violet', 'Stone'],
  shoes: ['Cream', 'Charcoal', 'Brick', 'Green', 'Blue'],
};

export function initWardrobe(
  state: AppState,
  avatar: T.Group,
  coarsePointer: MediaQueryList,
  effects: Effects
) {
  const portraitCanvas = $<HTMLCanvasElement>('preview');
  const portraitPanel = portraitCanvas.parentElement!;
  let preview: T.WebGLRenderer | null = null;
  try {
    preview = new T.WebGLRenderer({
      canvas: portraitCanvas,
      antialias: !coarsePointer.matches,
    });
    preview.setPixelRatio(Math.min(devicePixelRatio || 1, 1.35));
  } catch {
    portraitCanvas.hidden = true;
    const hint = portraitPanel.querySelector('small');
    if (hint) hint.hidden = true;
  }

  const studio = new T.Scene();
  studio.background = new T.Color(0xb6c6ae);
  studio.add(new T.HemisphereLight(0xfff6e3, 0xa6aa87, 2.5));
  const mannequin = new T.Group();
  studio.add(mannequin);
  const portrait = new T.PerspectiveCamera(32, 280 / 150, 0.1, 20);
  portrait.position.set(0.6, 1.25, 4.55);
  portrait.lookAt(0, 0.95, 0);
  const plinth = new T.Mesh(
    new T.CylinderGeometry(0.87, 0.97, 0.15, 48),
    new T.MeshStandardMaterial({ color: 0xdcc19e })
  );
  plinth.position.y = -0.07;
  studio.add(plinth);
  const keyLight = new T.DirectionalLight(0xffedd2, 2.2);
  keyLight.position.set(-3, 5, 4);
  studio.add(keyLight);

  let portraitWidth = 0;
  let portraitHeight = 0;
  function resizePortrait(): void {
    if (!preview) return;
    const width = portraitPanel.clientWidth;
    const height = portraitPanel.clientHeight;
    if (!width || !height || (width === portraitWidth && height === portraitHeight)) return;
    portraitWidth = width;
    portraitHeight = height;
    preview.setSize(width, height, false);
    portrait.aspect = width / height;
    portrait.updateProjectionMatrix();
    preview.render(studio, portrait);
  }
  const portraitObserver = new ResizeObserver(resizePortrait);
  portraitObserver.observe(portraitPanel);

  let portraitX = 0;
  portraitCanvas.onpointerdown = (e) => {
    try {
      portraitCanvas.setPointerCapture(e.pointerId);
    } catch {}
    portraitX = e.clientX;
  };
  portraitCanvas.onpointermove = (e) => {
    if (portraitCanvas.hasPointerCapture(e.pointerId)) {
      mannequin.rotation.y += (e.clientX - portraitX) * 0.015;
      portraitX = e.clientX;
      preview?.render(studio, portrait);
    }
  };

  $('nick').value = state.nickname;

  const wardrobeSelects = new Map<keyof Style, HTMLSelectElement>();
  function updateStyle(): void {
    for (const [k, select] of wardrobeSelects) {
      const labels = styleLabels(k, state.style.body);
      labels.forEach((label, i) => (select.options[i].text = label));
    }
    dress(avatar, state.style);
    dress(mannequin, state.style);
    preview?.render(studio, portrait);
    localStorage.setItem('linden-style', JSON.stringify(state.style));
  }

  for (const k of Object.keys(options) as (keyof Style)[]) {
    if (!Number.isInteger(state.style[k]) || !options[k][state.style[k]]) {
      state.style[k] = 0;
    }
    const label = document.createElement('label');
    label.textContent = k[0].toUpperCase() + k.slice(1);
    const select = document.createElement('select');
    options[k].forEach((v, i) =>
      select.add(
        new Option(v.startsWith('#') ? SWATCH_NAMES[k][i] : v, String(i))
      )
    );
    select.value = String(state.style[k]);
    select.onchange = () => {
      state.style[k] = Number(select.value);
      updateStyle();
      effects.unlock();
      effects.play('click');
    };
    if (options[k][0].startsWith('#')) {
      const palette = document.createElement('div');
      palette.className = 'palette';
      palette.setAttribute('role', 'group');
      palette.setAttribute('aria-label', k);
      for (const [i, color] of options[k].entries()) {
        const swatch = document.createElement('button');
        swatch.type = 'button';
        swatch.className = 'swatch';
        swatch.title = select.options[i].text;
        swatch.setAttribute('aria-label', k + ' ' + swatch.title);
        swatch.style.setProperty('--swatch', color);
        swatch.setAttribute('aria-pressed', String(i === state.style[k]));
        swatch.onclick = () => {
          select.value = String(i);
          select.dispatchEvent(new Event('change'));
          [...palette.children].forEach((b, j) =>
            b.setAttribute('aria-pressed', String(j === i))
          );
        };
        palette.append(swatch);
      }
      const row = document.createElement('div');
      row.className = 'palette-row';
      row.append(document.createTextNode(label.textContent || k), palette);
      $('styles').append(row);
    } else {
      wardrobeSelects.set(k, select);
      label.append(select);
      $('styles').append(label);
    }
  }
  updateStyle();

  function dressAdmin(): void {
    $('styles').hidden = true;
    dress(avatar, initial, true);
    if (!state.entered) {
      dress(mannequin, initial, true);
      preview?.render(studio, portrait);
    }
  }

  function disposePreview(): void {
    portraitObserver.disconnect();
    preview?.dispose();
    preview?.forceContextLoss();
    preview = null;
  }

  return { updateStyle, disposePreview, dressAdmin };
}
