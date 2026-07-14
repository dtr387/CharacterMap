/**
 * DEV-ONLY harness entry (loaded by /scene-dev.html, dev server only — not part
 * of the production build). Mounts the scene against the in-memory fake model
 * with seed data and console/keyboard helpers to exercise every ModelEvent.
 * The real model + UI arrive at integration; nothing here ships.
 */

import { DEFAULT_LINK_TYPE_ID, ModelError } from '../../model';
import type { SceneActions, Selection, SelectionStore } from '../../app/types';
import { mountScene } from '../index';
import { createFakeModel } from './fakeModel';

// ---- tiny inline selection store (the real one lives in src/app) -------------
function createDevSelectionStore(): SelectionStore {
  let current: Selection = { kind: 'none' };
  const listeners = new Set<(s: Selection) => void>();
  return {
    get current() {
      return current;
    },
    set(selection) {
      current = selection;
      console.log('[selection]', selection);
      for (const l of [...listeners]) l(selection);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

// ---- generated test picture (no external fetches) ------------------------------
function makeTestPicture(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const gradient = ctx.createLinearGradient(0, 0, 128, 128);
  gradient.addColorStop(0, '#7b2ff7');
  gradient.addColorStop(1, '#f107a3');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(64, 48, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(64, 128, 44, Math.PI, Math.PI * 2);
  ctx.fill();
  return canvas.toDataURL('image/png');
}

// ---- seed -----------------------------------------------------------------------
const model = createFakeModel();
const alice = model.addCharacter({ name: 'Alice Ashford', position: { x: -4, y: 1, z: 0 }, picture: makeTestPicture() });
const bob = model.addCharacter({ name: 'Bob Blackwood', position: { x: 1, y: 2, z: -2 } });
const cara = model.addCharacter({ name: 'Cara', position: { x: 4, y: -1, z: 1 } });
const dana = model.addCharacter({ name: 'Dana Delacroix-Winterbottom', position: { x: 0, y: -2, z: 4 } });
model.addCharacter({ name: 'Evan', position: { x: -2, y: 0, z: -5 } });

// Multi-link pair: three arcs between Alice and Bob (directed both ways + two-way).
model.addLink({ sourceId: alice.id, targetId: bob.id, typeId: 'rt-love', directed: true });
model.addLink({ sourceId: bob.id, targetId: alice.id, typeId: 'rt-rival', directed: true });
model.addLink({ sourceId: alice.id, targetId: bob.id, typeId: 'rt-family', directed: false });
// Style samples.
model.addLink({ sourceId: bob.id, targetId: cara.id, typeId: 'rt-friend', directed: false });
model.addLink({ sourceId: cara.id, targetId: dana.id, typeId: 'rt-knows-of', directed: true }); // dotted + arrow
model.addLink({ sourceId: dana.id, targetId: alice.id, typeId: 'rt-enemy', directed: false });
model.markSaved();

const selection = createDevSelectionStore();
const actions: SceneActions = {
  requestCreateCharacter(position) {
    console.log('[actions] requestCreateCharacter', position);
    const character = model.addCharacter({
      name: `Character ${model.characters.length + 1}`,
      position,
    });
    selection.set({ kind: 'character', id: character.id });
  },
  requestCreateLink(sourceId, targetId) {
    console.log('[actions] requestCreateLink', sourceId, '→', targetId);
    try {
      const link = model.addLink({ sourceId, targetId, typeId: DEFAULT_LINK_TYPE_ID, directed: false });
      selection.set({ kind: 'link', id: link.id });
    } catch (error) {
      if (error instanceof ModelError) console.warn('[actions] link rejected:', error.code);
      else throw error;
    }
  },
};

const container = document.getElementById('scene');
if (!container) throw new Error('missing #scene container');
const dispose = mountScene(container, model, selection, actions);

// ---- dev keyboard helpers (harness only, not scene behavior) ---------------------
const LOVE_COLORS = ['#e91e63', '#00e5ff', '#ffee58'];
const STYLES = ['solid', 'dashed', 'dotted'] as const;
let loveColor = 0;
let loveStyle = 0;
window.addEventListener('keydown', (e) => {
  const sel = selection.current;
  switch (e.key) {
    case 'c': // recolor Love → tests type-updated restyle
      loveColor = (loveColor + 1) % LOVE_COLORS.length;
      model.updateRelationType('rt-love', { color: LOVE_COLORS[loveColor] ?? '#e91e63' });
      break;
    case 's': // restyle Love line style → tests type-updated restyle
      loveStyle = (loveStyle + 1) % STYLES.length;
      model.updateRelationType('rt-love', { lineStyle: STYLES[loveStyle] ?? 'solid' });
      break;
    case 'x': // delete selection → tests character-removed / link-removed
      if (sel.kind === 'character') model.removeCharacter(sel.id);
      if (sel.kind === 'link') model.removeLink(sel.id);
      break;
    case 'n': // rename selected character → tests character-updated relabel
      if (sel.kind === 'character') {
        model.updateCharacter(sel.id, { name: `Renamed ${Date.now() % 1000}` });
      }
      break;
    case 'f': // flip selected link direction → tests link-updated
      if (sel.kind === 'link') {
        const link = model.getLink(sel.id);
        if (link) model.updateLink(sel.id, { directed: !link.directed });
      }
      break;
    case 'r': // replace whole document → tests document-replaced
      model.devReplaceDocument({
        characters: [
          { id: 'r1', name: 'Rebuilt One', description: '', position: { x: -2, y: 0, z: 0 } },
          { id: 'r2', name: 'Rebuilt Two', description: '', position: { x: 2, y: 1, z: 0 } },
        ],
        relationTypes: model.relationTypes.map((t) => ({ ...t })),
        links: [
          {
            id: 'rl1',
            sourceId: 'r1',
            targetId: 'r2',
            typeId: 'rt-friend',
            directed: true,
            summaryForward: '',
            summaryReverse: '',
          },
        ],
        camera: { position: { x: 0, y: 2, z: 10 }, target: { x: 0, y: 0, z: 0 } },
      });
      break;
  }
});

console.log(
  '%cCharacterMap scene dev harness',
  'font-weight:bold',
  '\nkeys: c = recolor Love, s = restyle Love, x = delete selection, n = rename selection, f = flip link, r = replace document',
  '\nwindow.__model / __selection / __dispose available for console poking',
);

declare global {
  interface Window {
    __model: typeof model;
    __selection: SelectionStore;
    __dispose: () => void;
  }
}
window.__model = model;
window.__selection = selection;
window.__dispose = dispose;
