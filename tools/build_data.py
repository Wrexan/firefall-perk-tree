#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the dataset: structural perk data + localized perk texts.

Sources:
  * tools/source/wiki_perks_parsed.json — {{Perk}} template params from the
    Firefall Archive Wiki (firefall-archive.fandom.com, patch v1.2.1843).
  * tools/source/slots_final.json — mapping of the 105 SWF grid slots to wiki
    perks (icon matching + the 16 named symbol classes of the SWF).
  * tools/source/slots_pos.json — icon centres (px) inside the grid sprite `t`.
  * tools/*_texts.py — perk texts per language (ru, uk, de, es, it).

Outputs:
  * src/data/perks.json        — structural data (no text)
  * src/i18n/perks/<lang>.json — perk texts (en from the wiki, the rest translated)
"""
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from de_texts import DE  # noqa: E402
from es_texts import ES  # noqa: E402
from it_texts import IT  # noqa: E402
from ru_texts import RU  # noqa: E402
from uk_texts import UK  # noqa: E402

SRC = os.path.join(HERE, "source")
ROOT = os.path.join(HERE, "..")
OUT_DATA = os.path.join(ROOT, "src", "data", "perks.json")
OUT_TEXT = os.path.join(ROOT, "src", "i18n", "perks")

# Class ("excl") numbers taken from the SWF (cl0 sprite frames / pcho rows):
# 10..13 Dreadnaught family, 20..22 Assault, 30..32 Biotech, 40..42 Engineer,
# 50..52 Recon.
FRAME_EXCL = {
    "Accord Dreadnaught": 10, "Rhino": 11, "Mammoth": 12, "Arsenal": 13,
    "Accord Assault": 20, "Tigerclaw": 21, "Firecat": 22,
    "Accord Biotech": 30, "Recluse": 31, "Dragonfly": 32,
    "Accord Engineer": 40, "Bastion": 41, "Electron": 42,
    "Accord Recon": 50, "Nighthawk": 51, "Raptor": 52,
}
COST = {"basic": 1, "inter": 2, "adv": 5, "master": 8, "ach": 1}

# 11 exclusive intermediate perks (one per advanced battleframe)
EXCLUSIVE_INTER = {
    "Ventilator", "Extinguisher", "Plasma Scoops", "Feedback Circuits",
    "Melding Converter", "Thick Skull", "Insulated Armor", "Magnetic Shielding",
    "Self-Cleaning Servos", "Reactive Armor", "SIN ICE",
}


def clean(text: str) -> str:
    text = re.sub(r"<!--.*?-->", "", text or "", flags=re.S)
    text = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", text)
    text = text.replace("'''", "").replace("''", "")
    text = text.replace("&nbsp;", " ")
    return " ".join(text.split()).strip()


def dump(path: str, payload) -> None:
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=1)


def main() -> int:
    wiki = json.load(open(os.path.join(SRC, "wiki_perks_parsed.json"), encoding="utf-8"))
    slots = json.load(open(os.path.join(SRC, "slots_final.json"), encoding="utf-8"))
    pos = json.load(open(os.path.join(SRC, "slots_pos.json"), encoding="utf-8"))

    slots.sort(key=lambda s: (s["y"], s["x"]))
    assert len(slots) == 105, len(slots)

    perks = []
    texts = {"en": {}, "ru": {}, "uk": {}, "de": {}, "es": {}, "it": {}}
    translated = (("ru", RU), ("uk", UK), ("de", DE), ("es", ES), ("it", IT))

    for i, slot in enumerate(slots):
        name = slot["pick"]
        page = wiki[name]
        lvl_raw = page.get("Level", "")  # '' | '0' | '10' | '20' | '30' | '40' | 'a'
        ach = lvl_raw == "a"
        level = 0 if lvl_raw in ("", "0", "a") else int(lvl_raw)
        frame = page.get("Battleframe") or None

        # Class-exclusive perks: the frame-unlock "passive" perks (Level 0) and
        # the 11 "exclusive" intermediate perks (one per advanced battleframe).
        excl = 0
        if frame and lvl_raw == "0":
            excl = FRAME_EXCL[frame]
        elif frame and lvl_raw == "20" and name in EXCLUSIVE_INTER:
            excl = FRAME_EXCL[frame]

        spot = pos[slot["name"]]
        perks.append({
            "id": i,
            "num": i,
            "symbol": slot["name"],
            "x": spot["x"],
            "y": spot["y"],
            "section": slot["sec"],
            "cost": COST[slot["sec"]],
            "level": level,
            "ach": ach,
            "frame": frame,
            "excl": excl,
        })

        texts["en"][str(i)] = {"title": name, "desc": clean(page.get("Desc", ""))}
        for lang, table in translated:
            title, desc = table[i]
            texts[lang][str(i)] = {"title": title, "desc": desc}

    # Sanity check: the exclusive basic slots (perksAExcl in the SWF) must be
    # exactly the perks with excl > 0 in the basic section.
    expect_basic = set(range(9, 17)) | set(range(33, 41))
    got_basic = {k for k, p in enumerate(perks) if p["excl"] and p["section"] == "basic"}
    assert got_basic == expect_basic, (sorted(got_basic), sorted(expect_basic))
    got_inter = {k for k, p in enumerate(perks) if p["excl"] and p["section"] == "inter"}
    assert got_inter == set(range(41, 52)), sorted(got_inter)
    assert len({k for k, p in enumerate(perks) if p["excl"]}) == 27

    dump(OUT_DATA, perks)
    for lang, payload in texts.items():
        dump(os.path.join(OUT_TEXT, f"{lang}.json"), payload)

    print(f"perks: {len(perks)} -> {OUT_DATA}")
    for lang in texts:
        print(f"texts [{lang}]: {len(texts[lang])} -> {OUT_TEXT}/{lang}.json")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
