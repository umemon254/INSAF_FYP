"""
INSAF legal dataset - cleaning script (FYP-I, Phase 4).

Reads the law PDFs in raw/ (listed in sources.csv), cleans the text and splits it
into one record per section, and adds the search words from keywords.csv. Writes:
    data/legal_sections.jsonl   one JSON object per line (for the AI assistant in FYP-II)
    data/legal_sections.csv     the same records, to open in Excel
    data/cleaning_report.txt    what was removed and found for each law

Run (inside insaf-dataset/):
    pip install -r requirements.txt
    python clean_dataset.py
"""
import csv, json, os, re
from collections import Counter
import pypdfium2

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "raw")
OUT = os.path.join(HERE, "data")

# "12. Short title.—", "[22A. Online grooming.—", "[26A, Punishment ...", "[“489G. ...", "25-A. Transfer ...", "(2E) Removal of ...__"
SECTION = re.compile(r"^\[?“?(?:(\d{1,3}(?:-?[A-Z]{1,2})?)[.,]|\((\d{1,3}[A-Z]{1,2})\))\s+([A-Z\[].*)$")
# title ends with a dash ".—"  ".―"  ".__"  ".-"  ":-" ...
TITLE_DASH = re.compile(r"^(.{2,250}?)\s*(?:\.?\s*[—–―]+|\.?\s*_{1,3}|[.:]-)\s*(.*)$")
# ... or with a plain full stop: "2. Definitions. In this Act ..."
TITLE_STOP = re.compile(r"^(.{2,250}?)\.(?:\s+(.*))?$")
CHAPTER = re.compile(r"^\[?CHAPTER[\s-]+[IVXLC0-9]+[A-Z]?\b", re.I)
SCHEDULE = re.compile(r"^(THE\s+)?SCHEDULE\b")
PAGE_NUMBER = re.compile(r"^(page\s*)?\d{1,4}(\s*of\s*\d{1,4})?$", re.I)     # "7", "Page 7 of 39"
LINE_ONLY = re.compile(r"^[_\-—–\s]+$")                                        # "________"
GAZETTE_NO = re.compile(r"^M\s*-\s*\d+$")                                       # "M - 302" (Gazette number)
CONTENTS = re.compile(r"\.{5,}|…{2,}")                                         # contents lines have dot leaders
FOOTNOTE = re.compile(r"^\d{0,3}\s*(subs|ins|added|omitted|deleted|numbered|renumbered|inserted|substituted|amended)\b"
                      r".*(\bact\b|\ba\.o\.|\bordinance\b|\border\b|\bof \d{4}\b)", re.I)
GLUED_FOOTNOTE = re.compile(r"^\d{1,2}[A-Z][a-z]")                             # "2For notifications ...", "3The words ..."
EDITOR_NOTE = re.compile(r"^Gazette Notifications of|chronological sequence\.?$")    # Pakistan Code note in CrPC 497
INLINE_FOOTNOTE = re.compile(r"\s\d{1,2}(Subs|Ins|Added|Omitted)\.\s+by\b.*$")

# Text to correct in one law: words missing from the PDF's text layer (they are only in the
# page picture), a footnote number in the middle of a line, a stray sub-heading.
# (law_id, text in the PDF, correct text from the printed page)
FIXES = [
    ("harassment_2010", "aggrieved by decision of the penalty is imposed",
     "aggrieved by decision of the Competent Authority on whom minor or major penalty is imposed"),
    ("harassment_2010", "may recruit such provided by the respective Governments",
     "may recruit such staff as required to achieve the purposes of this Act and the finances will be "
     "provided by the respective Governments"),
    ("mflo_1961", "on such date 1 as the", "on such date as the"),
    ("gwa_1890", "of the person of the minor. General", "of the person of the minor."),
]

