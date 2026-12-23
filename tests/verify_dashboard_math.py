"""Check public documentation against the edition, using only the standard library."""

import datetime as dt
import json
import re
from itertools import accumulate
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"


def check_links():
    count = 0
    for folder in (".", "data", "src", "reports", "tests"):
        for page in (ROOT / folder).glob("*.md"):
            for link in re.findall(r"\]\(([^)]+)\)", page.read_text(encoding="utf-8")):
                url = urlsplit(link)
                if url.scheme or not url.path:
                    continue
                target = (page.parent / unquote(url.path)).resolve()
                if not target.is_relative_to(ROOT) or not target.exists():
                    raise ValueError(f"{page.name} has a broken link to {link}")
                count += 1
    print(f"Verified {count} local documentation links")


def counts(packed, start, end):
    # Decode only the date offsets, road types and person counts needed here.
    cols = packed["cols"]
    base = dt.date.fromisoformat(packed["day0"])
    rows = zip(accumulate(cols["day"]), cols["road"], cols["k"], cols["a"], strict=True)
    for offset, road, killed, injured in rows:
        if start <= base + dt.timedelta(days=offset) <= end:
            yield road, killed, injured


def check_readme():
    catalog = json.loads((DOCS / "api/v1/index.json").read_text())
    start, end, edition = (dt.date.fromisoformat(catalog[k]) for k in ("from", "through", "edition"))
    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    period = f"{edition:%B} {edition.day}, {edition.year} edition covers {start:%B %Y} through {end:%B %Y}"
    if period not in readme:
        raise ValueError(f"Check README edition and coverage against {period}")
    surface = [0, 0, 0]
    total = [0, 0, 0]
    for filename in ("crashes.packed.json", "freeway_crashes.packed.json"):
        packed = json.loads((DOCS / filename).read_text())
        for road, killed, injured in counts(packed, start, end):
            total[0] += 1
            total[1] += killed
            total[2] += injured
            if road == 0:
                surface[0] += 1
                surface[1] += killed
                surface[2] += injured
    for label, values in (("Surface streets", surface), ("All road types", total)):
        row = "| " + label + " | " + " | ".join(f"{n:,}" for n in values) + " |"
        if row not in readme.splitlines():
            raise ValueError(f"Check the README row against published records: {row}")
        print(row)


if __name__ == "__main__":
    check_links()
    check_readme()
