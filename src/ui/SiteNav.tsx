import type { CharacterMapModel } from '../model';
import { confirmDiscard } from './Toolbar';
import { SITE_DESTINATIONS, type SiteDestination } from './siteDestinations';

/**
 * Always-visible navigation back out to the wider dskrybe.com site (spec 007).
 *
 * Each destination renders as a real `<a href>` — keyboard-operable, focusable,
 * and screen-reader-named by construction (FR-003) — that navigates the current
 * tab (no `target="_blank"`, FR-005 link behaviour). On click it applies the
 * shared unsaved-changes guard (`confirmDiscard`, shared with the Toolbar's
 * New/Open handlers): a dirty map prompts and cancel suppresses navigation; a
 * clean map navigates with no prompt (FR-006).
 *
 * Rendered unconditionally — no `window.location` / origin branching (FR-005) —
 * and it attaches no listeners to the canvas (FR-004).
 */
export function SiteNav(props: {
  /** Read-only; used only for `model.dirty` by the unsaved-changes guard. */
  model: CharacterMapModel;
  /** Defaults to SITE_DESTINATIONS; injectable for tests. */
  destinations?: readonly SiteDestination[];
}) {
  const { model, destinations = SITE_DESTINATIONS } = props;

  return (
    <nav className="cm-site-nav" aria-label="Site">
      {destinations.map((d) => (
        <a
          key={d.id}
          className="cm-btn cm-site-nav-link"
          href={d.href}
          aria-label={d.ariaLabel ?? d.label}
          title={d.title}
          onClick={(e) => {
            if (!confirmDiscard(model)) e.preventDefault();
          }}
        >
          {d.label}
        </a>
      ))}
    </nav>
  );
}
