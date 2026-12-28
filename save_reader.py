"""
Read-only SwishCrypto + SAV9ZA live save reader for Pokémon Legends: Z-A.
Credits: SAV9ZA block keys & SwishCrypto structure based on PKHeX (kwsch).

Reads Trainer Name, Money, Street Name, Player Coordinates (Map, X, Z, Y),
Pokédex Caught/Seen, Party (up to 6 PA9 with IVs, Nature/Mint, Alpha, Shiny, Level),
Poke Box (with Box # and Slot #), and Bag from the configured SAV9ZA `main` save file.
"""
import glob
import hashlib
import json
import os
import struct
import sys
import threading
import time


def _get_app_dir() -> str:
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


CONFIG_PATH = os.path.join(_get_app_dir(), "config.json")

STATIC_XORPAD = bytes([
    0xA0, 0x92, 0xD1, 0x06, 0x07, 0xDB, 0x32, 0xA1, 0xAE, 0x01, 0xF5, 0xC5, 0x1E, 0x84, 0x4F, 0xE3,
    0x53, 0xCA, 0x37, 0xF4, 0xA7, 0xB0, 0x4D, 0xA0, 0x18, 0xB7, 0xC2, 0x97, 0xDA, 0x5F, 0x53, 0x2B,
    0x75, 0xFA, 0x48, 0x16, 0xF8, 0xD4, 0x8A, 0x6F, 0x61, 0x05, 0xF4, 0xE2, 0xFD, 0x04, 0xB5, 0xA3,
    0x0F, 0xFC, 0x44, 0x92, 0xCB, 0x32, 0xE6, 0x1B, 0xB9, 0xB1, 0x2E, 0x01, 0xB0, 0x56, 0x53, 0x36,
    0xD2, 0xD1, 0x50, 0x3D, 0xDE, 0x5B, 0x2E, 0x0E, 0x52, 0xFD, 0xDF, 0x2F, 0x7B, 0xCA, 0x63, 0x50,
    0xA4, 0x67, 0x5D, 0x23, 0x17, 0xC0, 0x52, 0xE1, 0xA6, 0x30, 0x7C, 0x2B, 0xB6, 0x70, 0x36, 0x5B,
    0x2A, 0x27, 0x69, 0x33, 0xF5, 0x63, 0x7B, 0x36, 0x3F, 0x26, 0x9B, 0xA3, 0xED, 0x7A, 0x53, 0x00,
    0xA4, 0x48, 0xB3, 0x50, 0x9E, 0x14, 0xA0, 0x52, 0xDE, 0x7E, 0x10, 0x2B, 0x1B, 0x77, 0x6E,
])

INTRO_HASH = bytes([
    0x9E, 0xC9, 0x9C, 0xD7, 0x0E, 0xD3, 0x3C, 0x44, 0xFB, 0x93, 0x03, 0xDC, 0xEB, 0x39, 0xB4, 0x2A,
    0x19, 0x47, 0xE9, 0x63, 0x4B, 0xA2, 0x33, 0x44, 0x16, 0xBF, 0x82, 0xA2, 0xBA, 0x63, 0x55, 0xB6,
    0x3D, 0x9D, 0xF2, 0x4B, 0x5F, 0x7B, 0x6A, 0xB2, 0x62, 0x1D, 0xC2, 0x1B, 0x68, 0xE5, 0xC8, 0xB5,
    0x3A, 0x05, 0x90, 0x00, 0xE8, 0xA8, 0x10, 0x3D, 0xE2, 0xEC, 0xF0, 0x0C, 0xB2, 0xED, 0x4F, 0x6D,
])

