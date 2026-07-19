/**
 * Shared link-with-defaults creation (spec 006, contracts §3).
 *
 * Both the scene handle-drag path (src/main.tsx) and the panel "Add relation"
 * path (src/ui/CharacterEditor.tsx) create a relation with the same drag
 * defaults — two-way, DEFAULT_LINK_TYPE_ID, empty summaries — falling back to
 * the first relation type still free for the pair when the default is taken.
 * Behavior matches the original scene-drag `createLinkWithDefaults`
 * (spec 001), minus the `window.alert`: the exhausted-pair case is returned
 * as data so each caller can surface it in its own UI (inline panel message /
 * App banner) rather than a blocking dialog. Selection is left to the caller.
 */

import { DEFAULT_LINK_TYPE_ID, type CharacterId, type CharacterMapModel, type Link } from '../model';

export type CreateRelationResult =
  | { ok: true; link: Link }
  | { ok: false; reason: 'exhausted' };

/** User-facing message for the exhausted-pair case (every relation type used). */
export const EXHAUSTED_PAIR_MESSAGE =
  'These two characters already have a link of every relation type.';

export function createRelationWithDefaults(
  model: CharacterMapModel,
  sourceId: CharacterId,
  targetId: CharacterId,
): CreateRelationResult {
  const candidates = [
    ...new Set([DEFAULT_LINK_TYPE_ID, ...model.relationTypes.map((type) => type.id)]),
  ].filter((typeId) => model.getRelationType(typeId) !== undefined);
  for (const typeId of candidates) {
    if (model.checkLink(sourceId, targetId, typeId, false) !== null) continue;
    const link = model.addLink({ sourceId, targetId, typeId, directed: false });
    return { ok: true, link };
  }
  return { ok: false, reason: 'exhausted' };
}

/**
 * True when the pair already shares every relation type — i.e.
 * createRelationWithDefaults would return `{ ok:false, reason:'exhausted' }`.
 * Used by RelationChooser to exclude fully-linked candidates without mutating.
 */
export function isPairExhausted(
  model: CharacterMapModel,
  sourceId: CharacterId,
  targetId: CharacterId,
): boolean {
  return model.relationTypes.every(
    (type) => model.checkLink(sourceId, targetId, type.id, false) !== null,
  );
}
