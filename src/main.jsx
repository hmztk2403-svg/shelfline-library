import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { createPreviewBridge } from './preview.js';
import './styles.css';

if (import.meta.env.DEV && !window.shelfline) window.shelfline = createPreviewBridge();

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
