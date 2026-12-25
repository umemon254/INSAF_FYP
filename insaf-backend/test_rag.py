# Task 53: runs the 24 test questions of insaf-dataset/AI_REQUIREMENTS.md through the same steps as /ask
# (main.find_answer) and writes rag_results.csv (all details) and rag_results.md (table for the report).
# Run it in insaf-backend with the same $env: keys as the backend:  python test_rag.py
import csv, time, urllib.error
import main

# question, sections that count as a correct source (empty = out of scope, must say "I don't know")
TESTS = [
    ("What counts as harassment at the workplace?", ["harassment_2010-s2"]),
    ("Office mein harassment ho rahi hai, complaint kahan karun?", ["harassment_2010-s3", "harassment_2010-s4", "harassment_2010-s8"]),
    ("What must my employer do about harassment?", ["harassment_2010-s11", "harassment_2010-schedule"]),
    ("FIR kaise darj hoti hai?", ["crpc_1898-s154"]),
    ("Main harassment ki FIR karwana chahti hoon, kya bayan ghar par record ho sakta hai?", ["crpc_1898-s154"]),
    ("Someone hacked my Facebook account. Is it a crime?", ["peca_2016-s3"]),
    ("Someone is sharing my private photos online.", ["peca_2016-s20", "peca_2016-s21"]),
    ("Someone keeps messaging and following me online.", ["peca_2016-s24"]),
    ("Is spreading fake news on social media a crime now?", ["peca_2016-s26A"]),
    ("Mera talaq ka case hai, kya karun?", ["mflo_1961-s7", "family_courts_1964-s5", "family_courts_1964-schedule"]),
    ("Police meri FIR nahi likh rahi, kya karun?", ["crpc_1898-s22A"]),
    ("Bail kaise milti hai?", ["crpc_1898-s497", "crpc_1898-s498"]),
    ("Mera cheque bounce ho gaya, kya ye jurm hai?", ["ppc_1860-s489F"]),
    ("Koi mujhe jaan se maarne ki dhamki de raha hai.", ["ppc_1860-s506"]),
    ("Raste mein koi larki ko ganday ishare karta hai, iski saza kya hai?", ["ppc_1860-s509"]),
    ("Biwi khula lena chahti hai, kya haq mehr wapas karna hoga?", ["family_courts_1964-s10", "dmma_1939-s2"]),
    ("Shohar 2 saal se kharcha nahi de raha, kya talaq le sakti hoon?", ["dmma_1939-s2"]),
    ("Kya shohar pehli biwi ki ijazat ke baghair doosri shadi kar sakta hai?", ["mflo_1961-s6", "dmma_1939-s2"]),
    ("Talaq ke baad bachon ki custody kis ko milti hai?", ["gwa_1890-s17", "gwa_1890-s25"]),
    ("Custody ka case kahan file karun?", ["gwa_1890-s9", "family_courts_1964-s25"]),
    ("Family case mein kitna time lagta hai aur fee kitni hai?", ["family_courts_1964-s12A", "family_courts_1964-s19"]),
    ("Case ke dauran kharcha kab milega?", ["family_courts_1964-s17A"]),
    ("Nikah register karwana zaroori hai?", ["mflo_1961-s5"]),
    ("Mera zameen ka jhagra hai, kya karun?", []),
]
CUTOFFS = [0.40, 0.45, 0.50, 0.55, 0.60, 0.65, 0.70]

def ask_once(q):
    for attempt in range(5):
        try:
            return main.find_answer(q)
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 4:
                raise
            print("   too many requests, waiting 60 s ...")   # free Groq / Gemini per-minute limits
            time.sleep(60)

def short(c):
    return f"{c['short_name']} s.{c['section']} ({c['similarity']:.2f})"

rows = []
for n, (q, expected) in enumerate(TESTS, start=1):
    print(f"{n}/24 {q}")
    search, found, used, answer = ask_once(q)
    answered = bool(used)
    # best similarity of a correct section among the 5 found (0 = not found)
    hit = max([c["similarity"] for c in found if c["section_id"] in expected] or [0])
    used_ok = any(c["section_id"] in expected for c in used)
    if not expected:
        result = "PASS" if not answered else "FAIL: answered an out-of-scope question"
    elif answered and used_ok:
        result = "PASS"
    elif answered:
        result = "FAIL: wrong source"
    elif hit:
        result = "FAIL: said don't know (right section was found)"
    else:
        result = "FAIL: right section not found"
    rows.append({"no": n, "question": q, "expected": " ".join(expected) or "out of scope",
                 "search_words": search, "top5": "; ".join(short(c) for c in found),
                 "top_similarity": round(found[0]["similarity"], 3) if found else 0,
                 "expected_similarity": round(hit, 3),
                 "sources_used": "; ".join(short(c) for c in used) or "-",
                 "result": result, "answer": answer})
    print("  ", result)
    time.sleep(3)   # stay under the free per-minute limits

with open("rag_results.csv", "w", newline="", encoding="utf-8-sig") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0]))
    w.writeheader()
    w.writerows(rows)

# cut-off check: the 5 pieces are found before the cut-off, so one run shows every cut-off
in_scope = [r for r in rows if r["expected"] != "out of scope"]
out_scope = [r for r in rows if r["expected"] == "out of scope"]
passed = sum(r["result"] == "PASS" for r in rows)
lines = ["# INSAF AI assistant - test results (task 53)", "",
         f"Model: {main.GROQ_MODEL}, embeddings: gemini-embedding-001 (768), top 5 pieces, cut-off {main.MIN_SIMILARITY}", "",
         f"**Passed: {passed} of {len(rows)}**", "",
         "| # | Question | Expected source | Sources used by the answer | Similarity of expected source | Result |",
         "|---|---|---|---|---|---|"]
for r in rows:
    lines.append(f"| {r['no']} | {r['question']} | {r['expected']} | {r['sources_used']} | "
                 f"{r['expected_similarity'] or 'not in top 5'} | {r['result']} |")
lines += ["", "## Cut-off check", "",
          "Questions whose correct section is in the top 5 AND at or above the cut-off (only these can be answered "
          "correctly), and out-of-scope questions whose best piece is still above the cut-off (these depend on the "
          "YES/NO check alone).", "",
          "| Cut-off | Correct section kept (of %d) | Out-of-scope questions still above cut-off (of %d) |"
          % (len(in_scope), len(out_scope)), "|---|---|---|"]
for t in CUTOFFS:
    kept = sum(r["expected_similarity"] >= t for r in in_scope)
    leak = sum(r["top_similarity"] >= t for r in out_scope)
    lines.append(f"| {t:.2f} | {kept} | {leak} |")
with open("rag_results.md", "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")

print(f"\nPassed {passed} of {len(rows)}. Saved rag_results.csv and rag_results.md")
