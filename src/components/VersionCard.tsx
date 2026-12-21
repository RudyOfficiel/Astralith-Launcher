import { CheckCircle2, Sparkles } from "lucide-react";

import { cn } from "../lib/cn";
import { formatBytes, formatDate, shortCommit } from "../lib/format";
import type { ReleaseInfo } from "../types";

interface VersionCardProps {
  release: ReleaseInfo;
  selected: boolean;
  installed: boolean;
  disabled?: boolean;
  index: number;
  onSelect: () => void;
}

/** Carte cliquable d'une version publiée sur GitHub. */
export function VersionCard({
  release,
  selected,
  installed,
  disabled = false,
  index,
  onSelect,
}: VersionCardProps) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      data-testid={`release-${release.tag}`}
      style={{ animationDelay: `${Math.min(index, 6) * 45}ms` }}
      className={cn(
        "animate-fade-up group relative w-full overflow-hidden rounded-2xl border px-4 py-3.5 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/70 disabled:cursor-default",
        selected
          ? "border-ember-400/70 bg-gradient-to-r from-ember-400/[0.16] via-night-800/85 to-night-850/70 shadow-[0_18px_40px_-24px_rgba(249,168,58,0.6)]"
          : "border-white/[0.07] bg-night-900/45 backdrop-blur-sm hover:border-white/15 hover:bg-night-800/55",
        disabled && !selected && "opacity-55",
      )}
    >
      {selected && (
        <span className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-ember-300 to-ember-600" />
      )}
      <div className="flex items-center gap-3.5">
        <span
          className={cn(
            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition",
            selected
              ? "border-ember-400 bg-ember-400/20"
              : "border-white/20 group-hover:border-white/35",
          )}
        >
          {selected && (
            <span className="h-2.5 w-2.5 rounded-full bg-ember-300 shadow-[0_0_10px_rgba(249,168,58,0.9)]" />
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-display text-[15px] font-bold tracking-tight text-white">
              {release.tag}
            </span>
            {release.latest && (
              <span className="inline-flex items-center gap-1 rounded-full border border-ember-400/35 bg-ember-400/15 px-2 py-0.5 text-[10.5px] font-semibold text-ember-200">
                <Sparkles className="h-3 w-3" />
                Dernière version
              </span>
            )}
            {release.prerelease && (
              <span className="inline-flex items-center rounded-full border border-dusk-400/35 bg-dusk-400/15 px-2 py-0.5 text-[10.5px] font-semibold text-dusk-300">
                Pré-version
              </span>
            )}
            {installed && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Installée
              </span>
            )}
          </span>
          <span className="mt-1.5 flex items-center gap-1.5 text-[12px] text-white/45">
            <span className="shrink-0">{formatDate(release.publishedAt)}</span>
            {release.commit && (
              <>
                <span className="shrink-0 text-white/20">·</span>
                <span
                  className="shrink-0 font-mono text-[11.5px] text-white/50"
                  title={`Commit ${release.commit}`}
                >
                  commit {shortCommit(release.commit)}
                </span>
              </>
            )}
            {release.title && release.title !== release.tag && (
              <>
                <span className="text-white/20">·</span>
                <span className="truncate">{release.title}</span>
              </>
            )}
          </span>
        </span>

        <span className="shrink-0 text-right">
          {release.asset ? (
            <>
              <span className="font-display block text-[13.5px] font-semibold text-white/85">
                {formatBytes(release.asset.size)}
              </span>
              <span className="mt-0.5 block text-[11px] text-white/40">
                Windows 64 bits
              </span>
            </>
          ) : (
            <span className="text-[11px] text-white/40">Indisponible</span>
          )}
        </span>
      </div>
    </button>
  );
}
