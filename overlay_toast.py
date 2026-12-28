"""
Native Windows Click-Through Topmost Achievement Overlay for Lumiose-Pad Z-A.
Renders anti-aliased Rotom Holo-Dex style achievement toasts directly over the
game (bottom-right corner of primary monitor) without stealing focus, plus a
soft synthesized 4-note trophy chime via winsound.
"""
import ctypes
import io
import json
import math
import os
import queue
import struct
import tempfile
import threading
import time
import tkinter as tk
import wave
import winsound

from PIL import Image, ImageDraw, ImageFont, ImageTk

from save_reader import get_lang

# Win32 extended window styles for click-through, non-activating topmost overlay
GWL_EXSTYLE = -20
WS_EX_LAYERED = 0x00080000
WS_EX_TRANSPARENT = 0x00000020
WS_EX_TOOLWINDOW = 0x00000080
WS_EX_NOACTIVATE = 0x08000000
WS_EX_TOPMOST = 0x00000008

HWND_TOPMOST = -1
SWP_NOMOVE = 0x0002
SWP_NOSIZE = 0x0001
SWP_NOACTIVATE = 0x0010
SWP_SHOWWINDOW = 0x0040

TIER_COLORS = {
    "bronze":   {"border": (217, 119, 6, 255),   "glow": (217, 119, 6)},
    "silver":   {"border": (161, 161, 166, 255), "glow": (161, 161, 166)},
    "gold":     {"border": (217, 180, 74, 255),  "glow": (217, 180, 74)},
    "platinum": {"border": (52, 199, 156, 255),  "glow": (52, 199, 156)},
}


def _synthesize_chime_wav(tier: str = "gold") -> bytes:
    """Synthesize a clean, pleasant 4-note trophy chime in memory as WAV bytes."""
    sr = 22050
    if tier == "platinum":
        notes = [(523.25, 0.11), (659.25, 0.11), (783.99, 0.11), (1046.50, 0.22), (1318.51, 0.35)]
    elif tier == "gold":
        notes = [(523.25, 0.10), (659.25, 0.10), (783.99, 0.10), (1046.50, 0.34)]
    else:
        notes = [(493.88, 0.09), (659.25, 0.09), (783.99, 0.26)]

    total_dur = sum(d for _, d in notes) + 0.18
    n_samples = int(sr * total_dur)
    buf = [0.0] * n_samples
    cursor = 0
    for freq, dur in notes:
        note_len = int(sr * (dur + 0.16))
        for i in range(note_len):
            idx = cursor + i
            if idx >= n_samples:
                break
            t = i / sr
            env = min(1.0, t / 0.012) * math.exp(-t * 5.2)
            # Soft triangle-sine blend
            val = (math.sin(2 * math.pi * freq * t) * 0.72 + math.sin(4 * math.pi * freq * t) * 0.20) * env
            buf[idx] += val * 0.75
        cursor += int(sr * dur)

    pcm = bytearray()
    for s in buf:
        v = max(-1.0, min(1.0, s))
        pcm.extend(struct.pack("<h", int(v * 32767)))

    out = io.BytesIO()
    with wave.open(out, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(pcm))
    return out.getvalue()


_CHIME_FILES = {}


def play_trophy_chime(tier: str = "gold"):
    try:
        key = tier if tier in ("platinum", "gold") else "default"
        path = _CHIME_FILES.get(key)
        if not path or not os.path.isfile(path):
            path = os.path.join(tempfile.gettempdir(), f"lumiose_pad_chime_{key}.wav")
            with open(path, "wb") as f:
                f.write(_synthesize_chime_wav(key))
            _CHIME_FILES[key] = path
        winsound.PlaySound(path, winsound.SND_FILENAME | winsound.SND_ASYNC)
    except Exception:
        pass


