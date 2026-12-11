/**
 * @file Application entry point for Nooshinpaz (نوشین‌پز).
 *
 * Mounts the React root and registers the offline-first Service Worker using
 * relative `./sw.js` and `{ scope: './' }` so the PWA works reliably both at
 * root URLs and on GitHub Pages project subpaths (e.g., `/mycookland/`).
 */

import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Register lightweight relative-path Service Worker for offline PWA & GitHub Pages support
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .catch(() => {
        // Silently ignore SW registration failure in restricted environments
      });
  });
}
