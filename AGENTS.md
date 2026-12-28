# AGENTS.md

Guide for contributors and coding agents forking or modifying Lumiose-Pad.

This project is released as-is with no upstream maintenance. Everything below explains how to run, edit, and rebuild it on your own.

## Architecture

- `lumiose_pad.py`: Local HTTP server (`127.0.0.1:5056`) using only the Python standard library. Serves `templates/index.html`, `/static/*`, and JSON endpoints:
  - `GET /api/bootstrap`: returns `data/*.json` cached in `BOOTSTRAP_BYTES` at server startup.
  - `GET /api/save`: reads the configured `main` save file via `save_reader.py`, enriches bag items from `data/items_db.json`, and evaluates achievements via `achievements.py`.
  - `POST /api/browse-save`: opens the native Win32 file picker (`comdlg32.GetOpenFileNameW`) and saves the chosen path to `config.json`.
  - `POST /api/lang`: persists `"ru"` or `"en"` to `config.json` (used by `overlay_toast.py` and the file picker).
  - `POST /api/test-overlay`, `POST /api/focus`: desktop-mode callbacks registered by `desktop_app.py`.
- `desktop_app.py`: Windows desktop wrapper. Runs `lumiose_pad.py` in a background thread, opens an Edge WebView2 window (`pywebview`), registers a system tray icon (`pystray`), enforces single-instance via a Win32 mutex, and starts the achievement overlay watcher.
- `save_reader.py`: Read-only `SwishCrypto` + `SAV9ZA` parser. Decrypts `WANTED_BLOCKS` (party, box, Pokédex, bag, money, coordinates, street name, quests, Mable research, Z-A Royale). Never opens the save file for writing.
- `achievements.py`: Computes 61 achievements in Russian and English from the decrypted save dict.
- `overlay_toast.py`: Click-through topmost Windows toast rendered with Pillow + Tkinter (`AchievementOverlay`) and a 2-second save polling thread (`SaveAchievementWatcher`) that stores unlocked IDs per save in `achievements_state.json`.
- `templates/index.html`: Single-page app shell.
- `static/lumiose-theme.css`: Complete stylesheet (dark graphite neutral ramp, 4px spacing grid, Pokémon type accent bars, offline Leaflet overrides).
- `static/icons.js`: Offline SVG icon set (`ico(name, size)`) and achievement icon mapping (`achIconName(id)`).
- `static/i18n.js`: Russian and English UI strings (`I18N.ru`, `I18N.en`), `t(key, vars)`, and `locField(obj, ruKey, enKey)`.
- `static/app.js`: All frontend views, state, filtering, team scoring, map markers, and URL routing.
- `static/vendor/`: Bundled Leaflet (`leaflet.js`, `leaflet.css`).
- `data/`: Static JSON databases (`pokedex.json`, `moves.json`, `zones.json`, `megas.json`, `shops.json`, `items_db.json`, `guides.json`).
- `scripts/fetch_sprites.py`: Downloads Pokémon PNG artwork from PokéAPI into `static/pokemon/`.

## Local development

### Browser-only mode (Python standard library only)

```powershell
python scripts/fetch_sprites.py
python lumiose_pad.py
```

Set `LUMIOSE_NO_BROWSER=1` to start the server without opening a browser tab.

### Full desktop app (with WebView2, tray, and overlay)

Using standard Python `venv` and `pip` (Python 3.10+):

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install pywebview pystray pillow
python desktop_app.py
```

If you already use `uv`, `uv sync` and `uv run python desktop_app.py` also work via `pyproject.toml`.

### Rebuilding `Lumiose-Pad.exe`

Install PyInstaller into your active environment (`pip install pyinstaller` or `uv sync`), then run:

```powershell
build_exe.bat
```

`build_exe.bat` compiles `desktop_app.py` into `Lumiose-Pad.exe` in the project root. At runtime, `Lumiose-Pad.exe` loads `data/`, `static/`, and `templates/` from the folder next to the executable.

## Conventions and gotchas

1. **Read-only save handling.** Keep `save_reader.py` strictly read-only. Never write to or modify the user's `main` save file.
2. **Restart server after `data/*.json` edits.** `lumiose_pad.py` loads all JSON files in `data/` once into `BOOTSTRAP_BYTES` on startup. Restart the server to see changes to `guides.json`, `zones.json`, `shops.json`, or `pokedex.json`.
3. **Cache busting for WebView2.** Edge WebView2 can cache CSS/JS aggressively. When editing `static/lumiose-theme.css`, `static/icons.js`, `static/i18n.js`, or `static/app.js`, bump the `?v=` query parameter in `templates/index.html`.
4. **Bilingual parity.** Keep `I18N.ru` and `I18N.en` in `static/i18n.js`, plus `ACH_EN` and `defs` in `achievements.py`, in sync when adding or renaming UI strings.
5. **Testing with another emulator or save version.** If a fork targets a newer PokeZ-ARecomp version or an emulator, check the `SAV9ZA` block keys (`K_*` constants) and auto-detection paths in `save_reader.py`.
6. **Linting.** Optional `ruff` config is in `pyproject.toml` (`ruff check .`).
