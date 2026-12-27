# Scan test on a phone

Open [Scan test](https://ethicalalt-production.up.railway.app/scan?test=1) in Safari on iPhone or Chrome on Android. Alternatively, tap **Start scan test** on the scanner. Choose a live mode and shop as usual. You can put your phone away between items. The camera pauses when you leave.

1. **Focus and glare.** Try **Ingredients** on a curved bottle, then **Scan next item** on a shiny pouch. Use **Snap still** when you naturally would. Check the first and last ingredients and any warning against the print.
2. **One-handed capture.** Start with **Company** on the front of a package. Tap **+ Add side** for the ingredients, barcode and lot code. Switch views freely. Check that all four sides remain.
3. **Small care tag.** Try **Materials** on a curled sweatshirt tag. If a percentage is wrong, flatten the tag and tap **Retry** to replace the last side. Stopping a retake preserves the previous reading.
4. **Grocery aisle.** Scan a store-brand carton in **Food**, then **+ Add side** for the distribution line and again for the shelf tag. An unconfirmed producer gets **?** even when we know the retailer. Tilt the phone away from the shelf rail if it reflects the lights. Use **Snap still** on a curved or shiny panel. **Scan next item** starts a fresh comparison with a similar package.

Tap **Finish & review** at the top of the scanner, or **Finish & send** on a paired browser. Reopen **Scan report** later in the same browser, download a CSV or clear the report. No notes needed.

- The timer includes camera startup, permission prompts and reading time. Each side has its own time. The item total includes turns and retakes. A still stays in the same attempt, with the tap time and processing duration shown separately.
- Normal confirming frames do not count as auto retries. Missed, unstable or duplicate views can count. **Retry** is a retake. Restarting an unsuccessful side in the same mode within two minutes also counts as a retake. **Scan next item** starts a new group.
- The separate clothing camera measures through the first complete garment, brand and fabric reading. Stopping after only some details records a partial read. Photos, pasted text and sample labels are excluded.
- A saved result means the scanner accepted a reading. The test cannot verify its accuracy or diagnose glare. Interrupted and failed attempts appear separately and do not affect the saved-time median.
- Food attempts with a detected price symbol or “unit price” wording record whether the scanner displayed a unit price or left it unclear. The report compares retries and stills with other Food attempts. A missed symbol, a plain label and older reports may all have no price signal. The scanner cannot tell whether the price came from a shelf or a package.
- Test mode ends after two idle hours. The last 150 attempts stay in this browser until cleared. Resuming appends to the report. When browser storage is unavailable, export before closing the page. The log contains timing, mode, counts and outcomes. It excludes label text, images, barcodes, product identities and location.

## Private tester reports

Scan the personal QR once in the browser you use for shopping. Look for **Paired**. Use **Finish & send** at the top after scanning. **Sent for review** confirms receipt. The scanner shows findings immediately. Choose **Keep private** to skip sending. Normal unpaired scans stay local.

- Only new attempts from the paired test are submitted. A submission contains a random report ID, numbered items and sides, modes, durations, frame and retry counts, retakes, still timing and outcomes. Food price checks may include a status of **read** or **unclear**. Amounts, package sizes and local clock times are omitted. The server adds the receipt time.
- A lost connection leaves the submission queued. Reopen the scanner online in the same browser to retry automatically. Retries reuse the report ID. Clearing the local report cancels any remaining unsent submissions. It does not erase server copies.
- The personal QR allows sending reports. Keep it private. **Unpair this browser** in the report removes its saved pairing once pending deliveries finish. Scan the QR again after clearing browser storage or switching browsers.
- Production uses the existing Railway bucket under a separate key, `scan-tests/reports-v1.json`. Only the latest 24 reports are retained, capped below 1 MB in total. Reports are read through the authenticated Railway connection. There is no public report reader.

### Deployment

The QR opens `/scan?test=1` with a fragment named `pair` containing 32 random bytes encoded as unpadded base64url. Store only the lowercase hex SHA-256 fingerprint of that string in the service variable `EA_SCAN_UPLOAD_SHA256`. Rotate by generating a new random code and replacing the fingerprint. Keep the QR and pairing value out of source control. Without the fingerprint or private bucket configuration the service cannot accept reports.
