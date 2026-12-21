import { CloudOff, RefreshCw } from "lucide-react";

import { cn } from "../lib/cn";
import type { ReleaseInfo } from "../types";
import { VersionCard } from "./VersionCard";

interface VersionListProps {
  releases: ReleaseInfo[];
  selectedTag: string | null;
  installedTags: Set<string>;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  disabled: boolean;
  onSelect: (tag: string) => void;
  onRefresh: () => void;
}

/** Colonne de gauche : la liste des versions publiées sur GitHub. */
export function VersionList({
  releases,
  selectedTag,
  installedTags,
  loading,
  refreshing,
  error,
  disabled,
  onSelect,
  onRefresh,
}: VersionListProps) {
  const subtitle = loading
    ? "Lecture des versions publiées sur GitHub…"
    : error
      ? "Liste indisponible pour le moment."
      : releases.length === 0
        ? "Aucune version publiée pour le moment."
        : `${releases.length} version${releases.length > 1 ? "s" : ""} publiée${releases.length > 1 ? "s" : ""} sur GitHub`;

  return (
    <section className="flex min-h-0 flex-col" aria-labelledby="versions-title">
      <div className="mb-3.5 flex items-end justify-between gap-3">
        <div>
          <h2
            id="versions-title"
            className="font-display text-shadow-hero text-[19px] font-bold tracking-tight text-white"
          >
            Choisis ta version
          </h2>
          <p className="mt-1 text-[12.5px] text-white/50">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading || refreshing || disabled}
          title="Actualiser la liste des versions"
          aria-label="Actualiser la liste des versions"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-night-900/55 text-white/60 backdrop-blur-md transition hover:border-ember-400/50 hover:text-ember-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/70 disabled:opacity-50"
        >
          <RefreshCw
            className={cn("h-4 w-4", (loading || refreshing) && "animate-spin")}
          />
        </button>
      </div>

      <div className="scroll-slim -mr-1.5 min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1.5 pb-1">
        {loading && releases.length === 0 && (
          <div className="space-y-2.5" aria-hidden>
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="h-[74px] animate-pulse rounded-2xl border border-white/[0.06] bg-night-900/40"
                style={{ animationDelay: `${index * 140}ms` }}
              />
            ))}
          </div>
        )}

        {!loading && error && releases.length === 0 && (
          <div
            role="alert"
            className="rounded-2xl border border-red-400/25 bg-red-500/[0.08] p-4 text-[13px] text-red-100"
          >
            <div className="flex items-start gap-2.5">
              <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-red-300" />
              <div>
                <p className="font-medium leading-relaxed">{error}</p>
                <button
                  type="button"
                  onClick={onRefresh}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-1.5 text-[12.5px] font-medium text-white transition hover:bg-white/10"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Réessayer
                </button>
              </div>
            </div>
          </div>
        )}

        {!loading && !error && releases.length === 0 && (
          <div className="rounded-2xl border border-white/10 bg-night-900/50 p-5 text-center text-[13px] text-white/60">
            Aucune version d'Astralith n'est publiée sur GitHub pour le moment.
            Reviens plus tard.
          </div>
        )}

        {error && releases.length > 0 && (
          <div
            role="alert"
            className="mb-1 rounded-xl border border-amber-400/25 bg-amber-400/[0.08] px-3.5 py-2.5 text-[12.5px] text-amber-100"
          >
            {error}
          </div>
        )}

        {releases.map((release, index) => (
          <VersionCard
            key={release.tag}
            release={release}
            selected={release.tag === selectedTag}
            installed={installedTags.has(release.tag)}
            disabled={disabled}
            index={index}
            onSelect={() => onSelect(release.tag)}
          />
        ))}
      </div>
    </section>
  );
}
