import { ArrowRight, Loader2, User } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { cn } from "../lib/cn";
import { errorMessage, isTauri } from "../lib/ipc";
import { validatePlayerName } from "../lib/validate";

interface OnboardingProps {
  appVersion: string;
  onSubmit: (name: string) => Promise<void>;
}

/** Premier démarrage : le joueur choisit son pseudo avant d'entrer dans le lanceur. */
export function Onboarding({ appVersion, onSubmit }: OnboardingProps) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const validation = validatePlayerName(name);
    if (validation) {
      setError(validation);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(name);
    } catch (submitError) {
      setError(errorMessage(submitError));
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 flex h-full items-center justify-center p-6">
      <form
        onSubmit={handleSubmit}
        aria-labelledby="onboarding-title"
        className="glass-panel animate-fade-up w-full max-w-[460px] rounded-[28px] border border-white/10 p-8 shadow-[0_40px_90px_-40px_rgba(0,0,0,0.9)]"
      >
        <div className="flex items-center gap-3.5">
          <img
            src="/brand/icon.png"
            alt=""
            className="h-14 w-14 rounded-2xl shadow-[0_14px_36px_-10px_rgba(249,168,58,0.6)] ring-1 ring-white/15"
          />
          <div>
            <div className="font-display text-[22px] font-bold tracking-tight text-white">
              Astralith <span className="text-ember-300">Launcher</span>
            </div>
            <div className="mt-1 text-[10.5px] font-medium uppercase tracking-[0.22em] text-white/45">
              Bienvenue, veilleur de l'aube
            </div>
          </div>
        </div>

        <h1
          id="onboarding-title"
          className="font-display mt-7 text-[26px] font-bold leading-tight tracking-tight text-white"
        >
          Choisis ton pseudo
        </h1>
        <p className="mt-2 text-[14px] leading-relaxed text-white/60">
          Ton pseudo est enregistré sur cet ordinateur. Le launcher le transmet
          au jeu à chaque lancement.
        </p>

        <label
          htmlFor="pseudo"
          className="mt-6 block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50"
        >
          Pseudo
        </label>
        <div className="relative mt-2">
          <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35" />
          <input
            id="pseudo"
            ref={inputRef}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError(null);
            }}
            maxLength={16}
            autoComplete="off"
            spellCheck={false}
            placeholder="Ex. : Aurore_7"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "pseudo-erreur" : "pseudo-aide"}
            className={cn(
              "h-12 w-full rounded-xl border bg-night-950/70 pl-10 pr-3.5 text-[15px] font-medium text-white placeholder:text-white/25 outline-none transition focus:border-ember-400/80 focus:ring-2 focus:ring-ember-400/25",
              error ? "border-red-400/60" : "border-white/10",
            )}
          />
        </div>
        {error ? (
          <p
            id="pseudo-erreur"
            role="alert"
            className="mt-2 text-[12.5px] font-medium text-red-300"
          >
            {error}
          </p>
        ) : (
          <p id="pseudo-aide" className="mt-2 text-[12px] text-white/40">
            3 à 16 lettres, chiffres, tirets ou tirets bas.
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="group font-display mt-6 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-ember-300 via-ember-400 to-ember-500 text-[15px] font-bold text-night-950 shadow-[0_18px_40px_-14px_rgba(241,143,34,0.65)] transition hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-200 focus-visible:ring-offset-2 focus-visible:ring-offset-night-900 disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <>
              Valider et entrer
              <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
            </>
          )}
        </button>

        <div className="mt-5 flex items-center justify-between text-[11px] text-white/35">
          <span>Astralith Launcher v{appVersion}</span>
          {!isTauri && <span>Aperçu navigateur</span>}
        </div>
      </form>
    </div>
  );
}
