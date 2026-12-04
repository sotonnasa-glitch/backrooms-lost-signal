# Production Assets Needed — BACKROOMS: LOST SIGNAL

> Prefer optimized `.glb` (glTF 2.0 binary) models and textures <= 1024×1024 for Android performance. All production assets must be original, CC0, MIT, Apache, or explicitly licensed.

## 1. Modular 3D Environment Models (`public/assets/models/modular/`)

| Category | Recommended Filename | Destination Folder | Notes |
|---|---|---|---|
| Modular wall kit (straight, corner, T-junction, end-cap) | `level0_wall_straight.glb`, `level0_wall_corner.glb` | `public/assets/models/modular/` | ~3.0m height, baseboard trim, shared UV scale |
| Floor tiles | `level0_floor_tile_4x4.glb` | `public/assets/models/modular/` | 4×4m instanced modular tile |
| Ceiling tiles | `level0_ceiling_tile_4x4.glb` | `public/assets/models/modular/` | Drop-ceiling grid aligned to 4×4m cells |
| Fluorescent light models | `level0_fluorescent_panel.glb` | `public/assets/models/modular/` | Recessed diffuser + frame (instanced) |
| Doors and openings | `level0_doorless_opening.glb`, `level0_exit_panel.glb` | `public/assets/models/modular/` | Doorless archway (>=1m opening) + extraction panel |
| Pillars | `level0_pillar.glb` | `public/assets/models/modular/` | Wallpaper-clad column with baseboard |
| Gameplay pickups & entity | `pickup_power_cell.glb`, `pickup_battery.glb`, `pickup_almond_water.glb`, `entity_wanderer.glb` | `public/assets/models/props/` | Low-poly optimized silhouettes, zero gore |

## 2. PBR Environment Textures (`public/assets/textures/pbr/`)

| Category | Recommended Filename | Destination Folder | Max Resolution |
|---|---|---|---|
| PBR wallpaper material (albedo, normal, roughness, AO) | `yellow_wallpaper_albedo.png`, `yellow_wallpaper_normal.png`, `yellow_wallpaper_roughness.png`, `yellow_wallpaper_ao.png` | `public/assets/textures/pbr/` | 1024×1024 |
| PBR damp carpet material (albedo, normal, roughness, AO) | `brown_carpet_albedo.png`, `brown_carpet_normal.png`, `brown_carpet_roughness.png`, `brown_carpet_ao.png` | `public/assets/textures/pbr/` | 1024×1024 |
| Ceiling material (albedo, normal, roughness) | `drop_ceiling_albedo.png`, `drop_ceiling_normal.png`, `drop_ceiling_roughness.png` | `public/assets/textures/pbr/` | 1024×1024 |
| Normal maps (shared / surface detail) | `baseboard_normal.png`, `water_ripple_normal.png` | `public/assets/textures/pbr/` | 512×512–1024×1024 |
| Roughness maps (shared / stains) | `damp_stain_roughness.png`, `pool_tiles_roughness.png` | `public/assets/textures/pbr/` | 512×512–1024×1024 |

## 3. Audio Assets (`public/assets/audio/`)

| Category | Recommended Filename | Destination Folder | Format |
|---|---|---|---|
| Footsteps (carpet walk & sprint variations) | `footstep_carpet_walk_01..04.ogg`, `footstep_carpet_sprint_01..04.ogg` | `public/assets/audio/footsteps/` | OGG / WAV (mono for 3D spatialization) |
| Ambient hum | `ambient_fluorescent_hum_loop.ogg` | `public/assets/audio/ambient/` | Seamless loop |
| Distant building sounds | `distant_ac_rumble.ogg`, `distant_metal_creak_01..03.ogg`, `distant_footstep_echo.ogg` | `public/assets/audio/ambient/` | Non-intrusive liminal ambience |
| Entity audio | `wanderer_footstep.ogg`, `wanderer_rumble.ogg`, `wanderer_chase_stinger.ogg` | `public/assets/audio/entity/` | Warning cues (non-jumpscare) |
| UI & interaction sounds | `ui_click.ogg`, `ui_hover.ogg`, `flashlight_toggle.ogg`, `pickup_item.ogg`, `exit_power_on.ogg` | `public/assets/audio/ui/` | Short crisp cues |

## 4. Fonts (`public/assets/fonts/`)

| Asset | Recommended Filename | Destination Folder | License |
|---|---|---|---|
| Persian UI Font (Vazirmatn) | `Vazirmatn-Regular.woff2`, `Vazirmatn-Medium.woff2`, `Vazirmatn-Bold.woff2` | `public/assets/fonts/` | SIL Open Font License (OFL 1.1) — verify LICENSE file on inclusion in `M1` |
