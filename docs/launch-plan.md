# Thaal · release plan

Baseline 9b71f41 · 22 December 2026 · repository review, before live acceptance

Serve independent cafés and small restaurants that already take counter payments. The first sale should be easy to demonstrate in one sitting. Publish a photo menu, scan a table code on a second phone, send a customised order, see the kitchen accept it and close the bill. Keep the existing Free, Pro and Business prices during pilot interviews. Test willingness to pay with real owners before expanding into a POS.

| Stage | Work in delivery order | Exit check |
| --- | --- | --- |
| 1 · Reliable service | Preserve dish selections, line notes and tracking on outages. Keep active kitchen work separate from recent history. Surface failed reads. Align marketing and manual upgrades with real capabilities. Correct the setup checklist. | Regression tests pass. Rehearse the shift scenarios below against staging before a pilot. |
| 2 · Safe setup and transactions | Recover partial setup, verify branch and table context, reconcile cart and enforce schedules at checkout, deduplicate submissions, validate plan and role permissions with separate tenants. | Two owners, a staff member and anonymous diners complete the access and retry matrix. Repeated submit creates one ticket. |
| 3 · First paid pilot | Stable printed URLs, invite and remove staff, recovery emails, support, terms, privacy, manual invoice and activation process, billing reconciliation. | One restaurant goes from signup through payment, activation, cancellation and data export with a support contact. |
| 4 · General release | Branch-local reports, monitoring, restoration rehearsal, accessibility, offline resilience, browser and load tests, release rollback. Automate subscriptions after selecting provider and market. | Owners reconcile one full shift. Team restores a backup, handles a failed deployment and tests renewal and downgrade. |

## What is here and what still blocks a sale

This is a QR ordering product with a kitchen board. Its existing strengths are actual table codes, styled menus with schedules and add-ons, branch selection, live tickets, service requests, reviews, analytics and a print workflow. The TypeScript app uses TanStack Start for rendering and public reads, React Query for owner data and Supabase for sessions, database, media and live updates. Keep these boundaries. A second backend would create more operational work before the first pilot.

| Journey and source | Finding at baseline | Decision and remaining work |
| --- | --- | --- |
| Acquisition · routes/index, landing/Pricing | Free is browse-only. Paid CTAs led to signup without explaining activation. A slow sample menu held up the page. | Phase 1 aligns claims and adds a timed fallback. Later preserve tier choice through email confirmation, add a working support channel and publish approved terms. |
| Setup · onboarding, restaurant, BranchContext | Membership read errors looked like new accounts. Restaurant, branch, theme and menu creation are separate writes. The first membership wins. | Phase 1 separates lookup failure from absence, aligns currencies including PKR and corrects setup milestones. Next make setup resumable or atomic, support switching workspaces and test partial failure at each step. |
| Menu and QR · menu-data, design, qr, profile | The owner can edit dishes, preview styles and export table tents. Different screens advertised different domains. Slug changes invalidate print runs. | Phase 1 shares a public origin. Confirm a permanent host before printing. Add permanent QR redirects, export history and a sample scan in setup. Check crops, low contrast themes, allergen labels and large menus on slow phones. |
| Diner · CustomerMenu, DishSheet, cart, OrderStatus | Periodic renders reset choices. Edited notes could merge into the wrong dish. A failed read could erase tracking. | Phase 1 fixes these, scopes cart to table and checks against the loaded menu. Existing unsubmitted carts use older keys and will start empty. Existing tracking remains per restaurant. Next support multiple tickets, revalidate prices against fresh server data and retain a checkout receipt across reconnections. |
| Kitchen · dashboard/orders, LiveOps | Fixed query limits mixed active work with history. Operators could see a quiet board on error or overwrite each other. | Phase 1 pages outstanding work, bounds history and checks the original state before writes. Add shift close, order search, explicit sound test after reload and a manager cancellation reason. |
| Money · dashboard/index, analytics, plan, billing | Reports included unpaid orders. Date boundaries followed the device. Upgrades are requests. | Phase 1 labels order value and applies branch dates. Add a separate payment ledger with paid-at times, refunds and reconciled shift totals. Aggregate large overviews server-side to avoid API row limits. |
| Permissions and data · drizzle/migrations 0000–0006 | Schema includes membership policies, tracking tokens, server-side prices and media rules. Several write policies apply to all restaurant members. The repository cannot confirm deployed state. | Verify role boundaries on staging, restrict settings to owners, separate ticket actions from menu editing and log sensitive changes. Inventory retained contact, review and order data. Define export, deletion and backup ownership. |
| Reliability · vite.config, pwa, server | Installable app with offline fallback and network-dependent ordering. A cached page cannot confirm a new ticket. | Show last-sync time, disable sends offline, verify logout on shared devices, monitor order acknowledgments, failed writes and stale boards. Avoid tokens, guest notes and contact details in logs. |

