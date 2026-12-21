import { Loader2, Pencil, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Background } from "./components/Background";
import { Brand } from "./components/Brand";
import { DetailsPanel } from "./components/DetailsPanel";
import { Onboarding } from "./components/Onboarding";
import { PseudoDialog } from "./components/PseudoDialog";
import { Toasts, type Toast } from "./components/Toasts";
import { VersionList } from "./components/VersionList";
import { errorMessage, ipc, isTauri } from "./lib/ipc";
import type {
  Bootstrap,
  DownloadState,
  InstalledVersion,
  ReleaseInfo,
  Settings,
} from "./types";

/** Délai entre deux vérifications automatiques des nouvelles versions du jeu : une heure. */
const RELEASES_CHECK_INTERVAL_MS = 60 * 60 * 1000;

type ReleasesLoadMode = "initial" | "manual" | "auto";

export default function App() {
  const [boot, setBoot] = useState<Bootstrap | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [releases, setReleases] = useState<ReleaseInfo[]>([]);
  const [releasesLoading, setReleasesLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [releasesError, setReleasesError] = useState<string | null>(null);
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [installed, setInstalled] = useState<InstalledVersion[]>([]);
  const [download, setDownload] = useState<DownloadState | null>(null);
  const [launchingTag, setLaunchingTag] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingPseudo, setEditingPseudo] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const pushToast = useCallback(
    (message: string, tone: Toast["tone"] = "success") => {
      const id = ++toastId.current;
      setToasts((current) => [...current.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
      }, 5600);
    },
    [],
  );

  // --- Démarrage : réglages et versions installées ---
  const loadBootstrap = useCallback(() => {
    setBootError(null);
    ipc
      .bootstrap()
      .then((data) => {
        setBoot(data);
        setSettings(data.settings);
        setInstalled(data.installed);
      })
      .catch((error) => setBootError(errorMessage(error)));
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // --- Liste des versions publiées sur GitHub ---
  const releasesRef = useRef<ReleaseInfo[]>([]);

  /** Applique une nouvelle liste et signale les versions qui viennent d'apparaître. */
  const applyReleases = useCallback(
    (list: ReleaseInfo[], announce: boolean) => {
      const previous = releasesRef.current;
      releasesRef.current = list;
      setReleases(list);
      setReleasesError(null);
      setReleasesLoading(false);
      setRefreshing(false);
      if (!announce || previous.length === 0) return;
      const known = new Set(previous.map((release) => release.tag));
      const fresh = list.filter((release) => !known.has(release.tag));
      if (fresh.length === 0) return;
      const names = fresh.map((release) => release.tag).join(", ");
      pushToast(
        fresh.length === 1
          ? `Nouvelle version du jeu : ${names}.`
          : `Nouvelles versions du jeu : ${names}.`,
      );
    },
    [pushToast],
  );

  const loadReleases = useCallback(
    async (mode: ReleasesLoadMode) => {
      if (mode === "initial") setReleasesLoading(true);
      if (mode === "manual") setRefreshing(true);
      if (mode !== "auto") setReleasesError(null);
      try {
        const list = await ipc.listReleases(mode !== "initial");
        applyReleases(list, mode !== "initial");
      } catch (error) {
        setReleasesLoading(false);
        setRefreshing(false);
        // Une vérification automatique ratée ne cache pas une liste déjà affichée.
        if (mode !== "auto" || releasesRef.current.length === 0) {
          setReleasesError(errorMessage(error));
        }
      }
    },
    [applyReleases],
  );

  useEffect(() => {
    if (!boot) return;
    void loadReleases("initial");
  }, [boot, loadReleases]);

  // Vérification automatique toutes les heures. En application de bureau, c'est le moteur
  // Rust qui vérifie et envoie l'événement `releases://updated` ; l'aperçu navigateur
  // utilise cette minuterie.
  useEffect(() => {
    if (!boot || isTauri) return;
    const timer = window.setInterval(() => {
      void loadReleases("auto");
    }, RELEASES_CHECK_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [boot, loadReleases]);

  // Application de bureau : nouvelles versions trouvées par la vérification horaire.
  useEffect(() => {
    if (!isTauri) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    ipc
      .onReleasesUpdated((list) => applyReleases(list, true))
      .then((stop) => {
        if (disposed) stop();
        else unlisten = stop;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [applyReleases]);

  // --- Choix par défaut : version enregistrée, sinon la dernière version stable ---
  useEffect(() => {
    if (!settings?.onboardingCompleted || releases.length === 0) return;
    const saved = settings.selectedRelease;
    if (saved && releases.some((release) => release.tag === saved)) {
      setSelectedTag(saved);
      return;
    }
    // Sans choix explicite, on suit la dernière version publiée (y compris une nouvelle).
    const preferred =
      releases.find((release) => release.latest) ??
      releases.find((release) => release.asset) ??
      releases[0];
    setSelectedTag(preferred.tag);
  }, [settings?.onboardingCompleted, settings?.selectedRelease, releases]);

  const installedTags = useMemo(
    () => new Set(installed.map((item) => item.tag)),
    [installed],
  );
  const selectedRelease = useMemo(
    () => releases.find((release) => release.tag === selectedTag) ?? null,
    [releases, selectedTag],
  );
  const activeDownload =
    download && selectedRelease && download.tag === selectedRelease.tag
      ? download
      : null;

  // --- Actions ---
  const launch = useCallback(
    async (tag: string) => {
      setLaunchingTag(tag);
      setActionError(null);
      try {
        const { simulated } = await ipc.launchGame(tag);
        const name = settings?.playerName ?? "";
        pushToast(
          simulated
            ? `Aperçu navigateur : lancement de ${tag} simulé. Bon jeu, ${name} !`
            : `Astralith ${tag} est lancé. Bon jeu, ${name} !`,
        );
      } catch (error) {
        setActionError(errorMessage(error));
      } finally {
        setLaunchingTag(null);
      }
    },
    [pushToast, settings?.playerName],
  );

  const installAndPlay = useCallback(
    async (release: ReleaseInfo) => {
      if (!release.asset) return;
      setActionError(null);
      setDownload({
        tag: release.tag,
        downloaded: 0,
        total: release.asset.size,
        percent: 0,
        cancelling: false,
      });
      try {
        const result = await ipc.installRelease(release.tag, (progress) => {
          setDownload((current) =>
            current && current.tag === progress.tag
              ? {
                  tag: progress.tag,
                  downloaded: progress.downloaded,
                  total: progress.total,
                  percent: progress.percent,
                  cancelling: false,
                }
              : current,
          );
        });
        setInstalled((current) => [
          ...current.filter((item) => item.tag !== result.tag),
          result,
        ]);
        setDownload(null);
        await launch(release.tag);
      } catch (error) {
        setDownload(null);
        const message = errorMessage(error);
        if (message.toLowerCase().includes("annulé")) {
          pushToast("Téléchargement annulé.", "info");
        } else {
          setActionError(message);
        }
      }
    },
    [launch, pushToast],
  );

  const handlePrimary = useCallback(() => {
    if (!selectedRelease) return;
    if (installedTags.has(selectedRelease.tag)) {
      void launch(selectedRelease.tag);
    } else {
      void installAndPlay(selectedRelease);
    }
  }, [installAndPlay, installedTags, launch, selectedRelease]);

  const handleSelect = useCallback(
    (tag: string) => {
      if (download) return;
      setSelectedTag(tag);
      setActionError(null);
      ipc
        .selectRelease(tag)
        .then(setSettings)
        .catch(() => {
          // Le choix reste affiché ; il sera enregistré au prochain changement.
        });
    },
    [download],
  );

  const handleCancel = useCallback(() => {
    if (!download) return;
    setDownload({ ...download, cancelling: true });
    ipc.cancelInstall(download.tag).catch(() => undefined);
  }, [download]);

  const handleOnboardingComplete = useCallback(async (name: string) => {
    const saved = await ipc.savePlayerName(name);
    setSettings(saved);
  }, []);

  const handleSavePseudo = useCallback(
    async (name: string) => {
      const saved = await ipc.savePlayerName(name);
      setSettings(saved);
      setEditingPseudo(false);
      pushToast("Pseudo enregistré.");
    },
    [pushToast],
  );

  // --- Écrans ---
  if (!boot || !settings) {
    if (bootError) {
      return (
        <div className="relative flex h-full items-center justify-center overflow-hidden bg-night-900 p-6">
          <Background dim />
          <div className="glass-panel relative z-10 max-w-md rounded-3xl border border-white/10 p-7 text-center">
            <h1 className="font-display text-xl font-bold text-white">
              Astralith Launcher n'a pas pu démarrer
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-white/60">
              {bootError}
            </p>
            <button
              type="button"
              onClick={loadBootstrap}
              className="font-display mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-ember-400 px-5 text-sm font-bold text-night-950 transition hover:brightness-110"
            >
              <RefreshCw className="h-4 w-4" />
              Réessayer
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="relative flex h-full items-center justify-center overflow-hidden bg-night-900">
        <Background dim />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <img
            src="/brand/icon.png"
            alt=""
            className="h-16 w-16 rounded-2xl ring-1 ring-white/15"
          />
          <Loader2 className="h-5 w-5 animate-spin text-ember-300" />
        </div>
      </div>
    );
  }

  if (!settings.onboardingCompleted) {
    return (
      <div className="relative h-full w-full overflow-hidden bg-night-900">
        <Background dim />
        <Onboarding
          appVersion={boot.appVersion}
          onSubmit={handleOnboardingComplete}
        />
      </div>
    );
  }

  const initial = [...settings.playerName][0]?.toUpperCase() ?? "?";
  const downloadActive = download !== null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-night-900">
      <Background />

      <div className="relative z-10 flex h-full flex-col">
        <header className="flex items-center justify-between gap-4 px-7 pb-4 pt-5">
          <Brand />
          <button
            type="button"
            onClick={() => setEditingPseudo(true)}
            title="Changer de pseudo"
            data-testid="player-chip"
            className="group flex items-center gap-2.5 rounded-2xl border border-white/10 bg-night-900/55 py-1.5 pl-1.5 pr-3 backdrop-blur-md transition hover:border-ember-400/50 hover:bg-night-800/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ember-400/70"
          >
            <span className="font-display flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-ember-300 to-ember-600 text-sm font-bold text-night-950">
              {initial}
            </span>
            <span className="flex flex-col items-start leading-none">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-white/45">
                Pseudo
              </span>
              <span className="font-display mt-1 max-w-[150px] truncate text-sm font-semibold text-white">
                {settings.playerName}
              </span>
            </span>
            <Pencil className="ml-1 h-3.5 w-3.5 text-white/40 transition group-hover:text-ember-300" />
          </button>
        </header>

        <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] gap-5 px-7">
          <VersionList
            releases={releases}
            selectedTag={selectedTag}
            installedTags={installedTags}
            loading={releasesLoading}
            refreshing={refreshing}
            error={releasesError}
            disabled={downloadActive}
            onSelect={handleSelect}
            onRefresh={() => void loadReleases("manual")}
          />
          <DetailsPanel
            release={selectedRelease}
            installed={
              selectedRelease ? installedTags.has(selectedRelease.tag) : false
            }
            download={activeDownload}
            launching={
              selectedRelease !== null && launchingTag === selectedRelease.tag
            }
            actionError={actionError}
            loading={releasesLoading}
            listError={releasesError}
            onPrimary={handlePrimary}
            onCancel={handleCancel}
            onRetry={() => void loadReleases("manual")}
          />
        </main>

        <footer className="flex items-center justify-between gap-4 px-7 pb-4 pt-3.5 text-[11px] text-white/40">
          <span>
            Versions vérifiées chaque heure sur GitHub · {boot.gameRepo}
          </span>
          {isTauri ? (
            <span>Astralith Launcher v{boot.appVersion}</span>
          ) : (
            <span className="rounded-full border border-dusk-400/30 bg-dusk-400/10 px-2.5 py-0.5 text-[10.5px] font-medium text-dusk-300">
              Aperçu navigateur · téléchargement et lancement simulés
            </span>
          )}
        </footer>
      </div>

      {editingPseudo && (
        <PseudoDialog
          currentName={settings.playerName}
          onClose={() => setEditingPseudo(false)}
          onSave={handleSavePseudo}
        />
      )}

      <Toasts toasts={toasts} />
    </div>
  );
}
