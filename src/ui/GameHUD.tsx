import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import { translate, type LanguageCode } from '../localization/i18n';
import type { WandererState } from '../entity/WandererEntity';

export interface HudSnapshot {
  stamina: number;
  batteryPct: number;
  flashlightOn: boolean;
  cellsCollected: number;
  cellsInserted: number;
  exitUnlocked: boolean;
  poolButtonsPressed: number;
  interactPromptKey: string | null;
  toastText: string | null;
  dangerProximity: number;
  alarmActive: boolean;
  blackoutActive: boolean;
  slidingTextKey: string | null;
  fps: number;
  playerX: number;
  playerZ: number;
  entityState: WandererState | 'none';
  entityDist: number;
  levelHash?: string;
}

interface GameHUDProps {
  lang: LanguageCode;
  isProceduralLevel0: boolean;
  isPoolrooms37: boolean;
  isPoolroomsPreview: boolean;
  paused: boolean;
  sprinting: boolean;
  touchScale: number;
  showDebug: boolean;
  hud: HudSnapshot;
  joystickRef: RefObject<HTMLDivElement | null>;
  onStartJoystick: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onMoveJoystick: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onStopJoystick: (e: ReactPointerEvent<HTMLDivElement>) => void;
  onToggleFlashlight: () => void;
  onSprintDown: (e: ReactPointerEvent<HTMLButtonElement>) => void;
  onSprintUp: () => void;
  onInteract: () => void;
  onTogglePause: () => void;
}

