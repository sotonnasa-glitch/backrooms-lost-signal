import type { LanguageCode } from '../localization/i18n';
import type { QualityTier } from './qualityConfig';

export interface GameSettings {
  version: number;
  language: LanguageCode;
  quality: QualityTier;
  fov: number;
  headBob: boolean;
  mouseSensitivity: number;
  touchSensitivity: number;
  touchButtonScale: number;
  masterVolume: number;
  ambientVolume: number;
}

const STORAGE_KEY = 'backrooms_lost_signal_settings';
export const CURRENT_SETTINGS_VERSION = 1;

export function getDefaultSettings(): GameSettings {
  const coarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;

  return {
    version: CURRENT_SETTINGS_VERSION,
    language: 'fa',
    quality: coarsePointer ? 'low' : 'medium',
    fov: 75,
    headBob: true,
    mouseSensitivity: 1.0,
    touchSensitivity: 1.0,
    touchButtonScale: 1.0,
    masterVolume: 0.8,
    ambientVolume: 0.75,
  };
}

export function loadSettings(): GameSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      version: CURRENT_SETTINGS_VERSION,
      language: parsed.language === 'en' ? 'en' : 'fa',
      quality:
        parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high'
          ? parsed.quality
          : defaults.quality,
      fov: clampNumber(parsed.fov, 60, 95, defaults.fov),
      headBob: typeof parsed.headBob === 'boolean' ? parsed.headBob : defaults.headBob,
      mouseSensitivity: clampNumber(parsed.mouseSensitivity, 0.3, 2.5, defaults.mouseSensitivity),
      touchSensitivity: clampNumber(parsed.touchSensitivity, 0.3, 2.5, defaults.touchSensitivity),
      touchButtonScale: clampNumber(parsed.touchButtonScale, 0.75, 1.4, defaults.touchButtonScale),
      masterVolume: clampNumber(parsed.masterVolume, 0, 1, defaults.masterVolume),
      ambientVolume: clampNumber(parsed.ambientVolume, 0, 1, defaults.ambientVolume),
    };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...settings, version: CURRENT_SETTINGS_VERSION })
    );
  } catch {
    // Storage may be blocked in private browsing; continue in-memory.
  }
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
