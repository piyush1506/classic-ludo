import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/ludo.css';
import App from './App';

// Android WebView waits ~100ms before applying CSS :active on touch unless the
// page has a touchstart listener. One passive listener makes press feedback
// appear on touch-down, which is what makes native apps feel instant.
if (typeof document !== 'undefined') {
  document.addEventListener('touchstart', () => {}, { passive: true, capture: true });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
