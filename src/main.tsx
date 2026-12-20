import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

function showStartupError(reason: unknown) {
  const root = document.getElementById('root');
  if (!root) return;
  const message = reason instanceof Error ? reason.message : String(reason);
  root.innerHTML = '';
  const panel = document.createElement('main');
  panel.style.cssText = 'min-height:100vh;display:grid;place-items:center;padding:32px;background:#090d1b;color:#e5e7eb;font:14px/1.6 system-ui,sans-serif';
  const card = document.createElement('section');
  card.style.cssText = 'max-width:680px;width:100%;padding:28px;border:1px solid #334155;border-radius:18px;background:#111827';
  const heading = document.createElement('h1');
  heading.textContent = 'Koda Studio could not start';
  heading.style.cssText = 'font-size:22px;font-weight:700;margin:0 0 12px';
  const detail = document.createElement('pre');
  detail.textContent = message;
  detail.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;color:#fca5a5;margin:0 0 18px';
  const retry = document.createElement('button');
  retry.textContent = 'Reload website';
  retry.style.cssText = 'padding:10px 16px;border:0;border-radius:9px;background:#4f46e5;color:white;font-weight:600;cursor:pointer';
  retry.onclick = () => location.reload();
  card.append(heading, detail, retry);
  panel.append(card);
  root.append(panel);
}

window.addEventListener('error', (event) => showStartupError(event.error || event.message));
window.addEventListener('unhandledrejection', (event) => showStartupError(event.reason));

try {
  const element = document.getElementById('root');
  if (!element) throw new Error('Missing #root element in index.html');
  createRoot(element).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
} catch (error) {
  showStartupError(error);
}
