import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  Bootstrap,
  InstallProgressEvent,
  InstalledVersion,
  ReleaseAsset,
  ReleaseInfo,
  Settings,
} from "../types";
import { validatePlayerName } from "./validate";

/**
 * L'application de bureau parle au moteur Rust par Tauri.
 * L'aperçu navigateur n'a pas de moteur Tauri : il lit les vraies versions sur GitHub,
 * mais simule le téléchargement et le lancement (réglages et versions installées dans
 * localStorage). L'application Windows, elle, ne simule jamais rien.
 */
export const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const GAME_OWNER = "RudyOfficiel";
const GAME_REPO = "3D-Voxel";
const RELEASES_API_URL = `https://api.github.com/repos/${GAME_OWNER}/${GAME_REPO}/releases?per_page=50`;
const TAGS_API_URL = `https://api.github.com/repos/${GAME_OWNER}/${GAME_REPO}/tags?per_page=100`;
const GITHUB_HEADERS = { Accept: "application/vnd.github+json" };
export const APP_VERSION = "1.1.0";

const SETTINGS_KEY = "astralith.settings.v1";
const INSTALLED_KEY = "astralith.installed.v1";

const DEFAULT_SETTINGS: Settings = {
  playerName: "",
  selectedRelease: null,
  onboardingCompleted: false,
};

const NETWORK_ERROR =
  "Connexion à GitHub impossible. Vérifie ta connexion Internet, puis réessaie.";

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Un stockage local indisponible ne bloque pas l'aperçu.
  }
}

function mockSettings(): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...readStorage<Partial<Settings>>(SETTINGS_KEY, {}),
  };
}

function mockInstalled(): InstalledVersion[] {
  return readStorage<InstalledVersion[]>(INSTALLED_KEY, []);
}

interface ApiAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
  digest?: string | null;
}

interface ApiRelease {
  tag_name?: string;
  name?: string | null;
  draft?: boolean;
  prerelease?: boolean;
  published_at?: string;
  body?: string | null;
  assets?: ApiAsset[];
}

interface ApiTag {
  name?: string;
  commit?: { sha?: string };
}

/** Garde une empreinte de commit valide (40 caractères hexadécimaux, en minuscules). */
function cleanSha(raw: string | undefined): string | null {
  const sha = (raw ?? "").trim().toLowerCase();
  return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
}

function pickWindowsAsset(assets: ApiAsset[]): ReleaseAsset | null {
  const find = (extension: string) =>
    assets.find(
      (asset) =>
        (asset.name ?? "").toLowerCase().endsWith(extension) &&
        Boolean(asset.browser_download_url),
    );
  const asset = find(".exe") ?? find(".msi");
  if (!asset || !asset.name || !asset.browser_download_url) return null;
  const rawSha = asset.digest?.startsWith("sha256:")
    ? asset.digest.slice("sha256:".length).trim().toLowerCase()
    : null;
  const sha256 = rawSha && /^[0-9a-f]{64}$/.test(rawSha) ? rawSha : null;
  return {
    name: asset.name,
    size: asset.size ?? 0,
    downloadUrl: asset.browser_download_url,
    sha256,
  };
}

async function mockListReleases(): Promise<ReleaseInfo[]> {
  let response: Response;
  let tags: ApiTag[] = [];
  try {
    const [releasesResponse, tagsList] = await Promise.all([
      fetch(RELEASES_API_URL, { headers: GITHUB_HEADERS }),
      fetch(TAGS_API_URL, { headers: GITHUB_HEADERS })
        .then(async (tagsResponse) =>
          tagsResponse.ok ? ((await tagsResponse.json()) as ApiTag[]) : [],
        )
        .catch(() => [] as ApiTag[]),
    ]);
    response = releasesResponse;
    tags = tagsList;
  } catch {
    throw new Error(NETWORK_ERROR);
  }
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw new Error(
        "GitHub limite les demandes pour le moment. Patiente quelques minutes, puis réessaie.",
      );
    }
    if (response.status === 404) {
      throw new Error(
        "La page des versions d'Astralith est introuvable sur GitHub.",
      );
    }
    throw new Error(`GitHub a répondu avec le code d'erreur ${response.status}.`);
  }
  const commits = new Map<string, string>();
  for (const tag of tags) {
    const name = (tag.name ?? "").trim();
    const sha = cleanSha(tag.commit?.sha);
    if (name && sha) commits.set(name, sha);
  }
  const raw = (await response.json()) as ApiRelease[];
  const releases: ReleaseInfo[] = raw
    .filter((release) => !release.draft && (release.tag_name ?? "").trim() !== "")
    .map((release) => {
      const tag = (release.tag_name ?? "").trim();
      return {
        tag,
        commit: commits.get(tag) ?? null,
        title: (release.name ?? "").trim() || tag,
        publishedAt: release.published_at ?? "",
        prerelease: Boolean(release.prerelease),
        notes: release.body ?? "",
        asset: pickWindowsAsset(release.assets ?? []),
        latest: false,
      };
    })
    .sort((a, b) =>
      a.publishedAt < b.publishedAt ? 1 : a.publishedAt > b.publishedAt ? -1 : 0,
    );
  const latest = releases.find((release) => !release.prerelease);
  if (latest) latest.latest = true;
  return releases;
}

