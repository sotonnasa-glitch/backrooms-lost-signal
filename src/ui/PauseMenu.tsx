import { translate, type LanguageCode } from '../localization/i18n';

interface PauseMenuProps {
  lang: LanguageCode;
  onResume: () => void;
  onOpenSettings: () => void;
  onExitToMenu: () => void;
}

export default function PauseMenu({
  lang,
  onResume,
  onOpenSettings,
  onExitToMenu,
}: PauseMenuProps) {
  const t = (key: string) => translate(lang, key);

  return (
    <div className="game-overlay">
      <div className="overlay-panel">
        <div className="section-kicker">{t('pause.kicker')}</div>
        <h2>{t('pause.title')}</h2>
        <p>{t('pause.subtitle')}</p>
        <div className="overlay-actions">
          <button type="button" className="primary-btn" onClick={onResume}>
            {t('pause.resume')}
          </button>
          <button type="button" className="ghost-btn" onClick={onOpenSettings}>
            {t('pause.settings')}
          </button>
          <button type="button" className="ghost-btn" onClick={onExitToMenu}>
            {t('pause.backToMenu')}
          </button>
        </div>
      </div>
    </div>
  );
}
