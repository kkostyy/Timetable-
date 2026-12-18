#!/usr/bin/env python3
"""Рисованные иконки предметов (24×24, линии).

Пути пишутся только командами M/L/H/V/C/Z, потом приводятся к M/L/C/Z,
чтобы один и тот же рисунок работал в вебе (SVG), Android (VectorDrawable),
iOS (SwiftUI Path) и Scriptable (DrawContext).

Запуск: python3 scripts/gen_icons.py  → web/icons.json, android/.../drawable/ic_s_*.xml
"""
import json
import math
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = 0.5522847498


def f(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def ellipse(cx, cy, rx, ry, rot=0.0):
    """Эллипс из 4 кривых Безье (поворот — точное аффинное преобразование точек)."""
    a = math.radians(rot)
    ca, sa = math.cos(a), math.sin(a)

    def t(x, y):
        return (cx + x * ca - y * sa, cy + x * sa + y * ca)

    pts = [
        (rx, 0), (rx, K * ry), (K * rx, ry), (0, ry),
        (-K * rx, ry), (-rx, K * ry), (-rx, 0),
        (-rx, -K * ry), (-K * rx, -ry), (0, -ry),
        (K * rx, -ry), (rx, -K * ry), (rx, 0),
    ]
    p = [t(*q) for q in pts]
    d = f"M{f(p[0][0])} {f(p[0][1])}"
    for i in range(1, 13, 3):
        d += " C" + " ".join(f"{f(x)} {f(y)}" for x, y in p[i:i + 3])
    return d + " Z"


def circ(cx, cy, r):
    return ellipse(cx, cy, r, r)


def rrect(x, y, w, h, r):
    k = r * (1 - K)
    return (
        f"M{f(x + r)} {f(y)} H{f(x + w - r)} C{f(x + w - k)} {f(y)} {f(x + w)} {f(y + k)} {f(x + w)} {f(y + r)} "
        f"V{f(y + h - r)} C{f(x + w)} {f(y + h - k)} {f(x + w - k)} {f(y + h)} {f(x + w - r)} {f(y + h)} "
        f"H{f(x + r)} C{f(x + k)} {f(y + h)} {f(x)} {f(y + h - k)} {f(x)} {f(y + h - r)} "
        f"V{f(y + r)} C{f(x)} {f(y + k)} {f(x + k)} {f(y)} {f(x + r)} {f(y)} Z"
    )


def star(cx, cy, R, r, n=5):
    pts = []
    for i in range(2 * n):
        ang = -math.pi / 2 + i * math.pi / n
        rad = R if i % 2 == 0 else r
        pts.append((cx + rad * math.cos(ang), cy + rad * math.sin(ang)))
    return "M" + " L".join(f"{f(x)} {f(y)}" for x, y in pts) + " Z"


BUBBLE = "M6 4 H18 C19.1 4 20 4.9 20 6 V14 C20 15.1 19.1 16 18 16 H11 L7 19.5 V16 H6 C4.9 16 4 15.1 4 14 V6 C4 4.9 4.9 4 6 4 Z"

ICONS = {
    "book": rrect(5, 3, 14, 18, 2) + " M8.5 3 V21 M11.5 8 H16 M11.5 11 H15",
    "literature": "M12 6 C9 4.5 6 4.5 3 5.5 V19 C6 18 9 18 12 19.5 C15 18 18 18 21 19 V5.5 C18 4.5 15 4.5 12 6 Z M12 6 V19.5",
    "russian": "M4 20 L5 15.5 L15.5 5 C16.3 4.2 17.7 4.2 18.5 5 L19 5.5 C19.8 6.3 19.8 7.7 19 8.5 L8.5 19 Z M13.5 7 L17 10.5 M12 20 H20",
    "estonian": BUBBLE + " M7.5 7.5 H16.5 M7.5 10 H16.5 M7.5 12.5 H13",
    "english": BUBBLE + " M9 13 L12 7 L15 13 M10.2 11 H13.8",
    "german": BUBBLE + " M10 7 V13 H11.5 C13.5 13 14.5 11.8 14.5 10 C14.5 8.2 13.5 7 11.5 7 Z",
    "math": "M8 5.5 V10.5 M5.5 8 H10.5 M13.5 8 H18.5 M6 14 L10 18 M10 14 L6 18 M13.5 14.8 H18.5 M13.5 17.2 H18.5",
    "geometry": "M4 20 V5 L19 20 Z M7 17 V12 L12 17 Z M4 9 H6 M4 13 H5.5",
    "chart": "M4 20 H20 M7 17 V12 M12 17 V8 M17 17 V5",
    "history": "M4 9 L12 4 L20 9 Z M5 20 H19 M4 22 H20 M7 11.5 V18 M12 11.5 V18 M17 11.5 V18",
    "society": "M12 4 V20 M8 20 H16 M5 7 H19 M3 13 L5 7 L7 13 M3 13 C3.5 15 6.5 15 7 13 M17 13 L19 7 L21 13 M17 13 C17.5 15 20.5 15 21 13",
    "human": circ(12, 7.5, 3.5) + " M5.5 20.5 C5.5 15.8 8.4 13.5 12 13.5 C15.6 13.5 18.5 15.8 18.5 20.5",
    "family": "M4 11 L12 4 L20 11 M6 9.5 V20 H18 V9.5 M10 20 V15 H14 V20",
    "pe": circ(12, 12, 8.5) + " M3.5 12 H20.5 M12 3.5 V20.5 M6 6 C8.8 8.8 8.8 15.2 6 18 M18 6 C15.2 8.8 15.2 15.2 18 18",
    "swim": "M3 16 C5 14.5 7 14.5 9 16 C11 17.5 13 17.5 15 16 C17 14.5 19 14.5 21 16 M3 20 C5 18.5 7 18.5 9 20 C11 21.5 13 21.5 15 20 C17 18.5 19 18.5 21 20 M6 12 L10 8.5 L13.5 11.5 " + circ(16.5, 7.5, 2),
    "stopwatch": circ(12, 13.5, 7) + " M12 13.5 V10 M10 3 H14 M12 3 V6.5 M18 7.5 L19.5 6",
    "physics": ellipse(12, 12, 9, 3.6, 0) + " " + ellipse(12, 12, 9, 3.6, 60) + " " + ellipse(12, 12, 9, 3.6, 120) + " " + circ(12, 12, 1.2),
    "chemistry": "M9.5 3 H14.5 M10.5 3 V9 L5 18.5 C4.3 19.7 5.2 21 6.5 21 H17.5 C18.8 21 19.7 19.7 19 18.5 L13.5 9 V3 M7.4 15 H16.6",
    "biology": "M5 19 C5 10 10 5 19 5 C19 14 14 19 5 19 Z M5 19 L14 10 M10 14 H13 M12 12 V9",
    "geography": circ(12, 12, 8.5) + " " + ellipse(12, 12, 3.8, 8.5) + " M3.5 12 H20.5 M4.8 8 H19.2 M4.8 16 H19.2",
    "nature": "M12 20 V11 M12 13 C12 9.5 9.5 7 6 7 C6 10.5 8.5 13 12 13 M12 11 C12 7 14.5 4.5 18.5 4.5 C18.5 8.5 16 11 12 11 M7 20 H17",
    "science": circ(10.5, 10.5, 6.5) + " M15.3 15.3 L20.5 20.5 M8 12.5 C8.8 10 10 8.8 12.5 8",
    "music": "M9 18 V6 L19 4 V16 M9 9.5 L19 7.5 " + circ(6.5, 18, 2.5) + " " + circ(16.5, 16, 2.5),
    "computer": rrect(5, 5, 14, 10, 1.5) + " M3 19 L5 15.5 H19 L21 19 Z",
    "code": "M8 8 L4 12 L8 16 M16 8 L20 12 L16 16 M13.5 6 L10.5 18",
    "tech": "M8 4 H17 C18.1 4 19 4.9 19 6 V7 C19 8.1 18.1 9 17 9 H8 C6.6 9 5 7.9 5 6.5 C5 5.1 6.6 4 8 4 Z M11.5 9 V20 C11.5 20.6 11.9 21 12.5 21 C13.1 21 13.5 20.6 13.5 20 V9",
    "art": "M12 3 C7 3 3 6.8 3 11.5 C3 16.2 7 20 11.5 20 C13 20 13.5 19 13 17.8 C12.4 16.4 13.3 15 14.8 15 H17 C19.2 15 21 13.2 21 11 C21 6.6 17 3 12 3 Z "
           + " ".join(circ(x, y, 1.2) for x, y in [(7.5, 11), (9.5, 7), (14, 6.5), (17.5, 10)]),
    "bell": "M6 17 V11 C6 7.7 8.7 5 12 5 C15.3 5 18 7.7 18 11 V17 M4 17 H20 M10 20 C10.5 21.2 13.5 21.2 14 20 M12 3 V5",
    "speech": BUBBLE + " " + " ".join(circ(x, 10, 0.9) for x in (8.5, 12, 15.5)),
    "library": rrect(4, 4, 4, 16, 0.8) + " " + rrect(9.5, 6, 4, 14, 0.8) + " M15 7.2 L18.6 6.4 L21.2 19 L17.6 19.8 Z M4 8 H8 M9.5 10 H13.5",
    "finance": circ(12, 12, 8.5) + " M15 8.6 C14.2 7.6 13.1 7 12 7 C9.8 7 8 9.2 8 12 C8 14.8 9.8 17 12 17 C13.1 17 14.2 16.4 15 15.4 M6.5 10.8 H12 M6.5 13.2 H12",
    "defense": "M12 3 L19.5 6 V11.5 C19.5 16 16.3 19.6 12 21 C7.7 19.6 4.5 16 4.5 11.5 V6 Z M9 12 L11.2 14.2 L15.3 10",
    "career": rrect(3.5, 7.5, 17, 12, 2) + " M9 7.5 V5.5 C9 4.7 9.7 4 10.5 4 H13.5 C14.3 4 15 4.7 15 5.5 V7.5 M3.5 12.5 H20.5 M11 12.5 V14.5 H13 V12.5",
    "lunch": circ(12.5, 12, 5.5) + " " + circ(12.5, 12, 2.8) + " M4 4 V10 M2.8 4 V8.3 C2.8 9.3 3.3 10 4 10 C4.7 10 5.2 9.3 5.2 8.3 V4 M4 10 V20 M21 20 V4 C19.6 5.4 19.2 9 19.6 12 H21",
    "break": "M5 9 H16 V15 C16 17.8 13.8 20 11 20 H10 C7.2 20 5 17.8 5 15 Z M16 11 H17.5 C18.9 11 20 12.1 20 13.5 C20 14.9 18.9 16 17.5 16 H16 M8.5 3.5 C9.5 4.5 7.5 5.5 8.5 6.5 M12.5 3.5 C13.5 4.5 11.5 5.5 12.5 6.5",
    "choir": rrect(9, 3, 6, 10, 3) + " M6 11 C6 14.3 8.7 17 12 17 C15.3 17 18 14.3 18 11 M12 17 V21 M9 21 H15",
    "club": star(12, 12.5, 9, 4),
    "help": "M9 17 C9 15 8 14 7.3 13 C6.5 11.9 6 10.6 6 9.2 C6 5.8 8.7 3 12 3 C15.3 3 18 5.8 18 9.2 C18 10.6 17.5 11.9 16.7 13 C16 14 15 15 15 17 Z M9.5 20 H14.5 M10.5 22 H13.5",
    "traffic": rrect(8, 2.5, 8, 19, 3) + " " + circ(12, 7, 1.6) + " " + circ(12, 12, 1.6) + " " + circ(12, 17, 1.6),
    "city": "M3 21 H21 M5 21 V9 H11 V21 M11 21 V4 H19 V21 M14 8 H16 M14 12 H16 M14 16 H16 M7.5 13 H8.5 M7.5 17 H8.5",
    "group": circ(9, 8, 3) + " M3.5 19 C3.5 15.4 6 13.5 9 13.5 C12 13.5 14.5 15.4 14.5 19 M16 5.5 C17.7 5.5 19 6.8 19 8.5 C19 10.2 17.7 11.5 16 11.5 M17 13.8 C19.2 14.3 20.5 16.2 20.5 19",
    # --- интерфейс ---
    "ui_search": ellipse(10.5, 10.5, 7.5, 7.5) + " M16 16 L21 21",
    "ui_bag": "M9 5 V4 C9 1.5 15 1.5 15 4 V5 M4 12 C4 7 6 5 10 5 H14 C18 5 20 7 20 12 V19 C20 20.5 19.5 21 18 21 H6 C4.5 21 4 20.5 4 19 Z M8 21 V15 C8 14.3 8.3 14 9 14 H15 C15.7 14 16 14.3 16 15 V21 M10 10 H14",
    "ui_home": "M4 10.5 L12 4 L20 10.5 V18.5 C20 19.6 19.1 20.5 18 20.5 H6 C4.9 20.5 4 19.6 4 18.5 Z M9.5 20.5 V15 H14.5 V20.5",
    "ui_calendar": rrect(3.5, 5, 17, 15.5, 3) + " M3.5 10 H20.5 M8 3 V7 M16 3 V7 M7.5 14 H9 M11.25 14 H12.75 M15 14 H16.5 M7.5 17 H9 M11.25 17 H12.75",
    "ui_swap": "M4 8 H18 M14.5 4.5 L18 8 L14.5 11.5 M20 16 H6 M9.5 12.5 L6 16 L9.5 19.5",
    "ui_list": rrect(3.5, 3.5, 7, 7, 2) + " " + rrect(13.5, 3.5, 7, 7, 2) + " " + rrect(3.5, 13.5, 7, 7, 2) + " " + rrect(13.5, 13.5, 7, 7, 2),
    "ui_gear": circ(12, 12, 3) + " M12 2.8 V5.2 M12 18.8 V21.2 M2.8 12 H5.2 M18.8 12 H21.2 M5.5 5.5 L7.2 7.2 M16.8 16.8 L18.5 18.5 M5.5 18.5 L7.2 16.8 M16.8 7.2 L18.5 5.5 " + circ(12, 12, 6.8),
    "ui_dots": rrect(4, 4, 16, 16, 4) + " M8.5 12 H8.6 M12 12 H12.1 M15.4 12 H15.5",
    "ui_back": "M19 12 H5 M11 6 L5 12 L11 18",
    "ui_arrow": "M5 12 H19 M13 6 L19 12 L13 18",
    "ui_refresh": "M20 11 C19.5 7 16.1 4 12 4 C7.6 4 4 7.6 4 12 C4 16.4 7.6 20 12 20 C15 20 17.6 18.4 19 16 M20 4 V11 H13",
    "ui_filter": "M4 7 H14 M18 7 H20 M4 17 H6 M10 17 H20 " + circ(16, 7, 2) + " " + circ(8, 17, 2),
    "ui_image": rrect(3.5, 4.5, 17, 15, 3) + " M3.5 16 L8.5 11 L13 15.5 L15.5 13 L20.5 18 " + circ(15.5, 9, 1.6),
    "ui_plus": "M12 5 V19 M5 12 H19",
    "ui_share": "M12 3.5 V14 M7.5 8 L12 3.5 L16.5 8 M8 11 H6.5 C5.4 11 4.5 11.9 4.5 13 V18.5 C4.5 19.6 5.4 20.5 6.5 20.5 H17.5 C18.6 20.5 19.5 19.6 19.5 18.5 V13 C19.5 11.9 18.6 11 17.5 11 H16",
    "ui_star": "M12 3.5 L14.6 8.8 L20.4 9.6 L16.2 13.7 L17.2 19.5 L12 16.8 L6.8 19.5 L7.8 13.7 L3.6 9.6 L9.4 8.8 Z",
    "ui_clock": circ(12, 12, 8.5) + " M12 7.5 V12 L15 14",
    "ui_link": "M10 14 L14 10 M8.5 11.5 L6.5 13.5 C5 15 5 17.5 6.5 19 C8 20.5 10.5 20.5 12 19 L14 17 M15.5 12.5 L17.5 10.5 C19 9 19 6.5 17.5 5 C16 3.5 13.5 3.5 12 5 L10 7",
    "ui_palette": "M12 3 C7 3 3 6.8 3 11.5 C3 16.2 7 20 11.5 20 C13 20 13.5 19 13 17.8 C12.4 16.4 13.3 15 14.8 15 H17 C19.2 15 21 13.2 21 11 C21 6.6 17 3 12 3 Z " + circ(8, 10, 1.2) + " " + circ(12, 7, 1.2) + " " + circ(16, 9.5, 1.2),
    "ui_check": "M5 12.5 L10 17.5 L19 7",
    "ui_qr": rrect(4, 4, 6.5, 6.5, 1.5) + " " + rrect(13.5, 4, 6.5, 6.5, 1.5) + " " + rrect(4, 13.5, 6.5, 6.5, 1.5) + " M13.5 13.5 H16 M13.5 16.5 V20 M17 17 H20 M20 13.5 V15 M17 20 H20",
    "ui_flag": "M5.5 21 V4 M5.5 4.5 H17 L14.5 8.5 L17 12.5 H5.5",
    "ui_download": "M12 4 V15 M7.5 10.5 L12 15 L16.5 10.5 M5 19.5 H19",
    "ui_school": "M2.5 9 L12 4.5 L21.5 9 L12 13.5 Z M6.5 11 V16 C6.5 17.5 9 19 12 19 C15 19 17.5 17.5 17.5 16 V11 M21.5 9 V14",
}

# Предмет (русское название или эстонское без диакритики) → иконка. Порядок важен.
MAP = [
    ["обед", "lunch"], ["soogi", "lunch"], ["перемена", "break"], ["vahetund", "break"],
    ["хор", "choir"], ["koor", "choir"], ["кружок", "club"], ["ringitund", "club"],
    ["эстонск", "estonian"], ["eesti", "estonian"], ["русск", "russian"], ["vene", "russian"],
    ["англ", "english"], ["inglise", "english"], ["немец", "german"], ["saksa", "german"],
    ["литератур", "literature"], ["kirjandus", "literature"],
    ["эконом", "chart"], ["majandus", "chart"], ["планиметр", "geometry"], ["planimeetria", "geometry"],
    ["математ", "math"], ["matem", "math"], ["mat-ka", "math"],
    ["истори", "history"], ["ajalugu", "history"], ["обществ", "society"], ["uhiskond", "society"],
    ["семье", "family"], ["perekonna", "family"], ["человек", "human"], ["inimese", "human"],
    ["бассейн", "swim"], ["bassein", "swim"], ["физкульт", "pe"], ["физра", "pe"], ["kehali", "pe"], ["liikumis", "pe"],
    ["трениров", "stopwatch"], ["treening", "stopwatch"], ["спорт", "stopwatch"], ["sport", "stopwatch"],
    ["физик", "physics"], ["fuusika", "physics"], ["хими", "chemistry"], ["keemi", "chemistry"],
    ["биолог", "biology"], ["bioloogia", "biology"], ["географ", "geography"], ["geograafia", "geography"],
    ["природ", "nature"], ["loodusope", "nature"], ["естеств", "science"], ["loodusteadus", "science"],
    ["музык", "music"], ["muusika", "music"], ["программ", "code"], ["programmeerim", "code"],
    ["информат", "computer"], ["arvuti", "computer"],
    ["технолог", "tech"], ["трудов", "tech"], ["kasitoo", "tech"], ["tehnoloogia", "tech"], ["tooopetus", "tech"],
    ["изо", "art"], ["kunst", "art"],
    ["классный", "bell"], ["klassijuhat", "bell"], ["логопед", "speech"], ["logopeed", "speech"],
    ["библиот", "library"], ["raamatukogu", "library"], ["финанс", "finance"], ["rahatarkus", "finance"],
    ["оборона", "defense"], ["riigikaitse", "defense"], ["профориент", "career"], ["karjaari", "career"],
    ["исследоват", "science"], ["uurimistoo", "science"], ["дорожн", "traffic"], ["liiklus", "traffic"],
    ["таллинн", "city"], ["kodulinn", "city"], ["помощь", "help"], ["opiabi", "help"],
    ["цифров", "computer"], ["digioskus", "computer"], ["it ", "computer"], ["самостоят", "book"], ["практик", "tech"],
    ["lunch", "lunch"], ["break", "break"], ["choir", "choir"], ["club", "club"], ["estonian", "estonian"], ["russian", "russian"],
    ["english", "english"], ["german", "german"], ["literature", "literature"], ["business maths", "chart"], ["plane geometry", "geometry"],
    ["maths", "math"], ["history", "history"], ["social", "society"], ["family", "family"], ["human", "human"], ["swimming", "swim"],
    ["pe", "pe"], ["training", "stopwatch"], ["sport", "stopwatch"], ["physics", "physics"], ["chemistry", "chemistry"],
    ["biology", "biology"], ["geography", "geography"], ["nature", "nature"], ["science", "science"], ["music", "music"],
    ["programming", "code"], ["computer", "computer"], ["digital", "computer"], ["technology", "tech"], ["crafts", "tech"], ["art", "art"],
    ["class hour", "bell"], ["speech", "speech"], ["library", "library"], ["financial", "finance"], ["defence", "defense"],
    ["career", "career"], ["research", "science"], ["traffic", "traffic"], ["hometown", "city"], ["support", "help"],
    ["специалист", "group"], ["tugispetsialist", "group"], ["продлён", "group"], ["pikapaeva", "group"],
]

TOKEN = re.compile(r"[MLHVCZ]|-?\d*\.?\d+")


def normalize(d):
    """M/L/H/V/C/Z (абсолютные) → только M/L/C/Z."""
    toks = TOKEN.findall(d)
    out, i, cmd = [], 0, None
    x = y = sx = sy = 0.0
    while i < len(toks):
        t = toks[i]
        if t in "MLHVCZ":
            cmd = t
            i += 1
            if cmd == "Z":
                out.append("Z")
                x, y = sx, sy
            continue
        if cmd == "M":
            x, y = float(toks[i]), float(toks[i + 1]); i += 2
            sx, sy = x, y
            out.append(f"M{f(x)} {f(y)}")
            cmd = "L"
        elif cmd == "L":
            x, y = float(toks[i]), float(toks[i + 1]); i += 2
            out.append(f"L{f(x)} {f(y)}")
        elif cmd == "H":
            x = float(toks[i]); i += 1
            out.append(f"L{f(x)} {f(y)}")
        elif cmd == "V":
            y = float(toks[i]); i += 1
            out.append(f"L{f(x)} {f(y)}")
        elif cmd == "C":
            v = [float(v) for v in toks[i:i + 6]]; i += 6
            x, y = v[4], v[5]
            out.append("C" + " ".join(f(a) for a in v))
        else:
            raise ValueError(d)
    return " ".join(out)


def main():
    icons = {k: normalize(v) for k, v in ICONS.items()}
    data = {"viewBox": 24, "stroke": 1.8, "icons": icons, "map": MAP}
    with open(os.path.join(ROOT, "web", "icons.json"), "w", encoding="utf-8") as fh:
        json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))

    res = os.path.join(ROOT, "android", "app", "src", "main", "res", "drawable")
    os.makedirs(res, exist_ok=True)
    for k, d in icons.items():
        with open(os.path.join(res, f"ic_s_{k}.xml"), "w", encoding="utf-8") as fh:
            fh.write(
                '<?xml version="1.0" encoding="utf-8"?>\n'
                '<vector xmlns:android="http://schemas.android.com/apk/res/android"\n'
                '    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">\n'
                f'    <path android:pathData="{d}" android:fillColor="#00000000" android:strokeColor="#FFFFFFFF"\n'
                '        android:strokeWidth="1.8" android:strokeLineCap="round" android:strokeLineJoin="round" />\n'
                "</vector>\n"
            )
    print(f"{len(icons)} иконок")


if __name__ == "__main__":
    main()
