import * as T from 'three';
import { drinkBottle, marketStock } from '../entities/market-stock';
import { tumble } from '../entities/avatar';
import type { Effects } from '../audio/effects';
import { $, toast } from './dom';
import type { AppState, Item } from './state';

export interface InventoryDeps {
  avatar: T.Group;
  papers: { toss: (actor: T.Group) => void };
  scooter: { active: boolean };
  rail: { active: () => unknown };
  paintball: { shoot: (yaw: number, pitch: number) => void };
  effects: Effects;
  send: (type: string, data: unknown) => void;
  stand: () => void;
}

export function createInventoryController(state: AppState, deps: InventoryDeps) {
  const { avatar, papers, scooter, rail, paintball, effects, send, stand } = deps;

  const throwButton = document.createElement('button');
  throwButton.type = 'button';
  throwButton.id = 'throw-papers';
  throwButton.textContent = 'Throw papers (G)';
  function throwPapers(): void {
    if (!state.entered || state.space !== 'theater' || throwButton.disabled || avatar.userData.fall) {
      return;
    }
    throwButton.disabled = true;
    setTimeout(() => (throwButton.disabled = false), 1800);
    if (state.connected) send('papers', null);
    else papers.toss(avatar);
  }
  throwButton.onclick = throwPapers;
  document.querySelector('.theater-controls')!.append(throwButton);

  const cinemaEat = document.createElement('button');
  cinemaEat.type = 'button';
  cinemaEat.id = 'cinema-eat';
  cinemaEat.onclick = (e) => {
    e.preventDefault();
    useItem();
  };
  document.querySelector('.theater-controls')!.append(cinemaEat);

  const slots = Array.from(document.querySelectorAll<HTMLButtonElement>('#inventory button'));

  function saveBites(): void {
    localStorage.setItem('vp-popcorn-bites', String(state.bites));
  }

  function showItem(g: T.Group, item: Item): void {
    if (!g.userData.joints) return;
    const space = g.userData.space ?? state.space;
    g.userData.holdingCoffee = item === 'coffee';
    g.userData.holdingCompa = item === 'compa';
    g.userData.joints.grip.visible =
      item === 'bat' && (space === 'street' || space === 'arena');
    g.userData.joints.popcorn.visible = item === 'popcorn';
  }

  function refreshInventory(): void {
    const stock = marketStock();
    const { bottles, sips, coffees: cups, coffeeSips } = stock;
    if (state.held === 'coffee' && !cups) {
      state.held = 'hand';
      send('equip', 'hand');
    }
    showItem(avatar, state.held);
    avatar.userData.joints.popcorn.children
      .slice(2)
      .forEach((kernel: T.Object3D, i: number) => (kernel.visible = i < state.bites));
    const touch = document.body.classList.contains('touch-controls');
    slots[4].hidden = !cups;
    slots[4].textContent = (touch ? '' : '5 ') + 'Coffee · ' + cups;
    slots[4].title = cups
      ? 'Equip coffee (' + cups + ' left)'
      : 'Order coffee from Mira at Juniper Café';
    slots[3].textContent = (touch ? '' : '4 ') + 'Compa · ' + bottles;
    slots[3].title = bottles
      ? 'Equip Compa (' + bottles + ' left)'
      : 'Buy Compa at Market Square';
    cinemaEat.hidden =
      state.held !== 'popcorn' && state.held !== 'compa' && state.held !== 'coffee';
    cinemaEat.textContent =
      state.held === 'coffee'
        ? 'Sip coffee (' + (5 - coffeeSips) + '/5 left)'
        : state.held === 'compa'
          ? 'Sip Compa (' + (3 - sips) + '/3 left)'
          : 'Eat popcorn (' + state.bites + ')';
    slots[2].textContent =
      (touch ? '' : '3 ') + 'Popcorn' + (state.bites ? ' · ' + state.bites : '');
    slots[2].title = state.bites
      ? 'Equip popcorn (' + state.bites + ' left)'
      : 'Pick up popcorn at the theater counter';
    for (const slot of slots) {
      const item = slot.dataset.item;
      slot.disabled =
        scooter.active ||
        (item === 'bat' && state.space !== 'street' && state.space !== 'arena') ||
        (item === 'popcorn' && !state.bites) ||
        (item === 'compa' && !bottles) ||
        (item === 'coffee' && !cups);
      slot.setAttribute('aria-pressed', String(item === state.held));
    }
    $('swing').hidden = state.held === 'hand';
    $('swing').textContent =
      state.held === 'coffee'
        ? 'Sip coffee · ' + (5 - coffeeSips) + '/5 left (F)'
        : state.held === 'compa'
          ? 'Sip Compa · ' + (3 - sips) + '/3 left (F)'
          : state.held === 'popcorn'
            ? 'Eat popcorn (F)'
            : 'Swing bat (Click / F)';
    if (touch) {
      $('swing').textContent =
        state.held === 'coffee'
          ? 'Sip · ' + (5 - coffeeSips) + '/5'
          : state.held === 'compa'
            ? 'Sip · ' + (3 - sips) + '/3'
            : state.held === 'popcorn'
              ? 'Eat · ' + state.bites
              : 'Swing';
    }
  }

  function equip(item: Item): void {
    if (scooter.active) return;
    if (item === 'bat' && state.space !== 'street' && state.space !== 'arena') {
      toast('Bats are for outdoors');
      return;
    }
    if (item === 'coffee' && !marketStock().coffees) {
      toast('Order coffee from Mira at Juniper Café');
      return;
    }
    if (item === 'compa' && !marketStock().bottles) {
      toast('Buy Compa at Market Square');
      return;
    }
    if (item === 'popcorn' && !state.bites) {
      toast('Pick up popcorn at the theater counter');
      return;
    }
    state.held = item;
    refreshInventory();
    send('equip', state.held);
  }

  function playBat(action: 'swing' | 'fall'): void {
    if (scooter.active) return;
    if (
      !state.entered ||
      avatar.userData.fall ||
      (action === 'swing' &&
        (state.held !== 'bat' || (state.space !== 'street' && state.space !== 'arena')))
    ) {
      return;
    }
    if (action === 'swing' && performance.now() - (avatar.userData.swingAt ?? -Infinity) < 650) {
      return;
    }
    if (state.seated) stand();
    if (action === 'swing') avatar.userData.swingAt = performance.now();
    else tumble(avatar);
    send(action === 'swing' && state.space === 'arena' ? 'arena-swing' : action, {});
  }

  function useItem(): void {
    if (state.space === 'paintball') {
      paintball.shoot(state.yaw, state.pitch);
      return;
    }
    if (rail.active()) return;
    if (!state.entered || avatar.userData.fall) return;
    if (state.held === 'coffee') {
      if (
        avatar.userData.meal !== 3 ||
        performance.now() - (avatar.userData.mealAt ?? -Infinity) >= 1500
      ) {
        send('drinkCoffee', null);
      }
      return;
    }
    if (
      state.held === 'compa' &&
      performance.now() - (avatar.userData.mealAt ?? -Infinity) > 1300
    ) {
      if (!drinkBottle()) {
        equip('hand');
        return;
      }
      avatar.userData.meal = 5;
      avatar.userData.mealAt = performance.now();
      send('compaDrink', { item: 5, space: state.space });
      const { bottles, sips } = marketStock();
      effects.play('sip');
      refreshInventory();
      if (!bottles) {
        setTimeout(() => {
          if (state.held === 'compa' && !marketStock().bottles) equip('hand');
        }, 1300);
      }
      toast(
        sips
          ? 'Compa · ' + (3 - sips) + ' sips left'
          : 'Bottle finished · ' + bottles + ' left'
      );
    }
    if (state.held === 'bat') playBat('swing');
    if (
      state.held === 'popcorn' &&
      state.bites &&
      performance.now() - (avatar.userData.snackAt ?? -Infinity) > 1300
    ) {
      avatar.userData.snackAt = performance.now();
      send('snack', null);
      effects.play('crunch');
      state.bites--;
      saveBites();
      refreshInventory();
      toast(
        state.bites
          ? 'Popcorn · ' + state.bites + ' bites left'
          : 'Tub empty · refill at the theater counter'
      );
      if (!state.bites) {
        setTimeout(() => {
          if (!state.bites && state.held === 'popcorn') equip('hand');
        }, 1300);
      }
    }
  }

  function equipSlot(index: number): void {
    const slot = slots[index];
    if (slot) equip(slot.dataset.item as Item);
  }

  function bind(): void {
    for (const slot of slots) {
      slot.onclick = () => equip(slot.dataset.item as Item);
    }
    $('swing').onclick = useItem;
    $('fall').onclick = () => playBat('fall');
    refreshInventory();
  }

  return {
    showItem,
    refreshInventory,
    equip,
    equipSlot,
    playBat,
    useItem,
    throwPapers,
    saveBites,
    bind,
  };
}
