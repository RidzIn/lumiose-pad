# Lumiose-Pad

Personal desktop companion for Pokémon Legends: Z-A on Windows.

I built this tool for my own playthrough and am sharing it free and open-source as-is. I have no commercial goals for it and do not plan to maintain it, handle issues, or merge pull requests. Feel free to fork it, fix bugs, and change anything you want.

Shoutout to [PokeZ-ARecomp](https://github.com/Hexveil404/PokeZ-ARecomp). That is the recomp I played on and built this tool against.

![Lumiose City interactive map](docs/screenshots/map.png)

## Compatibility

Tested on Windows 11 with **Pokémon Legends: Z-A v1.0.0 (base game, no DLC)** running on **PokeZ-ARecomp v0.1.33** (`save/save_0/main`).

I did not test newer game updates (2.0.0+), the Mega Dimension DLC, Nintendo Switch save dumps, or emulators (Ryujinx, Eden, Yuzu, Citron, Sudachi). The static databases cover the base game (232 Pokémon, 66 Mega Evolutions), and the parser reads standard `SAV9ZA` `main` files, so other setups may work or may need changes in a fork.

## What it does

- **Lumiose City map.** Displays all 20 Wild Zones with day and night spawn tags, live player coordinates, Pokémon search, and caught progress per zone. Uses bundled Leaflet and works offline.
- **Party and box tracker.** Shows your active party with IV bars, optional team synergy score (STAB coverage gaps and shared weaknesses), and all unique owned Pokémon with their Poké Box number and slot.
- **Team builder.** Builds 6-Pokémon presets from your owned pool, checks type synergy and STAB gaps, and saves presets locally.
- **Evolutions and inventory.** Lists Party and Box Pokémon ready to evolve next based on level and bag items. Reads all 8 bag pockets and includes a reference for all 16 evolution stones and items.
- **Lumiose shops.** Lists stock and prices across 8 city shops with an In Bag indicator synced from your save.
- **Pokédex and Mega Evolutions.** Shows base stats, evolution chains, inherited pre-evolution moves, type matchups, and all 66 base Mega Evolutions with stone locations.
- **Achievements and overlay.** Tracks 61 achievements from your save file. In `Lumiose-Pad.exe`, newly unlocked achievements slide in over the game window with a chime.
- **Anti-spoiler and RU / EN toggle.** Hides uncaught Pokémon across all tabs and switches the interface, guides, shops, achievements, and overlay between Russian and English.
- **Type calculator and guides.** Includes a 1-type and 2-type defense calculator, an 18×18 type chart, combat basics, and a damage formula guide for `C+` Plus Moves.

## Screenshots

| My Pokémon and party IVs | Pokédex Z-A |
| --- | --- |
| ![My Pokémon and party IVs](docs/screenshots/team.png) | ![Pokédex Z-A](docs/screenshots/pokedex.png) |

| Achievements |
| --- |
| ![Achievements](docs/screenshots/achievements.png) |

## Usage

### Desktop app (`Lumiose-Pad.exe`)

1. Download the release archive and keep `data/`, `static/`, and `templates/` in the same folder as `Lumiose-Pad.exe`.
2. Run `Lumiose-Pad.exe`.
3. Click `Save` in the top-right bar and select your `main` save file (for PokeZ-ARecomp, this is `save/save_0/main`). The path is saved to `config.json`.
4. Closing the window minimizes the app to the Windows system tray so the achievement overlay keeps running. Launching `Lumiose-Pad.exe` again focuses the existing window.

### Browser-only mode (no extra packages)

If you have Python 3.10+ installed and do not need the desktop window or in-game overlay, the web server uses only the Python standard library:

```powershell
python scripts/fetch_sprites.py   # Optional: downloads Pokémon artwork from PokéAPI into static/pokemon/
python lumiose_pad.py             # Opens http://127.0.0.1:5056 in your browser
```

### Modifying or forking

See [AGENTS.md](AGENTS.md) for the codebase layout, desktop dependency setup, PyInstaller build steps, and notes for contributors or coding agents.

## Save safety and privacy

- **Read-only.** Lumiose-Pad only reads your `main` save file and never writes to it.
- **Local only.** The server binds to `127.0.0.1:5056` and sends no save data over the network.
- **Local files ignored by git.** `config.json`, `achievements_state.json`, and `static/pokemon/` are listed in `.gitignore`.

## Credits and license

- [PokeZ-ARecomp](https://github.com/Hexveil404/PokeZ-ARecomp) by Hexveil404.
- `SAV9ZA` block keys and `SwishCrypto` decryption research from [PKHeX](https://github.com/kwsch/PKHeX) (kwsch).
- Pokémon artwork fetched on demand from [PokéAPI](https://pokeapi.co/) via `scripts/fetch_sprites.py`.
- Licensed under the [MIT License](LICENSE). Unofficial fan-made tool. Pokémon and Pokémon Legends: Z-A are trademarks of Nintendo, Creatures Inc., and GAME FREAK inc.
