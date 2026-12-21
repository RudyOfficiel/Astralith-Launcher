import {
  CalendarDays,
  Download,
  GitCommitHorizontal,
  HardDrive,
  Loader2,
  Monitor,
  Play,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";

import { formatBytes, formatDate, shortCommit } from "../lib/format";
import type { DownloadState, ReleaseInfo } from "../types";
import { ReleaseNotes } from "./ReleaseNotes";

interface DetailsPanelProps {
  release: ReleaseInfo | null;
  installed: boolean;
  download: DownloadState | null;
  launching: boolean;
  actionError: string | null;
  loading: boolean;
  listError: string | null;
  onPrimary: () => void;
  onCancel: () => void;
  onRetry: () => void;
}

/** Colonne de droite : détail de la version choisie et bouton principal. */
export function DetailsPanel({
  release,
  installed,
  download,
  launching,
  actionError,
  loading,
  listError,
  onPrimary,
  onCancel,
  onRetry,
}: DetailsPanelProps) {
  if (!release) {
    return (
      <section className="glass-panel flex min-h-0 flex-col items-center justify-center rounded-3xl border border-white/10 p-6 text-center shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)]">
        {loading ? (
          <>
            <Loader2 className="h-6 w-6 animate-spin text-ember-300" />
            <p className="mt-3 text-[13.5px] text-white/60">
              Chargement des versions d'Astralith…
            </p>
          </>
        ) : (
          <>
            <TriangleAlert className="h-6 w-6 text-amber-300" />
            <p className="font-display mt-3 text-[15px] font-semibold text-white">
              Impossible d'afficher les versions
            </p>
            <p className="mt-1.5 max-w-xs text-[13px] leading-relaxed text-white/55">
              {listError ?? "Aucune version n'est disponible pour le moment."}
            </p>
            <button
              type="button"
              onClick={onRetry}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2 text-[13px] font-medium text-white transition hover:bg-white/10"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Réessayer
            </button>
          </>
        )}
      </section>
    );
  }

  return (
    <section
      key={release.tag}
      aria-label={`Détails de la version ${release.tag}`}
      className="glass-panel animate-fade-up flex min-h-0 flex-col rounded-3xl border border-white/10 p-5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.9)]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-display rounded-lg bg-ember-400/15 px-2.5 py-1 text-[12px] font-bold tracking-wide text-ember-200 ring-1 ring-ember-400/30">
          {release.tag}
        </span>
        {release.latest && (
          <span className="rounded-full border border-ember-400/35 bg-ember-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-ember-200">
            Dernière version
          </span>
        )}
        {release.prerelease && (
          <span className="rounded-full border border-dusk-400/35 bg-dusk-400/15 px-2.5 py-0.5 text-[11px] font-semibold text-dusk-300">
            Pré-version
          </span>
        )}
        {installed && (
          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
            Installée
          </span>
        )}
      </div>

      <h3 className="font-display mt-3 text-[22px] font-bold leading-tight tracking-tight text-white">
        {release.title}
      </h3>

      <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12.5px] text-white/50">
        <span className="inline-flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-white/35" />
          {formatDate(release.publishedAt)}
        </span>
        {release.commit && (
          <span
            className="inline-flex items-center gap-1.5"
            title={`Commit ${release.commit}`}
          >
            <GitCommitHorizontal className="h-3.5 w-3.5 text-white/35" />
            <span className="font-mono text-[12px]">
              commit {shortCommit(release.commit)}
            </span>
          </span>
        )}
        {release.asset && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <Monitor className="h-3.5 w-3.5 text-white/35" />
              Windows 64 bits
            </span>
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-white/35" />
              {formatBytes(release.asset.size)}
            </span>
          </>
        )}
      </div>

      <div className="my-4 h-px bg-gradient-to-r from-white/10 via-white/[0.06] to-transparent" />

      <div className="scroll-slim -mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
        <h4 className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white/40">
          Notes de version
        </h4>
        <ReleaseNotes notes={release.notes} />
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-3.5 flex items-start gap-2.5 rounded-xl border border-red-400/30 bg-red-500/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-red-100"
        >
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="mt-4 shrink-0">
        {download ? (
          <div className="rounded-2xl border border-ember-400/25 bg-night-950/60 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="font-display flex items-center gap-2 text-[13.5px] font-semibold text-white">
                <Loader2 className="h-4 w-4 animate-spin text-ember-300" />
                Téléchargement de {download.tag}…
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-ember-200">
                {Math.round(download.percent)} %
              </span>
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(download.percent)}
              aria-label={`Téléchargement de la version ${download.tag}`}
              className="relative mt-3 h-2 overflow-hidden rounded-full bg-white/10"
            >
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-ember-300 to-ember-500 transition-[width] duration-200"
                style={{ width: `${Math.max(download.percent, 2)}%` }}
              >
                <span className="animate-shimmer absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
              </div>
            </div>
            <div className="mt-2.5 flex items-center justify-between text-[12px] text-white/50">
              <span className="tabular-nums">
                {formatBytes(download.downloaded)} / {formatBytes(download.total)}
              </span>
              <button
                type="button"
                onClick={onCancel}
                disabled={download.cancelling}
                className="rounded-lg px-2.5 py-1 text-[12px] font-medium text-white/65 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
              >
                {download.cancelling ? "Annulation…" : "Annuler"}
              </button>
            </div>
          </div>
        ) : !release.asset ? (
          <button
            type="button"
            disabled
            className="font-display flex h-13 w-full items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.05] text-[14.5px] font-semibold text-white/45"
          >
            Indisponible sur Windows
          </button>
        ) : installed ? (
          <button
            type="button"
            onClick={onPrimary}
            disabled={launching}
            data-testid="primary-action"
            className="group font-display relative flex h-13 w-full items-center justify-between overflow-hidden rounded-2xl bg-gradient-to-r from-ember-300 via-ember-400 to-ember-500 px-5 text-[15px] font-bold text-night-950 shadow-[0_18px_40px_-14px_rgba(241,143,34,0.65)] transition hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-200 focus-visible:ring-offset-2 focus-visible:ring-offset-night-900 disabled:opacity-70"
          >
            <span className="flex items-center gap-2.5">
              {launching ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" />
              ) : (
                <Play className="h-[18px] w-[18px] fill-night-950" />
              )}
              {launching ? "Lancement…" : "Jouer"}
            </span>
            <span className="text-[12px] font-semibold text-night-950/60">
              {release.tag}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPrimary}
            data-testid="primary-action"
            className="group font-display relative flex h-13 w-full items-center justify-between overflow-hidden rounded-2xl bg-gradient-to-r from-ember-300 via-ember-400 to-ember-500 px-5 text-[15px] font-bold text-night-950 shadow-[0_18px_40px_-14px_rgba(241,143,34,0.65)] transition hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-200 focus-visible:ring-offset-2 focus-visible:ring-offset-night-900"
          >
            <span className="flex items-center gap-2.5">
              <Download className="h-[18px] w-[18px]" />
              Télécharger et jouer
            </span>
            <span className="text-[12px] font-semibold text-night-950/60">
              {formatBytes(release.asset.size)}
            </span>
          </button>
        )}
      </div>
    </section>
  );
}
