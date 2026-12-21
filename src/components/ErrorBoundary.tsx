import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Dernier rempart : affiche un message lisible au lieu d'une fenêtre vide. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("Erreur d'interface :", error, info);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex h-full items-center justify-center bg-night-900 p-6 text-center text-white">
        <div className="glass-panel max-w-md rounded-3xl border border-white/10 p-7">
          <h1 className="font-display text-xl font-bold">
            Un problème est survenu
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/60">
            L'interface du lanceur s'est arrêtée. Recharge la fenêtre pour
            continuer.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-display mt-5 h-11 rounded-xl bg-ember-400 px-5 text-sm font-bold text-night-950 transition hover:brightness-110"
          >
            Recharger
          </button>
        </div>
      </div>
    );
  }
}
