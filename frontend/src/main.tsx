import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/globals.css';
import App from './App';
import { DEFAULT_SYMBOLS, ensureBars } from './lib/realLifeEngine';

const container = document.getElementById('root')!;
container.innerHTML = '<p style="font:14px Inter,sans-serif;color:#64748B;text-align:center;padding-top:40vh">Loading market prices…</p>';

// Load real prices first so no screen flashes sample numbers. ensureBars never throws and gives up after 12 seconds.
ensureBars(...DEFAULT_SYMBOLS).then(() => {
  container.innerHTML = '';
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
