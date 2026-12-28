# Company check

Open /pro for a blank check or /pro#example for the prefilled example. Enter a public brand or a website, paste a spreadsheet or choose a CSV. The first 50 distinct names are checked locally. Review the parsed names before sharing. If a header is present, the importer prefers a recognized company column and ignores the other fields. Use a single column headed Company for reliable results. Unknowns stay visible. Aliases cannot automatically establish ownership, and ambiguous category names require confirmation.

## Sources and scope

- GET /api/library returns the public profile index. Its parent fields and aliases are historical leads. See /api/library/:slug for archived versions. The archive itself remains unchanged.
- GET /api/v1/evidence returns one public JSON snapshot for everyone. Version 1 contains relationships, findings, and filings keyed by archive or issuer ID. No list upload or external customer query is required. This feed does not provide a legal conclusion.
- client/src/utils/ownershipEvidence.js links dated portfolio claims to primary sources. Confirm brand, jurisdiction and parent group independently before adding a relationship. Give ambiguous names an explicit label that resolves the ambiguity. A peer brand must never inherit another entity’s court or agency record.
- client/src/utils/verifiedFindings.js is a selective, manually maintained record of named events. Include the original issuing body, date, entity, procedural stage, exact source and last review date. Check later events before relying on a historical record.
- server/filings-seed.json contains selected issuer filings retrieved from the [SEC submissions API](https://www.sec.gov/search-filings/edgar-application-programming-interfaces). CIK and ticker mappings come from the [SEC exchange index](https://www.sec.gov/files/company_tickers_exchange.json). The server checks a fixed list every 12 hours while running, one request at a time. It keeps up to five recent annual, quarterly or current filings and amendments per issuer. Dates in the feed indicate the last successful retrieval. The in-memory cache starts from the packaged seed on each restart and refreshes if stale. An upstream error leaves the last usable data in place. Revalidate identity and regenerate the seed before adding issuers. Do not infer a legal outcome from a filing type.

## Privacy and reports

Company checks read the public feeds in the browser. Viewers can follow recognized names on the current browser only. Follow changes saves those public names and document identifiers and summaries to local storage to compare when the page loads again. Following reviewed names again updates their baseline. Clearing the form leaves the follow list intact. Clear followed names removes the local baseline. There are no email or background browser alerts. Shared devices can expose saved names.

Download report saves a self-contained HTML file with linked sources. Print / PDF expands records. Copy brief places names and source links on the clipboard. Check recipients and report contents before sharing. Reports are timestamped and unsigned. Opening external evidence sends a request to the publisher. A selection made through the optional unpacked Chrome extension is carried in a URL fragment, which may be visible in browser history.

## Release checks

Run the five node test files specified by Dockerfile.railway and node server/railway.mjs --check after building the Railway client. Smoke-test #example, an ambiguous brand, an unknown name, quoted CSV cells, a new accession on a followed issuer, the scanner link, downloaded HTML, clipboard and printing. To rebuild the unpacked extension archive after editing its source, run the following from the repository root.

```sh
(cd browser-extension && zip -Xq ../client/public/ethicalalt-check.zip manifest.json worker.js README.txt)
```

## Passage review

Open **Evidence lab** at `/compare`. In the fictional jacket exercise, select **Same document, wrong passage**. The citation still exists and the fiber finding must disappear. Changing the number of articles repeats the same complaint. Those copies supply zero independent confirmations. D3 is a local illustration while the external benchmark rule is pending.

The source collection groups related documents by an explicit update link. The two linked histories cover FTC matter 221 0158 and FDA letter 679972. In Research, choose **Checked passages** or open `/research/pepsico#passages`. A checked note covers only its displayed wording. The saved AI extractions and ratings remain separate, including entries that cite the same URL.

### Adding a review

1. Read the original document, confirm the publisher and document date, and look for subsequent decisions, corrections and remediation. Identify the specific party, its role, and what each passage actually supports. Keep a short excerpt, precise location, source URL, review date and plain-language limitation. A parent company, subsidiary, individual and product each require their own support.
2. For a direct action, submit the candidate in `verifiedFindings.js` or `additionalEvents.js`. Record the independent review in `reviewCore.js` or `reviewAdditional.js`. Do not generate approvals automatically from candidates. Review the status, summary, actor, role, scope, dates and exact URL together. A failed comparison omits the finding. Both the publisher and the client gate the output.
3. For food claims, check the exact actor and every label alias in `reviewFood.js`. Keep maker statements separate from third-party reporting. Ownership checks also require the existing live maker screen for an A. Only a current, directly named and reviewed qualifying action can produce a C. Background and press passages have no grade authority.
4. Connect any updated document in `reviewLedger.js` by matter, claim, actor and predecessor. Update the public wording, add a test for the superseded status, and retain both documents. Do not join by organization or date alone.
5. Run `npm run test:attribution` and `npm run test:vegan`, including a wrong-passage test. Check the company report, downloaded brief, grocery guide, Research and archive view. Revise coverage expectations when new documents are actually checked.

Reviews are snapshots. No automatic model inference, continuous source monitoring or independent legal review is implied. Source substitutions in a feed cannot change a reviewed passage. Changes to the review files themselves require editorial review.

## One evidence review across the app

Food scans, Company Check, the Black Book, product listings and the research archive link to the same Evidence Lab record. Earlier links in a paired history open the later outcome with both passages. The address contains only the published source key. The browser resolves it against the local collection. An unknown key shows an unavailable record. The page does not fetch the supplied URL or send a company list.

A grocery scan can identify a brand, a group, or a producer. The report separates those roles. When the label only compares itself with a brand, names an unrecognized producer or gives conflicting identities, the scanner asks for clarification and withholds the company grade and suggested swap. A matching barcode notice still takes priority. Text rules can miss unfamiliar wording, so check the physical label.

The evidence summary separates named records, group records and archive context. Document totals include the original and the follow-up. Neither the number of records nor the number of documents measures reliability. A reviewed passage from a franchisee, a subsidiary or a related supplier remains background in the parent’s folder. Company Check shows food history separately from the direct agency and court index.

CSV, clipboard and portable reports preserve these distinctions. A watchlist can flag changes to reviewed text or its scope. Older saved names may show a one-time change when this information first becomes available. Local comparison data never supplies the links in the report.

Run the company and attribution tests and the food identity tests before release. Check a real brand and a comparison label, then open a linked timeline and a case involving a franchisee. In the exported report, verify the party, outcome, passage and limits before sharing.
