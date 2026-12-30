import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from '@/app/App';
import { connectDesktopSession, isDesktop } from '@/app/desktopSession';
import { reportError, watchErrors } from '@/app/errorLog';
import { startBlueprints } from '@/state/blueprintStore';
import { startCaptures } from '@/state/captureActions';
import { startLabs } from '@/state/labStore';
import '@/app/styles.css';
import '@/ui/build/build.css';
import '@/ui/build/nav.css';

watchErrors();
connectDesktopSession();
void startLabs(isDesktop);
void startBlueprints(isDesktop);
startCaptures(isDesktop);

createRoot(document.getElementById('root')!, {
  // React se queda con los errores que recoge ErrorBoundary: hay que apuntarlos aquí.
  onCaughtError: (error, { componentStack }) => {
    console.error(error);
    reportError('Interfaz', error, componentStack);
  },
}).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
