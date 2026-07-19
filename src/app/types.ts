/**
 * Seams between the three layers, owned by the integration layer (src/app +
 * src/main.tsx). Scene and UI depend on these types and on src/model — never
 * on each other.
 */

import type { CharacterId, CharacterMapModel, LinkId, Vec3 } from '../model';

/**
 * View-state selection (not part of the saved document). A paired view: a
 * character may carry an optional `relationId` so one of its relations shows
 * side-by-side (spec 006), deliberately reversing spec-001's "node or link,
 * never both" rule. Absent `relationId` ⇒ pre-006 single-window behavior. A
 * link is only ever shown alone — choosing a character to "show beside" a
 * relation makes that character the primary (a `character` selection with
 * `relationId`), so there is no link-with-companion state. The `relationId` is
 * validated on read; a stale one renders as no companion.
 */
export type Selection =
  | { kind: 'none' }
  | { kind: 'character'; id: CharacterId; relationId?: LinkId }
  | { kind: 'link'; id: LinkId };

export interface SelectionStore {
  readonly current: Selection;
  set(selection: Selection): void;
  /** Returns an unsubscribe function. */
  subscribe(listener: (selection: Selection) => void): () => void;
}

/**
 * Cross-layer flows the scene cannot complete alone. Pure data changes
 * (moving a node, camera changes) go straight to the model; these two need
 * UI involvement, so the scene emits them as intents.
 */
export interface SceneActions {
  /** Double-click on empty space: UI prompts for a name, then adds the character. */
  requestCreateCharacter(position: Vec3): void;
  /** Handle-drag released on another node: app creates the link with spec defaults and selects it. */
  requestCreateLink(sourceId: CharacterId, targetId: CharacterId): void;
}

/**
 * Imperative handle the scene returns so other layers can drive the camera
 * (spec 003, "Character search & focus"). Resolves spec 001 integration's
 * deferred "programmatic camera moves" question: the scene still ignores raw
 * 'camera-changed' model events; programmatic moves arrive through this
 * controller instead.
 */
export interface SceneController {
  /**
   * Fly the camera smoothly (~0.5s, eased) so the character's star ends up
   * centered at a comfortable reading distance, keeping the current view
   * direction. A user orbit/drag during the flight cancels it; on flight end
   * the final camera state persists via model.setCamera. Unknown ids are a
   * safe no-op.
   */
  focusCharacter(id: CharacterId): void;
}

/**
 * Contract implemented by src/scene (feat/scene).
 * Mounts the Three.js canvas into `container`, renders the model, keeps the
 * scene in sync via model.subscribe, highlights the current selection, and
 * reports clicks by calling selection.set. Returns the camera controller
 * plus a dispose function.
 */
export type MountScene = (
  container: HTMLElement,
  model: CharacterMapModel,
  selection: SelectionStore,
  actions: SceneActions,
) => { controller: SceneController; dispose: () => void };

/** Imperative handle the UI returns so other layers can trigger UI flows. */
export interface UIController {
  /**
   * Open the new-character name prompt for the given position; on confirm
   * adds the character to the model and selects it, on cancel does nothing
   * (the node is never created — spec, Interactions).
   */
  promptCreateCharacter(position: Vec3): void;
  /**
   * Surface an error to the user via the App's banner (spec 006). Lets the
   * app layer report a cross-layer intent failure — e.g. a scene handle-drag
   * between two characters who already share every relation type — through the
   * existing UI seam instead of a blocking window.alert.
   */
  showError(message: string): void;
}

/**
 * Contract implemented by src/ui (feat/ui).
 * Mounts the React toolbar + side panel into `container`; the side panel
 * follows `selection`. Owns New/Open/Save flows including unsaved-changes
 * warnings. Returns the controller plus a dispose function.
 *
 * Extension: the concrete mountUI accepts an optional 4th argument,
 * `UIHostActions` (src/ui/hostActions.ts) — the host hook that swaps in a
 * whole new document for New/Open, since the model instance here is fixed
 * at mount. The app entry (src/main.tsx) wires it by disposing and
 * remounting both layers around the replacement.
 */
export type MountUI = (
  container: HTMLElement,
  model: CharacterMapModel,
  selection: SelectionStore,
) => { controller: UIController; dispose: () => void };
