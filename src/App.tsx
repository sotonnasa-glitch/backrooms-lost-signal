import { useEffect, useState } from 'react';
import GameViewport from './GameViewport';
import { isRtlLanguage, translate } from './localization/i18n';
import type { LevelMode } from './settings/gameConfig';
import { loadSettings, saveSettings, type GameSettings } from './settings/settingsStorage';
import MainMenu from './ui/MainMenu';
import ResultsScreen from './ui/ResultsScreen';
import SettingsModal from './ui/SettingsModal';

type ScreenState = 'menu' | 'playing' | 'results';

interface MatchSummary {
  victory: boolean;
  durationSeconds: number;
  cellsInserted: number;
}

function generateRandomSeed(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [screen, setScreen] = useState<ScreenState>('menu');
  const [mode, setMode] = useState<LevelMode>('procedural_level0');
  const [seed, setSeed] = useState<string>(() => generateRandomSeed());
  const [runKey, setRunKey] = useState(0);
  const [carryElapsed, setCarryElapsed] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [lastMatch, setLastMatch] = useState<MatchSummary | null>(null);
  const [forceLandscape, setForceLandscape] = useState(false);

  useEffect(() => {
    const rtl = isRtlLanguage(settings.language);
    document.documentElement.lang = settings.language;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    document.title = translate(settings.language, 'app.title');
  }, [settings.language]);

  useEffect(() => {
    const updateOrientation = () => {
      const coarse =
        window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
      const portrait = window.innerHeight > window.innerWidth;
      setForceLandscape(Boolean(coarse && portrait));
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  const updateSettings = (patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      return next;
    });
  };

  const handleStartMode = (selectedMode: LevelMode) => {
    try {
      const orient = window.screen?.orientation as
        | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
        | undefined;
      void orient?.lock?.('landscape')?.catch(() => {});
    } catch {
      // CSS force-landscape handles portrait viewports seamlessly
    }
    setCarryElapsed(0);
    setMode(selectedMode);
    setRunKey((k) => k + 1);
    setScreen('playing');
  };

  return (
    <main className={forceLandscape ? 'app-root force-landscape' : 'app-root'}>
      {screen === 'menu' && (
        <MainMenu
          lang={settings.language}
          seed={seed}
          onChangeSeed={setSeed}
          onRandomSeed={() => setSeed(generateRandomSeed())}
          onStartMode={handleStartMode}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleLanguage={() =>
            updateSettings({ language: settings.language === 'fa' ? 'en' : 'fa' })
          }
        />
      )}

      {screen === 'playing' && (
        <GameViewport
          key={`${mode}-${runKey}`}
          mode={mode}
          seed={seed}
          initialElapsed={carryElapsed}
          settings={settings}
          forceLandscape={forceLandscape}
          onOpenSettings={() => setSettingsOpen(true)}
          onExitToMenu={() => setScreen('menu')}
          onAdvanceToPoolrooms={(elapsedSeconds) => {
            setCarryElapsed(elapsedSeconds);
            setMode('poolrooms_level37');
            setRunKey((k) => k + 1);
          }}
          onMatchEnd={(summary) => {
            setLastMatch(summary);
            setScreen('results');
          }}
        />
      )}

      {screen === 'results' && lastMatch && (
        <ResultsScreen
          lang={settings.language}
          victory={lastMatch.victory}
          durationSeconds={lastMatch.durationSeconds}
          cellsInserted={lastMatch.cellsInserted}
          seed={mode === 'procedural_level0' || mode === 'poolrooms_level37' ? seed : undefined}
          onPlayAgain={() => {
            setCarryElapsed(0);
            setRunKey((k) => k + 1);
            setScreen('playing');
          }}
          onBackToMenu={() => setScreen('menu')}
        />
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onUpdate={updateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
