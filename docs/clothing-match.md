# Clothing match

Open /scan?mode=clothing on the Railway build. All three photos are optional. The camera and file picker use the same code. For reliable results, fill the frame with a single garment, isolate one contrasting logo, and photograph the care label straight on. The user can correct all estimates. Start over clears the item.

The index covers 16 adult tops from two makers. Each link preselects a photographed variant that was listed for sale at the snapshot price. Choose a size on the seller site. Inventory, price, certification and evidence can change. See garments.js for source links and dates. B Lab category points order eligible makers only when explicitly requested. They do not establish a clean record on competition, labor or ownership. The app excludes direct maker names, not all affiliated companies.

The type and budget are hard filters. Fiber overlap sums the smaller percentage for each shared fiber of the body fabric. A 95% cotton and 5% spandex tee has 95% overlap with plain cotton. This does not predict stretch, weight or quality. Missing or inconsistent percentages disable that term. Ranking adds up to 45 points for fiber overlap, 24 for color family, 36 for cosine similarity of MobileNet embeddings and 20 for style keywords. The garment classifier and optical reader run locally. Product image loading is opt-in. Seller images are served by Shopify with no referrer.

To refresh, verify each seller page, color composition, evidence and prices. Run scripts/garment-index.cjs with Playwright and a Chromium executable (CHROME) against a Railway preview (PREVIEW) that serves the model pinned in Dockerfile.railway. Only seller product images are used in index creation. Verify every new variant. The shape grids in shapes.json are derived from Simple Icons 16.41.0 (https://simpleicons.org/), using 200px alpha masks trimmed and resampled to 24 by 24, quantized to four bits. Marks belong to their respective owners.

Run node --test server/garment-tests.mjs server/mark-tests.mjs server/scan-tests.mjs. Smoke-test mobile uploads in both orders, mismatched brands, missing percentages, report links, product photo opt-in and reset. Real-world camera accuracy has not been measured.

## Live camera

Start live scan uses a single rear-facing video stream with no microphone. The scanner processes one frame at a time and checks for repeat observations before adding a garment, brand or body blend. A later conflicting brand or tag produces a warning. Stop camera retains matches, while Start over clears them. Switching tabs, hiding the page or leaving the clothing scanner stops the stream. Test permission denial, camera release, and both garment-first and tag-first sequences. Fabric composition comes from readable label percentages, never from color or texture alone.
