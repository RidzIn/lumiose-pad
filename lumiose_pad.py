"""
Lumiose-Pad — Read-only Interactive Lumiose City Map, Z-A Pokédex,
Mega Evolutions, Live Save Sync (SwishCrypto SAV9ZA) & Guides
for Pokémon Legends: Z-A.
"""
import ctypes
import json
import mimetypes
import os
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Timer
from urllib.parse import unquote

from achievements import evaluate_achievements
from save_reader import get_lang, get_save_path, read_za_save, set_lang, set_save_path

OVERLAY_TEST_CALLBACK = None
FOCUS_WINDOW_CALLBACK = None
NATIVE_OVERLAY_ACTIVE = False

if getattr(sys, "frozen", False):
    _exe_dir = os.path.dirname(sys.executable)
    BASE_DIR = _exe_dir if os.path.isdir(os.path.join(_exe_dir, "data")) else getattr(sys, "_MEIPASS", _exe_dir)
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))

DATA_DIR = os.path.join(BASE_DIR, "data")
STATIC_DIR = os.path.join(BASE_DIR, "static")
ABS_STATIC_DIR = os.path.abspath(STATIC_DIR)
INDEX_HTML = os.path.join(BASE_DIR, "templates", "index.html")
FAVICON_ICO = os.path.join(BASE_DIR, "lumiose_pad.ico")
PORT = 5056

def _load_json(filename: str, default):
    path = os.path.join(DATA_DIR, filename)
    if not os.path.isfile(path):
        return default
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


POKEDEX = _load_json("pokedex.json", [])
POKEDEX_BY_ID = {p["id"]: p for p in POKEDEX}
MOVES = _load_json("moves.json", {})
ZONES = _load_json("zones.json", [])
MEGAS = _load_json("megas.json", [])
SHOPS_DATA = _load_json("shops.json", {"shops": [], "evo_stones": []})
ITEMS_DB = _load_json("items_db.json", {})
GUIDES = _load_json("guides.json", [])

BOOTSTRAP_BYTES = json.dumps(
    {
        "pokedex": POKEDEX,
        "moves": MOVES,
        "zones": ZONES,
        "megas": MEGAS,
        "shops": SHOPS_DATA.get("shops", []),
        "evo_stones": SHOPS_DATA.get("evo_stones", []),
        "guides": GUIDES,
    },
    ensure_ascii=False,
).encode("utf-8")


def _win32_open_file_dialog(init_dir: str) -> str:
    """Thread-safe native Windows file picker via comdlg32.GetOpenFileNameW (no tkinter)."""
    if sys.platform != "win32":
        return ""

    class OPENFILENAMEW(ctypes.Structure):
        _fields_ = [
            ("lStructSize", ctypes.c_uint32),
            ("hwndOwner", ctypes.c_void_p),
            ("hInstance", ctypes.c_void_p),
            ("lpstrFilter", ctypes.c_wchar_p),
            ("lpstrCustomFilter", ctypes.c_wchar_p),
            ("nMaxCustFilter", ctypes.c_uint32),
            ("nFilterIndex", ctypes.c_uint32),
            ("lpstrFile", ctypes.c_wchar_p),
            ("nMaxFile", ctypes.c_uint32),
            ("lpstrFileTitle", ctypes.c_wchar_p),
            ("nMaxFileTitle", ctypes.c_uint32),
            ("lpstrInitialDir", ctypes.c_wchar_p),
            ("lpstrTitle", ctypes.c_wchar_p),
            ("Flags", ctypes.c_uint32),
            ("nFileOffset", ctypes.c_uint16),
            ("nFileExtension", ctypes.c_uint16),
            ("lpstrDefExt", ctypes.c_wchar_p),
            ("lCustData", ctypes.c_ssize_t),
            ("lpfnHook", ctypes.c_void_p),
            ("lpTemplateName", ctypes.c_wchar_p),
            ("pvReserved", ctypes.c_void_p),
            ("dwReserved", ctypes.c_uint32),
            ("FlagsEx", ctypes.c_uint32),
        ]

    buf = ctypes.create_unicode_buffer(4096)
    ofn = OPENFILENAMEW()
    ofn.lStructSize = ctypes.sizeof(OPENFILENAMEW)
    ofn.hwndOwner = ctypes.windll.user32.GetForegroundWindow() or None
    ofn.lpstrFilter = "SAV9ZA Save File (main)\0main;*\0All Files (*.*)\0*.*\0\0"
    ofn.nFilterIndex = 1
    ofn.lpstrFile = ctypes.cast(buf, ctypes.c_wchar_p)
    ofn.nMaxFile = len(buf)
    ofn.lpstrInitialDir = init_dir if init_dir and os.path.isdir(init_dir) else None
    ofn.lpstrTitle = (
        "Select Pokémon Legends: Z-A save file (main)"
        if get_lang() == "en"
        else "Выберите файл сейва main (Pokémon Legends: Z-A)"
    )
    ofn.Flags = 0x00001000 | 0x00000800 | 0x00000008  # FILEMUSTEXIST | PATHMUSTEXIST | NOCHANGEDIR
    if ctypes.windll.comdlg32.GetOpenFileNameW(ctypes.byref(ofn)):
        return buf.value
    return ""


class LumioseHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def _is_same_origin(self) -> bool:
        sec_site = (self.headers.get("Sec-Fetch-Site") or "").strip().lower()
        if sec_site and sec_site not in ("same-origin", "none"):
            return False
        origin = (self.headers.get("Origin") or "").strip().lower()
        if origin and not origin.startswith(("http://127.0.0.1:", "http://localhost:")):
            return False
        return True

    def _send(self, code: int, body: bytes, content_type: str):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        no_cache = content_type.startswith(
            ("text/html", "application/json", "text/css", "application/javascript", "text/javascript")
        )
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate" if no_cache else "public, max-age=86400")
        self.end_headers()
        self.wfile.write(body)

    def _send_json(self, code: int, obj: dict):
        self._send(code, json.dumps(obj, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def do_GET(self):
        path = unquote(self.path.split("?", 1)[0])
        if path in ("/", "/index.html"):
            with open(INDEX_HTML, "rb") as f:
                return self._send(200, f.read(), "text/html; charset=utf-8")
        if path == "/api/bootstrap":
            return self._send(200, BOOTSTRAP_BYTES, "application/json; charset=utf-8")
        if path == "/api/save":
            sv = dict(read_za_save(POKEDEX_BY_ID))
            enriched_bag = []
            for it in sv.get("bag") or []:
                meta = ITEMS_DB.get(str(it["id"])) or {}
                enriched_bag.append({
                    "id": it["id"],
                    "pocket": it["pocket"],
                    "count": it["count"],
                    "ru": meta.get("ru") or f"Предмет #{it['id']}",
                    "en": meta.get("en") or "",
                    "desc": meta.get("desc") or "",
                    "cat": meta.get("cat") or "other",
                    "why": meta.get("why") or "",
                    "why_en": meta.get("why_en") or "",
                    "evo_targets": meta.get("evo_targets") or [],
                })
            sv["bag"] = enriched_bag
            sv["achievements"] = evaluate_achievements(sv)
            sv["native_overlay"] = bool(NATIVE_OVERLAY_ACTIVE)
            return self._send_json(200, sv)
        if path.startswith("/static/"):
            rel = path[len("/static/"):].replace("/", os.sep)
            full = os.path.abspath(os.path.join(STATIC_DIR, rel))
            try:
                in_static = os.path.commonpath([full, ABS_STATIC_DIR]) == ABS_STATIC_DIR
            except ValueError:
                in_static = False
            if in_static and os.path.isfile(full):
                ctype, _ = mimetypes.guess_type(full)
                with open(full, "rb") as f:
                    return self._send(200, f.read(), ctype or "application/octet-stream")
            return self._send(404, b"Not Found", "text/plain; charset=utf-8")
        if path == "/favicon.ico":
            if os.path.isfile(FAVICON_ICO):
                with open(FAVICON_ICO, "rb") as f:
                    return self._send(200, f.read(), "image/x-icon")
            return self._send(204, b"", "image/x-icon")
        # SPA fallback for client-side routes (/map, /dex/448, /team, /shops, /bag, etc.)
        if not path.startswith("/api/"):
            with open(INDEX_HTML, "rb") as f:
                return self._send(200, f.read(), "text/html; charset=utf-8")
        self._send(404, b"Not Found", "text/plain; charset=utf-8")

    def do_POST(self):
        if not self._is_same_origin():
            return self._send_json(403, {"ok": False, "error": "Forbidden cross-origin request"})

        path = unquote(self.path.split("?", 1)[0])
        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            payload = json.loads(raw.decode("utf-8")) if raw else {}
        except Exception:
            return self._send_json(400, {"ok": False, "error": "Invalid JSON"})

        if path == "/api/browse-save":
            try:
                cur = get_save_path()
                init_dir = os.path.dirname(cur) if cur and os.path.isdir(os.path.dirname(cur)) else os.path.expanduser("~")
                chosen = _win32_open_file_dialog(init_dir)
                if chosen:
                    sp = set_save_path(chosen)
                    return self._send_json(200, {"ok": True, "save_path": sp, "exists": os.path.isfile(sp)})
                return self._send_json(200, {"ok": False, "cancelled": True})
            except Exception as e:
                return self._send_json(200, {"ok": False, "error": str(e)})

        if path == "/api/lang":
            lang = set_lang(payload.get("lang", "ru"))
            return self._send_json(200, {"ok": True, "lang": lang})

        if path == "/api/test-overlay":
            if callable(OVERLAY_TEST_CALLBACK):
                OVERLAY_TEST_CALLBACK(payload)
                return self._send_json(200, {"ok": True})
            return self._send_json(200, {"ok": False, "error": "Desktop overlay not active"})

        if path == "/api/focus":
            if callable(FOCUS_WINDOW_CALLBACK):
                FOCUS_WINDOW_CALLBACK()
                return self._send_json(200, {"ok": True})
            return self._send_json(200, {"ok": False, "error": "Desktop window not active"})

        self._send(404, b"Not Found", "text/plain; charset=utf-8")


if __name__ == "__main__":
    url = f"http://127.0.0.1:{PORT}"
    sv = read_za_save(POKEDEX_BY_ID)
    print(
        f"[Lumiose-Pad] Running at {url} ({len(POKEDEX)} Pokemon, {len(ZONES)} zones, save_ok={sv['ok']}, trainer={sv.get('trainer', '')}, caught={len(sv['caught'])}, party={len(sv['party'])})",
        flush=True,
    )
    if os.environ.get("LUMIOSE_NO_BROWSER") != "1":
        Timer(0.6, lambda: webbrowser.open(url)).start()
    server = ThreadingHTTPServer(("127.0.0.1", PORT), LumioseHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