OUTRO_HASH = bytes([
    0xD6, 0xC0, 0x1C, 0x59, 0x8B, 0xC8, 0xB8, 0xCB, 0x46, 0xE1, 0x53, 0xFC, 0x82, 0x8C, 0x75, 0x75,
    0x13, 0xE0, 0x45, 0xDF, 0x32, 0x69, 0x3C, 0x75, 0xF0, 0x59, 0xF8, 0xD9, 0xA2, 0x5F, 0xB2, 0x17,
    0xE0, 0x80, 0x52, 0xDB, 0xEA, 0x89, 0x73, 0x99, 0x75, 0x79, 0xAF, 0xCB, 0x2E, 0x80, 0x07, 0xE6,
    0xF1, 0x26, 0xE0, 0x03, 0x0A, 0xE6, 0x6F, 0xF6, 0x41, 0xBF, 0x7E, 0x59, 0xC2, 0xAE, 0x55, 0xFD,
])

BLOCK_POS = [
    [0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 3, 1, 2], [0, 2, 3, 1], [0, 3, 2, 1],
    [1, 0, 2, 3], [1, 0, 3, 2], [2, 0, 1, 3], [3, 0, 1, 2], [2, 0, 3, 1], [3, 0, 2, 1],
    [1, 2, 0, 3], [1, 3, 0, 2], [2, 1, 0, 3], [3, 1, 0, 2], [2, 3, 0, 1], [3, 2, 0, 1],
    [1, 2, 3, 0], [1, 3, 2, 0], [2, 1, 3, 0], [3, 1, 2, 0], [2, 3, 1, 0], [3, 2, 1, 0],
]

NATURES = [
    (None, None), ("atk", "def"), ("atk", "spe"), ("atk", "spa"), ("atk", "spd"),
    ("def", "atk"), (None, None), ("def", "spe"), ("def", "spa"), ("def", "spd"),
    ("spe", "atk"), ("spe", "def"), (None, None), ("spe", "spa"), ("spe", "spd"),
    ("spa", "atk"), ("spa", "def"), ("spa", "spe"), (None, None), ("spa", "spd"),
    ("spd", "atk"), ("spd", "def"), ("spd", "spe"), ("spd", "spa"), (None, None),
]

SUB_SZ = {8: 1, 9: 2, 10: 4, 11: 8, 12: 1, 13: 2, 14: 4, 15: 8, 16: 4, 17: 8}

# SAV9ZA Block Keys (PKHeX SaveBlockAccessor9ZA)
K_BOX = 0x0D66012C
K_PARTY = 0x3AA1A9AD
K_MYSTATUS = 0xE3E89BD1
K_POKEDEX = 0x2D87BE5C
K_MONEY = 0x4F35D0DD
K_COORDINATES = 0x910D381F
K_STREETNAME = 0xBCCE00D6
K_STATUS_MABLE = 0x85DBDCE9
K_INFINITE_ROYALE = 0x8929BFB6
K_EVENT_WORK_QUEST = 0xB9B223B9
K_ITEM = 0x21C9BD44

WANTED_BLOCKS = frozenset({
    K_BOX, K_PARTY, K_MYSTATUS, K_POKEDEX, K_MONEY,
    K_COORDINATES, K_STREETNAME, K_STATUS_MABLE,
    K_INFINITE_ROYALE, K_EVENT_WORK_QUEST, K_ITEM,
})

# Signature keys unique to Pokémon Legends: Z-A (used to validate auto-detected saves)
ZA_SIGNATURE_KEYS = frozenset({K_STATUS_MABLE, K_INFINITE_ROYALE, K_STREETNAME})


def compute_swish_hash(body: bytes) -> bytes:
    h = hashlib.sha256()
    h.update(INTRO_HASH)
    h.update(body)
    h.update(OUTRO_HASH)
    return h.digest()


def _fast_static_xor(data: bytes) -> bytes:
    """XOR `data` with repeating 127-byte STATIC_XORPAD using C-speed big-int XOR."""
    n = len(data)
    if n == 0:
        return b""
    reps, rem = divmod(n, 127)
    pad = STATIC_XORPAD * reps + STATIC_XORPAD[:rem]
    res = int.from_bytes(data, "little") ^ int.from_bytes(pad, "little")
    return res.to_bytes(n, "little")


