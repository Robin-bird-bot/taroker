"""Turn words into Most Wave pixel lettering (SVG), snapped to whole pixels.

  pip install numpy opencv-python pillow fonttools
  python tools/lettering.py                      every card name and both game names
  python tools/lettering.py "You win" public/art/lettering/you-win.svg
  python tools/lettering.py --headings           every heading in HEADINGS below

Every SVG is ROWS pixels tall with the same baseline. src/data/lettering.json holds each one's width in
pixels. On tarot cards two lettering pixels equal one card pixel. Use them as CSS masks to colour them.
"""
import json, os, sys
import numpy as np
from pixel_cards import ras, c, A, ROOT, REDRAWN
UP, DOWN, SPACE, GAP = 25, 7, 5, 1          # rows above and below the baseline, then widths
ROWS = UP + DOWN
# Most Wave's own D reads as a V and its L as a 2, so these two are redrawn.
CUSTOM = {"D": A("""
....#..........
..#####........
##########.....
.############..
..#####.######.
..#####..######
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####...#####
..#####..######
..#####.######.
.############..
###########....
..#####........
....#.........."""), "L": A("""
....#........
..#####......
#########....
.#######.....
..#####......
..#####......
..#####......
..#####......
..#####......
..#####......
..#####......
..#####......
..#####......
..#####......
..#####......
..#####......
..#####.....#
..#####....##
..#####...###
.############
#############
..#######.##.
....#......#.""")}

# 4, 7 and K are redrawn on the playing cards. Headings use the same ones.
CUSTOM.update(REDRAWN)
# Screen headings, and the words that playing card names are put together from ("7" + "of Cups").
HEADINGS = {"ui/cards": "Cards", "ui/settings": "Settings", "ui/coming-soon": "Coming soon",
            "ui/turn-your-phone": "Turn your phone", "ui/sideways": "sideways",
            "ui/menu": "Menu", "ui/win": "win", "ui/wins": "wins", "ui/and": "and", "ui/tie": "tie",
            "ui/three-way-tie": "Three way tie", "ui/four-way-tie": "Four way tie",
            "ui/the-round": "the round", "ui/the-game": "the game",
            "names/you": "You", "names/ash": "Ash", "names/vesper": "Vesper", "names/rook": "Rook",
            "playing/card-back": "Card back", "playing/tarot-back": "Tarot back", "playing/joker": "Joker",
            **{f"playing/{r}": w for r, w in zip("A 2 3 4 5 6 7 8 9 10 J Q K".split(), "Ace 2 3 4 5 6 7 8 9 10 Jack Queen King".split())},
            **{f"playing/{s}": f"of {s.capitalize()}" for s in ("pentagrams", "cups", "swords", "wands")}}

def bitmap(text):
    parts = []
    for ch in text:
        if ch == " ": parts.append(np.zeros((ROWS, SPACE - GAP), bool)); parts.append(np.zeros((ROWS, GAP), bool)); continue
        g, up = (CUSTOM[ch], 24) if ch in CUSTOM else ras(c[ord(ch)])
        m = np.zeros((ROWS + 20, g.shape[1]), bool); y = UP - up + 10; m[y:y + g.shape[0]] = g
        parts += [m[10:10 + ROWS], np.zeros((ROWS, GAP), bool)]
    m = np.hstack(parts); x = np.where(m.any(0))[0]; return m[:, x[0]:x[-1] + 1]

def lettering(text, dest):
    m = bitmap(text); d = ""
    for y, row in enumerate(m):
        x = 0
        while x < len(row):
            if row[x]:
                e = x
                while e < len(row) and row[e]: e += 1
                d += f"M{x} {y}h{e-x}v1.02h-{e-x}z"; x = e
            x += 1
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    open(dest, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {m.shape[1]} {ROWS}" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="{d}"/></svg>')
    return m.shape[1]

if __name__ == "__main__":
    P = os.path.join(ROOT, "public/art/lettering"); WIDTHS = os.path.join(ROOT, "src/data/lettering.json")
    W = json.load(open(WIDTHS)); W["_rows"] = ROWS                         # keep the widths already there
    save = lambda: json.dump(W, open(WIDTHS, "w"), indent=1)
    if len(sys.argv) == 3:
        w = lettering(sys.argv[1], sys.argv[2]); print("width in pixels:", w)
        key = os.path.relpath(os.path.abspath(sys.argv[2]), P).replace(os.sep, "/")
        if not key.startswith(".."): W[key[:-4]] = w; save()
        sys.exit()
    if "--headings" in sys.argv:
        for key, text in HEADINGS.items(): W[key] = lettering(text, f"{P}/{key}.svg")
        save(); sys.exit()
    for m in json.load(open(os.path.join(ROOT, "src/data/majors.json"), encoding="utf-8")):
        warot = m["name"] if m["name"] == "The Lovers" else m["name"].replace("The ", "")   # as on Wyatt's cards
        W["taroker/" + m["id"]] = lettering(m["name"], f"{P}/taroker/{m['id']}.svg")
        W["warot/" + m["id"]] = lettering(warot, f"{P}/warot/{m['id']}.svg")
    W["taroker/_game"] = lettering("Taroker", f"{P}/taroker/_game.svg"); W["warot/_game"] = lettering("Warot", f"{P}/warot/_game.svg")
    save()
    print(sorted(((v, k) for k, v in W.items()), reverse=True)[:6])
    for ch in "gpyJQj": g, up = ras(c[ord(ch)]); print(ch, "above", up, "below", g.shape[0] - up)
