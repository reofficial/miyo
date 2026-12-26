import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/fraunces/wght.css';
import '@fontsource-variable/fraunces/wght-italic.css';
import './fonts.css';
import './base.css';
import './controls.css';
import './shell.css';
import './welcome.css';
import './flows.css';
import './reader.css';
import './sensei.css';
import './hovercard.css';
import './modals.css';
import './study.css';
import './voice.css';
import './themes.css';
import App from './App';
import { applyTheme, loadPrefs } from './lib/storage';
import { installSmoothWheel } from './lib/smoothScroll';

// Apply the saved theme before the first paint so a dark-theme user never
// gets a flash of the default cream palette.
applyTheme(loadPrefs().theme);

// Eased wheel scrolling app-wide (lib/smoothScroll.ts). Installed once, before
// React mounts, so it owns wheel input ahead of component listeners; ReaderView
// opts its hover cards out and keeps handling that scope itself.
installSmoothWheel();

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
