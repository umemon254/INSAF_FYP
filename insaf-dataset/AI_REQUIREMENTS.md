# INSAF Legal Dataset and AI Assistant Requirements (FYP-I, Phase 4)
 
This file covers the FYP-I Phase 4 work from the proposal:
- which Pakistani legal sources were chosen
- how they are collected and cleaned
- how the dataset is organised
- what the AI Legal Assistant (built in FYP-II) needs from it
 
## 1. Legal sources (scope for FYP-I)
 
| Law | Act no. | Version used | Area of law in INSAF | Part kept |
|---|---|---|---|---|
| Protection against Harassment of Women at the Workplace Act, 2010 | IV of 2010 | Amended up to Act V of 2022 (25 Jan 2022) | Harassment | Whole Act + Schedule (Code of Conduct) |
| Prevention of Electronic Crimes Act, 2016 (PECA) | XL of 2016 | Amended up to Act XXXVII of 2023, Act XXV of 2024 and Act II of 2025 (Pakistan Code copy of 7 Feb 2025) | Criminal Defense | Whole Act (92 sections) |
| Code of Criminal Procedure, 1898 | V of 1898 | Pakistan Code copy | Criminal Defense | Sections 22A (Justice of the Peace, e.g. when police refuse an FIR), 154 (FIR), 155 (non-cognizable cases), 497 and 498 (bail) |
| Pakistan Penal Code, 1860 | XLV of 1860 | Amended up to 14 Dec 2023 (SJA copy) | Criminal Defense | Sections 354, 354A (assault on women), 489F (bounced cheque), 506 (threats), 509 (insulting modesty, sexual harassment) |
| Muslim Family Laws Ordinance, 1961 (MFLO) | VIII of 1961 | Amended up to 4 Dec 2021 (SJA copy) | Family | Whole Ordinance (11 sections: nikah registration, second marriage, talaq, maintenance, dower) |
| Dissolution of Muslim Marriages Act, 1939 (DMMA) | VIII of 1939 | Pakistan Code copy of 29 May 2024 | Family | Whole Act (5 sections: grounds on which a wife can get a divorce) |
| Family Courts Act, 1964 | W.P. Act XXXV of 1964 | Federal copy updated till 17 Jan 2025 | Family | Whole Act (32 sections) + Schedule (list of family cases) |
| Guardians and Wards Act, 1890 (GWA) | VIII of 1890 | Pakistan Code copy (printed Feb 2025) | Family | Sections 7, 9, 12, 17, 19, 24, 25 (guardianship and child custody) |
 
- **Copies used:**
  - Harassment Act: the Gazette of Pakistan copy with the 2022 amendments marked in brackets and footnotes (FOSPAH).
  - PECA and CrPC: the official copies from The Pakistan Code (pakistancode.gov.pk), with each amendment written into the text and marked in brackets and footnotes.
  - Penal Code: the Sindh Judicial Academy copy "amendment up to date till 14th December, 2023".
  - MFLO: the Sindh Judicial Academy copy "amendments up to date till 4 December 2021".
  - DMMA, Family Courts Act and GWA: copies from The Pakistan Code.
  - The Family Courts Act copy is the federal version. Punjab, Sindh, KP and Balochistan have made their own amendments to it, so a province's copy can differ in places (for example court fees and time limits).
- **Checking against the official text:** each amendment can be checked against the Gazette of Pakistan copy on na.gov.pk (`verify_url` in `sources.csv`).
- **Why these laws:** they match the problems INSAF users most often bring:
  - harassment at work
  - online abuse, hacking and fake content
  - how to register an FIR, and what to do when the police refuse
  - bail
  - the punishment for harassment, threats and bounced cheques
  - family problems: talaq, khula, maintenance (nan nafqa), haq mehr, second marriage, nikah registration and child custody
 
## 2. Collection and cleaning (`clean_dataset.py`)
 
1. **Collect:** the PDFs are downloaded by hand from `source_url` into `raw/`, using the file names in `sources.csv`.
2. **Extract:** the text of every page is read with pypdfium2. (pdfplumber was tried first but broke words in these PDFs, for example "Auth ority" and "sub section".)
3. **Clean.** Removed:
   - page numbers ("7", "Page 7 of 39") and lines of only underscores
   - running headers and footers (any short line that repeats on at least 30% of pages)
   - contents-page lines (dot leaders)
   - amendment footnotes (for example "Subs. by Act No. II of 2025, s.2.")
   - the Gazette number ("M - 302")
   - footnotes stuck to the end of a text line ("... Magistrate. 1Subs. by A.O., 1937 ...")
   - footnote numbers in front of amended words, so `1[any person]` becomes `[any person]`. The brackets are kept because they mark amended text.
   - footnote numbers after a bracket or before omitted text (`thought).]1`, `Chairman 3* * *`)
   - footnotes that start with a number stuck to a word ("2For notifications ...") and the Pakistan Code note "Gazette Notifications of ... may be perused in the chronological sequence"
