/**
 * Site navigation destinations (spec 007).
 *
 * A single, maintainable list of external locations the in-app nav can send a
 * visitor to (FR-007). Today it holds only the dskrybe.com homepage; the
 * forthcoming CharacterMap project-page link is a one-line append — no change to
 * the `SiteNav` component or this type is needed when it arrives.
 *
 * `href` values are absolute so the link works from any host, including
 * local/standalone use (FR-005).
 */

export interface SiteDestination {
  /** Unique, stable key for React lists and tests (e.g. "home"). */
  id: string;
  /** Visible link text; also the default accessible name. */
  label: string;
  /** Absolute destination URL. */
  href: string;
  /** Overrides the accessible name when the visible label isn't descriptive. */
  ariaLabel?: string;
  /** Optional hover tooltip. */
  title?: string;
}

export const SITE_DESTINATIONS: readonly SiteDestination[] = [
  { id: 'home', label: 'Home', href: 'https://dskrybe.com', ariaLabel: 'Back to dskrybe.com home' },
];
