# EthicalAlt

A corporate accountability scanner for the physical world.

Take a photo of anything. Tap what you want to know about. EthicalAlt identifies the brand, pulls its public enforcement record, and surfaces local independent alternatives near you. Every investigation is cryptographically signed and independently verifiable.

**Philosophy:** A mirror, not a verdict. This is a record of public actions, not a legal finding. Sources are linked directly.

## What it does

1. Take a photo or upload an image containing any product, logo, or brand
2. Tap the specific object or brand you want to investigate
3. EthicalAlt identifies what you tapped — logo, label, packaging, clothing tag
4. If the brand is recognized, its full corporate accountability record loads
5. If the brand isn't in the database, local independent alternatives near you are surfaced instead
6. Every investigation generates a cryptographically signed receipt

## Live label scanner

Choose Company, Food, Vegan, Ingredients or Materials on [the scanner](https://ethicalalt-production.up.railway.app/scan). Switch views on the same result or take a full-frame still when a label is curved or reflective. Camera images and OCR text stay local. My scan profile stores only selected rule keys in the browser. Copying a maker question writes a short prompt to the clipboard and never sends it.

[Try the grocery guide](https://ethicalalt-production.up.railway.app/scan?mode=food&sample=oats). Food mode checks a label against published ownership links, specific news and agency records, and the existing US notice index. Company and Ingredients also surface the guide when they recognize groceries. Every browser requests the same reviewed archive index. No shopping query, label or price is sent. **Why this grade?** links to source material. This is a selected archive, not an exhaustive search of the live web.

The letter rates evidence about company practices, not nutrition, food safety, a certification or an assurance of treatment at an individual farm. A requires documented worker or grower ownership and a current maker screen. B identifies a company or group with open sourcing questions. C highlights a reviewed direct settlement, judgment or plea within seven years. A settlement may include no admission. Missing or conflicting evidence gets a question mark. A potential notice match replaces the grade. Parent records, past recalls, articles, prices and package claims are separate from the grade.

A [store label](https://ethicalalt-production.up.railway.app/scan?mode=food&sample=store%20brand) or distribution line alone gets **?**. The retailer can be shown as the brand owner. Add a clear “manufactured by” line to check a separately named producer.

Use **+ Add side** on a US shelf tag with a dollar price. The scanner can use the size from the package, recognize repeated sizes and cross-check a total and a unit price printed together. Conflicting sizes, inconsistent prices and conditional offers skip comparison. **Scan next item** remembers only the last comparable type and unit cost in this view. Check the displayed numbers. Offers must meet the active product and personal preference checks. A listed alternative carries no local price or savings guarantee.

[Start a private scan test](https://ethicalalt-production.up.railway.app/scan?test=1) to time live readings, retakes and Snap still automatically. **Finish & review** shows the report and offers an optional CSV download. By default the most recent 150 attempts stay in the browser. On a paired test device, **Finish & send** submits only the current test to a private inbox. **Keep private** skips the upload. See [phone checks](docs/phone-checks.md) for timing definitions.

The scanner translates selected English terms, including allergen and trace wording, personal care ingredients, fiber percentages, care instructions and origin statements. Menu, drink and supplement notes suggest questions and public directories. No reading establishes safety, testing, a dosage or certification. Alternative products must pass the existing catalog checks. Personal food and household exclusions also require supporting evidence.

Use **Add side** or **Add photo** for up to four panels of one item. Each panel keeps its own warning scope and can be corrected or removed. English OCR also recognizes a small glossary of French and Spanish words. Include the whole warning in one view. **Log a maker reply** saves an optional note in the current browser profile. Anyone with access to that profile can read it. A shopper can review, export or remove notes. Notes never update public product evidence or automatic decisions.

The scanner compares valid UPC-A, EAN-13 and GTIN-14 codes locally against selected [CPSC notices](https://www.cpsc.gov/Recalls), [FDA food and cosmetics announcements](https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts) and [USDA FSIS bulletins](https://content.govdelivery.com/accounts/USFSIS/feed.rss). A USDA notice may also match a specific lot plus establishment number. Follow the link and check the product, model, dates and lot. A match can refer to an older event. Missing matches never establish safety. Check other notices, including drugs, manually.

The catalog service exposes these limited indexes in `consumerCodes` and `publicNotices` without shipping crawler state. CPSC follows the existing annual window and refresh cycle. FDA and USDA refresh daily while the service runs. FDA processes up to eight new or revised announcements every two hours while a backlog remains, with at least 30 seconds between requests. Coverage depends on published codes and available pages. See [phone checks](docs/phone-checks.md) for a short in-store run. The label reader can reuse an idle OCR worker between sides for up to 25 seconds. Camera tracks still stop after each capture.

### FDA queue recovery

Production uses a private Railway bucket. The server reads `EA_FDA_BUCKET`, `EA_FDA_REGION`, `EA_FDA_ENDPOINT`, `EA_FDA_ACCESS_KEY_ID` and `EA_FDA_SECRET_ACCESS_KEY` from Railway bucket references. Keep them server-side. With no bucket variables, local runs use the original in-memory scheduler. The offline build check never accesses the bucket. USDA, CPSC and stock updates still use their existing in-memory schedules.

The server saves a single object at `fda/announcements-v1.json`. It includes publication paths, revision stamps, eligible and pending counts, public notice data, the last attempt and the next run time. No camera content, shopper barcodes, preferences or replies enter this object. Each completed page, including one with no UPC, is saved before the next request. The index is reread when due so changed notices can be revisited. Unversioned pages are checked at most once per UTC day. A conditional write reserves a ten-minute window for one worker. After an interruption another worker can resume after that window. The service checks for due work every five minutes while running.

A storage failure pauses the queue and leaves the last usable notices on screen. On a cold start with unavailable storage the app can display its bundled seed. It will retry the read before writing anything. A failed FDA run keeps the evidence date unchanged and backs off for an hour. Compare `publicNotices.fda` in `/api/v1/catalog` with the saved object after a restart. Run `node --test server/catalog/fda-*.test.mjs` for the offline recovery tests.

### Vegan mode

Select **Vegan mode** on the scanner to open the camera, or visit [the label checker](https://ethicalalt-production.up.railway.app/scan?mode=vegan) to try a sample, photo or pasted label. English OCR runs locally. Repeated views can identify a product type for shopping. Only printed evidence informs the label check. A missing animal term never counts as a vegan claim. Cross-contact warnings are shown separately. This tool cannot certify production practices, testing or allergy safety.

The scanner uses the regular catalog checks plus the maker statements in `client/src/utils/veganProof.js`. Review the exact product, recipe or materials and linked first-party claim before renewing a statement. Each entry expires after 90 days or earlier on a product mismatch or failed catalog check. Search and map links are leads with unconfirmed inventory. Run `npm run test:vegan` for the label, OCR, live scan and catalog tests.

---

## Live at

[ethicalalt-client.onrender.com](https://ethicalalt-client.onrender.com)

---

## Profile database

**264 corporate profiles** including corporations, institutions, nonprofits, and religious organizations.

**20 deep research profiles** with structured incident timelines, per-category source citations, and signed receipts. Remaining profiles are standard AI-generated records.

Deep research profiles include: Altria, Amazon, Apple, BP, Chevron, Cigna, Coca-Cola, Comcast, Disney, Humana, Kraft Heinz, McDonald's, Nestlé, PepsiCo, Philip Morris, Shell, Target, Tyson Foods, UnitedHealth, Walmart.

---

## Enforcement action taxonomy

Every incident is classified at ingest:

| Type | Meaning |
|------|---------|
| `disposition` | Completed settlement, conviction, consent decree, or agency penalty |
| `regulator_action` | Stop-sale order, notice of violation, ongoing investigation |
| `recall` | FDA, CPSC, or state product recall |
| `civil_allegation` | Class action, plaintiff complaint, unresolved lawsuit |
| `contextual` | Background, self-reported data, narrative context |

Contextual items do not increment enforcement counts. Category tab totals are higher than unique incident counts because incidents can appear in multiple tabs.

---

## Source authority

Every source link is labeled:

- `GOV` — .gov domains and major regulatory agencies (DOJ, EPA, SEC, CARB, FDA, etc.)
- `SECONDARY` — Wikipedia, advocacy organizations, aggregators
- No label — primary press (NYT, Reuters, ProPublica, AP, etc.)

---

## Receipt and export

Every investigation generates a signed Ed25519 receipt including:
- Subject, disclaimer, investigated date
- Source URLs and source count
- Incident count and incidents hash
- Category summary
- Signature and verify URL

Structured JSON export available at `/api/profiles/:slug/export` — deduplicated incidents with action type, jurisdiction, amount, and source provenance.

Receipt counts:
- **Verified enforcement matters** — deduplicated Tier 1 canonical incidents
- **Category placements** — higher because incidents appear across multiple tabs
- **Sources indexed** — full source universe
- **Verified sources** — curated subset with direct links

---

## AI provider chain

Claude → Perplexity → Gemini → cached → emergency fallback

Perplexity and Gemini run in parallel on investigation text path. Provider failures return null and the chain continues.

---

## Project structure

```
client/
  src/
    components/       InvestigationCard, Timeline, DossierCard, TapOverlay,
                      InvestigationReceipt, AlternativesSidebar, PhotoCapture,
                      HireDirect*, Library, and more
    hooks/            useTapAnalysis — snap session state and async race management
    pages/            DirectoryPage, Library, VerifyReceiptPage, ReportPermalinkPage
    utils/            enforcementDisplay, enforcementActionType, sourceAuthorityTier,
                      consumerInvestigationCopy, incidentIndexCounts, investigationHealth
    services/         location, cityIdentity, travelTracker
    lib/              api, profileExportUrl, fetchProportionality
server/
  routes/             tap, profiles, library, barcode, workers, receipt, perimeter
  services/           investigation, deepResearchMerge, aiProvider, corroboration,
                      perimeterCheck, investigationReceipt, profileIncidentExport
  scripts/            deep_research_profile, corroborate_profiles, report_deep_research_sources,
                      resignDeepResearchReceipts
  db/                 migrations, import_all_profiles, corroborate_profiles
```

---

## Key endpoints

```
POST   /api/tap                              Identify brand from image tap
POST   /api/tap/investigation               Full investigation for resolved brand
GET    /api/profiles/index                  Browsable profile list (filter, sort, deep record flag)
GET    /api/profiles/:slug                  Full profile
GET    /api/profiles/:slug/export           Structured JSON export — deduplicated incidents
POST   /api/receipt/generate               Generate signed investigation receipt
GET    /verify/:receipt_id                 Verify receipt
POST   /api/workers                        Hire Direct worker registration
GET    /api/local                          Local alternatives by location
```

---

## Black Book

Browsable index of all 264 profiles at `/black-book`. Filter by:
- Entity type (Corporations / Institutions / Nonprofits)
- Concern category
- Deep Record — profiles with full research pass

---

## Hire Direct

Local worker marketplace built into the app. Workers register with a civic verification badge. Contact receipts are signed with Ed25519 for safety and accountability.

---

## Setup

```bash
# Clone
git clone https://github.com/Swixixle/ETHICAL_ALTERNATIVES.git
cd ETHICAL_ALTERNATIVES

# Server
cd server
cp .env.example .env
# Required: DATABASE_URL, ANTHROPIC_API_KEY
# Optional: PERPLEXITY_API_KEY, GEMINI_API_KEY
npm install
node index.js

# Client
cd client
npm install
npm run dev
```

**Production:** Client deploys as Render static site. Server deploys as Render web service. `render.yaml` routes `/api/*` to the server and `/*` to the SPA fallback.

---

## Running deep research

```bash
# Research a single profile
node server/scripts/deep_research_profile.mjs walmart

# Corroborate profiles
node server/db/corroborate_profiles.mjs --type database --batch-size 3

# Re-sign all deep research receipts (from repo root)
cd server && npm run db:resign:receipts:dry    # dry run
cd server && npm run db:resign:receipts        # apply
```

---

## License

See LICENSE. All findings link directly to primary sources. This is a record of public actions, not a legal finding. No inference of guilt or wrongdoing is made or implied.