# Words that are joined together in the PDF ("receiptof" -> "receipt of"), and a stray "`".
WORD_FIXES = [
    ("Protectionagainst", "Protection against"), ("actionagainst", "action against"),
    ("beingin", "being in"), ("berepresented", "be represented"), ("herfrom", "her from"),
    ("insection", "in section"), ("labourof", "labour of"), ("ofninety", "of ninety"),
    ("onoath", "on oath"), ("orinvestigation", "or investigation"), ("receiptof", "receipt of"),
    ("renderedor", "rendered or"), ("representationwithin", "representation within"),
    ("themanagement", "the management"), ("carryout", "carry out"), ("twentyfour", "twenty-four"),
    ("`the employer", "the employer"),
]


def read_pdf(path):
    """Return the text lines of every page."""
    pdf = pypdfium2.PdfDocument(path)
    pages = []
    for i in range(len(pdf)):
        text = pdf[i].get_textpage().get_text_range()
        # hidden characters: \ufffe and \u00ad = hyphen, \u037e = a semicolon that looks like ";"
        text = text.replace("\ufffe", "-").replace("\u00ad", "-").replace("\u037e", ";")
        pages.append(text.splitlines())
    pdf.close()
    return pages


def clean(pages, report):
    """Remove page numbers, repeated headers/footers, contents lines and amendment footnotes."""
    # a short line that appears on many pages is a running header or footer
    counts = Counter(line.strip() for lines in pages for line in set(lines) if line.strip())
    repeated = {t for t, n in counts.items() if len(pages) >= 3 and n >= max(3, len(pages) * 0.3) and len(t) < 120}

    removed = Counter()
    kept = []
    for lines in pages:
        for line in lines:
            t = line.strip()
            if INLINE_FOOTNOTE.search(t):          # "... Magistrate. 1Subs. by A.O., 1937 ..." -> "... Magistrate."
                t = INLINE_FOOTNOTE.sub("", t)
                removed["amendment footnotes"] += 1
            if not t or LINE_ONLY.match(t) or GAZETTE_NO.match(t):
                continue
            if PAGE_NUMBER.match(t):
                removed["page numbers"] += 1
            elif t in repeated:
                removed["headers/footers"] += 1
            elif CONTENTS.search(t):
                removed["contents lines"] += 1
            elif FOOTNOTE.match(t) or GLUED_FOOTNOTE.match(t) or EDITOR_NOTE.search(t):
                removed["amendment footnotes"] += 1
            elif t.startswith("[") and kept and re.search(r"(^|\s)\d{1,2}$", kept[-1]):
                # "extend to 1" + "[fourteen years" -> "extend to [fourteen years" (1 = footnote number)
                kept[-1] = re.sub(r"\s*\d{1,2}$", "", kept[-1]) + " " + t
            else:
                # "1[any person]" -> "[any person]" (footnote number before amended words)
                kept.append(re.sub(r"(^|\s)\d{1,2}(?=\[)", r"\1", t))
    report.append("  removed: " + (", ".join(f"{n} {k}" for k, n in removed.items()) or "nothing"))
    return kept


def cut(lines, start_text, end_text, report):
    """Keep only the part from start_text (first match) up to end_text (first match after it)."""
    start, end = 0, len(lines)
    if start_text:
        hits = [i for i, l in enumerate(lines) if start_text.lower() in l.lower()]
        if hits:
            start = hits[0]
        else:
            report.append(f"  WARNING: start text '{start_text}' not found, using the whole file")
    if end_text:
        hits = [i for i, l in enumerate(lines) if i > start and end_text.lower() in l.lower()]
        if hits:
            end = hits[0]
            report.append(f"  cut at line {end}: '{lines[end][:80]}'")
    return lines[start:end]


