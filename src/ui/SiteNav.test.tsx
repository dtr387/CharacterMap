// @vitest-environment jsdom
/**
 * SiteNav tests (spec 007) — the unsaved-changes guard, proven deterministically
 * in jsdom rather than with headless keypresses (constitution V / project rule).
 *
 * Covers quickstart.md §"Automated check":
 *   1. the destination renders a real `<a>` with the configured href + accessible
 *      name (ariaLabel ?? label) and no target="_blank";
 *   2. clean model (dirty:false) → click neither prompts nor preventDefaults;
 *   3. dirty + confirm→false → click is preventDefaulted (navigation suppressed);
 *   4. dirty + confirm→true → click is not preventDefaulted (navigation allowed);
 *   5. keyboard: the link is focusable and the same guard governs its activation.
 *
 * A stub model (only `dirty` is read by the guard) and an injected `destinations`
 * prop keep these isolated from the real model and the real SITE_DESTINATIONS.
 */

import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterMapModel } from '../model';
import { SiteNav } from './SiteNav';
import type { SiteDestination } from './siteDestinations';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

const DESTS: readonly SiteDestination[] = [
  { id: 'home', label: 'Home', href: 'https://example.test/home', ariaLabel: 'Back to home', title: 'Homepage' },
];

/** Minimal stand-in: the guard reads only `model.dirty`. */
const stubModel = (dirty: boolean): CharacterMapModel => ({ dirty }) as unknown as CharacterMapModel;

function render(model: CharacterMapModel): void {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<SiteNav model={model} destinations={DESTS} />));
}

/** The single rendered home link. */
function link(): HTMLAnchorElement {
  const el = container!.querySelector('a');
  expect(el, 'home link').toBeTruthy();
  return el as HTMLAnchorElement;
}

/** Dispatch a cancelable, bubbling click (what a pointer or an Enter activation
 *  produces) and return it so the test can inspect defaultPrevented. */
function clickLink(el: HTMLAnchorElement): MouseEvent {
  const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
  act(() => {
    el.dispatchEvent(ev);
  });
  return ev;
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  vi.restoreAllMocks();
});

describe('SiteNav (spec 007)', () => {
  it('renders a real anchor with the configured href + accessible name, current-tab', () => {
    render(stubModel(false));
    const el = link();

    expect(el.getAttribute('href')).toBe('https://example.test/home');
    expect(el.getAttribute('aria-label')).toBe('Back to home'); // ariaLabel ?? label
    expect(el.textContent).toBe('Home');
    expect(el.title).toBe('Homepage');
    expect(el.getAttribute('target')).toBeNull(); // not target="_blank"
  });

  it('clean map: click neither prompts nor suppresses navigation', () => {
    const confirmSpy = vi.spyOn(window, 'confirm');
    render(stubModel(false));

    const ev = clickLink(link());

    expect(confirmSpy).not.toHaveBeenCalled();
    expect(ev.defaultPrevented).toBe(false);
  });

  it('dirty map + cancel: click is suppressed (preventDefault)', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(stubModel(true));

    const ev = clickLink(link());

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('dirty map + confirm: navigation proceeds (no preventDefault)', () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    render(stubModel(true));

    const ev = clickLink(link());

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(false);
  });

  it('keyboard: the link is focusable and its activation runs the same guard', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(stubModel(true));
    const el = link();

    // A real <a href> is focusable — Tab reaches it, no tabindex needed.
    el.focus();
    expect(document.activeElement).toBe(el);

    // The browser maps an Enter activation on a focused link to a click, which
    // runs onClick; jsdom doesn't auto-translate, so we dispatch that same
    // activation and assert the guard blocked it on cancel (dirty map).
    const ev = clickLink(el);
    expect(ev.defaultPrevented).toBe(true);
  });
});
