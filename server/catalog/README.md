# Catalog intake

Run these commands from the EthicalAlt repository root with Node 20 or later.

```sh
node --test server/catalog/import.test.mjs
node server/catalog/import.mjs
node server/catalog/import.mjs --maker equal-exchange --pages 3 --limit 100
node server/catalog/import.mjs --maker known-supply --fixture /path/to/saved-products.json
```

The default batch reads one page of up to 40 products per configured storefront. A single run accepts up to 20 pages and 100 products per page. A local fixture is a single Shopify products response and never makes a request. Each run creates an independent timestamped snapshot in `../EthicalAlt-Catalog/`. Open `review.html` to inspect the listings and `review-queue.json` for variant-level receipts. A failed feed produces a partial queue and a nonzero exit status. Missing rows do not establish that an item was discontinued.

## Verify a batch

```sh
npm run catalog:verify -- ../EthicalAlt-Catalog/BATCH/review-queue.json
npm run catalog:verify -- ../EthicalAlt-Catalog/BATCH/review-queue.json --publish
```

Replace BATCH with the timestamp from the import. Either command re-reads the official pages, checks product IDs, variants, claims, current stock and public records, and creates a private timestamped folder beside the queue. Open its review.html for decisions and audit.json for the full ledger. Only the second command updates the public source files for the next deployment. Commit the reviewed changes to verifiedBatch.js, seed.json and treasury-seed.json together after testing. No private files belong in the build. An incomplete source replay stops publication. The raw importer never publishes.

The gate groups variants by maker and product. It compares the fresh feed with the initial identity, then checks the item description, options and IDs against the shop’s independent product endpoint. It permits size and color changes within a single composition, or explicitly supported package and coffee grind options. It publishes only variants available in both observations. It never transfers labor, certification or origin claims from another product. Approved ingredients and fibers remain seller claims. A new option or description changes the specification digest and holds the item for a fresh decision.

- **Human review** covers discrepancies, mixed materials or layers, uncertain product types, co-brands and regulatory leads. Resolve roles and sources before promoting a correction.
- **Waiting for seller** covers missing spec text. Retry with a new observation when the seller fills it in.
- **Retry checks** covers temporary failures. Rerun verification after the service recovers. Previously reviewed manual listings retain their original receipts.
- **Excluded** records unavailable and unsupported goods. Already-listed rows are counted separately. Unresolved vendor rows stay outside attributed product totals.

## What shoppers can check

A listing connects an item to a seller. A separate company record names the
party in a specific document. Use **Why this grade?** in Food mode to see
which records apply directly to a company. **Show evidence** opens the
source passage and its limits. A related brand, a news report or a past
recall supplies context and cannot lower a company’s grade on its own.
A possible package notice takes precedence over the grade.

The scanner matches printed identifiers against selected US notices in the
catalog. These records have gaps. Check the product, lot and date in the
original notice. This lookup is separate from the catalog checks that
decide whether an offer appears.

The service refreshes its FDA and USDA notice indexes in the background.
When configured, the FDA queue restores its progress from the private
bucket using `fda-checkpoint.mjs`. An unavailable checkpoint can leave
the bundled notices on screen. Check the dates and pending counts under
`publicNotices` in `/api/v1/catalog` before relying on coverage.

## Review a candidate

1. Match the merchant product and variant using `availability_url`, the source receipt and the merchant's IDs. The receipt records when the page was read, its first-party URL and the SHA-256 digest of the response. The digest allows comparison with a saved response. It does not preserve the response or prove who made the item.
2. Check the actual supplier. A matching Shopify vendor name only proposes a maker ID. A different seller, unknown vendor or conflicting observation goes into `unresolved` with no attributed maker, SKU or product key. Resolve it against primary evidence before assigning these keys.
3. Confirm item-specific materials or ingredients, retain the supplier's evidence and check any labor claim at the scope the source supports. Verify recall, availability and maker records separately. A storefront's stock flag refers to a variant at observation time and says nothing about local store inventory.
4. Submit an independently reviewed listing through the public catalog's normal review process. No import operation publishes a product, sets a verification date or updates the production site. Preserve the original snapshot for comparison.

## Add a storefront

Confirm the maker and the storefront origin in the maker ledger. Opt the exact maker ID and HTTPS origin into `stores` in `import.mjs` after verifying the merchant's structured product response. Use an explicit feed-only vendor label where needed. Test a small page and inspect cross-vendor results. Never derive the attribution of a product from its storefront's domain alone.

## Publish an independently reviewed listing

- The storefront ledger in `client/src/utils/makerLedger.js` uses stable corporate IDs and exact names. Add a verified origin and a scoped employment, supplier or labor reference. Do not treat a store as a factory. Production partners have separate IDs and never share legal actions.
- Keep the feed file immutable. Add a reviewed listing to `reviewedProducts.js` only after checking the specific merchant ID, canonical listing, ingredients or materials, public evidence and maker identity. Use `review_status: 'published'` and a dated `last_verified`. A draft or missing field fails closed. The historical listings have separate receipts in `productReceipts.js`.
- A listing key identifies the product page. Incoming Shopify SKUs retain their own variant IDs and the corresponding product key. A match with a published listing does not promote the imported variants. The garment matcher requires a known image variant and filters out unavailable IDs.
- Run `npm run catalog:snapshot` to check the public inventory, review both seed diffs and inspect any holds. Resolve potential recalls, changed merchant IDs and name matches manually before releasing a hold. Never stage private receipts. Run `npm run test:catalog` and the complete Railway build.
- The read-only /api/v1/catalog projection includes counts by exclusion reason. The service logs changes by listing ID and time. Stock tasks run in batches of up to ten per store every five minutes, targeting six hours for low option counts and twelve for others. Checks with unknown stock can retry after four hours. Independent jobs refresh recent US recall leads and Treasury every twelve hours and earlier recall history every three days. A failed request cannot refresh an earlier positive or remove a review hold. After 24 hours, stale stock, recent recall checks or name screens suppress automatically published offers. Previously edited examples may show unconfirmed stock. Stock, recall screening and Treasury updates stay in memory. A restart reloads their deployed seeds. The separate FDA notice queue can restore a saved checkpoint. Save confirmed exclusions to the reviewed ledger before redeploying.
- A reachable page alone cannot establish stock. A reported online offer cannot establish local inventory. CPSC and FDA food enforcement comparisons use product and maker terms, with UPC support for CPSC when available. Possible matches from the last 365 days block display pending review. Two earlier years of possible matches provide context only. See [CPSC](https://www.cpsc.gov/Recalls/CPSC-Recalls-Application-Program-Interface-API-Information) and [openFDA](https://open.fda.gov/apis/food/enforcement/).
- The SDN comparison screens known local identities against listed organizations and strong aliases. Normalization, limited transliteration and close token matches can create private review leads. Weak aliases are excluded per [OFAC guidance](https://ofac.treasury.gov/faqs/122). The screen cannot establish ownership, identity or compliance. Only reviewed public identities are screened locally. No uploaded list, shopper text or location is sent to these services.
