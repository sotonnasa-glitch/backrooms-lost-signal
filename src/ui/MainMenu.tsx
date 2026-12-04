import { useEffect, useState } from 'react';
import { translate, type LanguageCode } from '../localization/i18n';
import type { LevelMode } from '../settings/gameConfig';
import MenuBackdrop3D from './MenuBackdrop3D';

interface MainMenuProps {
  lang: LanguageCode;
  seed: string;
  onChangeSeed: (seed: string) => void;
  onRandomSeed: () => void;
  onStartMode: (mode: LevelMode) => void;
  onOpenSettings: () => void;
  onToggleLanguage: () => void;
}

export default function MainMenu({
  lang,
  seed,
  onChangeSeed,
  onRandomSeed,
  onStartMode,
  onOpenSettings,
  onToggleLanguage,
}: MainMenuProps) {
  const t = (key: string) => translate(lang, key);
  const [clockText, setClockText] = useState('03:41:09');

  useEffect(() => {
    const startSec = 3 * 3600 + 41 * 60 + 9;
    const base = Date.now();
    const id = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - base) / 1000);
      const total = startSec + elapsed;
      const hh = String(Math.floor(total / 3600) % 24).padStart(2, '0');
      const mm = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
      const ss = String(total % 60).padStart(2, '0');
      setClockText(`${hh}:${mm}:${ss}`);
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="menu-stage">
      {/* Live 3D Backrooms camcorder corridor */}
      <MenuBackdrop3D />
      <div className="menu-vhs-scanlines" aria-hidden="true" />
      <div className="menu-bg-scrim" aria-hidden="true" />

      <div className="menu-overlay-grid">
        {/* Authentic camcorder HUD frame top bar */}
        <header className="menu-topbar">
          <div className="cam-rec-meta" dir="ltr">
            <span className="rec-glyph">● REC</span>
            <span className="cam-sep">·</span>
            <span>CAM 04</span>
            <span className="cam-sep">·</span>
            <span>{clockText}</span>
          </div>

          <div className="menu-top-actions">
            <button type="button" className="menu-text-btn" onClick={onToggleLanguage}>
              {t('menu.language')}
            </button>
            <button type="button" className="menu-text-btn" onClick={onOpenSettings}>
              {t('menu.settings')}
            </button>
          </div>
        </header>

        {/* Stark, real-game horizontal split over the 3D hallway */}
        <div className="menu-main-row">
          <div className="menu-title-col">
            <div className="menu-tape-label">{t('app.subtitle')}</div>
            <h1 className="menu-game-title" dir="ltr">
              BACKROOMS
              <span>LOST SIGNAL</span>
            </h1>
            <p className="menu-tagline">{t('app.tagline')}</p>

            <div className="seed-bare-row">
              <label htmlFor="seed-input">{t('menu.seedLabel')}</label>
              <input
                id="seed-input"
                type="text"
                value={seed}
                onChange={(e) => onChangeSeed(e.target.value)}
                maxLength={24}
              />
              <button type="button" className="menu-text-btn small" onClick={onRandomSeed}>
                {t('menu.randomSeed')}
              </button>
            </div>
          </div>

          <nav className="menu-command-list" aria-label="Game modes">
            <button
              type="button"
              className="menu-primary-cta"
              onClick={() => onStartMode('procedural_level0')}
            >
              <span className="cta-main">{t('menu.playProcedural')}</span>
              <span className="cta-desc">{t('menu.playProceduralDesc')}</span>
            </button>

            <button
              type="button"
              className="menu-nav-item"
              onClick={() => onStartMode('poolrooms_level37')}
            >
              <strong>{t('menu.playPoolrooms37')}</strong>
              <small>{t('menu.playPoolrooms37Desc')}</small>
            </button>

            <div className="menu-sub-links">
              <button
                type="button"
                className="menu-nav-item compact"
                onClick={() => onStartMode('glb_level0')}
              >
                <strong>{t('menu.playGlbRoom')}</strong>
                <small>{t('menu.playGlbRoomDesc')}</small>
              </button>

              <button
                type="button"
                className="menu-nav-item compact"
                onClick={() => onStartMode('poolrooms_preview')}
              >
                <strong>{t('menu.previewPoolrooms')}</strong>
                <small>{t('menu.previewPoolroomsDesc')}</small>
              </button>
            </div>
          </nav>
        </div>

        <footer className="menu-bottom-strip">
          <span>{t('menu.controlsHint')}</span>
          <span>{t('menu.mobileHint')}</span>
        </footer>
      </div>
    </div>
  );
}