def join(lines):
    """Join PDF lines into normal text; keep a new line before (1), (a), (i) ... and fix split words."""
    text = ""
    for line in lines:
        if not text:
            text = line
        elif text.endswith("-") and line[:1].islower():
            text = text[:-1] + line
        elif line.startswith(("(", "[(")):
            text += "\n" + line
        else:
            text += " " + line
    text = re.sub(r"^[_—–―\s]+", "", text)           # "__ (1) As soon ..." -> "(1) As soon ..."
    text = re.sub(r"\]\d{1,2}\s*\]", "]]", text)     # "[:]6 ]" -> "[:]]" (footnote number)
    text = re.sub(r"\]\d{1,2}(?=\s|$)", "]", text)    # "thought).]1" -> "thought).]"
    text = re.sub(r"(^|\s)\d{1,2}(?=\*)", r"\1", text) # "Chairman 3* * *" -> "Chairman * * *"
    text = re.sub(r"^\d{1,2}\s?(?=\[)", "", text)     # "1 [(1) Notwithstanding" -> "[(1) Notwithstanding"
    return re.sub(r"[ \t]+", " ", text).strip()


def heading(lines, i):
    """If lines[i] starts a section, return (number, title, first text, lines used). Else None."""
    m = SECTION.match(lines[i])
    if not m:
        return None
    number, in_brackets = (m.group(1) or m.group(2)).replace("-", ""), m.group(2) is not None
    rest = m.group(3)
    for extra in range(3):                            # the title may go on to the next line
        if extra:
            if i + extra >= len(lines):
                return None
            rest += " " + lines[i + extra]
        d = TITLE_DASH.match(rest)
        if d:
            stop = re.search(r"\.\s+(?=[A-Z(])", d.group(1))   # "...not known. In a suit ...__" -> title ends at "known"
            if stop:
                return number, d.group(1)[:stop.start()], rest[stop.end():], extra + 1
            return number, d.group(1), d.group(2), extra + 1
        s = TITLE_STOP.match(rest)
        if s and not in_brackets:                     # "(1A) Text." is a sub-section, not a section
            if len(s.group(1)) > 150:                 # no title, the section starts with its text
                return number, "", rest, extra + 1
            return number, s.group(1), s.group(2) or "", extra + 1
    return None


