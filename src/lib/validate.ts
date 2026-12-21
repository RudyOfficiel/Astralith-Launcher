export const PLAYER_NAME_MIN = 3;
export const PLAYER_NAME_MAX = 16;

/** Mêmes règles que le moteur Rust : 3 à 16 lettres, chiffres, tirets ou tirets bas. */
export function validatePlayerName(raw: string): string | null {
  const name = raw.trim();
  const length = [...name].length;
  if (length < PLAYER_NAME_MIN || length > PLAYER_NAME_MAX) {
    return `Le pseudo doit contenir entre ${PLAYER_NAME_MIN} et ${PLAYER_NAME_MAX} caractères.`;
  }
  if (!/^[\p{L}\p{N}_-]+$/u.test(name)) {
    return "Le pseudo accepte seulement les lettres, les chiffres, le tiret et le tiret bas.";
  }
  return null;
}
