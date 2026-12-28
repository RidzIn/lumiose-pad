"""
Lumiose-Pad Z-A — Native Windows Desktop Application (.exe)
Combines:
  1. Embedded Lumiose-Pad HTTP server (lumiose_pad.py)
  2. Native Edge WebView2 window (pywebview) with persistent storage (favorites/templates)
  3. Native click-through topmost Achievement Overlay over the game (overlay_toast.py)
  4. Windows System Tray icon (pystray) — closing window minimizes to tray so
     achievement notifications keep popping over Pokémon Legends: Z-A!
  5. Single-instance Win32 Mutex so re-launching focuses the running window.
"""
import ctypes
import os
import socket
import sys
import threading
import urllib.request
import webbrowser
from http.server import ThreadingHTTPServer

import pystray
import webview
from PIL import Image

import lumiose_pad
from achievements import evaluate_achievements
from overlay_toast import AchievementOverlay, SaveAchievementWatcher
from save_reader import get_lang, read_za_save

MUTEX_NAME = "Global\\LumiosePadZA_SingleInstance_Mutex"
ERROR_ALREADY_EXISTS = 183


def get_app_dir() -> str:
    if getattr(sys, "frozen", False):
        return os.path.dirname(sys.executable)
    return os.path.dirname(os.path.abspath(__file__))


def _acquire_single_instance_mutex():
    """Return mutex handle if this is the first instance, else None."""
    if sys.platform != "win32":
        return object()
    kernel32 = ctypes.windll.kernel32
    handle = kernel32.CreateMutexW(None, False, MUTEX_NAME)
    if kernel32.GetLastError() == ERROR_ALREADY_EXISTS:
        if handle:
            kernel32.CloseHandle(handle)
        return None
    return handle


def _signal_existing_instance(port: int = 5056):
    try:
        req = urllib.request.Request(
            f"http://127.0.0.1:{port}/api/focus",
            data=b"{}",
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        urllib.request.urlopen(req, timeout=1.5).read()
    except Exception:
        pass


def pick_port(preferred: int = 5056) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", preferred))
            return preferred
        except OSError:
            s.bind(("127.0.0.1", 0))
            return s.getsockname()[1]


def main():
    mutex_handle = _acquire_single_instance_mutex()
    if mutex_handle is None:
        _signal_existing_instance(lumiose_pad.PORT)
        return

    app_dir = get_app_dir()
    assets_dir = os.path.join(lumiose_pad.STATIC_DIR, "assets")
    state_file = os.path.join(app_dir, "achievements_state.json")
    storage_dir = os.path.join(app_dir, "webview_data")
    os.makedirs(storage_dir, exist_ok=True)

    # 1. Start native topmost Achievement Overlay + live Save Watcher
    overlay = AchievementOverlay(assets_dir)
    watcher = SaveAchievementWatcher(
        state_file=state_file,
        pokedex_by_id=lumiose_pad.POKEDEX_BY_ID,
        overlay=overlay,
        read_save_fn=read_za_save,
        eval_ach_fn=evaluate_achievements,
    )

    def trigger_test_overlay(payload=None):
        overlay.push({
            "id": "test_overlay",
            "title": (payload or {}).get("title") or "Оверлей ачивок активен",
            "title_en": (payload or {}).get("title_en") or "Achievement overlay active",
            "desc": (payload or {}).get("desc") or "Новые достижения Z-A будут появляться поверх игры.",
            "desc_en": (payload or {}).get("desc_en") or "Newly unlocked Z-A achievements slide in over your game.",
            "tier": (payload or {}).get("tier") or "platinum",
            "pts": (payload or {}).get("pts") or 50,
        })

    lumiose_pad.OVERLAY_TEST_CALLBACK = trigger_test_overlay
    lumiose_pad.NATIVE_OVERLAY_ACTIVE = True

    # 2. Start embedded HTTP server on 127.0.0.1
    port = pick_port(lumiose_pad.PORT)
    url = f"http://127.0.0.1:{port}/"
    server = ThreadingHTTPServer(("127.0.0.1", port), lumiose_pad.LumioseHandler)
    srv_thread = threading.Thread(target=server.serve_forever, name="LumioseHTTP", daemon=True)
    srv_thread.start()

    # 3. Create native Edge WebView2 window
    exiting = threading.Event()
    window = webview.create_window(
        title="Lumiose-Pad Z-A",
        url=url,
        width=1480,
        height=920,
        min_size=(1060, 680),
        background_color="#141415",
        text_select=True,
    )

    def focus_window():
        try:
            window.show()
            window.restore()
        except Exception:
            pass

    lumiose_pad.FOCUS_WINDOW_CALLBACK = focus_window

    def on_closing():
        if exiting.is_set():
            return True
        # Minimize to tray instead of quitting, so achievement overlay keeps working!
        try:
            window.hide()
        except Exception:
            pass
        return False

    window.events.closing += on_closing

    # 4. System Tray Icon
    icon_path = os.path.join(assets_dir, "lumiose_emblem.jpg")
    if os.path.isfile(icon_path):
        tray_img = Image.open(icon_path).convert("RGBA").resize((64, 64), Image.LANCZOS)
    else:
        tray_img = Image.new("RGBA", (64, 64), (46, 242, 194, 255))

    def action_show(icon, item):
        focus_window()

    def action_test_toast(icon, item):
        trigger_test_overlay()

    def action_browser(icon, item):
        webbrowser.open(url)

    def action_quit(icon, item):
        exiting.set()
        watcher.stop()
        overlay.stop()
        try:
            icon.stop()
        except Exception:
            pass
        try:
            window.destroy()
        except Exception:
            pass
        try:
            server.shutdown()
        except Exception:
            pass
        os._exit(0)

    def _tray_text(ru: str, en: str):
        return lambda _item: en if get_lang() == "en" else ru

    tray_menu = pystray.Menu(
        pystray.MenuItem(_tray_text("Открыть Lumiose-Pad", "Open Lumiose-Pad"), action_show, default=True),
        pystray.MenuItem(_tray_text("Тест оверлея ачивок", "Test achievement overlay"), action_test_toast),
        pystray.MenuItem(_tray_text("Открыть в браузере", "Open in browser"), action_browser),
        pystray.Menu.SEPARATOR,
        pystray.MenuItem(_tray_text("Выход", "Quit"), action_quit),
    )
    tray_title = (
        "Lumiose-Pad Z-A (Overlay active)"
        if get_lang() == "en"
        else "Lumiose-Pad Z-A (Оверлей активен)"
    )
    tray_icon = pystray.Icon("LumiosePadZA", tray_img, tray_title, tray_menu)
    threading.Thread(target=tray_icon.run, name="LumioseTray", daemon=True).start()

    # 5. Start WebView2 GUI loop (blocking on main thread)
    webview.start(
        gui="edgechromium",
        storage_path=storage_dir,
        private_mode=False,
    )

    # Cleanup if webview.start exits
    exiting.set()
    watcher.stop()
    overlay.stop()
    try:
        tray_icon.stop()
    except Exception:
        pass
    try:
        server.shutdown()
    except Exception:
        pass


if __name__ == "__main__":
    main()
