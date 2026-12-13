/** Łapie błędy renderowania, żeby wyjątek nie „wywalił” całej aplikacji. */
import { Component, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('[FachApp] Błąd widoku:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="mx-auto max-w-md p-6 text-center" role="alert">
          <h1 className="mb-2 text-2xl font-bold">Ups, coś poszło nie tak</h1>
          <p className="mb-6 text-slate-800">Twoje dane są bezpieczne – zapisane w telefonie. Wróć do listy zleceń i spróbuj ponownie.</p>
          <button
            className="btn-primary w-full"
            onClick={() => {
              this.setState({ error: null });
              window.location.hash = '/zlecenia';
            }}
          >
            Wróć do zleceń
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
