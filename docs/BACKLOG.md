# Backlog & Future Features — BACKROOMS: LOST SIGNAL

> Items recorded here are explicitly **deferred beyond Version 1** (Section 28) or belong to later milestones. Do NOT implement them prematurely.

## Post-Version 1 Roadmap Ideas
- **Additional Levels**:
  - Poolrooms full playable level (objectives, water physics/materials, pool ambience).
  - Parking garage / subterranean concrete level.
  - Original Iranian-inspired liminal spaces (architecture, tiles, lighting, acoustic ambience).
- **Narrative & Single-Player Depth**:
  - Story mode & chapters.
  - Environmental lore notes & readable documents (bilingual `fa` / `en`).
  - Character dialogue & audio logs.
  - Persistent story save system.
- **Social & Online Services**:
  - Real spatial proximity voice chat (replacing the `VoiceManager` v1 placeholder).
  - Player accounts & persistent profiles.
  - Leaderboards & speedrun/survival stats.
  - Automated matchmaking service.
  - Additional game modes & non-combat cosmetic customization.

## Technical Improvement Ideas (Non-Blocking)
- Add automated headless browser smoke test script when Chromium/Playwright is available in CI.
- Evaluate KTX2 / Basis Universal texture compression if total bundle size approaches the 150 MB Android target.
- Evaluate WebGPU/TSL path only as an optional progressive enhancement after WebGL2 Android 30 FPS stability is proven.
