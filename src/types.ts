export interface Settings {
  playerName: string;
  selectedRelease: string | null;
  onboardingCompleted: boolean;
}

export interface ReleaseAsset {
  name: string;
  size: number;
  downloadUrl: string;
  sha256: string | null;
}

export interface ReleaseInfo {
  tag: string;
  /** Empreinte du commit GitHub de l'étiquette (40 caractères), si connue. */
  commit: string | null;
  title: string;
  publishedAt: string;
  prerelease: boolean;
  notes: string;
  asset: ReleaseAsset | null;
  latest: boolean;
}

export interface InstalledVersion {
  tag: string;
  assetName: string;
  size: number;
  sha256: string;
  installedAt: number;
}

export interface PathsInfo {
  root: string;
  versions: string;
  game: string;
  saves: string;
}

export interface Bootstrap {
  settings: Settings;
  installed: InstalledVersion[];
  paths: PathsInfo;
  appVersion: string;
  platform: string;
  releasesUrl: string;
  gameRepo: string;
}

export interface InstallProgressEvent {
  tag: string;
  downloaded: number;
  total: number;
  percent: number;
}

export interface DownloadState {
  tag: string;
  downloaded: number;
  total: number;
  percent: number;
  cancelling: boolean;
}
