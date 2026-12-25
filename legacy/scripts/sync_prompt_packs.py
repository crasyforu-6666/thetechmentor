#!/usr/bin/env python3
"""Add newly released AI-for-SAP prompt packs to data/digital-products.json.

The Zapier workflow "AI x SAP Prompt Publisher" releases one day per night: it
shares that day's Master Prompts doc and lists it in a public manifest on Drive.
This script turns manifest entries that are not on the site yet into free products.
Run build_digital_products.py afterwards.

    PROMPT_MANIFEST_ID=<drive file id> python3 scripts/sync_prompt_packs.py
"""
import json
import os
import re
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "digital-products.json")
CATEGORY = {"id": "prompts", "label": "AI Prompts (PDF)"}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def prompt_titles(markdown):
    """Headings of the viewer prompt pack (Part 2), used as the preview list."""
    part2 = re.split(r"Part 2", markdown, maxsplit=1)[-1]
    heads = re.findall(r"^#{2,3}\s+(.+)$", part2, flags=re.M)
    plain = [re.sub(r"[*\\]|\(SAP_.*?\)", "", h).strip() for h in heads]
    clean = [re.sub(r"^(Prompt\s+)?\d+[.:]\s*", "", h) for h in plain]
    return [c for c in clean if c][:6]


def product(entry):
    doc = f"https://docs.google.com/document/d/{entry['docId']}"
    pdf = get(f"{doc}/export?format=pdf")
    if not pdf.startswith(b"%PDF"):
        raise SystemExit(f"Day {entry['day']}: document is not publicly downloadable")
    preview = prompt_titles(get(f"{doc}/export?format=md").decode("utf-8", "replace"))
    day = int(entry["day"])
    return {
        "id": f"ai-sap-day-{day:02d}-prompts",
        "category": CATEGORY["id"],
        "title": f"AI for SAP, Day {day:02d} Prompts: {entry['title']}",
        "price": 0,
        "summary": f"Free copy-paste prompts from Day {day:02d} of the AI for SAP Consultants series. Verify every answer in your SAP system.",
        "format": "PDF",
        "pages": max(1, len(re.findall(rb"/Type\s*/Page(?![s\w])", pdf))),
        "file": None,
        "preview": preview or ["Demo prompts from the video", "Viewer prompt pack"],
        "link": f"{doc}/export?format=pdf",
    }


def main():
    manifest_id = os.environ["PROMPT_MANIFEST_ID"]
    manifest = json.loads(get(f"https://drive.google.com/uc?export=download&id={manifest_id}"))
    with open(DATA, encoding="utf-8") as f:
        data = json.load(f)
    have = {p["id"] for p in data["products"]}
    new = [product(e) for e in sorted(manifest, key=lambda e: int(e["day"]))
           if f"ai-sap-day-{int(e['day']):02d}-prompts" not in have]
    if not new:
        print("no new prompt packs")
        return
    if all(c["id"] != CATEGORY["id"] for c in data["categories"]):
        data["categories"].append(CATEGORY)
    data["products"].extend(new)
    with open(DATA, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")
    print("added " + ", ".join(p["id"] for p in new))


if __name__ == "__main__":
    main()