def _load_font(size: int, bold: bool = False):
    candidates = (
        ["segoeuib.ttf", "arialbd.ttf", "calibrib.ttf"]
        if bold
        else ["segoeui.ttf", "arial.ttf", "calibri.ttf"]
    )
    fonts_dir = os.path.join(os.environ.get("WINDIR", r"C:\Windows"), "Fonts")
    for name in candidates:
        p = os.path.join(fonts_dir, name)
        if os.path.isfile(p):
            try:
                return ImageFont.truetype(p, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _wrap_text(draw, text: str, font, max_w: int, max_lines: int = 2):
    words = text.split()
    lines, cur = [], ""
    for w in words:
        cand = (cur + " " + w).strip()
        if draw.textlength(cand, font=font) <= max_w:
            cur = cand
        else:
            if cur:
                lines.append(cur)
            cur = w
            if len(lines) >= max_lines:
                break
    if cur and len(lines) < max_lines:
        lines.append(cur)
    if len(lines) == max_lines and len(" ".join(lines)) < len(text):
        last = lines[-1]
        while last and draw.textlength(last + "...", font=font) > max_w:
            last = last[:-1]
        lines[-1] = last.rstrip() + "..."
    return lines


def render_toast_image(ach: dict, assets_dir: str, width: int = 410, height: int = 104) -> Image.Image:
    """Render a crisp 2x supersampled Rotom Holo-Dex achievement card."""
    S = 2
    W, H = width * S, height * S
    tier = ach.get("tier", "gold")
    tc = TIER_COLORS.get(tier, TIER_COLORS["gold"])
    border_col = tc["border"]
    glow_rgb = tc["glow"]

    # Chroma-key transparent corners (#010203)
    img = Image.new("RGBA", (W, H), (1, 2, 3, 255))
    draw = ImageDraw.Draw(img)

    # Outer rounded panel (Graphite card surface #19191b)
    pad = 4 * S
    rad = 12 * S
    draw.rounded_rectangle(
        [pad, pad, W - pad, H - pad],
        radius=rad,
        fill=(25, 25, 27, 255),
        outline=border_col,
        width=1 * S,
    )

    # Left trophy avatar
    av_sz = 56 * S
    av_x = pad + 16 * S
    av_y = (H - av_sz) // 2
    trophy_path = os.path.join(assets_dir, "lumiose_trophy.jpg")
    if not os.path.isfile(trophy_path):
        trophy_path = os.path.join(assets_dir, "lumiose_emblem.jpg")

    if os.path.isfile(trophy_path):
        try:
            av = Image.open(trophy_path).convert("RGBA").resize((av_sz, av_sz), Image.LANCZOS)
            mask = Image.new("L", (av_sz, av_sz), 0)
            ImageDraw.Draw(mask).rounded_rectangle([0, 0, av_sz, av_sz], radius=8 * S, fill=255)
            img.paste(av, (av_x, av_y), mask)
        except Exception:
            draw.rounded_rectangle([av_x, av_y, av_x + av_sz, av_y + av_sz], radius=8 * S, fill=(35, 35, 37, 255))
    else:
        draw.rounded_rectangle([av_x, av_y, av_x + av_sz, av_y + av_sz], radius=8 * S, fill=(35, 35, 37, 255))

    draw.rounded_rectangle([av_x, av_y, av_x + av_sz, av_y + av_sz], radius=8 * S, outline=(60, 60, 64, 255), width=1 * S)

    # Text area
    tx = av_x + av_sz + 14 * S
    max_tw = W - tx - pad - 16 * S

    f_tag = _load_font(11 * S, bold=False)
    f_title = _load_font(15 * S, bold=True)
    f_desc = _load_font(12 * S, bold=False)

    pts = ach.get("pts", 0)
    is_en = get_lang() == "en"
    tag_text = (
        f"Achievement unlocked  •  +{pts} pts"
        if is_en
        else f"Достижение получено  •  +{pts} pts"
    )
    draw.text((tx, pad + 12 * S), tag_text, font=f_tag, fill=(*glow_rgb, 255))

    title = str((ach.get("title_en") if is_en else None) or ach.get("title", "Achievement" if is_en else "Достижение"))
    while title and draw.textlength(title, font=f_title) > max_tw:
        title = title[:-1]
    draw.text((tx, pad + 29 * S), title, font=f_title, fill=(237, 237, 237, 255))

    raw_desc = str((ach.get("desc_en") if is_en else None) or ach.get("desc", ""))
    desc_lines = _wrap_text(draw, raw_desc, f_desc, max_tw, max_lines=2)
    dy = pad + 53 * S
    for line in desc_lines:
        draw.text((tx, dy), line, font=f_desc, fill=(161, 161, 166, 255))
        dy += 16 * S

    return img.resize((width, height), Image.LANCZOS)


class AchievementOverlay:
    """Manages a dedicated Tk thread that displays click-through topmost toasts."""

    def __init__(self, assets_dir: str):
        self.assets_dir = assets_dir
        self._q = queue.Queue()
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._run_loop, name="LumioseOverlay", daemon=True)
        self._thread.start()

    def push(self, ach: dict):
        self._q.put(ach)

    def stop(self):
        self._stop.set()

    def _apply_clickthrough(self, root: tk.Tk):
        try:
            root.update_idletasks()
            hwnd = ctypes.windll.user32.GetParent(root.winfo_id())
            if not hwnd:
                hwnd = root.winfo_id()
            ex = ctypes.windll.user32.GetWindowLongW(hwnd, GWL_EXSTYLE)
            ex |= WS_EX_LAYERED | WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST
            ctypes.windll.user32.SetWindowLongW(hwnd, GWL_EXSTYLE, ex)
            ctypes.windll.user32.SetWindowPos(
                hwnd, HWND_TOPMOST, 0, 0, 0, 0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            )
            return hwnd
        except Exception:
            return None

    def _run_loop(self):
        try:
            ctypes.windll.shcore.SetProcessDpiAwareness(1)
        except Exception:
            pass

        root = tk.Tk()
        root.withdraw()
        root.overrideredirect(True)
        root.attributes("-topmost", True)
        root.configure(bg="#010203")
        try:
            root.wm_attributes("-transparentcolor", "#010203")
        except Exception:
            pass

        lbl = tk.Label(root, bg="#010203", bd=0, highlightthickness=0)
        lbl.pack()

        W, H = 410, 104
        margin_x, margin_y = 26, 62  # Bottom-right above Windows taskbar

        while not self._stop.is_set():
            try:
                ach = self._q.get(timeout=0.3)
            except queue.Empty:
                continue

            try:
                sw = root.winfo_screenwidth()
                sh = root.winfo_screenheight()
                target_x = sw - W - margin_x
                target_y = sh - H - margin_y
                start_x = sw + 16

                pil_img = render_toast_image(ach, self.assets_dir, W, H)
                tk_img = ImageTk.PhotoImage(pil_img)
                lbl.configure(image=tk_img)
                lbl.image = tk_img

                root.geometry(f"{W}x{H}+{start_x}+{target_y}")
                root.attributes("-alpha", 0.96)
                root.deiconify()
                hwnd = self._apply_clickthrough(root)

                play_trophy_chime(ach.get("tier", "gold"))

                # Slide-in (260ms, ease-out cubic)
                steps = 18
                for i in range(1, steps + 1):
                    if self._stop.is_set():
                        break
                    t = i / steps
                    ease = 1 - (1 - t) ** 3
                    cx = int(start_x + (target_x - start_x) * ease)
                    root.geometry(f"{W}x{H}+{cx}+{target_y}")
                    if hwnd:
                        ctypes.windll.user32.SetWindowPos(
                            hwnd, HWND_TOPMOST, cx, target_y, W, H,
                            SWP_NOACTIVATE | SWP_SHOWWINDOW,
                        )
                    root.update()
                    time.sleep(0.014)

                # Hold visible for 4.6 seconds (keeping topmost alive)
                hold_end = time.time() + 4.6
                while time.time() < hold_end and not self._stop.is_set():
                    root.update()
                    time.sleep(0.05)

                # Slide-out + fade-out (240ms)
                for i in range(1, 16):
                    if self._stop.is_set():
                        break
                    t = i / 15.0
                    cx = int(target_x + (start_x - target_x) * (t * t))
                    root.attributes("-alpha", max(0.0, 0.96 * (1.0 - t)))
                    root.geometry(f"{W}x{H}+{cx}+{target_y}")
                    root.update()
                    time.sleep(0.014)

                root.withdraw()
                root.update()
                time.sleep(0.2)
            except Exception:
                try:
                    root.withdraw()
                except Exception:
                    pass

        try:
            root.destroy()
        except Exception:
            pass


