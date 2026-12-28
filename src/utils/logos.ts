// Hive's logos, one of them chosen in Settings. Their drawings are in assets/logo.json.

/** Never rename an id: it is stored, and on Android it is the name of a launcher entry. */
export const logos = [
  { id: 'comb', name: 'Comb' },
  { id: 'letter', name: 'Letter H' },
  { id: 'beehive', name: 'Beehive' },
  { id: 'original', name: 'Original' },
] as const;

export type LogoId = (typeof logos)[number]['id'];

/** Also what notifications show, and the launch before Android 12, whatever is chosen. */
export const defaultLogo: LogoId = 'comb';

export const isLogoId = (value: unknown): value is LogoId => logos.some(({ id }) => id === value);
