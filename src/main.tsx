import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { connectDesktopSession, isDesktop } from '@/app/desktopSession';
import { startBlueprints } from '@/state/blueprintStore';
import { startLabs } from '@/state/labStore';
import '@/app/styles.css';
import '@/ui/build/build.css';

connectDesktopSession();
void startLabs(isDesktop);
void startBlueprints(isDesktop);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
