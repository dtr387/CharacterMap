import { ModelError, type ModelErrorCode } from '../model';

/** Human-readable messages for machine-readable model error codes. */
export function modelErrorMessage(code: ModelErrorCode): string {
  switch (code) {
    case 'name-required':
      return 'A name is required.';
    case 'missing-character':
      return 'That character no longer exists.';
    case 'missing-type':
      return 'That relation type no longer exists.';
    case 'missing-link':
      return 'That link no longer exists.';
    case 'self-link':
      return 'A character cannot be linked to itself.';
    case 'duplicate-link':
      return 'A link of this type already exists between these characters in this direction.';
    case 'type-in-use':
      return 'This relation type is still used by links.';
    case 'invalid-file':
      return 'This file is not a valid CharacterMap file.';
  }
}

export function describeError(error: unknown): string {
  if (error instanceof ModelError) return modelErrorMessage(error.code);
  if (error instanceof Error) return error.message;
  return String(error);
}