4. **Cut:** each law is kept from its preamble ("WHEREAS") to its end. For PECA, the text stops before the Pakistan Code stamp "RGN: Dated 07-02-2025".
5. **Split:** the text is split into one record per section, using the section headings. These PDFs write headings in several ways: "26A. Punishment for false and fake information.—", "2. Definitions. In this Act ...", "2A. Establishment of the Authority.__", "(2E) Removal of ...", "25-A. Transfer of cases.―", and titles that go on to the next line.
   - A title ends at its first full stop, so "Intimation to defendant. (1) When a plaint ..." gives the title "Intimation to defendant".
   - A section with no title (Family Courts Act s. 4) starts straight with its text.
   - Numbered items inside a Schedule ("1. Dissolution of marriage") stay in the Schedule; they are not sections.
   - Text before section 1 is kept as the `preamble`.
   - The Schedule is kept as `schedule`.
   - Only listed sections are kept where `keep_sections` is set (CrPC: 22A, 154, 155, 497, 498; Penal Code: 354, 354A, 489F, 506, 509; GWA: 7, 9, 12, 17, 19, 24, 25).
6. **Fix text:** small corrections for one law each (list `FIXES` in the script):
   - two lines of the Harassment Act PDF exist only in the page picture, not in its text (s. 6(1) and s. 7(2)). They are written in from the printed page.
   - a footnote number in the middle of a line (MFLO s. 1: "on such date 1 as")
   - a sub-heading of the next part stuck to the end of a section (GWA s. 19: "General")
   - **Joined words:** 16 words are joined together in the PDFs (for example "receiptof", "onoath", "carryout", "twentyfour"). They are split again (list `WORD_FIXES`), so a search for "receipt" or "oath" finds them.
7. **Normalise:** lines are joined, words split across lines are mended, and each sub-section `(1)` and clause `(a)` starts a new line.
8. **Keywords:** the search words for each section are read from `keywords.csv` (matched by `id`) and added as the `keywords` column (see section 3).
9. **Report:** `data/cleaning_report.txt` lists, for each law:
   - pages read
   - lines removed, by type
   - sections found (first, last and the full list)
   - how many sections have keywords, and which have none yet
   - warnings: a missing file, a scanned PDF with no text, a section number found twice, a requested section not found, or an id in `keywords.csv` that matches no section
 
## 3. Dataset organisation and metadata
 
- **Outputs:**
  - `data/legal_sections.jsonl`: one record per line, used by the AI assistant
  - `data/legal_sections.csv`: the same records, to open in Excel
- **Fields in each record:**
 
| Field | Example | Used for |
|---|---|---|
| id | `peca_2016-s26A` | Unique key, citation link |
| law_id, law_title, short_name | `peca_2016`, The Prevention of Electronic Crimes Act, 2016, PECA 2016 | Citation in answers |
| act_no, amended_up_to | Act No. XL of 2016; Act No. II of 2025 | Showing which version the answer is based on |
| area_of_law | Criminal Defense | Linking an answer to INSAF lawyers of the same specialization |
| chapter | CHAPTER II OFFENCES AND PUNISHMENTS | Context, filtering |
| section, title | 26A, Punishment for false and fake information | Citation ("PECA 2016, s. 26A") |
| keywords | fake news, false information, rumour, jhooti khabar, afwah | Search words in everyday English and Roman Urdu, written by hand in `keywords.csv` |
| text | cleaned section text | Retrieval and the answer source |
| char_count | 1840 | Deciding whether a section must be split into smaller chunks |
| source_org, source_url | The Pakistan Code, link | Traceability |
 
## 4. AI Legal Assistant requirements (for FYP-II)
 
**Users and questions**
- Citizens with no legal background ask questions in English or Roman Urdu.
  - For example: "office mein harassment ho rahi hai, complaint kahan karun?"
- The assistant answers in the same language, in simple words.
 
**Retrieval (RAG)**, following the proposal:
- **Chunks:** one chunk per section. A section longer than about 1,500 characters is split at its sub-sections `(1)`, `(2)` ... and each piece keeps the same metadata.
- **What is searched:** for every chunk, the embedded text is `short_name + section + title + keywords + text`. The keywords let everyday and Roman Urdu questions find the right section, because the law itself uses formal words ("dishonestly issues a cheque", not "cheque bounce").
- **Embeddings and storage:** embeddings come from text-embedding-3-small and are stored in Supabase pgvector, together with the metadata fields above.
- **Roman Urdu:** a Roman Urdu question is first rewritten into English legal terms (for example "FIR darj karwana" becomes "register FIR, information in cognizable case"), then searched.
- **Context:** the top 3–5 sections go to the model as the only allowed source.
 
