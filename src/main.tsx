import { createRoot } from 'react-dom/client';

// Placeholder entry point. The integration task (Wave 2) replaces this with
// real wiring: createEmptyMap() + createSelectionStore() + mountScene + mountUI.
const root = document.getElementById('root');
if (root) {
  createRoot(root).render(<p style={{ fontFamily: 'sans-serif' }}>CharacterMap — under construction</p>);
}