class SCXorShift32:
    __slots__ = ("state", "counter")

    def __init__(self, seed: int):
        pop = seed.bit_count()
        for _ in range(pop):
            seed ^= (seed << 2) & 0xFFFFFFFF
            seed ^= (seed >> 15) & 0xFFFFFFFF
            seed ^= (seed << 13) & 0xFFFFFFFF
        self.state = seed
        self.counter = 0

    def next(self) -> int:
        c = self.counter
        s = self.state
        res = (s >> (c << 3)) & 0xFF
        if c == 3:
            s ^= (s << 2) & 0xFFFFFFFF
            s ^= (s >> 15) & 0xFFFFFFFF
            s ^= (s << 13) & 0xFFFFFFFF
            self.state = s
            self.counter = 0
        else:
            self.counter = c + 1
        return res

    def next32(self) -> int:
        return self.next() | (self.next() << 8) | (self.next() << 16) | (self.next() << 24)

    def decrypt_bytes(self, src: memoryview) -> bytes:
        """Decrypt a slice using 32-bit word-level keystream generation."""
        n = len(src)
        if n == 0:
            return b""
        out = bytearray(n)
        idx = 0
        # Align to counter == 0
        while idx < n and self.counter != 0:
            out[idx] = src[idx] ^ self.next()
            idx += 1
        # Bulk 4-byte XOR loop
        s = self.state
        end4 = n - ((n - idx) & 3)
        pack_into = struct.pack_into
        unpack_from = struct.unpack_from
        while idx < end4:
            pack_into("<I", out, idx, unpack_from("<I", src, idx)[0] ^ s)
            s ^= (s << 2) & 0xFFFFFFFF
            s ^= (s >> 15) & 0xFFFFFFFF
            s ^= (s << 13) & 0xFFFFFFFF
            idx += 4
        self.state = s
        self.counter = 0
        # Remaining 0..3 bytes
        while idx < n:
            out[idx] = src[idx] ^ self.next()
            idx += 1
        return bytes(out)


def _is_valid_za_save(path: str) -> bool:
    """Quickly verify that a candidate `main` file is a genuine SAV9ZA save."""
    try:
        if not os.path.isfile(path) or os.path.getsize(path) < 200_000:
            return False
        with open(path, "rb") as f:
            data = f.read()
        if len(data) < 1056:
            return False
        body, footer = data[:-32], data[-32:]
        if compute_swish_hash(body) != footer:
            return False
        dec = _fast_static_xor(body)
        n = len(dec)
        pos = 0
        matched = 0
        while pos + 5 <= n:
            key = struct.unpack_from("<I", dec, pos)[0]
            pos += 4
            xk = SCXorShift32(key)
            btype = dec[pos] ^ xk.next()
            pos += 1
            if key in ZA_SIGNATURE_KEYS:
                matched += 1
                if matched >= 2:
                    return True
            if btype in (1, 2, 3):
                continue
            elif btype == 4:
                blen = struct.unpack_from("<I", dec, pos)[0] ^ xk.next32()
                pos += 4 + blen
            elif btype == 5:
                cnt = struct.unpack_from("<I", dec, pos)[0] ^ xk.next32()
                pos += 4
                sub = dec[pos] ^ xk.next()
                pos += 1 + SUB_SZ[sub] * cnt
            elif btype in SUB_SZ:
                pos += SUB_SZ[btype]
            else:
                break
        return matched >= 2
    except Exception:
        return False