export default function GameHUD({
  lang,
  isProceduralLevel0,
  isPoolrooms37,
  isPoolroomsPreview,
  paused,
  sprinting,
  touchScale,
  showDebug,
  hud,
  joystickRef,
  onStartJoystick,
  onMoveJoystick,
  onStopJoystick,
  onToggleFlashlight,
  onSprintDown,
  onSprintUp,
  onInteract,
  onTogglePause,
}: GameHUDProps) {
  const t = (key: string, params?: Record<string, string | number>) =>
    translate(lang, key, params);

  let objectiveText = '';
  if (isProceduralLevel0) {
    if (hud.exitUnlocked) {
      objectiveText = t('hud.objectiveHoldZone');
    } else if (hud.cellsCollected >= 3) {
      objectiveText = t('hud.objectiveReturnPanel', { inserted: hud.cellsInserted });
    } else {
      objectiveText = t('hud.objectiveFindCells', { found: hud.cellsCollected });
    }
  } else if (isPoolrooms37) {
    if (hud.exitUnlocked) {
      objectiveText = t('hud.poolObjectiveExit');
    } else {
      objectiveText = t('hud.poolObjectiveButtons', { found: hud.poolButtonsPressed });
    }
  } else if (isPoolroomsPreview) {
    objectiveText = t('hud.poolroomsHint');
  } else {
    objectiveText = t('hud.interactExitPrototype');
  }

  return (
    <>
      {hud.dangerProximity > 0.35 && (
        <div
          className="danger-vignette"
          style={{ opacity: Math.min(0.84, (hud.dangerProximity - 0.35) * 1.25) }}
          aria-hidden="true"
        />
      )}

      {hud.alarmActive && <div className="alarm-vignette" aria-hidden="true" />}

      {hud.slidingTextKey && (
        <div className="slide-overlay-banner" dir={lang === 'fa' ? 'rtl' : 'ltr'}>
          {t(hud.slidingTextKey)}
        </div>
      )}

      {/* Minimal, non-intrusive top HUD */}
      <div className="game-hud" dir={lang === 'fa' ? 'rtl' : 'ltr'}>
        <div className="hud-left-strip">
          <div className="hud-objective-text">
            <span>{objectiveText}</span>
            {hud.dangerProximity > 0.58 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="hud-danger-word">{t('hud.dangerNear')}</span>
              </>
            )}
          </div>
        </div>

        <div className="hud-right-strip" dir="ltr">
          {(isProceduralLevel0 || isPoolrooms37) && (
            <div className="hud-bar-item" title={t('hud.stamina')}>
              <svg className="hud-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
              </svg>
              <div className="slim-track">
                <i className="stamina-fill" style={{ width: `${Math.round(hud.stamina)}%` }} />
              </div>
            </div>
          )}

          <div className="hud-bar-item" title={t('hud.battery')}>
            <svg className="hud-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6l-6 6-4-4-5 5M14 4h6v6" />
            </svg>
            <div className="slim-track">
              <i style={{ width: `${Math.round(hud.batteryPct)}%` }} />
            </div>
            <span className="hud-pct">{Math.ceil(hud.batteryPct)}%</span>
          </div>

          <button
            type="button"
            className="hud-pause-btn touch-action"
            onClick={onTogglePause}
            aria-label={t('hud.pause')}
          >
            {paused ? (
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M7 5h3.5v14H7zm6.5 0H17v14h-3.5z" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {hud.toastText && <div className="hud-toast">{hud.toastText}</div>}

      {showDebug && (
        <div className="debug-overlay" dir="ltr">
          <div>{t('hud.debugTitle')}</div>
          <div>FPS: {hud.fps}</div>
          <div>
            Pos: ({hud.playerX.toFixed(1)}, {hud.playerZ.toFixed(1)})
          </div>
          {isProceduralLevel0 && (
            <>
              <div>
                Wanderer: {hud.entityState} ({hud.entityDist.toFixed(1)}m)
              </div>
              {hud.levelHash && <div>Hash: {hud.levelHash}</div>}
            </>
          )}
        </div>
      )}

      {/* Subtle 3px center dot only */}
      <div
        className={`center-reticle ${hud.interactPromptKey ? 'active' : ''}`}
        aria-hidden="true"
      />

      {/* Sleek Mobile Virtual Joystick (bottom-left) */}
      <div
        className="joystick-base"
        ref={joystickRef}
        onPointerDown={onStartJoystick}
        onPointerMove={onMoveJoystick}
        onPointerUp={onStopJoystick}
        onPointerCancel={onStopJoystick}
        style={{ transform: `scale(${touchScale})`, transformOrigin: 'bottom left' }}
      >
        <div className="joystick-ring">
          <span className="joy-tick top" />
          <span className="joy-tick bottom" />
          <span className="joy-tick left" />
          <span className="joy-tick right" />
          <div className="joystick-knob">
            <span className="knob-core" />
          </div>
        </div>
      </div>

      {/* Sleek Mobile Action Cluster (bottom-right) */}
      <div
        className="touch-actions"
        style={{ transform: `scale(${touchScale})`, transformOrigin: 'bottom right' }}
      >
        <button
          type="button"
          className={`tactical-btn light-btn touch-action ${hud.flashlightOn ? 'is-on' : ''}`}
          onClick={onToggleFlashlight}
          disabled={hud.batteryPct <= 0}
          aria-label={t('hud.touchLight')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
            <path d="M9 18h6M10 22h4M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
          </svg>
          <span>{t('hud.touchLight')}</span>
        </button>

        <button
          type="button"
          className={`tactical-btn sprint-btn touch-action ${sprinting ? 'is-sprint' : ''}`}
          onPointerDown={onSprintDown}
          onPointerUp={onSprintUp}
          onPointerCancel={onSprintUp}
          aria-label={t('hud.touchRun')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M13 5l7 7-7 7M5 5l7 7-7 7" />
          </svg>
          <span>{t('hud.touchRun')}</span>
        </button>

        <button
          type="button"
          className={`tactical-btn use-btn touch-action ${hud.interactPromptKey ? 'is-ready' : ''}`}
          onClick={onInteract}
          aria-label={t('hud.touchUse')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
            <path d="M12 3l8 9-8 9-8-9 8-9z" />
            <circle cx="12" cy="12" r="2.2" fill="currentColor" />
          </svg>
          <span>{t('hud.touchUse')}</span>
        </button>
      </div>

      {hud.interactPromptKey && (
        <div className="interaction-prompt" dir={lang === 'fa' ? 'rtl' : 'ltr'}>
          {t(hud.interactPromptKey, { inserted: hud.cellsInserted })}
        </div>
      )}
    </>
  );
}