let mockReleasesCache: ReleaseInfo[] | null = null;
const mockCancels = new Set<string>();

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function mockInstallRelease(
  tag: string,
  onProgress: (progress: InstallProgressEvent) => void,
): Promise<InstalledVersion> {
  const releases = mockReleasesCache ?? (await mockListReleases());
  const release = releases.find((item) => item.tag === tag);
  if (!release) throw new Error(`La version ${tag} est introuvable sur GitHub.`);
  const asset = release.asset;
  if (!asset) {
    throw new Error(`La version ${tag} n'a pas de fichier pour Windows 64 bits.`);
  }
  mockCancels.delete(tag);
  const total = Math.max(asset.size, 1);
  const steps = 26;
  for (let step = 0; step <= steps; step += 1) {
    if (mockCancels.has(tag)) {
      mockCancels.delete(tag);
      throw new Error("Téléchargement annulé.");
    }
    const downloaded = Math.round((total * step) / steps);
    onProgress({
      tag,
      downloaded,
      total,
      percent: Math.round((downloaded / total) * 1000) / 10,
    });
    await wait(75);
  }
  const installed: InstalledVersion = {
    tag,
    assetName: asset.name,
    size: total,
    sha256: asset.sha256 ?? "apercu-navigateur",
    installedAt: Math.floor(Date.now() / 1000),
  };
  writeStorage(INSTALLED_KEY, [
    ...mockInstalled().filter((item) => item.tag !== tag),
    installed,
  ]);
  return installed;
}

export const ipc = {
  async bootstrap(): Promise<Bootstrap> {
    if (isTauri) return invoke<Bootstrap>("get_bootstrap");
    return {
      settings: mockSettings(),
      installed: mockInstalled(),
      paths: {
        root: "%APPDATA%\\com.astralith.launcher",
        versions: "%APPDATA%\\com.astralith.launcher\\versions",
        game: "%APPDATA%\\com.astralith.launcher\\game",
        saves: "%APPDATA%\\com.astralith.launcher\\game\\saves",
      },
      appVersion: APP_VERSION,
      platform: "web-preview",
      releasesUrl: RELEASES_API_URL,
      gameRepo: `${GAME_OWNER}/${GAME_REPO}`,
    };
  },

  async savePlayerName(name: string): Promise<Settings> {
    if (isTauri) return invoke<Settings>("save_player_name", { name });
    const validation = validatePlayerName(name);
    if (validation) throw new Error(validation);
    const settings: Settings = {
      ...mockSettings(),
      playerName: name.trim(),
      onboardingCompleted: true,
    };
    writeStorage(SETTINGS_KEY, settings);
    return settings;
  },

  async selectRelease(tag: string): Promise<Settings> {
    if (isTauri) return invoke<Settings>("select_release", { tag });
    const settings: Settings = { ...mockSettings(), selectedRelease: tag };
    writeStorage(SETTINGS_KEY, settings);
    return settings;
  },

  async listReleases(refresh = false): Promise<ReleaseInfo[]> {
    if (isTauri) return invoke<ReleaseInfo[]>("list_releases", { refresh });
    if (!refresh && mockReleasesCache) return mockReleasesCache;
    mockReleasesCache = await mockListReleases();
    return mockReleasesCache;
  },

  /** Application de bureau : reçoit la liste quand la vérification horaire trouve du nouveau. */
  async onReleasesUpdated(
    callback: (releases: ReleaseInfo[]) => void,
  ): Promise<() => void> {
    if (!isTauri) return () => undefined;
    return listen<ReleaseInfo[]>("releases://updated", (event) =>
      callback(event.payload),
    );
  },

  async listInstalled(): Promise<InstalledVersion[]> {
    if (isTauri) return invoke<InstalledVersion[]>("list_installed");
    return mockInstalled();
  },

  async installRelease(
    tag: string,
    onProgress: (progress: InstallProgressEvent) => void,
  ): Promise<InstalledVersion> {
    if (!isTauri) return mockInstallRelease(tag, onProgress);
    const unlisten = await listen<InstallProgressEvent>(
      "install://progress",
      (event) => {
        if (event.payload.tag === tag) onProgress(event.payload);
      },
    );
    try {
      return await invoke<InstalledVersion>("install_release", { tag });
    } finally {
      unlisten();
    }
  },

  async cancelInstall(tag: string): Promise<boolean> {
    if (isTauri) return invoke<boolean>("cancel_install", { tag });
    mockCancels.add(tag);
    return true;
  },

  async launchGame(tag: string): Promise<{ pid: number; simulated: boolean }> {
    if (isTauri) {
      const pid = await invoke<number>("launch_game", { tag });
      return { pid, simulated: false };
    }
    const settings = mockSettings();
    if (!settings.onboardingCompleted || !settings.playerName) {
      throw new Error("Choisis d'abord ton pseudo.");
    }
    if (!mockInstalled().some((item) => item.tag === tag)) {
      throw new Error("Cette version n'est pas installée. Télécharge-la d'abord.");
    }
    await wait(300);
    return { pid: 0, simulated: true };
  },
};

/** Transforme une erreur (texte Tauri, Error JS ou valeur inconnue) en message lisible. */
export function errorMessage(error: unknown): string {
  if (typeof error === "string") return error;
  if (error && typeof error === "object" && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return "Une erreur inattendue est survenue.";
}
