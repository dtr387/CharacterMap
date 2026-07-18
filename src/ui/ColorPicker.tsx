import { HexColorInput, HexColorPicker } from 'react-colorful';

/**
 * Inline color picker for the star-controls popover (spec 005 US2, FR-004).
 *
 * Wraps react-colorful's HexColorPicker (saturation/brightness surface + hue
 * slider) plus a hex text field. Everything renders strictly in the parent's
 * flow — no portal, no fixed/floating surface — so the popover's sliders and
 * buttons below stay simultaneously visible while picking (the native
 * <input type="color"> this replaces floated a browser panel over them).
 *
 * UI-internal seam (specs/005-interaction-qol/contracts/internal-seams.md):
 * props are { value: '#rrggbb', onChange(next) }; not exported from
 * src/ui/index.ts. onChange fires live on every picker move / valid hex
 * keystroke, mirroring the native input's 'input' event semantics so model
 * writes stay live (FR-005). Emitted values are '#'-prefixed hex (6-digit
 * from the picker; 3- or 6-digit from the field), which the model accepts.
 */
export function ColorPicker(props: { value: string; onChange(next: string): void }) {
  const { value, onChange } = props;
  return (
    <div className="cm-color-picker">
      <HexColorPicker color={value} onChange={onChange} />
      <label className="cm-color-picker-hex">
        <span>Hex</span>
        <HexColorInput
          color={value}
          onChange={onChange}
          prefixed
          aria-label="Hex color value"
        />
      </label>
    </div>
  );
}