def _autodetect_save_path() -> str:
    """Attempt to locate a valid Pokémon Legends: Z-A SAV9ZA `main` save file automatically."""
    candidates = []
    appdata = os.environ.get("APPDATA", "")
    if appdata:
        patterns = [
            os.path.join(appdata, "Ryujinx", "bis", "user", "save", "*", "*", "main"),
            os.path.join(appdata, "yuzu", "nand", "user", "save", "*", "*", "0100F43008C44000", "main"),
            os.path.join(appdata, "eden", "nand", "user", "save", "*", "*", "0100F43008C44000", "main"),
            os.path.join(appdata, "citron", "nand", "user", "save", "*", "*", "0100F43008C44000", "main"),
            os.path.join(appdata, "sudachi", "nand", "user", "save", "*", "*", "0100F43008C44000", "main"),
        ]
        for pat in patterns:
            candidates.extend(glob.glob(pat))

    # Also check portable save folder next to the app
    app_dir = _get_app_dir()
    parent = os.path.dirname(app_dir)
    for rel in (
        os.path.join(app_dir, "save", "save_0", "main"),
        os.path.join(parent, "save", "save_0", "main"),
    ):
        if os.path.isfile(rel):
            candidates.append(rel)

    valid = [p for p in candidates if os.path.isfile(p) and os.path.getsize(p) >= 200_000]
    valid.sort(key=lambda p: os.path.getmtime(p), reverse=True)
    for p in valid:
        if _is_valid_za_save(p):
            return p
    return ""


