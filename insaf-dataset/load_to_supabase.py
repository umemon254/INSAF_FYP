# INSAF FYP-II, task 50: load the legal dataset into Supabase for the AI assistant (RAG).
# 1. reads data/legal_sections.jsonl (made by clean_dataset.py)
# 2. keeps sections up to 1500 characters whole; cuts longer ones into chunks of about 1000 characters
#    at whole sub-sections (1), clauses (a) or sentences, and repeats the section's opening words in each part
# 3. makes an embedding for every chunk with Google Gemini (gemini-embedding-001, 768 numbers)
# 4. saves the chunks in the Supabase table legal_chunks (task 49)
# Run inside insaf-dataset:   python load_to_supabase.py
# Needs (PowerShell):  $env:SUPABASE_URL, $env:SUPABASE_SERVICE_KEY, $env:GEMINI_API_KEY
# Only Python's own libraries are used (no pip install needed).

import os, re, json, math, time, urllib.request, urllib.error

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SERVICE_KEY = os.environ.get("SUPABASE_SERVICE_KEY", "")
GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent"
MAX_CHARS = 1500    # a section up to this size stays one chunk
TARGET = 1000       # long sections are cut into chunks of about this size
MIN_LAST = 300      # a smaller last piece is joined to the chunk before it

# where a law text may be cut, from best to worst:
SPLITS = [r"\s(?=\(\d+[A-Z]?\)\s)",                 # before a sub-section  (1) (2) (2A)
          r"\s(?=\([a-z]{1,4}\)\s)",                 # before a clause       (a) (b) (i) (iv)
          r"(?<=[.;:])\s"]                             # after a sentence
MARKER = r"\s\((?:\d+[A-Z]?|[a-z]{1,4})\)\s"           # any sub-section or clause mark


def post_json(url, data, headers, method="POST"):
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data is not None else None,
                                 headers=headers, method=method)
    with urllib.request.urlopen(req) as r:
        body = r.read().decode()
        return json.loads(body) if body else None


def units(text, level=0):
    """Cut text at the best kind of point; a piece that is still too long is cut at the next kind."""
    if len(text) <= TARGET or level == len(SPLITS):
        return [text]
    out = []
    for piece in re.split(SPLITS[level], text):
        out += units(piece.strip(), level + 1) if len(piece) > TARGET else [piece.strip()]
    return out


def split_text(text):
    """Split a long section into chunks of whole sub-sections / clauses / sentences."""
    if len(text) <= MAX_CHARS:
        return [text]
    chunks, current = [], ""
    for u in units(text):
        if current and len(current) + 1 + len(u) > TARGET:
            chunks.append(current)
            current = u
        else:
            current = (current + " " + u).strip()
    if current:
        chunks.append(current)
    if len(chunks) > 1 and len(chunks[-1]) < MIN_LAST:        # no tiny last piece
        last = chunks.pop()
        chunks[-1] += " " + last
    # The opening words of a list (e.g. "In this Act, unless the context otherwise requires,-"
    # or "...on any one or more of the following grounds, namely:") are repeated at the start
    # of every later chunk, so each chunk still says what its clauses are about.
    first = re.search(MARKER, text[5:])
    lead = text[:first.start() + 5].strip() if first else ""
    if len(lead) <= 400 and lead.endswith((":", "-", "—", "_", ",")) and "Provided" not in lead:
        chunks = [chunks[0]] + [lead + " ... " + c for c in chunks[1:]]
    return chunks


def make_chunks(sections):
    rows = []
    for s in sections:
        pieces = split_text(s["text"])
        for n, piece in enumerate(pieces, start=1):
            rows.append({
                "id": s["id"] if len(pieces) == 1 else f"{s['id']}-p{n}",
                "section_id": s["id"], "law_id": s["law_id"], "law_title": s["law_title"],
                "short_name": s["short_name"], "act_no": s["act_no"], "amended_up_to": s["amended_up_to"],
                "area_of_law": s["area_of_law"], "chapter": s["chapter"], "section": s["section"],
                "title": s["title"], "keywords": s["keywords"], "text": piece, "source_url": s["source_url"],
            })
    return rows


def embed(row):
    """Text that is searched = law + section + title + keywords + text (see AI_REQUIREMENTS.md)."""
    text = (f"{row['short_name']}, section {row['section']}: {row['title']}\n"
            f"Keywords: {row['keywords']}\n{row['text']}")
    data = {"content": {"parts": [{"text": text}]}, "taskType": "RETRIEVAL_DOCUMENT",
            "outputDimensionality": 768}
    headers = {"Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY}
    for attempt in range(6):
        try:
            values = post_json(GEMINI_URL, data, headers)["embedding"]["values"]
            size = math.sqrt(sum(v * v for v in values))         # Google: normalise 768-size embeddings
            return [v / size for v in values]
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt < 5:                    # free-tier limit: wait and try again
                print("   Gemini limit reached, waiting 60 seconds ...")
                time.sleep(60)
            else:
                raise


def main():
    if not (SUPABASE_URL and SERVICE_KEY and GEMINI_KEY):
        print("Set $env:SUPABASE_URL, $env:SUPABASE_SERVICE_KEY and $env:GEMINI_API_KEY first.")
        return
    with open("data/legal_sections.jsonl", encoding="utf-8") as f:
        sections = [json.loads(line) for line in f if line.strip()]
    rows = make_chunks(sections)
    print(f"{len(sections)} sections -> {len(rows)} chunks")

    db = {"apikey": SERVICE_KEY, "Authorization": f"Bearer {SERVICE_KEY}", "Content-Type": "application/json"}
    post_json(SUPABASE_URL + "/rest/v1/legal_chunks?id=not.is.null", None, db, method="DELETE")  # start clean
    print("Old chunks removed.")

    batch = []
    for i, row in enumerate(rows, start=1):
        row["embedding"] = "[" + ",".join(f"{v:.6f}" for v in embed(row)) + "]"
        batch.append(row)
        if len(batch) == 20 or i == len(rows):                  # save 20 chunks at a time
            post_json(SUPABASE_URL + "/rest/v1/legal_chunks", batch, {**db, "Prefer": "return=minimal"})
            print(f"   saved {i} / {len(rows)}")
            batch = []
        time.sleep(0.7)                                         # stay under the free-tier speed limit
    print("Done. All chunks are in the table legal_chunks.")


if __name__ == "__main__":
    main()