class SaveAchievementWatcher:
    """Polls SAV9ZA save every 2s and triggers AchievementOverlay on newly unlocked achievements."""

    def __init__(self, state_file: str, pokedex_by_id: dict, overlay: AchievementOverlay, read_save_fn, eval_ach_fn):
        self.state_file = state_file
        self.pokedex_by_id = pokedex_by_id
        self.overlay = overlay
        self.read_save_fn = read_save_fn
        self.eval_ach_fn = eval_ach_fn
        self._state_by_save, self._legacy_known = self._load_state()
        self._last_save_id = None
        self._last_mtime = None
        self._stop = threading.Event()
        self._thread = threading.Thread(target=self._loop, name="LumioseSaveWatcher", daemon=True)
        self._thread.start()

    def _load_state(self):
        if os.path.isfile(self.state_file):
            try:
                with open(self.state_file, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if isinstance(data, dict):
                    return {str(k): set(v) for k, v in data.items() if isinstance(v, list)}, None
                if isinstance(data, list):
                    return {}, set(data)
            except Exception:
                pass
        return {}, None

    def _save_state(self):
        try:
            serializable = {k: sorted(v) for k, v in self._state_by_save.items()}
            with open(self.state_file, "w", encoding="utf-8") as f:
                json.dump(serializable, f, ensure_ascii=False, indent=2)
        except Exception:
            pass

    def stop(self):
        self._stop.set()

    def _loop(self):
        while not self._stop.is_set():
            try:
                sv = dict(self.read_save_fn(self.pokedex_by_id))
                if sv.get("ok"):
                    save_id = sv.get("save_id") or "default"
                    mtime = sv.get("mtime")
                    switched_save = save_id != self._last_save_id
                    if switched_save or mtime != self._last_mtime:
                        self._last_save_id = save_id
                        self._last_mtime = mtime
                        ach = self.eval_ach_fn(sv)

                        # First time seeing this save_id -> seed baseline silently (no toast storm!)
                        if save_id not in self._state_by_save:
                            base = set(self._legacy_known) if self._legacy_known is not None else set()
                            self._legacy_known = None
                            for a in ach.get("list", []):
                                if a.get("unlocked"):
                                    base.add(a["id"])
                            self._state_by_save[save_id] = base
                            self._save_state()
                        elif switched_save:
                            # Switched back to another known save -> sync silently
                            known = self._state_by_save[save_id]
                            changed = False
                            for a in ach.get("list", []):
                                if a.get("unlocked") and a["id"] not in known:
                                    known.add(a["id"])
                                    changed = True
                            if changed:
                                self._save_state()
                        else:
                            known = self._state_by_save[save_id]
                            newly_unlocked = []
                            for a in ach.get("list", []):
                                if a.get("unlocked") and a["id"] not in known:
                                    known.add(a["id"])
                                    newly_unlocked.append(a)
                            if newly_unlocked:
                                self._save_state()
                                for a in newly_unlocked:
                                    self.overlay.push(a)
            except Exception:
                pass
            self._stop.wait(2.0)
