import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import { App } from './App';
import { installDemoApi } from './lib/demoApi';

if (import.meta.env.VITE_DEMO_MODE === 'true') {
  installDemoApi();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
