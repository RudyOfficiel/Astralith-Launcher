/** En-tête de marque : icône, nom du lanceur et signature du jeu. */
export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <img
        src="/brand/icon.png"
        alt=""
        className="h-11 w-11 rounded-2xl shadow-[0_10px_30px_-8px_rgba(249,168,58,0.55)] ring-1 ring-white/15"
      />
      <div className="leading-none">
        <div className="font-display text-[19px] font-bold tracking-tight text-white">
          Astralith <span className="font-semibold text-ember-300">Launcher</span>
        </div>
        <div className="mt-1.5 text-[10.5px] font-medium uppercase tracking-[0.22em] text-white/45">
          Exploration · Survie · Construction
        </div>
      </div>
    </div>
  );
}
