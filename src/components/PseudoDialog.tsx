import { Loader2, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { cn } from "../lib/cn";
import { errorMessage } from "../lib/ipc";
import { validatePlayerName } from "../lib/validate";

interface PseudoDialogProps {
  currentName: string;
  onClose: () => void;
  onSave: (name: string) => Promise<void>;
}

/** Fenêtre de modification du pseudo. */
export function PseudoDialog({ currentName, onClose, onSave }: PseudoDialogProps) {
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const validation = validatePlayerName(name);
    if (validation) {
      setError(validation);
      return;
    }
    if (name.trim() === currentName) {
      onClose();
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(name);
    } catch (saveError) {
      setError(errorMessage(saveError));
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-night-950/70 p-6 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pseudo-dialog-title"
        className="glass-panel animate-fade-up w-full max-w-[400px] rounded-3xl border border-white/10 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id="pseudo-dialog-title"
              className="font-display text-lg font-bold text-white"
            >
              Changer de pseudo
            </h2>
            <p className="mt-1 text-[13px] text-white/55">
              Il sera utilisé au prochain lancement du jeu.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <label
          htmlFor="pseudo-edit"
          className="mt-5 block text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50"
        >
          Pseudo
        </label>
        <input
          id="pseudo-edit"
          ref={inputRef}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            if (error) setError(null);
          }}
          maxLength={16}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          className={cn(
            "mt-2 h-11 w-full rounded-xl border bg-night-950/70 px-3.5 text-[15px] font-medium text-white placeholder:text-white/25 outline-none transition focus:border-ember-400/80 focus:ring-2 focus:ring-ember-400/25",
            error ? "border-red-400/60" : "border-white/10",
          )}
        />
        {error && (
          <p role="alert" className="mt-2 text-[12.5px] font-medium text-red-300">
            {error}
          </p>
        )}

        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl border border-white/10 px-4 text-[13.5px] font-medium text-white/75 transition hover:bg-white/[0.06] hover:text-white"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={saving}
            className="font-display flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-ember-300 to-ember-500 px-5 text-[13.5px] font-bold text-night-950 transition hover:brightness-110 disabled:opacity-60"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Enregistrer
          </button>
        </div>
      </form>
    </div>
  );
}
