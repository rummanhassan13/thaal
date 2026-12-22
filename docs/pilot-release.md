# Thaal pilot release

This branch pairs an app build with an isolated PostgreSQL contract. Keep main on its existing backend until Lovable has prepared the matching changes in a separate staging project. The existing database cannot serve the new signup, overview or checkout paths. The managed migration directories are unchanged.

## Reproduce the local checks

From the repository root with the app dependencies installed, run the following commands.

```sh
npm install --prefix tests/pilot --ignore-scripts --no-package-lock
node tests/pilot/check.mjs
npm test
node_modules/.bin/tsc --noEmit
npm run build
```

The integration test loads migrations 0000–0006, including sample data, into disposable PostgreSQL WASM. It supplies stand-ins for Supabase auth, storage and the publication. It checks the pilot contract with separate users and roles, exercises payment and refund records, and reloads a database snapshot containing 1,102 test orders for the pilot branch. This does not exercise PostgREST, email, real storage objects, simultaneous tills, hosted backups or provider permissions.

For screen checks use a local .env pointing at a test project and start the Vite dev server on 127.0.0.1 port 8080. With Python Playwright and Chromium installed, run `python tests/pilot/screens.py`. Set CHROMIUM_PATH for an existing binary. These are simulated browser sessions. A passing run checks navigation, recovery forms and viewport fit. It does not send recovery mail.

## Request for Lovable

> In a separate Thaal staging project, compare the actual schema, grants, triggers, storage and auth settings against the seven existing migrations and tests/pilot/contract.sql on the pilot branch. Create the equivalent managed migration through Lovable. Preserve existing restaurant IDs, tracking tokens, table codes and membership. Do not load the sample seed into production. Identify duplicate pending upgrades and incomplete workspaces for manual resolution before creating constraints. Do not silently discard records. Check function grants, including default public access, against the target environment. Only operators may apply subscriptions. Enforce owner access for configuration, reports and member management. Ensure orders can be created only by checkout, including through direct API calls. Regenerate the database types and verify the client against them. Report differences before any production operation.

Old clients call place_order directly. The pilot intentionally revokes this path. Coordinate database and frontend cutover outside service hours. Preserve the ability to read outstanding tickets. Confirm the new service worker loads after refresh. Never enable the new membership workflow on the old broad member policies.

## Staging gates

1. Use separate staging auth, storage and database resources. Set server SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, matching VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, and an HTTPS VITE_PUBLIC_MENU_ORIGIN before building. Keep the operator key outside the web environment. Configure email confirmation and recovery to return to /login and /login?reset=1. Check delivery on a second device.
2. Verify the menu-media bucket and per-restaurant upload policies. Confirm order, service and dish realtime events plus private receipt lookup and polling. Set public traffic limits and monitor checkout failures, duplicate keys and stale kitchen refreshes without recording guest notes, table tokens or credentials.
3. Rehearse with two unrelated owners, an invited staff account and two phones. Set same-day branch hours before ordering. Publish and scan a real QR. Test offline acknowledgement recovery, simultaneous submits, permission removal, sold-out changes and closed menus. Invite codes are shared manually and expire after 48 hours. Revoke expired codes before reissuing.
4. Compare a shift with counter receipts at branch midnight. Existing historical sales have no automatic ledger backfill. Counter refunds record money already returned in person. The daily export is a reconciliation report, not a locked financial close. Confirm revenue totals separately from cash collected.
5. Approve the operator identity, public contact address, billing market, cancellation and refund terms, data retention and privacy disclosures. The footer is pilot copy for review. Confirm that support has an assigned operator. Exercise menu and order export, deletion review, invoice issuance and plan expiry.
6. Back up database and media separately. Restore both into a second isolated project and compare row counts, sample receipts, public image paths and access tests. Rehearse rollback there. If order acknowledgement fails during release, suspend ordering, switch to staff service, reconcile open tickets and restore the compatible frontend and backend as a pair. Preserve post-backup tickets. Never blindly restore over new orders.

## Daily operator procedure

Run scripts/pilot-ops.mjs only in a private terminal with SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY from the operator environment. The queue contains private contact information. Never include this output in public logs. The following actions are manual.

- Run `node scripts/pilot-ops.mjs queue` to inspect pending upgrades, unanswered support requests and the latest billing entries. Check paid-through dates each day. There is no automatic charge or expiry job.
- For an upgrade, verify the requester, issue an external invoice, and reconcile the actual payment. The pilot uses GBP 19 for Pro or GBP 49 for Business per month. Use a unique invoice reference. For renewal, verify payment again and record the new end of service. For confirmed cancellation at the agreed date, use free, amount 0, a unique cancellation reference and a null end date. Scheduled changes need an operator.
- Preview with `node scripts/pilot-ops.mjs settle < receipt.json`. Apply only after verifying the restaurant, amount and reference with the external ledger. The command is `node scripts/pilot-ops.mjs settle --apply < receipt.json`. Provide a JSON object with restaurant_id, plan, reference, paid_until (ISO timestamp or null) and amount_gbp (number). Check the resulting owner history and effective plan. Never reuse a payment reference.
- Preview `node scripts/pilot-ops.mjs reply < response.json` with a JSON object containing restaurant_id, id (support ticket ID) and reply. Add --apply before the redirection to save the response. It appears in Plan & billing. Verify identity and retention requirements before acting on a data removal request. A reply alone does not delete data or change a subscription.
- Store invoices and replies outside the repo. Check the queue again after any interrupted action. For a disputed cash entry, compare the receipt and till report before recording a full refund. Partial refunds and payment-provider reconciliation are outside the manual pilot.

## Sign-off

Do not take live payments, advertise unattended billing, or distribute printed codes before the staging gates pass. The local dry run is evidence for implementation review only. The original baseline and acceptance matrix remain in docs/launch-plan.md.

After a production build, run `python tests/pilot/offline.py` with Playwright and Chromium. The test serves the compiled assets on loopback, installs the production service worker, disconnects the browser and verifies the offline page on a menu navigation.
