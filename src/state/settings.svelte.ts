import type { Hidden } from '@/knit/stitches';
import type { Settings } from '@/types/baby-log';

/* The settings key and format are shared with the previous dashboard, so rolling back keeps them. */
const SETTINGS_KEY = 'baby-log-settings';
const YARNS_KEY = 'baby-log-hidden-yarns';

export const DEFAULTS: Settings = { birthDate: null, nightStartHour: 21, nightEndHour: 8 };

function read<T extends object>(key: string, fallback: T): T {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return stored && typeof stored === 'object' ? { ...fallback, ...stored } : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: object) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be full or blocked. The choice then lasts until the page closes.
  }
}

const isHour = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 24;

export class SettingsStore {
  current = $state.raw<Settings>(DEFAULTS);
  /** Only what the viewer chose. Yarns left out here follow the range, see hiddenYarns(). */
  hidden = $state.raw<Hidden>({});

  constructor() {
    const stored = read(SETTINGS_KEY, DEFAULTS);
    this.current = {
      birthDate: typeof stored.birthDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(stored.birthDate) ? stored.birthDate : null,
      nightStartHour: isHour(stored.nightStartHour) ? stored.nightStartHour : DEFAULTS.nightStartHour,
      nightEndHour: isHour(stored.nightEndHour) ? stored.nightEndHour : DEFAULTS.nightEndHour,
    };
    this.hidden = read<Hidden>(YARNS_KEY, {});
  }

  update(changes: Partial<Settings>) {
    this.current = { ...this.current, ...changes };
    write(SETTINGS_KEY, this.current);
  }

  hide(yarn: keyof Hidden, hidden: boolean) {
    this.hidden = { ...this.hidden, [yarn]: hidden };
    write(YARNS_KEY, this.hidden);
  }
}