def get_save_path() -> str:
    env_p = os.environ.get("LUMIOSE_SAVE_PATH", "").strip()
    if env_p and os.path.isfile(env_p):
        return env_p
    if os.path.isfile(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                cfg = json.load(f)
            sp = str(cfg.get("save_path", "")).strip()
            if sp:
                return sp
        except Exception:
            pass
    detected = _autodetect_save_path()
    if detected:
        return detected
    return ""


def get_lang() -> str:
    if os.path.isfile(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                cfg = json.load(f)
            lang = str(cfg.get("lang", "")).strip().lower()
            if lang in ("ru", "en"):
                return lang
        except Exception:
            pass
    return "ru"


def set_lang(lang: str) -> str:
    cleaned = "en" if str(lang or "").strip().lower() == "en" else "ru"
    cfg = {}
    if os.path.isfile(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                cfg = json.load(f)
        except Exception:
            cfg = {}
    cfg["lang"] = cleaned
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    return cleaned


def set_save_path(new_path: str) -> str:
    cleaned = str(new_path or "").strip().strip('"')
    cfg = {}
    if os.path.isfile(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                cfg = json.load(f)
        except Exception:
            cfg = {}
    cfg["save_path"] = cleaned
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    with _cache_lock:
        _cache["key"] = None
        _cache["payload"] = None
    return cleaned


_cache_lock = threading.Lock()
_cache = {"key": None, "payload": None}


def _error_payload(reason: str, save_path: str = "") -> dict:
    return {
        "ok": False,
        "reason": reason,
        "save_path": save_path or "",
        "save_id": "",
        "caught": [],
        "seen": [],
        "party": [],
        "box": [],
        "bag": [],
    }


def decrypt_pa9(raw: bytes, pokedex_by_id: dict):
    """Decrypt a 344-byte (SIZE_8PARTY) PA9 entry."""
    if len(raw) < 344:
        return None
    ec = struct.unpack_from("<I", raw, 0)[0]
    chk = struct.unpack_from("<H", raw, 6)[0]
    if ec == 0 and chk == 0:
        return None
    buf = bytearray(raw[:344])
    # Decrypt stored region 0x08..0x148 (4 blocks * 80 bytes = 320 bytes)
    seed = ec
    for off in range(8, 328, 2):
        seed = (seed * 0x41C64E6D + 0x6073) & 0xFFFFFFFF
        struct.pack_into("<H", buf, off, struct.unpack_from("<H", buf, off)[0] ^ (seed >> 16))
    # Verify checksum before unshuffle
    calc_chk = sum(struct.unpack_from("<H", buf, i)[0] for i in range(8, 328, 2)) & 0xFFFF
    if calc_chk != chk:
        return None
    # Decrypt party stats 0x148..0x158 (16 bytes)
    seed = ec
    for off in range(328, 344, 2):
        seed = (seed * 0x41C64E6D + 0x6073) & 0xFFFFFFFF
        struct.pack_into("<H", buf, off, struct.unpack_from("<H", buf, off)[0] ^ (seed >> 16))

    sv = ((ec >> 13) & 31) % 24
    order = BLOCK_POS[sv]
    unshuf = bytearray(buf[:8])
    for blk in range(4):
        src = order[blk]
        unshuf.extend(buf[8 + src * 80 : 8 + (src + 1) * 80])
    unshuf.extend(buf[328:344])

    species = struct.unpack_from("<H", unshuf, 0x08)[0]
    if species == 0 or species > 1025:
        return None
    tid = struct.unpack_from("<H", unshuf, 0x0C)[0]
    sid = struct.unpack_from("<H", unshuf, 0x0E)[0]
    pid = struct.unpack_from("<I", unshuf, 0x1C)[0]
    nat_idx = unshuf[0x21] if unshuf[0x21] < 25 else unshuf[0x20]  # StatAlignment (Mint) or Nature
    nat_up, nat_down = NATURES[nat_idx] if nat_idx < 25 else (None, None)
    is_alpha = unshuf[0x23] != 0
    shiny = ((tid ^ sid) ^ ((pid >> 16) ^ (pid & 0xFFFF))) < 16
    iv32 = struct.unpack_from("<I", unshuf, 0x8C)[0]
    ivs = {
        "hp": iv32 & 31,
        "atk": (iv32 >> 5) & 31,
        "def": (iv32 >> 10) & 31,
        "spa": (iv32 >> 20) & 31,
        "spd": (iv32 >> 25) & 31,
        "spe": (iv32 >> 15) & 31,
    }
    level = unshuf[0x148]
    pinfo = pokedex_by_id.get(species, {})
    return {
        "id": species,
        "mon_key": f"{ec:08x}:{pid:08x}",
        "name": pinfo.get("name", f"#{species}"),
        "types": pinfo.get("types", []),
        "level": level,
        "nature_up": nat_up,
        "nature_down": nat_down,
        "alpha": is_alpha,
        "shiny": shiny,
        "ivs": ivs,
        "iv_sum": sum(ivs.values()),
    }


def world_to_map_pct(map_name: str, x: float, y: float):
    """
    Map Lumiose City world coordinates (X, Y) to lumiose_map.png percentage (0..100).
    In Lumiose overworld ('t1'), Prism Tower is centered near (0, 0), city radius ~1150.
    In Station intro ('t1_ev001'), place marker at Lumiose Station (50%, 93%).
    """
    if map_name.startswith("t1_ev"):
        return 50.0, 93.0, "Вокзал Люмиос (Пролог)"
    # Lumiose overworld ('t1' and interiors): game world X/Y are inverted relative to map screen X/Y
    if abs(x) <= 2200 and abs(y) <= 2200:
        mx = max(6.0, min(94.0, 50.0 - (x / 1180.0) * 44.0))
        my = max(6.0, min(94.0, 50.0 - (y / 1180.0) * 44.0))
        return round(mx, 2), round(my, 2), "Люмиос-Сити"
    return 50.0, 50.0, map_name


def _read_verified_file(save_path: str) -> bytes:
    """Read save bytes and verify SwishCrypto SHA-256 footer, retrying briefly if game is mid-write."""
    last_data = b""
    for attempt in range(3):
        with open(save_path, "rb") as f:
            data = f.read()
        last_data = data
        if len(data) >= 1056 and compute_swish_hash(data[:-32]) == data[-32:]:
            return data
        if attempt < 2:
            time.sleep(0.12)
    return last_data


def read_za_save(pokedex_by_id: dict, save_path: str = None):
    if save_path is None:
        save_path = get_save_path()
    if not save_path or not os.path.isfile(save_path):
        return _error_payload("save main not found", save_path)

    try:
        st = os.stat(save_path)
        cache_key = (os.path.abspath(save_path), st.st_mtime, st.st_size)
    except OSError as e:
        return _error_payload(str(e), save_path)

    with _cache_lock:
        if _cache["key"] == cache_key and _cache["payload"] is not None:
            return _cache["payload"]

    try:
        data = _read_verified_file(save_path)
        n = len(data) - 32
        if n < 1024:
            return _error_payload("save too small", save_path)

        dec = _fast_static_xor(data[:n])
        dec_mv = memoryview(dec)
        pos = 0
        blocks = {}
        remaining = len(WANTED_BLOCKS)
        while pos + 5 <= n and remaining > 0:
            key = struct.unpack_from("<I", dec, pos)[0]
            pos += 4
            xk = SCXorShift32(key)
            btype = dec[pos] ^ xk.next()
            pos += 1
            wanted = key in WANTED_BLOCKS
            if btype in (1, 2, 3):
                if wanted:
                    blocks[key] = b""
                    remaining -= 1
            elif btype == 4:
                blen = struct.unpack_from("<I", dec, pos)[0] ^ xk.next32()
                pos += 4
                if wanted:
                    blocks[key] = xk.decrypt_bytes(dec_mv[pos : pos + blen])
                    remaining -= 1
                pos += blen
            elif btype == 5:
                cnt = struct.unpack_from("<I", dec, pos)[0] ^ xk.next32()
                pos += 4
                sub = dec[pos] ^ xk.next()
                pos += 1
                sz = SUB_SZ[sub] * cnt
                if wanted:
                    blocks[key] = xk.decrypt_bytes(dec_mv[pos : pos + sz])
                    remaining -= 1
                pos += sz
            elif btype in SUB_SZ:
                sz = SUB_SZ[btype]
                if wanted:
                    blocks[key] = xk.decrypt_bytes(dec_mv[pos : pos + sz])
                    remaining -= 1
                pos += sz
            else:
                break

        trainer = ""
        tid_sid = 0
        ms = blocks.get(K_MYSTATUS, b"")
        if len(ms) >= 0x2A:
            tid_sid = struct.unpack_from("<I", ms, 0)[0]
            trainer = ms[0x10:0x2A].decode("utf-16le", errors="ignore").split("\x00", 1)[0]

        # Stable per-save fingerprint (path + trainer ID) so switching saves doesn't spam achievements
        save_id = hashlib.sha256(f"{os.path.abspath(save_path).lower()}|{tid_sid}|{trainer}".encode("utf-8")).hexdigest()[:16]

        money = 0
        mb = blocks.get(K_MONEY, b"")
        if len(mb) >= 4:
            money = struct.unpack_from("<I", mb, 0)[0]

        street = ""
        sb = blocks.get(K_STREETNAME, b"")
        if sb:
            street = sb.decode("utf-16le", errors="ignore").split("\x00", 1)[0]

        coords = None
        cb = blocks.get(K_COORDINATES, b"")
        if len(cb) >= 0x2C:
            mname = cb[:0x20].split(b"\x00", 1)[0].decode("ascii", errors="ignore")
            cx, _cz, cy = struct.unpack_from("<3f", cb, 0x20)
            mx, my, area_label = world_to_map_pct(mname, cx, cy)
            coords = {
                "map": mname,
                "area": street or area_label,
                "x": round(cx, 1),
                "y": round(cy, 1),
                "map_x": mx,
                "map_y": my,
            }

        # Mable Research Status (LevelCurrent @ 0x00)
        mable_level = 0
        mab = blocks.get(K_STATUS_MABLE, b"")
        if len(mab) >= 4:
            mable_level = struct.unpack_from("<I", mab, 0)[0]

        # Infinite Z-A Royale (Wins @ 0x08, PrizeMedals @ 0x0C)
        royale_wins, royale_medals = 0, 0
        roy = blocks.get(K_INFINITE_ROYALE, b"")
        if len(roy) >= 16:
            royale_wins = struct.unpack_from("<I", roy, 8)[0]
            royale_medals = struct.unpack_from("<I", roy, 12)[0]

        # Story & Side Quests progressed (KEventWorkQuest: u64 key, u64 val where val > 0)
        quests_progressed = 0
        qw = blocks.get(K_EVENT_WORK_QUEST, b"")
        if qw:
            for off in range(0, len(qw) - 15, 16):
                k64, v64 = struct.unpack_from("<QQ", qw, off)
                if k64 != 0 and v64 > 0:
                    quests_progressed += 1

        # Pokédex (PokeDexEntry9a: SIZE = 0x84 = 132 bytes)
        caught = set()
        seen = set()
        zk = blocks.get(K_POKEDEX, b"")
        if zk:
            max_sp = min(1025, len(zk) // 0x84)
            for sp in range(1, max_sp):
                off = sp * 0x84
                fc = struct.unpack_from("<I", zk, off)[0]
                fs = struct.unpack_from("<I", zk, off + 4)[0]
                if fc:
                    caught.add(sp)
                if fs:
                    seen.add(sp)

        # Party (6 slots * 480 bytes)
        party = []
        pb = blocks.get(K_PARTY, b"")
        if pb:
            slot_sz = len(pb) // 6 if len(pb) >= 344 * 6 else 480
            for i in range(6):
                chunk = pb[i * slot_sz : i * slot_sz + 344]
                mon = decrypt_pa9(chunk, pokedex_by_id)
                if mon:
                    mon["source"] = "party"
                    caught.add(mon["id"])
                    party.append(mon)

        # Box (960 slots * 408 bytes, or 344 bytes)
        box = []
        bb = blocks.get(K_BOX, b"")
        if bb:
            slot_sz = 408 if len(bb) % 408 == 0 else 344
            for idx, off in enumerate(range(0, len(bb) - 343, slot_sz)):
                mon = decrypt_pa9(bb[off : off + 344], pokedex_by_id)
                if mon:
                    mon["source"] = "box"
                    mon["box_num"] = idx // 30 + 1
                    mon["box_pos"] = idx % 30 + 1
                    caught.add(mon["id"])
                    box.append(mon)

        # Bag / Items (SAV9ZA: 3000 valid slots * 16 bytes; slots 3000..3007 are footer)
        bag = []
        ib = blocks.get(K_ITEM, b"")
        if ib:
            max_items = min(3000, len(ib) // 16)
            for iid in range(max_items):
                pocket, count, _flags, _ = struct.unpack_from("<4I", ib, iid * 16)
                if count > 0:
                    bag.append({"id": iid, "pocket": pocket, "count": count})

        payload = {
            "ok": True,
            "save_id": save_id,
            "trainer": trainer,
            "money": money,
            "coords": coords,
            "mtime": st.st_mtime,
            "mable_level": mable_level,
            "royale_wins": royale_wins,
            "royale_medals": royale_medals,
            "quests_progressed": quests_progressed,
            "caught": sorted(caught),
            "seen": sorted(seen),
            "party": party,
            "box": box,
            "bag": bag,
        }
        with _cache_lock:
            _cache["key"] = cache_key
            _cache["payload"] = payload
        return payload
    except Exception as e:
        return _error_payload(str(e), save_path)


if __name__ == "__main__":
    dex_path = os.path.join(_get_app_dir(), "data", "pokedex.json")
    with open(dex_path, encoding="utf-8") as f:
        dex = {p["id"]: p for p in json.load(f)}
    res = read_za_save(dex)
    print(json.dumps(res, ensure_ascii=False, indent=2))