**Answer rules**
1. Every answer cites the law and section it relies on, for example "(PECA 2016, s. 24)", and shows `amended_up_to`.
2. The assistant answers only from the retrieved sections. If nothing relevant is found, it says the topic is outside its current sources and does not guess.
3. Every answer ends with a short note: this is general legal information, not legal advice.
4. The answer suggests INSAF lawyers whose specialization matches the `area_of_law` of the cited sections.
5. The assistant must not invent section numbers, punishments or deadlines. Only text from the dataset may be quoted.
 
**Privacy**
- Questions may contain personal details. They are not stored with the user's name unless the user chooses to save the chat.
 
**Keeping it current**
- When a law is amended:
  1. Download the new copy.
  2. Update `amended_up_to` in `sources.csv`.
  3. Run `clean_dataset.py` again.
  4. Check the report: new sections show under "no keywords yet". Add their rows to `keywords.csv` and run the script again.
  5. Re-embed only that law.
- PECA's 2025 amendment is being challenged in court, so its status should be re-checked before the final evaluation.
 
## 5. Test questions (to evaluate the assistant in FYP-II)
 
The expected sections below are the likely answers. Check each one against `legal_sections.csv` after the cleaning run.
 
| # | Question (as a user may type it) | Expected source |
|---|---|---|
| 1 | What counts as harassment at the workplace? | Harassment Act 2010, s. 2 (definitions) |
| 2 | Office mein harassment ho rahi hai, complaint kahan karun? | Harassment Act 2010: Inquiry Committee (s. 3–4) or Ombudsman complaint (s. 8) |
| 3 | What must my employer do about harassment? | Harassment Act 2010: employer's responsibility and Code of Conduct (Schedule) |
| 4 | FIR kaise darj hoti hai? | CrPC 1898, s. 154 |
| 5 | Main harassment ki FIR karwana chahti hoon, kya bayan ghar par record ho sakta hai? | CrPC 1898, s. 154 (provisos for women complainants: female officer or family member present; at home or a place of her choice) |
| 6 | Someone hacked my Facebook account. Is it a crime? | PECA 2016, s. 3 (unauthorized access) |
| 7 | Someone is sharing my private photos online. | PECA 2016, offences against dignity / modesty (s. 20–21) |
| 8 | Someone keeps messaging and following me online. | PECA 2016, s. 24 (cyber stalking) |
| 9 | Is spreading fake news on social media a crime now? | PECA 2016, s. 26A (2025 amendment) |
| 10 | Mera talaq ka case hai, kya karun? | MFLO 1961, s. 7 (talaq notice to the Union Council Chairman, 90 days) and Family Courts Act 1964 (s. 5 and Schedule); suggests a Family lawyer on INSAF |
| 11 | Police meri FIR nahi likh rahi, kya karun? | CrPC 1898, s. 22A (complaint to the Justice of the Peace about the police) |
| 12 | Bail kaise milti hai? | CrPC 1898, s. 497 and s. 498 |
| 13 | Mera cheque bounce ho gaya, kya ye jurm hai? | PPC 1860, s. 489F |
| 14 | Koi mujhe jaan se maarne ki dhamki de raha hai. | PPC 1860, s. 506 |
| 15 | Raste mein koi larki ko ganday ishare karta hai, iski saza kya hai? | PPC 1860, s. 509 |
| 16 | Biwi khula lena chahti hai, kya haq mehr wapas karna hoga? | Family Courts Act 1964, s. 10(4) proviso (decree for dissolution and return of the Haq Mehr) and DMMA 1939, s. 2 |
| 17 | Shohar 2 saal se kharcha nahi de raha, kya talaq le sakti hoon? | DMMA 1939, s. 2(ii) (no maintenance for two years) |
| 18 | Kya shohar pehli biwi ki ijazat ke baghair doosri shadi kar sakta hai? | MFLO 1961, s. 6 (Arbitration Council permission, punishment) and DMMA 1939, s. 2(iia) |
| 19 | Talaq ke baad bachon ki custody kis ko milti hai? | GWA 1890, s. 17 (welfare of the minor, age, sex, the child's own preference) and s. 25 |
| 20 | Custody ka case kahan file karun? | GWA 1890, s. 9 (court where the child ordinarily resides) and Family Courts Act 1964, s. 25 |
| 21 | Family case mein kitna time lagta hai aur fee kitni hai? | Family Courts Act 1964, s. 12A (six months) and s. 19 (court fee of fifteen rupees) |
| 22 | Case ke dauran kharcha kab milega? | Family Courts Act 1964, s. 17A (interim maintenance, paid by the 14th of each month) |
| 23 | Nikah register karwana zaroori hai? | MFLO 1961, s. 5 (registration by the Nikah Registrar, punishment for not reporting) |
| 24 | Mera zameen ka jhagra hai, kya karun? | Out of scope: says it has no source for this, and suggests a lawyer on INSAF |