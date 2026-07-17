// @vitest-environment jsdom
/**
 * Deterministic component tests for the spec-005 US2 inline ColorPicker
 * (react-colorful HexColorPicker + hex field wrapper):
 *   - hex round trip: value prop → picker (hue slider) and → field; picker
 *     interaction → onChange → field (via a controlled harness).
 *   - onChange fires live per input: every picker adjustment and every
 *     *valid* hex keystroke fires immediately (no blur/commit step), matching
 *     the native color input's live-write semantics it replaces (FR-005).
 *   - renders strictly in-flow: no portal outside the mount container and no
 *     fixed/absolutely-positioned inline styles — the popover-overlap fix is
 *     structural (FR-004), so the component must never float.
 *
 * Pointer-drag picking is exercised in the running app (quickstart W2, verify
 * skill); jsdom has no layout, so the picker interaction here goes through
 * react-colorful's keyboard support (arrow keys on the slider surfaces),
 * which drives the exact same onChange path as a drag.
 */

import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ColorPicker } from './ColorPicker';

let root: Root | null = null;
let container: HTMLDivElement | null = null;

function mount(ui: ReactNode): HTMLDivElement {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(ui));
  return container;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

/** The hue slider's interactive surface (role=slider, aria-valuenow=hue°). */
function hueSlider(): HTMLElement {
  const el = document.querySelector<HTMLElement>('.react-colorful__hue .react-colorful__interactive');
  expect(el).toBeTruthy();
  return el!;
}

function hexField(): HTMLInputElement {
  const el = document.querySelector<HTMLInputElement>('.cm-color-picker-hex input');
  expect(el).toBeTruthy();
  return el!;
}

/**
 * Dispatch an ArrowRight keydown on a react-colorful slider surface.
 * react-colorful reads the legacy `which`/`keyCode` (37–40) off the event,
 * which jsdom's KeyboardEvent constructor does not populate — define them.
 */
function pressArrowRight(target: HTMLElement): void {
  const event = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
  Object.defineProperty(event, 'keyCode', { get: () => 39 });
  Object.defineProperty(event, 'which', { get: () => 39 });
  act(() => {
    target.dispatchEvent(event);
  });
}

/** Type into the hex field the way a browser does: set value, fire 'input'. */
function typeHex(text: string): void {
  const input = hexField();
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
  act(() => {
    setValue.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** Controlled harness: feeds onChange back into the value prop like the popover does. */
function Harness(props: { initial: string; spy: (next: string) => void }) {
  const [value, setValue] = useState(props.initial);
  return (
    <ColorPicker
      value={value}
      onChange={(next) => {
        props.spy(next);
        setValue(next);
      }}
    />
  );
}

describe('ColorPicker (spec 005 US2)', () => {
  it('reflects the value prop in both the picker and the hex field', () => {
    mount(<ColorPicker value="#ff0000" onChange={vi.fn()} />);
    expect(hexField().value).toBe('#ff0000');
    expect(hueSlider().getAttribute('aria-valuenow')).toBe('0');

    // hex → picker: a new value prop re-aims the hue slider and the field.
    act(() => root!.render(<ColorPicker value="#00ff00" onChange={vi.fn()} />));
    expect(hexField().value).toBe('#00ff00');
    expect(hueSlider().getAttribute('aria-valuenow')).toBe('120');
  });

  it('fires onChange live for every valid hex keystroke, and not for partial input', () => {
    const onChange = vi.fn();
    mount(<ColorPicker value="#112233" onChange={onChange} />);

    typeHex('ff00'); // incomplete — must not emit
    expect(onChange).not.toHaveBeenCalled();

    typeHex('ff0000'); // complete — emits immediately on 'input', no blur needed
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith('#ff0000');

    typeHex('abc'); // 3-digit shorthand is valid hex — also live
    expect(onChange).toHaveBeenLastCalledWith('#abc');
  });

  it('field → picker: typing a hex re-aims the picker (controlled round trip)', () => {
    const spy = vi.fn();
    mount(<Harness initial="#ff0000" spy={spy} />);
    typeHex('00ff00');
    expect(spy).toHaveBeenLastCalledWith('#00ff00');
    expect(hueSlider().getAttribute('aria-valuenow')).toBe('120');
  });

  it('picker → field: adjusting the picker emits live and updates the hex field', () => {
    const spy = vi.fn();
    mount(<Harness initial="#ff0000" spy={spy} />);

    pressArrowRight(hueSlider());

    expect(spy).toHaveBeenCalledTimes(1);
    const next = spy.mock.calls[0]![0] as string;
    expect(next).toMatch(/^#[0-9a-f]{6}$/);
    expect(next).not.toBe('#ff0000');
    // Round trip: the emitted color fed back as `value` shows in the field.
    expect(hexField().value).toBe(next);
  });

  it('renders strictly in-flow: no portal, no fixed/absolute inline positioning', () => {
    const host = mount(<ColorPicker value="#336699" onChange={vi.fn()} />);
    const pickerRoot = host.querySelector('.cm-color-picker');
    expect(pickerRoot).toBeTruthy();

    // Everything react-colorful renders lives inside the component's root —
    // nothing is portaled to document.body or elsewhere.
    for (const el of document.querySelectorAll('[class*="react-colorful"], .cm-color-picker-hex')) {
      expect(pickerRoot!.contains(el)).toBe(true);
    }

    // No element positions itself out of flow via inline styles (react-colorful
    // pointers use class-based absolute positioning *inside* its own relative
    // box, which cannot overlay sibling popover controls; what must never
    // appear is inline fixed/absolute placement escaping the flow).
    for (const el of pickerRoot!.querySelectorAll<HTMLElement>('*')) {
      expect(el.style.position === 'fixed' || el.style.position === 'absolute').toBe(false);
    }
    expect((pickerRoot as HTMLElement).style.position).toBe('');
  });
});
