/** Décor de la fenêtre : nuit étoilée, illustration du jeu à droite et halos de lumière. */
export function Background({ dim = false }: { dim?: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_85%_10%,#1d1846_0%,#0b0920_46%,#070614_100%)]" />
      <div
        className="absolute inset-y-0 right-0 w-[80%] bg-cover bg-center opacity-95"
        style={{
          backgroundImage: "url(/brand/hero.webp)",
          maskImage:
            "linear-gradient(to right, transparent 0%, rgba(0,0,0,.5) 22%, black 58%)",
          WebkitMaskImage:
            "linear-gradient(to right, transparent 0%, rgba(0,0,0,.5) 22%, black 58%)",
        }}
      />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(7,6,20,.95)_0%,rgba(7,6,20,.72)_34%,rgba(7,6,20,.2)_62%,rgba(7,6,20,.28)_100%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(7,6,20,.62)_0%,transparent_20%,transparent_58%,rgba(7,6,20,.88)_100%)]" />
      <div className="animate-aurora absolute -left-24 top-1/3 h-80 w-80 rounded-full bg-ember-500/20 blur-[110px]" />
      <div className="absolute -right-10 top-8 h-72 w-72 rounded-full bg-dusk-400/20 blur-[120px]" />
      {dim && <div className="absolute inset-0 bg-night-950/60" />}
    </div>
  );
}
