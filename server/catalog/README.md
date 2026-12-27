# Catalog intake

Run these commands from the EthicalAlt repository root with Node 20 or later.

```sh
node --test server/catalog/import.test.mjs
node server/catalog/import.mjs
node server/catalog/import.mjs --maker equal-exchange --pages 3 --limit 100
node server/catalog/import.mjs --maker known-supply --fixture /path/to/saved-products.json
```

The default batch reads one page of up to 40 products per configured storefront. A single run accepts up to 20 pages and 100 products per page. A local fixture is a single Shopify products response and never makes a request. Each run creates an independent timestamped snapshot in `../EthicalAlt-Catalog/`. Open `review.html` to inspect the listings and `review-queue.json` for variant-level receipts. A failed feed produces a partial queue and a nonzero exit status. Missing rows do not establish that an item was discontinued.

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
- The read-only `/api/v1/catalog` returns the public projection. Each running server checks on startup and every twelve hours, with an elapsed-time check on requests after a pause. A failed check retains the prior time. After 24 hours a positive signal expires. Live changes are in memory. Restarts start from the deployed seeds and refresh. Persist any confirmed exclusion in the reviewed data before redeploying.
- A reachable HTML page is insufficient for a stock claim. Online stock does not establish local inventory. CPSC and FDA food reports are limited to the prior year. A possible match prompts a hold. The SDN comparison uses exact organization names in the public directory and cannot determine ownership, legal identity or sanctions compliance. No uploaded list or location is sent to these services.
