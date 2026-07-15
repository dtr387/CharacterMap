/**
 * Save/Open helpers for the toolbar. Deep schema validation is the model
 * factory's job (loadMap, model branch); the UI performs a structural
 * pre-check so obviously wrong files are rejected with a clear message even
 * before the host's replaceDocument gets a chance to throw.
 */

import type { CharacterMapModel, MapFile, MapFileV1 } from '../model';

export const SAVE_FILE_NAME = 'map.charactermap.json';

export type ParseResult = { ok: true; file: MapFile | MapFileV1 } | { ok: false; error: string };

export function parseMapFile(text: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' };
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, error: 'That file is not a CharacterMap file.' };
  }
  const record = data as Record<string, unknown>;
  // Version 2 is current; version 1 is migrated by loadMap.
  if (record.version !== 1 && record.version !== 2) {
    return { ok: false, error: 'Unsupported or missing file version.' };
  }
  if (
    !Array.isArray(record.characters) ||
    !Array.isArray(record.relationTypes) ||
    !Array.isArray(record.links) ||
    typeof record.camera !== 'object' ||
    record.camera === null
  ) {
    return { ok: false, error: 'That file is missing required CharacterMap data.' };
  }
  return { ok: true, file: data as MapFile | MapFileV1 };
}

/** model.toFile() → JSON → browser download, then markSaved(). */
export function saveMapToDownload(model: CharacterMapModel): void {
  const json = JSON.stringify(model.toFile(), null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = SAVE_FILE_NAME;
  anchor.click();
  URL.revokeObjectURL(url);
  model.markSaved();
}
