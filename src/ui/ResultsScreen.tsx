import { translate, type LanguageCode } from '../localization/i18n';

interface ResultsScreenProps {
  lang: LanguageCode;
  victory: boolean;
  durationSeconds: number;
  cellsInserted: number;
  seed?: string;
  onPlayAgain: () => void;
  onBackToMenu: () => void;
}

export default function ResultsScreen({
  lang,
  victory,
  durationSeconds,
  cellsInserted,
  seed,
  onPlayAgain,
  onBackToMenu,
}: ResultsScreenProps) {
  const t = (key: string) => translate(lang, key);
  const mins = Math.floor(durationSeconds / 60);
  const secs = Math.floor(durationSeconds % 60);
  const formattedTime = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div className="game-overlay">
      <div className="overlay-panel">
        <div className="section-kicker">
          {victory ? t('results.victoryKicker') : t('results.defeatKicker')}
        </div>
        <h2>{victory ? t('results.victoryTitle') : t('results.defeatTitle')}</h2>
        <p>{victory ? t('results.victoryDesc') : t('results.defeatDesc')}</p>

        <div className="results-stats">
          <div className="data-row">
            <span>{t('results.duration')}</span>
            <strong>{formattedTime}</strong>
          </div>
          <div className="data-row">
            <span>{t('results.cellsFound')}</span>
            <strong>{cellsInserted} / 3</strong>
          </div>
          {seed && (
            <div className="data-row">
              <span>{t('results.seedUsed')}</span>
              <strong>{seed}</strong>
            </div>
          )}
        </div>

        <div className="overlay-actions">
          <button type="button" className="primary-btn" onClick={onPlayAgain}>
            {t('results.playAgain')}
          </button>
          <button type="button" className="ghost-btn" onClick={onBackToMenu}>
            {t('results.backToMenu')}
          </button>
        </div>
      </div>
    </div>
  );
}
