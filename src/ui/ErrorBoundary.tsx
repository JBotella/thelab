import { Component, type ReactNode } from 'react';

interface State {
  error: unknown;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <main className="start">
        <div className="start__content" role="alert">
          <h1 className="start__title">THE LAB</h1>
          <p className="start__motto">
            No se ha podido abrir el laboratorio. Comprueba que el navegador tiene activada la
            aceleración por hardware (WebGL 2) y recarga la página.
          </p>
          <p className="start__notice">{error instanceof Error ? error.message : String(error)}</p>
        </div>
      </main>
    );
  }
}
