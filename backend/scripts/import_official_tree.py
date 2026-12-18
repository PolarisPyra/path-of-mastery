"""Import the official PoE 2 passive tree export from Grinding Gear Games for the web workspace.

Source: https://github.com/grindinggear/poe2-skilltree-export (data.json + sprite atlases).

Writes frontend/public/passive-tree/:
  tree.json   compact render data (nodes, edges with exact arc geometry, classes, ascendancies, sprites)
  *.webp      the official sprite sheets, copied unchanged

Node ids are the official skill hashes, the same ids Path of Building 2 stores, so the
selected passives of an imported build line up with this layout directly.

Usage:
    uv run python scripts/import_official_tree.py [path-to-local-export-checkout]
Without a path the export is shallow-cloned into a temporary directory.
"""

from __future__ import annotations

import json
import math
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

REPO = "https://github.com/grindinggear/poe2-skilltree-export.git"
OUT_DIR = Path(__file__).resolve().parents[2] / "frontend" / "public" / "passive-tree"

# Sheets the renderer uses (line.webp is not needed: connections are stroked from exact arc data).
SHEETS = [
    "frame", "skills", "skills-disabled", "group-background", "jewel",
    "mastery-effect-active", "mastery-effect-disabled",
]
MARKUP_RE = re.compile(r"\[(?:[^\]|]*\|)?([^\]]*)\]")


def clean(text: str) -> str:
    """'[Hit|Hits] against you' -> 'Hits against you'."""
    return MARKUP_RE.sub(lambda m: m.group(1), text)


def r1(v: float) -> float:
    return round(v, 1)


