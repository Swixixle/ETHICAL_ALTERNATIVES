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
