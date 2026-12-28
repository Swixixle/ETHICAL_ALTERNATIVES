# Contributing to EthicalAlt

EthicalAlt helps shoppers compare products, trace ownership and check company claims against public records. The live app runs from [deploy/railway-archive](https://github.com/Swixixle/ETHICAL_ALTERNATIVES/tree/deploy/railway-archive). Target that branch for changes to [the scanner](https://ethicalalt-production.up.railway.app/scan), Company Check, the archive or Evidence Lab. The main branch contains the earlier app.

## 1. Evidence and corrections

Use the [evidence template](ISSUE_TEMPLATE/investigation_profile.md). For each statement, include the named party and its role, event date, original URL, short passage, exact location and date checked. Identify the source of the claim. Several stories repeating the same complaint share one origin.

Distinguish allegations, settlements, judgments, dismissals and later updates. State what the passage leaves unresolved. A parent’s record cannot establish what a particular subsidiary or supplier did. A link to an unrelated passage cannot support the claim. Keep background reporting separate from direct evidence.

For code changes, test a supported statement, a valid but unrelated passage, and a later decision that changes the public wording. See the [review guide](https://github.com/Swixixle/ETHICAL_ALTERNATIVES/blob/deploy/railway-archive/docs/company-check.md).

**Sources we accept:**
- EPA ECHO (echo.epa.gov) — environmental enforcement
- FEC (fec.gov) — political donations
- CourtListener (courtlistener.com) — federal cases
- OSHA (osha.gov) — worker safety
- DOL WHISARD — wage theft
- NLRB case database — labor disputes
- OpenSecrets — lobbying
- SEC EDGAR — corporate filings
- ProPublica Nonprofit Explorer — IRS 990s
- Good Jobs First (goodjobsfirst.org) — subsidies
- DOJ press releases — criminal cases
- FTC enforcement actions
- Established investigative outlets (NYT, ProPublica, Reuters, WSJ, The Guardian)

**Sources we do not accept:**
- Wikipedia (as a primary source)
- Company press releases (for negative claims)
- Social media
- Opinion pieces
- Unverified activist sites

---

## 2. Chain exclusions in the earlier app

`server/data/chain-exclusions.json`

The local business layer filters known chains from OpenStreetMap results.
This list is community-maintained.

**To add chains:**
1. Fork the repo
2. Edit `server/data/chain-exclusions.json`
3. Add entries in this format:
```json
{
  "chain_name": "starbucks",
  "canonical_name": "Starbucks Corporation",
  "category": "coffee",
  "match_type": "contains",
  "country_codes": null
}
```
4. `match_type`: `"contains"` (name contains this string) or `"exact"` (exact match)
5. `country_codes`: `null` for global, or `["US", "CA"]` for specific countries
6. Submit a pull request

**Guidelines:**
- Lowercase chain names
- Include major regional chains, not just national ones
- If a chain operates independently in some markets (e.g., some franchise systems),
  note this in a comment

---

## 3. Code Contributions

**Before opening a PR:**
- Open an issue describing what you want to build
- Wait for acknowledgment before building
- Keep PRs focused — one feature or fix per PR

**Code standards:**
- Node.js backend: ESM modules, async/await, no callbacks
- React frontend: functional components, hooks
- All API calls wrapped in try/catch
- Every new investigation source: must have a normalizer that produces
  the standard `investigation` response shape
- Run the [checks for the deployed app](https://github.com/Swixixle/ETHICAL_ALTERNATIVES/tree/deploy/railway-archive#run-the-checks) when changing the Railway build

**Good first issues:** Look for the `good-first-issue` label

---

## Code of Conduct

Help shoppers make their own decisions. Keep submissions factual, describe uncertainty, and protect private information. Keep unconfirmed identities and unsupported claims out of published results.

Specifically:
- Don't submit false or unverified investigation claims
- Don't add independent businesses to the chain exclusion list
- Don't submit profiles designed to defame rather than inform

---

## Questions

Open an issue with the `question` label.
