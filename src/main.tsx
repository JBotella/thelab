import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { connectDesktopSession } from '@/app/desktopSession';
import '@/app/styles.css';
import '@/ui/build/build.css';

connectDesktopSession();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
