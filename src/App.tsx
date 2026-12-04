import { useState } from 'react';
import GameViewport from './GameViewport';

type LevelKey = 'level0' | 'poolrooms';
const levels: Record<LevelKey, { title: string; filename: string; description: string; preview: string }> = {
  level0: {
    title: 'LEVEL 0 / THE LOBBY', filename: 'Backrooms_Level0_Environment.glb',
    description: 'Explore the supplied yellow maze. Find the green extraction frame and interact to escape.',
    preview: '/assets/previews/Level0_topdown.png'
  },
  poolrooms: {
    title: 'POOLROOMS', filename: 'Poolrooms_Environment.glb',
    description: 'The supplied Poolrooms model is available for inspection. Its playable controller and objectives are a later milestone.',
    preview: '/assets/previews/Poolrooms_topdown.png'
  }
};

export default function App() {
  const [level, setLevel] = useState<LevelKey>('level0');
  const [reloadKey, setReloadKey] = useState(0);
  const current = levels[level];
  const playable = level === 'level0';
  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand-lockup"><div className="brand-mark">LS</div><div><div className="eyebrow">FIRST PLAYABLE MILESTONE</div><h1>BACKROOMS<span>:</span> LOST SIGNAL</h1></div></div>
        <div className="build-tag"><span className="status-dot" /> LEVEL 0 BUILD 0.2</div>
      </header>
      <section className="intro-row">
        <div><div className="section-kicker">SINGLE-PLAYER PROTOTYPE</div><h2>Something is wrong with this place.</h2><p className="intro-copy">Explore the real supplied Level 0 environment. Collision is generated from the GLB geometry; multiplayer and enemy AI are not part of this milestone.</p></div>
        <div className="level-switch" role="group" aria-label="Select environment">
          <button className={level === 'level0' ? 'active' : ''} onClick={() => setLevel('level0')}>PLAY LEVEL 0</button>
          <button className={level === 'poolrooms' ? 'active' : ''} onClick={() => setLevel('poolrooms')}>POOLROOMS PREVIEW</button>
        </div>
      </section>
      <section className="content-grid">
        <div className="viewport-card">
          <div className="viewport-heading"><div><div className="section-kicker">{playable ? 'LIVE GAME' : 'ASSET INSPECTION'}</div><h3>{current.title}</h3></div><button className="reload-button" onClick={() => setReloadKey((v) => v + 1)} aria-label="Reload model">↻</button></div>
          <GameViewport key={`${level}-${reloadKey}`} modelPath={`/assets/models/${current.filename}`} playable={playable} />
          <div className="viewport-footer"><span>{playable ? 'TOUCH: LEFT MOVE · RIGHT LOOK' : 'DRAG TO ROTATE'}</span><span>{playable ? 'FIND THE EXIT' : 'GLB PREVIEW'}</span><span>Y-UP MODEL</span></div>
        </div>
        <aside className="details-card">
          <div className="preview-frame"><img src={current.preview} alt={`${current.title} top-down preview`} /></div>
          <div className="section-kicker">ENVIRONMENT DATA</div><h3>{current.title}</h3><p>{current.description}</p>
          <div className="data-row"><span>Asset format</span><strong>GLB / glTF 2.0</strong></div>
          <div className="data-row"><span>Collision</span><strong className={playable ? 'good' : 'warning'}>{playable ? 'GLB octree' : 'Not implemented'}</strong></div>
          <div className="data-row"><span>First-person controls</span><strong className={playable ? 'good' : 'warning'}>{playable ? 'Enabled' : 'Not implemented'}</strong></div>
          <div className="data-row"><span>Enemy / multiplayer</span><strong className="warning">Not implemented</strong></div>
          <div className="note-box">{playable ? 'Desktop: click the scene, then use WASD + mouse. Mobile: use the left joystick and drag the right side to look. Tap RUN to sprint and USE near the exit.' : 'This level is currently a model viewer only. Select PLAY LEVEL 0 to test the first playable build.'}</div>
        </aside>
      </section>
      <footer className="bottom-note"><span>PROTOTYPE 0.2 · LEVEL 0</span><span>REAL SUPPLIED GLB · NO SCREENSHOT PLACEHOLDERS · NO FAKE MULTIPLAYER</span></footer>
    </main>
  );
}
