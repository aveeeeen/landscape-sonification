import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles/sequencer.css';
import { App } from './App.js';

const rootElement = document.getElementById('root');
if (rootElement !== null) {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
