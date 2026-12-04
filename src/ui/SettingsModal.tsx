import { translate } from '../localization/i18n';
import type { GameSettings } from '../settings/settingsStorage';
import type { QualityTier } from '../settings/qualityConfig';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
}

export default function SettingsModal({ settings, onUpdate, onClose }: SettingsModalProps) {
  const t = (key: string) => translate(settings.language, key);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={t('settings.title')}>
      <div className="modal-card">
        <div className="modal-header">
          <h2>{t('settings.title')}</h2>
          <button type="button" className="ghost-btn" onClick={onClose}>
            {t('settings.close')}
          </button>
        </div>

        <div className="settings-list">
          <div className="setting-row">
            <span>{t('settings.language')}</span>
            <div className="segmented">
              <button
                type="button"
                className={settings.language === 'fa' ? 'active' : ''}
                onClick={() => onUpdate({ language: 'fa' })}
              >
                فارسی
              </button>
              <button
                type="button"
                className={settings.language === 'en' ? 'active' : ''}
                onClick={() => onUpdate({ language: 'en' })}
              >
                English
              </button>
            </div>
          </div>

          <div className="setting-row">
            <span>{t('settings.quality')}</span>
            <div className="segmented">
              {(['low', 'medium', 'high'] as QualityTier[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  className={settings.quality === q ? 'active' : ''}
                  onClick={() => onUpdate({ quality: q })}
                >
                  {q === 'low'
                    ? t('settings.qualityLow')
                    : q === 'medium'
                      ? t('settings.qualityMedium')
                      : t('settings.qualityHigh')}
                </button>
              ))}
            </div>
          </div>

          <label className="setting-row">
            <span>
              {t('settings.fov')}: <strong>{settings.fov}°</strong>
            </span>
            <input
              type="range"
              min={60}
              max={95}
              step={1}
              value={settings.fov}
              onChange={(e) => onUpdate({ fov: Number(e.target.value) })}
            />
          </label>

          <label className="setting-row">
            <span>
              {t('settings.mouseSensitivity')}: <strong>{settings.mouseSensitivity.toFixed(1)}×</strong>
            </span>
            <input
              type="range"
              min={0.3}
              max={2.5}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={(e) => onUpdate({ mouseSensitivity: Number(e.target.value) })}
            />
          </label>

          <label className="setting-row">
            <span>
              {t('settings.touchSensitivity')}: <strong>{settings.touchSensitivity.toFixed(1)}×</strong>
            </span>
            <input
              type="range"
              min={0.3}
              max={2.5}
              step={0.1}
              value={settings.touchSensitivity}
              onChange={(e) => onUpdate({ touchSensitivity: Number(e.target.value) })}
            />
          </label>

          <label className="setting-row">
            <span>
              {t('settings.touchButtonSize')}: <strong>{Math.round(settings.touchButtonScale * 100)}%</strong>
            </span>
            <input
              type="range"
              min={0.8}
              max={1.35}
              step={0.05}
              value={settings.touchButtonScale}
              onChange={(e) => onUpdate({ touchButtonScale: Number(e.target.value) })}
            />
          </label>

          <div className="setting-row">
            <span>{t('settings.headBob')}</span>
            <div className="segmented">
              <button
                type="button"
                className={settings.headBob ? 'active' : ''}
                onClick={() => onUpdate({ headBob: true })}
              >
                {t('settings.on')}
              </button>
              <button
                type="button"
                className={!settings.headBob ? 'active' : ''}
                onClick={() => onUpdate({ headBob: false })}
              >
                {t('settings.off')}
              </button>
            </div>
          </div>

          <label className="setting-row">
            <span>
              {t('settings.masterVolume')}: <strong>{Math.round(settings.masterVolume * 100)}%</strong>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.masterVolume}
              onChange={(e) => onUpdate({ masterVolume: Number(e.target.value) })}
            />
          </label>

          <label className="setting-row">
            <span>
              {t('settings.ambientVolume')}: <strong>{Math.round(settings.ambientVolume * 100)}%</strong>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.ambientVolume}
              onChange={(e) => onUpdate({ ambientVolume: Number(e.target.value) })}
            />
          </label>
        </div>
      </div>
    </div>
  );
}
