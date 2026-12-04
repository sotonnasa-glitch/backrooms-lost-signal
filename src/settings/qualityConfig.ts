export type QualityTier = 'low' | 'medium' | 'high';

export interface QualityPreset {
  tier: QualityTier;
  resolutionScale: number;
  maxPixelRatio: number;
  antialias: boolean;
  maxActiveLights: number;
  flashlightShadows: boolean;
  fogDensity: number;
  enableVignette: boolean;
  enableFilmGrain: boolean;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  low: {
    tier: 'low',
    resolutionScale: 0.7,
    maxPixelRatio: 1.0,
    antialias: false,
    maxActiveLights: 4,
    flashlightShadows: false,
    fogDensity: 0.044,
    enableVignette: false,
    enableFilmGrain: false,
  },
  medium: {
    tier: 'medium',
    resolutionScale: 0.88,
    maxPixelRatio: 1.35,
    antialias: true,
    maxActiveLights: 7,
    flashlightShadows: false,
    fogDensity: 0.04,
    enableVignette: true,
    enableFilmGrain: false,
  },
  high: {
    tier: 'high',
    resolutionScale: 1.0,
    maxPixelRatio: 1.75,
    antialias: true,
    maxActiveLights: 10,
    flashlightShadows: true,
    fogDensity: 0.036,
    enableVignette: true,
    enableFilmGrain: true,
  },
};