def split_sections(lines, law, report):
    """One record per section. Text before section 1 = preamble, SCHEDULE at the end = schedule."""
    records, current, chapter = [], None, ""

    def start(section, title, first_line):
        nonlocal current
        current = {"section": section, "title": title.replace("[", "").replace("]", "").strip(" .,"), "chapter": chapter, "lines": [first_line] if first_line else []}
        records.append(current)

    start("preamble", "Preamble", "")
    i = 0
    while i < len(lines):
        line = lines[i]
        h = heading(lines, i)
        if CHAPTER.match(line):
            chapter = line.replace("[", "").replace("]", "")
            for _ in range(2):                              # chapter title on the next 1-2 lines
                nxt = lines[i + 1] if i + 1 < len(lines) else ""
                if not (nxt.isupper() and not SECTION.match(nxt) and not CHAPTER.match(nxt)):
                    break
                chapter += " " + nxt.replace("[", "").replace("]", "")
                i += 1
        elif SCHEDULE.match(line):
            start("schedule", line, "")
        elif h and current["section"] != "schedule":   # "1. Dissolution of marriage" in a Schedule is an item
            start(h[0], h[1], h[2])
            i += h[3] - 1
        else:
            current["lines"].append(line)
        i += 1

    out, seen, fixed_words = [], Counter(), [0]
    keep = [s.strip() for s in law["keep_sections"].split(";") if s.strip()]
    for r in records:
        text = join(r["lines"])
        if not text or (keep and r["section"] not in keep):
            continue
        for law_id, wrong, right in FIXES:
            if law_id == law["law_id"] and wrong in text:
                text = text.replace(wrong, right)
                report.append(f"  fixed text in section {r['section']} (list FIXES)")
        for wrong, right in WORD_FIXES:
            if re.search(r"(?<![A-Za-z])" + re.escape(wrong) + r"(?![A-Za-z])", text):
                text = re.sub(r"(?<![A-Za-z])" + re.escape(wrong) + r"(?![A-Za-z])", right, text)
                fixed_words[0] += 1
        seen[r["section"]] += 1
        sid = r["section"] if seen[r["section"]] == 1 else f"{r['section']}-{seen[r['section']]}"
        out.append({
            "id": f"{law['law_id']}-{'s' if sid[0].isdigit() else ''}{sid}",   # peca_2016-s26A, peca_2016-preamble
            "law_id": law["law_id"],
            "law_title": law["law_title"],
            "short_name": law["short_name"],
            "act_no": law["act_no"],
            "amended_up_to": law["amended_up_to"],
            "area_of_law": law["area_of_law"],
            "chapter": r["chapter"],
            "section": r["section"],
            "title": r["title"],
            "keywords": "",
            "text": text,
            "char_count": len(text),
            "source_org": law["source_org"],
            "source_url": law["source_url"],
        })

    if fixed_words[0]:
        report.append(f"  joined words split: {fixed_words[0]}")
    numbered = [r["section"] for r in out if r["section"][0].isdigit()]
    report.append(f"  sections: {len(numbered)}" + (f" (first {numbered[0]}, last {numbered[-1]})" if numbered else ""))
    if numbered and not keep:
        report.append("  found: " + ", ".join(numbered))
    twice = [s for s, n in seen.items() if n > 1]
    if twice:
        report.append(f"  WARNING: section numbers found twice: {', '.join(twice)} (check the cut / contents page)")
    if keep and not numbered:
        report.append(f"  WARNING: section {', '.join(keep)} not found")
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(HERE, "sources.csv"), encoding="utf-8") as f:
        laws = list(csv.DictReader(f))

    all_records, report = [], []
    for law in laws:
        path = os.path.join(RAW, law["file_name"])
        report.append(f"{law['short_name']} ({law['file_name']})")
        if not os.path.exists(path):
            report.append(f"  MISSING: put the PDF in raw/ - download it from {law['source_url']}")
            continue
        print("Reading", law["file_name"], "...")
        pages = read_pdf(path)
        chars = sum(len(l) for lines in pages for l in lines)
        report.append(f"  pages: {len(pages)}, characters read: {chars}")
        if chars < 200:
            report.append("  WARNING: almost no text - this PDF is probably a scan. Use the copy from source_url.")
            continue
        lines = cut(clean(pages, report), law["start_text"], law["end_text"], report)
        all_records += split_sections(lines, law, report)

    # search words (everyday English + Roman Urdu) from keywords.csv, matched by id
    keywords = {}
    if os.path.exists(os.path.join(HERE, "keywords.csv")):
        with open(os.path.join(HERE, "keywords.csv"), encoding="utf-8-sig") as f:
            keywords = {row["id"].strip(): row["keywords"].strip() for row in csv.DictReader(f)}
    for r in all_records:
        r["keywords"] = keywords.get(r["id"], "")
    ids = {r["id"] for r in all_records}
    report.append(f"\nkeywords: {sum(1 for r in all_records if r['keywords'])} of {len(all_records)} sections")
    missing = [r["id"] for r in all_records if not r["keywords"]]
    if missing:
        report.append("  no keywords yet: " + ", ".join(missing))
    unknown = [k for k in keywords if k not in ids]
    if unknown:
        report.append("  WARNING: these ids in keywords.csv match no section (check the spelling): " + ", ".join(unknown))

    with open(os.path.join(OUT, "legal_sections.jsonl"), "w", encoding="utf-8") as f:
        for r in all_records:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    if all_records:
        with open(os.path.join(OUT, "legal_sections.csv"), "w", newline="", encoding="utf-8-sig") as f:
            w = csv.DictWriter(f, fieldnames=list(all_records[0]))
            w.writeheader()
            w.writerows(all_records)
    report.append(f"\nTOTAL records: {len(all_records)}")
    with open(os.path.join(OUT, "cleaning_report.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(report) + "\n")
    print("\n".join(report))


if __name__ == "__main__":
    main()