const dateFormatter = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

const numberFormatter = new Intl.NumberFormat("fr-FR", {
  maximumFractionDigits: 1,
});

/** Date ISO → « 21 décembre 2026 ». */
export function formatDate(iso: string): string {
  if (!iso) return "Date inconnue";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Date inconnue";
  return dateFormatter.format(date);
}

/** Taille en octets → « 14,7 Mo » ou « 512 Ko ». */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 Mo";
  if (bytes < 1024 * 1024) {
    return `${numberFormatter.format(bytes / 1024)} Ko`;
  }
  return `${numberFormatter.format(bytes / (1024 * 1024))} Mo`;
}

/** Empreinte complète d'un commit → « 2e73e5f » (7 premiers caractères). */
export function shortCommit(sha: string): string {
  return sha.slice(0, 7);
}
