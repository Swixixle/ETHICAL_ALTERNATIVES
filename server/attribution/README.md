# Party attribution

Run from the repository root with Node 20 or later. The archive contains
one folder per research subject with a regulatory_and_legal.json file.

    npm run attribution:dry -- /path/to/deep_research_output /private/review-folder
    npm run test:attribution
    EA_ATTRIBUTION_ARCHIVE=/path/to/deep_research_output npm run test:attribution

The optional destination must be outside this checkout. The command writes
ledger.json, review-queue.json and review.html. It does not fetch sources,
modify the raw archive or publish. The private full replay test also needs
the local role checks described below.

## How to read the output

- Each fixture in cohort.json stores an audit number, archive locator
  (subject, one-based round and incident), SHA-256 of the saved top-level
  fields in key order, and original triage rule. Maintain audit numbers as
  immutable IDs. An edited or new input receives no prior clearance.
- Alias lookup identifies a candidate. Dated SEC observations are a separate
  estimate of the ownership window. They do not establish continuous control.
  A partial date must fit completely inside one supported window. The party's
  own date span refers to its role in the event.
- Role extraction is restricted to the screened cohort. The source hint,
  agency name and docket-wide amount never confer responsibility. Multiple
  parties, unknown roles, stale names and missing dates stay in the queue.
  Drafts still need a primary document and individual review.
- Internal role receipts live in the ignored private/ directory. The Amazon
  checks are indexed by archived URL within eight exact fingerprints.
  Additional checks use the immutable audit number plus source URL. A missing
  receipt withholds the checked role. The app image excludes these files.
- For the 13 alias source checks, alias-checks.json pins each receipt in
  private/alias-review.json by audit number and SHA-256 of its sorted fields.
  Each receipt identifies the archive ID, original digest, event date, party,
  saved URL, primary document, review date, pinpoint, note and role decision.
  A changed receipt needs a fresh review before its fingerprint is updated.
  Absent or altered checks, unconfirmed roles and conflicting parent hints
  stay in the queue. A confirmed role alone never validates the outcome,
  sanction, corporate parent or amount. Use the Alias source checks filter
  in review.html to read the evidence for each decision.
- The archive ID preserves provenance. Separate entries can describe the
  same action. Only merge event IDs when the source establishes the match,
  as with SEC 2023-4. Never sum figures across entries.

## From a draft to a public record

The offline queue never publishes or grades a company. The app checks the
named party and the supporting passage separately. A valid government URL
alone cannot qualify a statement.

1. Find the original document and any later decision. Record the named
   party, role, date and disposition. Separate allegations from findings.
   Check amounts for that party and distinguish refunds, restitution and
   penalties. Keep a later correction, dismissal or remediation visible.
2. In `client/src/utils/verifiedFindings.js` or `additionalEvents.js`,
   record only the summary the source supports. Use a unique ID for each
   event and a separate entity ID for each party. The role check excludes
   claimants, witnesses, regulators, beneficiaries and victims from adverse
   findings.
3. Record the independently checked wording in `reviewCore.js` or
   `reviewAdditional.js`. Include the original URL, a short exact excerpt,
   a locator, the review date and a plain explanation of the limits. Check
   the public question, role and scope as well. The current passage registry
   supports one named party per event ID. Hold additional parties for
   separate review and extend the registry before publishing them.
4. Run `npm run test:attribution` and check the report in Company check.
   Confirm that “Show evidence” displays the intended passage. In the
   Evidence lab, try a valid document with the wrong passage. The fiber
   finding must disappear. Test both the original and later wording if the
   matter has a follow-up in `reviewLedger.js`.

The app compares records to the saved approvals. It does not re-read every
source when a shopper opens a report. A new claim or revised summary needs
a fresh review. An archive link by itself never verifies the other
statements attached to it.
