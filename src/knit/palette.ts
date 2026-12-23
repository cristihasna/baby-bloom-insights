/** Colours and fonts for canvas drawing. CSS uses the same values from styles/tokens.css. */
export type Yarn = 'night' | 'nap' | 'awake' | 'feed' | 'wet' | 'dirty' | 'note';
export type Fill = Yarn | 'both' | 'wake' | 'wakeNight' | 'ground';

export const COLOR: Record<Exclude<Fill, 'both'>, string> = {
  night: '#27366F', nap: '#7FA9DC', awake: '#F4DFA8', feed: '#D9432F', wet: '#1F8C8A',
  dirty: '#8C5526', note: '#FFFFFF', wake: '#D97A1A', wakeNight: '#8E4C08', ground: '#F6E3B0',
};
/** The shaded side of each stitch. */
export const SHADE: Record<Exclude<Fill, 'both'>, string> = {
  night: '#18234F', nap: '#5C86BC', awake: '#D3B978', feed: '#A92C1B', wet: '#126462',
  dirty: '#643A16', note: '#C9C4B4', wake: '#AB5C0D', wakeNight: '#5E3205', ground: '#EFD79A',
};

export const INK = '#1D2A54';
export const GRID = '#C4A25C';
export const BAND = '#E6BE62';
export const BAND_EDGE = '#A8620F';
export const TEAL = '#1F7A6C';
export const BROWN = '#8E4C08';
export const NAP_LINE = '#4274B4';
export const USUAL_LINE = '#C2451E';
export const FELT = '#17493F';
export const THREAD = '#D23F2C';
export const LABEL = '#FBFAF4';
export const BINDING = '#B4533B';

/** Fontsource registers its variable fonts with this suffix. Without it, canvas silently uses a fallback. */
export const BODY_FONT = "'Atkinson Hyperlegible Next Variable', sans-serif";

/** Resolves once canvas text can be measured and drawn in the right font. */
export const fontsReady = (): Promise<unknown> =>
  typeof document === 'undefined' || !document.fonts?.load ? Promise.resolve() : document.fonts.load(`600 13px ${BODY_FONT}`);
