/**
 * Extension seam owned by the UI layer, pending reconciliation into
 * src/app/types.ts at integration.
 *
 * The MountUI contract fixes the model instance at mount time, but the New and
 * Open toolbar flows need to swap in a whole new document (createEmptyMap /
 * loadMap live on the model branch and produce *new* model instances). The UI
 * therefore delegates document replacement to the host via this interface,
 * passed to mountUI as an optional fourth argument. When absent, a stub that
 * console.warns is used so the UI stays mountable against the bare contract.
 */

import type { CharacterId, MapFile, MapFileV1 } from '../model';

export interface UIHostActions {
  /**
   * Replace the current document.
   * - `null`  → New map: swap in a fresh empty map (seeded with starter types).
   * - a file  → Open: validate via loadMap and swap in the loaded map.
   * Should throw (e.g. ModelError 'invalid-file') on invalid input *without*
   * touching the current map; the UI catches and shows the error inline.
   */
  replaceDocument(file: MapFile | MapFileV1 | null): void;
  /**
   * Ask the scene to fly the camera to center this character (spec 003,
   * "Character search & focus"). The app layer forwards this to the
   * SceneController (src/app/types.ts); the UI calls it after selecting a
   * search result so the editor opens while the camera flies over. Must be
   * a safe no-op for unknown ids.
   */
  focusCharacter(id: CharacterId): void;
}

export const stubHostActions: UIHostActions = {
  replaceDocument(file) {
    console.warn(
      '[CharacterMap UI] replaceDocument called, but no UIHostActions were wired at mountUI. ' +
        'The app integration layer must pass a UIHostActions implementation.',
      file,
    );
  },
  focusCharacter(id) {
    console.warn(
      '[CharacterMap UI] focusCharacter called, but no UIHostActions were wired at mountUI. ' +
        'The app integration layer must pass a UIHostActions implementation.',
      id,
    );
  },
};