## Product and design experiments

Keep the warm paper background, ink typography, marigold actions and truck-art details on the public site. Reserve decorative motion for marketing. Measure each change against the task it serves.

1. **Owner activation.** Replace the generic first visit with a guided sample dish → publish → scan sequence. Give the owner a printable test card and a preview that cannot send a real order. Track time from signup to first scan, excluding previews.
2. **Diner confidence.** Keep branch and table visible beside the cart, make search and dietary filters reachable one-handed and retain a track-order action while starting another basket. Include text equivalents for badges, keyboard focus return, screen-reader status announcements and reduced motion. Test with long names, no photo, 320px width and 200% zoom.
3. **Kitchen speed.** Make table, elapsed time, quantity and modifications the strongest visual elements. Separate preparation from counter settlement. Give overdue tickets a text label in addition to color. Measure median acceptance time, unacknowledged orders and mistaken duplicate tickets.
4. **Manager retention.** Send a shift summary only after opt-in. Show unpaid bills, voids and top sellers before adding forecasting. Measure weekly active restaurants, second-week order volume and renewal reasons.

**Pilot offer.** Free gives a single browse-only menu. Pro at £19/month adds ordering and kitchen operations. Business at £49/month adds branches. These are the current list prices, not validated demand. Interview three independent venues about their busiest shift, current till, printer, connectivity and buying decision. Pilot one branch at a time. Choose the billing market before charging. PKR menu display does not change subscription currency. Defer inventory, payroll, delivery marketplaces, loyalty and automated online checkout until a pilot shows why they matter.

## Staging acceptance and rollout

| Test | Pass condition |
| --- | --- |
| Clean signup, magic link, interrupted setup, sign out and back in | One restaurant and one usable branch. No duplicated starter menu. No previous owner's cached data. |
| Owner A, owner B, staff and anonymous diner | Each role only sees and changes permitted data. Removing staff takes effect. Free cannot place an order. Downgrade preserves saved menus. |
| Print a table tent, scan on another phone, add two variations and edit one note | Correct branch and table, add-ons and instructions survive a refresh cycle, exact server total and one ticket. |
| Close kitchen, sell out, change prices and switch scheduled menu during checkout | Server rejects unavailable items and requires confirmation for revised prices. Never silently substitute a dish. |
| Disconnect after sending, retry and reopen tracking | Exactly one persisted order. A network error preserves the last known state. No payment prompt on cancellation. |
| More than 200 tickets, 50 calls and two staff devices | All outstanding work remains visible. Conflicting updates refresh. Reconnect restores the board. Compare latency against a normal shift. |
| Paid, unpaid and cancelled tickets across branch midnight | Noncancelled totals match order value. Settlement matches receipts independently. |
| Request Pro twice, activate, then downgrade | One pending request, owner-only contact access, explicit invoice and confirmation, auditable activation and retained data. |

**Backend handoff.** No SQL is required for the Phase 1 code. Compare the deployed schema with the migrations in a staging project before changes. Use Lovable for managed schema updates. Prioritize an atomic setup operation, a checkout request ID unique per branch with repeat-response semantics, server checks for table, hours, schedule, plan and payment method, and a single pending upgrade per restaurant. Reconcile existing duplicate rows before adding constraints. Never use production diners for test orders.

**Release.** Run the locked Bun install, tests, TypeScript, changed-file lint and production build. Set optional VITE_PUBLIC_MENU_ORIGIN to the permanent HTTPS origin without a path before generating production codes. Otherwise links use the current host. Smoke-test the preview, then test the above scenarios on isolated accounts. Verify Lovable synchronization separately from publication. During the first shift keep staff ordering available. Stop rollout on a lost, duplicated or cross-restaurant ticket. Revert the release with a new commit, preserve history and reconcile open tickets before resuming.
