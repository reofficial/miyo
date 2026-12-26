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
import App from './App';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
