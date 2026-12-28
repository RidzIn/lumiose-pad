"""
Download Pokémon official artwork sprites referenced by data/pokedex.json
from PokéAPI into static/pokemon/{id}.png (skips already downloaded files).

Usage:
    uv run python scripts/fetch_sprites.py
"""
import json
import os
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
IMG_DIR = os.path.join(ROOT, "static", "pokemon")
UA = {"User-Agent": "LumiosePad-SpriteFetcher/1.0"}


def collect_species_ids() -> list[int]:
    ids = set()
    with open(os.path.join(DATA_DIR, "pokedex.json"), "r", encoding="utf-8") as f:
        dex = json.load(f)
    for p in dex:
        if p.get("id"):
            ids.add(int(p["id"]))
        for step in p.get("evo_chain") or []:
            if step.get("id"):
                ids.add(int(step["id"]))
    return sorted(ids)


def download_sprite(pid: int) -> tuple[int, str]:
    out = os.path.join(IMG_DIR, f"{pid}.png")
    if os.path.isfile(out) and os.path.getsize(out) > 1000:
        return pid, "cached"
    url = f"https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/{pid}.png"
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=20) as r:
                data = r.read()
            with open(out, "wb") as f:
                f.write(data)
            return pid, "downloaded"
        except Exception:
            time.sleep(0.5 * (attempt + 1))
    return pid, "failed"


def main():
    os.makedirs(IMG_DIR, exist_ok=True)
    ids = collect_species_ids()
    print(f"Checking sprites for {len(ids)} Pokémon...")
    t0 = time.time()
    counts = {"cached": 0, "downloaded": 0, "failed": 0}
    with ThreadPoolExecutor(max_workers=16) as ex:
        for pid, status in ex.map(download_sprite, ids):
            counts[status] += 1
            if status == "failed":
                print(f"  WARN: failed to download sprite #{pid}")
    print(
        f"Done in {time.time() - t0:.1f}s — "
        f"downloaded: {counts['downloaded']}, cached: {counts['cached']}, failed: {counts['failed']}"
    )


if __name__ == "__main__":
    main()
