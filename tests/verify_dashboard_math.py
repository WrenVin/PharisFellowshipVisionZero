"""Check public documentation against the edition, using only the standard library."""

import datetime as dt
import json
import re
from itertools import accumulate
from collections import Counter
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
    # Person codes include travel mode, fatal flag, age group and sex.
    # The crash-level KABCO counts used for costs can differ from person records.
    people = []
    for entry in packed["people"]:
        codes = [int(code) for code in entry.split(",")]
        killed = sum((code >> 5) & 1 for code in codes)
        people.append((killed, len(codes) - killed))
    differences = Counter()
    rows = zip(accumulate(cols["day"]), cols["road"], cols["ppl"], cols["k"], cols["a"], strict=True)
    for offset, road, index, k, a in rows:
        if start <= base + dt.timedelta(days=offset) <= end:
            killed, injured = people[index] if index != -1 else (0, 0)
            if (k, a) != (killed, injured):
                differences[(road, k - killed, a - injured)] += 1
            yield road, killed, injured
    print("Crash minus person counts by (road, killed, injured)", dict(differences))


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