def build(src: Path) -> dict:
    data = json.loads((src / "data.json").read_text(encoding="utf-8"))
    nodes: dict[str, dict] = data["nodes"]
    groups: dict[str, dict] = data["groups"]
    assets = src / "assets"

    # --- Sprites -----------------------------------------------------------------------
    sheets: list[dict] = []
    sprites: dict[str, list] = {}

    def add_sheet(name: str) -> int:
        meta = json.loads((assets / f"{name}.json").read_text(encoding="utf-8"))
        idx = len(sheets)
        sheets.append({"file": meta["meta"]["image"], "scale": float(meta["meta"]["scale"])})
        for key, fr in meta["frames"].items():
            f = fr["frame"]
            sprites[key] = [idx, f["x"], f["y"], f["w"], f["h"]]
        return idx

    for name in SHEETS:
        add_sheet(name)

    # --- Classes and ascendancies --------------------------------------------------------
    released: dict[str, str] = {}  # ascendancy id -> display name
    classes = []
    for cls in data["classes"]:
        art = assets / f"background-{cls['name'].lower()}.json"
        has_art = art.exists()
        if has_art:
            add_sheet(f"background-{cls['name'].lower()}")
        ascs = []
        for i, asc in enumerate(cls.get("ascendancies") or [], start=1):
            if not asc.get("name"):
                continue  # announced but not released yet
            released[asc["id"]] = asc["name"]
            ascs.append({
                "id": asc["id"],
                "name": asc["name"],
                "art": f"class{cls['name']}:Class{i}" if has_art else None,
            })
        classes.append({
            "name": cls["name"],
            "art": f"class{cls['name']}:Class0" if has_art else None,
            "ascendancies": ascs,
        })

    # --- Nodes -------------------------------------------------------------------------
    def kind(n: dict) -> str:
        if "classStartIndex" in n:
            return "start"
        if n.get("isMastery"):
            return "mastery"
        if n.get("isAscendancyStart"):
            return "ascStart"
        if n.get("isJewelSocket"):
            return "jewel"
        if n.get("isKeystone"):
            return "keystone"
        if n.get("isNotable"):
            return "notable"
        return "normal"

    keep: dict[str, dict] = {}
    for nid, n in nodes.items():
        if nid == "root" or "x" not in n:
            continue
        asc = n.get("ascendancyId")
        if asc and asc not in released:
            continue
        keep[nid] = n

    out_nodes = []
    for nid, n in keep.items():
        k = kind(n)
        row: dict = {"id": nid, "x": r1(n["x"]), "y": r1(n["y"]), "k": k, "g": n["group"]}
        if k == "mastery":
            row["fx"] = n.get("activeEffectImage")
        else:
            row["n"] = clean(n.get("name") or "")
            row["i"] = n.get("icon")
            stats = [clean(s) for s in n.get("stats") or []]
            if stats:
                row["s"] = stats
            if n.get("flavourText"):
                row["f"] = [clean(s) for s in n["flavourText"]]
        if n.get("ascendancyId"):
            row["a"] = n["ascendancyId"]
        if n.get("isBlighted"):
            row["b"] = 1
        if n.get("isMultipleChoiceOption") or n.get("isMultipleChoice"):
            row["mc"] = 1
        if n.get("isGenericAttribute"):
            row["attr"] = 1
        uc = n.get("unlockConstraint")
        if uc and uc.get("ascendancy"):
            row["lock"] = uc["ascendancy"]
        if k == "start":
            row["cls"] = [data["classes"][i]["name"] for i in n["classStartIndex"] if i < len(data["classes"])]
        out_nodes.append(row)

    # --- Edges (exact geometry) ----------------------------------------------------------
    conn: dict[tuple[str, str], dict] = {}
    for nid, n in keep.items():
        for c in n.get("connections") or []:
            conn[(nid, c["to"])] = c

    edges = []
    seen: set[tuple[str, str]] = set()
    for nid, n in keep.items():
        for to in n.get("out") or []:
            m = keep.get(to)
            if m is None:
                continue
            pair = (nid, to) if nid < to else (to, nid)
            if pair in seen:
                continue
            seen.add(pair)
            if n.get("isMastery") or m.get("isMastery"):
                continue
            if n.get("hideConnection") or m.get("hideConnection"):
                continue
            if n.get("ascendancyId") != m.get("ascendancyId"):
                continue  # class start -> ascendancy start link is not drawn
            edge: list = [nid, to]
            c = conn.get((nid, to)) or conn.get((to, nid))
            if c is not None:
                if c.get("orbit"):
                    cx, cy = c["orbitX"], c["orbitY"]
                    edge += [r1(cx), r1(cy), r1(math.dist((n["x"], n["y"]), (cx, cy)))]
            elif n["group"] == m["group"] and n["orbit"] == m["orbit"] and n["orbit"] > 0:
                g = groups[str(n["group"])]
                edge += [r1(g["x"]), r1(g["y"]), r1(math.dist((n["x"], n["y"]), (g["x"], g["y"])))]
            edges.append(edge)

    # --- Ascendancy art placement: centre of each ascendancy's node cluster ---------------
    boxes: dict[str, list[float]] = {}
    for n in keep.values():
        a = n.get("ascendancyId")
        if not a or n.get("unlockConstraint"):
            continue
        b = boxes.setdefault(a, [math.inf, math.inf, -math.inf, -math.inf])
        b[0], b[1] = min(b[0], n["x"]), min(b[1], n["y"])
        b[2], b[3] = max(b[2], n["x"]), max(b[3], n["y"])
    for cls in classes:
        for asc in cls["ascendancies"]:
            b = boxes.get(asc["id"])
            if b:
                asc["x"], asc["y"] = r1((b[0] + b[2]) / 2), r1((b[1] + b[3]) / 2)

    return {
        "version": "poe2-skilltree-export",
        "bounds": [data["min_x"], data["min_y"], data["max_x"], data["max_y"]],
        "sheets": sheets,
        "sprites": sprites,
        "classes": classes,
        "nodes": out_nodes,
        "edges": edges,
    }


def main() -> None:
    tmp = None
    if len(sys.argv) > 1:
        src = Path(sys.argv[1]).resolve()
    else:
        tmp = tempfile.mkdtemp(prefix="poe2-tree-")
        subprocess.run(["git", "clone", "--depth", "1", REPO, tmp], check=True)
        src = Path(tmp)
    try:
        rev = subprocess.run(["git", "-C", str(src), "log", "-1", "--format=%h %s"],
                             capture_output=True, text=True).stdout.strip()
        tree = build(src)
        if rev:
            tree["version"] = rev
        OUT_DIR.mkdir(parents=True, exist_ok=True)
        for old in OUT_DIR.glob("*.webp"):
            old.unlink()
        for sheet in tree["sheets"]:
            shutil.copy2(src / "assets" / sheet["file"], OUT_DIR / sheet["file"])
        (OUT_DIR / "tree.json").write_text(json.dumps(tree, separators=(",", ":")), encoding="utf-8")
        print(f"Wrote {len(tree['nodes'])} nodes, {len(tree['edges'])} edges, "
              f"{len(tree['sheets'])} sheets to {OUT_DIR} ({tree['version']})")
    finally:
        if tmp:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
