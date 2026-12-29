# FirsThing Dashboard Project Context

## Last Updated

2026-11-18 (customer visits — see below)

## Decision of record — greenfield rebuild, migration deferred (2026-08-13, the user's call)

**The pre-blueprint application has been archived, not migrated.** `src/`, `prisma/`, `supabase/`
and `public/` moved to `archive/` on the `blueprint` branch. The new system is built fresh against
the product blueprint in `docs/product/`, and **data migration is deliberately deferred until the
new system is live** — it is not a precondition for building it.

Why, in one line: the blueprint describes a system this codebase cannot be incrementally walked to.
CON-11 alone (one metered circuit *per light type*, each with its own benchmark, band, represented
count and pricing basis, each independently able to flip to `actual-metered`, with a monthly
invoice as a *set of per-circuit fee lines*) is a different spine, not a column addition. INV-02
and INV-03 — every figure traceable to the readings and version that produced it, invoices never
edited — have to hold from the first write, and retrofitting them onto tables built to be edited
in place is worse than starting clean. `archive/README.md` has the full reasoning and the
consequences of the move.

**What this does not mean.** The archived work was not wasted and must not be rediscovered from
scratch. The Architecture Decisions section below stays authoritative for everything it records —
the S3 presigned-PUT pattern, the document naming convention, the Gemini extraction approach, the
admin/user table split, the Prisma 7 and `@auth/core` specifics, the `PORT`-in-`.env` wrapper. Each
cost real debugging. Read them before rebuilding the equivalent.

**Everything in "Current Repository State" below describes the archived application**, kept as the
record of what was built and why. It is history, not a description of the working tree.

## Current Phase

**Product blueprint, Phase 6 (Prioritization & Backlog) — done.** Phase 5 closed out with all 51
priority-1 screens specified, all 6 mockup decks built and published, and a navigation map +
screen↔feature coverage matrix (`docs/product/05-screens/README.md` §3-§6). Phase 6 produced
`docs/product/08-prioritization.md` (method, RICE scores for all 108 features, the dependency
graph incl. one genuine source-spec cycle found and resolved, a walking-skeleton MVP definition
walking JTBD-01/FLOW-09→10, four release slices R0–R3, MoSCoW, cut list, R0 story decomposition,
an explicitly-unobserved capacity check) and `docs/backlog.yaml` (the machine-readable spine —
108 features, 553 acceptance criteria, 116 R0 stories, 51 screens, 4 gates — validator-clean
modulo 15 errors / 263 warnings, all one documented/accepted class each, see the doc's §11).
**Key finding from Phase 6, not obvious before computing the closure**: JTBD-01's walking
skeleton isn't "the monthly loop with fixture data" — FEAT-040 (circuit registry) structurally
depends on FEAT-007 (survey-time circuit selection) in the spec as written, so there is no
backend-only shortcut to create a billable circuit. The MVP is one real deal walked start to
finish (lead → survey → commissioning → offer → agreement → installation → first bill), 41
features / 175 agent-sessions. Effort is scored in **agent-sessions**, not person-weeks — the
user confirmed build capacity is "user + Claude Code, mostly," which also means pace is currently
**unobserved** (§10 of the doc states this as a placeholder, not a finding, to be recalibrated
after R0's first few sessions).

**Branding-phase gap closed out (2026-08-13), found by the user, not by this phase's own exit
check.** `05a-theme-system.md` covered palette/type/components/charts from the start but never
produced an actual identity — the archived app's sidebar was plain text, no logomark, no favicon.
Closed via `docs/product/brand/`: an FT monogram ("The Reading" — F's bar carries into T's
crossbar, T's stem extends into a single lime dot reusing the system's existing "lime marks a
verified value" rule). Explicitly **not** derived from the existing production logo (a
circuit-board "FT" badge) — the user asked for fresh directions, not iterations on it; three were
explored and rendered as marks, not swatches, before this one was picked. Two real, user-caught
defects along the way, both fixed and recorded in `05a-theme-system.md` §3.11: the tile colour
(`#2E9E68`, deliberately **not** the theme's `--accent` token) was picked only after measuring
white-text contrast on four candidates — the shade the user was initially drawn to cleared just
1.95:1 and would have shipped the least legible element in the product; and the dot's placement
relative to the FT letterforms was inconsistent across the four asset files until traced to one
canonical, scaled geometry.

**Phase 7 (Architecture & Technical Decisions) — approved 2026-08-13.**
`docs/engineering/09-architecture.md` (12 sections per the skill's template) plus 10 ADRs under
`docs/engineering/adr/`. Reconfirms CON-05's stack and commits to **one Next.js deployment**, not
microservices — the society portal stays "a role-scoped projection of SUR-01... separated by
INV-05's tenancy boundary rather than by deployment" exactly as `04-flows-system-map.md` §3 already
argued, and SUR-02 (field) is a client of the same app with an IndexedDB offline outbox rather than
a separate service (ADR-001/002). The greenfield Prisma schema is designed at ~40 models, organized
by the 12-component capability map, with three structural rules applied throughout: versioned-not-
mutated entities for provenance (`Benchmark`, `MeterReading` supersession — ADR-005, serving
INV-02/INV-03/INV-07), `CircuitFeeLine` as the first-class per-circuit billing grain that makes
CON-11's corrected extrapolation model queryable rather than buried in JSON (ADR-004), and
`FieldVisitParticipant`/`FieldVisitAreaClaim` replacing a single visit assignee to match CON-44's
team/area-claim model (ADR-007). All 12 cross-surface contracts (XS-01..12) from Phase 4 are
specified as concrete Route Handler contracts with idempotency/versioning semantics; the two
blocking ones (gate-pass submit/approve, CON-18) are resolved by a 30-minute provisional-release
sweep job (ADR-006) rather than an indefinite client-side wait. A new background-job component
(Postgres-backed queue, ADR-003) is introduced as the one piece of infrastructure with no precedent
in the current codebase — it now carries every time-driven guarantee in the product (SLA escalation,
the CON-13 suspension countdown, the gate-pass timeout, notification retries), flagged in the risk
register (RISK-04) as the closest thing this design has to a new single point of failure. Vendor
meter-API work (FEAT-104/105/106) is built behind a provider-agnostic ingest interface (ADR-010) so
SPIKE-01's still-unverified finding (ASSUM-24) can only ever remove one implementation, never force
a rewrite of the billing engine. **Two items were deliberately raised rather than decided
unilaterally, and both are now resolved**: production hosting for `firsthing.earth` (ADR-009) — the
user confirmed the recommended default, continuing the `zenovaa`-style self-managed VPS pattern
already proven in staging, closing `CON-06`'s long-open item; and whether `Contract.tolerancePct`
is schema-level per-contract or per-circuit (RISK-02 — the source constraints (CON-01a, CON-11)
could be read either way) — user confirmed one value per contract, applied independently per
circuit, matching the schema as already designed; `00-intake.md` CON-01a updated with the scope
confirmation. No open items remain against the Phase 7 document. A new
non-technical spike (SPIKE-02) was added to `docs/backlog.yaml` for an India DPDP Act compliance
review — the PII footprint (committee contacts, field-staff location data, signature/premises
photos at 200-society scale) was validated against GST-only tax rules at Phase 0 (ASSUM-10) but
never checked against data-protection law specifically, and this session did not resolve that
either, only surfaced it. `docs/backlog.yaml` otherwise unchanged in shape — `architecture_notes`
added to 8 features, `phases_complete` now includes `7` — validator still 15 errors/263 warnings,
same documented/accepted class as Phase 6, confirmed by re-running it after every edit.

**Phase 8 (Development Plan) — drafted 2026-08-13, approved 2026-08-14.**
`docs/engineering/11-development-plan.md` breaks R0 (41 features, 175 raw feature-sessions) into 8
sequential milestones (MS-01 through MS-08, recorded in `docs/backlog.yaml`'s new `milestones:`
section, one entry per R0 feature now carrying a `milestone:` field). **MS-01 is a genuine
from-scratch walking skeleton, not a formality** — there is currently no `src/` on the `blueprint`
branch at all (the pre-blueprint app is entirely in `archive/`), so this milestone covers
initializing the Next.js app, migrating Phase 7's Prisma schema, wiring NextAuth v5, and reaching a
staged deploy before any feature work starts. The remaining 7 milestones follow the deal-to-bill
spine exactly (`08-prioritization.md` §3.1): accounts/authority → survey → commissioning →
offer/agreement → installation → ingest → calculation/release, each demoable and strictly
sequential, since R0 by design walks one deal start to finish. **A real estimation gap was found
and corrected, not just carried forward**: `08-prioritization.md`'s own 175-session/~29-week figure
was raw feature effort only, with no platform-scaffold or non-feature-work allowance — this plan
adds 8 scaffold sessions and the method's own 30–50% non-feature-work allowance, producing a wider,
more honest 238–275 session range (~24 to ~69 weeks depending on which of the three paces from
`08-prioritization.md` §10 turns out to be real). The background job runner (COMP-11, new
infrastructure per ADR-003) is explicitly threaded into MS-04 (gate-pass timeout) rather than given
its own milestone, since MS-04 is the first point it's actually load-bearing, and MS-08 reuses it
for the suspension clock rather than rebuilding it. Both spikes (SPIKE-01 vendor API, SPIKE-02 DPDP
review) are scheduled off the R0 critical path — neither blocks a milestone, matching that neither
is needed until R1. A five-item risk register was added at the plan level (pace being genuinely
unobserved is named as the single highest-likelihood, highest-impact risk, with MS-01 itself
flagged as the cheapest early signal if the whole estimate is wrong) alongside the two technical
risks carried forward from Phase 7 that actually touch an R0 milestone (the job runner, and CON-44's
area-claim complexity). `docs/backlog.yaml` validator re-run after every edit: still 15 errors/263
warnings, `Milestones: 8` now reported correctly.

**Phase 9 (Test & Quality Plan) — drafted 2026-08-13, approved 2026-08-14 (after a fix — see the
review-pass entry below).**
`docs/engineering/12-test-plan.md` traces all 210 of R0's acceptance criteria to a named test case
at the cheapest level that can verify it, using a mechanical, reproducible level-assignment rule
rather than a per-AC judgment call: CAP-02/CAP-04 (pure computation) happy/edge ACs → `unit`,
`permission`-type ACs → `integration` (GATE-03/04's enforcement is a real Prisma query under a real
session, not meaningfully mockable), everything else defaults to `integration`, and 4 ACs are
`manual` where no assertion can replace human judgment (photo/label legibility, report
defensibility). 7 ACs — one per R0 milestone, the AC that most directly represents that milestone's
demoable outcome — additionally get an end-to-end test on top of their base-level coverage,
detailed in full (preconditions/steps/expected result) in §4 alongside 2 more: the CON-11 billing
formula (FEAT-048-AC-1, asserted to the rupee, not approximately) and the CON-13 suspension-safety
rule (FEAT-087-AC-3, the specific "never suspend on stale payment data" case the invariant exists to
prevent). All 12 XS-01..12 cross-surface contracts get a producer/consumer test pairing (§5); all 15
NFRs get a measurement method and pass threshold, with 2 (NFR-10 notifications, NFR-14 dashboard
latency) honestly deferred since their owning components aren't built until R1/R2 (§6); 7 of 9
invariants get an automated gate, the other 2 (INV-04, INV-08) correctly have no R0 write path to
gate yet. **R1–R3's 343 acceptance criteria are explicitly out of scope, not silently skipped** —
same "near-term release only" discipline this blueprint has applied since Phase 5's screens and
Phase 8's milestones, with a stated plan to repeat this phase's method once R1 is
milestone-decomposed. `docs/backlog.yaml`'s 210 R0 ACs each gained a real `tests:` array (a `TC-`
id, plus a `-E2E` id for the 7 anchors) in the same change; validator re-run with
`--check-coverage`: **16 errors/263 warnings**, one new expected error class ("343 acceptance
criteria have no test cases," all R1–R3) joining the existing 15, AC test coverage reported as
210/553 (37% system-wide, 100% of R0).

**Handoff — `docs/README.md` written 2026-08-14, closing out the blueprint workflow's 10th and
final stage.** Ran the method's consistency sweep before writing the index rather than assuming
the seams held, and it found two real, on-disk staleness defects, both fixed in the same change:
`docs/product/05-screens/README.md`'s own status line still read "Draft — per-screen loop running
on priority 1 (29 of 51)" despite the underlying work having finished (git history shows the loop
completed through "all 51 priority-1 screens specified," all 6 mockup decks built, and the nav
map/matrix drawn) — corrected to Approved. The same file's own directory index table had also gone
stale: it named `03-back-office-ops.md`/`04-society-portal.md` in the opposite order from what's
actually on disk (`03-society-portal.md`/`04-back-office-ops.md`), and pointed at a
`07-headless.md` that was never created — HL-01..05 are specified inline in the README's own §1.9,
not delegated to a surface file. Both fixed; the index table now matches the 7 files that actually
exist. **One gap was surfaced, not silently patched over**: Phases 6 (`08-prioritization.md`), 8
(`11-development-plan.md`), and 9 (`12-test-plan.md`) were each drafted and then built upon under
this session's "continue unless a real decision needs surfacing" instruction, but never given an
explicit approval checkpoint the way Phase 7 got (two individually-surfaced questions, both
answered) — `08-prioritization.md` in particular still has no "User approval: granted/pending" line
at all, predating that convention. `docs/README.md`'s own "Current state" section states this
directly as the single next action, rather than marking all three Approved without an approval
having actually happened. `AGENTS.md` also updated (per the method's "agent-executable handoff"
step) with a new "Blueprint & Scope" section: a pointer to `docs/README.md`/`backlog.yaml`, all 9
invariants restated as hard rules with why each exists, and the Phase 8 Definition of Done — so an
agent starting cold in this repo finds the blueprint without being told where to look.

**Full-blueprint review pass and final approval (2026-08-14).** The user asked for a genuine review
of everything drafted so far, not a rubber stamp, before signing off Phases 6/8/9. Checked, all
programmatically verified rather than eyeballed: milestone↔feature coverage in `backlog.yaml` (all
41 R0 features in exactly one milestone, session sums exact to the session — 13/15/27/27/20/21/52
plus MS-01's 8), the `tests:` population from Phase 9 (all 210 R0 ACs covered, zero duplicate `TC-`
ids, exactly 7 `-E2E` ids matching the 7 feature-bearing milestones), and `12-test-plan.md`'s
traceability matrix against `backlog.yaml` itself (byte-exact match, 210/210 rows, no transcription
drift from the manual paste into the doc). All clean. **Two real defects turned up, both fixed in
the same pass**: `TC-048-1` (the CON-11 billing-formula unit test, written in Phase 9) had the
revenue-share split inverted — computed FirsThing's fee as 2,720×58% (₹1,577.60) when CON-11's own
worked example is 58% *society* / 42% FirsThing, meaning the correct figure is 2,720×42%
(₹1,142.40). This is the identical class of bug `05-screens/README.md` §6 already caught once,
independently, in a mockup deck ("labelled the revenue share 58% FirsThing / 42% society — exactly
inverted... nine places") — worth naming because a test suite that only asserts the number without
asserting which party it belongs to would not have caught either instance. Separately,
`docs/README.md`'s own first draft overclaimed "ADRs: Accepted (10/10)" — ADR-008 (email provider)
is deliberately still Proposed (low-stakes, not needed until R2's notification work) — corrected to
9/10. Phases 6, 8, and 9 are now marked Approved in their own document headers and in
`docs/README.md`, closing the one open item the handoff index itself had flagged. Next action: MS-01.

## MS-01 done (2026-08-14) — real `src/` on this branch for the first time, staged and verified live

**All three exit criteria are now genuinely met, not just locally.** An admin logs in and lands on
a real Server Component reading Postgres (locally and on `https://stage.firsthing.earth`), the same
build deploys to staging with zero console/page errors, and the accounts/society/circuit Prisma
subset migrates cleanly. `prisma/schema.prisma` now has the accounts/society/circuit subset of
`09-architecture.md` §5.2
(`AdminUser`, `Profile`, `Society`, `SocietyContact`, `Circuit` plus the enums each needs) — the
full ~40-model schema is filled in milestone by milestone, not all at once, matching §5.2's own
"representative, not exhaustive" framing. `CircuitState`'s exact values are explicitly marked
provisional in a schema comment — real commissioning-lifecycle design is MS-04's job, not MS-01's;
MS-01 only needs the table to exist and migrate. Migrated cleanly against a **reset** local
`firsthing-postgres` container — its volume still held the old archived-schema tables (`profiles`,
`invoices`, `tank_readings`, etc. from before the 2026-08-13 archive move); dropped and recreated
the database rather than trying to migrate old data forward, consistent with the standing
migration-deferred decision (this is disposable local dev data, not customer data). Seeded with one
`AdminUser` (`yogesh@firsthing.earth`) and one `Society` — just enough for the exit criterion,
real seed data grows with each milestone's own tables.

`src/lib/db.ts`, `auth.ts`, `roles.ts`, `types/next-auth.d.ts`, and `proxy.ts` reuse the exact
proven patterns from `archive/src/` (separate `AdminUser` table per INV-01, JWT sessions, optimistic
proxy-layer gating with independent per-page `auth()` checks) — `roles.ts` is deliberately scoped to
`Role = "admin"` only for now; society-portal roles (office-bearer/committee/manager, FEAT-108) get
added when MS-02 builds the `Profile`-based login path, not preemptively. Login page uses a Server
Action (`useActionState` + `next-auth`'s `signIn`) rather than the archived client-side
`signIn()` + `alert()` pattern, matching this repo's own established "writes are Server Actions"
convention.

**Two real bugs found and fixed during this milestone, not just planned-around:**
1. **`tsconfig.json` and `eslint.config.mjs` did not exclude `archive/`.** Running `tsc --noEmit`
   surfaced dozens of errors from dead archived code, and — more seriously — a real type-safety
   hazard: `archive/src/types/next-auth.d.ts`'s ambient `declare module "next-auth"` augmentation
   was merging with the new `src/types/next-auth.d.ts`, since TypeScript module augmentation is
   global and doesn't care which folder a `.d.ts` lives in. This silently required the new
   `authorize()` return value to carry `archive`'s old `societyId`/`societyName` fields, which don't
   exist in the new schema at all — a bug that would have been very confusing to debug later, found
   here instead because MS-01 happened to touch `auth.ts` directly. Fixed by excluding `archive/`
   from both tsc's `include` and ESLint's `globalIgnores`, per `AGENTS.md`'s own rule that archive
   is reference-only, never part of the live build.
2. **Missing NextAuth API route handler.** `src/lib/auth.ts` exports `handlers`, but nothing
   exposed them at `/api/auth/[...nextauth]/route.ts` — every `/api/auth/*` call (csrf, session,
   callback) 404'd until this was added. Caught by an actual curl-driven login flow, not by
   `tsc`/`lint`/`build` (which all passed while this was still missing, since nothing imports a
   route handler that's never called).

**Also removed**: `@supabase/supabase-js` from `package.json` — confirmed nothing in the new `src/`
imports it (Supabase was fully replaced by standalone Postgres well before the greenfield decision,
see Architecture Decisions below), so it was dead weight carried over from the pre-archive
`package.json`, not a live dependency.

**Verified end to end via curl** (real HTTP requests against a running dev server, not just
`tsc`/`lint`/`build`): unauthenticated `GET /admin` redirects to `/login`; correct credentials
create a real JWT session (`role: "admin"`, permissions carried through); a wrong password is
rejected with no session created; an authenticated `GET /admin` returns 200 rendering "Societies in
Postgres: 1" and "Settlement Nexus / Bengaluru" — a real Server Component reading a real Postgres
row, MS-01's own exit criterion made literal. Dev server log clean of errors on the successful run
(the one `MissingCSRF` line in the log is from an earlier deliberately-malformed test request, not
a real failure). `pnpm exec tsc --noEmit`, `pnpm lint`, and `pnpm build` all pass clean.

**Staged deploy to `stage.firsthing.earth` (2026-08-14): done, replacing the old archived-app
deployment there, per the user's explicit choice** (offered a run-alongside-on-a-separate-port
option first; user chose to replace it outright). Three deploy-shape decisions were surfaced to the
user rather than picked unilaterally, since each was a genuinely different risk class from local,
reversible file edits:
- **How code reaches the box**: rsync of the working tree, not `git pull` — `origin`
  (`github.com/manishjhamb86/firstthing-dashboard.git`) is a **public, third-party-owned repo**, and
  this session's standing constraint is nothing gets pushed there. The old checkout was preserved
  (moved aside to `firsthing-dashboard-newui-archived-20260814`, not deleted) rather than overwritten
  in place.
- **Whether to replace the live URL**: user chose replace-now over running the new build alongside
  on a separate port.
- **The database**: a `DROP DATABASE firsthing_prod` (after a `pg_dump` backup) was **blocked
  outright by Claude Code's auto-mode safety classifier**. Per the classifier's own instruction, this
  was not retried or worked around in any form — stopped, explained the exact command and reasoning
  to the user, and asked how to proceed. **User's explicit instruction: "create a new db."**
  `firsthing_prod` (the old archived app's database) was never dropped, modified, or even connected
  to for writes — a wholly separate `firsthing_blueprint` database was created instead
  (`CREATE DATABASE firsthing_blueprint OWNER firsthing;`), confirmed via `psql -l` to exist
  side-by-side with the untouched `firsthing_prod`, and the server's `.env.local` `DATABASE_URL` was
  repointed at it via a remote-only `sed` (never printing the credential locally). Migration and seed
  ran cleanly against this fresh database.

**One real bug found and fixed post-deploy, not caught by any pre-deploy check**: the login flow's
server-side redirect resolved to `https://localhost:3005/admin` instead of
`https://stage.firsthing.earth/admin` — the session cookie was correctly set and a manual
`curl` straight to the correct public URL with that cookie rendered the real page fine, so this was
purely a redirect-URL-construction bug, not an auth/session/DB defect. Root-caused by reading
`@auth/core@0.41.3` and `next-auth@5.0.0-beta.32` source directly rather than guessing:
`next-auth`'s Server-Action helpers (`signIn()`/`signOut()`/`getSession()`, used by
`src/app/login/actions.ts`) build their target URL via `createActionURL()`, which correctly prefers
`x-forwarded-host`/`x-forwarded-proto` headers — confirmed by direct testing (manually adding
`X-Forwarded-Host` to a request produced a correct `callback-url` cookie). But the actual
`GET`/`POST` **Route Handler** path (`src/app/api/auth/[...nextauth]/route.ts`, hit for the real
`/api/auth/callback/credentials` POST) goes through `@auth/core`'s `toInternalRequest()`, which
builds the request URL from `new URL(req.url)` directly — Next.js's own `NextRequest.url` for a
self-hosted `next start` process, **not** re-derived from any proxy header, confirmed by testing
that manually overriding `Host` alone made no difference either. So nginx not sending
`X-Forwarded-Host` (added anyway, since it's still needed for the Server-Action code path and is
correct practice) was a real but insufficient fix on its own. The actual, sufficient fix — and the
officially documented pattern for exactly this deployment shape — is setting `AUTH_URL` in the
server's `.env.local` (`AUTH_URL=https://stage.firsthing.earth`): `next-auth`'s `reqWithEnvURL()`
rewrites the request's origin from this env var *before* it ever reaches `Auth()`, for both the
Server Action and Route Handler code paths alike, sidestepping the proxy-header detection gap
entirely. Applied, `pm2 restart --update-env`'d, and reverified against the live public domain:
correct `302` to `https://stage.firsthing.earth/admin`, correct non-`localhost` cookies, and the
admin page rendering real Postgres data ("Settlement Nexus") through the full public HTTPS path —
not just via a bypassing curl. Full regression pass afterward (unauthenticated `/admin` → `307` to
`/login`, `/login` → `200`, `/` → `307`) plus a flushed-and-rechecked `pm2` log came back with zero
errors or warnings.

`docker-compose.yml`'s `firsthing-postgres` container is running locally for this session; not yet
decided whether local Docker Postgres stays the long-term dev convention or whether a future
milestone should also touch the production-hosting groundwork from ADR-009 (this MS-01 deploy is
staging only, not a production decision).

## MS-02 (partial, 2026-08-14) — portal login, GATE-04's binding act, and NFR-05's first slice

**Honest framing up front: this is MS-02's exit-criteria slice, not the full milestone.**
`docs/backlog.yaml` MS-02 lists three features (FEAT-085 society lifecycle, FEAT-086 internal
ops/support account management, FEAT-108 portal accounts & authority) and this session built none
of FEAT-085's or FEAT-086's screens at all — no society-lifecycle CRUD, no internal-user
management UI. What it did build, fully and runtime-verified, is the milestone's own three literal
exit criteria (`docs/backlog.yaml`): an admin and a society office-bearer/committee/manager account
each log in with role-correct access; a non-office-bearer is refused a binding act server-side
(GATE-04), not just hidden in the UI; and NFR-05's tenancy-scoping test suite exists and passes —
a first slice, not full coverage. **`docs/backlog.yaml`'s MS-02 status is deliberately left
`proposed`, not flipped to `done`** — flipping it would overstate FEAT-085/086 progress that
didn't happen. Follow-up work (the two features' actual screens) is still open.

**Why this slice, not the full milestone**: prompted by the user asking to "finish off one flow
completely" after seeing MS-01's bare admin page. FEAT-108's binding-act check (GATE-04) is the
smallest genuinely complete, demoable vertical slice available at this point in the build — it
doesn't depend on any entity later milestones haven't built yet (unlike FEAT-108-AC-1's "accept an
offer", which needs the Offer entity from MS-05+). The concrete binding act implemented is
FEAT-108-AC-5 (an office-bearer transfers the designation to another account of the same society)
— a real existing AC, not a fabricated stand-in, chosen because it's the one binding act fully
expressible against MS-01's existing schema.

**What's new:**
- `src/lib/logger.ts` — structured JSON-to-stdout logging, implementing `09-architecture.md` §7's
  "Structured JSON logs to stdout, captured by pm2" design, which nothing in `src/` had used until
  now (the user caught this gap directly: "the logs that we designed are still not used anywhere").
  Wired into `auth.ts` (every login success/failure, with reason) and the GATE-04/INV-05 refusal
  paths in `portal/actions.ts` — every access-control decision this milestone makes is now a real,
  greppable `pm2 logs` line, not silent.
- `src/lib/roles.ts` — `Role` extended from `admin`-only to `admin | office_bearer | committee |
  manager`; `ROLE_HOME` and a new `isPortalRole()` guard added.
- `src/lib/auth.ts` — a second `authorize()` branch resolving `Profile` (checked only after
  `AdminUser` misses, per the existing INV-01 pattern) — a `Profile` row can still never mint an
  admin session, by construction. `portalAuthority` becomes the session `role` directly.
- `src/lib/portal-authority.ts` — the GATE-04 + INV-05 authorization decision for the transfer act,
  factored out as a **pure function** deliberately so it's unit-testable without a live Next.js
  request context (`auth()`'s `cookies()`/`headers()` calls only work inside one) — this is what
  `tests/portal-authority.test.ts` (NFR-05's first slice, 8 cases, Vitest) actually exercises.
  `src/app/portal/actions.ts`'s `transferOfficeBearer` Server Action is a thin DB/logging shell
  around it.
- `src/app/portal/` — a role-scoped landing page (society name, the viewer's own authority, the
  society's other portal accounts) plus the transfer control, rendered only for an office-bearer
  viewer; a committee/manager viewer sees "Only the office-bearer can change this" instead
  (FEAT-108-AC-2's "the screen names who can perform it," reused for the transfer act since no
  Offer exists yet to test the AC's literal wording against).
- `src/proxy.ts` — `/portal` added to `ROUTE_ROLES`, gated to the three portal roles.
- **Vitest chosen over Jest** — `12-test-plan.md` line 42 explicitly deferred this pick to
  MS-01/02 ("decide at MS-01, not a Phase 9 concern"). Chosen here: named first throughout the
  test plan, ESM/TS work with no transform config alongside this repo's Turbopack-based Next.js
  setup. `vitest.config.mts` (the `.mts` extension, not `.ts`, avoids a config-loader ESM/CJS
  warning without touching `package.json`'s module type — `next.config`/PostCSS config elsewhere in
  the repo still assume CommonJS).
- `prisma/seed.ts` — a second society (ASF Insignia) and 3 `Profile` rows (2 office-bearers, one
  per society, plus a committee account) — enough to log in as either authority and to prove INV-05
  against a real foreign society, not just an assertion.

**Three real bugs found and fixed while browser-verifying this, not just planned around:**
1. **`transfer-button.tsx` called `useActionState`'s dispatch function directly from an `onClick`
   handler** (`formAction(profileId)`), outside a `<form>` and outside `startTransition` — React
   warned "called outside of a transition" in the browser console, and the click's effect was
   unreliable. Fixed by switching to the same `<form action={formAction}>` + hidden-input pattern
   `login-form.tsx` already established, rather than inventing a second convention.
2. **A real, pre-existing routing bug, only exposed now that a second role exists**: `src/app/
   page.tsx` unconditionally `redirect("/admin")`ed, and `login/page.tsx`/`login/actions.ts`
   defaulted `callbackUrl` to `"/admin"` whenever none was supplied — harmless while admin was the
   only role, wrong the moment a portal account logs in without an explicit `callbackUrl` (e.g.
   navigating straight to `/login`). `proxy.ts`'s own mismatch-redirect does correct the *content*
   shown (confirmed via curl: a direct `GET /admin` with a portal session correctly 307s to
   `/portal`), but a client-side Server Action redirect into a route the session doesn't hold
   didn't keep the browser's URL bar in sync with the corrected content — confusing regardless of
   whether it's a security hole. Fixed at the root: `page.tsx` now reads the session and redirects
   via `ROLE_HOME[role]`; the login fallback changed from `"/admin"` to `"/"`. This avoids ever
   routing a session to a role it doesn't hold, rather than relying on `proxy.ts` to catch it after
   the fact.
3. **No favicon** — every page 404'd on `/favicon.ico` (a pre-existing gap, not introduced this
   session, but caught by the browser-console-errors check this milestone's verification added).
   Fixed properly rather than stubbed: `docs/product/brand/logomark.svg` (the approved FT monogram
   from the branding-phase work, 2026-08-13) copied to `src/app/icon.svg`, which Next.js's App
   Router auto-detects as the favicon with no route file needed.

**One real limitation found and deliberately left open, not silently shipped**: the transfer test
surfaced that a JWT session's `role` doesn't refresh when the underlying `Profile.portalAuthority`
changes — immediately after Asha Rao transfers the office-bearer designation away from herself, her
*existing* browser session still carries the stale `role: "office_bearer"` claim (confirmed: her
own now-`committee` row still rendered a transfer button, since the page's render check reads the
stale session, not a fresh DB lookup) and could, in principle, transfer it back to herself before
the JWT naturally expires. This isn't a cross-account privilege escalation — she's not gaining an
authority she never had — but it does mean a just-revoked authority stays exercisable from that
session until expiry, which is a real gap for a *binding* act specifically. `09-architecture.md`
NFR-13 already sets portal session lifetime at 90 days, meaning this window could be long. Not
fixed here — the right fix (force a session refresh/invalidation on a portal authority change, or
re-verify `portalAuthority` against the DB per binding-act request rather than trusting the JWT)
is a real architectural decision, not a one-line patch, and belongs in `09-architecture.md` §6 or a
new ADR before FEAT-108's other binding acts (offer acceptance, batch approval) are built on the
same session model. **Closed 2026-08-14** — see "Stale sessions" below; the decision was made
rather than deferred again, because the identical root cause turned out to be crashing the admin
side too.

**Verified end to end via a browser** (Playwright driving system Chrome from a scratchpad project,
same proven pattern as the archived app's write-flow verification — not just `tsc`/`lint`/`build`,
which also all pass clean, nor `pnpm test`'s 8 Vitest cases, which also all pass): 19/19 checks —
office-bearer login lands on `/portal` and sees the society, itself, and the committee account;
clicking "Make office-bearer" actually flips both accounts' authority in Postgres and the page
re-renders it correctly; the now-demoted account no longer sees the transfer control and instead
sees who can perform it; a foreign society's office-bearer (ASF Insignia) sees only their own
society's data, never Settlement Nexus's (INV-05); unauthenticated `/portal` redirects to `/login`;
admin login is unaffected (no regression); an admin session hitting `/portal` is correctly refused.
Zero browser console errors, zero page errors, across all five scenarios.

## MS-02 done (2026-08-14) — FEAT-085/086 real screens, a systemic form-reset bug, and the missing logo

**`docs/backlog.yaml`'s MS-02 status flipped from `proposed` to `done`.** The previous session left
it `proposed` specifically because FEAT-085 (society lifecycle) and FEAT-086 (internal account
management) had no real screens yet, even though the milestone's own three literal exit criteria
were already met. Both now have real, runtime-verified screens: `/admin/societies` (list +
`EmptyState` per INV-06/FEAT-085-AC-2),  `/admin/societies/new` (create, defaulting to
`prospect` per FEAT-085-AC-1), `/admin/societies/[id]` (status control + portal-account
management), and `/admin/users` (admin account CRUD, permission-gated). **One AC is a known,
explicit gap, not silently skipped**: FEAT-085-AC-5 (a society's per-service-line independent
engagement state) needs an `Engagement` entity this milestone's schema doesn't have — documented
inline in `src/app/admin/societies/actions.ts`'s own comment, left for whichever future milestone
actually builds multi-service-line societies, same "state the gap honestly" discipline as
`12-test-plan.md`'s NFR-10/14 deferrals.

**What's new**, built by porting proven patterns from `archive/src/app/admin/` rather than
reinventing them (per `AGENTS.md`'s own "read archive, don't treat it as convention" guidance):
`src/lib/admin-permissions.ts` (`requireAdmin`/`requireAdminPermission`), `src/app/admin/
societies/actions.ts` (`createSociety` with FEAT-085-AC-3's duplicate-flag-not-silently-create
check, `updateSocietyStatus`), `src/app/admin/societies/[id]/portal-actions.ts`
(`createPortalAccount`, `deactivatePortalAccount` — refuses deactivating a society's sole active
office-bearer), `src/app/admin/users/admin-actions.ts` (`createAdminUser`/`updateAdminUser`/
`deleteAdminUser`, both self-lockout guards from the archived `AdminPermission` pattern: can't
remove the last `manage_admins` holder, can't self-delete). Every mutation logs through
`src/lib/logger.ts` (the structured-JSON logger MS-02's first slice introduced), continuing the
"every access-control decision is a greppable `pm2 logs` line" convention.

**A critical, systemic bug found while browser-verifying FEAT-085's duplicate-confirm retry flow,
not something anyone was looking for**: submitting `new-society-form.tsx` with a duplicate name,
checking "create it anyway," and resubmitting did **nothing** — no network request, no error, no
loading state. Root-caused through a rigorous elimination process (a temporary `/admin/debug-form`
diagnostic route, testing `pnpm dev` and a production `pnpm build && pnpm start` server alike to
rule out a dev-mode/HMR artifact) to **React 19's own documented behavior**: `useActionState` +
`<form action={formAction}>` resets every *uncontrolled* field to its default (empty, absent a
`defaultValue`) after **every** submission, success or failure. Combined with HTML5 `required`,
the browser's native validation then silently blocks the next submit attempt before it ever reaches
the Server Action — no error, no console warning, nothing, which reads exactly like "the button is
broken." **This affected every form in the app that used uncontrolled inputs, including the very
first one every user touches**: `login-form.tsx` (a mistyped password wiped both fields, so retry
silently did nothing), plus `new-society-form.tsx`, `portal-account-form.tsx`, and
`new-admin-form.tsx`. Fixed in all four by converting to controlled inputs (`useState` +
`value`/`onChange` instead of bare `defaultValue`-less `<input required>`) — confirmed via a
dedicated retry-scenario browser suite (10/10 checks: values survive a failed submit, and a
corrected resubmit succeeds, for all four forms) that this is now correct. **Any new form added to
this codebase going forward must use controlled inputs if it can fail and be resubmitted** — an
uncontrolled `required` field is not just a style preference here, it's a latent version of this
exact bug.

**A second real gap, this one user-caught rather than found during verification**: the approved FT
wordmark (`docs/product/brand/`, picked and contrast-tested in the branding phase) had only ever
been wired in as the browser-tab favicon (`src/app/icon.svg`, MS-01) — it never actually appeared
*inside* the product itself. Login, admin, and portal all rendered plain text ("FirsThing" as an
`<h1>`, or nothing at all in `admin-nav.tsx`). Fixed by copying `wordmark-lockup-light.svg` (icon +
"FirsThing" text, the variant `docs/product/brand/README.md` specifies for light/Slate working
surfaces) into a new `public/brand/` (the first `public/` directory on this branch — didn't exist
post-archive) and a shared `src/components/brand-mark.tsx`, used in `login/page.tsx`,
`admin/admin-nav.tsx` (now a header bar, not a bare text-link row), and `portal/page.tsx`. The
redundant plain-text "FirsThing admin" `<h1>` on the admin Portfolio page was simplified to just
"Portfolio" now that the mark itself carries the brand name.

**Full regression + retry-scenario verification (2026-08-14)**: 17/17 checks on the FEAT-085/086/
108 regression suite, 10/10 on the new retry-scenario suite, `tsc`/`lint`/`build`/`vitest` all
clean. **One verification-process finding worth recording**: a prior, interrupted verification run
had left real drift in the local dev database — a leftover test `AdminUser` row, `yogesh@firsthing.
earth`'s `manage_admins` permission actually stripped (a side effect of that earlier, never-reset
self-lockout test), and two seeded portal accounts' `portalAuthority` left swapped from an earlier
GATE-04 transfer test. This silently produced 3 false test failures on the first re-run of this
session (traced and confirmed via direct `psql` inspection and isolated manual reproduction of each
flow — the underlying app logic was correct in all three cases) before being identified as stale
data, not a code defect, and reset via `psql` back to `prisma/seed.ts`'s canonical state. Two of the
test script's own wait conditions (`page.waitForLoadState("networkidle")` after a Server-Action
redirect, and a URL regex that incidentally matched the literal path segment `new`) were also
tightened (`page.waitForURL` with a `(?!new$)` exclusion) — the same class of RSC-navigation-timing
issue already fixed once for the login-retry check, now generalized.

**A fourth real bug, this one only surfaced by deploying to stage — never visible under `pnpm
dev`**: `/admin/societies` (and, for the same reason, `/admin/societies/[id]`) had no `auth()` call
of their own, unlike `admin/page.tsx` and `admin/users/page.tsx`, which both independently check the
session (proxy.ts's own matcher is documented as optimistic-only, per `AGENTS.md`). Consequence
beyond the consistency gap: with no `cookies()`/`auth()` call anywhere in the page, Next.js's static
analysis had been silently prerendering `/admin/societies` as a **static** route at `pnpm build`
time (`○` in the build's route table, confirmed by re-reading it after the fact) — so every visitor
was served whatever society list existed *at the moment of the last build*, not a live query. Caught
live on stage: reseeded a second society, restarted, and the deployed `/admin/societies` still
showed only the first one, while `/admin` (Portfolio, which does call `auth()`) correctly showed
both. `next dev` never exposes this class of bug (dev always re-renders), which is exactly why
`pnpm build` is in this repo's own required validation set for structural changes, not just `tsc`/
`lint` — worth remembering the next time a page reads live data but has no reason to call `auth()`
on its own. Fixed by adding the same `auth()` + role check both pages' siblings already had; this
forces per-request dynamic rendering as a side effect (confirmed: the route table now shows `ƒ` for
`/admin/societies`), with no separate `export const dynamic` needed.

## Theme system: Light/Dark/Slate wired in (2026-08-14) — user-caught gap, closed same day

**The approved theme system (`docs/product/05a-theme-system.md`) had been designed since the
branding phase but never actually implemented** — `globals.css` had carried a one-line placeholder
since MS-01 ("gets wired in properly once real screens start landing, starting MS-02"). Real MS-02
screens landed, but the theme system itself stayed unbuilt until the user asked directly: "where is
the theme switcher, that's missing." Closed in the same session as a real gap, not a cosmetic
add-on — matching the doc's own explicit intent, not a new design decision.

**What's implemented**: the full palette (content + chrome tokens for Light/Dark/Slate, `globals.css`)
and the switcher itself. **Deliberately not yet adopted**, and said so in `globals.css`'s own
comment rather than silently: the type scale, space steps, elevation, and the `.roomy` density
modifier (§3.3/3.4/3.6) — existing pages still use Tailwind's default scale for those. A full
component-library build-out (buttons/chips/tables/etc., §3.7) is a bigger lift than a switcher needs
and stays open for whenever a screen actually requires one of those components.

**Persistence matches §3.2b exactly, including the part that's easy to get wrong**: "the choice
belongs to the account, not the browser." `AdminUser.themePreference` / `Profile.themePreference`
(new nullable `Theme` enum column on both, migration `20260814043557_add_theme_preference`) —
**not** the JWT session, and not `localStorage` for logged-in surfaces. The reason is the exact
staleness bug already documented for `portalAuthority` in this file's MS-02 section: a JWT field
written once at login would drift the moment the switcher persists a new choice. `src/lib/
resolve-theme.ts`'s `resolveTheme()` reads the DB fresh every request instead (wrapped in React's
`cache()` so the root layout and `AdminNav`/the portal header share one lookup per request, not
three). `src/app/layout.tsx` stamps `data-theme` server-side before first paint — no flash, no
client bootstrap script needed, unlike the archived app's `localStorage`-only approach (still the
right fallback for a genuinely logged-out surface, but every surface that exists today is
authenticated). Per **`prefers-color-scheme` is explicitly absent** — the doc calls this out as a
product rule, not an implementation detail ("a committee member who picked Light in the morning
gets handed Dark at sunset... which is exactly what the rule forbids"), so there is no media query
anywhere in `globals.css`, deliberately.

**`src/components/theme-switcher.tsx`** — three `lucide-react` icons (Sun/Contrast/Moon) in a
`role="radiogroup"`, wired into `AdminNav` and the portal page header (both rebuilt as dark chrome
bars per §3.2b, previously a plain text nav with no background at all). On click: applies
`data-theme` to `<html>` immediately (no wait for the round trip), calls the new `setThemePreference`
Server Action (`src/app/theme-actions.ts`, writes to whichever table minted the session — the same
`AdminUser`/`Profile` split every other action in this codebase respects), then `router.refresh()`
to re-sync the SSR-resolved value from the DB.

**One real bug found by the user's own screenshot, not by this session's own (headless, so
visually blind) Playwright checks**: `AdminNav` and the portal header hardcoded
`<BrandMark variant="dark">`, correct for Slate/Dark (dark chrome, needs light wordmark text) but
silently wrong for Light — Light's chrome is white, so the light-text wordmark variant rendered as
barely-visible light-gray-on-white, exactly what the user's screenshot showed. All of this session's
own automated checks passed regardless, because they asserted `data-theme` attributes and computed
background colors, never wordmark legibility. Fixed by deriving the variant from the actual resolved
theme (`variant={theme === "light" ? "light" : "dark"}`) instead of hardcoding it, in both places.
**Worth remembering**: an automated check that the right CSS variable is set is not the same claim
as "this is legible" — the two only diverged here because a two-asset variant swap (wordmark
light/dark SVGs) was a manual `variant="dark"` prop, not itself driven by the same theme state the
rest of the component already read correctly.

**Retrofit scope**: every page built so far (`login`, `admin` Portfolio/Societies/Users, `portal`)
had its hardcoded Tailwind grays/emeralds/reds replaced with the token set — confirmed by grepping
the whole `src/app`/`src/components` tree for `text-black`/`bg-white`/`emerald-`/`red-`/`amber-`
afterward and finding zero matches. A `.btn-primary` utility class was added to `globals.css` for
the handful of primary-action buttons, since inline `style` props can't express `:hover` — everything
else uses Tailwind's arbitrary-value syntax (`bg-[var(--surface)]`) directly, which does support
`hover:`/`focus:` variants natively.

**Verified end to end via a browser** (Playwright/system Chrome): defaults to Slate on first visit
for a never-chosen account; clicking Dark applies `data-theme` instantly and the computed body
background actually changes color (not just the attribute); Light/Dark both persist across a reload
(server-rendered, confirmed no flash by checking the attribute is present in the initial HTML, not
patched in after hydration); the theme carries across navigation to a different admin route;
choosing Slate explicitly renders identically to never having chosen (no attribute either way); a
second, independent portal account defaults to Slate on its own first visit and can choose Dark
without affecting the admin account's separately-stored Slate choice — the account-not-browser
requirement, actually exercised across two real accounts, not just asserted. Zero console errors,
zero page errors. `tsc`/`lint`/`build`/`vitest` all clean; the route table shows every page as `ƒ`
(dynamic) now except `/icon.svg`, since the root layout's `resolveTheme()` call forces the whole
tree dynamic — a stricter default than the per-page `auth()` calls alone provided, and a nice side
effect for the exact class of static-rendering bug found and fixed earlier this session.

## Mobile responsive fix, two rounds (2026-08-14) — user-caught, twice, in the same session

**Round 1: real overflow bug, `flex-wrap` fix.** The user sent 3 mobile-viewport screenshots
("In mobile its looking like this.") showing `AdminNav` and several list-row layouts clipping
content on narrow viewports — the theme switcher pushed off-screen entirely, nav links and row
content cut off. Root cause: every `flex items-center justify-between` header/row layout added
during the theme-system and FEAT-085/086 work had no `flex-wrap`, so content overflowed the
viewport instead of reflowing. Fixed across all 6 affected files (`admin-nav.tsx`,
`admin/users/admin-row.tsx`, `admin/page.tsx`, `admin/societies/page.tsx`,
`admin/societies/[id]/page.tsx`, `portal/page.tsx`) by adding `flex-wrap` +
`gap-x-*`/`gap-y-*` (replacing single `gap-*`) so items reflow onto new lines instead of
clipping. `tsc`/`lint`/`build`/`vitest` clean; Playwright-verified at 390px (iPhone-width)
viewport across `/admin`, `/admin/societies`, `/admin/societies/[id]`, `/admin/users` — zero
horizontal overflow, zero page errors, no desktop regression at 1280px.

**Round 2: the fix itself was a real regression, caught immediately by the user, not by any
automated check.** Screenshotting the "fixed" `/admin/users` page and sending it back, the user
correctly identified that `flex-wrap` alone was the wrong fix — it stopped clipping but grew
`AdminNav` into 2–3 stacked rows on mobile (brand mark, then nav links, then the theme switcher,
each wrapping separately), which (a) doesn't match the design system's actual intent
(`05a-theme-system.md` §3.7 lists "sidebar nav with counts" as the real target component —
`AdminNav`'s own comment already documented it as "minimal, not the full shell," a placeholder
top bar, not the designed nav) and (b) pushed page content — specifically the "New admin" form on
`/admin/users` — below the fold, requiring a scroll that wasn't there on desktop. A wrap-based fix
that avoids clipping but silently regresses on vertical space is a real defect, not just an
aesthetic complaint — this is exactly the kind of gap only a real screenshot catches, since my own
automated checks only asserted "no horizontal overflow," never total header height or scroll
position. **Fixed by replacing wrap with a proper mobile collapse**, following the archived app's
already-proven pattern (`archive/src/components/shell/Sidebar.tsx` — a compact bar with a
"Menu"/"Close" toggle below `md`, an off-canvas panel above it) rather than reinventing one.
`admin-nav.tsx` split into a thin server shell (`resolveTheme()` lookup only) and a new client
component, `admin-nav-client.tsx` (nav links + `ThemeSwitcher`, `useState`-driven open/closed):
below `sm`, the header collapses to brand mark + a "Menu" toggle in one compact row, with links and
the switcher hidden behind it until tapped, appearing as a dropdown panel below the bar rather than
pushing it; at `sm` and above, everything renders inline as before, matching desktop exactly. The
simpler 2-item `portal/page.tsx` header (brand mark + switcher only, no nav links) was left on the
Round-1 `flex-wrap` fix — verified it never actually wraps at 390px since two items comfortably fit
one row, so the collapse treatment wasn't needed there.

**Re-verified end to end** (Playwright/system Chrome, 390px viewport): `/admin` and `/admin/users`
both render as a single compact header row by default; tapping "Menu" reveals nav links + theme
switcher in a dropdown, tapping again (or a link) closes it; the "New admin" form on `/admin/users`
is now fully visible with zero scrolling; `/admin/societies/[id]` and `/portal` (logged in as a
real seeded portal account, `bearer@settlement-nexus.test`) both render correctly at the same
width. Zero console errors, zero page errors, across every page checked. `tsc`/`lint`/`build`/
`vitest` all clean; route table unchanged (`AdminNav`'s client-component split doesn't affect which
routes render statically vs dynamically — that's still governed by each page's own `auth()`/
`resolveTheme()` calls). **Worth remembering**: a fix that resolves the literal bug report
(clipping) can still be visually and functionally wrong in a way no automated assertion catches —
the user's second screenshot round was the only thing that caught the pushed-down-form regression,
consistent with the pattern already recorded above for the hardcoded-`BrandMark`-variant bug this
same session.

**A third, smaller user-caught bug in the same round**: a screenshot flagged "uneven width of
cards" on `/admin/users` — `new-admin-form.tsx` carried its own `max-w-md`, nested inside the
page's already-constraining `max-w-xl` wrapper, while its sibling admin-list `<ul>` had no width
cap of its own and filled the full `max-w-xl` — the two cards rendered at visibly different widths.
Fixed by dropping the form's redundant `max-w-md` (`d2c711a`); both other form/card pairs in the
app (`societies/new`'s standalone form, and the society-detail page's list+form sharing one
container) were checked and don't have the same double-constraint. Verified both locally and on
stage: both cards measure identically (310px at 390px viewport, 576px at 1280px).

## Missing sign-out control (2026-08-14) — user-caught, a real rebuild gap

**There was no way to sign out anywhere in the product.** `src/lib/auth.ts` has exported NextAuth's
`signOut` since MS-01, but nothing ever called it — no button, no menu item, on either `AdminNav` or
the portal header. The design docs do specify sign-out behavior (`05-field.md`'s "Sign out" row:
refused while unsynced work exists, purges cached data), and the archived pre-blueprint app had a
working "Sign out" button (`archive/src/components/shell/Sidebar.tsx`) — this was a real gap
introduced by the greenfield rebuild never carrying that control forward into the new chrome, not a
missing design decision or an intentional scope cut.

Fixed with `src/app/logout-actions.ts` (`logoutAction`, a Server Action calling `signOut({
redirectTo: "/login" })`, mirroring `login/actions.ts`'s own Server-Action pattern) and a shared
`src/components/sign-out-button.tsx` (a plain `<form action={logoutAction}>`), wired into both
`admin-nav-client.tsx` (desktop inline row and the mobile collapsed-menu panel) and `portal/page.tsx`'s
header. **Field-specific sign-out rules from `05-field.md`** (refuse while unsynced work exists,
purge local cache) are SUR-02's own concern, not SUR-01/portal's — out of scope here since the field
surface itself isn't built yet.

**Verified end to end via Playwright** (6/6 checks): admin desktop and mobile (behind the "Menu"
toggle), and portal, all correctly end the session — confirmed not just by landing on `/login`, but
by re-requesting the now-signed-out route (`/admin`, `/portal`) and getting redirected back to
`/login`, proving the session was actually destroyed server-side, not just the tab navigated away.
`tsc`/`lint`/`build`/`vitest` all clean, route table unchanged.

## MS-03 done (2026-08-14) — lead to confirmed survey, the deal's first real vertical slice

**All 4 features built** (`docs/backlog.yaml` MS-03 status flipped to `done`): FEAT-001 (log a new
lead), FEAT-002 (demo proposal, 3-outcome decision), FEAT-006 (whole-society lighting inventory by
area), FEAT-007 (demo-circuit selection & CON-16 eligibility checklist). New `AdminPermission`
values `manage_pipeline` (CAP-15, PER-07 sales) and `manage_survey` (CAP-16, PER-04 field survey)
gate this area, kept as two separate permissions rather than one broader flag — a real deployment
has different staff for sales vs. field work, and PER-01 (ops) is expected to hold both, which
becomes the technical proxy for "PER-01 specifically" wherever an AC calls for it (see below).

**New schema, MS-03 scope only** (`09-architecture.md` §5.2's "representative, not exhaustive"
convention, same as MS-01's Circuit/CircuitState): `Pipeline` (one per `(societyId, serviceLine)` —
CON-24's `@@unique` is the structural guarantee, not just an app check), `SiteSurvey` (one per
Pipeline, the umbrella FEAT-006/007 data attaches to — CAP-16's full scope, governance profile,
pump-room audit, logbook, is explicitly not built here), `LightingInventoryArea`. `Circuit` gained
`siteSurveyId` and the light-count-exception fields.

**The "PER-01 specifically" technical-proxy decision** (Research Gate item — several ACs,
FEAT-007-AC-4 among them, require an actor distinct from both PER-04 and PER-07, and the permission
model has no third marker for it): resolved by requiring the actor to hold **both** `manage_survey`
and `manage_pipeline`, on the reasoning that a real PER-01 account holds every back-office
permission. Applied consistently at every point this gap recurs across this batch (FEAT-007's
light-count exception approval, FEAT-011's load-validation override, every gate-pass approval) —
recorded here once rather than re-derived at each site.

**FEAT-039/040 followed in dependency order, closing a gap FEAT-085's own comment had flagged**:
`Engagement` (one row per `(societyId, serviceLine)`, `EngagementStatus active | inactive`) is the
entity the MS-02 session's `societies/actions.ts` comment was explicitly waiting on
(FEAT-085-AC-5's per-service-line independent state) — `enrollServiceLine()` and a "Service lines"
panel on the society detail page are the first things to use it. FEAT-040 added `Circuit.location`
and `workingHoursEffectiveAt` (a working-hours edit is metadata only, per CON-10 — recorded with an
effective date, never triggers a rescale on its own) plus a dedicated
`/admin/societies/[id]/circuits` registry screen, editing gated to the PER-01 proxy above
(FEAT-040-AC-4: PER-04 reads, doesn't edit).

## MS-04 (partial, 2026-08-14) — circuit commissioning: meter install through benchmark, FEAT-041 still open

**6 of MS-04's 7 features built; `docs/backlog.yaml` MS-04 status deliberately left `proposed`, not
flipped to `done`** — same "don't overstate an incomplete milestone" discipline as MS-02's own
partial entry above. FEAT-041 (light-count-triggered baseline rescale, INV-07) depends on FEAT-014
and wasn't attempted this batch; all three of MS-04's own exit criteria (circuit registry with a
load-validated meter; a gate pass resolving via explicit approval or the 30-minute provisional
timeout with the job runner live; baseline/post-install windows completing to a benchmark inside
CON-20's 60-80% band) are met by the 6 built features, but the milestone's `features:` list isn't
fully done, so the status field says so honestly.

**New infrastructure: ADR-003's Postgres-backed job queue, the first piece of infrastructure this
build has needed with no precedent** (per `09-architecture.md`'s own risk register, RISK-04). A
`Job` table (`type`, `runAt`, `status`, `attempts`, `payload`) plus `scripts/job-worker.ts`, a
standalone long-polling process (`pnpm worker`, 15s poll interval) — not a request-handler-driven
mechanism, since these jobs are time-driven. The one job type implemented, `gatepass_sweep`
(ADR-006), flips any `submitted` `GatePass` older than 30 minutes to `provisional` and
**self-reschedules** on every run (a recurring job re-inserting its own next `Job` row, since this
queue has no separate cron primitive) — chosen over a fixed interval loop inside the worker itself
so the schedule stays inspectable/adjustable via the same `Job` table every other job type will use.
**Genuinely runtime-verified, not just code-reviewed**: ran `pnpm worker` against the real local
Postgres, confirmed via direct `psql` query that it seeded its first sweep job, processed it
(`status: done`), and re-queued the next one — the exact self-perpetuating behavior the design
depends on, not assumed from reading the code.

**`GatePass` (CON-18)**: `kind` is a real enum (`demo_install`, `demo_install_completion`) rather
than a free string even with two values today — FEAT-011's install pass and FEAT-013's completion
pass are two instances of the same cross-cutting component (`09-architecture.md` §5), sharing one
`submitGatePass`/`approveGatePass`/`rejectGatePass` action set parameterized by `kind`, each gated
to the circuit state it belongs after. Approval is gated to the PER-01 proxy (both permissions);
submission (PER-04, `manage_survey` alone) is what actually unblocks the next step per ADR-006 —
**backend approval is never the blocking event**, matching the architecture doc's own reasoning for
why the provisional-release sweep exists at all. **Deliberate, documented gap**: gate-pass photo
capture is a plain URL field, not a wired upload widget — this greenfield `src/` has no
file-storage infrastructure at all yet (the archived app's S3 presigned-PUT pipeline, see
Architecture Decisions below, was never ported), so there was nothing to reuse. Same class of
honestly-left-open gap as the 5 still-unbuilt document upload types noted further down this file;
a real upload widget is follow-up work, not silently stubbed as done.

**FEAT-011 load validation (CON-17)**: `submitLoadValidation` computes the discrepancy between the
meter's displayed load and (light count × wattage) and only writes `state: meter_installed` inside
±10% — outside it, the delta and inputs are still persisted (so a subsequent override has something
real to record against) but the state doesn't advance, and the exact percentage is returned to the
UI (FEAT-011-AC-3's "exact delta shown," not a generic failure). `overrideLoadValidation` is the
PER-01-proxy path (FEAT-011-AC-5): it writes `loadValidationOverrideById`/`Reason` alongside the
state transition, so an overridden circuit is visibly distinguishable from one that passed normally
going forward, not silently indistinguishable.

**FEAT-012/014's monitoring windows are one shared mechanism** (`src/lib/monitoring-window.ts` +
`monitoring-actions.ts`), not two parallel implementations — FEAT-014's own spec says it "mirrors
FEAT-012's mechanism" exactly, so duplicating it would have been the wrong call. **Deliberately
smaller than MS-07's future full CSV/vendor-API reading ingest**: PER-04 records one reading per
calendar day directly against the circuit being commissioned (`CommissioningReading`, distinct from
whatever `MeterReading` MS-07 eventually builds for production billing ingest) — a real, separate,
intentionally minimal mechanism scoped to commissioning, not a stand-in for the eventual pipeline.
**A missing day is deliberately not a third status value** — it's the absence of a row for that
date, distinguished from an actively-flagged `anomaly` row by presence rather than an enum value
(FEAT-012-AC-5), and naturally doesn't force a window restart on its own (only an anomaly does, and
only once PER-04 explicitly records a fix — FEAT-012-AC-3's "resets... starting the next midnight"
is implemented literally: the fix action computes tomorrow's midnight and moves
`Circuit.pre/postInstallWindowStartAt` forward to it, so evaluation is always just "valid readings
on/after `windowStartAt`," with no separate counter to keep in sync). The window-start dates
themselves are set at the moments CON-19/CON-10 say the pivot day should be excluded: pre-install
starts the day after `meterInstalledAt` (set inside FEAT-011's own actions, not a separate step);
post-install starts the day after `lightReplacementDate` (FEAT-013-AC-5 — only the *last* light's
replacement day is the excluded pivot, satisfied for free since only one date is ever recorded).
Completion computes the average of the chronologically first 5 valid readings and, for the
post-install window, the CON-10 savings percentage against the stored `preInstallBaseline` — inside
CON-20's 60-80% band, `benchmarkSavingsPct` is written and the circuit reaches `benchmark_confirmed`
(FEAT-014-AC-1); outside it, the circuit moves to `benchmark_review` and no benchmark is written,
routing to FEAT-015 (not built) rather than being silently accepted (FEAT-014-AC-5). **FEAT-014-AC-4's
"benchmark-writing is a system computation, not a manual entry"** is satisfied structurally, not by
a runtime check — there is deliberately no action anywhere in this codebase that accepts
`benchmarkSavingsPct` as user input.

**FEAT-013** ties the two windows together: `recordLightReplacement` refuses to run
(FEAT-013-AC-3's departure-gating rule) unless a `demo_install_completion` gate pass has already
been *submitted* for the circuit — submission, not approval, is the gate, consistent with
ADR-006's reasoning throughout this milestone.

**Six new `CircuitState` values added** to the MS-01-era provisional enum (`meter_installed`,
`pre_install_monitoring`, `post_install_pending`, `post_install_monitoring`, `benchmark_review`,
plus renaming the placeholder `benchmarking` out entirely in favor of the two `*_monitoring` states
that actually distinguish pre- from post-install) — safe as a destructive enum migration only
because zero `Circuit` rows existed yet in any environment this touches; would need a real data
migration path if attempted after commissioning data exists.

**Validated this batch**: `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm build`, and `pnpm test`
(existing 8 Vitest cases, unaffected) all clean after every migration in this batch. **Not yet
browser-verified** — this batch was built back-to-back per the user's explicit instruction ("complete
next 10 in a row, after that we will test everything thoroughly"), deferring the interactive
end-to-end pass (the pattern every prior milestone in this file used) to a dedicated follow-up
session rather than interleaving it here. The job-worker's self-scheduling behavior is the one piece
independently confirmed live against Postgres (see above); the full commissioning flow (eligible →
meter-installed → gate pass → pre-install window → light replacement → completion gate pass →
post-install window → benchmark) has not been driven end to end yet and is the natural starting
point for that follow-up pass.

## Commissioning monitoring: sheet upload, a status dashboard, and the deferred E2E pass finally run (2026-08-14)

**The user asked directly for three things, all scoped to the commissioning flow just built**: finish
the demo-installation monitoring flow, a daily status view of each meter's variation against its
benchmark, and a sheet upload for manual readings. Asked one clarifying question before building —
whether "sheet upload" meant extending the commissioning-scoped mechanism just built or pulling
FEAT-043/MS-07's full CSV+Gemini production ingest pipeline forward out of milestone order (it
depends on MS-05/MS-06, neither built) — user confirmed **commissioning-scoped**, so this stayed
additive to FEAT-012/014 rather than a new milestone jump.

**Sheet upload**: `src/lib/monitoring-window.ts`'s `parseCommissioningCsv()` — a deliberately simple
comma-separated parser (no quoted-field support; the only content is a date and a number), sorted
chronologically regardless of file order since the row-level rules below are order-sensitive.
`uploadCommissioningReadingsCsv()` (`monitoring-actions.ts`) applies each row through the exact same
per-day rules a manual entry uses — refactored into a shared `applyCommissioningReading()` helper so
the two entry points (one form field vs. a whole sheet) can't drift apart. **Stops at the first
failing row rather than skipping past it** (an open anomaly gate, a window already complete, a bad
value) and reports how many rows actually landed — a partial, honestly-reported result beats
silently reordering or dropping rows PER-04 would then have to reconcile by hand. Explicitly **not**
FEAT-043's CON-30 pipeline: no raw-file retention, no Gemini normalization — a plain client-side
`file.text()` read, sent straight to the server action, since there's no file-storage
infrastructure in this `src/` at all yet (see MS-04's own gate-pass-photo gap above, same class of
honestly-scoped-down decision).

**Daily status dashboard** (`/admin/monitoring`, nav-gated to `manage_survey`): every circuit
currently mid-window, across every society, in one place — the bird's-eye view drilling into one
circuit at a time never gave. Two new pure helpers in `monitoring-window.ts` compute a live,
dashboard-only signal that's never written to the DB: `latestVarianceFromAveragePct()` (pre-install
— how far today's reading sits from the running average, a stability check before there's a
benchmark to compare against) and, combined with `averageOfValid()`, a **projected savings
percentage** for post-install windows (today's average vs. the stored `preInstallBaseline`) — so ops
can watch the number trend toward or away from CON-20's 60-80% band before the 5th day actually
lands, not just find out on completion day. A third "Recently resolved" section lists
`benchmark_confirmed`/`benchmark_review` circuits with their final percentage, for a complete
picture in one screen.

**The deferred end-to-end pass finally ran, and found one real bug** (Playwright/system Chrome, the
established pattern this repo has used since the archived app): the long-running local dev server
process had a **stale generated Prisma Client** — it predated the last few schema migrations in this
session's own MS-04 batch, so every `db.circuit.findMany`/`findUnique` call including relations added
this session (`gatePasses`, `commissioningReadings`) threw `PrismaClientValidationError: Unknown
field`. `pnpm prisma generate` alone doesn't help a process that's already loaded the old client into
memory — the dev server itself has to restart. **Worth remembering**: after any `prisma migrate dev`
that changes the schema mid-session, restart whatever `next dev` process is actually serving
requests, don't just re-run `generate` and assume a long-lived process picks it up. Once restarted,
the full flow was walked for real, not assumed: a lead's site survey → lighting inventory → circuit
candidate (eligible, 60 lights) → load validation (1100W meter reading against a 1080W theoretical
load, 1.85% — within CON-17's ±10%) → install gate pass submitted → pre-install window backdated via
`psql` to simulate elapsed days (Playwright can't fast-forward real calendar time) → **2 valid days,
1 anomaly flagged, the fix-and-restart action correctly zeroed the count and excluded the pre-anomaly
readings** → the remaining 5 valid days supplied via a real CSV upload through the browser's file
input → window completed with `preInstallBaseline = 1078` (exact average, confirmed via direct
`psql` query, not just UI text) → completion gate pass → light replacement recorded (the departure
gate genuinely blocks this step without a submitted completion gate pass — confirmed by the section
only appearing once the gate pass existed) → post-install window (5 valid days via the manual
single-day form, exercising the other entry path) → **`benchmarkSavingsPct = 70.32%` computed and
confirmed inside CON-20's band**, matching the hand-calculated value exactly. A second circuit was
walked partway (2 pre-install days, one deliberately left mid-window) specifically to verify the
dashboard's **active-window** rows, not just its empty and resolved states — confirmed showing "Day 2
of 5" and the correct `+3.1%` live variance figure. Zero console errors, zero page errors, across
every step. All Playwright-created circuits/readings/gate passes and the one lighting-inventory-area
were deleted via `psql` afterward — the pipeline/society/survey they were built against pre-existed
this session's testing and was left alone, same "don't touch what you didn't create" discipline as
every prior verification pass in this file.

**`docs/backlog.yaml` unchanged this round** — this was additive UI/UX on top of already-built
FEAT-012/014, not a new tracked feature or milestone shift.

## Deployed to `stage.firsthing.earth` (2026-08-14) — MS-03, MS-04 (partial), commissioning monitoring, and ADR-003's worker live for the first time

**What went out**: everything built this session — MS-03 (lead-to-survey), MS-04's partial slice
(circuit registry through benchmark confirmation, FEAT-041 still open), and the commissioning
monitoring follow-on (CSV sheet upload, the `/admin/monitoring` dashboard). Same rsync-based deploy
convention as every prior deploy in this file (origin is a public third-party repo — nothing gets
pushed there; code reaches `zenovaa` via `rsync -az --delete`, excluding `.git`/`node_modules`/
`.next`/`.env*`/`archive`). All 6 pending migrations
(`20260814072148_add_pipeline_survey` through `20260814074730_add_commissioning_monitoring_windows`)
applied cleanly against `firsthing_blueprint` via `prisma migrate deploy` — the same database MS-01
created, still correctly separate from the old archived app's `firsthing_prod` on the same box.
`pnpm install --frozen-lockfile` reported "Already up to date" (no new dependencies this session).
`pnpm build` succeeded, all 13 routes built including the new `/admin/monitoring`. No `.env.local`
changes needed — `AUTH_URL`/`AUTH_TRUST_HOST` were already set correctly from the MS-01 deploy.

**ADR-003's background job runner is now live infrastructure, not just local-verified code** —
started as its own pm2 process, `firsthing-job-worker` (`pm2 start "pnpm worker" --name
firsthing-job-worker --cwd /zenovaa/code/firsthing-dashboard`, saved via `pm2 save` alongside the
existing `firsthing-dashboard` process). Confirmed genuinely running, not just started: its own
stdout log showed `job.worker_started` then `job.gatepass_sweep_seeded` within half a second of
boot, and a direct `psql` query against `firsthing_blueprint` moments later showed the seeded
`gatepass_sweep` job already flipped to `status: done` with a fresh `pending` one rescheduled 5
minutes out — the same self-rescheduling behavior already verified locally, now proven against the
real staging database and a real pm2-managed process, not a dev-only script run.

**Verified end to end, logged in over the public HTTPS path** (Playwright/system Chrome against
`https://stage.firsthing.earth`, not a bypassing curl): `yogesh@firsthing.earth` login succeeds,
redirects to `/admin`, and `/admin`, `/admin/pipeline`, `/admin/monitoring`, `/admin/societies` all
return 200 with zero console errors and zero page errors. `pm2 logs firsthing-dashboard` reviewed
specifically for lines *after* this restart (not the pre-existing, already-documented
`[ELIFECYCLE] Command failed` artifact from earlier restarts on this box, harmless and
self-stabilizing per the 2026-08-06 deploy entry above) — clean, only expected `info`-level
auth/theme/pipeline events, no errors or stack traces. `pm2 describe firsthing-dashboard` confirmed
`status: online`, `unstable restarts: 0`.

**`docs/backlog.yaml`/`MEMORY.md` unchanged this round** — this was a deploy of already-recorded
work (MS-03 done, MS-04 still `proposed` pending FEAT-041), not a new decision or milestone shift.

## Missing lead-approval action (2026-08-14) — user-caught on stage, FEAT-001-AC-2 half-built

**A real gap, found by the user testing the live deployment, not by any prior verification pass**:
FEAT-001-AC-2 (a lead logged by PER-01 on PER-07's behalf goes into a `pending-approval` sub-state
and PER-07 is notified) was only ever half-implemented — `Pipeline.authoritative: false` and the
`pipeline.pending_approval_notify` log line both existed, and both the pipeline list and detail
pages correctly *showed* the "Pending approval" banner, but nothing anywhere let the actual sales
owner (PER-07) act on it. A lead logged on someone's behalf was stuck not-authoritative forever —
exactly the state the user hit: a lead they'd had logged for them, now sitting at `survey_pending`
with no way to clear the pending-approval flag. This was a real, silent gap in FEAT-001, not a
misunderstanding of intended scope — MS-03's own "done" status was premature on this one AC.

**Fixed**: `approveLead(pipelineId)` (`src/app/admin/pipeline/actions.ts`) — deliberately gated to
`session.user.id === pipeline.salesOwnerId`, not `manage_pipeline` in general, since this is PER-07's
own approval to give, not a broader permission check (every possible `salesOwnerId` already holds
`manage_pipeline` by construction, since `new-lead-form.tsx`'s owner picker only ever lists such
accounts). `ApproveLeadButton` (`src/app/admin/pipeline/[id]/approve-lead-button.tsx`) follows the
established `useTransition` + plain `onClick` pattern from `exception-approval-button.tsx`, not the
`useActionState`-in-`onClick` anti-pattern already documented as a bug class earlier in this file —
rendered inside the existing pending-approval banner on `/admin/pipeline/[id]`, visible only to the
signed-in sales owner viewing their own pending lead.

**Verified directly against the live stage deployment** (rsync + `pnpm build` + `pm2 restart`, no
schema change needed) — the exact pipeline the user was looking at
(`cmssu1xww0001n4qsrzg69vjt`, logged by `admin@firsthing.earth` for `yogesh@firsthing.earth`,
already at `survey_pending`) was used as the live test case: logged in as the sales owner, banner
and approve control both present, clicked approve, banner cleared with zero console/page errors,
and a direct `psql` check against `firsthing_blueprint` confirmed `authoritative` flipped to `true`.
`tsc`/`lint` clean.

## Design-system build-out + flow-review pass (2026-08-14) — user-caught: "the screens look very childish"

**The user asked for a full review — flow issues and visual quality alike — after testing the live
stage deployment.** Both halves were real. The visual half traces to a specific, documented shortcut:
the theme system was wired in as *palette tokens only*, with `globals.css` itself stating that the
type scale, space steps, elevation, density modifier and the whole §3.7 component library were
"deliberately not yet adopted." Every screen since MS-02 was then built out of raw Tailwind
utilities against that half-adopted system — which is exactly how it ends up reading as unstyled.
This pass closes that gap rather than restyling screen by screen.

**What was actually wrong, visually** — not opinion, mechanically checkable:
- **`.btn-primary` had no padding of its own.** Every button that didn't happen to also carry
  `px-4 py-2` utilities rendered with its label flush against the button's own background. This
  affected ~10 buttons across the circuit/monitoring/society screens — the exact screens the user
  was looking at.
- **No elevation anywhere.** `05a-theme-system.md` §3.4 defines `--e1`/`--e2` and DIR-02 ("Console")
  is explicitly elevation-led; nothing in `src/` had a `box-shadow`. Flat bordered rectangles on a
  flat ground is the single biggest reason the screens read as unfinished.
- **No focus-visible treatment**, no `accent-color` (so every checkbox rendered browser-default
  blue against a green system), no tabular figures for the numeric columns the whole product is
  about, and inputs styled ad hoc — 14 files carried their own copy-pasted
  `style={{borderColor: "var(--field-border)", background: …, color: …}}` object.
- **Placeholder-as-label throughout.** `new-society-form`, `portal-account-form`, the survey forms
  and others used bare placeholders, which vanish the moment a field has a value — a real
  accessibility problem, and one this repo had already fixed once in the archived app.
- **`AdminNav` was a self-described placeholder** ("minimal, not the full shell") — a text top bar,
  where §3.7's actual target component is a sidebar nav.

**What was built**: a real component layer, not per-screen patches. `globals.css` now carries the
full DIR-02 token set (content + chrome for all three themes, radius, elevation, plus `.card`,
`.field`, four button variants, `.chip`, `.tbl`, `.lbl`, `.num`, a global `:focus-visible` ring and
`accent-color`). `src/components/ui.tsx` adds the presentational primitives (`Card`, `CardTitle`,
`PageHeader`, `EmptyState`, `Field`, `ErrorText`, `StatusChip`, `KpiTile`) — deliberately hook-free
so Server and Client Components share them. `src/lib/status-maps.ts` centralises every status →
label + chip-tone pairing. `src/components/app-shell.tsx` + a new `src/app/admin/layout.tsx` replace
the per-page `<AdminNav />` with one sidebar shell (`admin-nav.tsx`/`admin-nav-client.tsx` deleted).
**Every admin/portal/login screen was then swept onto that layer** — the 14 duplicated inline field
styles are gone, tables replaced the flex-row lists on list surfaces, and `/admin` (still MS-01's
"Societies in Postgres: 1" walking-skeleton stub) was rebuilt as a real Portfolio overview: 4 KPI
tiles, recent leads, and a "needs a decision" queue, all real queries with no fabricated figures.

**Four real functional bugs found by reading the flow against `docs/backlog.yaml`, not by
looking at the UI:**
1. **The pending-approval sub-state was purely cosmetic (FEAT-001-AC-2).** `submitProposal` never
   checked `authoritative`, so a lead logged on someone's behalf advanced straight through the
   proposal to `survey_pending` while still awaiting its owner's approval — which is exactly the
   state the user's own stage lead was sitting in. The approve action added earlier this session
   gave PER-07 a way to *clear* the flag; it never made the flag *mean* anything. Now the proposal
   is refused with a named owner until approved, and the proposal form isn't rendered at all.
2. **The lead flow's quick-create had no duplicate-society check.** `/admin/societies/new` has had
   FEAT-085-AC-3's check since MS-02, but `createLead`'s own inline society creation didn't — so the
   lead path could silently create a second society with the same name and location. **This had
   already happened in real data**: two separate "Mahagun Puram / Noida" rows, visible in the
   societies list. Now the same flag-and-confirm flow as the other path.
3. **`Engagement` was never created by the lead flow (FEAT-039-AC-1).** MS-03 built the entity and
   a manual "Enroll service line" control, but logging a lead — which *is* the act of engaging a
   society on a service line — never created one, so the society-detail service-lines panel stayed
   empty for every society that arrived through the pipeline. Now auto-enrolled, logged as
   `society.service_line_enrolled` with `via: "lead"`.
4. **A decided-proposal record vanished from the UI.** The outcome, summary and closed-lost reason
   were written to the DB and then never rendered anywhere once the stage moved on. Now shown as its
   own card. Also fixed: `proposalDecidedAt` was being stamped for the "undecided" outcome, claiming
   a decision that hadn't happened, and `createLead` accepted any string as a service line and any
   unparseable string as a meeting date.

**One real CSS bug found only by screenshotting** (the class the design skill warns about, and the
same class as this file's earlier hardcoded-`BrandMark`-variant finding): the society-detail status
`<select>` rendered full-bleed across the page header. Cause is a cascade-layer collision —
Tailwind v4 puts utilities in a `@layer`, so an unlayered `.field { width: 100% }` beats
`w-auto` regardless of class order. Fixed with an explicit `.field-auto` opt-out declared after
`.field`, not by reordering classes (which would not have worked).

**Verified end to end in a browser** (Playwright/system Chrome — 24 checks across four scripts, all
passing, zero page errors, zero console errors): the full deal spine walked live — duplicate-society
refusal on the lead path *and* the create-anyway confirm, a genuinely new lead creating its
engagement, proposal → `survey_pending`, lighting inventory, a CON-16 candidate reaching `eligible`,
load validation at 1100W against a 1080W theoretical load (1.85%, inside CON-17) advancing to
`meter_installed` and opening the pre-install window; plus all three themes actually repainting
(asserted on computed `background-color`, not just the `data-theme` attribute), zero horizontal
overflow at 390px on every screen including the two deep ones, the users page's save button
correctly disabled until something changes, and the portal still rendering its office-bearer
transfer control. `tsc`/`lint`/`build`/`vitest` (8 cases) all clean. All test data created during
verification (the "Vista Greens" society and its pipeline/survey/circuit/engagement/area rows) was
deleted via `psql` afterward.

**Two test-harness findings worth keeping** — both cost real debugging time here:
`page.click('button[type="submit"]')` now matches the shell's **Sign out** button, since the sidebar
renders before `<main>` in the DOM — a submit-selector that worked for two milestones silently
started logging the test out mid-flow (confirmed from the dev server's own log showing
`logoutAction()` firing on a `POST /admin/pipeline/new`). Use `getByRole("button", { name })`.
Separately, `.lbl` applies `text-transform: uppercase`, and `innerText` returns the *rendered* text
— so an assertion matching a `CardTitle`'s source casing now fails; match case-insensitively.

**Deployed to `stage.firsthing.earth`** — rsync + `pnpm build` + `pm2 restart` (no schema change, so
no migration). Re-verified over the public HTTPS path logged in as a real account: all 5 admin routes
200, the sidebar shell live, zero console/page errors, `status: online` with 0 unstable restarts, and
the `firsthing-job-worker` process still online and untouched.

## MS-04 done (2026-08-14) — FEAT-041's benchmark rescale, and an INV-07 hole FEAT-040 had left open

**`docs/backlog.yaml` MS-04 status flipped from `proposed` to `done`.** The earlier partial entry
above deliberately left it `proposed` because FEAT-041 (light-count change & benchmark rescale) was
the one unbuilt feature of the seven, even though all three of the milestone's own exit criteria
were already met. It's now built, unit-tested, browser-verified, and the milestone is honestly
complete.

**The design decision that makes INV-07 true by construction, not by discipline**: a rescale writes
a new `BenchmarkRescaleEvent` row and **never touches `Circuit.preInstallBaseline`**. The
commissioned baseline stays as commissioned forever; the baseline actually in force on any given
date is *replayed* from the event log (`effectiveBaselineAt()`), exactly ADR-005's
versioned-not-mutated rule. This is what makes FEAT-041-AC-2 ("a circuit that has never had a count
change compares against its original baseline") and AC-5 ("forward-only — an already-invoiced month
is never restated") true for free rather than as separate code paths that could drift. It also
means INV-07's own requirement — that a rescale is a *distinct, timestamped event*, never conflated
with INV-03's judgment-call billing adjustment — is a property of the schema, not of remembering to
log something: `benchmark_rescale_events` carries the old and new counts, both baselines, the
verification note/photo, the effective date, and who recorded it, and there is no other write path
to a rescaled baseline anywhere in the codebase.

**All the arithmetic and every refusal rule live in one pure module**, `src/lib/benchmark-rescale.ts`
(`rescaleBaseline`, `refuseRescale`, `REFUSAL_MESSAGE`, `effectiveBaselineAt`,
`effectiveLightCountAt`) — the same "factor the real decision into a pure function, make the Server
Action a thin shell" convention established at MS-02 for `portal-authority.ts`, and the reason
`12-test-plan.md`'s `unit` level assignment for AC-1/AC-5 is actually satisfiable. **18 new Vitest
cases** (`tests/benchmark-rescale.test.ts`, suite now 26 across 2 files) including CON-10's worked
example asserted exactly (`100 ÷ 50 × 54 = 108`), a deliberate no-rounding assertion
(`1078 ÷ 60 × 64 = 1149.8666…` to 10 places — rounding here would push error straight into a rupee
figure the society is billed on, INV-02), an inclusive effective-date boundary, a rescale backdated
into an already-invoiced month leaving that month's figure alone, and a multi-event replay ordered
by effective date rather than insertion order.

**A real INV-07 hole in already-shipped code, found by building FEAT-041 rather than by testing
it**: `updateCircuitConfiguration` (FEAT-040, MS-03) let `meteredLightCount` be edited freely as
ordinary registry config — which was correct when it was written, since FEAT-041 didn't exist and
neither did the concept of a commissioned baseline being *attached* to a count. Once a circuit has
a `preInstallBaseline`, that same edit silently detaches the baseline from the count that produced
it: no verification, no event, no rescale, and no way to tell afterward that it happened. Closed by
refusing the edit outright once a baseline exists, pointing the operator at the verified path
instead. **Worth remembering as a class**: a field that is safe to edit freely at one lifecycle
stage can become a billing-integrity hazard at a later one, and the guard belongs on the *old* write
path, which nobody is looking at while building the new one.

**`workingHours` is deliberately still freely editable on that same action** — CON-10 is explicit
that a working-hours change is metadata only and never triggers a rescale, so it correctly stays
outside this guard (it stamps `workingHoursEffectiveAt` and routes any resulting off-band month
through CAP-05's normal deviation review instead).

**Verified end to end (Playwright/system Chrome), plus the two gates checked through paths the
client genuinely does not pre-block:**
- Happy path, 8/8 — against a CON-10-exact fixture (50 lights, baseline 100), recording a verified
  change to 54 produced `previous_baseline 100 → rescaled_baseline 108`, effective 2026-09-01, with
  the circuit's `metered_light_count` moving to 54 and `pre_install_baseline` confirmed **still 100**
  by direct `psql` query — the versioned-not-mutated rule proven against real rows, not asserted.
- AC-4 (PER-01 only), 3/3 — a purpose-made PER-04-equivalent admin (`manage_survey` alone) can read
  the rescale history, is not offered the form, and the screen names who can perform it.
- AC-3 (refusal) — the first attempt at this was a **bad test, not a bug**: it force-removed the
  submit button's `disabled` attribute via `page.evaluate` and expected a server refusal. Nothing
  was written, but no `circuit.rescale_refused` log line appeared either, which is what gave it
  away — the action was never invoked at all, so the check proved nothing about the server. Redone
  through a refusal the client deliberately doesn't pre-block (a no-op same-count change): the
  server returned `REFUSAL_MESSAGE["same-count"]`, a string that exists only in the server module,
  and wrote nothing. Combined with the unit test covering the whitespace-note `"unverified"` branch
  of the same `refuseRescale` call, that's the gate genuinely verified. **The general point**: a
  client-side `disabled` bypass is not a server-side test — check for the action's own log line
  before believing one.
- The FEAT-040 hole closure was verified the same way, through the real config-edit form: changing
  the metered count on a commissioned circuit is refused with the "record it as a verified
  light-count change instead" message.

`tsc`/`lint`/`build`/`vitest` all clean. Migration `20260814200551_add_benchmark_rescale_events` is
purely additive (one CREATE TABLE, one index, two FKs) — no destructive enum edit this time, unlike
MS-04's earlier `CircuitState` expansion. All fixtures (`rescale-soc`, `rescale-ckt`, its event row,
and the `per04@test.local` admin) removed via a single `psql` transaction afterward, confirmed by
count query; nothing pre-existing was touched. Backlog validator re-run: **16 errors / 263
warnings**, the same documented/accepted baseline, `Milestones: 8` unchanged.

**Deployed to `stage.firsthing.earth`** — the first deploy since MS-01 that carried a schema change,
so `prisma migrate deploy` ran for real (`pg_dump` backup taken first, to
`/tmp/firsthing_blueprint_pre_feat041_*.sql` on the box). Two things worth carrying forward from it:
- **`DATABASE_URL` lives in `.env` on that server, not `.env.local`** — the backup silently produced
  a 0-byte file on the first attempt because the grep found nothing and `pg_dump` fell through to
  its own defaults (`role "ubuntu" does not exist`). A backup command that "succeeds" into an empty
  file is worse than one that fails loudly; check the file size, not just the exit code.
- **`firsthing-job-worker` was restarted alongside the app, not left running.** It shares the
  generated Prisma client, and a long-lived process holding a stale client is the exact bug this
  session already hit locally. Confirmed the restart didn't break or duplicate ADR-006's
  self-rescheduling chain: the worker correctly did *not* re-seed a sweep (one was already pending),
  and `jobs` shows an unbroken 5-minute cadence straight through the restart.

Verified over the public HTTPS path: all 5 admin routes 200, the circuit registry and circuit detail
both 200 with zero console/page errors — and the detail page's 200 is itself the meaningful check,
since its Prisma query `include`s `rescaleEvents` unconditionally, so a missing table or stale
client would have thrown. `\d benchmark_rescale_events` on the stage DB confirms the table, its
`(circuit_id, effective_date)` index, and both foreign keys. Stage's three circuits are all still
`eligible` with no baseline, so the rescale section correctly does not render there — the section is
gated on a commissioned baseline existing, which is also exactly when the light count stops being
free-form config.

## Stale sessions: authority now resolved from the row, not the token (2026-08-14) — user-caught crash

**Found by the user hitting a raw `PrismaClientKnownRequestError` in the browser**: a
`commissioning_readings_recorded_by_id_fkey` foreign-key violation on an ordinary reading entry.
The proximate cause was mine — FEAT-041's AC-4 test needed a PER-04-equivalent account, and my
cleanup deleted that `AdminUser` row while the user's browser was still signed in as it. But the
crash exposed something bigger than the fixture: **every authorization gate in this codebase read
the JWT and nothing else**, so an account that no longer existed kept a fully working session until
the token expired, and the first write using `session.user.id` as a foreign key died deep inside
Prisma instead of being refused at the boundary.

**One root cause, three real defects** — the FK crash was only the loudest:
1. A **deleted** admin kept a working session (the reported crash).
2. `/admin/users`' **"Inactive" toggle did not actually revoke access.** `isActive` was checked only
   in `authorize()` at login, so deactivating a signed-in admin did nothing until their token
   expired — the screen offers a control that silently didn't do its job.
3. A **revoked permission** likewise took effect only at next login.

**The fix** (`src/lib/admin-permissions.ts`, `src/lib/portal-viewer.ts`): a `resolveAdmin()` /
`resolvePortalViewer()` pair that reads the `AdminUser`/`Profile` row fresh and returns null if it's
gone, inactive, or no longer holds the authority — wrapped in React's `cache()` so the several
gates that fire in one request share a single lookup. This is Next's own prescribed shape, not an
invention: `node_modules/next/dist/docs/01-app/02-guides/authentication.md` ("Creating a Data
Access Layer") specifies exactly a `cache()`-memoized session verifier invoked from Server Actions,
Route Handlers and pages, with checks "as close as possible to your data source" — and it's the
same DB-fresh-per-request trade `resolveTheme()` already makes. `proxy.ts` is untouched and stays
optimistic-only by design. **The rule going forward: the token proves who signed in; the row proves
what they may do now.** `requireAdmin`/`requireAdminPermission` (31 call sites) now return
DB-sourced permissions, and all 12 admin pages moved from an inline `auth()` + role check to
`requireAdminPage()`, so a deactivated admin also stops *seeing* the admin area rather than merely
being unable to write in it.

**This also closes the `portalAuthority` staleness gap MS-02 recorded and explicitly left open** —
an office-bearer who transferred the designation away could, from that still-live session, transfer
it back, and NFR-13's 90-day portal session lifetime made that window long. The portal page and
`transferOfficeBearer` both resolve the viewer from the `Profile` row now. MS-02's entry called the
right fix "a real architectural decision, not a one-line patch" and deferred it; it's decided here,
because it turned out to be the same decision the admin crash was already forcing.

**A real bug in the first version of this fix, found only in the browser**: sending a stale session
to `/login` produced `ERR_TOO_MANY_REDIRECTS`. `proxy.ts` still sees a perfectly valid JWT, so it
bounced `/login` straight back to the role's home, which re-ran the page check, which redirected to
`/login` again — forever. **A stale session has to be *ended*, not redirected**: pages now send it
to `src/app/api/session-ended/route.ts`, a Route Handler that calls `signOut()` (only handlers and
actions may write cookies — a render pass cannot) and then lands on `/login?reason=session-ended`.
It sits under `/api`, which `proxy.ts`'s matcher deliberately excludes, so it can never be caught
in the loop it exists to break. `tsc`/`lint`/`build` all passed while this loop existed — it is
only observable by actually navigating.

**Verified in a browser against real DB mutations** (9/9, plus an 11-check regression pass over
every swept route and the portal): deactivating an admin mid-session revokes access on the very
next request and genuinely ends the session (no loop); a revoked `manage_admins` stops rendering
the admin-management panel immediately while the session itself keeps working — permission lost,
not access; a deleted admin lands on `/login` instead of a runtime error, with **zero** page errors
and nothing written; and, on the portal, a just-demoted office-bearer can no longer exercise the
authority from their live session, which is the MS-02 gap made literal. All fixtures removed
afterward and the seeded portal authorities restored to `prisma/seed.ts`'s canonical state,
confirmed by query.

**Two test-harness findings worth keeping**: a bcrypt hash passed through a shell `-c` string gets
its `$2b$10$` segments eaten by expansion, silently storing a corrupt hash that presents as
"Invalid email or password" — pass SQL via stdin instead. And filling a login form before React
hydrates discards the values on submit (the controlled-input equivalent of the React 19 form-reset
bug already documented here), which reads as an intermittently dead button; the fix is to assert
the input actually holds the value before clicking, not to add a longer sleep.

## MS-05 done (2026-08-14) — demo report, KYC, offer, agreement, contract: the deal becomes something a society signs

**All 7 features built** (`docs/backlog.yaml` MS-05 → `done`): FEAT-020 (demo savings report),
FEAT-024 (KYC checklist & follow-ups), FEAT-026 (document entry & verification), FEAT-027 (offer
generation), FEAT-028 (accept/counter/reject), FEAT-029 (agreement preparation through execution),
FEAT-062 (contract record & versioned terms). All three exit criteria met and verified live. This
is the milestone where the deal stops being internal: the society sees its own demo report, accepts
its own offer, and a `Contract` exists for MS-06+ to bill against.

**Three decisions were put to the user rather than taken unilaterally**, because each changed the
work materially:
1. **Document storage** — the archived S3 presigned-PUT pipeline was portable (creds and SDK still
   present), but that bucket is **public-read**, and KYC documents (GST certificates, electricity
   bills) plus executed agreements are materially more sensitive than the invoices that policy was
   set for; the key convention also makes URLs fairly guessable, and SPIKE-02 (India DPDP review)
   is still open. Offered private-objects-plus-presigned-GET as the recommendation. **User chose
   public-read, same as the archived app** — recorded here as their explicit call with the residual
   risk stated, not as drift. Mitigation actually taken: the DB stores the **S3 key**, never a URL
   (which is also what `09-architecture.md` §5.2's own `Document` sketch specifies), so flipping the
   bucket to private later is a change to `publicS3Url()` and a read path — not a data migration.
2. **MS-05's first exit criterion contradicted its own feature set** — it requires the society to
   see the demo report in its portal, but FEAT-020-AC-4 defers portal visibility to FEAT-022, which
   is **R1**. As scoped, the milestone could not meet its own exit criterion. User chose to add the
   minimum to R0: a new **FEAT-020-AC-6**, a `draft → shared` state flip, recorded in
   `docs/backlog.yaml` (with a `scope_note`) and `docs/product/03-features.md` per AGENTS.md's
   "scope changes go through the blueprint documents" rule. FEAT-022 is untouched and still owns
   R1's delivery tracking.
3. **The printable agreement** (FEAT-029-AC-1) is a **print-styled HTML route**, not a generated
   PDF — user's choice. It renders straight from the accepted offer, so the paper and the record
   cannot disagree, which matters more here than the file format. `globals.css` gained an
   `@media print` block forcing white/black and dropping the shell chrome, since paper has no theme.

**Schema** (migration `20260814152505_add_ms05_demo_kyc_offer_agreement_contract`, 46 statements,
**purely additive** — no destructive enum edit this time, unlike MS-04's `CircuitState` expansion).
Shapes follow `09-architecture.md` §5.2's own `Offer`/`Contract`/`Document` sketches, extended only
where an AC needed a field the sketch didn't carry. **One deliberate departure, and why**: the
sketch's single `Document` row per type cannot express FEAT-026-AC-5 (the same document arriving
twice by different routes, one verified, the other *retained* rather than discarded), so it is split
into `KycRequirement` (the checklist item, one per pipeline+type) and `KycDocumentFile` (the things
actually received, many per item), with `KycFollowUp` as a row-per-chase rather than an integer
counter — CON-23's lead-health signal is unauditable if it's a bare number. `PipelineStage` grew
`demo_reported`/`offered`/`agreed`, names taken from `04-flows-system-map.md`'s own Pipeline state
table, and only the stages a built feature actually sets — same milestone-by-milestone growth rule
as `CircuitState`.

**Versioned-not-mutated, applied three more times** (ADR-005, the same rule as `BenchmarkRescaleEvent`):
a regenerated demo report is a **new version** and the shared one still stands as what the society
was shown (FEAT-020-AC-5); a counter-offer is a **new version** with the issued one retrievable
exactly as issued (FEAT-028-AC-5); and `ContractTermVersion` carries effective-dated terms so an
amendment applies forward only and a prior month stays computed against the version in force at the
time (FEAT-062-AC-5). Nothing in this milestone edits an issued commercial document in place.

**The revenue-share split is party-named everywhere it appears** — `projectedMonthlyFee()`'s
parameter is `societyRevenueSharePct`, and the UI, the printed agreement and the contract record all
read "58% society / 42% FirsThing" rather than a bare percentage. This project has now shipped that
exact inversion **twice** (nine places in a mockup deck; the Phase 9 `TC-048-1` unit test), and both
times the number alone looked right. The unit test asserts the party too:
`expect(fee).toBe(10_080); expect(fee).not.toBe(13_920);`.

**32 new Vitest cases** (`tests/demo-report.test.ts`, `tests/offer.test.ts`; suite now **56 across 4
files**) covering CON-11's per-circuit extrapolation (70 kWh × 200/50 = 280, each circuit by its own
factor and never a society-wide average), a no-rounding assertion to 10 places, every named
generation blocker (FEAT-020-AC-3), CON-20's 60–80% bound on a negotiated benchmark, and all of
GATE-04's refusal branches.

**Verified end to end in a browser** (Playwright/system Chrome — 41 checks across 3 scripts, zero
console errors, zero page errors), walking one deal from a confirmed benchmark to an active
contract: report generated at exactly 70.00% with the CON-11 extrapolation and both windows' daily
readings; **the society could not see the draft**, then saw it the moment it was shared; a KYC
document uploaded through a **real presigned PUT to the live bucket**, recorded with its WhatsApp
channel and verified; the electricity bill marked not-applicable with a reason; an offer generated,
priced at **₹28,224/month** (280 kWh × 30 × ₹8 × 42%), issued, and accepted **by the society's own
office-bearer in its own portal**; the agreement prepared, printed/notarized/signed as three
separately-stamped steps, the executed scan uploaded, and the contract activated with a v1 term set
carrying the per-circuit benchmark table. Both S3 objects were then fetched with an **unauthenticated
`curl` — 200** — confirming the presign → PUT → public-read chain works exactly as the archived app's.

**GATE-04 was verified genuinely server-side, not by the control being absent.** MS-05's exit
criterion says acceptance is *refused server-side* for a non-office-bearer, and the obvious test —
"the committee member isn't offered the button" — proves nothing about the server, exactly the trap
FEAT-041's AC-3 fell into earlier this session. Tested instead through a path the client cannot
pre-block: signed in as the office-bearer so the control genuinely rendered, revoked the authority
in Postgres **with the page still open**, then clicked. The server refused with GATE-04's own
message, wrote nothing, and emitted `gate04.binding_act_refused` with `actorRole: "committee"` —
the log line being the proof the action actually ran. This doubles as a live demonstration of the
DB-resolved-authority fix made earlier today.

**Three harness bugs, no app bugs, worth recording since two are recurring shapes**: a page
assertion read before the RSC revalidation landed (the row *was* written — confirmed by the next
check passing and by direct `psql`); `psql -t -A` prints booleans as `t`/`f`, not `true`/`false`,
which broke the same assertion twice; and `integer||integer` is not string concatenation in Postgres
(use `concat()`). None of these were app defects, and each was confirmed against the database rather
than assumed.

**Two test objects now sit in the live S3 bucket** and **cannot be deleted by this app's own
credentials** — the IAM user is deliberately `PutObject`-only, which is correct and was confirmed
by testing back in 2026-08-05. They need manual cleanup (see Current Blockers):
`Documents/Palmwood_Enclave/2026-08/KYC/Palmwood_Enclave_GSTCertificate_2026-08.pdf` and
`Documents/Palmwood_Enclave/2026-08/Agreements/Palmwood_Enclave_Agreement_2026-08.pdf`. All database
fixtures (both societies and everything cascading from them) were removed afterward, confirmed by
count query; nothing pre-existing was touched.

`tsc`/`lint`/`build`/`vitest` all clean; 5 new routes. Backlog validator: **16 errors / 263
warnings**, unchanged documented baseline.

**Deployed to `stage.firsthing.earth` (2026-08-14, commit `f0c54ad`)** — same rsync convention as
every prior deploy. Migration `20260814152505_add_ms05_demo_kyc_offer_agreement_contract` applied
via `prisma migrate deploy`, backed up first to
`/tmp/firsthing_blueprint_pre_ms05_20260814_161816.sql` on the box (41,534 bytes with a real dump
header — the size was checked, per the 0-byte lesson from the FEAT-041 deploy; note also that
`pg_dump` rejects Prisma's `?schema=public` query string, so the URL needs it stripped). Both pm2
processes restarted with `--update-env`, the worker included because it shares the generated Prisma
client. Verified over the public HTTPS path logged in as a real account: all 5 pre-existing admin
routes plus all 4 new MS-05 routes return 200 with **zero console errors and zero page errors** —
and each of those 200s is itself the meaningful check, since every one of them queries a table this
migration created. All 8 new tables confirmed present by direct `psql`. ADR-006's self-rescheduling
chain survived the restart unbroken: the worker correctly did not re-seed (one was already pending)
and the 5-minute cadence runs straight through 16:08 → 16:13 → 16:18 → 16:23. `unstable restarts: 0`
on both processes, dashboard error log empty.

**One real gap found by the deploy, not yet closed — S3 uploads cannot work on stage.** The box has
no `AWS_REGION`/`AWS_S3_BUCKET`/`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` at all, in either `.env`
or `.env.local`; the archived checkout still sitting alongside it (`firsthing-dashboard-newui-
archived-20260814`) doesn't have them either, so the archived app's S3 work was only ever configured
on the local dev machine and this is a pre-existing hole MS-05 is simply the first thing to actually
depend on. Consequence is bounded and not a crash: every page renders and every non-upload action
works, but `getUploadUrl` will throw when it tries to presign with an undefined region, so the two
upload surfaces (a KYC document file, the executed agreement scan) fail on stage. **Deliberately not
fixed unilaterally** — the fix is copying a live IAM credential onto a server, which is the user's
call to make, not a mechanical deploy step. Everything else in MS-05 is exercisable on stage today,
including the out-of-band KYC entry path that exists precisely so a document can be recorded without
a file.

## MS-06 done (2026-08-14) — full installation execution: the crew, the gate, and the day billing starts

**All 5 features built** (`docs/backlog.yaml` MS-06 flipped `proposed` → `done`): FEAT-033
(project setup & batch plan), FEAT-034 (daily batch logging), FEAT-035 (the society's daily review
gate), FEAT-036 (blockers & requirement changes), FEAT-037 (completion certificate & billing
start). All three exit criteria met and verified against real rows, not asserted.

**The two rules that carry money here are pure functions with their own tests**, same convention as
`benchmark-rescale.ts` and `offer.ts`:
- `src/lib/installation-gate.ts` — CON-21's 3-hour rule, counted back from the crew's *stored*
  planned start time rather than an assumed 09:00 day, plus FEAT-037's completion gate.
- `src/lib/billing-start.ts` — CON-22's two off-by-ones, which point in opposite directions and
  each cost real money: billing starts the day *after* signing, and the first month covers the
  *actual remaining days* of that calendar month. All arithmetic is UTC, because every calendar day
  in this schema is stored at UTC midnight and a local `getDate()` would shift a month-boundary
  signature into the wrong month for everyone this product serves.
- `src/lib/onlooker.ts` — who may approve a batch (below).

**41 new Vitest cases** (`tests/installation-gate.test.ts`, `billing-start.test.ts`,
`onlooker.test.ts`; suite now **97 across 7 files**), including SCR-064's own worked example
asserted to the day (sign 20 Aug → billing starts 21 Aug → 11 of 31 days), a signature on the last
day of a month producing a *full* first month rather than a special case, February in a leap year,
and a deliberate no-rounding assertion on the prorated figure.

**Three design decisions worth keeping:**

1. **Batch approval is the named onlooker's act, not GATE-04's.** A binding act (accepting an
   offer, transferring the office-bearer designation) requires office-bearer authority; approving a
   day requires *being named the onlooker*, whichever of the three portal roles that person holds.
   `05-screens/03-society-portal.md` SCR-062 lists the permission as "office-bearer, committee, or
   manager" and FEAT-035-AC-4 says only the named onlooker satisfies the gate — these look
   contradictory and are not, and the reconciliation is now recorded in `03-features.md` and
   `backlog.yaml` rather than left as a silent implementation choice. Getting it wrong in either
   direction has a real cost: requiring office-bearer authority hands a hard daily deadline to the
   person least likely to be on site, and accepting any society account means the gate is satisfied
   by someone who never agreed to watch the work.

2. **A late approval clears the block but never reports as "clear."** CON-21's wording alone does
   not settle what happens when approval lands after the deadline. SCR-062's own "missed" state
   offers "approve now" as the recovery, so a late approval unblocks the day — but
   `evaluateDayGate` returns `late_approved`, not `clear`. If a missed gate silently read as met,
   the once-per-project skip allowance would be the only surviving trace that anything went wrong.
   A dispute, by contrast, blocks regardless of timing: starting the next day on top of contested
   work is exactly what FLOW-07 step 3 exists to prevent.

3. **CON-44/ADR-007's area-claim model is built now, on the easy case, on purpose.** Starting a day
   creates a `FieldVisit` with a participant roster and an advisory `FieldVisitAreaClaim` — verified
   live, not just modelled. Installation is CON-44's *uncontested* case by construction (batches are
   area-scoped at creation, per CON-44's own note on SCR-061), so nothing here can collide. The
   contested path and the submission block are written anyway, because the survey case — which
   genuinely negotiates its partition on site — is the harder client of the same tables and should
   not have to introduce them later. `@@unique([fieldVisitId, areaKey, claimedById])` is per
   *claimant* deliberately: two claims on one area coexist and the area goes contested, which is the
   whole point of an advisory claim that a lock could not express offline.

**A real gap in the blueprint, found by walking the flow rather than by reading it, and closed
through the docs per `AGENTS.md`**: FEAT-035 lets the society dispute a day, and FEAT-037-AC-3
refuses completion while any batch is disputed — but nothing in either feature returned a disputed
batch to a workable state. One dispute made a project **permanently uncompletable**, which is not
what "tomorrow blocked pending resolution" means. Closed with **FEAT-035-AC-6** (new, recorded in
`03-features.md` and `backlog.yaml` with its reasoning): the field team reopens the batch for
rework and the redone work goes back to the society. Deliberately *not* an ops override that marks
the day approved — the society's approval is the only thing CON-21's gate accepts, and an override
would quietly make the gate advisory.

**A count discrepancy has no write path to a billable figure, by construction.**
`InstallationBlocker.discoveredLightCount` records what was found on site and nothing anywhere
applies it: `resolveBlocker` refuses that type outright, `waiveBlocker` refuses it too, and the
screen states the consequence in lights against the contracted count before offering anything.
FLOW-07 step 4's two legitimate paths (a contract amendment, or the contract's own rescale clause —
FEAT-041/INV-07) each write their own audit row. This is the same shape as the FEAT-040 hole closed
at MS-04: the guard belongs on the path nobody is looking at.

**Scope honestly stated**: batch capture and blocker-raising are built on SUR-01 (admin), gated to
`manage_survey`, not on SUR-02 (the field client) — that surface, with ADR-002's IndexedDB offline
outbox, is not built on this branch at all. Same framing as MS-04's commissioning readings. The
`FieldVisit`/claim rows the gate depends on are real either way, so SUR-02 becomes a second client
of the same tables rather than a rewrite.

**Verified end to end in a browser (Playwright/system Chrome), 51/51 checks, zero console errors,
zero page errors** — one project walked start to finish: a plan refused for not reconciling to the
contracted scope (95 vs 100, nothing written), refused again for having no named onlooker, then
published; day 1 started, refused for missing photos, submitted with a real S3 upload, approved by
the society, unblocking day 2; day 2 submitted and then **disputed with photo + location evidence**,
blocking day 3; the once-per-project skip spent on day 3 and a second attempt refused; a count
discrepancy raised, shown with its consequence, and refused closure; day 2 reopened, redone,
approved; and the certificate signed for 20 Aug producing `billing_start_date 2026-08-21`,
`prorated_days 11`, `days_in_month 31` — confirmed by direct `psql`, with the pipeline reaching
`active_billing`.

**Four gates were checked through paths the client genuinely does not pre-block**, following the
rule this repo wrote down at MS-04 (*a client-side `disabled` bypass is not a server-side test*):
the missing-onlooker refusal (the `required` attribute removed so the submit actually reaches the
action); the missing-photo refusal (the client-side pre-check was **deleted** for this reason — the
rule now lives in exactly one place, the server, so it can never be verified only against the
browser); the non-onlooker approval (the authority reassigned in Postgres with the page still open,
so the click reached the action — it refused, wrote nothing, and logged
`installation.batch_review_refused`); and the second gate-skip (the allowance spent behind the open
form, so the submit hit a server that had already used it).

**Three test-harness findings, all costing real debugging time, none of them product bugs:**
- **A fixed sleep after an upload is not a wait.** The first full run failed the batch-submit check
  because the S3 PUT to `ap-south-1` outlasted a 6-second guess; the upload had in fact succeeded.
  Replaced every post-action sleep with a poll on the database's own state, and the upload step with
  a retry — the assertion is still the row, never the click.
- **`.lbl` uppercases and `innerText` returns rendered text** — the same casing trap already recorded
  once in this file caught an assertion again. Match case-insensitively.
- **A `fill()` that lands before hydration is silently discarded** — the certificate date fell back
  to today's default and the proration assertion failed against arithmetic that was actually
  correct. The fix is the same one already used for login: assert the input holds the value before
  acting on it.

**One real accessibility gap fixed rather than worked around**: `Field` has always accepted
`htmlFor`, but almost no caller passed it, so the labels were not programmatically associated with
their controls. That is what made the test selectors fragile in the first place. Every MS-06 form
control now carries a real `id`/`htmlFor` pair.

**Two leftover S3 objects prefixes** from this verification, under
`Documents/Northwood_Grove/2026-08/Installation/` — the app's own IAM user is `PutObject`-only by
design and cannot remove them (see Current Blockers). All database fixtures (`ms06-*` society and
everything cascading from it, plus the two `@ms06.test` profiles and the field visits) were removed
afterward, confirmed by count query: only the 4 pre-existing societies and 4 pre-existing profiles
remain.

`tsc`/`lint`/`build`/`vitest` all clean; 25 routes. Migration
`20260814163021_add_ms06_installation_execution` is additive apart from two new `PipelineStage`
values (`installation`, `active_billing`).

**Deployed to `stage.firsthing.earth` (2026-08-14, commit `67dd14d`)** — backup taken first to
`/tmp/firsthing_blueprint_pre_ms06_20260814_173218.sql` (65,210 bytes, size checked not just the
exit code), migration applied via `prisma migrate deploy`, both pm2 processes restarted with
`--update-env`. Verified over the public HTTPS path logged in as a real account: all 5 pre-existing
admin routes plus all 6 pipeline sub-routes return 200 — including `/installation`, whose 200 is
the meaningful check since it queries nine tables this migration created — with zero console errors
and zero page errors. All 9 tables confirmed present by direct `psql`. ADR-006's self-rescheduling
job chain ran straight through the restart at its usual 5-minute cadence (17:29 → 17:34 → 17:39),
`unstable restarts: 0` on both processes, pm2 error log clean. **Uploads still cannot work on
stage** — the AWS credential gap recorded in Current Blockers now covers batch photos and dispute
evidence too, which is the more visible half of it: an onlooker on stage can approve a day but not
dispute one, since a dispute requires a photo by design.

## Stage credentials: S3 + Gemini copied to `zenovaa`, uploads verified live (2026-08-14)

**The AWS-credential gap the MS-05 deploy found is closed** — the user supplied the keys and chose
to have them copied. `AWS_REGION`, `AWS_S3_BUCKET`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
and `GEMINI_API_KEY` (the last not needed until MS-07's CSV ingest, copied now to save a second
trip) were appended to `/zenovaa/code/firsthing-dashboard/.env.local` by **piping the matching lines
straight from the local `.env.local` into `ssh … 'cat >> …'`** — the values never passed through a
printed command, a transcript, or a tracked file. The previous file was backed up first
(`.env.local.bak-20260814_180954`). Both pm2 processes were restarted with `--update-env`, the
worker included because it shares the generated Prisma client.

**Two things worth carrying forward:**
- **A `grep -oE '^[A-Z_]+='` audit of an env file silently misses `AWS_S3_BUCKET`** — the character
  class has no digits. This is what made an earlier pass conclude the bucket name was absent locally
  when it was sitting in the same file. Use `[A-Z0-9_]+`.
- **A signed request that is *denied* still proves the credentials are real.** The IAM user is
  `PutObject`-only by design, so a `ListObjectsV2` from the box returning `AccessDenied` (rather
  than `InvalidAccessKeyId`/`SignatureDoesNotMatch`) authenticates the identity without writing
  anything to the bucket. Useful whenever credentials need checking on a box and every write leaves
  an object this app cannot delete.

**Verified through the running app, not just from the box.** The write-free probe plus a direct
presign → PUT → public GET confirmed the chain works from `zenovaa`, but that only proves the
*machine* has the credentials — Next.js loads `.env.local` into `process.env` at runtime, so the
only real test is a presign through the app itself. Driven over the public HTTPS path
(Playwright/system Chrome, 6/6, zero console errors, zero page errors): logged in as a real account,
uploaded a KYC document on the live stage pipeline, and the file row landed — the assertion being
the rendered row and then the S3 key read straight out of `firsthing_blueprint`, not the click.
The resulting object fetched **200 with an unauthenticated `curl`**, confirming the public-read
policy end to end from stage. The `KycRequirement`/`KycDocumentFile` rows were deleted afterward
(all three KYC tables back to 0); the two S3 objects can't be, and are listed in Current Blockers.
ADR-006's job chain ran unbroken through the restart at its 5-minute cadence
(17:59 → 18:04 → 18:09 → 18:14 → 18:19), with no duplicate seed and `unstable restarts: 0`.

**Not done, and deliberately not done unilaterally**: rotating `AUTH_SECRET`, which the same
investigation found is shared with the archived app and has been exposed — see Current Blockers.
Rotating it signs every stage session out, so it is the user's call to make, not a mechanical step.

## MS-07 done (2026-08-14/15) — reading ingest: a vendor's export becomes evidence a bill can rest on

**All 5 features built** (`docs/backlog.yaml` MS-07 → `done`): FEAT-043 (meter CSV upload &
AI-assisted normalisation), FEAT-044 (clarify-and-confirm the mapping), FEAT-045 (upload-time
anomaly detection), FEAT-046 (aggregation & missing-day handling), FEAT-047 (raw-file retention &
provenance). Both exit criteria met and verified against real rows, real Gemini calls and real S3
objects. This is the milestone where CON-30's pipeline — the thing the archived app's "Next
Actions" listed as *"fully unbuilt… needs its own design pass"* since 2026-08-05 — actually exists.

**Two decisions were put to the user rather than taken unilaterally:**
1. **Raw vendor files are stored private, under their own `Ingest/` prefix** — user chose "scope the
   policy, store raw files private" over reusing the public-read `Documents/` tree. A meter export
   is a month of a society's consumption at hourly resolution, which is a different sensitivity
   class from the invoices that policy was set for, and FEAT-047-AC-4 says outright that raw files
   are not exposed to a non-internal actor. Reads go through a short-lived presigned GET minted by
   a gated Server Action. **This needs one AWS change the user still has to make** — see Current
   Blockers; until the bucket policy is narrowed the prefix is private by convention only.
2. **The anomaly threshold is ±5%** — typed by the user directly, tighter than any of the three
   options offered, and matching the spec they originally gave for this pipeline. Recorded in
   `03-features.md` FEAT-045 and `backlog.yaml`, per AGENTS.md's "scope changes go through the
   blueprint documents" rule, **with the distinction that makes it safe**: this is a platform
   constant and deliberately *not* CON-01a's per-contract tolerance band. The two answer different
   questions — is this *day's reading* believable, versus does this *month* comply with the
   contracted benchmark — and wiring them together would make a ±10% contract stop flagging
   implausible days while turning every future tuning of a data-quality rule into a commercial
   renegotiation. FEAT-045's own risk line ("threshold tuning is the whole game here") left the
   number open; it now lives in one named constant, `ANOMALY_TOLERANCE_PCT`.

**Where the AI boundary sits, and why it sits there.** `src/lib/gemini.ts` (ported fresh into this
`src/`, not lifted from `archive/`) exposes one function: `inferStructure()` proposes a *mapping* —
delimiter, header row, which column is the date/time/value, the unit, whether the value column is
interval consumption or a cumulative register. It never sees a number that reaches the database.
All the arithmetic is in `src/lib/reading-normalize.ts`, pure and deterministic, so normalisation
replays from the raw file plus the stored mapping alone. Two reasons, both load-bearing: volume (a
circuit-month is ~720 hourly rows, and R0's own scale assumption is 800+ circuits — asking a model
to transcribe that is neither affordable nor checkable), and INV-02, which needs a figure to trace
to something reproducible rather than to a one-off model response. The model is sent a head+tail
sample, not the file. `mappingOverridden` records whether the operator accepted the proposal or
changed it, so a systematically bad inference is visible in the data rather than inferred from
complaints.

**The prompt refuses to guess.** It is told not to choose between DD/MM and MM/DD without evidence
in the sample (a file whose days never exceed 12 is genuinely ambiguous, and it asks), and it is
told explicitly that a cumulative register read as interval consumption is the costliest available
mistake — it produces a monthly total roughly a thousand times too large, and it looks like a
plausible number in a column of plausible numbers. `timeColumn` uses `-1` rather than null for
"none", because a nullable integer is the field most likely to come back as the string `"null"`.

**Three pure modules, 48 new Vitest cases** (suite now **145 across 10 files**, was 97/7):
`reading-normalize.ts` (mapping application, hourly→daily, unit conversion, cumulative
differencing, a ≥95% parse-rate floor before a mapping is accepted), `reading-anomaly.ts` (the four
detectors), `reading-coverage.ts` (CON-12's floor and the monthly figure). Assertions that matter:
1234.5 Wh is 1.2345 kWh to ten places (rounding here lands in a rupee figure — INV-02); a blank
cell is unreadable, never a zero, because zeros are a separately-detected anomaly and manufacturing
one would fabricate evidence of a meter fault; `2026-02-31` is rejected rather than rolled into
March, which `Date.UTC` would do silently; a backwards register step is dropped rather than becoming
negative consumption; and a month at 25 of 31 days averages 40 kWh, not 32 — dividing by the
calendar rather than by the days that reported understates the daily figure by exactly the shape of
the gap.

**Design decisions worth keeping:**
- **The period is the operator's selection, and rows outside it are counted and dropped** (INV-04 /
  CON-25). A vendor export spanning a month boundary is normal; importing the overhang would put
  readings into a month nobody chose, possibly a closed one.
- **The anomaly reference is the median of non-zero days.** A dead meter's run of zeros would
  otherwise drag the reference down until the *working* days started looking like the anomalies.
- **`missing_days` is informational, not blocking.** CON-12's coverage floor is the real gate; a
  second blocking flag over the same fact would just train the operator to dismiss flags.
- **The bytes reach S3 before anything interprets them** (CON-30's dual storage). If normalisation,
  Gemini or the commit falls over, the evidence is already safe.
- **Supersession, not overwrite** (ADR-005): a replaced day keeps `supersededValue`, when, and by
  whom; the replaced *file* stays in the history with a link to what replaced it.

**Two real bugs found by the end-to-end pass, neither by inspection, both fixed:**
1. **A non-ISO date cell carrying its time inline** (`01/07/2026 00:00`, a real second-vendor shape)
   made *every* row of the file unparseable — only the ISO branch extracted a time. Caught because
   the second fixture used a different vendor's shape on purpose. Fixed in `parseTimestamp` with a
   unit test.
2. **A replaced month silently under-reported by exactly the days that had been excluded.** An
   operator excludes a dead-meter day, uploads a corrected file, and the corrected day is still
   suppressed — coverage read 30/31 and the month came out 900 kWh instead of 930. The exclusion
   was a judgment about a number that no longer existed. Now a superseded value clears the
   exclusion and the stale anomaly flag, while the `ReadingAnomaly` row that recorded the decision
   stays, pointing at the superseded file — the decision is auditable, it just no longer suppresses
   a number it was never made about. **The general shape**: a resolution recorded against a value
   has to be re-examined when that value is replaced, and the place that forgets is the write path
   nobody is looking at while building the new one — the same class as the FEAT-040 hole closed at
   MS-04.

**A third defect, in how a refusal reported rather than in the refusal itself**: `getReadingUploadUrl`
*threw* on a failed permission check while every sibling action returns a typed error. The gate was
right and nothing was written, but the browser got a bare 500 — and in a production build Next
replaces a thrown Server Action's message with an opaque digest, so the operator on stage would
have been told nothing at all. Found by revoking the permission mid-session and watching the
refusal arrive as a 500 in the console. Now returns `{ error }` like the rest.

**Also fixed while verifying FEAT-047-AC-3**: presigning is a local signature computation that
contacts S3 for nothing, so signing an object that no longer exists "succeeds" and the operator
gets a link that opens an XML error page. The degraded case was unreachable in practice. A
`HeadObject` now runs before the URL is minted, so an untraceable file is *stated* — the readings
still display and the page says the chain is broken here.

**A prior conclusion corrected**: an earlier probe in this session concluded the app's IAM user
lacks `s3:GetObject`, because a GET of a nonexistent key returned `AccessDenied` rather than
`NoSuchKey`. That is wrong, and it is a documented S3 behaviour worth remembering — S3 returns
`AccessDenied` for a missing key when the caller lacks **`s3:ListBucket`**, which is a different
grant. Verified directly: `HeadObject` on a real raw file succeeds (16,394 bytes), on a missing one
returns 403. So **no second AWS change is needed** — presigned reads work today, and the only
outstanding request is narrowing the bucket policy.

**Verified end to end in a browser (Playwright/system Chrome) across two passes — 42/42 and 27/28,
zero console errors, zero page errors.** The single failing check is `FEAT-047-AC-4`: an
unauthenticated `curl` of a raw file still returns **200**, because the bucket policy is still
bucket-wide public-read. That is the pending AWS change, not a code defect, and the check is
deliberately left asserting the correct end state so it flips to passing the moment the policy is
narrowed. Two genuinely different vendor shapes were driven through the real Gemini API: the
hourly `date,time,consumption/kWh` sample (inferred correctly), and a semicolon-delimited
`Timestamp;Meter;Energy (Wh)` export with a trailing `TOTAL` row — where the model independently
got the delimiter, `DD/MM/YYYY` **from evidence in the sample**, `Wh` rather than kWh, and
`footerRowsToIgnore: 1`. Then: 696 hourly rows → 29 daily rows with 1.25 × 24 = 30.000 exactly;
all four detectors firing; accept / exclude / send-back / bulk-resolve each resolving the *right*
finding; a sent-back flag still counting as unresolved because it owes a corrected file; 937.5 Wh ×
24 = 22.5 kWh converted without rounding; and CON-12's floor refusing a 15-day month until an
explicit acceptance — recorded with an owner, a reason and the coverage it was accepting at —
after which the figure computes as 337.5 kWh from the days that exist.

**Four gates were checked through paths the client genuinely does not pre-block**, following this
repo's own rule that *a client-side `disabled` bypass is not a server-side test*:
- **The duplicate month** (FEAT-043-AC-5): committing a second file for the same circuit+period
  stops and requires a choice — neither replace nor discard is a default — and nothing is written
  while the choice is open. Both branches were then walked: discard keeps the existing 29 days and
  the discarded upload stays in the history; replace fills the month to 31, supersedes 45.60 → 30.00
  with the actor recorded, marks the prior file `superseded` with the link, clears the previous
  file's *open* flags while leaving its *resolved* decisions intact, and the history renders
  "Replaced by ms07-c.csv".
- **The PER-01 gate** (FEAT-043-AC-4): the permission was revoked in Postgres with the upload form
  open, then the button clicked — so the request genuinely reached the action. It refused by name
  ("Reading ingest is an operations lead action…"), wrote nothing, and the raw-file count was
  unchanged.
- **Abandon** (FEAT-044-AC-3): an unreadable file is abandoned with a reason and leaves no partial
  readings behind.
- **FEAT-045-AC-5's shared detector**: three steady commissioning days recorded as valid, then a
  +40% day auto-flagged as an anomaly by the *same* `detectAnomalies` the CSV path uses — with the
  detector's own words in the note — and CON-19's window correctly held until it is fixed. This is
  the AC's "the same detection feeds both paths rather than being duplicated", made literal.

Separately asserted: no page in the readings area ever renders an S3 URL into its HTML (checked by
regex over the served markup on all three routes), so a signed link is never a five-minute window
handed to anyone who can view source.

**R1 scope was reconciled, not silently absorbed**: SCR-080/081/082 describe bulk upload
(FEAT-099), a readiness board (FEAT-100) and vendor-API reconciliation (FEAT-107). All three are
R1 and stay out — same near-term-only discipline this blueprint has applied since Phase 5.

`next.config.ts` gained `serverActions.bodySizeLimit: "25mb"` — a circuit-month of hourly rows is
~15 KB but a year, or a coarser vendor's export, is not, and the alternative (parsing in the
browser and posting the result) would put the arithmetic INV-02 depends on outside the server.
**Worth remembering**: after changing `next.config.ts`, the Turbopack `.next` cache does not
invalidate — `/login` began 404ing until `rm -rf .next` and a dev-server restart. `tsc`/`lint`/
`build`/`vitest` all clean; 28 routes. Migration `20260814190428_add_ms07_reading_ingest` is purely
additive. Backlog validator: **16 errors / 263 warnings**, the same documented baseline
(AC count is now 555 with coverage 212/555, reflecting the ACs MS-05 and MS-06 added).

All `ms07-*` fixtures were removed afterward via `psql` — the Cypress Court society and everything
cascading from it — confirmed by count query: back to the 4 pre-existing societies, 4 profiles and
1 circuit, with `manage_survey` restored on the account the permission test revoked it from. The S3
objects under `Ingest/Cypress_Court/` cannot be deleted by this app's `PutObject`-only credentials
and are listed in Current Blockers.

## The job queue was forking its own recurring chain (2026-08-15) — found by the MS-07 deploy check

**Found by the routine post-deploy `jobs` query, not by anything looking for it**: stage had **three
concurrent `gatepass_sweep` chains**, each internally consistent at ADR-006's 5-minute cadence
(19:49:36 → 19:54:36 → 19:59:36, alongside 19:52:06 → 19:57:06 → 20:02:07, alongside
19:54:21 → 19:59:21). Every prior deploy in this file checked "did the chain survive the restart"
and correctly answered yes — the question nobody had asked was *how many chains there are*.

**Root cause: `findMany` then `update` is not a claim.** `tick()` read the due jobs and then flipped
each to `running` in a separate statement, so two processes reading the same pending row both
proceeded to run it — and because `runGatepassSweep()` creates its successor unconditionally, each
run spawned a link. Two runs of one job means two chains, permanently. The window is not
hypothetical: `pm2 restart` genuinely overlaps the outgoing and incoming worker for a moment, which
is precisely when both are polling. That matches the observed forks landing on restart boundaries.

**Fixed with the standard compare-and-set**: `claimJob()` issues a single
`updateMany({ where: { id, status: "pending" }, data: { status: "running" } })` and only proceeds on
`count === 1` — the loser matches zero rows and skips the job. `scheduleGatepassSweep()` is the
second line: it refuses to create a successor while one is already pending, and logs
`job.gatepass_sweep_duplicate_suppressed` rather than doing it silently.

**A second, opposite defect fixed in the same pass, found by reasoning about the first**: a job left
`running` by a process killed mid-run sat there forever. It never reached `done`, so it never
scheduled a successor — and it still looked scheduled to `ensureGatepassSweepScheduled`, so the
worker would never re-seed either. **A single unlucky kill would silently kill the sweep entirely**,
and nothing would report it. `reclaimStaleJobs()` now releases anything claimed more than 10 minutes
ago, on startup and on every tick, logging `job.reclaimed_stale`.

**Verified against the real database, three ways**, not by reading the diff:
- **Two workers, one due job, run concurrently** — exactly one successor exists afterward. Under the
  previous code this is the case that produced two.
- **The claim admits one winner** — the identical compare-and-set issued twice against one row
  returns `UPDATE 1` then `UPDATE 0`.
- **A job stranded in `running` with a 20-minute-old `updatedAt`** was reclaimed and processed
  (`job.reclaimed_stale` in the log, status `done`), and its reschedule correctly did *not* fork the
  chain — `job.gatepass_sweep_duplicate_suppressed` fired and the queue still held exactly one
  pending job.

**Why this mattered enough to fix now rather than note**: ADR-003's queue carries every time-driven
guarantee in the product, and `09-architecture.md`'s own risk register (RISK-04) already names it as
the closest thing this design has to a new single point of failure. `gatepass_sweep` is idempotent,
so the forks were harmless in themselves — but MS-08 reuses this queue for the CON-13 suspension
countdown, where a doubled run is a society suspended on a clock that ran twice as fast. The bug was
in the queue's recurring-job primitive, not in the sweep, so every future job type inherited it.

## A rescale entry can be corrected or voided (2026-08-15) — user-caught, and an INV-07 gap the append-only design had left open

**Found by the user looking at a real circuit's rescale history on stage**: it held obviously-wrong
test entries (`1500 → 50`, then `50 → 1500` producing a baseline of 731.40) and there was no way to
remove or fix any of them. The ask was "for admins there should be edit soft delete option."

**Why this was a real defect and not a convenience gap.** `BenchmarkRescaleEvent` was built at MS-04
as a strictly append-only log, deliberately, because `effectiveBaselineAt()` *replays* those rows to
decide the baseline a society is billed against. That design is right — but with no correction path
at all, one mistyped light count silently corrupts every figure dated after it, forever, and MS-08's
monthly calculation reads exactly that replay. An append-only log with no way to strike an entry is
not stricter, it just accumulates errors. The local dev database had the same problem independently
(`600 → 10000`, then `60 → 600` — a chain whose second entry doesn't even follow from the first).

**What was deliberately NOT built, and why** — the one part of the request that was answered
differently rather than silently narrowed, stated to the user at the time:
- **No edit-in-place.** Rewriting a stored entry restates a figure someone was already billed on,
  which is precisely what INV-02 and ADR-005's versioned-not-mutated rule exist to prevent.
- **No hard delete.** Removing the row erases the fact that a wrong baseline was ever in force —
  the thing a society would dispute.

**What was built instead**: `voidedAt`/`voidedById`/`voidReason`/`correctedByEventId` on the event,
and two actions. **Void** is the soft delete: the row stays, struck through, with its owner and
reason, and stops counting toward the replay. **Correct** is the edit the operator actually wants,
built the only way it can be safely — void the wrong entry and write the corrected one in a single
transaction, linked by `correctedByEventId`. The visible outcome is an edited entry; the record
underneath keeps both. Two details that matter: the corrected entry scales from the **same
"previous" state as the entry it replaces**, not from the wrong figure that entry produced, so a
mistake is undone rather than compounded; and the baseline is always recomputed by `rescaleBaseline`
— a correction is never an opportunity to type a baseline in by hand. `Circuit.meteredLightCount` is
re-derived from whichever entries survive, so voiding the newest one can't leave the count sitting
at a value no live event supports. `preInstallBaseline` is untouched throughout, as ever.

The filtering lives in one place — `liveEventsUpTo()` in `src/lib/benchmark-rescale.ts` — so both
`effectiveBaselineAt` and `effectiveLightCountAt` exclude voided entries by construction rather than
by each remembering to. A missing `voidedAt` reads as live, so nothing already stored changes
meaning.

**A second defect fixed in the same file, not part of the ask**: `recordLightCountChange`'s
permission gate used `requireAdminPermission`, which **throws** — so a PER-04 user hitting it got a
bare 500, and in a production build Next replaces a thrown Server Action's message with an opaque
digest, meaning they'd be told nothing at all. Same defect class already found and fixed in MS-07's
presign action. Now returns a typed error like every other refusal here.

**Verified in a browser against the real corrupt rows** (Playwright/system Chrome, 10/10, zero
console errors, zero page errors), then confirmed by direct query rather than by the screen:
`600 → 10000` corrected to `600 → 64` and `60 → 600` voided; **three rows still in the table
afterwards** (nothing hard-deleted), the correction linked to the entry it replaced;
`pre_install_baseline` still 120.2, untouched; the effective baseline replaying to 12.82
(= 120.2 ÷ 600 × 64) and the effective count to 64.

**The refusal was checked through a path the client genuinely does not pre-block**, per this repo's
own standing rule that a client-side `disabled` bypass is not a server-side test. The reason field
carries no `required` attribute, so a correction submitted with a blank reason really does reach the
action: it refused, wrote nothing (row count unchanged), and emitted
`circuit.rescale_correction_refused`. **That log line had to be added first** — the branch returned
its error without logging, so the original passing check ("the message appeared") could not
distinguish a server refusal from a client that never submitted. Worth remembering as the general
shape: a refusal with no log line is a refusal you cannot verify.

**9 new unit cases** in `tests/benchmark-rescale.test.ts` (26 in that file), including the ordering
trap — a voided entry that is still the most recent live-*dated* one must not decide the baseline
merely by being last, so the void filter has to be applied before "latest wins."

Migration `20260815021500_add_rescale_void_and_payment_confirmation` is purely additive (4 columns,
1 index, 3 FKs; it also carries MS-08's `BillingInvoice.paymentStatusConfirmedAt` — see below).
`tsc`/`lint`/`build` clean; suite at **215 across 12 files**.

## Circuits can be soft-deleted, with authority rising through the lifecycle (2026-08-15) — user-asked

**The ask, verbatim**: "if i have accidently added duplicate or incorrect or unwanted Demo-circuit
candidates. i should be able to soft delete it. if a progress is not done yet. if there is progress
on it. then only admin should be able to soft delete it. otherwise who created it can also delete
it." Built as specified, plus one tier the request didn't name (below).

**Never a hard delete.** A circuit is CON-11's billing grain, so the row always survives —
`voidedAt`/`voidedById`/`voidReason`, and the whole decision in `src/lib/circuit-void.ts` as a pure
function with the action as a thin shell, the same split as `portal-authority.ts` and
`benchmark-rescale.ts`.

**Three tiers, ordered by the cost of being wrong:**
- **Nothing recorded yet** → the creator, or ops. A candidate added twice during a survey is the
  field team's own housekeeping; making them wait on the ops lead to fix a typo is friction with no
  safety value. `Circuit.createdById` is new — null on every pre-existing row, which
  `decideVoidCircuit` reads as "creator unknown" and falls through to ops-only, the safe direction.
- **Any progress** (meter installed, baseline, benchmark, gate pass, commissioning or meter
  readings, rescale event, fee line) → ops only. `hasProgress` is deliberately generous: being
  wrong this way costs a request to the ops lead, being wrong the other way discards someone else's
  evidence.
- **Billed on a RELEASED calculation** → **nobody, ops included**. This tier was added rather than
  asked for: GATE-02 makes released billing documents append-only, so voiding such a circuit would
  silently unmake a line on an invoice a society already holds. The refusal names the paths that do
  leave a record (contract amendment, or a deviation review). It is checked *before* the
  reason-required check, so the UI never implies that better wording would get it through.
  Deliberately keyed on `releasedAt`, not on the mere existence of a fee line — a line on a draft
  month is work in progress, and blocking on it would strand every circuit the moment ops ran a
  trial calculation.

**Restore is stricter than removal — ops only, whoever did the removing.** The asymmetry is the
point: removing an untouched candidate is housekeeping, but restoring one puts it back in front of
the billing query.

**The part that actually carried the risk was the read side, not the write.** A soft delete is only
as good as the queries that honour it, so `voidedAt: null` was added to all ten circuit reads —
the registry, the survey candidate list, the monitoring board's three windows, the readings page,
two portfolio KPIs, the demo report's CON-11 extrapolation, and above all `runCalculation`'s circuit
query, which is the one that turns circuits into money. A removed circuit that still billed would
have been a far worse bug than no delete button at all.

**Verified in a browser across three scripts — 16/16, zero console errors, zero page errors** — and
**both hard gates were driven through paths the client genuinely cannot pre-block**, per this repo's
standing rule that a missing button proves nothing about the server. Each used the same technique:
let the control render legitimately, then change the underlying row *behind the open form*, so the
click reaches an action that must now refuse.
- A PER-04 account opened Remove on a circuit it had created; a meter was installed behind the
  form; the click was refused with the operations-lead message, wrote nothing (`voidedAt` still
  null), and logged `circuit.void_refused` with `isCreator: true, hasProgress: true`.
- Ops opened Remove on an unbilled circuit; a released fee line landed behind the form; refused,
  nothing written, logged with `isOps: true, releasedFeeLineCount: 1` — GATE-02 binding the
  strongest actor in the system.
Also verified: a blank reason is refused; a removed circuit disappears from the registry and
appears in a collapsed "removed" disclosure naming who removed it and why; ops can remove a
circuit with commissioning work; restore returns it. 15 new unit cases (`tests/circuit-void.test.ts`).

**A soft delete that hides the row completely is indistinguishable from a hard one**, so removed
circuits stay visible in a disclosure on the registry, and a removed circuit reached by direct link
renders a banner rather than silently looking like a live circuit missing from every list.

**One process note worth keeping** (it cost time again): the registry page 500'd on first run with
`PrismaClientValidationError: Unknown argument voidedAt`. The migration and `prisma generate` had
both run — but the long-lived `next dev` process still held the old client in memory. This is
already recorded in this file from MS-04's monitoring work and caught me a second time: **after any
migration, restart the dev server; regenerating is not enough.**

Migration `20260815024500_add_circuit_soft_delete` is purely additive (4 columns, 2 FKs).
`tsc`/`lint`/`build` clean; suite at **232 across 13 files**.

## MS-08 in progress (2026-08-15) — the calculation engine, the arrears clock, and their schema

Not complete and not claimed as such: `docs/backlog.yaml` MS-08 stays `proposed`. What exists is the
backend spine, unit-tested and migrated; **no billing UI is built yet**, so nothing in the running
app routes to any of it — it deploys dormant.

- **`src/lib/monthly-calculation.ts`** — CON-11's per-circuit extrapolation, CON-01's fixed-fee
  default, CON-01c's two-consecutive-month breach streak, CON-01d's "approaching" band, and CON-22's
  proration. 34 cases including TC-048-1's exact fixture asserted **with the party named**
  (`expect(fee).toBe(1142.40); expect(fee).not.toBeCloseTo(1577.6)`) — this project has shipped that
  58/42 inversion twice, and both times the number alone looked right.
- **`src/lib/arrears.ts`** — CON-13's clock and, most consequentially, its safety rule: a suspension
  may only fire against **same-day-confirmed** payment status. `paymentStatusConfirmedAt` is
  deliberately a separate column from the payments themselves, because a society that has never paid
  has no `Payment` row to date-stamp, yet "no record of payment" can still mean "nobody has checked
  since Tuesday" — what must be fresh is the *confirmation*. Stale data stops the clock rather than
  suspending real field servicing on data nobody looked at. It is a safety rule, **not** an approval
  gate: with fresh data the automatic path still needs nobody's permission, which is CON-13's whole
  design (every human touchpoint is a brake, never a trigger). Also holds SCR-092's release-queue
  triage, where a needs-review month is never bulk-releasable. 31 cases.
- **`src/app/admin/billing/access.ts`** — `requireAccountant()` checks `release_billing` **only**.
  Holding every ops permission deliberately does not confer it: an account that can run the month
  must not be able to release its own output (CON-33, FEAT-054-AC-4). This is the one place in this
  codebase where the standing PER-01 ops proxy buys nothing, and it is intentional.
- Schema: `MonthlyCalculation` (versioned, with an `inputVersionSnapshot` for INV-02),
  `CircuitFeeLine` (ADR-004's per-circuit grain), `DeviationReview`, `SavingsReport`,
  `BillingInvoice`, `Payment`, `InvoiceExtension`, plus a new `release_billing` admin permission.
  Migration `20260814202511_add_ms08_calculation_release_billing`, 254 statements, zero destructive.

## The post-install anomaly rule was asking the wrong question (2026-08-15) — user-caught, and it made FEAT-015 reachable

**Three things the user reported after testing stage, all real, all one thread.**

**1. The anomaly rule.** "We are comparing anomaly by comparing previous days average reading and if
varying more than 5%. but here anomaly logic is that if it is out of range and not between 60-80% of
previous average reading before light install." Correct, and the reason it matters is not a
preference: ±5% is a *self-consistency* check — the only question available pre-install, where the
whole point is that no baseline exists yet. Post-install there **is** a baseline, and CON-20 already
says what a plausible day looks like against it. Running ±5% there flagged ordinary jitter between
four perfectly good days (7.5 / 7.5 / 7.4 / 8.0 kWh), and because an anomaly resets CON-19's count,
**a healthy circuit could never finish its window**. The rule now splits by window type in
`src/lib/commissioning-anomaly.ts`: pre-install keeps MS-07's shared ±5% detector (still satisfying
FEAT-045-AC-5's "the same detection feeds both paths"), post-install judges each day against the
in-force baseline replayed through any rescale events (INV-07). The band **subsumes** every
data-quality case the old rule caught, which is why nothing is lost: a dead meter reads as 100%
savings, a 10× transcription error as negative savings — both outside 60-80% by a wide margin.
FEAT-045's ±5% on the billing-ingest path is untouched; it answers a different question about a
different artefact. Recorded as a scope change in `03-features.md` FEAT-014-AC-3 and
`docs/backlog.yaml` with a `scope_note`, per AGENTS.md.

**2. "Record and fix button is not working."** Real, and the diagnosis is worth keeping because
nothing about the button was wrong. `restartWindow` set the new window start to *tomorrow*
(`2026-08-15`), but the anomaly being cleared was dated `2026-08-24` — a day recorded ahead of
today, which the date field allows and which is ordinary when catching up on a sheet. `2026-08-24 >=
2026-08-15`, so the anomaly stayed inside the restarted window, `pendingAnomaly` stayed true, and the
page re-rendered identically. The action ran, wrote a row, logged its line, and looked completely
inert. Fixed with `restartFromDate(now, latestReadingDate)` — the later of tomorrow and the midnight
after the last recorded day. **The shape**: a "restart from now" that ignores data already recorded
past now is not a restart, and it fails silently rather than loudly.

**3. FEAT-015 built** — the user's third item was, verbatim, to implement the dead-end banner's own
text. `/admin/monitoring` gains the investigation queue (AC-2's empty state, AC-3's 24h overdue
flag, AC-5 ranking a repeat failure above an overdue first attempt — a repeat outranks a stopwatch,
because the second time a circuit measures out of band, measuring again is unlikely to be the
answer), and the circuit page gains the resolution form with the three closed-set outcomes. Scored
R1; **built in R0** because the state it resolves is reachable the moment a post-install window runs
— same call as FEAT-035-AC-6 at MS-06, recorded as a `release_note` rather than by silently
rewriting the release.

**A structural consequence of (1) that had to be designed for, not discovered later.** Savings % is
linear in consumption, so the average of five in-band days is *necessarily* in band — which means
FEAT-014-AC-5's out-of-band **completion** path, the only thing that raised a review, became
unreachable the moment the day-level band check landed. A circuit that simply under-performs flags
every single day and never completes at all. So FEAT-015's queue would have shipped correct,
tested, and permanently empty. Closed with a new **FEAT-014-AC-6 / FEAT-015-AC-6**: PER-04 escalates
the recorded out-of-band days directly, carrying the readings and the baseline they were judged
against. "Record fix & restart" is deliberately *not* the answer there — nothing was fixed, and
restarting just re-flags the same day tomorrow. **Worth remembering as a class**: tightening a
detection rule can silently orphan the workflow that consumed its output, and the orphaned path
still passes every test written against it.

**Two real defects found while building this, neither reported:**
- **An auto-flagged day was discarding the reading it flagged**, directly contradicting the comment
  sitting above the line claiming it kept it. `recordDailyReading` derived status from *absence* of
  a value (`isAnomaly = consumptionKwh == null`), so flagging necessarily meant dropping the number.
  That leaves a flag nobody can check — and it left FEAT-015's escalation with no evidence to rest
  on. Status is now explicit; every aggregate already filters on it, so a stored anomaly value can
  never reach a baseline or a benchmark.
- **Completion computed savings against the raw commissioned baseline while the day check used the
  in-force one.** A rescale during a post-install window (possible — FEAT-041 needs a commissioned
  baseline, which exists by then) would make the two disagree, so five days each judged in-band
  could complete out of band. Both read `effectiveBaselineAt` now.

Also converted `fixCommissioningAnomaly` and the new escalate action off `requireAdminPermission`
(which throws — an opaque digest in production) onto `resolveAdmin` + a typed return, the same fix
already made for `getReadingUploadUrl` at MS-07.

**Verified end to end in a browser (Playwright/system Chrome), 35/35, zero console errors, zero page
errors.** The four-day jitter case records as valid throughout; an 18 kWh day against a 30 kWh/day
baseline (40% savings) flags, *keeps its reading*, and names CON-20 rather than a generic variance;
the restart works for a past-dated anomaly (→ 2026-08-15) **and for the reported future-dated one
(→ 2026-08-25, not 2026-08-15)**, with the anomaly card actually gone; escalation raises a review
storing 40.00% / 30 / 18 exactly; the queue shows it, then ranks the second one as "Repeat failure —
attempt 2"; resolving as a corrected defect clears the measured average, returns the circuit to
`post_install_monitoring` and restarts after the last recorded day. **Two gates checked through
paths the client cannot pre-block**: a resolution with no stated basis (submitted with the note
empty — refused, nothing written, the refusal actually shown) and FEAT-015-AC-4 (the ops permission
revoked behind the open form, so the click genuinely reached the action — refused by name, review
still `open`). 30 new Vitest cases across `commissioning-anomaly` and `demo-result-review`; suite now
**262 across 15 files**. `tsc`/`lint`/`build` clean. Migration
`20260815031500_add_demo_result_review` is purely additive. Backlog validator: **16 errors / 263
warnings**, the same documented baseline, AC count 555 → 557.

## An empty state that named a step the user had no route to (2026-08-15) — user-caught on stage

**Reported**: created a society, enrolled it in lighting, saw "Active" — then the circuit registry was
blank, telling them to "select a demo-circuit candidate on a pipeline's site survey."

**The blank registry is correct and stays correct.** Circuits come from FEAT-007's survey-time
selection with CON-16's eligibility checklist attached; FEAT-040-AC-2 is explicit that they are never
created ad hoc from the registry, and Phase 6's own dependency finding (FEAT-040 structurally
depends on FEAT-007 — "there is no backend-only shortcut to create a billable circuit") is exactly
this. Nothing about that was changed.

**What was actually broken is that the instruction pointed at something the society did not have.**
Confirmed against the row rather than inferred: `LandCraft` had an active `lighting` **Engagement**
and **zero Pipelines**. An engagement records that a society is engaged on a service line
(FEAT-039); the deal that produces a survey — and therefore circuits — is the Pipeline, one per
`(society, serviceLine)` under CON-24. A society created through `/admin/societies/new` and enrolled
manually gets the first and not the second, so the screen was naming a survey that could not exist
and offering no way to start one. **Same defect class as the FEAT-015 dead-end banner fixed earlier
the same day**: a screen that states a next step the reader cannot reach from where they are.

**Fixed as guidance, not by changing the data model** — making "Enroll service line" also mint a
Pipeline would be wrong: a pipeline needs a sales owner, a contact and a meeting date, and CON-24
makes it the deal record, not a flag. The registry's empty state now resolves which link of the
chain is missing *for that society* and links to it: no pipeline → "Log a lead" (verified the lead
form does list existing societies, so the link is a real route, not a suggestion); pipeline but no
survey → open the pipeline, with the note that a survey opens once the demo proposal is accepted;
survey ready → straight to it. The society-detail service-lines panel got the same treatment — an
enrolled line now either links to its deal or says plainly that there isn't one, since "Active" with
no route onward is what made enrolling look like the whole step.

**Verified in a browser across all three states (14/14, zero console errors, zero page errors)**,
reproducing the reported case locally first (society + engagement, no pipeline), then creating a
pipeline and then a survey behind it and re-checking the screen each time. The survey deep link was
followed to a real 200 rather than merely asserted to be present.

**On stage, verified against the reported society itself (8/8)** — with one thing worth recording
about the verification rather than the fix: `LandCraft` had moved on between the report and the
deploy. It now has a lighting pipeline at `survey_pending` and a registered circuit, so the empty
state correctly does not render there at all, and the first run's failures were assertions checking
a branch the society had left — not a stale deploy, which is what they looked like. Confirmed by
dumping the served page rather than re-guessing: the detail panel renders "Open the deal →" against
the real pipeline id, which only the new build emits. **The general shape**: when a check fails
against live data the user is actively using, confirm the state before concluding the deploy is bad.

## Deal-flow sequencing: one module decides "you are here, do this next" (2026-08-15) — user-caught

**The report, verbatim in parts**: "the flow is not clear enough for anyone to understand… the
survey page is like everything at one screen at once… it was like a lost thing i couldnt find from
where to add the circuite or what to do next… it feels like you have just copied everything from
the design on a single page without any logic to what belongs to what step." All correct — every
screen since MS-03 rendered each stage's workspace conditionally by state, but nothing anywhere
stated the *ordering*: the pipeline page offered six equal stage buttons, the survey page showed
inventory and candidate forms side by side, and the hand-off from "candidate is eligible" to "now
open the circuit page" existed only in the operator's head.

**The fix is one pure module, not per-screen copy** — `src/lib/deal-progress.ts`, the same
convention as `portal-authority.ts`/`benchmark-rescale.ts`. `dealProgress(facts)` returns the
blueprint's own deal-to-bill spine (08-prioritization.md §3.1: lead → survey → commissioning →
report → offer → agreement → installation → billing, with KYC as the one genuinely parallel track,
CON-23/GATE-01) as ordered steps with exactly one `current` and THE one next action, carrying the
href of the screen where that action actually lives — including the reported hole: an eligible
candidate's next action links **to the circuit page**, by name. `circuitSteps(facts)` is the same
idea one level down (eligibility → meter → install gate → baseline window → completion gate →
replacement → benchmark). 25 unit cases (suite now **287 across 16 files**), including GATE-01
routing (offer accepted + KYC incomplete → "Complete KYC first", not the agreement), closed-lost
freezing the spine, and the demo-skip path.

**Screens rebuilt on it**: the pipeline detail page replaces the six flat buttons with a
`NextStepCallout` (the one next action, linked) plus a `DealStepper` map where **locked steps are
not links** — they say what unlocks them instead, which is the whole sequencing signal. The survey
page becomes Step 1 (inventory) → Step 2 (candidate, gated on an area existing) with a hand-off
callout to the circuit once a candidate advances.

**A real coherence bug surfaced by the user's screenshot of stage, fixed with the map**: "Basement
Tower 115" (benchmark_review) showed step 3 "Install gate pass" as *current* while steps 4–6 read
done — the done-inference was artifact-only (`hasInstallGatePass`), and that circuit's stage rows
predate some artifacts. The rule is now **rank-OR-artifact**: a state the machine can only have
reached *through* a step marks that step done even when its artifact row is missing, because the
map marking an early step current while later ones read done is exactly the incoherence a map
exists to prevent. Unit-tested against that literal shape. Where a step reads done this way with no
artifact behind it, the header says so honestly — "No stored record — the lifecycle advanced past
this step" — rather than claiming "Submitted" about a row that does not exist.

**Follow-on the same day — the polling, live figure and offline alerting, built against a stand-in.**
The user asked for a per-meter "Sync readings" click, an hourly automatic fetch, and continuous
online/offline checking so a named person can be chased. All of it is built and verified; only the
vendor read itself is stubbed, because CoolKit publishes **no sandbox and issues no demo
credentials** (checked: the free personal-developer tier is real and free, but still gated on their
1–2 working-day audit). ADR-010's provider interface earns its keep immediately — `MeterProvider`
has an eWeLink implementation and an env-gated `fakeProvider` (`EWELINK_FAKE_METERS=1`, which logs
`meter.fake_provider_active` on every pass so a stand-in can never be mistaken for the account).

**A sample is telemetry, and deliberately not a MeterReading.** `MeterSample` is its own table: the
hourly poll writes live power/energy there, which is what the screen publishes. It never becomes
the store a bill is computed from — that path still requires a reviewed `RawReadingFile` (CON-45),
because INV-02 and INV-09 exist precisely to stop an unreviewed figure reaching a billed total.
Conflating the two would have been the easy reading of "save the readings against that circuit".

**`connected` is not `reporting`, again.** `evaluateMeterHealth` returns three states, and the
middle one is the water-tank lesson made reusable: a meter can hold an open connection and have
said nothing for hours. eWeLink's status read carries **no device timestamp**, so the provider
returns `reportedAt: null` meaning *unknown* rather than *now*, and the screen says "read at"
rather than claiming the device reported then.

**The alert fires on the transition, and it is addressed.** `offlineSince` is stamped once and kept
across a run of bad polls — "down since 09:00" is the fact somebody acts on, and restamping it
hourly would erase it. A meter carries an `ownerId` who must hold field access, since they are the
one who goes and fixes it; the banner names the meter, the circuit, the society and the outage
length, and says outright when nobody has been named. Real delivery (email/SMS) is still R1 —
ADR-008 is Proposed — so this is in-app plus a `meter.went_offline` log line, stated rather than
stubbed.

Verified in a browser, 16/16, zero console errors: the click files a sample and the row publishes
the figure; an unreachable meter stamps its outage, raises by name, and a second failed poll does
**not** restamp it; an unassigned meter is neither watched nor polled. **The owner gate was driven
through a path the client cannot pre-block** — an account without field access smuggled into the
picker and submitted: refused by name, stored owner untouched. The worker's hourly chain was run
for real against Postgres: seeded, ran, and left exactly **one** pending link, no fork. 528 unit
tests, `tsc`/`lint`/`build` clean; two additive migrations plus one enum value.

## A historical society becomes a billable one: documents in, circuit out (2026-08-26) — user-driven, in one long pass

**The problem this arc solves.** Eighteen societies were imported as records, and every screen that
mattered then dead-ended: the reading upload asked for a circuit, no society had one, and circuits
only come from a survey (FEAT-007, and Phase 6's own finding that there is no backend shortcut to a
billable circuit). These societies were commissioned years before this system existed. What they
have instead of a survey is **paper** — demo reports, savings reports, agreements — so the paper had
to become the way in.

**Duplicates are refused, not flagged** (the user's call). FEAT-085-AC-3 let an operator confirm past
a duplicate, and that override is how two "Mahagun Puram / Noida" rows reached real data. Both create
paths refuse outright now, and the guarantee is a unique index on a normalised `name|location` key —
an application check cannot win a race with itself, since two operators submitting at once both find
nothing and both insert. Name AND location, because the same name in another city is a different
society. Societies became **editable** (operations only) in the same change, and `flatCount` became
**nullable**: the first import's researched counts were demonstrably wrong, and this repo states a
gap rather than writing a figure nobody trusts.

**The real documents rewrote the extraction design.** Reading actual samples before building — Gaur
Saundaryam's savings report, Himalaya Pride's and The Princely States' analysis reports, two
agreements — taught it what to ask about rather than guess:
- reading tables print day and month only, with the year in a heading above;
- figures are **adjusted in prose**, so the same day appears as 20.37 and 18.21;
- documents **contradict themselves** (that May table averages 8.0071 under a sentence saying 8.58 —
  which is the largest single value in the table, so somebody copied the wrong cell);
- a service share is a share OF SOMEONE (Hyde Park: "35% of the energy savings", FirsThing's share,
  where this system's own default is 58/42 the other way).

So `extractDocument` returns figures **and clarifications** — each a plain question, why it matters,
the candidate answers, and the surrounding text — and every figure carries the verbatim words it was
read from. Against the real report it raised four, two of which nobody here had spotted by reading
it. This deliberately does what `inferStructure` refuses to do (let a model return values); the
difference is the artefact, not a change of mind — a savings report is one document with a few dozen
printed figures a person can check, which is the shape the archived invoice extraction was judged
safe for. A meter CSV is still mapping-only.

**`savings-math.ts` turned the user's four rules into arithmetic**, asserted against that report so
"we agree with the document" is proved rather than claimed — which is also what lets the same code
say where it does not. An offline day is skipped, never counted as zero: a dead meter read as 0 kWh
drags the average toward "we saved everything", the most dangerous direction for a billed figure.

**CON-16 lost a criterion that is wrong in practice.** "No non-installation appliances share this
circuit" would disqualify Gaur Saundaryam's own demo circuit, which is live and billing with five
unreplaced surface lights on it. A shared fixture is now marked **excluded on its own device line**
and its theoretical load comes off **both** sides of the savings calculation. Two figures, not one,
because they answer different questions: the whole-circuit theoretical is what a READING is validated
against (the meter sees everything), and only SAVINGS deducts. On that circuit it is 66.89% against
59.79% naive — seven points of the number a fee is a share of. Recorded as an amendment in
`00-intake.md` rather than silently softened.

**A surveyor can add a fixture the catalog lacks**, and it arrives PROPOSED: its wattage feeds the
theoretical load and from there a benchmark a society is billed on, so a number only its typist has
seen must not travel that far. The gate is load validation — the first place the figure matters —
and a rejected device blocks too, because it has to be replaced on the inventory rather than merely
disapproved elsewhere. Approving and **listing** are separate decisions, or the catalog fills with
near-duplicates nobody can choose between.

**The way in: society → report → circuit.** The Documents tab asks which society first and narrows
everything to it; a society with no circuits says so and offers the demo report instead of an empty
dropdown. `/admin/documents/[id]` reads that report, asks its questions, and builds the circuit from
the confirmed fixture lines — 42 tube at 20W retrofitted and 5 surface at 18W excluded, reproducing
the report's own 22.32 kWh/day and 2.16 kWh/day from the created rows. **What it does not invent**:
no baseline, no benchmark, no meter dates. Those come from readings through CON-45's review, because
a figure printed in a report is evidence of what happened, not evidence this system can recompute.
Every device line is marked `historical` for the same reason.

**Four defects the user found by using it, all real:**
1. **The reading arrived after the form mounted.** "Read this document" calls `router.refresh()`, and
   React keeps the same instance, so a `useState` initialiser never re-ran — the fixtures the model
   found sat in the props while the form showed none, and submitting failed with "record at least one
   fixture line". Fixed by adjusting state during render against a tracked previous value, keyed on
   the extraction's timestamp — the same pattern the monitoring window's date default already uses.
2. **A filename in the location field.** Location now comes from the area the document names.
3. **Light type was free text**, and got the document's phrasing ("33 Tube lights circuit"). CON-11
   scopes extrapolation to a light TYPE, and a freeform string cannot be grouped — it is the fixed
   list now.
4. **A report naming one society was filed against another**, silently. Himalaya Pride's report went
   against RG Residency and would have built RG Residency's circuit from Himalaya Pride's fixtures.
   The review says so before the button — not a block, since paper names differ, but never silent.

Also: a used report will not build a second circuit (a duplicate circuit bills twice), and the tank
"not reporting" warning was **withdrawn** — those controllers report four discrete levels, so a tank
that has not moved a quarter has nothing to send, and calling that a fault trained the reader to
distrust a correct figure. That warning was written when the level itself looked wrong, and the cause
of THAT turned out to be the `levelMax` scale bug, which is fixed.

**Still not built, and not claimed**: the extracted daily readings are not yet fed into the reading
store (they would go through CON-45's review like any other), the commercial terms in an agreement are
not yet backfilled into Pipeline → Offer → Agreement → Contract, and `savings-math` is not yet wired
to a screen.

## Two reports of one circuit, and the map that disagreed with itself (2026-08-26) — user-caught on stage

**Reported**: "Demo commissioning is complete but the demo report was not generated. So stuck in
between", with the report page naming a second circuit, and separately "even though a light circuit
is created it still shows lighting service not enrolled".

**All three real, and the first is the one that cost the most.** Ace City had TWO circuits: one
built from its post-installation report (benchmark 66.40%), and one built from the
**pre-installation report of the same 96 lights, filed under the same month**, which never got a
benchmark. FEAT-020-AC-3 holds the demo report until every circuit has one, so the report could
never generate — and CON-11 makes a circuit the billing grain, so the same lights would have been
billed twice.

- **The duplicate is refused now** (`src/lib/circuit-duplicate.ts`): same society, same light type,
  same metered count. A refusal rather than a warning, matching the call already made for duplicate
  societies — an override is precisely how those duplicate rows got created. The message names the
  circuit, where it is, that both documents are dated the same month, why it matters, and links to
  it, so the refusal is a route rather than a dead end. The backfill records its document's period
  in `eligibilityChecklist` so a later report can make that comparison.
- **The deal map asked a different question from the thing it gates.** `benchmarkDone` read the
  MOST advanced candidate while the report reads all of them, so the map said "Demo commissioning ·
  Completed · Benchmark confirmed" over an unfinished demo. It now requires every live candidate,
  and when one is holding the demo open it names **that** one — the least advanced — and links to
  it. **The general shape**: a map whose step disagrees with the screen behind it is worse than no
  map, and this is the third time in this codebase that two rules for one question have produced a
  dead end.
- **Neither backfill path enrolled the service line.** The lead path has created the `Engagement`
  alongside the deal since the same gap was found there (FEAT-039-AC-1); the circuit-from-report
  and contract-from-agreement paths created the Pipeline and not the Engagement, so a society with
  two commissioned circuits still read "Lighting · Not enrolled". Both upsert it now.

**Verified in a browser, 12/12 and 5/5, zero console errors**, against a reproduction of Ace City's
exact shape — including that the refusal reached the server (nothing written, and the refused
location absent from the table) rather than being a form that never submitted. Then **deployed and
re-verified on stage against the reported deal itself**: step 4 now reads "In progress · Circuit
with 96 lights: Install the meter and validate the load", with step 5 locked and waiting on it.

**Two things the fix deliberately does not do**, both stated to the user rather than done silently:
the duplicate circuit already on stage is not removed (the Remove control on the circuit registry
does that, with a reason, soft and restorable), and Ace City's engagement row is not backfilled —
the enrolment fires at creation, so an existing society enrols with the "Enroll" button on its own
page.

## A pre-system society, walked end to end on its own documents (2026-08-26) — user-asked

**The ask, verbatim**: "I share with you all the documents required. the agreement, the demo report,
the metering data. what i want you to do is test the full flow yourself on local. if you can
complete everything then let me know. else fix till its complete. start fresh." Ace City's real
scanned agreement, its post-demo report, and its 750 KB meter workbook.

**Five things stood between those three files and a commissioned circuit. None was visible from the
code; each turned up by driving it.**

**1. The circuit page showed a backfilled circuit the full commissioning walk.** A panel reading
"it is not walked through meter install, gate passes and a baseline window" sat directly above a
step asking to install the meter and validate its load. Worse than contradictory: the readings
upload lives behind the install gate pass, so a circuit built from a report could not go anywhere
at all. A backfilled circuit now has its own three-step spine — eligibility not assessed, the two
dates, the readings — and the dates panel is that step's own form rather than a card above the map.

**2. The meter data is a workbook, and the pipeline read CSV only.** `src/lib/xlsx.ts` is a minimal
reader (ZIP central directory + inflate + the four XML parts), written rather than depended on: the
whole need is cell values as strings, and a library that parses untrusted uploads is a supply-chain
decision. `xlsx-readings.ts` converts a chosen sheet to the delimited text the pipeline already
reads, and stops there deliberately — everything downstream is proven, and a second pipeline for
workbooks would be a second place for the arithmetic to differ. The sheet is asked, never guessed
(`RawReadingFile.sheetName` records it): Ace City's workbook holds Basement and LiftLobby, and the
next block along is another circuit's consumption.

**3. The blocks overlap, and stacking them doubled 143 days.** This is the one that would have been
expensive. The three column blocks are not consecutive chunks — they are separate exports of the
same meter taken on different days. Two share **128 dates and repeat the hourly readings value for
value on 126 of them**; a third shares 15 more. Summed, each of those days comes out about double,
which does not look wrong in a column of plausible numbers and lands in a baseline a society is
billed against. A date now belongs to ONE block, the one holding the most readings for it. With no
time column there is no telling a day split across blocks from a day repeated in both, and the two
mistakes are not equal: fullest-wins can only under-report a day (visible — it surfaces as partial
and drops out of the averages), while summing both silently inflates the saving and the fee that is
a share of it. **Found only by computing the expected figures independently, in another language,
from the raw file — the system's own 291-day answer looked perfectly healthy.**

**4. A backfill's baseline was treated as settled before it existed.** "The lights are not in yet"
was the test for whether the pre-install baseline was still open, and for a circuit commissioned
through the live flow that is the same question — the baseline always settles before the
replacement is recorded. A pre-system society reverses the order: both dates come off its demo
report before a single reading exists. So every upload classed post-install and the days that would
have produced the baseline could never be uploaded. `baselineUnsettled()` is now one named
predicate shared by the phase and the recompute so they cannot drift, and a pre-install window
stops at the replacement day when that day is already known — otherwise it sweeps in the new
fittings and averages them into the old fittings' baseline. **The general shape**: a condition that
is equivalent to the right one under the ordering you have always seen is not the right one.

**5. The agreement page called a date it could not parse no date at all.** It accepted ISO only, so
"23 Oct 2025" left the signature field empty under a list of five perfectly legible dates.
`src/lib/loose-date.ts` reads what documents actually print, and — the part that matters — returns
**both readings** of an ambiguous numeric date rather than choosing: 10/11 is a month away from
11/10, and that month is when billing starts. Two smaller ones alongside it: recording an agreement
with the term start skipped left the document "Needs review" forever with nothing left to review
(the confirm sat after the early return), and revisiting one afterwards reported its own success as
a conflict — "amend that one rather than creating a second", about the contract it had just made.
A computed revenue share also rendered at fourteen decimal places; it is two now, because
64.00013280653408 reads as a figure nobody could check.

**6. Save did nothing at all for a workbook, silently.** The client holds no file text for one —
the server reads it back from S3 — and `save()` guarded on that text being truthy. The button
rendered, enabled, with the right count on it, and clicking it returned immediately: no request, no
error, no loading state. The third time this codebase has produced that exact shape.

**7. The commit's transaction was sized for a monthly upload, not a history.** 275 days at one
`create` per row over the tunnel ran past Prisma's default 5-second interactive transaction, rolled
the whole thing back, and surfaced as a raw `P2028` in the browser rather than a typed refusal. The
plain inserts are one `createMany` now, and the transaction is given a deadline a history upload can
actually meet.

**What the walk proves, against the real files**: the society is created; the scanned agreement is
read (share computed from ₹54,214 of ₹1,50,595 = 36.0% FirsThing / 64.0% society, matching the
document's own "~36%"), recorded with the term start skipped, and the contract created when that
date is supplied; the demo report is read, **raises its own two questions** (the report contradicts
itself on the light count, 96 vs 20, and prints October dates with no year), and builds a
96-light 20W 24h circuit with no baseline invented from its prose; the two dates are recorded; and
the workbook produces days that reproduce the report's own printed table — 48.84, 48.79, 48.35
before, ~16 after. The circuit finishes at **baseline 44.9647 kWh/day from 15 pre-install days and
benchmark 63.44% from 275 post-install days**, inside CON-20's band, state `benchmark_confirmed`,
zero console errors.

**One figure worth keeping, because the system was right and the check was not**: a naive average of
the file gives 63.5568%. The system says 63.4420% because two days are part-days in the export (10
of 24 intervals, and 15 of 24) — stored, listed with their reason, and kept out of the average. A
part-day total reads as an unusually low day, which would flatter the saving.

**Still open, and not claimed**: the report's own extracted daily readings do not feed the reading
store; `savings-math` is not wired to a screen. None of this is deployed to stage yet.

## One place to file any document, and it checks what the file really is (2026-08-26) — user-asked

**The ask**: a back-office tab where every kind of document can be uploaded, the type chosen from a
dropdown, each type performing its own operation — and the system validating the file itself,
rejecting one that does not match the format or file type the chosen type expects.

**The validation is byte-level, because a name is a claim.** `src/lib/file-signature.ts` sniffs
magic bytes (PDF, PNG, JPEG, GIF, WebP, and the ZIP container that XLSX/DOCX really are) and falls
back to a text/binary judgement for CSVs, which have no signature. An extension is written by
whoever named the file and the browser's MIME guess is usually derived from that same extension, so
neither catches the ordinary mistake this exists for: a spreadsheet saved as `.pdf`, a photo renamed
`.csv`. The refusal names **both halves** — "it is named .pdf but its contents are a text or CSV
file" — because "rejected" alone sends the operator back to the same file to try again.

**One registry decides everything about a type** (`src/lib/document-catalog.ts`): its label, what
happens to the file, what it attaches to, whether it needs a period, the accepted kinds and
extensions, the size cap and the permission. The tab, the permission check and the validator all
read the same entry, so a document cannot be accepted here under rules its own screen would not
apply. **The permission is derived from the type server-side** — a client choosing a type it has no
permission for is refused rather than trusted.

**Only the first 4 KB crosses the wire.** That is all the evidence needed to know what a file is, so
the bytes still go straight to S3 by presigned PUT (the pattern since 2026-08-05) rather than
through this process. The client runs the identical check for an instant message; the server's copy
is the one that decides, and the e2e drives a rejected file through the button to prove it.

**Three routing outcomes, deliberately.** A meter export becomes a `RawReadingFile` and opens
CON-45's row-by-row review — nothing is stored until the operator accepts it. A KYC file goes
through `recordKycDocument`, the same action its own screen calls, because two paths writing the
same rows drift. The historical documents the user listed — pre/post-installation demo reports,
previous savings reports, gate passes, inspection reports — had nowhere to live, so `StoredDocument`
is a new generic attachment: society + type + period + provenance. It is **not** a shadow copy of
documents that have a workflow (a KYC file stays a `KycDocumentFile`), for the same reason the
archived app's unified listing was a live query rather than its own table.

**The executed agreement IS filed from here — corrected by the user the same day.** The first cut
refused it, on the reasoning that attaching the executed copy belongs to the execution sequence
(printed → notarised → signed → scan). That reasoning applies to a deal this system walks; it does
not apply to the 18 societies just imported, which were signed years before the system existed.
There is no sequence to invent for them — the deal happened, and what is being filed is the copy we
hold. So it attaches to the SOCIETY as the executed copy on record, and no `Agreement` row is
minted. FEAT-029's Agreement step still owns the live path unchanged.

**Why an `Agreement` row is not created for a backfill, and why "just default the steps" does not
reach it**: `printedAt`/`notarizedAt`/`signedAt` are already nullable, so they were never the
obstacle. `Agreement` requires a `pipelineId` AND an `offerId`, both unique — and an `Offer` carries
`tolerancePct`, `revenueSharePct`, `unitElectricityRate`, `termMonths` and `projectedMonthlyFee`,
which `Contract` reads. Defaulting those would put invented money into the record a bill is computed
against, which is precisely what INV-02 forbids. The real path to an `Agreement` for these societies
is to backfill Pipeline → Offer → Agreement → Contract from their ACTUAL commercial terms, which the
price list already carries (per-light cost, monthly payable, GST) — not from defaults.

**Versioning, the user's stated first priority (2026-08-26).** A re-upload into the same slot —
same society, same type, same period — is a **new version**; the previous one stays exactly as
filed. ADR-005's rule, applied to documents. Three details carry it:
- **"Different from what is already there" is a fact, not a guess.** Each version stores the
  SHA-256 of what actually landed in S3, hashed server-side from the stored object. An identical
  re-upload is refused and names the version it matches, rather than becoming a second copy.
  The browser hashes too, so the refusal happens *before* the bytes reach the bucket — this app's
  credentials cannot delete an S3 object, so a file accepted and then discarded would sit there
  forever with nothing pointing at it.
- **Every version gets its own object key** (`…_v2.pdf`). Reusing one key would overwrite the
  previous version's bytes, which is the single thing versioning exists to prevent: the rows would
  say v1 and v2 while the bucket held only v2.
- **Withdrawing is soft, and a number is never reused.** `voidedAt`/`voidedById`/`voidReason`,
  with the reason required — a withdrawal with no stated reason is indistinguishable from a
  mistake later. `@@unique([societyId, docType, period, version])` is the structural guarantee
  that two concurrent uploads cannot both become v3, and the next version counts past withdrawn
  ones so the history reads as what happened rather than as though it had been rewritten.

Verified 13/13 in a browser, including that a withdrawn v2 still shows as withdrawn rather than
vanishing, and that the next upload becomes v3.

**Historical documents feed nothing.** They are retrievable, not inputs: a scanned report is not
evidence a figure can be recomputed from, which is what INV-02 asks of anything that reaches a
billed total. The screen says so where the operator can read it.

Verified in a browser, **21/21, zero console errors**: all eight types offered; a CSV named `.pdf`
refused with both halves named; a PDF named `.csv` refused as a meter export; the agreement type
pointing at its own screen and offering no file input at all; a real PDF accepted, filed against the
society with **the period the operator chose rather than one read from the file** (INV-04), and
appearing in Recently filed. **The rejection was driven through the server**, not just the browser —
clicked past the client-side check and asserted on `document.rejected`, the action's own log line,
per this repo's rule that a refusal you cannot distinguish from "the form never submitted" is not a
verified refusal. 22 new unit cases across `file-signature` and `document-catalog`.
`tsc`/`lint`/`build` clean. Migration `20260826140000_add_stored_documents` is purely additive.

## eWeLink (SONOFF) meter mirror: the account, the assignment, and what the docs will not tell us (2026-08-26) — user-asked

**The ask**: pull every smart meter and its reading history out of the company's eWeLink account,
the same way the Tuya water tanks are mirrored, and let the back office bind a meter to a society
**and to the circuit** selected during the demo for monitoring and the savings benchmark.

**Researched first, per the Research Gate, against CoolKit's own published docs**
(`CoolKit-Technologies/eWeLink-API`) rather than community write-ups —
`docs/engineering/14-meter-ingest-ewelink.md` records it. Three findings shaped the build, and
none of them is "Tuya again":

1. **It is OAuth2, not a key pair.** Calls carry `X-CK-Appid` plus a *user* access token obtained
   by sending an operator to `c2ccdn.coolkit.cc/oauth/index.html` — signed
   `Base64(HMAC-SHA256("{clientId}_{seq}", clientSecret))` — who signs in to the eWeLink account
   **there**, so this app never sees that password. The redirect URL must be **registered against
   the application**, so every environment registers its own.
2. **Tokens expire**: access 30 days, refresh 60, the code 30 seconds. The server refreshes ahead
   of expiry and persists the rotated pair *before* using it — losing a rotated refresh token costs
   a human re-authorisation. An idle integration past the refresh window is a real state a person
   must clear, so the settings screen names it rather than letting a silent expiry read as an
   outage.
3. **The energy history is not in the public API.** `APICenterV2.md` documents the device list and a
   status read and **no** consumption-statistics endpoint. The only published mechanism is the
   per-device protocol, and it covers **UIID 5/32 only** (`{"hundredDaysKwh":"get"}` → 100 *daily*
   values, hex, 600 characters, current day first). CoolKit states the complete protocol is *"only
   available to paid APPID users"*, and the POWCT / POW Elite family is absent from the public
   document entirely. Since the CSV this repo already parses is **hourly**
   (`data,time,consumption/kwh`), these meters are almost certainly one of those undocumented
   models — so **what history the API will yield cannot be settled from the documentation, only
   from the account**. Discovery is therefore a first-class part of the screen: each device's UIID
   and the params it actually returned are stored and shown.

**INV-08 by construction.** eWeLink's control endpoint is `POST /v2/device/thing/status`, and these
meters are switching relays — a POST could de-energise a society's common-area lighting.
`src/lib/ewelink.ts` knows the token, refresh, device-list and status-**read** endpoints and nothing
else. The guarantee is the absence of the call, exactly as in `tuya.ts`.

**Signing is pinned to CoolKit's own worked examples** (`src/lib/ewelink-sign.ts`, 14 unit cases):
the POST-body vector and the authorize-link vector both reproduce byte-for-byte, so the signature
was known-good before the account was ever touched — the API answers any mistake with a bare "sign
invalid". GET parameters are **sorted**, the same trap already found and fixed in the Tuya client.

**The hundred-day decoder refuses rather than guesses.** The document gives the blob's length,
units and ordering but **not** how each day's three bytes split. A plausible-but-wrong reading here
lands a wrong number in a figure a society is billed on — precisely the class of the water-tank
`levelMax` bug (a raw 45 that meant 75%). So `decodeHundredDaysKwh` refuses a fractional byte above
99, and `todayAgrees()` checks day 0 against the device's *separately reported* `oneKwhData`:
the device states today twice, and if the two disagree the blob is not decoded correctly and none
of it is usable. Nothing reaches the reading store until that check passes.

**Assignment is to the CIRCUIT** (`MeterDevice.circuitId`, unique), with the society carried
alongside for scoping and settable on its own while the circuit is undecided — CON-11 makes the
circuit the billing grain, and two meters on one circuit would be two sources for one billed figure
that INV-02 cannot resolve. Non-metering devices stay listed and unassignable, the same call made
for the Tuya energy meters on the tank list: a device simply missing from the screen reads as an
account problem rather than as the wrong kind of device.

**Deliberately not built, and stated rather than stubbed**: the history fetch itself. It needs the
account — the App ID/secret, the registered redirect, and each meter's real UIID and params. When
it lands, D-3 of the design doc governs it: a fetch writes its payload to the private `Ingest/`
prefix, creates a `RawReadingFile` (`vendor: "ewelink"`, `source: api` — the enum value reserved
for exactly this since MS-07) and goes through CON-45's row-by-row review. Auto-committing would
put a billed figure into the store with nobody having looked at it, which is what INV-02 and INV-09
exist to prevent.

**Verified in a browser, 21/21, zero console errors** — the unconfigured state and where it points,
the application saving without that counting as "authorised", the secret never rendered back, every
device listed with its UIID, a non-metering device unassignable and saying why, the meter binding to
the circuit with the society following and the actor recorded. **Two refusals were driven through
paths the client cannot pre-block**: the second meter on one circuit (the option's `disabled`
stripped so the action really ran — refused by name, nothing written) and the operations gate on the
configuration (the actor's team moved off operations behind the open form — refused, stored app id
untouched). The OAuth callback's own refusals are checked too: a `state` that does not match the
cookie we set is ignored with no token stored, and a cancelled authorisation is not an error.
519 unit tests, `tsc`/`lint`/`build` clean. Migration `20260826090000_add_ewelink_meter_mirror` is
purely additive (2 tables, 3 indexes, 4 FKs).

**One process note worth keeping**: `prisma migrate diff --to-schema-datamodel` is gone in this
Prisma — it is `--to-schema` now — and `prisma db execute` silently printed its help text and did
nothing while `migrate resolve --applied` happily marked the migration applied. The tables did not
exist. **Check the tables, not the exit code**, the same lesson as the 0-byte `pg_dump`.

## The 50-light minimum can be waived where it is read (2026-09-10) — user-asked

**"allow exception for number of lights after warning the user."** Reported from the candidate
form with 32 lights on the circuit — below CON-16's minimum of 50.

**The exception already existed; it just could not be reached from where the block happens.** A
short-count candidate lands `surveyed`, and operations approves the waiver on the survey page
afterwards. So the capture form's warning said only *"— below the 50-light minimum (CON-16)"* and
stopped: it never stated the CONSEQUENCE (the circuit will not be commissionable until somebody
else acts), and offered no route. **The failed-hard-criteria block directly beside it has always
done both** — it names what is unconfirmed, says the candidate will be recorded ineligible, and
labels its own button "Record it as ineligible". The light-count case had half of that pattern.

**Both halves now**: the warning states what recording it now means, the button says which of the
two outcomes pressing it produces ("Record it — awaiting an exception" or "Record it with the
exception approved"), and operations gets the waiver inline with a required reason.

**Three refusals, all server-side, none of them softer than the survey page's own control** — this
is a second entry point to one decision, not a second decision:
- **Only operations may approve** (FEAT-007-AC-4's PER-01 proxy — BOTH permissions, re-checked from
  the row). A field surveyor sees the same warning, is not offered the checkbox, and is told who
  approves it. Returned as a typed error rather than thrown: a surveyor legitimately reaching that
  path deserves a sentence, not the opaque production digest already fixed twice here.
- **Only when the count is genuinely short** — a waiver that waived nothing is a false record.
- **Only when it is the ONLY thing in the way.** A failed hard criterion is a different decision
  with a different consequence (a waived WiFi criterion commits FirsThing to bringing a router),
  and it stays on the survey page where that note is shown beside it.

**The checklist is never rewritten to say the minimum was met.** The waiver sits beside it in
`eligibilityExceptionCriteria`, exactly as the survey page's approval records it, and the state
comes from the one `eligibilityState` derivation with `waived` passed in — so a circuit recorded,
corrected and waived cannot disagree about what its own answers mean.

**Verified 24/24 through the browser**, asserted against the rows rather than the screen: approved
at capture the circuit is `eligible` with `{lightCount}` waived, the reason and approver stored, the
count still 32 and `lightCountMinMet` still **false**; unapproved it is `surveyed` and waives
nothing; a surveyor is offered nothing. **The gate was driven through a path the client cannot
pre-block** — `manage_pipeline` revoked in Postgres behind the open form with the box already
ticked and a reason typed, so the click genuinely reached the action: refused by name, wrote
nothing. 772 unit tests, `tsc`/`lint`/`build` clean; no schema change — the columns
(`eligibilityExceptionCriteria`, `lightCountExceptionApprovedBy`, `lightCountExceptionReason`)
already existed.

## Billing: release, invoice attach, and a portal Billing tab — the missing verbs on an already-designed noun (2026-09-12) — user-asked, real invoice supplied

**The ask**: given the real commercial workflow (Zoho generates the tax invoice, ops uploads it
monthly), how much of a "Billing" tile is buildable right now? Answered by reading the code rather
than guessing: `BillingInvoice` was already fully designed and migrated at MS-08 — its own comment,
written before this conversation, already says *"the tax invoice is generated in Zoho and uploaded
here, never generated by this app"* — but nothing had ever written to it. There was no release
action either: the billing board has `canRelease` checks and status labels for one, but
`releasedAt` was set nowhere in the codebase, which is why the portal's "Saved in rupees" tile had
never been able to show a figure.

**The three missing verbs, built on the existing schema and permission model, not a new design**:
`attachInvoice` (ops, `requireBillingOps` — the gate's own docstring already named this act),
`releaseCalculation` (the accountant only, `requireAccountant` — CON-33's "ops cannot release its
own output," untouched), `recordPayment` (ops). Sequenced as FEAT-053-AC-1/AC-3 actually specifies,
which is stricter than the first draft assumed: the Zoho invoice is attached to a *calculated* (not
yet released) month, reconciled against the app's own commercial total, and release is refused
until the reconciliation is a match or an acknowledged mismatch — so CON-13's payment clock is
always keyed to a real, human-confirmed invoice, never an assumed one. `src/lib/
invoice-reconciliation.ts` is the pure decision module (`refuseRelease`, `refuseInvoiceAttach`,
`reconcileInvoiceAmount`), 17 unit cases, following this codebase's own "factor the decision out,
keep the action a thin shell" convention.

**A found-and-fixed bug before this was ever tested**: the first draft of `releaseCalculation` set
`BillingInvoice.releasedAt` but never `MonthlyCalculation.releasedAt` — a different field the rest
of the app actually reads (`portal-energy.ts`'s `rupeesSaved`, and everything else gated on a
released month). Caught by re-reading the schema's own field list before wiring the action, not by
testing — would have shipped a Release button that silently did nothing for every ₹ figure
downstream.

**The GST reconciliation is the one genuinely new piece of arithmetic, and it is a stated
assumption**: the app's own commercial total is pre-tax; the real sample invoice
(FT/2026-27/055 — Sub Total ₹14,050, IGST18 ₹2,529, Total ₹16,579) confirms Zoho's invoice adds a
flat 18% on top. `reconcileInvoiceAmount()` compares the invoice against `computedTotal × 1.18`,
not against the raw total — a naive equality check would read every correct invoice as an 18%
"mismatch." `ASSUMED_GST_RATE = 0.18` is named and dated as an assumption, not asserted as a rule:
if a future invoice carries a different tax treatment, this is the one place to revisit.

**A new PortalGrant, `billing`** — deliberately not folded into the existing `documents` grant
(whose own note said "reports, invoices, agreement" before this): a due date and a payment status
read as an action item a member might not be trusted with, where a filed report does not carry the
same weight. `/portal/billing` lists only RELEASED invoices (an `attached` one is still
mid-reconciliation on the back office's own screen — CON-33's whole point is that a figure reaches
a society only once something other than the process that produced it says so), scoped by the
viewer's own societyId (INV-05) both in the list query and again in the download action, so an
invoice id alone is never proof of the right to read it.

**"Pay Now" is honestly not a payment gateway** — none exists anywhere in this codebase. The
portal states the invoice can be paid by bank transfer using the details printed on the PDF itself,
and that FirsThing confirms payment manually; nothing pretends to process one.

**Deliberately not built, stated rather than silently narrowed**: no correction path for a wrongly
attached invoice (a second attach is refused outright, matching this codebase's own "no edit-in-
place" rule for rescale events and documents — a real mistake needs its own void-and-reattach path
built, not invented on the spot); CON-13's automatic overdue/warning/suspended progression is not
wired to any job — `recordPayment` only ever sets `paid`, so a real defaulting society does not get
auto-suspended by this pass, which was not asked for and is a materially bigger, more consequential
piece of automation than "let ops upload the invoice they already have."

**Verified 18/19 in a browser, using the real sample invoice's own numbers throughout** (the one
failure was a test's own insufficient wait before checking rendered text — confirmed by re-running
with a longer wait and getting the exact expected sentence; every database-level assertion in the
same run passed on the first try): ops attaches FT/2026-27/055 at ₹16,579 against a ₹14,050
computed total and it reconciles as matched (the exact GST arithmetic proven, not just accepted);
ops is never offered Release; the accountant is, and releasing sets both the calculation's and the
invoice's own `releasedAt`; the resident portal shows the real amount, dates and a Pending chip;
recording a payment flips it to Paid on both the admin and portal screens. 810 unit tests (17 new),
`tsc`/`lint`/`build` clean, zero console/page errors. Migration `20260912020000_add_billing_
portal_grant` is purely additive (one enum value). Not yet deployed — this branch is not merged.

## The inspection form redesigned around what a visit actually knows, and when (2026-09-12) — user-caught, real screenshot

**The report, verbatim in parts**: "too big a form for fields that are mostly decided already,"
society should be "a typable dropdown," selecting it should move focus to a "circuit drop down not
Area," month and date/time are "already displayed and fixed unless purposely clicked on... edit,"
and "Society representative and number of lights checked should be part of the final submission
not the start of process... should itself fetch from the representative light count of that
circuit... once this form is saved the next two fields should appear with a submit button." All
correct, and the fix is a real two-act redesign, not a cosmetic pass — matching how a visit
genuinely unfolds: who/where/when is known on arrival, the checklist and the tally are only known
once the walk-through is done.

**Filing is now `startInspection` then `finalizeInspection`, not one action.** `Inspection.
totalLightsChecked` became nullable — a row with it still null is a draft, in progress, the same
"absence of a value is the state" rule this codebase already uses for `voidedAt`. `startInspection`
claims the (society, area, period) slot and captures the header; `finalizeInspection` writes the
checklist and the two summary figures once the visit is actually over. The detail page reads which
act is due: a draft renders the finalize form directly (so refreshing mid-visit resumes exactly
where the inspector left off, never a blank retry); a finalized one renders the read-only summary,
unchanged from before. Voiding works at either stage — a draft abandoned mid-visit is struck through
exactly like a finished one, same reason recorded either way.

**`Inspection` gained a `circuitId`** (nullable, `onDelete: SetNull` — a later-voided circuit must
not take the visit's own record down with it), because most real visits are about one. Picking a
circuit **derives `area` from it server-side** (`circuitLabelOf`, the same label the meters and
demo-report screens already use) rather than asking the operator to retype what the circuit already
states, and prefills **Total lights checked from the circuit's own `representedLightCount`** —
CON-11's already-computed extrapolated population, not a second hand-typed guess at the same
number. A "No specific circuit (whole society)" option keeps the old free-text Area path for a
general common-area check that isn't tied to any billed circuit.

**Society is a real typeahead, not a 22-row `<select>`** — `src/components/search-select.tsx`, a
small combobox (own component, not the archived app's `FilterCombobox`, which filters a list of
plain strings rather than committing an id — this one had to resolve to a real society id so the
circuit list can be filtered by it) with `role="combobox"`/`listbox` and arrow-key navigation.
Choosing a society **auto-focuses the circuit select** — the one autofocus chain actually asked
for, not extended further into fields that are usually left at their default.

**Month and inspection time are closed, prefilled facts, not open inputs** — `src/components/
click-to-edit.tsx`, the same shape this codebase already uses for a benchmark override or a
meter-install-date correction (closed by default, an explicit "Edit" reopens it prefilled): an open
editable field defaulting to "now" reads as a blank waiting to be filled in, not a sensible default
already chosen, which is exactly the user's complaint.

**A real Server/Client boundary bug found building this, the fourth time this shape has bitten**:
importing `circuitLabelOf` from `@/lib/meter-view` into the new Client Component form pulled the
whole Prisma/pg client into the browser bundle and failed the build outright — `meter-view.ts`
imports `db` for its OTHER exports, and importing anything from a module drags its whole import
graph regardless of which export is actually used. Split into `src/lib/circuit-label.ts` (zero
imports, safe from either side of the boundary), with `meter-view.ts` re-exporting it so all dozen
existing call sites keep working unchanged.

**Verified 18/18, 8/8 and 2/2 in a browser**: the typeahead surfaces Ace City on a partial query and
commits a real id; focus lands on the circuit select afterward; picking the real "Basement" circuit
states its 96-metered/2,508-represented figures and removes the free-text Area field; Month and the
inspection time render as fixed text until Edit is clicked, each opening the right input prefilled;
starting the visit lands on a draft showing "In progress" with Total lights checked already reading
2508; finalizing with one faulty fixture produces the same finalized summary as before, confirmed
against the row (`circuit_id` and the finalized total both stored correctly). A duplicate slot and
a stripped `manage_survey` permission are both still refused at start, exactly as before; a **draft**
inspection can be voided (blank reason refused, a stated one accepted) and never surfaces on the
portal's Documents page, which now filters to finalised (non-null) visits only. 19 unit cases across
the two split validation functions (`refuseInspectionStart`/`refuseInspectionFinalize`), suite at
812, `tsc`/`lint`/`build` clean. Migration `20260912040000_inspection_circuit_and_draft` is purely
additive (one nullable column, one now-nullable column, one FK, one index) — safe as a straight
ALTER since the feature had only been live for hours with nothing filed on stage. Not yet deployed.

**Two further simplifications, same day, both user-caught from real screenshots.** First: "why you
display the location field at all? the user have to select the circuit anyways" — the free-text
Area field (kept, at that point, for the no-circuit case) is gone entirely. A circuit still derives
its own label server-side; "no specific circuit" now means area is simply `""` ("whole society"),
nothing left to type either way — removing the field that only sometimes existed, which was the
actual "form changes shape" oddity being reported, not a missing feature. Second: "inspector name
and contact doesnt need to asked for, its the user who has logged in" — both are now derived from
the signed-in account (`admin.name ?? admin.email` / `admin.email`, no phone number exists on
`AdminUser` to use instead) inside `startInspection` itself; the form states who it will be
recorded against rather than asking. The detail page's separate "Filed by" line was dropped too —
once the inspector IS the filing account by construction, showing both was pure redundancy, not two
facts that could ever disagree.

**A real hydration bug found by the e2e while testing this**: the form's Month/date-time defaults
were computed by `new Date()` inside the Client Component's own `useState` initializer, which runs
once during the server render and again during client hydration — on any request that straddles a
minute boundary the two disagree, and React reports it as a genuine hydration mismatch (surfaced as
a console error, which the suite's own "zero console errors" check caught). Fixed by computing `now`
ONCE in the Server Component page and threading it down as `initialPeriod`/`initialInspectedAt`
props — the client never independently calls `new Date()` for its starting value at all.

Re-verified 20/20, 8/8, 2/2, all clean including zero console errors this time.

## The finalize screen made mobile-first, not a shrunk desktop table (2026-09-12) — user-caught, real screenshots

**Reported with two phone screenshots**: the fixture table's columns ran off the right edge
("REPLA[CE]" cut off, the sensor `<select>` reduced to an arrow with no visible value), and
separately, "things that wont take more then a line are taking almost 1/3rd of the space" — a whole
`Card` spent on a single "Inspector: X" line, three full-width stacked tiles for three short
numbers. Both real: an inspector does this walk on their phone, so a layout that only works on a
wide screen is not a secondary concern here — it is the primary one.

**The fixture table became a stack of small cards, not a narrower table.** A six-column table has
no honest way to fit a phone width; the fix is not "make the columns thinner," it's "stop using
columns." Each fixture is now its own bordered block — Location, then Sensor paired with the two
checkboxes (their own words, "Physical damage"/"To be replaced", never bare boxes with a header
naming them three inches away), then Remarks — every field still carrying a real `<label>` (this
codebase's own standing rule: a placeholder alone disappears the moment a field has a value).
Read-only display (a finalized inspection's own fixture list) got the matching treatment: each
fixture as one compact block — a title line with its sensor chip, a second line naming damage/
replace/remarks only when any is actually true — instead of the same six-column table repeated
read-only.

**The "Visit" card is gone — folded into the page header's own subtitle line.** Inspector, and for
a finalized visit the society representative too, are now one clause each in the subtitle Next.js
already renders beside the title, rather than a whole elevated `Card` (title + padding + border)
built to hold a single sentence. The three summary tiles (checked/faulty/faulty %) now use this
codebase's own `StatRow`/`Stat` primitives (a container-query grid already used elsewhere, e.g. the
billing board) instead of a bespoke `sm:grid-cols-3` — the shared component already collapses to
two columns rather than three stacked full-width cards, which was the actual complaint.

**Verified 11/11 at a real 390px viewport**: no horizontal page overflow at any point — before
adding a fixture, with an open fixture card, and with real text typed into every field; no separate
"Visit" heading exists anywhere on the page; Location/Sensor/Remarks each carry their own visible
label; both checkbox captions render in full, nothing truncated. `tsc`/`lint`/`build` clean, 816
unit tests (unaffected — this was presentation only, no action or validation logic changed). Not
yet deployed.

## Invoices can be voided and reattached (2026-09-12) — user-asked, "anything more to implement?"

**The correction path Billing's own launch entry named as deliberately unbuilt** — "no correction
path for a wrongly attached invoice... a real mistake needs its own void-and-reattach path built,
not invented on the spot" — built the same shape as every other soft-delete correction in this
codebase (a rescale entry, a StoredDocument version): void, never edit in place.

**`BillingInvoice.monthlyCalculationId` is no longer `@unique`** — a plain unique constraint cannot
hold a voided row's history AND admit a fresh live one for the same month, so it is replaced by a
partial unique index (`WHERE voided_at IS NULL`), the identical shape `meter_alerts_open_unique`
already uses in this schema: at most one LIVE invoice per calculation, enforced by Postgres, not by
an application check a race could beat. `MonthlyCalculation.invoice` became `.invoices` (plural)
everywhere it's read; every action that used to `findUnique` by the calculation id now resolves
"the live one" through a single shared `liveInvoice()` helper, so there is exactly one place that
decides what "the" invoice for a month means.

**Void is refused once the month is RELEASED (GATE-02)** — extended from circuits and documents to
this artefact: past release, the invoice is what the society was actually billed on, and voiding it
would silently unmake that record. Checked against `calc.status`, not the invoice's own `status`
field, since the two are set in the same transaction and the calculation's is the one every other
gate in this codebase already reads. Refused with a stated reason requirement, matching every other
void in this schema — a blank reason is indistinguishable from an accident nobody explained.

**Voided invoices are never hidden** — a collapsed "N voided attaches — kept as history" disclosure
on the invoice panel names who voided each one, when, and why, the same "struck through, never
erased" rule as a removed circuit's own registry disclosure.

**Verified 15/15 and 4/4 in a browser, against a real fixture (not the sample invoice's own real
GST arithmetic figures) rather than a mock**: an invoice attaches and reconciles as matched; voiding
without a reason is refused; voiding without the ops permission is refused server-side (the
permission stripped in Postgres behind the open form — the refusal proven by the log line and the
row staying untouched, not by a hidden button); voiding with a reason frees the slot, and a
corrected invoice attaches into it — two rows exist afterward, exactly one live. **GATE-02 checked
through a path the client cannot pre-block**: a released calculation's invoice row was forced back
to `attached` status directly in Postgres so the Void control would render at all, then clicked —
the server still refused, naming the release, with nothing written. 4 new unit cases
(`refuseVoidInvoice`), suite at 816, `tsc`/`lint`/`build` clean. Migration
`20260912050000_invoice_void_and_reattach` drops one plain unique constraint and adds a partial one
plus three columns — safe, since Billing had not been live long enough for any real invoice to
exist yet. Not yet deployed.

**A note on this verification pass**: the local Docker Postgres and its data had been lost entirely
between turns (the daemon was not running and held no containers, volumes or images at all) — a
fresh container was created and rebuilt via `prisma migrate deploy` alone, which is exactly the
"data ships with the migrations" design decided on 2026-08-27: all 19 real societies, their
circuits, demos and contracts came back byte-for-byte from tracked migrations with no manual
restore step. Portal accounts and passwords (deliberately never migrated, per that same decision)
were absent, which only affected one already-skippable portal-display check.

## Monthly inspections: the paper checklist, digitised (2026-09-12) — user-asked, real paper form supplied

**The other half of "both in parallel."** Asked alongside Billing, from a photo of FirsThing's own
paper form — "MOTION SENSOR LIGHT – QUICK INSPECTION CHECKLIST" — with Society/Area/Inspection
Date-Time/Inspector fields, a checklist recording only faulty or notable fixtures (Sr, Location,
Sensor OK/Full/Dim/OFF/Flicker, Physical damage, Action-Replace, Remarks), a Total-Checked/Faulty
summary, and two signature blocks. Built as `Inspection` + `InspectionFinding` (migration
`20260912030000_add_inspections`, purely additive, no existing table touched).

**The checklist's own scope is the schema's scope, not a simplification of it**: `Inspection`
records the header fields and the summary's `totalLightsChecked` (the one figure that has to be
typed — nothing else on the row can derive it); `InspectionFinding` rows are the checklist table
itself, one per Sr line, and there is deliberately no row for a healthy fixture, matching the paper
form exactly. The faulty count is **never stored a second time** — `src/lib/inspection.ts`'s
`inspectionSummary()` derives it as `findings.length` everywhere it's shown, so it can't drift from
the paper form's own two independently hand-filled numbers the way a duplicated figure eventually
does in this codebase.

**One slot per (society, area, period)**, `area` defaulting to `""` (whole-society) rather than
nullable — a nullable column would let Postgres admit unlimited NULL "duplicates" past the unique
index, the same reasoning this codebase already applies to normalised dedupe keys elsewhere. A
second inspection for a slot already filed is **refused, not silently duplicated** — this repo's
standing rule for exactly this shape (duplicate societies, duplicate circuits) — naming the
existing filing and pointing at voiding it first if it was filed in error.

**Filing is field work (`manage_survey`), voiding is operations-only** — the same asymmetry as
`circuit-void.ts`: recording a visit is the inspector's or engineer's own job (the account team
already covers this via `AdminTeam.inspection`/`engineering`), but striking a filed record is a
bigger act than filing one. Void is soft — `voidedAt`/`voidedById`/`voidReason`, required — the
row and its findings survive struck through rather than erased, matching every other "a society
could dispute this" record in this schema. `src/lib/inspection.ts` (`refuseInspectionSave`,
`refuseVoidInspection`) is the pure decision module, the Server Actions
(`src/app/admin/inspections/actions.ts`) a thin `resolveAdmin()` + typed-error shell around it —
this codebase's standing convention, and deliberately not `requireAdminPermission()`, which throws
and would hand a legitimately-blocked inspector an opaque production digest instead of a sentence.

**A real timezone bug found by the e2e, not by inspection of the code**: the capture form's
`<input type="datetime-local">` produces a bare `"YYYY-MM-DDTHH:mm"` string with no timezone
designator, and parsing that directly with `new Date(...)` is locale-dependent — Node read it as
the server's own local time rather than the neutral UTC storage this codebase's own rule uses for
"typed by a person" fields (every date-only input already appends `T00:00:00Z` for exactly this
reason; the datetime-local field simply hadn't been swept the same way). A typed 10:30 visit was
silently stored and re-rendered as 05:00 — the exact 5.5-hour IST/UTC gap this file's own
"stamped by a machine → IST, typed by a person → UTC read" rule exists to prevent, just on the
write side rather than the display side for once. Fixed by appending `:00Z` before parsing, the
same shape as every other person-typed date in this codebase.

**The portal surfaces the latest live inspection on the existing Documents page** (reusing the
`documents` grant rather than adding a new one — this is a filed report in the same sense as a
savings or demo report), showing the visit date, inspector, the checked/faulty tally, and the
faulty-fixture table itself — a voided inspection is excluded by the same query filter the admin
list uses, so a struck-through record never resurfaces as the "current" one on a resident's screen.

**Deliberately not built, stated rather than silently narrowed**: no photo/signature capture (the
paper form's two signature blocks and stamp are not digitised — there is no file-storage field on
either model yet, and adding one without a real upload flow would be a stub); no monthly-reminder
or scheduling automation (the existing `ScheduledEvent` module could carry this, the same way a
survey visit or light replacement does, but nothing asked for it yet and it's a materially bigger
piece of work than digitising the form); no back-office notification when a month's inspection is
overdue for a society.

**Verified 24/24 in a browser, against a real society (Ace City)**: the list and new-inspection
form render; two faulty fixtures are recorded with sensor status, damage/replace flags and remarks,
and the detail page's total/faulty/percentage figures and the fixture table match exactly;
`totalLightsChecked` and the finding rows are confirmed by direct database query, not just the
screen. **Both refusals were driven through paths the client cannot pre-block**: a duplicate slot
for the same society/area/period is refused server-side with nothing written; `manage_survey`
revoked in Postgres behind the open form is refused by name (rather than a thrown 500), with
nothing written, then restored. Voiding without a reason is refused with the row left live; voiding
with one stores `voidedAt`/`voidedById`/`voidReason`, the findings survive, and the list's own
Voided chip and the detail page's ribbon both reflect it. The portal's Documents page shows the
latest live inspection's own fixture, correctly stating "1 of 30 faulty." One test-harness note,
the same class already recorded repeatedly in this file: the first pass on the void-with-a-reason
check failed on an 800ms wait under the full suite's load and passed cleanly at 2.5s — a database
query confirmed the write had in fact already landed, so the fix was the wait, not the app.
18 new unit cases (`tests/inspection.test.ts`), suite now 811 passing across 48 files,
`tsc`/`lint`/`build` clean. Not yet deployed — this branch is not merged.

## Inspection photo capture: the signed checklist's own evidence (2026-09-12) — user-asked, closing a gap the inspection build named honestly

**One of four items from a single bundled instruction** ("Inspection: no photo/signature
capture... would need a new upload flow, no infra for it yet... build it"), the other three being
AUTH_SECRET rotation (done, see Current Blockers), the SPIKE-02 DPDP question (answered, no code),
and the bucket-policy narrowing (explicitly deferred by the user — "its fine for now").

**The gap was named honestly the same day it was created** (the "Deliberately not built" line in
the section above, written a few hours earlier): the paper form's two signature blocks and stamp
were never digitised, and there was no file-storage field on `Inspection` at all. This closes
exactly that, reusing the presigned-PUT infrastructure this codebase has had since 2026-08-05
rather than inventing a second upload pattern.

**`Inspection.evidencePhotoKey`** (migration `20260912060000_add_inspection_evidence_photo`,
purely additive) — one field, one photo, covering both signature blocks and the stamp in a single
frame, per the paper form's own layout. A new `DocType` member, `inspectionEvidence`
(`document-keys.ts`), files it under the same public `Documents/{Society}/{YYYY-MM}/Inspections/`
tree every other filed document uses — `SignedChecklist` as its label — so the resident portal can
link to it directly with no separate signed-GET plumbing, matching this project's existing
public-read call for the `Documents/` tree (not the private `Ingest/` prefix, which is a different
sensitivity class).

**`getInspectionEvidenceUploadUrl`** is its own action (`src/app/admin/inspections/actions.ts`),
not routed through the generic `admin/uploads.ts` — that file's permission map still lists
`inspectionEvidence` for exhaustiveness, but the actual presign refuses on the inspection's own
state (`resolveAdmin()` + typed errors, this codebase's standing convention over
`requireAdminPermission()`'s throw): only an image content-type, only before the inspection is
finalised, never against a voided one. `finalizeInspection` stores whatever key the client
presigned, or `null` if the inspector chose not to attach one — the photo is optional, since not
every visit has a representative present to sign.

**Both read surfaces show it**: the admin detail page's "Signed checklist" line and the portal
Documents page's "Latest inspection" card each render a "View the photo" / "View the signed
checklist" link when the key is present, and neither otherwise — a visit with no photo shows
nothing rather than a broken or placeholder link.

**Verified end to end in a browser (11/11), against the real S3 bucket, not a mock**: an inspector
account filed a fresh visit, chose a photo, and the client presigned → PUT'd → finalised in
sequence; the admin detail page's link resolved to the exact
`Documents/{Society}/{YYYY-MM}/Inspections/..._SignedChecklist_..._{inspectionId}.jpg` key shape;
an unauthenticated `fetch` of that URL returned **200** (the public-read policy, proven live, not
assumed); the same key appeared on the portal Documents page's "Latest inspection" card logged in
as the society's own office-bearer. Zero console errors, zero page errors, on both the admin and
portal passes. 816 unit tests (unchanged — no new pure logic to test; the action is a thin
presign+validate shell), `tsc`/`lint`/`pnpm test`/`pnpm build` all clean. Test fixtures (3 inspection
rows created during verification) deleted via `psql` afterward; the uploaded S3 objects themselves
cannot be removed by this app's `PutObject`-only IAM credentials, the same standing limitation as
every other verification pass in this file — not added to Current Blockers separately since it is
the same already-documented class. Not yet deployed — this branch is not merged.

**Deliberately not built in this pass, stated rather than silently narrowed**: monthly-reminder or
overdue-inspection notification (the other half of the same user instruction) — this needs a new
`arrears_sweep`-style recurring job or a extension of the existing notification-derivation pattern,
a materially separate piece of work from a photo field, and is being sequenced after the Billing
CON-13 automation the same message asked for, not silently dropped.

## CON-13's suspension progression, finally wired to a job (2026-09-12) — user-asked, the last item of the same bundled instruction

**The gap named honestly at MS-08 and again when the Billing verbs were built earlier the same day**:
`recordPayment` only ever set `paid` — nothing anywhere moved a released invoice through
overdue → warning → suspended, so a real defaulting society never actually got suspended by this
system alone. The pure clock (`arrearsStateOf`, `shouldFireSuspension`) and the safety rule had
existed since MS-08 with zero callers anywhere in `src/` (confirmed by grep before writing a line).
The user's own instruction: "build it. bill will be uploaded using invoice pdf. every month at the
start. and as per the invoice due date system should start notifying and following up."

**The clock now keys off the invoice's own due date, not a fixed offset after release** — the
user's explicit words. `ArrearsInput` gained `dueDate: Date`; `arrearsStateOf` pivots off the LATER
of `dueDate` and `releasedAt`: an invoice released well before its own due date (the ordinary case
— a 15/30-day term) tracks from the due date, while an invoice released only after its due date had
already passed (a late upload) floors on release instead, so a society is never retroactively
overdue for a delay that was ops', not theirs. `not_released` is still absolute — the clock never
starts before release, whatever the due date says. 3 new unit cases in `tests/arrears.test.ts`
(now 34), including the floor case; the existing 31 kept passing unchanged by giving the default
test fixture a `dueDate` equal to its `releasedAt` (an "immediately payable" invoice), which walks
the identical arithmetic the pre-pivot tests asserted.

**The other human touchpoint CON-13 needed and didn't have**: `confirmPaymentStatus` (ops,
`src/app/admin/billing/[calculationId]/invoice-actions.ts`) stamps
`paymentStatusConfirmedAt`/`paymentStatusConfirmedById` with no payment recorded — without it, an
invoice from a society that has never paid anything would never accumulate a fresh confirmation and
could never legally be suspended, since the safety rule requires same-day-confirmed data.
`recordPayment` now stamps the same two columns in the same transaction as recording the payment
itself, on the reasoning that recording a payment against Zoho IS confirming what is true today —
so the common case needs no separate click.

**`arrears_sweep`, a new job type in `scripts/job-worker.ts`**, following the exact `run*`/
`schedule*`/`ensure*Scheduled` triplet every other recurring job here uses, with the same
`claimJob` compare-and-set and `finally`-block self-reschedule (a bad invoice must not stop the
clock for every other society). Every released, un-voided, unpaid `BillingInvoice` is re-evaluated
each pass through the same two pure functions — nothing here decides the clock, it only applies
what they already compute. `overdueTrackingAt`/`warningStartedAt`/`suspendDueAt` (present in the
schema since MS-08, "currently never written to by any code path") are written for visibility;
`status` only ever advances forward through released → overdue → warning → suspended, and never
overwrites `paid` — that transition belongs to `recordPayment` alone. Cadence: every 6 hours, since
CON-13's clock resolves by the day, not the minute.

**Visibility, wired into what already existed rather than a new screen**: the notification centre
(`src/lib/notifications.ts`) now folds overdue/warning/suspended invoices into the same feed as
meter alerts and open tickets — "derived from rows of record, no shadow table," the same call this
file already made for alerts. Unlike an alert, there's no acknowledge act for an invoice; following
up on it IS `confirmPaymentStatus`/`recordPayment`, so these stay in the feed and the badge count
until paid. The invoice detail page gained a "Following up (CON-13)" section (days until suspension,
last-confirmed date, the Confirm button); the billing board gained a small follow-up chip beside the
calculation's own Released status, read from the same `BillingInvoice.status` the sweep writes.
The portal's own invoice status chip (`STATUS_META` in `src/app/portal/billing/page.tsx`) already
mapped overdue/warning/suspended to a resident-facing "Overdue" chip and needed no change at all —
it had been sitting there since the Billing verbs were built earlier the same day, simply waiting
for something to ever write those statuses.

**Deliberately not built, stated rather than silently narrowed**: no "grant an extension" UI —
`InvoiceExtension` and `refuseExtension` exist and the sweep already sums real extension rows into
`extensionDaysGranted`, so a future action can be added with zero change to the clock, but nothing
asked for it in this pass and it's a separate act (delaying a suspension) from the progression the
user actually asked to build (triggering one). No real email/SMS delivery — ADR-008 is still
Proposed, so "following up" is the in-app notification feed plus the portal's own chip, the same
constraint every other alerting feature in this codebase has stated honestly.

**Verified against the real Postgres database, not asserted** — a disposable `MonthlyCalculation`/
`BillingInvoice` fixture (this codebase's own established convention for testing a billing pipeline
that doesn't yet have exercisable real data) with a due date 25 days in the past and no confirmed
payment status: the running `pnpm worker` process picked up the seeded sweep job and correctly
computed phase `warning` while REFUSING suspension with `stale_payment_data` — the exact safety
rule working end to end, not just unit-tested. Confirming payment status and re-running the sweep
then correctly fired the suspension (`status: suspended`, `suspendedAt` stamped). A stress test —
manually resetting 4 job rows to `pending` at once — produced zero forked chains (three
`job.arrears_sweep_duplicate_suppressed` lines, one real run), the same guarantee ADR-006's
compare-and-set already proved for the gate-pass sweep. Recording a partial payment through the
real browser form left the invoice `suspended` (correctly not paid) while stamping the confirmation;
recording the remainder flipped it to `paid`, and a further sweep pass correctly excluded it
entirely (the query's own `status: { not: "paid" }` filter, not a special case). The board's
follow-up chip and the invoice page's "Following up" section were both driven live in a browser
(11/11 across two scripts, zero console errors) against a fixture re-pointed at a real active
contract (Gaur Saundaryam's) so the board's own contract-driven row logic — unrelated to this
change — would actually render it. All fixture rows removed by cascading delete afterward,
confirmed by count query. 819 unit tests, `tsc`/`lint`/`build` clean. Migration
`20260912070000_add_arrears_sweep_job_type` is a single additive enum value. Not yet deployed —
this branch is not merged.

## The monthly-inspection reminder, the piece deliberately deferred (2026-09-14) — closing the other half of the photo-capture instruction

**The last open item from the 2026-09-12 bundled instruction.** The photo-capture entry stated it
plainly at the time: "No monthly-reminder or overdue-inspection notification... sequenced after the
Billing CON-13 automation... not silently dropped." With CON-13's sweep committed the same day, this
closes the remaining piece.

**Deliberately a pure read, not a job.** Unlike CON-13's clock there is no state to advance here —
"has this society's inspection for the period that just closed been filed?" is a question a live
query answers for free, so there is no new `Job` type, no written column, nothing that can drift
from the `Inspection` rows it reads. `openInspectionOverdueNotifications()` (`src/lib/
notifications.ts`) checks the calendar month that has FULLY ELAPSED (not the current, in-progress
one) against every society holding an active contract — the same set `admin/billing/page.tsx`'s own
board already uses to decide who is billable. A society with one live inspection filed anywhere in
it for that period, whichever area or circuit, is not overdue; this is "did anyone visit," not a
per-circuit requirement. Picking an arbitrary day-of-month to flag the CURRENT month early was
deliberately not done — a month with days still left in it isn't overdue, and inventing a threshold
nobody asked for would be exactly the kind of undocumented drift `AGENTS.md` warns against.

**Folded into the existing notification centre, not a new screen** — the same "derived from rows of
record, no shadow table" call this file already made for meter alerts, then again for CON-13's
invoices two days ago. `unreadNotificationCount()` and `openNotifications()` both gained this third
source, summed alongside alerts/tickets/invoices; there is no acknowledge act, matching invoices —
following up on an overdue inspection IS filing it, so it stays in the feed until it is.

**A real, if small, pre-existing gap surfaced by adding a third non-meter kind to a
meter-alert-shaped screen, and fixed in the same change**: `/admin/notifications` had hardcoded
"Open meter →" on every row and a `n.kind === "offline" ? "bad" : "warn"` tone check — both
correct for every kind that existed when the billing notifications were added two days ago, both
silently wrong for them (a billing row said "Open meter →"). Generalised to `notificationTone()`/
`notificationActionLabel()` keyed off `kind`, and the `Acknowledge` button — which calls an action
that does a real `db.meterAlert.findUnique` and would correctly-but-confusingly refuse "That alert
no longer exists" against an invoice id or a synthetic inspection key — is now offered only for the
three kinds that are genuinely `MeterAlert` rows.

**Verified in a browser against the real dataset (11/11 across two scripts, zero console errors)**:
with zero `2026-08` inspections on record, exactly the 14 societies holding an active contract each
render one "…'s 2026-08 inspection was never filed." row, correctly chipped "Inspection not filed"
in the calmer tone, offering "File it →" and no Acknowledge control; clicking through lands on
`/admin/inspections/new?societyId=…` with the society field genuinely prefilled (not merely a
correct href); filing a real inspection for one of the 14 through that exact link **immediately**
drops it from 14 to 13 rows on a fresh load — the read-time design proven, not assumed. One
harness note, the same class this file has recorded repeatedly: `body.textContent()` counted every
message **twice** (Next dev's inline RSC hydration payload duplicates rendered strings into a
`<script>` tag, which `textContent` walks) — fixed by asserting the `<li>` element count instead,
and by `waitForURL` rather than `networkidle` before reading `page.url()` after a client-side
navigation, the same RSC-timing trap recorded several times earlier in this file. All fixtures
(the one filed inspection) removed by direct query afterward, confirmed by count — back to zero
`inspections` rows, matching the branch's dormant state. 826 unit tests (unchanged — no new pure
logic; the function is a straightforward query, same class as the invoice-notification read side
it sits beside), `tsc`/`lint`/`build` clean. No schema change. Not yet deployed — this branch is
not merged.

**One environment note, not a product defect**: the local Docker Postgres container had stopped
between sessions and, once restarted, was two migrations behind (`add_inspection_evidence_photo`,
`add_arrears_sweep_job_type`) — a `prisma migrate deploy` against the already-running container
applied both cleanly with no data loss (21 pre-existing societies untouched throughout). Worth
remembering alongside this file's own "restart the dev server after any migration" rule: a stopped
container can also come back *behind* the schema the code expects, and `migrate deploy` is the fix
either way.

## Code-review pass on the three-commit session batch, and a real DEV/DB routing surprise (2026-09-14)

**A `/code-review high` over the inspection-photo / CON-13-sweep / inspection-reminder commits
surfaced five findings; all five fixed in one pass.** The load-bearing one was a correctness bug:
the overdue-inspection reminder counted a **draft** (unfinalized) inspection as "filed" — its query
filtered only `voidedAt: null`, so the moment anyone clicked "Start inspection" the society dropped
off the reminder even if the walk-through was never completed. Now requires
`totalLightsChecked: { not: null }` (finalized), the exact rule the portal's own "latest inspection"
query already used — so a started-and-abandoned draft no longer silences the monthly reminder.
The other four: a dead `ArrearsInput.paymentConfirmedAsOf` field (declared, computed via a reduce in
the sweep, passed by two callers, read by nothing — removed field, reduce and the now-unused
`confirmedAsOf` select); `previousPeriod` computing the "just-closed" month in UTC (a ~5.5h window
after each IST month start flagged a month too early — now shifts into IST first via a shared
`istMonth` helper, matching this file's "a machine instant is read in IST" rule); the two derived
notification feeds not being `cache()`-memoized (they ran twice per notifications-page request, once
for the badge and once for the list — now wrapped in `cache()`, and the badge counts them by list
length so badge and page can never disagree and the separate invoice `count` query is gone); and a
duplicate `@/lib/format-date` import.

**Verified both directions in a browser (12/12 across three scripts, zero console errors)**: with a
draft present the reminder still lists the society (14); finalizing that same draft drops it to 13;
the badge count equals the list length. `tsc`/`lint`/`build`/`pnpm test` (826) all clean.

**The surprise, and it matters for every future "local" verification**: `docker exec psql` and the
running app disagreed about how many inspections existed (0 vs 1), which turned out to be because an
**SSH tunnel `ssh -L 5433:localhost:5432 zenovaa` is bound to `127.0.0.1:5433` ahead of Docker's own
`5433→5432` mapping**. `DATABASE_URL` points at `localhost:5433`, so the app — and every
`prisma migrate deploy`/`db seed` run from this machine — connects through the tunnel to a
`firsthing_dev` database **on the `zenovaa` box**, NOT the local `firsthing-postgres` container.
The container is shadowed. So this turn's earlier `prisma migrate deploy` applied the two branch
migrations to that remote `firsthing_dev` (a dev database, distinct from stage's live
`firsthing_blueprint`), and the one test inspection created during verification lived there — it was
removed afterward (`psql -h localhost -p 5433`, confirmed back to 0). No code change; flagged for the
user, who then had the local container removed entirely (next entry).

## The local dev database was removed (2026-09-14) — user-asked, "remove the local db completely to avoid confusion"

**There is now exactly one dev database, and it is the intended one.** Reading
`scripts/db-tunnel.mjs` and `scripts/run-next.mjs` settled what the setup was always *meant* to be:
dev runs against `firsthing_dev` **on the `zenovaa` server**, reached over an SSH forward on
`localhost:5433` that `pnpm dev` opens automatically (`pnpm db:tunnel` opens it by hand). The
db-tunnel script's own comment says it outright — *"another project's Postgres already holds 5432
here… 5433, not 5432"*. The local `firsthing-postgres` **Docker container was never part of that
design** — it had been hand-created mapping `5433→5432`, so it sat on the exact port the tunnel
owns.

**The container did not merely duplicate the dev DB — it actively broke the tunnel.**
`db-tunnel.mjs`'s `isUp(5433)` guard treats "something is listening on 5433" as "tunnel already up"
and returns without opening the SSH forward. So whenever the container was running, `pnpm dev`
silently skipped the tunnel and the app talked to the **local container** (21 societies, its own
divergent data); whenever the container was down, the tunnel opened and the app talked to
**zenovaa** (22 societies). Same `localhost:5433`, two different databases, swapped by whether a
stray container happened to be up — which is precisely the "why does this table have different data
each run" confusion this removal eliminates. It is also what made this session's earlier
verification land partly on each side.

**Removed**: `docker stop/rm firsthing-postgres` + `docker volume rm firsthing_pgdata` (a stale,
migration-reproducible copy — nothing unique lost), and the tracked `docker-compose.yml` (it
described the abandoned local-Postgres approach and would recreate the shadow on `docker compose
up`). README §2 rewritten from "`docker compose up -d`" to the tunnel workflow; the `AGENTS.md`
root-files example no longer names `docker-compose.yml`. Verified after removal: port 5433 free,
`pnpm db:tunnel` opens the forward, and `select inet_server_addr()` over it returns the remote
loopback (not a `172.17.x` Docker IP) against `firsthing_dev` with 22 societies and both branch
migrations present.

**The consequence, now the documented normal rather than a surprise**: a `prisma migrate deploy`
or `db seed` run from this machine writes to the **shared remote `firsthing_dev` on zenovaa** — a
dev database, distinct from stage's live `firsthing_blueprint`, but shared, so it is not a private
throwaway. That is the intended design (the tunnel scripts are first-class, in `package.json` as
`db:tunnel`), not a hazard — it only *read* as one while the rogue container was shadowing it.
**Rule going forward: if `pnpm dev`/Prisma can't reach the DB, the tunnel is down — run
`pnpm db:tunnel` (needs key-based SSH to zenovaa); never recreate a local Postgres on 5433.**

## Mobile sign-out fixed, and the dashboard rebuilt around one bold trend (2026-09-12) — user-caught, then user-asked for more

**"profile click is not working in mobile"** — real, and worse than it sounded: below `sm`, the
avatar was `aria-hidden` with no handler at all, and the email + Sign out block was `hidden
sm:block` — genuinely unreachable, not just cramped. A mobile viewer had **no way to sign out or
see who they were signed in as**. Fixed by making the avatar a real toggle button below `sm` that
opens a small dropdown carrying both; `sm` and up keep the original always-visible layout, since
nothing was broken there. Verified by actually signing out and re-requesting `/portal` afterward —
the session was genuinely ended, not just navigated away from.

**"i wanted to see some major changes... i dont see any difference even on mobile"** — fair: the
prior session's additions (a fixture-verification line, a mobile quick-actions row) were real but
subtle. This is the substantial pass: the dashboard's two medium "Electricity savings" / "Water
monitoring" cards, which repeated the same numbers at roughly the same size, are now ONE bold
"This month" hero (46px headline, up from 38px in a half-width card) carrying a **real
month-over-month trend** — "↑ 20.0 pts vs last month", computed from stored daily readings
(`monthlyTotals()`, a new pure function in `portal-energy.ts`, 5 unit cases), never a decorative
arrow with nothing behind it. Below it, a merged "System status" card replaces the separate meter-
and tank-reporting lines that used to live in each of the two old cards.

**What this deliberately did NOT do, stated rather than silently applied**: no icon bubbles, and
tone still tints only figures that need attention. Both are a considered, already-documented rule
(`Stat`'s own comment in `src/components/ui.tsx`, from a 2026-08-21 audit: "a green number carries
no information the absence of amber does not already carry") — this pass changed prominence and
added a real trend, not the underlying vocabulary, and says so rather than quietly overriding
settled work.

**Verified 13/14 in a browser** (the one failure was my own check's strict-mode ambiguity — two
elements matched "the email text", one of them the hidden desktop block — not a product bug,
confirmed by a follow-up check reading each match's own visibility): the hero shows the fixture's
real 70.0% with the correct real delta; the merged status card replaces both old headings; the
mobile dropdown opens, shows the email, and its Sign out control actually ends the session. 776
unit tests (11 new across two files), `tsc`/`lint`/`build` clean, zero console/page errors.

## The two pending disclosures built, and a real Server/Client boundary bug found doing it (2026-09-12)

**Both items from the research's own "still open" list, built on request**: the fixture-count
re-inspection date on Electricity (IPMVP's own rule — a sampled/extrapolated figure needs periodic
confirmation the fixtures still exist), and a mobile-only quick-actions row on the dashboard (the
one idea from the reference mockup not already met by the existing build, scoped to mobile since
the sidebar already covers desktop).

**Fixture verification date**: `lastVerifiedAt()` in `benchmark-rescale.ts` replays the same
live-events rule `effectiveBaselineAt`/`effectiveLightCountAt` already use, but surfaces the DATE
rather than the arithmetic — the latest live rescale event's `effectiveDate`, or the circuit's own
`lightReplacementDate` (commissioning — CON-19's pivot day, when fixtures were actually installed
and counted) if none has ever fired. `PortalCircuit.lastVerifiedAt` and one line on the circuit
table: "Fixture count last verified 04-10-2025." 6 new unit cases.

**Mobile quick-actions row**: `src/app/portal/portal-nav-entries.ts` is a new, deliberately PLAIN
module (no `"use client"`) holding both the module→icon map and `portalNavEntries(grants)` — the
same list the sidebar has always built, now factored out so the sidebar (`layout.tsx`) and the
dashboard's new row (`page.tsx`) read one list instead of two hand-written copies that can drift,
the exact class of bug this codebase has hit before. The row itself is `lg:hidden`, matching
`nav-shell.tsx`'s own collapse breakpoint exactly, so it is never visible alongside a fully open
sidebar — deliberately not built for desktop, where it would only duplicate the sidebar.

**A real bug, not HMR staleness, found building this**: importing `PORTAL_NAV_ICONS` into
`page.tsx` (a Server Component) from `portal-shell.tsx` (`"use client"`) crashed every portal
dashboard load with `Element type is invalid... got undefined` — confirmed by a full `.next` wipe
and dev-server restart, which did NOT fix it, ruling out staleness. Next treats every export of a
`"use client"` file as an opaque client reference, even an inert value like an icon component —
`portal-shell.tsx`'s own pre-existing comment already stated the REVERSE of this exact rule
("the icon components live here because a Server Component cannot pass component references across
the boundary"), which is what made the direction of the mistake easy to place once found. Fixed by
moving the icon map into the new plain module, imported by both the client sidebar and the server
dashboard — the general fix for this class: a value two Server/Client-mixed callers both need
belongs in a plain module, never in whichever one happened to need it first.

**Verified 13/13 in a browser**: the commissioning-date fallback and the rescale-event date both
render correctly (a fixture with a real rescale event confirmed via direct query, not just the
screen); the mobile row offers exactly the granted modules with no self-link back to the dashboard,
sits inside a 390px viewport; the same row is provably absent at 1440px while the sidebar still
carries the identical link. 771 unit tests (6 new), `tsc`/`lint`/`build` clean, zero console/page
errors. Not deployed — this branch is not merged.

**Noted, not built**: the user said flow-meter data is coming soon, which would make specific
energy (kWh/m³) a legitimate, disclosable claim per the research's finding #4 — nothing built
against it yet, deliberately, since there is no schema, vendor shape or sample file to build from.
Same rule this codebase has followed every other time a new data source arrived.

## Portal disclosure: what a circuit represents, and which tower a tank is in (2026-09-11/12) — researched, branch `portal-redesign`

**The ask combined two things**: a deep-research pass on how to present verified savings and live
tank levels to a lay RWA committee, then "/design... improve/rebuild our customer portal, keep the
same colour combination." Done as: a research doc
([docs/engineering/16-portal-disclosure-research.md](docs/engineering/16-portal-disclosure-research.md)),
honest about which findings are adversarially verified (angle 1, M&V disclosure — IPMVP/ASHRAE/
FEMP, 13 confirmed claims) and which are sourced domain judgment (angles 2-5 — two research runs
each hit a session or weekly limit before verification reached them). Everything from here on is on
its own branch, per the user's explicit instruction.

**Two real, well-evidenced gaps found and closed, both disclosure/information-architecture fixes on
already-approved screens rather than a visual redesign** (stated to the user as the reason a canvas
pass was not attempted — see the doc's own closing section):

1. **The portal's Electricity page showed only the metered light count, never what it stands in
   for.** IPMVP's own worked example is a lighting retrofit, and its Transparent principle requires
   the extrapolation basis be disclosed to the party being billed — this portal computes ₹ against
   `representedLightCount` (CON-11) but only ever showed `meteredLightCount`, so a resident reading
   "50 lights, ₹X saved" had no way to know X was computed as though the whole society's 2,000
   lights behaved like those 50. `PortalCircuit.representedLightCount` now surfaces alongside the
   metered count; the circuit table states both ("50 metered — standing in for 2,000 across your
   society"), and one sentence — shown only when a circuit's populations actually differ — separates
   what the kWh cards describe (the metered circuit only) from what the ₹ card describes (the whole
   society). Verified against RG Residency's own real circuit as well as a fixture: the real row
   read "69 metered — standing in for 1,444" without any code path having been written for that
   specific circuit, confirming the fix generalizes.
2. **A tank's tower/building was only readable by parsing its free-text device name.** The user
   asked explicitly for setup-type-then-location grouping; SCADA/HMI practice (ISA-101) agrees a
   multi-asset display groups by what an asset does and then by where it is. `WaterTank.location`
   is new (migration `20260912010000_add_water_tank_location`, nullable, same pattern as the
   existing `setupType`), with a matching back-office control (`setTankLocation`, mirroring
   `setTankSetup` exactly) and a portal sub-grouping: each setup group now reads its own location
   sub-headings when more than one location exists, and none at all when it doesn't — a single
   Domestic tank is not told it is in a group of one.

**What was deliberately not claimed or built, stated rather than silently skipped**: no water-
savings figure was added — the platform is monitor-only (INV-08), and the research confirmed the
existing conservative position (levels and sensor health, never a "saved" figure) is the correct
one absent flow metering; a full canvas-based visual redesign, since the concrete findings were
disclosure fixes on existing, already-approved layouts, not new screens needing a visual-direction
decision.

**Verified 9/9 in a browser** against a fixture built for both changes plus RG Residency's own real
circuit and tank: the admin tower/building field renders and round-trips; the portal sub-groups
Domestic into Tower A / Tower B while a lone unlabelled STP tank renders no spurious sub-heading;
the electricity page states both light counts and the kWh/₹ population-mismatch sentence. 765 unit
tests (7 pre-existing skips), `tsc`/`lint`/`build` clean, zero console/page errors. Not yet deployed
to stage — this branch is not merged.

## "All devices" was counting the deleted ones (2026-09-10) — user-caught, from the chips themselves

**The screenshot did the diagnosis**: Assigned 28 · Needs attention 6 · Not assigned 7 · All
devices 45 · Removed from account 10. Those do not reconcile — 28 + 7 is 35, and All was still
counting the 10 deleted devices. **"All devices" now means all devices still in the account**,
and the chip is named for what it holds: **Deleted meters**, with the row reading "Deleted from
the account 08-09-2026".

**The one exception is the user's own, and it is the right one**: a deleted meter STILL BOUND to
a circuit stays under **Assigned**, because it is still what that circuit bills through. It
stays in Needs attention too — billing through a meter the account no longer has is a fault
somebody must see, and hiding it is the dead end this project keeps fixing — but Assigned is
where the inventory is read, so that is where it has to appear.

Verified 20/20 locally on a fixture holding one deleted meter of each kind (the counts
reconcile, neither leaks into All devices or Not assigned, the bound one appears under Assigned
marked deleted and dated, a device that comes back leaves the deleted list), and 9/9 on stage
read-only: **All devices 35 + Deleted 10 = the whole 45 mirror**, every deleted row says so, and
each chip lists exactly the number it claims.

**What the change surfaced on stage**: Assigned went 28 → 31, because three deleted meters are
still attached to a society — Amrapali Princely Estate, Indiabulls Centrum Park, and Ace City's
Tower G lift. **None is on a circuit and all three hold zero hours of readings**, so nothing is
billed through any of them and no history is at risk. (Stated wrongly at first as "three
circuits are bound to meters that no longer exist", which is a materially different and more
alarming claim; checked against the rows and corrected.)

**The row's own warning was making the same mistake**, and that was a real defect: `assigned`
means *a circuit OR a society*, but the warning read "Still bound to a circuit — no further
readings will arrive from it" for either. It says which it is now — a circuit-bound one names
the circuit and that it is billed on those readings; a society-only one says plainly that
nothing is billed through it. **The shape, again**: a flag that merges two relationships will
eventually be rendered as a sentence that is true of only one of them.

## A meter is an asset with a lifecycle, not a pointer at one society (2026-09-09/10) — user-specified, researched first

**The ask**: "Sometimes meters are reused. removed from one society and installed in another. when
done so the name of the meter is changed… there will always be history of a meter a lifecycle…
readings are linked to meter id directly and society indirectly." Researched against the industry
before designing, and the user's proposal turned out to be the industry's own model.

**What the research settled, and what each finding decided** (`src/lib/meter-installation.ts` carries
the same list at the point it matters):
- **The metering point and the meter asset are different entities.** IEC CIM (via Netbeheer NL) and
  Green Button/ESPI both hold a `UsagePoint` distinct from the meter measuring it — ESPI binds the
  revenue relationship to the ServiceDeliveryPoint rather than to the meter, and CIM's UsagePoint
  carries `isSdp`. `Circuit` is our metering point; `MeterDevice` is the asset. The API does give a
  stable identity — `ewelinkDeviceId`, which the sync already keys on — so a rename on reuse changes
  the label, never the identity.
- **The link is an EFFECTIVE-DATED interval**, not a pointer. UK settlement (REC/MHHS) keeps, per
  metering point, a meter history of instances each carrying Meter ID, Install Date and Remove Date.
  That is `MeterInstallation`: one row per stay, half-open `[installedAt, removedAt)`.
- **A meter exchange sets the outgoing Remove Date EQUAL to the incoming Install Date**, so the
  series has no gap. A move here writes exactly that — one instant closes one stay and opens the next.
- **A reading record carries BOTH the point and the device**: the NEM's own record has `NMI` and
  `MeterSerialNumber` as separate fields, and Oracle MDM stores measurement against the device
  channel and resolves the service point at usage-calculation time. So `MeterHourlyReading` stays the
  meter's own unbounded record, `MeterReading` gains `meterId` beside its `circuitId`, and the
  projection between them is where the interval decides the circuit.
- **Removal is a soft delete in the central registry, never a physical one** — removed meters and
  removed asset-provider records are flagged inactive and retained. Which is what this build already
  does everywhere else, and is why a stay is closed rather than deleted.

**One meter per circuit is a deliberate NARROWING of the UK rule** (which only forbids two instances
of one serial on a point, and lets an MPAN hold several meters): CON-11 makes the circuit the billing
grain, so two meters on one circuit would be two sources for one billed figure INV-02 cannot resolve.
**Both overlap rules are Postgres exclusion constraints** (`EXCLUDE USING gist` over a `tsrange`,
`btree_gist`) rather than application checks — two concurrent assignments both find nothing and both
insert, and an application check cannot win that race. `refuseOverlap` exists to refuse in WORDS
before the constraint refuses in a 500.

**The projection is where reuse stops being a data-loss bug.** `meter-billing-handoff.ts` now reads
only the hours falling inside a stay on THIS circuit; everything else is counted and reported as
`outsideStays` rather than silently attributed. Proven by simulating a reuse: **2,750 hours were
excluded** as outside the stay, the new circuit received only days from the move date, and the old
society's 265 days / 1563.7200 kWh were untouched.

**A day with no covering stay is not an error and never an estimate.** It stays in the meter's own
store and enters no circuit — we have the reading, we simply have no installation saying whose it was.

**The backfill is lossless by construction**, per the user's own instruction for old history ("keep
the data as it is. linked to meter but a single society which it currently attached to"): each stay
opens at `LEAST(min(hourly day), assigned_at, created_at)`, so no existing reading can fall outside
its own stay. It carries `startInferred`, and the screen says **"Start taken from its earliest
reading — this meter predates the installation record"** rather than presenting a derived date as a
stated one.

**Screens**: the assign dialog asks when the meter went on the circuit (defaulting to today) and only
once a circuit is chosen — before that there is nothing to date; a move asks why it left the last
one; and the meter page gains "Where this meter has been", each stay with the days actually billed
under it.

**Verified 14/14 twice through the browser**, 772 unit tests (10 new), `tsc`/`lint`/`build` clean.

**Deployed to `stage.firsthing.earth` (2026-09-10, `c04cb42`).** Both migrations applied; the
backfill produced **21 stays for stage's 21 assigned meters**, every one opening exactly at its
meter's earliest hourly reading (**0 late starts**, so nothing existing fell outside its own stay),
all 3,278 `meter_readings` rows carrying their `meter_id`, and both exclusion constraints present.
Verified over the public HTTPS path 14/14 with zero console errors, writing nothing — the lifecycle
card renders on a real migrated meter with its inferred-start line, and the assign dialog behaves as
designed. All three job chains held exactly one pending link each through both restarts.

## The pages behind a list were never swept for ISO dates (2026-09-10)

**Found by verifying the above on stage, not by looking for it.** The date sweep opens LIST pages,
which need no id — so `/admin/meters/[id]` and `/admin/live-monitoring/[circuitId]` have never been
checked in the three rounds of date-format work, and both carried ISO dates the rule forbids: the
meter heatmap's row labels and per-cell tooltips, the daily-bar tooltips and a `09-03` axis label
that is not a format this product uses at all, the alert and event instants (machine-stamped, so IST
per this repo's own typed-by-a-person-vs-stamped-by-a-machine rule), and on the circuit page the
agreement card's two dates plus the reading window's own explanatory sentence.

The sweep now **resolves an id from real rows and opens the page behind each list** — which is what
found the second page after the first was fixed. 22/22.

**Deliberately untouched**: `day()` on the circuit page still returns ISO. Its output is a DTO key
and an `<input type="date">` value, both of which ISO is the correct shape for — the exceptions
`format-date.ts` already states.

## Demo-generated readings can be removed and re-run (2026-09-08) — user-asked

**"i should be able to delete and re insert the demo mode generated readings."** Re-inserting
already existed (the readings step's demo fill → review → save); what was missing was the delete,
which is what left Indosam holding seven generated days it could not clear.

`discardDemoReadings` is demo-mode + `manage_survey`, behind a confirmation that states the count.
Three properties carry it, and each is the difference between a reset button and a data-loss one:

- **Only demo-generated days go.** The set is defined by the stored file's own `demo-generated/`
  key prefix, which nothing but `previewDemoReadings` ever writes — so a real vendor export on the
  same circuit is not reachable from here whatever else is true. That is a property of the query,
  not of remembering to filter. Asserted by giving the fixture BOTH kinds and checking the real one
  and its raw file survive.
- **A day billed on a released calculation is never removed** (INV-03/GATE-02), and the whole
  delete refuses rather than skipping those rows — a partial reset that silently leaves the billed
  days behind is a state nobody asked for.
- **The derived figures go with the evidence.** The baseline and any window-derived benchmark are
  cleared and re-derived from what survives; a benchmark that came from the circuit's DEMOS is left
  alone, since those are a different record these readings never produced. This is the same rule the
  install-date correction had just been fixed for — *a figure derived from a set of rows must be
  re-derived when the set changes* — applied at the second write path rather than rediscovered.

**Verified 13/13 on the delete and 10/10 on the round trip.** The round trip is the part worth
keeping: delete all five generated days → the baseline clears rather than standing without evidence
→ the circuit falls back to `meter_installed`, which is a state with the window OPEN → the demo fill
is offered again → fill → review → save → the circuit holds generated readings again, still marked
as generated and still removable. Two things the driving found, neither a product bug: the fill is
gated on an open window, so a circuit whose baseline has settled correctly offers nothing (the first
fixture had a surviving real reading and was therefore the wrong shape to test with); and the fill
goes through "Review these N days" before Save, which is the same review an upload gets.

One more ISO leak fixed on the way — the reading window's own `2026-07-24 → 2027-09-07` line, which
only renders while a window is open and a fill is in progress, so neither the page sweep nor the
lint rule could see it. Found by driving the flow.

## One module owns every date shape, and eslint enforces it (2026-09-08) — user-asked, third round

**"System is still showing different date formats... there should be a global function to format
date. pass every date to that function before serving it to frontend."** Right, and the previous
round had only done half the job: it swept the ISO renders but left `toLocaleDateString` calls
scattered across seven files, each inventing its own shape — a long form on the dashboard, month
labels on the reports, chart-axis labels on the portal. And one ISO date survived the page sweep
entirely, because it is built into a STEP SUMMARY string rather than rendered as an element:
"Replaced 2026-08-01" (the user's own screenshot).

**Every shape is now a named export of `format-date.ts`** — `formatDate`, `formatInstant`,
`longDate`, `shortDate`, `monthLabel`, `monthShort`, `monthAxis`, `dayAxis`, `dayShort`,
`dayWithMonth` — so "what date formats does this product use?" is answered by reading one file, and
adding a shape is adding an export there.

**The enforcement is a lint rule, not a convention** (`no-restricted-syntax` on
`toLocaleDateString`/`toLocaleTimeString`, `src/lib/format-date.ts` exempt). A screen that reaches
for its own format now fails `pnpm lint` with a message naming the module — which is exactly the
user's "so it never changes or if changes then it changes everywhere unless an exception is added":
an exception has to be a written-down disable comment. The rule found all 12 remaining sites on its
first run. The page sweep (19 surfaces, no `YYYY-MM-DD` in any rendered text) stays as the
belt-and-braces check for strings the linter cannot see.

## Readings from nowhere, a benchmark the state ignored, and a baseline derived from the wrong days (2026-09-08) — user-caught

Three defects behind one report ("No readings have been uploaded yet — from where is the system
showing these readings?... it already shows Benchmark confirmed... and still not letting me go
through"). All three were confirmed from the rows before anything was changed.

**1. The readings are demo mode's own.** `demo-readings-2026-09-08-to-2026-09-14.csv`, stored under
`demo-generated/`, committed one minute after the meter install was recorded. The store has always
known — `DEMO_RAW_KEY_PREFIX` exists for exactly this — but nothing on screen said so, and a
generated series is otherwise indistinguishable from a vendor export. The readings section now
states how many of its days were generated rather than uploaded, and that they must not stand
behind a billed figure.

**2. The 0.0% savings was MY bug, from yesterday's install-date correction.** Those seven days were
generated as PRE-install days and the baseline (12.9545) was averaged from them; correcting the
install date to 23 July moved the pre/post boundary, so the same seven days became POST-install and
were measured against a baseline derived from themselves — necessarily zero. `correctMeterInstallDate`
now re-derives the baseline in the same transaction, clearing it when no pre-install day remains.
`recomputeCircuitFigures` was lifted out of `reading-actions.ts` into `src/lib/circuit-recompute.ts`
to be shared — **a "use server" file cannot export a helper safely**, and this is the second time
that constraint has bitten in two days. The general rule, now recorded twice over: *a figure derived
from a set of rows must be re-derived when the set changes.*

**3. A demo-set benchmark never moved the state.** `resyncBenchmark` wrote `benchmarkSavingsPct` and
left `state` alone, so a circuit whose benchmark came from its demos sat at `post_install_pending`
while every screen reading the figure said "Benchmark confirmed" — the map and the callout
disagreeing about one question, the **third** instance recorded here. The state follows the
benchmark now, in both directions, and the reverse is the half that matters: withdrawing the last
demo must not leave a circuit standing at `benchmark_confirmed` with nothing behind it. Only
post-replacement states move — a circuit whose lights are not in is not "confirmed" whatever its
demos measured.

Verified 7/7 against a fixture reproducing Indosam's exact end state (baseline averaged from the
days that are now post-install, benchmark from a demo, state stuck at pending): the demo-generated
days are named as such, no ISO date survives anywhere on the page including the step summaries, and
rejecting the only demo withdraws the benchmark AND falls the state back. Plus 19/19 on the page
sweep and 9/9 on the neighbouring suite; 725 unit tests, `tsc`/`lint`/`build` clean.

## Two dates for one survey, and one date format for the whole product (2026-09-08) — user-caught

**Reported with three screenshots**: "Why it is showing 2 different dates. and even though the
survey date shows 07-july the error message shows it was done 07-sept" — and, separately, "at
different places the format of date is different. please use the same format everywhere... so use
it as a rule or centralised function."

**Both halves were real, and the first was a genuine correctness bug, not a display one.** The
Survey visit card said the surveyor went on **07-07-2026** while the refusal said the survey was
**2026-09-07**. Those are two different facts about one event because the ordering rule was reading
`SiteSurvey.createdAt` — the moment the row was typed up — rather than the booked `survey_visit`
event, which is when the survey actually happened. `surveyHappenedAt()` (in `step-dates.ts`, pure)
now prefers the visit and falls back to the row date only when no visit was booked, and the refusal
names which it used ("the site survey visit"). **That makes yesterday's whole detour unnecessary
for the reported case**: Indosam's visit is 7 July, so a July install date is simply accepted.

**A `"use server"` file may only export async functions** — the pure helper was written into the
circuit's `actions.ts` first, and `tsc` AND `lint` both passed while every page 500'd. Only running
it caught this. It belongs in a lib module anyway, which is where it went.

**The format rule is now written into the module that owns it** (`format-date.ts`), with its
exceptions stated: `<input type="date">` values (ISO is the only thing the control parses, and the
browser then renders the reader's locale), map/DTO/sort keys, log fields and S3 key labels, and the
printed reports' deliberately compact in-table day labels. Everything else — ~40 render sites across
admin and portal — goes through `formatDate`/`formatInstant`. Two of them turned out to be machine
**instants** shown in UTC (a meter's outage start, the eWeLink sync), so they were 5½ hours wrong
for their reader as well as the wrong shape; they read IST now, which is this file's own
typed-by-a-person-vs-stamped-by-a-machine rule.

**The check is a sweep, not a spot-check**: `date-sweep.mjs` opens 18 admin and portal pages and
asserts no `20\d\d-\d\d-\d\d` appears in any of them — which is what caught the last four
stragglers (live monitoring's last reading, the meters list's history and sync line, the portal
inventory's install date) after the bulk edit looked done. A unit test asserts the refusal message
**through the formatter** rather than against a literal, so changing the format cannot leave a test
pinning the old one.

Verified 10/10 on the survey-visit rule and format (a July install accepted where September was
refused, the refusal naming the visit in DD-MM-YYYY, no ISO anywhere on the circuit page) and 19/19
on the sweep; 725 unit tests, `tsc`/`lint`/`build` clean, zero page errors.

## The last uncorrectable date in the chain (2026-09-08) — user-caught, same class, third time

**Reported with a screenshot**: after using yesterday's install-date correction, "Now stuck here" —
"The meter install cannot be dated before the site survey (2026-09-07)." on a 28 July date.

**The refusal was correct again, and again the block was upstream.** Indosam Arcade's real chain:
lead logged **20 Jul**, meeting **10 Jul** — both already backdated by the user — then proposal
decided **7 Sep**, survey **7 Sep**, meter **7 Sep**. `SiteSurvey` carries only `createdAt`, set
from the proposal-decision date ("one date orders both", submitProposal), and that date is settable
**only at the moment the proposal is recorded**. So a deal typed up today stamps the survey today,
and every real-world date after it is then ordered against a bookkeeping timestamp.

**This is the third instance of one shape in this codebase** — after the lead-vs-society ordering
and the meeting-vs-society one, both recorded above: **a real-world date ordered against a
row-creation stamp fails in exactly the direction people correct in.** The general form, worth
carrying: *a chain of correctable dates is only as backdatable as its earliest uncorrectable link*
— every other date here was already correctable (lead logged-on and meeting via `updateLeadDetails`,
the meter install since yesterday, the replacement), and this single gap froze all of them.

**`correctProposalDate`** closes it: demo mode, operations only (correcting what the record SAYS is
ops' alone — the same split as `updateLeadDetails`), behind a button on the deal's own proposal
card, and it moves the survey's `createdAt` in the same transaction because one act set both. Every
ordering rule holds in BOTH directions: not future, not before the meeting or the lead, and — the
one that is easy to miss — **not forward past a meter install already recorded against a circuit
this survey selected**, which would break the very rule this exists to unblock, from the other side.

Verified 16/16 through the browser on a fixture reproducing Indosam's exact chain: the July install
date is refused while the survey is stamped today (nothing written), the decision date is refused
before the 10 July meeting and refused forward past the recorded install, then a legal correction
moves BOTH the decision and the survey, after which **the July install date the user was refused
saves**, with the pre-install window following to the day after. Plus 2/2 that normal mode offers no
such control. 725 unit tests, `tsc`/`lint`/`build` clean, zero console errors.

## A circuit stranded by its own install-date default (2026-09-07) — user-caught on stage

**Reported with a screenshot**: "The lights cannot have been replaced before the meter was
installed", on a replacement dated 08/02/2026. **The refusal was correct.** Indosam Arcade's circuit
holds `meter_installed_at = 2026-09-07 11:43:23` — a real clock time, not UTC midnight, which is the
tell that it was `now()`: the load-validation step takes an explicit install date and **defaults to
today**, and whoever recorded it accepted that default on a circuit whose meter went in earlier.

**The bug is not the refusal, it is that there was no route back to the date.** `LoadValidationForm`
renders only while the meter step is CURRENT, and `recordHistoricalCommissioning` refuses a circuit
this system commissioned — so once the step is done the date is unreachable, and every later date is
measured against a wrong one. That circuit was in fact **unrecoverable**: its 7 pre-install readings
are dated 8–14 Sept, so a replacement had to be ≥ 14 Sept to avoid reclassifying them and ≤ today to
avoid the future rule — an empty range.

**Fixed as the user scoped it — demo mode only.** `correctMeterInstallDate` re-opens the date from
the done meter step, behind a button (an open date field on a step marked done reads as something
still waiting to be filled in). DEMO_MODE relaxes "must be now" and never the sequence, so every
ordering rule still holds: not future, not before the survey, a recorded replacement must still be a
valid replacement against the new date (`refuseReplacementDate` read from the other side), and **no
stored reading may end up on or before the new install day** — the window opens the day after, so
those readings would fall outside their own window and go invisible everywhere, the silent black
hole already recorded here on 2026-08-15. `preInstallWindowStartAt` moves with it. Once the baseline
settles the control is withdrawn: the figure was computed from the window this date defines.

**The step also states the dates it holds now** ("Meter installed 2026-09-02 · the pre-install
window opens 2026-09-03"). A done step that shows nothing is how a wrong date sits unnoticed until
the step after it refuses.

Verified 15/15 against a fixture reproducing the reported shape (the control is closed by default
and prefilled on open; a pre-survey date is refused and says why, with nothing written; a legal
correction stores and moves the window; the baseline settling withdraws it) plus 3/3 that normal
mode is unchanged — 725 unit tests, `tsc`/`lint`/`build` clean, zero console errors.

## The benchmark override asked for a figure before there was one to override (2026-09-07) — user-caught

**Reported**: "that benchmark override on the demo benchmark section should only appear after a demo
is done not before that. and then also just as a button and on click of button the fields should
appear to put values and submit. otherwise it confusing."

**Both halves were real, and the first one is the sharper of the two.** `demos-panel.tsx` rendered
the override branch on `canEdit && (overriding || overridePct === null)` — so with no override
recorded the **form stood open by default**, on a circuit that had no demos at all. That put an
empty "Benchmark %" field in front of an operator at exactly the moment FEAT-014-AC-4 says a
benchmark must never be typed: before any demo, the figure has nothing behind it, and the only
honest source is the measurement that has not happened yet. An override is a decision ABOUT a
measured figure, so the whole section now exists only once a demo does (or an override is already on
record — a historical one must never be hidden by its own circuit having no demos).

**Second half**: with demos present it now reads "Not overridden — the benchmark is what the demos
measured" beside a **Record an agreed benchmark** button, and the fields appear only on click, with
Cancel to close. A form standing open reads as a field waiting to be filled in; that is the
confusion the user named.

Verified 3/3 (a demo-less circuit shows no section and offers no `#ov-pct` to type into; a circuit
with demos does show it) and 9/9 on the button itself (closed by default, opens on click with both
fields and a Cancel, closes again), zero console errors; 725 unit tests, `tsc`/`lint`/`build` clean.

## The parts restructure, finished off: every screen that assumed one deal (2026-08-31)

**A sweep for the loose ends the restructure left, before the user's own testing.** Greps for
`contractTermVersion` consumers and society-scoped `findFirst`s found five, each a real
single-deal assumption:

- **The deviation review judged against an invented band.** `deviations/[id]` read
  `calc.contractTermVersion?.tolerancePct ?? 10` — null on a multi-part month, so a deviation
  would have been drawn against a DEFAULT tolerance nobody agreed to. It now resolves through the
  circuit's own survey → pipeline → contract (the band alert's path), with the calc pointer as
  fallback.
- **The calculation detail's "Contract terms in force" read "—"** on a multi-part month. It now
  states each part's own terms from the frozen snapshot ("Basement B1: v1 · ₹8/kWh · 58% society"),
  verified rendered on a live two-part calculation.
- **The portal quoted one part's revenue share as the society's.** `portal/electricity` picked the
  newest term version across ALL contracts; with parts at 58% and 60% the sentence misstated one of
  them. All activated contracts' current shares are read now — one sentence when they agree, a
  stated range when they differ.
- **The portal dashboard showed one offer and one installation.** `findFirst` on issued offers hid
  a second deal's offer — a binding decision, lost behind a sibling. Both are `findMany` now: one
  OfferCard per open offer and one CON-21 gate/progress card per running installation, labeled by
  deal when there are several; the pending-actions list names which installation's day needs
  confirming.

Verified 6/6 on the multi-part terms display (fixture rebuilt, run through the browser, detail page
asserted, fixture removed) and 8/8 portal regression (single-deal societies keep their plain
titles and single-sentence share note). 725 unit tests, `tsc`/`lint`/`build` clean.

## A service line is delivered in parts: deals, demos capped, and billing that combines (2026-08-31) — user-specified

**The ask, analysed against the codebase before building**: lighting is really 1–8 deals per
society (basement levels, stilt parking, lift lobby by tower batch, street lights), water up to 3
setup kinds, solar/wastewater one at a time for now; each deal runs its own lead → survey → 1–3
demos → consolidated report → agreement → contract with its own term; and once several parts bill,
the month is ONE combined figure — the user's own example: ₹2,000/mo from Sept + ₹3,000/mo from
Dec = ₹5,000 combined until the first part's term ends in Oct 2028, then ₹3,000 until the second's.
**What already matched and was NOT rebuilt**: the 1–3 demos with approve/reject/combine
(`CircuitDemo`, 2026-08-27 — only the max-3 cap was new), the consolidated report, and the 1:1
pipeline→contract chain. One question was asked (per the ask-where-needed instruction): a term
ending mid-month **prorates to days served** — the user picked the mirror of CON-22's first month,
which `prorateFinalMonth` ("one mechanism, both ends") already implemented for terminations.

**CON-24 amended, in the blueprint and the schema.** `00-intake.md`'s CON-24 row carries a dated
amendment; `Pipeline` gains `dealScope` and loses `@@unique([societyId, serviceLine])` (migration
`20260831170000`, drops the index safely — no environment has two deals per line yet). The rules
live in one pure module, `src/lib/deal-scope.ts` (12 unit cases): solar/wastewater refuse a second
OPEN deal (closed-lost frees the slot — the old unique blocked a retry forever); a line's second
deal must be named AND the first must already be named (two deals a screen can only label
"Lighting" are indistinguishable everywhere); duplicate scopes are refused case/space-insensitively
— refuse-not-flag, the same call as duplicate societies and circuits, because an override is how
those duplicates happened. `dealLabel()` is the one place "Lighting — Basement B1" is built; the
pipeline list, deal header + sub-pages, society page (which listed only ONE deal per line), field
work, billing snapshot and the portal's report cards all read it. Ops can name/correct a scope from
the lead's own Edit, with the same collision rules.

**Billing: each circuit bills under its OWN deal's contract, inside that contract's own window —
still one combined calculation per (society, line, month).** `calculateMonth` now takes
`parts: CalculationPart[]` — per part: its own tolerance/share/rate (parts are negotiated
separately), its own CON-22 first-month proration and its own final-month proration, applied to
that part's subtotal only. The old shape prorated the WHOLE month's subtotal, so one part's first
month would have scaled a sibling's fee — asserted impossible now. `runCalculation` resolves each
circuit's contract through its own survey's pipeline (the path the band alert already walks); a
part outside its window is a stated note, never a blocker (one part not yet billing used to be
exactly what held the parts that were); a missing certificate, term-ended part, or scope-less
circuit is stated in the snapshot. `contractTermVersionId` stays set for a single part and goes
null with several — the per-part versions, prorations and totals live in `inputVersionSnapshot`.
The billing board shows ONE row per combined bill ("2 parts combine into one bill"), not one per
contract with two identical run buttons.

**Verified to the paisa against hand-computed figures, through the browser, asserted on the
database** (15/15): August combines ₹5,832.96 (part A, ₹8/58%/±5) + ₹3,627 × 20/31 (part B's first
month, ₹10/60%/±10) = ₹8,172.96 exactly; September prorates part A's final month (term ends the
20th) to ₹3,763.20 + ₹3,510 = ₹7,273.20; October bills part B alone at ₹3,627 with part A's absence
STATED in the snapshot ("term ended") and no fee line written for it. Plus 13/13 on the deal rules
(unnamed-sibling, duplicate, solar-second refusals all driven through the server with nothing
written) and 2/2 on the demo cap (a fourth demo refused by name, count unchanged). 725 unit tests
(39 in monthly-calculation including the user's own worked example; 6 new multi-part cases, one
asserting a ±10 part in band while a ±2 part is out of band on identical readings), portal
regressions 13/13 and 12/12, `tsc`/`lint`/`build` clean. Fixtures removed by cascade, confirmed by
count.

**Worth remembering**: the dev server struck the stale-Prisma-client trap AGAIN after this
migration (fourth recorded time) — the first e2e run failed on a client that predated `dealScope`;
restart `next dev` after any migration.

## Inventory counted the demo circuit, not the installation (2026-08-31) — user-caught

**Reported**: "In inventory it is showing only the demo install lights. not the complete
installation as per the billing." Ace City read **96 LED lights installed** while its bill is
raised on **2,508** — the page was describing a different society from the invoice.

**CON-11 is the whole reason the two differ**: a metered circuit stands in for every light of its
type, and the fee is computed on that population. The inventory was summing `CircuitDevice` lines,
which describe the metered circuit only. It reads `representedLightCount` now — the same field the
demo report and the billing run read — counting only circuits whose replacement is actually
recorded, so a circuit still commissioning cannot claim installed lights.

**Both figures are shown, never merged**, because they have different evidence behind them: the
Lighting card is grouped by circuit, each stating "2,508 installed across your society · 96 on the
metered circuit", with the fitting lines beneath labelled as the metered circuit's own and a
closing note saying the society-wide figure is the population the circuit stands in for. Presenting
a counted figure and an extrapolated one identically is what INV-02 exists to stop.

**Two duplicated names fixed in passing**, both the "basement · Basement" shape already recorded
here: catalog names that already carry their wattage were being prefixed with it again ("20W Tube
light 20W"), and a device whose product name IS its name rendered "WATER LEVEL INDICATOR — WATER
LEVEL INDICATOR".

Verified 12/12, with the headline and per-circuit figures asserted against **the database** rather
than against the page, plus a regex sweep for either duplication shape and no overflow at 1440 or
390px.

## Hovering a chart says what the mark is worth (2026-08-31) — user-asked

**Both portal charts answer "what is that number?" now**, and neither does it with a floating
tooltip. `tank-history-chart.tsx` (the admin one) had already settled the pattern in this codebase
— a **readout strip outside the SVG**, so it uses real type and wraps like everything else, plus a
dashed crosshair and a `<title>` on every target so touch and screen readers get the same fact
without a pointer. Both new charts follow it rather than inventing a second convention.

Two details carry it:

- **The space is reserved, so reading a value cannot move the card.** The tank chart's own
  low/high/readings caption *becomes* the readout (its height was already pinned for the
  arrow-stepping flicker), and the consumption chart's strip is always drawn with a floor above
  its taller, active state. The first cut of that strip grew 8px on hover, because the active line
  sets a 16px figure against a 13px resting line — the same class as the 1px caption jump, caught
  by asserting the card's height before and during a hover rather than by looking.
- **The target is a full-height invisible column per bucket, not the mark itself.** A 1.5px band
  or a 6px bar is not hoverable; the columns make a short bar as reachable as a tall one.

The consumption readout states the saving as well as the figure — "18.87 kWh · 10 Aug · before
FirsThing 48.70 kWh — saved 61.3%" — since the comparison is the whole point and the baseline is
off the top of the scale by design.

**Also: the tanks grid carried its own `max-w-[1180px]`** while every other portal page runs to the
shell's own container, so its card stopped short of the right edge and read as a different size
from the rest of the product (user-caught). Removed; the check now asserts the card's right edge
against the page container's own content edge rather than against a number.

Verified 16/16 on hover and width, plus 21/21 tanks, 13/13 chart, 16/16 table — 707 unit tests,
`tsc`/`lint`/`build` clean, zero console errors. One harness note: the bars now share their SVG
with one invisible hover target each, so a check counting every `<rect>` counts them twice —
`rect:not([tabindex])`.

## A table that scrolled its own heading away, and axes that clipped (2026-08-31) — user-caught

**The demo report's per-circuit table forced its card into a horizontal scroll**, and because the
`overflow-x-auto` sat on the CARD rather than on the table, scrolling dragged the card's heading
and description out of view and ran the rows past the rounded corner. Two fixes, one general: the
scroll box now wraps the **table only** (the repo's own rule, applied where it had not been), and
the table is made to fit — units moved into the headers ("Before · kWh/day"), figures right-aligned,
and a new `.tbl-compact` modifier that tightens the gutters and lets headers wrap. Seven columns
now fit a half-page column with no scrollbar at all, at 1440, 1180 and 1024px alike.

**The page still overflowed by 260px on a phone**, and the cause was one level up: a CSS grid item
defaults to `min-width: auto`, so the demo column measured **630px inside a 390px viewport** —
one unshrinkable descendant widening the whole track. `min-w-0` on both dashboard columns. Worth
remembering as the class: a card that reports no overflow of its own can still be the thing
pushing the page sideways.

**Both charts clipped their own axis labels at the box edge** — the consumption chart's top
gridline label and the last time label on each ("23:3"). The viewBox gained headroom and the
first/last labels anchor inward instead of centring on a mark at the edge.

**The consumption axis now has round quarters, not just a round maximum**: a "nice" top of 25
labelled 0.0 / 6.3 / 13 / 19 / 25 — four awkward numbers to make one tidy one. The step is picked
first and multiplied, giving 0 / 6 / 12 / 18 / 24. The tank axis labels every quarter, because the
quarters are exactly what that sensor reports.

Also: the per-circuit table was the **fifth** place building `location · lightType` by hand, so it
rendered "basement · Basement" — the rendering-fault-looking label already fixed once on the meters
list. It uses `circuitLabelOf` now, as do the readings cards beside it.

The dashboard columns swapped again at the user's request: **the demo report leads on the left**,
circuits/activity/tanks on the right.

Verified 16/16 on the table, swap and scale (including no page overflow at 1440/1180/1024/390),
13/13 on the chart, 21/21 on the tank history, 707 unit tests, `tsc`/`lint`/`build` clean, zero
console errors.

## Two charts with a period a reader can choose (2026-08-31) — user-specified, both reported as broken

**The consumption chart was scaling to the BASELINE, not the data.** At 91% saving a 2.9 kWh day
against a 32.7 kWh/day baseline drew an 8% sliver, so every bar sat flat on the axis — "all the
bars are touching the bottom", with a screenshot. A reference line an order of magnitude above the
series destroys the thing the chart is for. The scale follows the data now; the dashed "before
FirsThing" rule is drawn only when it can share that scale honestly (`avgBaseline <= max × 2.2`)
and is otherwise **stated in words with an ↑ marker** — the saving is already a figure in the hero
card and does not need the chart made unreadable to make its point.

`portal-energy.ts`'s `daily` carries the whole history now, each day with the baseline in force
**on that day** summed over only the circuits that actually reported it (INV-07 replay) — summing
every circuit's baseline on a day one was silent would overstate what the old lights would have
drawn and inflate the saving. `ConsumptionChart` buckets it client-side: Daily (last 30 recorded
days, the default asked for) · Weekly · Monthly · Yearly · Overall, the last picking its own bucket
so a 275-day history is not 275 bars.

**The tank history got the same treatment**, plus stepping: 24 hours · Week · Month, with ‹ › to
move back and forward. Two rules carry it — **windows are read in IST** (a level is a machine
instant, and a UTC "day" would cut a resident's day at 05:30), and **the current window is rolling
while older ones snap to the calendar**, so the live view really is the last 24 hours (keeping last
night on screen at 09:00) and stepping back lands on days, weeks and months a person can name. The
chart draws the **min–max envelope per bucket, never an average**: these controllers report in 25%
steps, so an averaged line would invent levels the sensor never reported. The line breaks over a
gap rather than bridging it. 45 days are sent whole (~2,160 points) so an arrow press is not a
round trip, and ‹ stops at the oldest reading actually held.

**The reported flicker was a card that resized on every arrow press** — a window with nothing
recorded swapped the chart for a one-line sentence. The frame is always drawn now and says
"Nothing recorded in this window" inside its own axes, the repo's `ChartPending` rule applied to a
window that steps. Chasing the last pixel of it found something worth keeping: the caption still
moved the card by 1px, because the stats line carries `.num` spans (monospace, a taller strut) and
the empty line does not — `min-h` on the shared line, not a line-height, is what actually equalises
them. **Both were measured, not eyed**: the check steps through eight windows and asserts the card's
height is a single value across all of them.

**One sizing lesson**: an SVG with a 300-wide viewBox rendered in a 530px column scales its type
1.8× with it — 8px axis labels came out at 14, larger than the caption beneath them. The viewBox is
sized near the real column width now, so nominal font sizes are the rendered ones.

Verified 21/21 on the tank history (defaults, both arrows and their disabled ends, the seeded empty
window, all three periods, no 390px overflow) and 13/13 on the dashboard chart and column swap,
zero console errors on both; 707 unit tests, `tsc`/`lint`/`build` clean. The 40 days of synthetic
half-hourly readings used to exercise the periods were deleted afterwards — dev is back to its own
4 readings, confirmed by count.

## The three reports share one system, and a filter that read a corrected day as a dead one (2026-08-31)

**The pre- and post-installation reports still carried every defect the monthly report had fixed**
— single 31-row (or 275-row) column, no sheet, the assessment as a repeated word. Cause: three
copies of one formatting system. `reports/report-format.tsx` is now the single copy — the sheet
anatomy, the columned day grid, the range-stating legend, the print grey ramp classes — and all
three pages render through it. The monthly suite was re-run against the refactor BEFORE the
siblings were touched and caught two regressions the extraction had introduced (2-decimal titles
and the per-band print-grey classes dropped) — 65/65 after, so the shared module provably
reproduces the settled behaviour. Post-install at Ace City's 265 days prints in 4 pages instead
of ~8; pre-install fits one A4. Variance bands got their own grey steps for paper.

**The near-shipped bug is the entry worth reading.** A count mismatch (SQL 264 vs page 265) read
at first as "the report includes superseded rows", and a `supersededAt: null` filter went into
report-data and live-monitoring — WRONG. Supersession here is an in-place UPDATE: one row per
date, `supersededValue` keeps what was replaced, so a non-null `supersededAt` marks a CORRECTED
day whose kWh is the value in force. Filtering it drops the corrected day entirely. Both edits
were reverted — and the same misreading turned out to be LIVE in `portal-energy.ts` since the
revamp commit, quietly excluding corrected days from the resident's own figures. Fixed, with the
storage model stated at the query site. **The general shape**: a column named like tombstone
metadata ("superseded") can mark either the dead row or the corrected survivor, and the only way
to know is to read the write path — three e2e suites carried the same wrong filter in their SQL
and all passed, because the one corrected day sat outside the months they asserted on.

**Blueprint bookkeeping done**: the portal's module grants, ticket desk, tank setups and
notification read state recorded as a FEAT-108 scope change in `03-features.md` and
`docs/backlog.yaml` (validator at the documented 16/263 baseline, unchanged).

**Verified**: prepost 16/16 (pre on a fixtured pb-ckt — Ace City has no pre days, its baseline
came from demos), monthly 65/65, portal revamp 34/34, portal finish 19/19, unassigned meters 7/7
(re-run — its previous record was a killed process, not a pass), `tsc`/`lint`/`build` clean.

## The portal finished: FirsThing's ticket desk, and a bell that knows what you have seen (2026-08-31)

**The two gaps the revamp stated are closed.**

**1. `/admin/tickets` — the desk behind the portal's Support tab.** Every society's requests in
one queue, open first; any admin reads it, acting is `manage_users` (the society-facing
permission family — portal accounts and tank assignment already live there), re-checked in the
action. "Take it up" → in_progress, resolve requires a note — the SAME rule as the portal's own
resolve, and here the note is also what the society reads as FirsThing's answer (verified: the
member sees "Sensor recalibrated on site this morning" on their own Support page). A staff
status-change stamps `lastStatusByAdminId` — a separate FK from `lastStatusById`, because admin
logins live in their own table (INV-01) and one FK cannot point at both. The admin bell now
counts open society requests alongside unacknowledged alerts (in_progress deliberately does not
count — taking it up IS the attention the badge asks for), and the notification centre lists
what the badge counted, so the number and the page cannot disagree.

**2. Per-member notification read state** — one timestamp (`Profile.notificationsSeenAt`), not a
read table: the feed is derived from rows of record, so there are no event rows to key reads
against, and "seen up to here" is what a bell means. The portal bell counts events newer than
the member's own stamp; unseen rows render tinted; "Mark all read" stamps only the member who
clicked (verified: the office-bearer's stamp untouched by the committee member's click).

**Verified 19/19** (portal-finish.mjs) plus the full revamp regression 34/34, `tsc`/`lint`/
`build` clean, 700 unit tests (the 7 skips are the pre-existing sample-file-gated suites).
**Both permission boundaries were driven through paths the client cannot pre-block**: the
admin's `manage_users` revoked in Postgres behind the open desk — refused by name, nothing
written — and the empty resolution note reaching the server and being refused there.

**One harness note, the third of its kind**: the dashboard has TWO links to
/portal/notifications (the bell and "View all"), so `a[href=...]` is ambiguous — target the
bell by its accessible name.

## The customer portal rebuilt around module grants (2026-08-29) — user-specified, on `customer-portal`

**The ask**: a full portal revamp — dashboard with electricity and water stats, an Electricity page
(circuit-wise kWh and ₹), tanks grouped Domestic/Flush/STP, Documents with downloads, deployed
Inventory, tickets (complaint / device replacement / pickup) with stats, a society-admin page, a
notifications section — and above all: **a tab is visible only to a member given that access**.
Designed first on a canvas (8 screens, approved shape), then built on the new `customer-portal`
branch.

**The access model is a `PortalGrant[]` enum array on Profile** — the same native-array shape as
`AdminPermission`, for the same reason. Two rules live in one pure module
(`src/lib/portal-access.ts`, 13 unit cases) and nowhere else: **the office-bearer holds every grant
implicitly** (computed, never stored — stored rows would strand full access on a GATE-04 transfer),
and **tickets_manage implies tickets_view**. Authority and grants deliberately do not merge:
authority is who you are to the society (binding acts still need office_bearer), a grant is which
modules you may use. Editing grants is the office-bearer's act alone — `society_admin` lets a
member SEE the access page, not change it, the same read/act split as the ticket grants.
**The migration backfills every existing portal account with all six module grants** (not
society_admin), because the tabs were visible to everyone yesterday and an empty default would
have revoked access nobody decided to revoke.

**Routing**: one `src/app/portal/layout.tsx` now owns the shell (pages had each carried their own
PortalShell); the sidebar lists only granted modules, and every page re-checks its grant
server-side — the deliberate break from the old "every item renders" rule is documented in
portal-shell.tsx: a tab's absence used to mean "no data yet" (INV-06's problem) and now means "not
yours to see" (an access decision). Lighting + Meters merged into **Electricity**; Committee became
**Society admin** (members AND their access); old URLs redirect.

**Figures**: `src/lib/portal-energy.ts` computes kWh exactly as the monthly report does (readings
after the replacement date against the INV-07-replayed baseline) — the resident's screen and the
operator's cannot disagree. **₹ comes only from released CircuitFeeLines** (INV-02); absent one,
the tile says "appears once the month is billed". The headline month is the month of the LATEST
stored reading, not the wall clock — readings arrive by monthly export, and a hero that zeroes on
the 1st reads as an outage. The dashboard keeps everything the old one carried that the design
lacked: the offer card, the batch-review gate (CON-21), the shared demo report.

**Tickets** are a new model (open → in_progress → resolved), audit-light for v1; resolving
REQUIRES a note — a closed ticket with no stated outcome is indistinguishable from one closed to
tidy a list. **Tank setups** are a new nullable enum on WaterTank, set from the admin tank page;
an unclassified tank lands in a stated "Not yet classified" group, never guessed. **Notifications**
are derived from rows of record (alerts, filings, ticket updates — same no-shadow-table call as
the admin notification centre); per-member read state needs its own table and is deferred, stated.
**Documents** lists the resident-facing StoredDocument types only (agreement, savings/demo/
inspection reports) — KYC and meter exports are the society's documents but were collected for
compliance, and publishing them to the committee would be a decision nobody made.

**One semantic bug caught by strengthening a weak check, not by the suite passing**: Inventory
counted "installed lights" from `replacementCount` alone — 0 for Ace City, whose backfilled device
line (96 × 20W, `historical`) IS the installed fitting with no before/after pair. The first e2e
run passed showing 0. The rule now: a replacement pair counts its replacement, a historical line
on a replaced circuit counts itself, and an `excludedFromCalculation` line is "on the circuit, not
replaced by FirsThing" (the CON-16 amendment made resident-visible).

**Verified 34/34, twice consecutively** (the suite resets its own fixtures — run 2 initially
failed on run 1's residue: once tickets_manage was granted, the view-label's "included with
Tickets — manage" note made a has-text selector ambiguous). Highlights: the circuit savings figure
asserted equal to an independent SQL computation (61.4%); a limited member's sidebar shows only
granted modules AND direct navigation to /portal/electricity and /portal/admin is refused
server-side; resolving a ticket without a note refused with nothing written; INV-05 driven from a
second society (no tickets, no documents leak); and **the live-demotion refusal through a path the
client cannot pre-block** — the office-bearer designation moved away in Postgres behind the open
access editor, the save refused by name, nothing written. Zero console errors on every pass.
`tsc`/`lint`/`build` clean; 707 unit tests (13 new).

**Dev fixtures kept deliberately** for review: `ob@ace-city.test` / `limited@ace-city.test`
(password123, ids `pf-*`) against Ace City's real readings, and two dev tanks assigned to Ace City
(one domestic, one unclassified). **Not done, stated**: per-member notification read state; the
back office has no ticket surface yet (societies can raise and resolve, FirsThing staff cannot see
them outside the DB); water "savings" figures (nothing measures water volume saved — the water
card shows levels and sensor health); the design's Today/Month/Year period toggle (the headline is
the latest recorded month — a wall-clock toggle over export-based data would mislead).

## Every meter is polled, every restart says why, and the report prints on one sheet (2026-08-29) — user-specified

**Three asks in one batch, each with a defect found by checking rather than by reading the diff.**

**1. Every meter is fetched, assigned or not** ("we can map that later when user assigns
that meter to some circuit"). `pollMeters` covered only bound devices; it now covers every
device with an energy signal — 45 on the real account, up from 19. The point is the HISTORY:
a meter bound to a circuit in November arrives with months of readings and reliability behind
it, and that is not recoverable after the fact, because the vendor serves the present and
never the past.

**Every meter is SAMPLED; only an assigned one is ALERTED on.** An unbound device has no
circuit, no society and no owner, so an alert for it names nothing, reaches nobody, and thirty
of them bury the two that matter. Proven against real rows: 45 sampled, 43 unassigned, **0
alerts** raised for them — while 14 unassigned meters were recorded offline, so their outages
are in the history regardless. Triage ("Needs attention") stays assigned-only for the same
reason: 2, not 43.

**A deploy alone would NOT have shown the data, and that is the part worth keeping.** The State
column was computed only for assigned meters (`watched = hasEnergySignal && (circuitId ||
societyId)`), so it read "Unassigned" beside a circuit column already saying "Not assigned" —
two columns repeating one fact while the health we now hold went unshown. State is health for
every polled meter now; a null state means only "this device reports no electrical parameters",
and the chip says **"No energy signal"**.

**The regression that caused, found by probing rather than assuming**: FIVE places used
`state === null` as a PROXY for "unassigned" — safe while state was only computed for assigned
meters, wrong the moment it meant health. The list read **"Assigned 45 / Not assigned 0"** on a
database with 43 unassigned. `MeterRow.assigned` is now an explicit field and every one of those
sites reads it. **The general shape**: a field used as a stand-in for another fact will break
silently the day the first field changes meaning, and the checks that passed before the probe
were passing against zero rows, which proves nothing.

**2. Every restart records its reason** ("we can see that in future if its restarting due to
some fault"). pm2 showed 139 restarts on the worker and 1472 on the app with no attributable
cause anywhere — the worker's pm2 *error* log held nothing but pnpm's own
`$ tsx scripts/job-worker.ts` banner, one line per start. A deploy and a crash were
indistinguishable from outside.

The design is that **the pair is the answer**: a clean stop logs `..._stopping` with its signal,
then `..._started`. A `_started` with no `_stopping` before it was not a deploy, whatever anybody
remembers. Verified by signalling real processes, not by reading the diff — `job.worker_stopping
signal SIGINT uptimeSec 107`, `job.worker_crashed reason mainRejected` with the stack naming the
failing line, and `web.server_stopping signal SIGTERM` against a production `next start`.

What the existing logs then settled: the app's only real error is a `ChunkLoadError` for a
missing `.next/server/chunks/…` file — the already-documented "a build rewrote .next while the
old process was still serving" artifact — and the worker's restart timestamps cluster inside
working hours. **The restarts are deploys.** `unstable restarts` was 0 throughout.

**One Next.js constraint worth keeping**: `register()` is compiled for the EDGE runtime too,
where `process.on`/`process.exit` do not exist, and the build fails **statically** on them
however unreachable a plain `if (process.env.NEXT_RUNTIME === "nodejs")` guard makes them. The
Node code has to live in its own module, dynamically imported inside the guard — Next's own
documented pattern (`01-app/02-guides/instrumentation.md` § "Importing runtime-specific code").
`onRequestError` also logs server errors with their **digest**, so an opaque production digest a
user reads off their screen can finally be traced. `GIT_COMMIT` is read but unset — worth
exporting in the deploy so a restart storm becomes attributable to a release.

**3. The monthly savings report prints on one A4** — reported with the actual PDF after a first
round of reformatting. Two real defects, both invisible to the checks that existed:

- **The shell reserved the sidebar's space on paper.** `<aside>` is `display:none` in print, but
  the `lg:pl-[264px]` that makes ROOM for it is not, and neither is the content wrapper's 32px
  and 1600px cap — so every printed page was laid out in a column starting 296px from the left,
  squeezing the report into the right half and clipping the day columns. **Why no check caught
  it**: Playwright's `page.pdf()` re-lays-out at the paper width (~794px), which is BELOW the
  `lg` breakpoint, so the padding never applied in the test and did apply in a real browser
  printing from a wide window. *A print check has to run at a WIDE viewport to be worth
  anything.* `.app-shell-content` / `.app-shell-main` are stable hooks the print block zeroes.
- **A 31-day month was one 31-row column.** The days now read DOWN each of three columns and
  across; the per-row assessment word became a **legend**, whose entries state the numeric RANGE
  rather than only a colour — so every row decodes from the figure printed in it, which is what
  has to be true on a mono printer, in greyscale, and for a reader who cannot separate the tints.
  All nine months on the test circuit now print on **one A4**, four of them 31-day.

Smaller, each a real bug: `<tfoot>` REPEATS on every printed page, so a spilled report printed
its month total before the two rows it was the total of (it is a row group in print now); the
day columns were silently CLIPPED by `overflow:hidden` (23px, cutting savings figures); the
masthead collapsed to a 76px column on a phone, giving a two-line society name over a
*fifteen-line* address; and the page rendered a `<main>` inside the shell's own `<main>`.

Also fixed: `.seg` (a new segmented control) WRAPS rather than scrolling — the selected month is
the latest, so a scrolling strip would start off-screen and make the reader drag to find where
they already are.

**Verified**: 694 unit tests, monthly report 65/65, unassigned meters 7/7, smoke 6/6,
`tsc`/`lint`/`build` clean, zero console errors. No schema change in this batch.

## A circuit below its contracted band is a notification, and it comes back (2026-08-29) — user-specified

**The ask**: any circuit outside the ± band raises a notification that stays until acknowledged —
and if it is STILL out of band after being acknowledged, it must come back; plus a dashboard card
for everything currently below the margin.

**The band is CON-01a's, not a new one.** `syncCircuitBandAlert` calls the same
`evaluateCompliance` the monthly billing run uses — measured savings minus the agreed benchmark,
out of band when short by more than the CONTRACT'S OWN tolerance (5–10% across stage's 14 term
versions), read from the in-force `ContractTermVersion`. So a circuit cannot read "fine" here and
out of band on the invoice. Deliberately asymmetric, as that rule already is: beating the benchmark
is never a complaint, so the "±" only ever bites downwards. A circuit with no tolerance recorded
returns **unknown** rather than borrowing a default — a fabricated band would put an invented
commercial term behind a real alert.

**Alerts are no longer meter-only.** `MeterAlert.meterId` became nullable and `circuitId` was added
(with a CHECK that exactly one is set, and a second partial unique index for the circuit case),
because a circuit can carry readings from an upload with no meter bound at all — and the ask was
"any circuit".

**Re-raising is one row, not one row per reminder.** An acknowledged alert whose condition persists
has its acknowledgement CLEARED after a 24-hour cool-off and `raiseCount` incremented, so it returns
to the badge and the list says "raised 3× — acknowledged before and still not resolved". The
cool-off is a day because the figure is a period average that cannot meaningfully move within an
hour; re-arming on the next hourly sweep would make acknowledging pointless. Writing a second row
per reminder was rejected: a continuing problem is one problem, and duplicates make the history
unreadable.

**Evaluated wherever the figure can change**: after the meter-import projection, after the
circuit-page commit, and once per hourly poll pass over every live-monitoring circuit — that last
one is what actually performs the re-arm.

**The dashboard card sits ABOVE the meters card**: a circuit under its contracted band is a
shortfall being billed on right now, which outranks a meter that has stopped answering.

**Verified 16/16 on the rule** (opens once, never duplicates, does not return inside the cool-off,
returns after it with the same row and a raised count, closes on recovery with the figures that
ended it, and opens nothing for a healthy circuit) and **9/9 across the UI**. One fixture note: dev's
sample file is 92% zeros so it measures ~98% savings, and no believable benchmark is short of that —
the shortfall is driven through the BASELINE instead, which makes the same readings represent a real
under-delivery.

## Offline was undetectable, and the alerts had nowhere to be read (2026-08-28) — user-caught

**"This meter has been offline many times but the Events section shows none of it."** True, and the
cause was a bug of mine, not a missing feature: **142 samples on stage, not one of them offline.**
`/v2/device/thing/status` returns NO connectivity field for these devices — the only online-ish key
is `sledOnline`, which is the status-LED SETTING — and the provider read
`params.online === undefined ? true`, so **every poll reported healthy, unconditionally**. An
offline meter could never be detected except by the HTTP call itself throwing.

**Connectivity is its own signal now**: the provider gained `connectivity()`, one account-wide
device-list read per pass (the list DOES carry `online` per device), and the poll takes the vendor's
answer when it has one, a thrown read as offline regardless, and falls back to the old behaviour
when the map is empty — a failed connectivity read must not raise a fleet-wide false alarm.
Verified against real rows through the full cycle: account-says-offline beats status-says-quiet,
one failure raises nothing, the second opens an alert, recovery closes it with a reason and the
closed alert stays on record, and an unknown map fabricates no outage.

**A notification centre, deliberately with no new table.** `MeterAlert` was already a durable row
with an open/closed lifecycle, an owner and a stated reason; what was missing was a place to READ
them, so an alert that opened and closed overnight left no trace anyone would find.
`/admin/notifications` has Open (still true) and Resolved (kept, with how each ended), and the
top-bar bell counts **open AND unacknowledged**.

**Acknowledging is not closing** — the distinction the whole thing rests on. Only the meter
reporting again closes an offline alert; acknowledging takes it off the badge while the condition
is still true. Otherwise a meter down all week keeps the badge lit until the number means nothing,
or people close alerts to clear it and the record becomes fiction.

**The dashboard's Meters card sits at the TOP of the right column**: an offline meter is the only
thing on the Portfolio that is going wrong right now, and it stops a month billing if nobody looks.
Segmented health bar, reporting/unassigned/hours-held, then the first three alerts by name.

**One build error worth remembering**: `app-shell.tsx` is `"use client"`, so it can neither be
async nor import anything that touches `db`. The count is read in `admin/layout.tsx` (a Server
Component, rendered by every admin page) and passed down as a prop.

## A form that opened below 45 rows, and a Modal this codebase already had (2026-08-28) — user-caught

**"It feels like the button is not working"** — clicking Reassign on the meters list rendered the
assign form at the BOTTOM of the card, below all 45 rows, so nothing visibly happened. It is a
modal now, which cannot be off-screen: verified by clicking Assign on the third-from-last row and
asserting the dialog's box sits inside the viewport and centred.

**The finding worth keeping is what that exposed**: `src/components/modal.tsx` ALREADY existed — a
proper controlled native `<dialog>` with Esc/backdrop handling and, crucially, the `m-auto`
centring — and the earlier "Record readings" dialog had hand-rolled its own instead, which is why
it had to rediscover the top-left-corner bug the shared component had solved months earlier. Both
now use the one component (which gained an optional `size="wide"` rather than being forked again).
**Before writing a dialog, an overlay, or any other common shell here, look for the existing one.**

**One regression caught by the suites, not by eye**: the shared Modal put its buttons in a
`footer`, and the recording flow passes none — so it briefly had no visible way out at all, Esc
only. The Modal now carries a close control in its own header, for every consumer.

## Three buttons that were three different things, and a figure that moved when its neighbour was missing (2026-08-28) — user-caught

**"None of them have any synchronisation between them"** — correct, and the cause was a category
error of mine, not taste. The page has ONE action (Record readings — it writes) and TWO navigations
(setup & history, monthly report — they just go somewhere), and I had dressed all three as solid
blue buttons at three sizes in three corners: three competing primaries. Designed three options on
a canvas; the user picked **Option 3's structure with Option 1's palette**, which is what shipped:
each navigation is a full-bleed band forming the card's last row — tinted `--accent-subtle` on
`--accent-line` with accent ink and a chevron — pinned flush to the card's bottom edge, with the
one solid button left alone in the header. **The rule: one solid button per page; navigation is a
quieter, consistent family.**

**`mt-auto` needed a flex column to push against.** The bands first floated mid-card at two
different heights because `.card` is not a flex container — `flex flex-col` on both cards pins them
flush, verified by measuring each band's bottom against its card's (within 1px, and equal to each
other).

**A figure moved because its neighbour was missing** (user-caught on the meters list): one row's
wattage sat right, its neighbours' sat left. The power cell was `justify-end` with the sparkline
INSIDE the flow, so when a meter had too few reads to trend, the number slid right by the
sparkline's width. Now both slots are always drawn at fixed width — and the empty one renders a
DASHED baseline (never solid: a flat solid line reads as a real reading of zero) titled with how
many reads it has of the three it needs. Proven by giving one row 5 samples and its neighbour 1:
both wattages landed on 776px. **The general shape**: a cell whose left half is positioned by its
right half will move whenever the right half is conditional.

**Why a sparkline was missing at all** — nothing wrong: it needs 3 hourly samples and that meter
had 2. Stage's newly-assigned meters hold 1–7 samples each; the hourly poll fills them in.

**The readings listing opens on VALID readings only** (the user's earlier instruction, missed once
and now honoured): excluded and flagged days are what the averages already ignore, so a listing
that opens with them mixed in reads as the record when it is not. The footer states what the
default hides — "183 excluded or flagged hidden" — as a button that widens to the full record, so
a default filter can never quietly shrink what an operator believes they are looking at.

## The links became buttons, and "commissioning record" got a name its reader understands (2026-08-28)

**Round three of a recorded lesson**: the first cut used `.btn-outline`, and the user's "they
doesnt look like buttons" is the same taste the design history already logged twice (2026-08-18,
both rounds): to this product's owner a button is a SOLID fill with lift — an outline pill reads
as a tag. `.btn-secondary` (the deep solid of the same blue, with its shadow) is what they are now.
When adding any secondary action in this codebase, reach for solid-with-lift, not outline.


Follow-up to the rehoming below: the two in-card links are `btn-outline` buttons now, and the
commissioning one is retitled **"Circuit setup & history"** — "commissioning record" is this
blueprint's own vocabulary, and it meant nothing to the person the button is for. The rule worth
keeping: a control is named for what the reader GETS, not for the internal phase that produced it.

## Two floating links found their homes (2026-08-28) — user-questioned

"What are these two links doing here? are they required?" — the underlined pair sitting between
the header cards and the filters. The DESTINATIONS are required (they are this screen's only routes
to the circuit's commissioning record and to the monthly savings report); the PLACEMENT was not —
two orphaned links between sections read as leftovers. Each moved into the card whose story it
completes: **Commissioning record →** into "The demo behind it" (which IS that record's summary,
and was the sparsest card), **Monthly savings report →** into the Savings card footer beside the
day counts, rendered only when there are days to report. Verified that both live inside their
cards and still resolve to real pages.

## The dialog parked itself top-left, and a "removed" button that was never removed (2026-08-28)

**The popup was not centered** (user-caught): a modal `<dialog>` centers through the UA's own
`margin: auto`, and the CSS reset zeroes every margin — so `showModal()` parked it in the top-left
corner. One class (`m-auto`) restores the load-bearing margin; verified by measuring the open
dialog's box against the viewport centre, not by eye. **Worth remembering**: any future native
dialog in this codebase needs its `m-auto` back, for the same reason.

**"There was a different button here before this — why was it removed?"** It was not: the button
remembered is demo mode's **"Fill readings form"**, which lives inside the recording panel and
renders only while the app-shell toggle is set to demo. The toggle read NORMAL in the screenshot,
so the section was hidden — flip it and the button is back, now inside the popup. The user also
confirmed the hours-with-data marking design as shipped ("this works better"), so it stands
unchanged.

## A 24-row day can still be mostly silence — the listing now says so (2026-08-28) — user-specified

**The user's domain fact, and the gap it exposed**: the vendor's export writes **0 for an hour the
meter was offline or switched off**, so a day can hold all 24 rows and read as complete while the
meter was silent for most of it. The row count (`intervalCount`) — the only completeness signal the
listing had — cannot see this.

**The marking**: the readings listing (the live-monitoring explorer, **back office only** — the
portal never renders this listing and gains nothing) derives per-day *hours with data* from the
bound meter's own hourly store and marks any day short of its row count: "24 · 18h with data" in
warn, "no hours with data" for a fully-silent day, with the vendor's 0-means-offline behaviour
explained in the title text.

**Two honesty rules carried the implementation**: a day the hourly store never covered shows NO
marking — a reading from the upload era has no hour-level truth behind it, and "0h with data" there
would be a claim about silence where there is simply no evidence; and the marking never changes
exclusion or flag semantics — it is information, the operator's exclusion mechanism is the act.

**Verified 27/27**, including a manufactured partial-silence day: six hours of a real complete day
zeroed in the meter store behind the running page → the row read "24 · 18h with data" → the six
hours restored from the CSV's own values, confirmed by sum.

## Live monitoring's circuit page: readings first, grouped context, and a freeze that gripped the wrong days (2026-08-28) — user-specified

**The layout ask**: the always-open upload card pushed the stored readings below the fold, and the
readings are what the visit is for. The recording flow now lives behind a **Record readings**
button in the page header, opening a native `<dialog>` (the repo's established modal pattern);
the readings open at the top as a working table — **latest first, sortable by clicking any header,
filterable** (one date, a range, status, in/out of savings band), **paginated at 10/20/30 per page**
so the list is never longer than a month. Per-row **exclusion survived the redesign** — nearly
shipped as a silent loss, since the old panel carried it and the new table's spec didn't mention
it; it is the operator's main correction tool on this screen, so it is a column now, with the
reason required inline.

**The header cards ask**: grouped stories, not one tile per figure. Three cards — **The agreement**
(benchmark fixed for the term · contract in force since · billing started, each "not recorded"
stated rather than blanked), **The demo behind it** (the demo baseline, titled "· in force" when no
rescale has moved it, else both figures; the demo-measured benchmark via `deriveBenchmark` over the
live demos, with a note when the agreed figure differs from what was measured), and **Savings**
(this month · last month · this year · overall, each band-chipped over its own days, against the
baseline in force; days recorded/excluded/flagged in the footer).

**A real freeze bug found by the e2e, not by the report**: excluding a monitoring day on Ace City
was refused with "Frozen — the benchmark is confirmed and fixed for the term." That rule protects
the post-install days a benchmark was COMPUTED from — but `classifyDay` cannot tell a post-install
commissioning day from a monitoring day, and Ace City's benchmark came from its DEMOS: these
monthly rows never fed it, so the freeze was gripping days that were never part of the computation.
Fixed in the phase derivation, not by weakening the rule: benchmark confirmed AND resting on demos
or an explicit override → the day is a monitoring day; a circuit whose benchmark was computed from
its own post-install days keeps the freeze exactly as before.

**Verified 25/25** (dialog open/close; latest-first; both sort directions on date and kWh; all four
filters partitioning correctly against the flagged dead-meter days; single-date; 10/20/30 with the
30 cap; paging; exclusion round-tripped against the row and re-included). **Two harness lessons in
one suite**: assertions must derive expectations from the data on screen, not hardcode the other
environment's file — and a suite that leaves the table sorted by kWh ascending hands the next
section a first page of zero-kWh days.

## The billing rows are a projection of the meter store now — the review gate is gone from this path (2026-08-28) — user's decision, reaffirmed

**The review-gated hand-off shipped earlier today lasted a few hours.** The user looked at stage —
meter section full of readings, live monitoring still "awaiting readings" — and reaffirmed the
instruction the hand-off had answered only halfway: "i told you to centralise them they both should
use the same table same readings." The reaffirmation is the decision (the case for the review gate
was made and overruled), so the gate went, recorded as **CON-45 amendment (k)** in `00-intake.md`.

**The design now**: `MeterHourlyReading` is the single source of readings; `MeterReading` (the
billing grain) is its **automatic daily projection**, maintained by `projectMeterStoreToCircuit`
(`src/lib/meter-billing-handoff.ts`, rewritten) whenever a bound meter's import commits. One upload
on the meter page → figures on the meter dashboard, live monitoring, the circuit page and billing
at once. Correction is post-hoc via the existing exclusion/supersession mechanisms, not a gate in
front of the numbers.

**The invariants hold without the human gate, and the e2e drives each one:**
- **INV-02**: `MeterReading.rawFileId` is required, so every projected row traces to a
  `RawReadingFile` whose bytes are in S3 under `Ingest/`. An import made before this pipeline
  (stage's) has no stored bytes — its file is **reconstructed from its own hourly rows** and named
  "(reconstructed from meter store)" rather than passed off as the original.
- **INV-09**: each day is checked as it lands — partials stored but auto-excluded; a day above
  CON-20's >80% suspect bound or negative is stored and flagged. On stage this immediately caught
  **15 days of exactly 0 kWh in April** — a dead meter reading as "100% savings".
- **INV-03**: a row a released calculation consumed is never restated — driven in the e2e by
  locking a row behind the open form and re-importing: left byte-identical, conflict counted.
- **ADR-005**: a changed value supersedes (old value kept), never overwrites; an auto-partial
  exclusion clears when the day fills out to 24 hours (the MS-07 "resolution against a replaced
  value" lesson), while a human exclusion is never touched.
- **Idempotent**: re-importing the same file changes nothing, asserted on counts and superseded sums.

**The row-wise pre-save review is NOT dead**: it remains the flow for uploads made on the circuit
page itself — files with no bound meter behind them — and the S3-resume fix from the earlier stitch
(a pending CSV readable back from storage) stays, since it also un-strands reviews interrupted by a
reload.

**Stage was backfilled live**: the projection ran from the local checkout against the stage DB
(schema was already current — the user had deployed), reconstructing the raw file for the existing
import and creating 190 daily rows. Verified over the public HTTPS path on the DEPLOYED UI: Ace
City reads **On target · benchmark 66.4% · measured 64.8% · 190 days · last reading 2026-08-28** —
from the single upload the user had already made. Dev verified 11/11 (both stores provably equal:
every daily figure asserted equal to the sum of its own hours in SQL).

## One upload, one pipeline: the meter store and the billing store are stitched (2026-08-28) — user-caught gap

**The report**: readings uploaded on the meter page showed on the meter dashboard, while live
monitoring still said "awaiting readings" — "they are acting as two different tools." The user
offered a full merge as an alternative, with the condition that whichever answer wins had to be
argued, not asserted.

**The answer: two stores, one pipeline — and that split is the industry's own shape, not this
codebase's quirk.** Utility metering architecture runs a validation step (VEE — validate, estimate,
edit) between raw interval telemetry and "revenue-grade" data, and billing consumes only the
validated side. That maps exactly onto what was already here: `MeterHourlyReading` is raw hourly
telemetry, CON-45's row-by-row review is the VEE step, and `MeterReading` is the revenue-grade
daily store that benchmarks, live monitoring and bills read. Merging the stores would either let
unreviewed numbers reach a billed figure (what INV-02/INV-09 exist to prevent) or block the
monitoring view behind a review it does not need. **What was genuinely broken was the seam: one
file had to be uploaded twice, once per store.** Now the meter import files the same bytes into the
circuit's review queue by itself, and the operator's review is the only step left between one
upload and every surface.

**The pieces, each load-bearing:**
- `handOffToBillingReview` (`src/lib/meter-billing-handoff.ts`): after the hourly commit, the same
  text goes to S3 under the private `Ingest/` prefix (CON-30 — bytes before interpretation) and a
  `RawReadingFile` is created for the bound circuit. Deduped by filename+size against files already
  awaiting review, so a re-import cannot queue the same review twice. A meter with no circuit, or a
  circuit with no install date, is stated on screen rather than silently skipped.
- **A pending CSV is now resumable from S3.** `textForUpload` read a CSV's text only from the
  client, so any pending file not opened in the same session — a hand-off, or simply a reload
  mid-review — was stranded in the queue forever with no way to open it. It falls back to reading
  the stored object now; this also fixed the pre-existing reload case nobody had hit yet.
- **The circuit page and the live-monitoring page both announce a waiting file** ("filed by the
  meter page's import — Review it") instead of leaving it invisible: the panel only knew about
  files chosen in its own session.
- **The review link goes where the review is visible.** A commissioning-phase file links to the
  circuit page's current step; a monitoring-phase file links to `/admin/live-monitoring/[circuitId]`
  — on a finished circuit the readings step is a collapsed done-section, and a link into a
  collapsed section is a dead end (the e2e caught exactly this: the callout present but hidden).
- `MeterCsvImport.rawReadingFileId` links the import to its review, so the meter page's imports
  list shows "Billing review pending →" / "Billing review done" — the file's whole journey from
  one row.

**Verified end to end with the real 190-day export, 14/14, zero console errors**: one upload on the
meter page → 4,536 hours in the meter store AND a review filed (bytes confirmed under `Ingest/`) →
the live-monitoring page announces it → Review it renders 190 rows read back from S3 with no client
text → Save 190 readings → 190 `MeterReading` rows (`source: csv`) → live monitoring flips Ace City
from "awaiting readings" to a measured figure with day count and last-reading date. Two harness
traps, both this repo's documented classes: a wait on `/average/i` matched the review screen itself
and raced the commit (the DB probe then honestly read 0), and the "no 'none yet' anywhere" assertion
was wrong because fourteen OTHER circuits honestly say "none yet".

## Sortable columns, an assigned-by-default filter, and a rename eWeLink will not allow (2026-08-28)

**Renaming a meter cannot be done, and the finding is worth keeping so nobody rebuilds it.** The
ask was to rename in the vendor system rather than locally, which is the right instinct — a
local-only name would drift from the eWeLink app and make it unclear which meter somebody is
standing in front of. CoolKit does document the endpoint (`POST /v2/device/update-info`, taking
`deviceid` and `name`), and it is metadata rather than actuation, so INV-08 would not have stood in
the way. **The live account refuses it: `error 407 — the path of request is not allowed with
appid`.** This application's API role is not granted that path, which is CoolKit's to change, not
something this end can work around. The user's call was "if it cant be done then leave it", so the
action, the vendor write and the field were all removed rather than shipping a control that always
errors — the eWeLink client is read-only again, and its lack of any device write is once again the
guarantee INV-08 rests on. The route that works today needs no code: rename in the eWeLink app,
then Sync account. Only the 407 → `EwelinkPathNotAllowed` mapping was kept, because any endpoint
can return it and a named error beats a bare number.

**A local `displayName` column was built, applied to dev, and then withdrawn in the same session** —
correctly. It was the answer to the wrong question: with the rename living in the vendor, a second
local name is exactly the drift to avoid. Withdrawn rather than dropped by a follow-up migration,
since it was uncommitted and dev-only.

**The list defaults to ASSIGNED meters.** On this account 30 of 45 devices are unbound, and an
unassigned device is mirrored but not watched — it raises no alerts and is not yet the product's
problem, so by default it buried the fifteen that are. Chips are Assigned · Needs attention · Not
assigned · All devices, each carrying its own count.

**Columns sort on click**, with two rules that are the whole design: text starts ascending while
figures and state start at the end that answers why anyone sorted (biggest power, worst state
first); and **a meter with nothing in the sorted column always sinks, in both directions** — thirty
dashes floating to the top is not an ordering anybody asked for, and "sort by power" means "show me
the ones that have one". Asserted in both directions.

**Two card actions were wrapping below their heading and reading as stray controls** (user-caught,
screenshot). The heading column sized to its own unwrapped paragraph, which is wider than the row,
so the button had nowhere to go but the next line — `min-w-0 flex-1` on the text and `shrink-0` on
the action, the shape `PageHeader` already used. The layout audit gained the rule: a card's action
must sit on the heading's line, within 40px of the card's right edge.

## The user's stage screenshots caught three defects in the new meter screens (2026-08-28)

**The worst was a false claim, proved by arithmetic before touching anything**: the daily chart
showed 08-14 as "3.8 kWh · partial" while the stage database held a complete 24-hour day totalling
18.58. `meterHourly` took the newest `days x 24` ROWS — and with today only 18 hours old, the
window reached just 6 hours into the oldest day (336 − 18 − 13×24 = 6; 6 × ~0.64 ≈ 3.8, exactly
the figure on screen). A truncated query dressed as a partial day is a false statement about a
complete one, and partiality is precisely what this chart promises to report honestly. It windows
by DAY now, from the latest stored day back.

**"Touching the edges and spilling out of corners" — the user was right, and the audit now measures
it.** `.card` deliberately carries no padding of its own; every older caller adds `p-*`, and the
new meter cards mostly did not — so the fleet bar, the readout, the charts and the tables sat flush
against the rounded corners. All padded, and the verification now asserts in PIXELS that no card
child sits within 8px of its card's edge on either page, rather than trusting a screenshot glance.

**The Imports card could not contain its content** (user-caught, same round): a four-column table
in a half-page card, holding vendor filenames that are themselves wider than half a page, can only
overflow into a horizontal scroll — so the match method and the uploader were off-screen until the
reader scrolled. Rebuilt as a stacked list, matching the Events card beside it: filename on its own
line, then range · hours · match · uploader as a wrapping metadata row. The audit gained the
general rule rather than a fix for this one card — **no `.card` may need a horizontal scroll at
desktop width** (`scrollWidth > clientWidth` on the card or any descendant), which is the class of
defect a screenshot catches and a render-only check never does.

**The hero wrapped at ordinary laptop widths**: at 1024–1280px the 5/12 gauge column is narrower
than the gauge plus its labels, so V/A/PF fell underneath and dragged the panel tall, leaving the
counters panel with a hollow middle. Two changes: the label column takes `flex-1` (zero flex-basis
— it can never overflow the line and trigger a wrap on a wide screen), and the two-panel split
starts at `xl` rather than `lg`, so below it the panels stack full-width.

**Also learned from the same screenshots**: the user had already deployed to stage themselves and
put the module to real use — 15 meters assigned, and the CURRENT Ace City export (Feb 20 → Aug 28,
4,536 hours, ~18 kWh/day steady) imported cleanly, "chosen by hand" because a first import has
nothing to match against. Which also settles something about the older sample file: its Dec–Jun
data (92% zeros, then ~6/day) cannot be the same meter — it remains in dev as test data only, and
stage never saw it.

## The meter screens rebuilt to the researched design (2026-08-28) — user-directed, canvas first

**The sequence the user chose**: a fresh design on a canvas first ("do fresh design", then "do it
for all three theme types"), researched against how energy-monitoring products present meter fleets
and detail pages, and only then "implement the design to current pages". The canvas
(claude.ai/code/artifact/45e24661…) holds the two screens in all three product themes plus a light
"ledger" alternate sketch; the implementation maps the design onto the EXISTING token system rather
than the mockup's literal hex, which is why all three themes worked on the first screenshot with
zero per-theme code.

**What the research contributed, and where it landed**: a fleet screen answers "is everything
reporting?" before showing the inventory — so the four stat tiles became one **Fleet health band**
(a segmented proportion bar + counts + history total); a list row pairs a value with its trajectory
— so the Power column gained a **24h sparkline** from the poll samples (rendered only at 3+ points:
two samples draw a trend no data supports) and Today became a **ceiling-track bar**; a detail page
ladders hour → day → month and leads with power against capacity — so the readout is now a
**gauge** of watts against the circuit's CONNECTED LOAD (Σ count × wattage — the instantaneous twin
of the daily kWh ceiling, `connectedLoadW` on the view model), beside an **energy-counters panel**
whose today figure runs on the same ceiling track. A **Daily consumption** bar card (14 days) now
sits above the 7-day heatmap — the trend is where a retrofit reads as a cliff, the heatmap answers
when within each day — and an **Events** card assembles the meter's recent life (alert
opened/closed with reasons, imports with their match method) from rows of record rather than a new
table. Partial days are amber, never a short blue bar: a short bar reads as a quiet day, which a
partial day is not evidence of.

**The lime rule carried through**: `--signal` (the brand's "lime marks a verified value") is the
gauge arc, the sparkline stroke and the ceiling fills; `--chart-mark` blue is stored history —
live vs stored is a colour distinction now, in every theme, without a single new token.

**Verified**: 21/21 import suite, 16/16 portal suite (the shared `MeterReadout` gives the portal
the same gauge for free; a meter with no inventory falls back to the plain figure), 694 unit
tests, `tsc`/`lint`/`build` clean, zero console errors, screenshots in all three themes. Harness
assertions updated where the copy deliberately changed ("this month so far" → "kWh this month";
the stat tiles → the fleet band) — and one self-inflicted lesson: running a suite twice in one
command makes the second run fail against the first run's own import.

## The meter module: a hundred-fold scale error, and the hours the API will not give (2026-08-28) — user-specified

**The ask, settled over several rounds**: the vendor API is used ONLY for the realtime picture of a
meter when somebody opens it; only the last read value is stored; the hourly series comes from CSVs
downloaded off each meter; an hourly cron checks two things — offline after **two consecutive**
failed fetches, and whether the day's consumption is beyond what the circuit can draw; and because
a CSV carries no meter identity, the system matches it against stored hours and **always asks the
operator to confirm**.

**The defect underneath all of it, found before building on top of it: every stored power figure
was a hundred times too large.** UIID 190 meters (POWR316/316D/320D — all 45 on the account) report
each electrical datapoint in HUNDREDTHS, and both the poll and the device sync stored the raw
integer. A 1,153 W lighting circuit sat in the database as **115,335 W**. The scale is not inferred
from the model name — it is proved by physics the device reports alongside the figure: `voltage:
22945` is 229.45 V and `24224` is 242.24 V, Indian mains, and only the hundredths reading puts them
there; V x I then reconciles with the reported power at a power factor of 0.88–0.90 on every device
checked. Same class as the water tank's `levelMax` (a raw 45 that meant 75%): **a plausible wrong
number survives every freshness check ever written, because nothing about it looks stale.**
`src/lib/ewelink-scale.ts` owns it, `mainsPlausible` keeps the same check available at runtime, and
a device type whose scale has never been established returns **nulls, never raw figures** — a number
shown at an unknown scale reads as fact. The poll was also asking for `oneKwhData`, which these
devices do not report at all; it asks for `dayKwh`/`monthKwh` now.

**The sync no longer stamps `lastReportedAt`.** It was taking the account listing's cached `online`
flag — already observed stale — and claiming the device reported at that moment. Mirroring what
devices exist is the sync's job; deciding health is the poll's, against a live read.

**Alerting is on the transition, and the database enforces it.** One OPEN alert per meter per kind,
guaranteed by a partial unique index (`meter_alerts_open_unique`), not by an application check an
hourly job can race itself past. The outage start is stamped once and kept across a run of bad polls
— "down since 09:00" is the fact somebody acts on, and restamping it hourly would erase it. An
alert is never deleted; it closes with a stated reason.

**The out-of-range check is a physical ceiling, not a statistical band.** A circuit cannot draw more
than everything on it running flat out all day, so the ceiling is `theoreticalDailyKwh` of the
ORIGINAL fixtures (what the wiring ever carried, so a partly-completed retrofit cannot make it
fire), with 10% headroom for metering tolerance. A band around recent days would fire on a festival
or a season, and this alert has to mean *go and look at this meter*. A circuit with no load
inventory yields **`unknown`**, which neither opens nor closes an alert — not knowing whether a
reading is possible is not evidence that it is.

**The hourly series cannot come from the API, and that is settled rather than assumed.** The devices
do hold their own hourly buffer — `getHoursKwh` reports a descriptor spanning 744 slots, a month of
hours — but no public REST endpoint returns its contents. So the series comes from the CSV, parsed
by the pipeline CON-45 already built: the user's real export was recognised as `sonoff` with **zero
unreadable rows**, 4,536 hourly values over 190 days, no new parser needed.

**The finding that shaped the matching, and it came from measuring the file rather than reasoning
about it: 92% of those 4,536 values are exactly zero, and the first non-zero reading is 174 days
in.** A run of zeros identifies nothing — every idle meter agrees with every other idle meter,
perfectly, for as long as you like. So a match is counted in DISTINCTIVE hours (both sides non-zero
and equal, minimum 8), and a comparison with too few of those reports **no evidence** rather than a
confident wrong answer. A meter that disagrees on more than 2% of the overlap is ruled out however
much else lines up — and the proposal is the qualifying candidate, deliberately **not** the top of
the sort, because a meter can lead on matches and still be the one the evidence excludes.

**Filing a file against the wrong meter is the mistake this is built around**: it puts one society's
consumption into another's monitoring and looks entirely normal afterwards. So analyse and commit
are two acts, nothing is written by the first, the screen names the meter the evidence points at
when it is not the one being viewed, and the button then reads "Import here anyway" with the
override recorded on the import row. The commit re-derives everything from the file text — the
browser's parsed rows are never trusted.

**Two performance traps avoided by reasoning about the real file, not the test one**: an `OR` of
4,536 clauses is a query Postgres plans badly or refuses, so the delete is grouped by day (complete
days in one statement, only a genuine partial day gets its own) — and deleting the whole day range
instead would be wrong, dropping hours a denser earlier import held that this file does not cover.
The insert is one `createMany`, the lesson the 275-day Ace City import already paid for.

**A figure is never shown without its age** (`meter-live.ts`), on either surface. A meter unreachable
for three hours still has a last known reading worth seeing; presenting it as the current one is the
water-tank lesson. The portal is held to a longer read floor than the back office, so a page left
open cannot spend the account's vendor allowance.

**Screens**: the back office list opens with what needs attention rather than the inventory (forty-
five healthy meters bury the two that stopped answering last night), then summary tiles, then a
table carrying state, power now, today against the circuit's ceiling, history held, and who is
chased. `/admin/meters/[id]` adds the live readout, what the meter measures, the hourly chart and
the import history. The portal gets its own Meters tab, list and detail, built from the SAME view
model (`meter-view.ts`) so the two surfaces cannot disagree about what is true — they differ only in
what they let you do. INV-05 is enforced in the query, which takes the viewer's own societyId as its
only scope.

**Verified against real devices and real rows** — 42 browser checks across three scripts and 18
against the database, zero console errors, zero page errors. A live poll of two real meters stored
934.13 W / 244.88 V / 4.33 A and 615.12 W / 252.07 V / 2.71 A, confirmed by `psql`; the alert
lifecycle was driven through first-failure, second-failure, staying-down, recovery, the capacity
ceiling and an unreachable poll leaving a capacity alert standing, with the index itself refusing a
duplicate; the user's real 190-day export was imported through the browser (4,536 hours stored),
re-uploading it then matched its own meter **on the 354 hours that carry a reading**, a re-import
changed nothing, and uploading it on another meter was flagged by name. **The refusal was driven
through a path the client cannot pre-block** — the permission revoked behind the open form — and
refused by name, writing neither readings nor an import record. 691 unit tests (was 651);
`tsc`/`lint`/`build` clean.

**The hourly chart was rebuilt after the user rejected the first version, and the rejection was
right.** It began as 24 bars per row, and a bar 65px wide by 20px tall cannot encode a value: the
real series holds a 60% regime change — 1-5 June at ~15.9 kWh/day, 7-13 June at ~6.0 — and it
rendered as fourteen identical rows of blue. It is a day x hour HEATMAP now, with each day's total
as its own bar alongside: the cell says what happened in that hour, the bar says what the day came
to, and neither is legible from the other. Three states stay distinct — consumption, a reported
zero, and an hour the export never carried — because a missing hour and a quiet hour are different
facts. **The colour scale is linear, deliberately**: a square-root curve was tried first and made a
0.29 kWh hour read at two thirds of full accent when it is a third of the peak, and on a product
whose figures are billed, a scale that flatters the low end is one that misleads. Verified by
measuring the painted pixels rather than by eye — the two regimes now sit at 0.80 and 0.61 oklab
lightness where before they were identical — and screenshotted in all three themes.

**A screenshot of the detail page then caught the meter module's worst copy defect: it said two
opposite things at once.** "Last known, read 16 min ago. These are not current figures." sat
directly above "Answering and sending fresh readings." The cause was a staleness threshold picked
by feel — 15 minutes — against a poll that runs HOURLY, so every healthy meter would have carried
that warning for 45 minutes out of every 60. A warning that fires on the normal case is one people
learn to ignore, and the real one goes with it. The threshold is tied to the poll cadence now (90
minutes means a scheduled read was actually missed), and the two sentences are one: `readingCaption`
covers age and reachability together, because two independent sentences about one fact will
eventually disagree.

**Three smaller defects from the same screenshots**: `Basement · basement` (several backfilled
circuits sit in the Basement and carry the light type "basement", so the label read as a rendering
fault — `circuitLabelOf` collapses it, and the four places that built that string by hand now share
it); `4536` without a thousands separator next to a tile that had one; and a `<select>` for the
meter's owner rendered in all 45 table rows, which made the list read as a form and gave the one
column nobody scans the most visual weight. The owner moved into the assign panel that already
opens per meter, and both are saved together.

**15 of the 45 device names in the account carry surrounding whitespace** ("AIPL S70 A Gurgaon "),
which is invisible on screen and silently breaks every exact match against them — it is what made
one verification fixture appear not to apply at all. `syncMeterDevices` trims on the way in.

**Two test-harness notes, both already recorded once here and both caught again**: `.lbl` uppercases
and `innerText` returns RENDERED text, so "Power now" is "POWER NOW" — match case-insensitively.
And a wait target has to be unique: `Covers` is the preview's label *and* the imports table's
column header, so the wait resolved instantly against the wrong element and the assertions read the
wrong part of the page.

**Not built, and not claimed**: an S3 copy of the uploaded CSV (`MeterCsvImport.s3Key` exists and is
unused — the readings trace to the import row, not yet to the bytes); real delivery of an alert by
email or SMS (ADR-008 is still Proposed, so an alert is in-app plus a log line); and none of this is
deployed to stage.

## The tank is a lit vessel, and the chart says when each reading arrived (2026-08-25) — user-corrected twice

**Two corrections, both mine to make, and the second reversed the first.** Asked to make the water
visible, the first attempt lightened the WATER — wrong twice over: it lost the brand blue and left a
tint sitting on a tint. The user's own words settled it: *"keep the water color as it was. just
lighten the color of tank"*, then, once the vessel went light, *"the tank is not visible with the
white background. broad the box shadow. make the border more visible"*. So the water is `--accent`
again and only the **vessel** changed: `--surface`, a real `2px solid var(--field-border)` edge — the
token that already guarantees a ≥3:1 control boundary, used here for the same reason inputs use it —
and a broad three-part lift, because the vessel sits on a card of the identical colour and dissolved
into it without one.

**The level figure takes its ink from whatever is actually behind it** (`--tank-ink-dry` on the dry
vessel, `--tank-ink-wet` on the water), because one fixed colour necessarily fails against one of the
two. `--tank-ink-wet` is `var(--text-on-accent)` and deliberately **not** a hardcoded white: dark
theme's accent is a *light* periwinkle, where white-on-water measures 2.2:1 while reading fine in
light theme. Submerged tick labels flip the same way.

**A real bug the lighter palette exposed, present since the feature shipped.** The wave elements are
deliberately far larger than the tank and sit above their own top edge to make the surface undulate —
unclipped, they painted the whole **empty** half of the vessel, so a 30%-full tank rendered as a full
one. Invisible while the water was a saturated accent on a tinted ground; obvious the moment the
vessel went light. `.tank-water { overflow: hidden }` clips them, and the check asserts a 30% tank is
drawn 30 ± 1.5% full rather than trusting the eye. **Worth remembering as a class**: a decorative
overflow is only invisible while the two surfaces it spans are the same colour.

**The chart now answers "when".** Every reading is a dot; hovering one reports its level, its moment
in IST and its age, with a crosshair marking it — because a flat line of identical values is either a
calm tank or a silent sensor, and only the timestamps distinguish them. Each point also carries a
`<title>`, so touch and screen readers get the same fact without a pointer.

Verified in a browser with contrast computed from the pixels actually painted rather than from the
tokens intended (11 checks + 9 freshness), water tanks 28/28, portal 24/24, smoke 23/23; 505 unit
tests, `tsc`/`lint`/`build` clean. No migration.

**A dev-only false alarm, run to ground rather than dismissed** — reported as *"when I open the tank
the first time it comes fine, but on refresh the older colors come back"*, and the app was never
wrong. Turbopack serves `globals.css` at a **fixed URL** whose name does not change when the file's
contents change — proved by editing the file and re-reading the served `<link>`:
`chunks/[root-of-the-server]__1cibrky._.css` before and after. So a browser can hand back a pre-edit
stylesheet on a reload while the still-open tab keeps whatever HMR pushed into it, which is exactly
"fine until I refresh". A production build content-hashes the filename, which is why stage never
showed it. A clean browser at HEAD rendered correctly on four consecutive loads, sampling
`elementFromPoint` at three heights over three seconds each so a wave-animation phase could not hide
the symptom. **The general shape**: before believing a style regression, check whether the stylesheet
the browser is holding is the one on disk — in dev they can differ at the same URL.

## A raw level is not a percentage (2026-08-25) — user's question found it

**"How is it showing 45%, where it can only detect 25-50-75 and 100%?"** — the question that found a
real bug. The Smart Life app was right and we were wrong, for a reason no amount of staring at the
staleness would have revealed.

`liquid_level_percent` is named like a percentage and carries a `%` unit, and **is not one**. Its
range comes from the device's own thing model, and these IT56WLCW controllers declare it **0–60**:

```
"liquid_level_percent": {"type":"value","min":0,"max":60,"step":1,"unit":"%"}
```

So raw `45` is 45/60 = **75% full** — exactly what the app draws, its fill sitting just above the
75% marker. We clamped the raw to 0–100 and showed 45%, **understating every tank on the account by
a third**. On a product that bills against measured figures, that is the class of error INV-02
exists for.

**The fix**: `WaterTank.levelMax` stores each device's declared maximum, learned from
`/v2.0/cloud/thing/{id}/model` at sync time and **cached per product** (every device of one product
shares a model, so a 200-tank account costs a handful of calls, not 200). `normaliseLevel()` does
the arithmetic in one place and every read goes through it with that tank's own max. A device whose
model declares nothing falls back to "already a percentage" — never assumed. **The guard that
matters**: a zero, negative or NaN max would produce `Infinity`/`NaN` and land in a figure a society
reads as its own water supply, so it falls back rather than divides.

**This also corrects the previous entry's conclusion.** The cloud was never lying and our reads were
never stale — the shadow said 45 because 45 is what the device reports; we were misreading it. The
staleness work stands on its own (that controller really had not reported for two hours, and the
energy-meter control proved the API fine), but it was **not** the cause of 45 vs 75. **Worth
remembering as a class**: when an external value disagrees with a trusted display, check the units
and the declared range before concluding the source is stale — a plausible wrong number survives
every freshness check.

**A second thing the raw response settled**: the four float probes are named `25% / 50% / 75% /
100%`, and the app's screen draws exactly those markers. They have reported nothing since 18 June
and all read *dry* while dp101 reports a live level — so the discrete probes and the analogue
channel disagree, which is a question for whoever installed the controller, not for this codebase.

**Deploy note**: migration adds one column defaulting to 100, so existing rows keep today's
behaviour until the next sync learns their real range. Stage's already-stored readings hold the raw
value and need a **one-time, non-idempotent** re-expression (`raw ÷ level_max × 100`) after the sync
populates `level_max` — run once, verify counts before and after.

## Connected is not reporting, and a device instant is read in IST (2026-08-25) — user-caught

**Three reports in one investigation**: "the Smart Life app shows 75% but our app shows 45%", "there
have been no reading logs since we deployed", and "time is also showing incorrect."

**The 45 vs 75: our number was never wrong.** Read three ways — the shadow, the associated-users
listing and the v2 device record — the **Tuya cloud itself holds 45**, timestamped `11:40:48Z`, and
the device's own `update_time` matches. It is `online: true` and has pushed nothing since. So the
Smart Life app is showing something the cloud API does not serve (it reads the device directly, over
LAN or a push channel the shadow lags). **The defect was the screen implying that figure was live.**
A sensor connected but silent for over an hour now reads **Not reporting**, keeps showing its last
level, and the tank page says outright that the Smart Life app may show a fresher one read from the
device. Worth remembering: `online` means *connected*, not *reporting* — treating them as the same
thing is how a stale number gets presented as a live one.

**The time was mine.** `formatDateTime` reads UTC parts — right for a **wall-clock appointment**
somebody typed (a 10:30 survey visit must echo back 10:30), wrong for a **machine instant**, which
happened at a moment and must be read where the reader lives. An 11:40Z reading rendered as "11:40"
told an Indian reader it was 5½ hours older than it was. `formatInstant()` renders **Asia/Kolkata
explicitly** — the server runs in UTC, so "local" on a Server Component would be exactly the wrong
answer — and `timeAgo()` puts the age in words beside it. Both formatters keep their own tests so
the distinction cannot quietly collapse; the rule is now: *typed by a person → UTC read; stamped by
a machine → IST*.

**A latent signing bug, found while probing**: Tuya verifies the signature over the path with query
parameters **sorted by key**. Single-parameter calls sort by accident; the paginated device listing
emitted `page_size` before `last_row_key`, so page 2 would have failed with a bare "sign invalid"
the moment the account exceeded 20 devices. `signedPath()` sorts.

**The readings were never missing** — 4 per tank on stage, filed every 30 minutes exactly as
designed, all reading 45 because the source has not changed. "No new logs" and "no logs" look
identical when the value is flat.

**Verified in a browser (9 checks, zero console errors)** against fixtures built to the reported
shape: a 2-minute-old sensor reads Online, a 2-hour-old one reads Not reporting with the
explanation, and the rendered timestamp matches an **independently computed** IST string rather than
a hardcoded one. 500 unit tests.

## The portal is a workspace at any width (2026-08-25) — user-caught, twice

**Two reports, both fair**: "why there is so much of empty space. it gives a feeling of a mobile page
on desktop… current view is fine for mobile", and then "you havent applied the changes on society
portal? it is not like how you shared in artifacts."

**The width.** Every portal page capped itself at `max-w-3xl` — 768px — so on a wide monitor it read
as a phone page down the middle of the screen. `src/app/portal/portal-shell.tsx` now owns the chrome
*and* the container (fluid on a phone, up to **1200px** on a desktop), replacing the same header
copied into three pages. 1200 rather than the whole screen because prose still has to be readable.
Each page lays its own cards into columns at `lg`: dashboard 7/5, committee 7/5, tanks 2→3→4 across.

**A real overflow, found by measuring rather than looking**: at 390px the tab row pushed its fourth
tab **60px off-screen** — two tabs fitted a phone, four never could, and the row had no `flex-wrap`.
Same class as the admin nav's wrap fix from 2026-08-14, caught this time because the check asserts
`scrollWidth <= innerWidth` on every tab at both widths instead of eyeballing a screenshot.

**The designed tabs are now built**, as the visible placeholders the user asked for ("for now they
will be like a place holder. visible but dummy"): **Dashboard** (the real "needs you" work first,
then pending tiles and an empty consumption chart), **Water tanks**, **Lighting** (the audit trail —
before, after, saving — real when a benchmark exists, honestly empty when not), **Committee**.
`StatPending` and `ChartPending` in `ui.tsx` are the shared primitives so every surface states an
absent figure identically: a dashed tile reading `—` with the condition that will fill it, and a real
axis frame naming what goes in it. **Nothing invents a number** — the suite asserts no currency
figure appears anywhere on the portal.

**Also removed**: the dashboard's own Portal accounts card, which was the committee list a second
time once the Committee tab owned it.

**One thing surfaced for the user rather than fixed**: their stage screenshot showed **two accounts
both holding office-bearer**, which contradicts the copy on that very screen ("exactly one holds the
office-bearer designation"). The portal path cannot produce it — `checkAccountCreate` refuses the
authority outright — but `createPortalAccount` on the **admin** side accepts any authority with no
"at most one" guard, and `03-features.md`'s own rule 2 only says *at least* one. Whether a society
may hold several (the authority table lists "President, secretary, treasurer") or exactly one (which
is what transfer semantics and every screen's copy imply) is a product decision, not a bug to pick
unilaterally — raised, not silently resolved.

## A society manages its own committee (2026-08-25) — user-asked, and already in the blueprint

**The ask**: "the society admin can add delete users under their own society… or if needed we can
leave the user update or add option from society portal if thats too much of a change", with a
follow-up reminder: "the society doesnt have any admin access. They only have society level access."

**It was a small change, and the rules were already written down.** `03-features.md`'s own authority
table for FEAT-108 has always said the office-bearer may "manage the society's own portal accounts",
and its rule 6 says "PER-01 creates the first office-bearer; that person creates the rest" — there
was simply never an acceptance criterion for it and nothing built. **FEAT-108-AC-10** is that
missing statement (AC-9 was taken), recorded in `03-features.md` and `backlog.yaml` per AGENTS.md's
scope rule. `/portal/committee` is the screen; the pure rules are `checkAccountCreate` /
`checkAccountDeactivate` in `portal-authority.ts`, the same split as the transfer act.

**Society-level only, three ways, none of them a UI courtesy:**
- the society is read from the signed-in `Profile` row and **`createSocietyAccount` takes no
  `societyId` argument at all** — there is nothing for a request to lie about (INV-05);
- **the office-bearer designation is not issuable here.** It moves by transfer, so there is always
  exactly one; an "add another office-bearer" path would quietly produce two. Smuggling
  `office_bearer` into the `<select>` is refused server-side and told to use the transfer instead;
- a portal account is a `Profile`, which can never mint an admin session (INV-01, separate table).
  An email belonging to an `AdminUser` is refused with the **same message** as any other collision —
  whether an address is internal is not a society's business to learn.

**Remove is deactivate, never delete**: a portal account has *acted* — it approves installation days
and FEAT-108-AC-3 records the authority it held at that moment — so the row must survive or those
records point at nothing. Self-removal is refused, and the office-bearer cannot be removed until the
designation is passed on.

**The password is the one genuinely unresolved part, and it is stated rather than hidden**: the
office-bearer sets a temporary password and it is shown once, on screen, to hand over — because
there is no email provider in this build (ADR-008 still Proposed, delivery is R1). An invite link is
the better answer and should replace this the moment email exists; the code says so at the point it
matters.

**Verified in a browser (17 checks, zero console errors)**: the account lands against the viewer's
own society as committee; only committee and manager are offered and the smuggled authority is
refused with nothing written; removing deactivates; the office-bearer's own row offers no Remove; a
committee member gets the list with no Add and no Remove; and a portal account still cannot reach
`/admin/societies` or `/admin/users`. 7 new unit cases; 494 total. No migration.

**Designed first**: the society page was redesigned as a tabbed workspace (admin: Dashboard · Users ·
Water tanks · Lighting; portal: Dashboard · Water tanks · Lighting · Committee) on a canvas, with
every unbuilt metric drawn as a dashed "—" tile naming the condition that produces it and every
unbuilt chart as a real axis frame — the user's explicit choice over sample figures, and this repo's
own convention since the Portfolio's untracked KPIs.

## Water tank monitoring: the Smart Life mirror (2026-08-25) — user-specified, designed then built

**The ask**: water-level sensors on societies' domestic tanks live in the company's Smart Life
(Tuya) account; mirror them into the product, assign each to the society it serves (bulk and
singly), show residents their own tanks with a proper water animation, add an API configuration
page, and — added mid-design — **record every level on the half hour** so stats and history exist.
Designed first on a canvas (all five screens, matching the app's own tokens), then built end to end.

**The client cannot send commands, structurally.** `src/lib/tuya.ts` knows the token endpoint, the
device list and a shadow read — nothing else. INV-08 (monitor-only for pump hardware) is enforced by
what the module is able to say. The signing scheme (string-to-sign construction, token splice,
uppercase HMAC) is pinned by unit tests in `tests/tuya-sign.test.ts`, because Tuya answers any
mistake with a bare "sign invalid". **Two live API shapes found the hard way**: `/v2.0/cloud/thing/
device` returns a **bare array**, not the `{devices: []}` wrapper other Tuya listings use — the
exploratory probe's fallback chain had masked this, and the lib read 0 devices until checked
directly; and its `page_size` caps low (>20 → "param size too much"), so the listing paginates by
`last_row_key`. **The general shape**: a probe whose result-extraction tries several shapes tells
you it worked, not which shape worked.

**Pages read the mirror, not Tuya.** `water_tanks` caches every device — energy meters stay listed,
dimmed and unassignable, so nothing in the account is invisible — and `tank_level_readings` holds
one sample per tank per run of the half-hourly job (ADR-003's queue, third job type; same
single-link chain discipline as the gate-pass sweep, rescheduled in `finally` so a Tuya outage
skips a sample without killing the chain, and "not configured" is a normal state it ticks through).
The status page and the portal refresh live best-effort and fall back to the mirror.

**Assignment is INV-05's scoping key**: bulk from the list or singly from the tank page, gated to
`manage_users`, recorded with who and when. The portal (`/portal/tanks`, a new tabs row on the
portal) is scoped server-side to the viewer's society — verified both directions. The society
detail page lists its own tanks. **Credentials** are a singleton `TankApiConfig`, operations-only,
save-and-test in one act; the secret is write-only (never returned, never logged; blank keeps it),
with `TUYA_*` env fallback. Note: the access secret was pasted into chat by the user — worth
rotating in the Tuya console at some point, same class as the AUTH_SECRET note in Current Blockers.

**Verified against the real account** (28 browser checks, zero console errors; worker run live:
seeded → 2 real readings filed → rescheduled 30 min out, one link). One UI bug found by the e2e:
a checkbox inside a `ClickableRow` toggled twice — its own `onChange` plus the td's click handler —
netting to unchecked; the td handler now skips clicks whose target is the input. 487 unit tests.
Migration `20260825120000_add_water_tank_monitoring` purely additive. **Stage needs**: migrate,
restart both pm2 processes (the worker carries the sampler), then enter the credentials on
`/admin/water-tanks/settings` as an operations account.

## The light replacement is somebody's job before it is a record (2026-08-25) — user-asked

**Reported against the circuit page**: "before light replacement record there should be an option to
first schedule the replacement and assign the replacement task to inspector/installation engineer
team, who will do the job and update this record. which can also be done by the assignee if needed
but with a relevant warning message."

**The form appeared the moment the baseline window closed, with nobody's name on it.** A new step —
**Schedule & assign the replacement** — sits in front of it in `circuitSteps()`, and the record is
genuinely locked until the work is handed to a named engineer or inspector ("Unlocks once the
replacement is assigned"), not merely discouraged.

**The day is a `ScheduledEvent` (`installation_day`), not a column on `Circuit`** — the schedule
module's third kind, and the reason it was built. The crew's replacement day lands on their own
calendar beside their surveys; reassigning moves it; un-assigning cancels it rather than leaving a
day booked for nobody. `Circuit` gained only `replacementOwnerId`/`replacementAssignedAt`/
`replacementAssignedById` — the assignment's provenance, which is genuinely a circuit fact — and
`ScheduledEvent` gained an optional `circuitId` so commissioning work can point at the circuit
rather than only at the deal.

**Authority, mirroring the survey**: operations *or* whoever holds this deal's field work may hand
it on; the assignee or operations may book the day; the picker offers only engineering/inspection
accounts holding `manage_survey`, and the action re-checks the team and the permission. Recording
the work is unchanged for the assignee; anyone else recording it sees the warning ("You can record
it for them, but only if the work has actually been done") — the same rule, same wording, as the
survey.

**`SurveyVisitDetails` became `VisitDetails`** (`src/components/visit-details.tsx`): the survey visit
and the replacement day answer the same four questions — who is going, when it was handed over, when
they are due, who to ask for — and a second copy would have drifted within a week.

**Verified in a browser (17 checks, zero console errors)**: the step precedes the record and the
record's form is absent from the DOM until assigned; sales is not offered; the assignment stores who
did it and when; the day lands on the schedule module and on the assignee's own calendar with the
site contact; ops is warned but not blocked; a field account who is *not* the assignee is not
offered the arrangement; and a phone number with nobody's name against it is refused. Schedule
16/16, survey visit 24/24, assigned-turn 18/18, smoke 23/23; 480 unit tests.

**And a third report on the same feature: "I assigned it to the installation team but can't find the
task in the installation team account."** Two separate causes, both real, neither in the assignment
itself:
- **Field work listed only surveys.** It queried pipelines by `surveyOwnerId`, and a light
  replacement is assigned on the **circuit** — so the crew holding one saw "Nothing assigned to you"
  under a heading promising "the surveys and installations assigned to you". It builds one list of
  work rows from both sources now (survey, replacement, installation), each saying what the job is,
  when they are due and who to ask for, and drops off when the work is recorded.
- **The calendar hid anything older than a fortnight.** A 14-day lookback filtered out a visit
  booked for an earlier date — ordinary on demo data, and the case that most needs chasing — so the
  assignee's own schedule said "nothing booked for you" while the work sat assigned. Every event
  still marked `scheduled` now shows, however old; being still-scheduled *is* being not closed out.
  **The general shape**: a list scoped by one foreign key, under a heading that promises every kind
  of assignment, is a lie the moment a second kind exists.

**Then a correction to the same step, from the user, the same day**: "this should not be accessible
before the light installation is scheduled." The step counted as done the moment a crew was named,
so the record opened with no day agreed. It needs **both** now — and the reason is not tidiness: the
date recorded there is CON-19's excluded pivot and the day the post-install window starts from, so
work recorded against a visit nobody arranged is a date nobody agreed to. Until the day is booked
the step stays current and names the missing half; the record reads "Unlocks once the replacement is
scheduled with a named crew". **The refusal is server-side** — a locked step is not a gate —
verified by cancelling the booked day in Postgres behind the open form and submitting.

**A second defect the same report exposed, one level up**: the deal page still said "Submit the
completion gate pass, then record the light replacement". `circuitNextLabel()` was a second,
hand-written copy of the circuit ordering and had drifted **twice** — it kept the pre-2026-08-24
order (the departure gate before the work it itemizes) and knew nothing about the new assignment
step, so a deal told an operator to record work nobody had been asked to do. It now takes the same
facts the spine does, and two unit tests assert the two agree either side of the assignment. The
circuit *state* cannot distinguish them — `awaiting_installation` covers both — so `CandidateFacts`
carries `replacementAssigned`, read from the row on both screens that render the label. **Worth
remembering as a class**: a label that restates an ordering defined elsewhere will drift, and the
drift shows up as a screen confidently naming the wrong next step.

**A harness note, not an app defect**: `billing-run-check` and `gatepass-order-check` both fail on
the fresh `firsthing_dev` database because they expect fixtures (`bill-soc`, an active contract) that
the new database has never had — the same "dev DB holds only the seed" gap already recorded. The
billing board itself renders correctly with its empty state, checked directly.

## One schedule for every appointment (2026-08-25) — user-specified, mid-build redirect

**Started as "show who the survey is assigned to, when, and who to call at the society", and the
user redirected it while it was being built**: "keep a schedule/meetings module for this sole
purpose… whenever a task is assigned to someone that needs to be on a specific schedule or is a
meeting, schedule it as meeting in backend so everyone can see as a calendar their coming
schedules", and "that common module be used everywhere." The first cut had put `surveyScheduledAt`
and the contact fields on `Pipeline`; those columns were dropped again in the same session
(migration `20260825061500_add_schedule_module` drops what `20260825060000` had just added) in
favour of a `ScheduledEvent` table.

**The rule the module establishes: an owning record never stores its own time.** A demo meeting, a
survey visit and (next) an installation day are all `ScheduledEvent` rows pointing back at what they
are about, so rescheduling, cancelling, who-is-expected and what the calendar shows are written once
rather than per feature. A new kind is an enum value plus a caller. `src/lib/schedule.ts` holds only
pure logic (labels, day grouping, `dayRelation`) so it unit-tests without a request context.

**Two callers today, which is what makes it a module rather than a table**: logging a lead books the
demo meeting (assignee = the sales owner), and arranging a survey visit books that (assignee = the
field person holding it). `/admin/schedule` is the read side — your own by default, the whole team's
for operations, grouped by day, with a past day whose appointment is still open flagged rather than
hidden. It is deliberately **not** permission-gated: everyone has appointments.

**Design decisions worth keeping:**
- **A meeting may now be dated in the future** (scope note on FEAT-001). It could not be, which is
  right for a lead recorded after the fact and makes a calendar of *coming* appointments impossible.
- **A meeting already held is stored as `done`, and recording the proposal outcome closes it out.**
  Otherwise every logged lead would sit on the calendar forever as an appointment nobody attended —
  the "not closed out" flag would mean nothing within a week.
- **"Overdue" is a property of the DAY, not the hour.** A visit booked for 10:30 is not overdue at
  10:31; it is in progress.
- **A date-only appointment reads "All day"**, never 00:00 — that would claim a precision nobody
  entered.
- **Un-assigning cancels the visit** rather than leaving it booked for someone who is not coming;
  re-assigning moves it to the new person.

**The visit card, which is what prompted all this.** The deal and survey screens both carry one:
who is going, their team, when the hand-over happened and by whom, the visit slot, and who to ask
for on arrival — falling back to the deal's own contact rather than showing a blank, because
arriving with someone to call beats arriving with nobody. The field list shows the time and the
contact, soonest first. **The assignee arranges it from the SURVEY page, not the deal** — a field
account is redirected away from the deal, so the first version's link pointed at the one screen the
intended user cannot open. The card also offers reassignment, since naming who is going with no way
to change it is the dead end reported repeatedly this week.

**The user's own question — "I didn't assign it yet, have I?" — was answerable only from the logs**,
which is the gap this closes: `pipeline.survey_assigned` showed it was assigned 2026-08-24 20:49 UTC
by their own account. `surveyAssignedAt`/`surveyAssignedById` now record it on the row.

**Verified in a browser**: schedule module 16 checks, survey visit 24, both zero console errors,
every figure asserted against rows rather than the screen; the non-assignee refusal was driven
through a path the client cannot pre-block. Seven neighbouring suites unchanged; 475 unit tests,
`tsc`/`lint`/`build` clean.

**Three deploy lessons, all real, one of them mine:**
- **`prisma migrate deploy` does not regenerate the client.** The stage build failed type-checking
  on `scheduledEvents` until `prisma generate` ran on the box.
- **Two builds against one `.next` corrupt each other.** The user's own deploy script failed with
  `ENOENT … _clientMiddlewareManifest.js` because a build of mine was still running on the box when
  theirs started. Deploys are theirs to run (`scripts/deploy-stage.sh`, git-based); do not build on
  the server alongside it.
- **A new route needs a clean `.next` on the server** — a stale cache reported `ENOENT` on
  `src/app/admin/schedule/page.tsx` while the file was plainly there.

## Assigned work belongs to the person holding it, not to their team (2026-08-25) — user-caught

**Reported**, looking at a deal whose step 2 already read "Assigned to Inspector": the next step
should be the assignment, the assignee should see it in their own dashboard, "instead it is showing
the form directly… after the assignment it can also be surveyed from here but with a warning that
its assigned to this person."

**The assignment was decoration for everyone except the assignee.** `whoseTurn` matched on **team**,
and `STEP_TEAMS.field` includes `operations` — so an ops account looking at a survey already handed
to an inspector still got the ordinary blue "Run the site survey · Continue", with nothing naming
who held it. The rule is now: **a named assignee outranks the team.** The step is theirs; everyone
else gets the amber waiting callout. Operations is still never blocked (the callout carries "Open it
anyway"), and neither is another field account who could genuinely cover the visit — but both are
told whose work they are stepping into. Sales is told and given no way in, as before. Unassigned
work still falls back to the team that does it, so picking up unclaimed work is unchanged.

**The warning follows through to the screen where the recording happens**: the survey page names the
assignee for anyone who is not them. Warning on the deal page and then handing over a form that
looks like anybody's is where the original complaint came from.

**Verified in a browser (18 checks, zero console errors)** and on stage against the reported deal:
ops is told whose step it is and can still open it; the assignee sees no warning about themselves
and finds the survey in their own Field work list, which opens straight onto it; another engineer is
told whose it is and does *not* see it in their list; sales is told, and the callout carries no
link; with nobody holding it the deal asks for the assignment first. **One harness note**: the field
list's rows are `ClickableRow`, not anchors, so "is there a link to it" proves nothing — click the
row and assert where it lands.

## Saving closes the form, and correcting a record is operations' own act (2026-08-25) — user-caught

**Reported**: "on edit and save the form should close instead it reloads and feels like nothing
happened on click just a flicker." Then: "Here also give option to update date. But make sure all
these edit options are for admin only."

**The save worked every time.** The form submitted on the same URL, so a successful save re-rendered
the identical open form over a card nobody could see — a flicker with nothing to show for it. Both
lead-details and proposal forms now close on success and stay open on a refusal, which is the one
case with something left to do there. **The proposal form had the same bug latent for one outcome**:
"agreed" and "declined" move the deal on so the form stops rendering anyway, but "undecided" leaves
it at the lead stage — the identical flicker, waiting for someone to pick that option. Both moved
from `useActionState` to `useTransition` (the pattern `admin-users-client.tsx` already uses),
because the action's own result is what decides whether to close.

**The logged date is correctable now**, from the deal or from the society's own leads card where it
is shown — and reads as a date there rather than as ISO.

**Editing is OPERATIONS ONLY, deliberately stricter than `mayAct`.** `mayAct` governs acting *on* a
deal — the assignee, the creator, or ops. Correcting what the record *says* (the date it happened,
whose it is) is a different act: the owner and creator fields exist precisely so that the people
they name cannot quietly rewrite them.

**A second circular date rule, the twin of the meeting one fixed the same day**: the lead's logged
date was ordered against the society record — but on the lead path the society row is created *by*
the lead, so the rule refused every correction that moved the date back, which is the only direction
anyone moves it. The create path carried it too, with the same effect on any backdated lead for a
new society; it now applies that ordering only when the society already existed. A lead still cannot
be logged in the future, nor after the decision that came out of its meeting. **Worth remembering as
a class**: ordering a record against a row that the same act creates is always circular, and it
fails in the direction nobody tests.

**Verified in a browser (25 + 10 checks, zero console errors)**, then on stage: saving closes both
forms and the card shows the new values immediately; a refused save keeps the form open, says why,
and stays on the editing URL; an undecided proposal closes its step and its outcome appears on the
page. **The operations gate was driven through a path the client cannot pre-block** — the form
opened legitimately as operations, the actor's own team moved off operations in Postgres behind the
open form, then saved: refused by name, wrote nothing, team restored afterwards. Sales sees no Edit
and gets no form from a direct link either. Six neighbouring suites unchanged; 455 unit tests,
`tsc`/`lint`/`build` clean.

## A lead can be corrected, and a team's permission says which one it is (2026-08-24/25) — user-asked

**Two reports, one goal — hand a lead to marketing with the right date.** "Change the date to
02-01-2026 and also the person to whom assigned should be from marketing team", then, mid-build,
"Permission type not available for marketing team."

**Nothing about a lead could be changed after logging it.** Contact, phone, meeting date and owner
were all fixed at creation, so a lead that landed on the wrong account had no route to the right
one — CON-24 refuses a second lead for the same (society, service line), so the record was stuck
with whoever it was first given to. The stage lead that prompted this was owned by an account
called "Inspector". `updateLeadDetails` + an Edit on the Lead details card fix that, opening on
`?edit=lead` and closing by dropping the parameter — the same "a step you open" shape as the demo
proposal, for the same reason: a Cancel is only meaningful when getting there was a state change.
The owner picker offers admin and sales only; the action re-checks the team **and** that the account
holds `manage_pipeline`, since an "owner" without it could not open the deal they own. Handing a
lead on **while it is still a lead** returns it to the new owner to confirm (FEAT-001-AC-2); on a
deal that has already advanced it deliberately does not, because freezing a live deal behind an
approval nobody is waiting on is not what that AC is for.

**"Permission type not available for marketing team" — it was available, and that is the point.**
The account form listed five grants as bare nouns (`Manage pipeline`, `Manage survey`, …) with
nothing tying any of them to the team just chosen, so a Sales / Marketing account looked like it had
no permission of its own. `TEAM_PERMISSIONS` (`src/lib/admin-teams.ts`) names what each team's work
actually needs; the form preselects it, marks it NEEDED, gives every grant a line saying what it
buys, and states the consequence when one is missing — "it will not appear when assigning a lead",
which is the real symptom, since the owner picker filters on `manage_pipeline`. Changing the team
swaps the team-derived grants and leaves anything granted by hand alone. It is guidance, not a gate:
operations holds everything by design.

**Dates now read DD-MM-YYYY** (`src/lib/format-date.ts`), across the deal screens. The parts are
read in **UTC deliberately** — every date in this schema is stored at UTC midnight, and a local
`getDate()` on one shifts the day backwards for any viewer west of Greenwich, the same off-by-one
CON-22's billing arithmetic already avoids the same way. Form controls keep ISO, which is the only
thing `<input type="date">` parses. Sites outside the deal screens (circuits, readings, portal)
still render ISO and are a follow-up sweep, not silently done.

**A real rule found wrong while building this, and fixed on both paths**: the meeting date was
ordered against the **society record**, so a meeting held last week for a society being entered
today was refused — and a quick-created society is always stamped `now()`, so that was *every*
backdated lead. Meeting the committee is what causes the record to exist; the ordering was
backwards. Removed from `createLead` and never added to the edit path. The lead's own logged-at date
still carries it, because that one genuinely is about our records. The meeting still cannot be
dated in the future, nor after the proposal decision that came out of it.

**Verified in a browser (18 checks, zero console errors)**, then again on stage over the public
HTTPS path: the date reads `02-08-2026` and the ISO form is gone; the owner's team is named on the
card (which is how "Inspector · Field inspection" became visible as the anomaly it is); only
lead-owning teams are offered; reassigning warns before it saves; the date and the owner both
change, asserted against the row, not the screen; handing it on returns it to be confirmed. **The
engineering refusal was driven through a path the client cannot pre-block** — the option smuggled
into the `<select>` with `page.evaluate` and submitted — and refused by name, writing nothing.
Regressions unchanged: proposal cancel 19/19, survey assignment 21/21, lead ownership 18/18, field
access 16/16, smoke 23/23; 455 unit tests, `tsc`/`lint`/`build` clean.

**Two harness notes**: `page.locator("form")` matches the sidebar's **Sign out** form first — the
trap already recorded here once for `button[type=submit]`, now caught again; target the native
`<dialog>`. And stage accounts all use `password123` while in development (the user's own note),
which is what made the stage verification possible at all.

## The demo proposal is a step you open, not furniture (2026-08-24) — user-caught

**Reported**: "Why does this box come back even when I cancelled it. I cancelled and when I came
back it was still there." — then, on what closing should leave behind: "close as its still pending
as it was in the previous step before this box opened."

**Cause: Cancel had nothing to cancel.** `ProposalForm` rendered unconditionally on the deal page
whenever `stage === "lead" && authoritative`, so the Cancel added the same day could only navigate
away — and the box was back the moment the reader returned. The state that decided the box was the
deal's own stage, which a Cancel must not touch (nothing was decided).

**Fixed by making the open step addressable**: `?step=proposal`. The next-step callout links to it,
the step map's own step-1 link and the "waiting on step 1" pointer use the same href, and Cancel
drops the parameter (`router.replace(pathname)`) rather than walking history. Closing therefore
leaves the deal exactly as the user described it should — step 1 still In progress, step 2 still
locked, nothing written — and a later visit lands on the callout, not a half-filled form.

**It also removed a duplicate the page had been carrying since the sequencing work**: a blue
"Record the demo proposal decision · Continue" card sat directly above the very form it pointed at,
and its href was the page the reader was already on — the dead-Continue defect already reported
twice. One step is one box now: the form REPLACES the callout while open and carries the callout's
own line as its subtitle. **Worth remembering as the general shape**: a Cancel is only meaningful
when entering the thing was itself a state change. Adding one to a permanently-rendered panel
produces a control that appears to do nothing, which is how this was reported.

**A second defect, found by dumping the page rather than by the report**: the step map interpolated
a missing assignee straight into its summary, so a deal that had plainly been surveyed but held no
stored owner rendered the literal **"Assigned to null"**. It now says the record is missing,
matching how the map already reports a rank-inferred step with no artifact behind it.

**Verified in a browser (19 checks, zero console errors)**: closed on arrival; the callout opens it;
a clean cancel asks nothing and a dirty one confirms; refusing keeps what was typed; leaving and
returning does not reopen it; nothing is written by any of it — asserted against the row, not the
screen; and the step still saves from where it now opens, on a disposable deal so the seed lead
stays a fresh lead. Neighbouring suites unchanged (survey assignment 21/21, field access 16/16,
lead ownership 18/18, smoke 23/23); 444 unit tests, `tsc`/`lint`/`build` clean.

**One deploy note worth keeping**: `pnpm build 2>&1 | tail -3 && pm2 restart` does NOT stop on a
failed build — a pipeline exits with `tail`'s status, so the restart fired against a `.next` a
concurrent build was still rewriting, and stage served "Could not find a production build" until a
clean build and restart. Check the build's own exit status, not the chain's.

## The circuit page is an accordion: the active step is the only open form (2026-08-15) — user-specified

**The user's second round on the same screens, with screenshots**: "Not happy with this ui
arrangment. Everything is displayed one by one. instead it should be like. whichever state is
active to be taken action on should only be the open form. rest should be closed with only
header/title mentioning the step and either marked done and a button to edit if option available.
or disabled with header/title section so we know we dont need to act on it its a future task."
Implemented literally as `src/components/step-section.tsx` (hook-free, Server-Component renderable,
native `<details>` for the toggles — same rule as `ui.tsx`): the current step renders as the one
open, accent-bordered form; done steps are closed ✓ headers whose record sits behind a "View"
toggle — **including still-live controls**, so a submitted gate pass's approval buttons live behind
that toggle rather than as a permanently open card; locked steps are disabled headers stating what
unlocks them, no link, no toggle. The circuit page maps `circuitSteps()` onto these sections and
embeds the existing workspaces as step bodies (`MonitoringWindowPanel`/`DemoReviewPanel` gained an
`embedded` prop that drops their own headers — the step header already names the window and carries
the Day-X-of-5 / urgency chip). The always-open `RescaleForm` — the specific thing the user's first
screenshot showed — is likewise behind its own "Record a verified light-count change" toggle, since
it is occasional maintenance, not a step. The FEAT-015 review and the escalated-state notice fold
into the benchmark step's body; the standalone benchmark-confirmed banner is gone because the
step's own summary carries the figure.

**Verified end to end in a browser (Playwright/system Chrome), 41/41, zero console errors, zero
page errors**, walking one deal lead → survey → eligible candidate → meter_installed →
pre-window-with-gate-pass → benchmark_confirmed → closed-lost, asserting at each stage that the
*right single form* is the open one and the others are genuinely absent from the DOM (not hidden):
at `eligible` the load-validation field renders and the gate-pass textarea does not exist anywhere;
at `meter_installed` they swap; at pre-window the reading form is open, the done gate pass is
closed with its status chip, and **the approval control is provably behind the View toggle**
(invisible before the click, visible after); fully done, no step form exists on the page at all and
the rescale form only appears once toggled. Plus the spine checks (locked stages carry no links,
GATE-01 KYC routing, closed-lost freezes the map) and zero horizontal overflow at 390px on both
pages. All fixtures ("Flow Sequencing Test" society and everything cascading) removed afterward,
confirmed by count query. `tsc`/`lint`/`build`/`vitest` all clean; no schema change in this batch.

**One harness note**: Playwright's screenshot caret-hiding injects `caret-color: transparent` as an
inline style, which React 19 reports as a hydration mismatch — a console error that looks like an
app bug and is not. Screenshots now pass `caret: "initial"`.

## A reading window restart left a silent black hole for writes (2026-08-15) — user-caught

**Reported**: "Saved a reading using the form. got 200 response. but the readings not appearing
anywhere," with a network capture (200 OK, `x-action-revalidated: 1`) and two screenshots — the
post-install step at "Day 0 of 5" with the date field showing `08/21/2026`, and the monitoring
dashboard's row for the same circuit reading "0/5 — Awaiting first reading."

**Confirmed against the row, not guessed**: the circuit's `postInstallWindowStartAt` was
`2026-08-25` — correctly moved there by the already-shipped restart logic (`restartFromDate`,
"the later of tomorrow and the midnight after the last recorded day") after an automatic ±5%
anomaly on a reading dated `2026-08-24`, itself part of a catch-up batch of dates run ahead of the
real calendar. The five readings the user had already recorded (`08-20` through `08-24`) were all
now *before* the restarted window start, so `getWindowProgress`'s `date: { gte: windowStartAt }`
filter — used everywhere a window is read: the readings table, the day count, the monitoring
board — correctly excludes every one of them. That part is working as designed.

**The actual defect: the write side had no matching check.** `recordDailyReading` upserts on
`(circuitId, windowType, date)` unconditionally — nothing compared the submitted date against the
circuit's own `windowStartAt` before writing. So a reading dated `2026-08-21` (what the form's date
field still held, since `date` isn't reset after a submit — only `consumptionKwh`/`anomalyNote`
are) landed a real, silent 200: the upsert succeeded, `x-action-revalidated: 1` fired, and the row
either updated in place or was created — and then was permanently invisible everywhere, forever,
since every read filters on the same `>= windowStartAt` clause the write never checked. Same shape
as this session's own standing rule ("the guard belongs on the write path nobody is looking at
while building the new one," first named at MS-04's FEAT-040 hole) — the restart logic was built
and tested from the read side; nobody asked what happens to a write that lands behind it.

**Fixed in `applyCommissioningReading`** (`monitoring-actions.ts`, the shared row-level function
both the single-day form and the CSV upload go through, so both entry points are covered by one
change): a submitted date earlier than the circuit's current `windowStartAt` is now refused outright
— `"{date}: the window restarted on {windowStartAt} — record a reading on or after that date
instead,"` logged as `commissioning.reading_before_window_start` — rather than silently upserted.
Per this repo's own rule ("a refusal with no log line is a refusal you cannot verify," MS-08), the
log line was written first specifically so the fix's own verification could tell a real refusal
apart from a client that never submitted.

**A second, related gap closed in the same pass, since it's what set the trap**: `MonitoringWindowPanel`'s
date field defaulted to `todayISO()` unconditionally — which, on this catch-up-dated demo data, is
*also* before the restarted window start, so even a fresh attempt with the field untouched would hit
the same refusal by surprise. The panel now takes `windowStartAt` as a prop and defaults to
`max(today, windowStartAt)`; a restart that happens while the panel is already mounted (revalidation
updates the prop without remounting the component) is picked up the same way, adjusted **during
render** rather than in a `useEffect` — the project's `react-hooks/set-state-in-effect` lint rule
correctly flagged the effect-based first draft, and React's own documented "adjusting state when a
prop changes" pattern (comparing against a tracked-previous-value state, no effect) is what's used.

**Verified against the real circuit itself, carefully** — a refusal is a no-op by construction, so
it's safe to reproduce the exact reported request (same stale date, same circuit) against live data
without touching it, but a *successful* write is real data and was verified against a disposable
fixture instead, never the user's own: 7/7 checks, zero console/page errors. Against Mahagun
Puram's real circuit — the date field now defaults to `2026-08-25` (the live window start) instead
of today; resubmitting the exact stale date from the report's network capture is refused by name,
naming the actual restart date; the pre-existing `08-21` row is confirmed untouched by direct query
(still `7.92`, not the deliberately-wrong `999` the refused submission carried). Against a disposable
fixture built to the same restarted-window shape: the date field default tracks a *future* window
start too; a reading dated exactly at the window start is accepted, written, and rendered; a date one
day earlier is still refused. Fixture removed afterward, confirmed by count query — 4 societies,
unchanged. `tsc`/`lint`/`vitest` (287 cases, unaffected)/`build` all clean; no schema change.

## A KYC "not applicable" reason looked like it landed under the wrong card (2026-08-15) — user-caught

**Reported**: a screenshot of the not-applicable field showing "Society is not GST-registered." —
"this should be part of GST CERTIFICATE card. instead its showing up in RECENT ELECTRICITY BILL
card."

**Not a data or state bug — confirmed by reading the whole chain, not assumed.** `page.tsx`'s
`items.map()` gives each `<Card key={item.type}>` its own `KycItem` instance with `type` correctly
bound (`type={item.type}`), and `markKycNotApplicable` persists via
`db.kycRequirement.upsert({ where: { pipelineId_type: { pipelineId, type } } })` — the `type` passed
in is the one closed over by the specific card's own component instance. There is no shared state,
no index-based key, no reordering between renders (the checklist order comes from the static
`KYC_REQUIREMENTS` array in `src/lib/kyc.ts`, not DB row order). A reason typed into one card's field
and submitted from that card's own button was always going to persist against that card's own type.

**The actual defect: the copy, not the wiring.** `kyc-item.tsx`'s not-applicable field had a
hardcoded label ("Not applicable to this society"), hint, and — critically — a hardcoded GST-flavored
placeholder ("Society is not GST-registered.") on **every** card regardless of document type, since
neither field's copy was parameterized by `type`. On a fresh pipeline both requirements are
"outstanding," so both cards' identical-looking forms are visible on the page at once, and nothing in
either one names which document it belongs to beyond the card's own title, scrolled above a fairly
tall stack (upload grid, follow-up field) by the time a user reaches this control. The user's own
report is exactly what that produces: filling in and submitting the Electricity Bill card's own
(correctly-scoped, correctly-persisted) field while believing it was still the GST card's.

**Fixed by parameterizing the copy, not the data model** — `KYC_TYPE_LABEL` (already existed in
`src/lib/kyc.ts` for status displays) is now also used to build the field's label
(`"Not applicable — GST certificate"` / `"Not applicable — Recent electricity bill"`) and the
button's own text (`Mark "GST certificate" not applicable`), so the control names its own document
even out of context of the card's title. A new `KYC_NA_EXAMPLE` map gives each type its own
plausible placeholder (the electricity card's is "Common-area electricity is billed to the builder,
not the society." rather than a GST-flavored example that made no sense there) — extends the same
way `KYC_REQUIREMENTS` already does for any future document type, rather than a special case for
just these two.

**Verified in a browser (6/6, zero console/page errors)**: both cards render distinct, self-naming
labels and buttons; the GST-flavored placeholder now appears on exactly one input, not both; the
electricity card gets its own example text. Screenshotted for the record. **One process note**: an
earlier regression re-run of `flow-sequencing.mjs` (from the prior session's fix) had its own
end-of-script cleanup skipped when I re-ran it a second time — a stray "Flow Sequencing Test" society
was found still sitting in the local dev database while confirming this fix's own fixture was
removed, caught by listing every society rather than trusting a bare count. Removed. `tsc`/`lint`/
`vitest` (287 cases, unaffected)/`build` all clean; no schema change.

## CON-45 built: SONOFF ingest → review → baseline → savings → monitoring (2026-08-17) — user-specified, end to end

**The user's spec, built in full and verified against their real meter export**: upload the SONOFF
CSV on a specific circuit's own page (their stated preference — no global picker to upload the
wrong society's sheet into), the system derives everything from the circuit's record, every
produced day is reviewed **row by row** before anything saves, and one reading store feeds the
pre-install report, the post-install savings report, and monthly monitoring. Plan first
(`docs/engineering/13-meter-ingest-sonoff.md`), then four decisions put to the user (range-not-
month, replace the day-level ±5%, partial-day handling, one store), plus three mid-build
refinements from them (colour bands everywhere a variance shows; exclusion as a persistent
mechanism usable any time before a report; hours 24/12+custom). Recorded as **CON-45** in
`00-intake.md`, with scope notes on FEAT-012/FEAT-045 in `03-features.md` and `backlog.yaml`
(validator: 15 errors/263 warnings, the documented baseline).

**The finding that shaped the design**: replaying MS-07's own ±5% blocking day-band against the
real 4,536-row export produced **32 blocking findings for a month of perfectly healthy readings**
(86% of genuine days violate it — real daily range 4.17–38.87 kWh around a 13.6 median). The band
was detecting Tuesday, not faults — the same "asking the wrong question" class the commissioning
side had already been through on 2026-08-15. The replacement: pre-install days are judged against
the **load inventory's theoretical figure** (Σ count × wattage × hours ÷ 1000; ±5% flag, ±10% red,
never blocking), post-install and monitoring days as **savings bands against the baseline**
(≥65 green · 60–65 cyan · 58–60 yellow · 55–58 orange · <55 red — the user's exact numbers — plus
a violet "check the meter" band above CON-20's 80%, since a dead meter reads as 100% savings).
One colour system, defined once in `src/lib/circuit-load.ts`, used by the review table, the stored-
readings view and all three reports; a band is never the only signal (the % and a label always
accompany it, per the blueprint's own colourblind/greyscale rule).

**What was built** (5 commits, `eafbf1f`..`2897605`): DeviceType/DeviceReplacementOption catalog
(`/admin/device-catalog`, 1–5 compatible replacements per original — the installer's dropdown reads
the mapping, never the whole catalog) · CircuitDevice load inventory on the circuit page (frozen at
light replacement, same guard shape as FEAT-040's) · SONOFF matched by exact header signature
(BOM-stripped) with no AI call, unknown formats still falling back to the AI path ·
`applyMappingAllDays` (range parsing) by refactoring the shared interval pipeline out of
`applyMapping` · the review flow (`reading-actions.ts` + `circuit-reading-panel.tsx`): phase derived
from the circuit's own dates (pre = day after `meterInstalledAt`; the install day, the replacement
day and today always excluded; monitoring = one day **before** the last stored reading, per the
user's 13-Nov→12-Nov overlap rule, that day alone superseded by the fuller value), dispositions
new/stored_match/stored_changed(warn-keep-stored)/supersede/released(INV-03)/out_of_window,
accept/reject per row, include-in-average toggles on pre days, partial days stored-but-excluded
with the interval count in the reason · per-line replacement recording on the installation step ·
three print-styled reports (excluded days struck through with reasons, never hidden; monthly is
kWh-only deliberately — the ₹ figures stay with MS-08's released calculation so two sources can
never disagree) · post-hoc exclusion via the one `excludedAt` mechanism, frozen with the figure it
feeds (baseline at replacement, benchmark at confirmation, billing at release).

**Commit is server-authoritative**: everything re-derives from the raw file plus the circuit's
record inside the transaction; the client's rows are never trusted. One recompute function owns
`preInstallBaseline` (average of non-excluded pre days) and the benchmark decision (CON-20 in-band
→ `benchmark_confirmed`; out-of-band → **no benchmark written**, FEAT-015 review raised — FEAT-014's
semantics kept). Monitoring commits still file zero days as blocking anomalies (INV-09). Legacy
window-flow circuits (Mahagun) keep their manual panels untouched — a circuit uses one flow, never
both stores under one baseline.

**Verified end to end with the real file** (Playwright + its own headless Chromium — **system
Chrome is no longer installed on this machine**, worth knowing for the next session): 25 + 29
browser checks across two scripts, zero console/page errors, every figure asserted against the
database rather than the screen. Highlights: 4,536 rows → 190 days, 0 unparseable; 158 dead-meter
days folded behind the out-of-window toggle; all three variance bands landing on the file's own
numbers (38.87 → +12.5% warn, 31.79 → −8.0% flag, 33.61 → −2.7% ok against a 34.56 theoretical);
14 rejected days genuinely absent from the store; baseline exact to 1e-6 at every reshape
(19.7400 → 34.7567 after exclusions); the pre-report's warn/investigate path filing a non-blocking
anomaly into the existing queue; 18 stored pre days verified unchanged on re-upload; the partial
day (13 of 24 intervals) auto-excluded with the reason stored; **benchmark confirmed at 64.1747%**
(computed independently in the test from the CSV, matched to 4dp); the monitoring overlap day
superseded 6.13 → 11.08 kWh with the old value retained; and **the ops gate driven through a path
the client cannot pre-block** (permission revoked behind the open review; the commit refused by
name and wrote nothing; restored, it succeeded). Fixture removed by cascade and confirmed by
ownership query, not just count — every remaining reading row belongs to Mahagun Puram's
pre-existing circuit.

**Two UX defects found by the E2E itself, both fixed**: `revalidatePath` inside the commit action
re-rendered the accordion, advanced the step, and **unmounted the review panel before its "saved"
summary could render** — the operator would see their form vanish (the exact "saved but nothing
happened" class the 2026-08-15 black-hole fix dealt with); the commit no longer revalidates, the
summary stays up, and a Done button refreshes deterministically. And the seeded local password is
`password123` (not the stage one) — plus the psql boolean trap struck in its **inverse** form this
time: `||` concatenation casts to `'false'`, while bare `-tA` prints `f`.

**Leftover S3 objects, same cause as every prior pass** (PutObject-only credentials): a handful of
uploads under `Ingest/Sonoff_Verification_Colony/` — added to Current Blockers in spirit; the DB
rows behind them are gone.

**Deployed to `stage.firsthing.earth` (2026-08-17).** Backup first (184 KB with a real dump
header — size checked, per the standing 0-byte lesson), then rsync + `pnpm install` (no new deps) +
`prisma migrate deploy` + build + both pm2 processes restarted. **The two CON-45 migrations were
already applied on stage** — the user had attempted a deploy themselves earlier which failed
partway; verified correct by querying the migration history and the three new tables directly
rather than trusting "no pending migrations". Device catalog seeded via targeted psql upserts (not
the full seed, which carries password-bearing test profiles). **Found and fixed in passing:
`firsthing-job-worker` had been stopped since ~2026-08-15 05:00** (12 restarts, ELIFECYCLE
failures) — restarted, stable after 44s, and ADR-006's chain verified intact: exactly 1 pending
`gatepass_sweep`, 327 done, no fork. Verified over the public HTTPS path (Playwright headless
Chromium): login, `/admin/device-catalog` rendering the seeded types and mapping,
`/admin`, `/admin/readings`, `/admin/monitoring` all 200, and a real circuit page rendering the
new Load inventory section with zero console/page errors — that 200 is the meaningful check, since
the page's query now includes `devices` and `meterReadings` unconditionally. The one dashboard
error-log line post-restart is the long-documented Server-Reference restart artifact;
`unstable restarts: 0`. **The user also said mid-deploy that git push/pull on the server is now
allowed** — this deploy was already mid-flight on rsync; switching the deploy flow to git is open
for next time, pending which remote (origin is still the public third-party repo).

**Deliberately not done**: manufacturers 2 and 3 (one signature-table entry each when their sample
files exist); wiring MS-08's billing UI to consume this store (MS-08 remains the one `proposed`
milestone); migrating legacy `CommissioningReading` circuits onto the unified store.

## Nineteen pre-system societies onboarded by SQL, not by upload (2026-08-26/27) — user's redirect

**The user stopped the document-upload backfill mid-build and replaced it**: "we should take a
different approach... For the whole data we need only two documents per society. 1.) agreement and
2.) post installation savings report... its a one time activity. and that too for only 19
societies." So: read the two documents per society by hand, land the facts in CSVs, and generate
one transaction per society. `docs/backfill/` holds the CSVs, the table map and every rule settled
along the way; `scripts/backfill-sql.py` is the generator. It is **re-runnable** (it deletes its own
`bf-*` rows first), matches a society **by name and refuses unless it exists exactly once**, and
emits nothing for a fact the documents did not carry.

**The working rule, the user's own, after I inferred a term-start date from a full first month**:
"you ask questions for whats not awailable or missing. i tell you to leave or not." The distinction
that survived into `docs/backfill/README.md`: **resolving a contradiction** is arithmetic's job (91
lights not the report's 93, because 43.68 kWh/day can only be 91 at 20W × 24h; 46% not 20%, because
that is what ₹23,299 divides to), while **filling a silence** is always a question.

**Four societies imported and verified on stage** (Ace City, Ace Aspire, Aditya Mega City, Aditya
Urban Casa), the remaining fifteen still to come.

**Two bugs the import found that only a real environment could**: `psql`'s `\set` takes the whole
rest of the line, so a trailing `-- comment` became part of the actor's email and every insert
joining `admin_users` silently wrote **zero rows**; and `demo_reports.shared_by_id` points at
`admin_users`, not `profiles` — FirsThing shares *with* the society — which **local never caught**,
because the test societies had no portal accounts and the LEFT JOIN quietly gave NULL. Stage's real
office-bearers made the FK refuse.

## A circuit can be demonstrated more than once (2026-08-27) — user-specified

**The ask**: "keep both demos. and in system keep that option to average two demos or reject one
demo... if we can decide to reject it and do another demo... second demo will be used to
calculations. and also we can do second demo on request of society... in this case both demos
average is used for calculations." Existing practice, not new — Aditya Urban Casa's basement was
demonstrated twice (100 lights at 48.28%, 22 at 85.19%) and its signed agreement carries 66.72%,
which is their mean. Recorded as **FEAT-014-AC-7/AC-8** in `03-features.md` and `docs/backlog.yaml`.

`CircuitDemo`/`CircuitDemoReading` are their own tables rather than `MeterReading` rows **because
two demos of one circuit share dates** — Urban Casa's ran 14–19 and 15–17 December on different
sets of lights — and one store keyed by circuit+date cannot hold both. Every write in
`demo-actions.ts` re-derives the benchmark inside the same transaction, so the stored figure and
the demos on record cannot drift; a survivor outside CON-20's band writes **no** benchmark, and an
override cannot move it back into band.

**No automatic rounding, the user's explicit correction** ("we can skip the default round of. we can
do it manually since we have the feature"): a stored benchmark is either what the demos measured or
what someone deliberately chose, and rounding would make it a third thing that is neither. Rounding
64.16% to 64% is itself an override, named and dated like any other.

## The demo reports' daily tables, so a benchmark has something behind it (2026-08-27) — user-caught

**Reported against Ace City's circuit page**: "readings are still not added." The circuits carried a
percentage with no evidence, and the readings section told the operator to upload a meter CSV for a
society commissioned years before this system existed — the **same dead end this project has now
fixed three times**: a screen naming a next step its reader cannot reach.

**91 days read out of the documents themselves, no model in the loop** (`scripts/demo-readings.py`).
The tables are a Date row over a Consumption row, and a parser means the figures trace to the
report rather than to one response nobody can replay (INV-02). Every block is checked against the
average the report prints. What that check caught, each a real shape rather than a hypothetical:
a wide table printed as two stacked halves where only the second carries the Average cell (Urban
Casa's lift lobby, 15 days as 8 then 7 — read apart the halves disagree with the report, merged
they reproduce its 1.81 exactly); a year that appears only in the letterhead, which means allowing
that a report written in January describes December's demo; and a printed 2dp average sitting up to
a hundredth below the true mean, because some of these truncate rather than round.

**Ace City's basement report is a PDF that extracts a glyph at a time**, so its days come from the
meter workbook instead — which reproduces the report's own printed 48.6987 and 16.3629 **to four
places**, every day whole at 24 intervals. The report and the meter agree completely, which is what
made the substitution safe rather than convenient.

**One report disagrees with itself, and is left saying so.** Urban Casa's first demo prints five
days averaging 24.5580 under a stated 24.53 — and 24.53 is what its own 48.28%, and the signed
agreement's 66.72%, were computed from. The recorded figure stays what was agreed, the days stay
what was measured, and the screen states the gap rather than quietly picking a side. The same
report also settles where this system's derived 66.7349% comes from: it computes
`(48.28 + 85.16)/2`, and **85.16 is the report's own slip** for `10.64/12.49 = 85.19`.

**Worth remembering as a class**: a document's printed summary and its printed table are two
sources, and where they differ the one everything downstream was computed from is the figure of
record — but erasing the other loses the only evidence that a dispute would turn on.

## The data ships with the migrations (2026-08-27) — user-specified, for go-live

**The ask**: "make it part of migration script so it happens automatically even when we deploy on
proction while goin live." So the business records are Prisma **data migrations** now
(`prisma/migrations/2026082711*`, `2026082712*`, written by `scripts/make-data-migrations.py`):
the import actor, the device catalog, the 19 societies, and the deals backfilled from each
society's agreement and demo report. `prisma migrate deploy` carries them to any database,
production included, with nobody having to remember a script.

**What is deliberately NOT in a migration, because a migration is a tracked file in git:**
- **Passwords.** `admin_users.password_hash` and `profiles.password_hash` are NOT NULL, and stage's
  36 portal accounts share **two hashes between them** — they are all `password123`. Committing
  those would ship a known password for every account in production.
- **The Tuya API id and secret.**
- **The 36 portal accounts themselves** — real people's names and email addresses, with SPIKE-02
  (the India DPDP review) still open. Production creates them the way the product already
  specifies: PER-01 creates the first office-bearer, who creates the rest (FEAT-108 rule 6).

Those come from `scripts/rebuild-sql.sh`, whose output (`restore/`) is **gitignored**.

**The imported rows belong to an import actor, not to a person.** `pipelines.logged_by_id` and
`agreements.prepared_by_id` are NOT NULL and a fresh production database has no people in it, so
something has to own them and the truthful owner is the import. `sys-data-import` is inactive, holds
no permissions, and its password hash is of random bytes nobody kept — verified that `bcrypt.compare`
returns false for every plausible guess, so the row check and bcrypt refuse it independently.

**Four real defects, each found by rehearsing rather than by reading:**
1. **A dumped row carries the id of whoever did the thing on stage.** The device catalog referenced
   a real admin three times; that row does not exist in a fresh database, so the foreign key
   refuses. Every actor column is rewritten to the import.
2. **`admin_users` points at itself** — stage's `admin@` was created by `yogesh@` — and pg_dump
   emits the child first, so the plain dump fails on its own foreign key. The load defers exactly
   the self-referencing constraints and puts them back as declared.
3. **pg_dump sets `search_path` to empty** and qualifies every table, so the trailing `ALTER`s
   could not see `admin_users` until they were qualified too.
4. **The benchmark-override `UPDATE` is not an INSERT**, so `ON CONFLICT DO NOTHING` could not
   protect it: re-running the migration on a database that already held the import **reattributed a
   real person's billing decision to the import and restamped its date** — silently rewriting who
   decided what a society is billed on, which is what INV-02 and INV-03 exist to prevent. It is
   guarded with `AND benchmark_override_pct IS NULL`: a migration may establish an override, never
   rewrite one.

**Verified in both directions, against real databases.** On an empty one, all 46 migrations apply
and every business table matches stage row for row (19 societies, 5 circuits, 6 demos, 91 demo
readings, 4 contracts, 12 device types, 3 filed documents); `offers.responded_by_id` degrades to
NULL through its LEFT JOIN because no portal accounts exist yet, and the offer is still `accepted`.
On a database that already holds the data, applying them changes **nothing** but the one inert
import-actor row. And a full environment rebuild — `migrate deploy` plus the two gitignored files —
reproduces stage exactly, every table, including the 36 profiles and the Tuya credentials.

**Stage itself was dropped and rebuilt to prove it** (2026-08-27). Backup first, checked for a real
header *and* a completion marker rather than just a size; app and worker stopped so nothing could
write during the freeze; then drop, create, migrate, restore. Every count came back identical, a
real society account signed in (so the bcrypt hashes survived), INV-05 scoping held, and all three
job chains re-seeded with exactly one pending link each — no forks.

## Invoice-first monthly billing: the blueprint, and MS-09 step 1 (2026-09-15) — user-asked, full Feature-mode pass

**The ask**: upload previous months' Zoho invoices; each becomes visible on the society's portal
and feeds that society's stats — extrapolated from the lights billed and the demo's savings %, or
the actual savings measured on the demo circuit for that month where available; AI reads the
numbers and shows them before submit and publish. Run as a Feature-mode blueprint pass rather than
built straight from the sentence: six one-at-a-time questions, two real Zoho invoices read before
specifying, then phases 3–9 scoped to the feature and committed as `1c62e1d`.

**The decision of record is CON-47** (`00-intake.md`), seven sub-clauses, each the user's answer
rather than an inference: (a) **invoice-first is the primary monthly path for every society, past
and future** — the platform reads the bill back, it does not compute it; dashboard-generated bills
are a named phase two. (b) **The measured savings % is for stats, never the bill** — measured where
readings cover CON-12's floor, the agreed benchmark otherwise, every figure labelled, and a
published month **re-derives itself as a new version when readings arrive** (ADR-005: old version
retained, invoice untouched, no retroactive deviation or adjustment ever). (c) Ops submits, the
accountant publishes. (d) The invoice's light count governs the month's stats; a disagreement with
the circuit record is stated and may be applied forward — as a population correction, deliberately
not an INV-07 rescale. (e) Paid status is captured at upload so CON-13 never fires on a bill settled
before the system existed. (f) One invoice per society-month, one service line per deal; hardware
lines count toward the total and never toward a saving. (g) Multi-file upload, society and month
always operator-confirmed (INV-04), duplicates refused.

**What the real invoices taught, that the sample had not**: a Discount column Zoho uses to round a
line to whole rupees (736 × 31.66 − 2.76 = 23,299.00 — extraction must read all four and check
they reconcile); a non-service line (a ₹3,000 smart meter) on a savings invoice; and a live count
disagreement — line 2 bills **1,155** lights where the Lift Lobby circuit records **1,153**. Every
one of those is now an acceptance criterion because a document showed it.

**Why the existing billing path could not do this**: the dev DB holds 14 active contracts, 17 live
circuits, **0 calculations, 0 invoices, and readings on only two circuits** — `runCalculation`
needs readings to create a month, so for most societies no month could ever exist. That is the
gap, stated in FEAT-109's problem line rather than inferred.

**Blueprint artefacts**: FEAT-109/110/111 (27 ACs) with scope notes on FEAT-048/053/054/101;
FLOW-18 (11 steps, every failure branch); SCR-094 new, SCR-093/092/100/260 revised, SCR-102
assigned to the built Electricity page — all six drawn on one canvas in the app's own tokens
(https://claude.ai/artifact/J6n1noW235CPHT3kcbkjMQ), the portal screens **phone-first** at the
user's explicit instruction; **ADR-011** (accepted): reuse `MonthlyCalculation` / `CircuitFeeLine`
/ `BillingInvoice` with `source`, `basis`, invoice lines and a represented-count audit table, so
the release gate, arrears sweep, portal ₹ read and void-and-reattach all work unchanged; MS-09 (14
sessions); 27 test rows with TC-109-1-E2E as the anchor. **ASSUM-30 resolved to the shorter
society-facing wording** ("Based on your agreement." / "From meter readings.") — the specific basis
stays on the ops screens and in provenance, so INV-02 holds behind the short label. The user's
reference concept for the dashboard was adopted for its structure (greeting + month selector, four
KPI tiles, baseline-vs-actual trend, quick actions, inspection/tanks/billing row) and not for its
decoration, per rules this codebase already holds (no icon bubbles or green "good" numbers, no
Pay Now gateway, no "All Systems OK" headline, the app's palette not the concept's green).

**MS-09 step 1 built**: migration `20260915090506_add_invoice_first_month` — purely additive (3
enum types, 2 enum values, 6 columns, 2 tables, 3 indexes, 5 FKs), applied to the shared dev DB.
`src/lib/invoice-month.ts` is the pure derive: `deriveInvoiceMonth()` (per service line → circuit,
baseline ÷ metered × billed × billed-days, measured-or-agreed %, saved kWh/₹, the line's own amount
carried untouched, `belowBand` informational only, `notDerivable` for a circuit with no baseline)
plus `checkLineArithmetic` / `checkTotalsArithmetic` (FEAT-109-AC-3, the only reconciliation
available until phase two). 17 unit cases, TC-110-1 computing the Aditya Mega City July-2026 figure
independently in the test (9,769.09 kWh baseline → 6,252.22 saved → ₹43,765.51) and asserting the
fee-vs-saving inversion guard; the real Urban Casa lines reconcile through the discount column.
`invoice-reconciliation.ts`'s unions widened for `submitted` / `not_applicable` (a submitted month
releases; attaching a second invoice to one is refused toward the intake). Suite at **845**.

**Two things worth keeping from the migration**: `prisma migrate dev` cannot run against the
remote dev DB (the user cannot create a shadow database) — generate with `prisma migrate diff
--from-config-datasource --to-schema prisma/schema.prisma --script` into a hand-named migration
folder and apply with `migrate deploy` (`--from-url` is gone in this Prisma). And the diff surfaced
**pre-existing drift**: `circuits.eligibility_exception_criteria` carries a DB default the schema
never declared (from `20260908120000`) — reconciled schema-side with `@default([])`, no migration,
and the stray `DROP DEFAULT` was cut from this migration so it is exactly the ADR-011 delta.
`migrate diff --exit-code` now reports the dev DB and the schema identical.

**Not yet built** (MS-09 steps 2–5): the invoice extraction schema and SCR-094, the batch intake
and batch publish, the three portal screens, the re-derivation hook. Not deployed.

## The admin sidebar grouped into domains (2026-09-15) — user-caught: "too many menu tabs"

**Sixteen flat items had accreted one milestone at a time**, each added beside the last, so the
sidebar read as a changelog rather than a map. Researched against how mature consoles handle this
scale (Shopify's domains with sub-items under the active one, Stripe's collapsible sections,
Atlassian/Linear's 5–8 groups with home first and settings last) and applied to this product's own
structure — the blueprint's loops and service lines — rather than the order features shipped in:
Portfolio · Schedule · **Deals** (pipeline, field work, documents) · **Societies** (societies,
inspections, support) · **Lighting** (demo monitoring, live monitoring, meters, readings) · **Water**
(tanks) · **Billing** (board, deviations) · **Settings** (device catalog, admin users). Recorded as
CMP-19 in `05-screens/00-global-patterns.md`.

**Three rules carry it** (`nav-shell.tsx`, `NavGroup`): two levels only; the group holding the
current page is open, the others start collapsed, and a click is remembered per viewer in
`localStorage` (a convenience, read after mount so the server and first client render agree — a
`useState` initializer reading storage is the hydration mismatch this codebase already hit once);
and a group renders only when the viewer may see at least one of its items, so a field account gets
no empty headers. **The active item is the most specific match**, not the first prefix match —
`/admin/billing/deviations` lit both "Billing" and "Deviations" under the old `startsWith` rule.
The portal's flat seven-item list is untouched: `NavShell` accepts both shapes.

Verified in a browser, 18/18: six groups collapsed on the Portfolio page, the last item ending at
~560px on a 900px viewport; opening Lighting and navigating to Meters lights exactly one link and
keeps that group open; Deviations lights only Deviations; a group opened by hand survives
navigating away; the mobile drawer carries the same groups with no horizontal overflow at 390px and
navigates from a nested item; an inspector account sees Deals, Societies, Lighting and Settings —
every one holding at least one item — and neither Billing nor Water. Zero console/page errors.

**Deployed to stage the same day** (`685c804` first, carrying everything since `a60eeac` — the
invoice void/reattach, CON-13's sweep, the inspection reminder and photo, MS-09's schema — then
this). Both new migrations applied there; all four job chains held one pending link through the
restart; `arrears_sweep` seeded on stage for the first time.

## The sidebar clipped, the tank list showed meters, and Assign did nothing (2026-09-15) — three user-caught defects in one afternoon

**1. "Menu doesn't scroll."** The grouped sidebar is a `fixed`, full-height flex column whose `nav`
had `flex-1` and no `overflow-y`, so with several groups open the last items were simply below the
viewport with no way to reach them. `min-h-0 overflow-y-auto` on the nav (the brand and footer
stay put); the mobile drawer capped at `calc(100vh − 64px)` and scrolling inside itself. Verified
5/5: with every group open the nav overflows its box, "Admin users" scrolls into view, the footer
note stays pinned; the drawer does the same on a 600px-tall phone. **One harness note**: the
suite's own desktop clicks were REMEMBERED into the drawer, so the same clicks closed the groups
again — open only the ones reading `aria-expanded="false"`.

**2. "Doesn't the API return the device type? Show water tanks only."** It does — every Tuya
device carries a `category` (`tdq` for the water-level controllers, `zndb`/`cz` for the energy
meters and sockets) and the sync already derives `hasLevelSignal` from the datapoints. The list
showed the non-tanks dimmed because of the 2026-08-25 call that "nothing in the account is
invisible". Both now hold: the list's `All tanks` / `Unassigned` / `Assigned` chips count tanks
only, and the other devices sit behind their own `Other devices · N` chip.

**3. "Tried assigning and nothing happened" — and the log proves it.** Stage's log holds
`tank.setup_set` (09:39) and `tank.location_set` (09:40) from the user's clicks, and **no
`tank.assigned` and no `tank.assign_refused`** — the Assign click never reached the server. The
control ran `assignTanks` inside `startTransition` with no `catch`, so a thrown action error (a
stale server-action reference from a tab left open across the 09:31 deploy is the likely one)
vanished — the exact "the button is broken" shape this file has recorded for the React 19 form
reset and the pre-hydration fill. Rebuilt as the user specified: **one form** — a `SearchSelect`
typeahead for the society (it was a 22-row `<select>`), setup, tower — with **one save at the end**
(`saveTankAssignment`, one transaction, the same gate and checks as the three actions it replaces,
`assignedAt` stamped only when the society actually changes), disabled until something is dirty,
a thrown error shown as a sentence, and "Saved." confirmed. The detail page was reordered
mobile-first — Assignment first, the level beside it on a wide screen and beneath it on a phone,
history, then the device's identifiers as a compact two-column list. `assignTanks` stays for the
list's bulk bar; `setTankSetup`/`setTankLocation` have no callers left.

Verified 16/16 at 390px, asserted on the row: the list shows 2 of 4 devices by default and the
other two under their chip; the page reads Assignment → Level history → Device; the save is
disabled until dirty and sits after the last field; typing "rg res" narrows the typeahead to RG
Residency; one click writes society, setup and tower together (`soc-rg-residency|flush|Tower Q`),
confirmed by query and restored afterwards. Zero console/page errors.

## MS-09 step 2 done (2026-09-15) — the real invoice walked upload → review → submit → release, 31/31

**Built**: `invoice-extract.ts` (the Zoho invoice read back on the same Gemini path as the
demo-report reader, every figure with its verbatim words, clarifications where the paper does not
settle something), `invoice-intake.ts` (the review's pure decisions: line classification, circuit
proposal by light count with a whole-word description tiebreaker, society by normalised name,
month parsing, FEAT-109's submit gates), `invoice-month-loader.ts` (society-month →
`InvoiceMonthPart[]`, resolving circuits to contracts through their survey's pipeline exactly as
`runCalculation` does — and, deliberately, billing a contract with no completion certificate from
its own term start, since none of the 14 backfilled contracts has one), the `InvoiceIntake` draft
row (migration `20260915091558`), five server actions (presign to a holding key, extract, save
review, preview, submit in one transaction; discard), and the two screens — SCR-093's intake list
with a multi-file dropzone and SCR-094's review with its five cards and the live derived preview.

**Driven end to end in a browser with FT/2026-27/055 itself, 31/31, asserting on rows**: the upload
lands under `Invoices/_intake/`, Gemini reads the society, `July-2026`, both dates, Qty 605 at
₹23.23 with the **4.15 discount**, and the line is proposed onto the Basement circuit by its 605
lights; the arithmetic reconciles; card 5 previews the agreed basis; only "payment status" is open;
submit writes a `MonthlyCalculation` (`source: invoice`, `submitted`, **₹43,765.51 saved** — exactly
TC-110-1 — fee 14,050 untouched, coverage 0/31), one `CircuitFeeLine` (`agreed`, 605 billed, 64%,
in band), a `BillingInvoice` (16,579 = 14,050 + 2,529, `not_applicable`, **paid**, the printed
"July-2026" kept beside the operator's `2026-07`), its line with the discount and circuit, a
`Payment` dated as chosen, and no represented-count change (the invoice matched the record). A
second upload of the same month is **refused by name** on the review; the accountant is offered
Release, releases, and the invoice **stays paid with no clock**.

**Three defects found by driving it, none by reading it:**
1. **The calculation page 500'd on an invoice-first month** — `RECON_META[reconciliationStatus].tone`
   with the new `not_applicable` value undefined. The status maps also lacked `submitted` and
   `sent_back`; all added. **The class**: a `Record<string, …>` lookup map is a silent contract with
   an enum, and every enum value added needs every map that indexes it checked.
2. **Release would have overwritten `paid` with `released`** and started CON-13's clock on a bill
   settled at intake. Release now stamps `releasedAt` and moves only an `attached` invoice to
   `released`.
3. **The panel offered Release only while the invoice was `attached`** — an invoice paid at intake
   never is. It now offers it while the MONTH is unreleased, whatever the invoice's paid state.

Also: the billing board hides "Run month" for an `invoice`-sourced month (its stats re-derive
from readings, they are not re-run), and the Billing nav group gained "Invoice intake".

**Harness notes, two of them old friends**: `getByRole("radio").first()` matched the theme
switcher's radiogroup, not the Paid option; `||` concatenation in psql prints booleans as `true`,
bare `-tA` as `t` — both already recorded here and both caught again.

**Not yet**: the flow is not deployed with a run on stage; SCR-092's batch publish and the
re-derivation hook (steps 3 and 5) are unbuilt; the portal step of the E2E skipped for want of an
Aditya Mega City office-bearer on dev.

## "How is the savings 96.80%?" — a dead meter, and the money story rewritten (2026-09-15) — user-caught on stage

**The 96.8%**: Aditya Mega City's July 2026 on stage derived as *measured 96.80% from 31 of 31
days*. The readings behind it — a real meter export — hold **29 days of exactly 0 kWh, 47 kWh for
the month** against a 47.4 kWh/day baseline. A meter that reported nothing, read as a saving. CON-45
already says >80% is "check the meter", but the derive had only applied the coverage floor.
`deriveInvoiceMonth` now treats a measured figure above `SAVINGS_SUSPECT_ABOVE` as not credible,
falls back to the agreed basis, and states why on the line ("96.8% — above the 80% bound a working
meter can produce. Check the meter."). Unit-tested against those exact numbers.

**The user's rule for the agreed basis, replacing my baseline arithmetic**: "we are charging 14,050
for 605 lights — find out what their percentage is as per agreement and show the customer: saved
this much, paid FirsThing this much, profit this much." The fee IS FirsThing's share of the saving
under CON-11, so the saving is what the fee is a share OF: **saved ₹ = fee ÷ FirsThing's share**
(₹14,050 ÷ 36% = ₹39,027.78), **kept = saved − fee** (₹24,977.78), kWh = saved ₹ ÷ unit rate. Three
figures a committee can check against its own bill, every one tracing to the invoice line and the
contract's term version (INV-02). The baseline × benchmark form survives only for lump-sum deals,
which have no share to divide by. My earlier figure (₹43,765.51, from baseline × 64% × ₹7) was
consistent with the circuit record but not with the invoice the society actually holds —
the invoice's ₹23.23/light embeds whatever rate and baseline were agreed at signing, and the
society's bill is the thing they will compare against. Recorded as an amendment to CON-47 (b),
FEAT-110-AC-1/AC-3 rewritten, ADR-011 amended; TC-110-1 now asserts 39,027.78 / 24,977.78 and the
dead-meter fallback. SCR-094's card 5 reads Saved ₹ · Paid to FirsThing · Society keeps · kWh ·
basis, with the method stated under each circuit and the fallback reason in warn when there is one.

**Worth remembering**: the second E2E pass hit Gemini's 429 quota on the duplicate-check upload —
the app stored `could_not_read` with the message and offered manual entry, which is the designed
degraded state, and the run's other 31 checks (the new figures included) passed. Extraction calls
are metered; a verification suite that re-reads the same PDF a dozen times a day will find the
ceiling.

## One invoice line can bill two circuits of one type (2026-09-16) — user-specified

**"Sometimes the line item count doesn't match the circuit count because two circuits of the
same type (all basement lights, all lift-lobby lights) are counted as one line item. In that case
give an option to select two circuits against one line."** The review bound one circuit per line,
so the user's own case — a 2,252-light line against a 1,786-light circuit — could only be recorded
as a disagreement and a forced count. `ReviewLine.split` (FEAT-109-AC-11, recorded in
`03-features.md` and the backlog) names each circuit the line bills and how many of the billed
lights sit on it; `lineAllocations` / `refuseSplit` / `allocateLine` in `invoice-intake.ts` are the
pure rules (6 new cases): the split must add up to the line's quantity, every circuit must be
chosen and chosen once, and the line's amount is shared in proportion to the lights to the paisa
with the last circuit taking the remainder so the parts add back to the printed amount exactly
(INV-02 — the fee lines must sum to the invoice line). `proposeCircuit` now proposes the split
itself when a pair of same-type circuits adds up exactly (1,786 + 466 = 2,252), each prefilled
with what it records. Each circuit gets its own fee line, its own count disagreement and its own
apply-forward; the invoice line points at no single circuit; a circuit on two lines is refused
(one billing grain, one fee line — CON-11). On the review: "+ This line bills more than one
circuit" turns the select into rows of circuit + lights with a running "1,786 + 400 = 2,186 of
2,252 billed · 66 short" line.

**Verified 14/14 in a browser** on RG Residency with two fixture lift-lobby circuits: the split
rows prefill from the records and read "adds up"; a short split is named on the row and in the
submit bar; a split that adds up but disagrees with the records states it per circuit; submit
writes three fee lines (basement 1,444; lift lobby 1,700 / 552) whose two lift-lobby amounts sum
to ₹44,480.16 exactly, the invoice line with no circuit, and one `RepresentedCountChange`
466 → 552 on the circuit whose apply-forward was ticked. 925 unit tests, `tsc`/`lint`/`build`
clean; no schema change (the split lives in the review JSON and the fee lines).

## A wrong replacement date can be corrected, and the dashboard says the whole story (2026-09-16) — user-asked, twice

**"Should be able to change the light replacement day in case choose wrong date by mistake."** The
done step showed the date and offered nothing — the same shape the install date had on 2026-09-07.
`correctLightReplacementDate` (field permission; NOT demo-gated, since the date is typed by hand
in every mode and a mistyped one is an ordinary case) sits behind "Correct the replacement date"
on the done step. The ordering rules hold both ways through `refuseReplacementDate`; the new rule
is `refuseReplacementMove` (`step-dates.ts`, pure, 4 cases): the date is the pivot between the
pre-install set and the post-install set, so the move is free while no stored day sits between the
old date and the new one — the sets do not change — or while nothing has been computed from them;
once a day WOULD change sides and the baseline is settled, or the benchmark was computed from the
post-install window (not from demos or an override), it is refused naming that figure and the
count of readings. When the move is allowed the post window follows to the day after, every
per-line `replacedAt` follows, and the figures re-derive in the same transaction — the standing
rule that a figure derived from a set of rows is re-derived when the set changes.

**"Dashboard should show overall savings till date; month by month or year by year on the
respective page."** The published hero's headline is now the total since the first billed month —
saved ₹, kept, paid, kWh, "N billed months" — with the latest billed month as one line beneath.
The Electricity page's Billed months table gained year chips (`?year=`) that appear only once a
second year is on record, and its own total follows the filter.

**Verified 11/11** on two fixture circuits: a future date and a pre-install date refused; a move
across six stored readings refused naming the benchmark and CON-20 with nothing written; a move
crossing none accepted (window 13-06, baseline and benchmark untouched); on a circuit with nothing
settled, a move that reclassifies three days re-derives baseline 10 and benchmark 65% from the new
split. Portal 19/19 with the total-to-date hero and the year filter. 919 unit tests,
`tsc`/`lint`/`build` clean; no schema change.

## MS-09 step 4 — the society sees only what was published, and sees it in rupees (2026-09-16) — user-caught, three screenshots

**"Bills show up in the customer portal whether released or not — what's its relevance?"** The
release IS the relevance: CON-33 / CON-47 (c) say a month reaches the society only once the
accountant publishes it, and the intake's own screen says so. The portal's Billing page was
gated on `status != attached` — written when an invoice could only become `paid` after release.
An invoice recorded as **paid at intake** is `paid` before anyone has released anything, and
walked straight through. Gated on the calculation's `releasedAt` now, which is the one field
every other release gate reads.

**"Saved in ₹ is not populating even after multiple invoices uploaded."** Two causes. The first is
the same rule from the other side: nothing was published — every one of those months sits at
"Submitted — awaiting release" with the Release button in the screenshot, so ₹ correctly stays
empty until the accountant presses it. The second was real: the ₹ tile was keyed to the month of
the LATEST READING (August), so a July month released while readings run into August would never
have shown either. That was FEAT-111, MS-09's unbuilt step 4, and it is built now:
`src/lib/published-months.ts` (pure, 6 cases) + `published-months-loader.ts` — the society's
RELEASED months, live versions only, each stating saved ₹, **paid to FirsThing** (the fee),
**you kept** (saved − fee), saved kWh, the weighted savings %, and the basis in ASSUM-30's own
words ("Based on your agreement." / "From meter readings."), with the re-derivation date when a
version replaced an earlier one (AC-7). The dashboard hero becomes the latest published month
with a "saved since we started · N months" figure (AC-2); the Electricity page's ₹ tile reads it
and a "Billed months" table lists every published month with its basis (AC-3); with nothing
published, the hero states what will fill it and no zero is shown (AC-4). `portal-energy.ts` no
longer computes `rupeesSaved` — the ₹ side of the portal has one owner.

**Verified 16/16 in a browser** on a June-released / July-submitted fixture for Ace City: Billing
lists June and not the paid-but-unreleased July; the hero reads "This month · June 2026 · billed"
with ₹39,028 saved, ₹24,978 kept, ₹14,050 paid and the basis sentence; Electricity's tile and
table show June only; releasing July in Postgres moves the hero to July, "2 months · ₹78,056",
the table to July-then-June and Billing to both; Settlement Nexus's office-bearer sees none of it
(AC-5/INV-05). 915 unit tests, `tsc`/`lint`/`build` clean; no schema change. **Still open**: step
3 (SCR-092 batch publish) and step 5 (the re-derivation hook that produces an AC-7 version).

## The intake list: chips that count what they show, sort, search, and a rounding that is not a warning (2026-09-16) — user-caught, from a stage screenshot

**"INCORRECT FILTER count"** — right, and the cause was two rules for one question. The page computed
"Needs review 140" as `needs_review + could_not_read + uploaded`, while the chip's own filter admitted
`reading` and `refused_duplicate` too and the user's real objection was that **a file nobody has read
yet is not a review item at all**. `src/lib/intake-list.ts` is now the one place that says which chip a
status belongs under (`intakeViewOf`): **Not read yet** (uploaded, reading) · **Needs review**
(needs_review, could_not_read, refused_duplicate) · Ready · Submitted. The header's "N need review"
chip, the list's chips and the list's filter all read it, so a count can no longer disagree with the
rows beneath it. The list opens on the first chip that has work in it, in the order work flows.

**Sorting and filtering** — every column header sorts on click (the meters list's rules: a row with
nothing in the sorted column sinks in BOTH directions; text and status start from the front, figures
and dates from the far end), plus a search box and society/month selects. **The search narrows every
chip, not only the open one** — typing an invoice number re-counts the chips, so the operator sees
which chip the row sits under, and a chip with no match says "3 match under All" rather than "nothing
here". That is also the answer to the browser-find report: `window.find` was checked against the live
stage DOM and does reach a partial number — but a row under another chip is simply not in the DOM, and
140 near-identical file names make the browser's first hit land somewhere unhelpful. The in-app search
matches any fragment of the file name, invoice number, society or month, words in any order. 10 unit
cases (`tests/intake-list.test.ts`).

**"It should not ask for rounded-off cases."** The arithmetic check accepted only a half-paisa, so a
total printing ₹99,287.00 against a computed ₹99,286.99 warned and demanded a reason. The user's rule,
now `ROUNDING_TOLERANCE = 0.5` in `invoice-month.ts` (FEAT-109-AC-3 amended in `03-features.md` and
`backlog.yaml`): a difference of ₹0.50 or less on a line, the sub-total or the total is Zoho's rounding
to the rupee — `ArithmeticCheck` gained a third outcome, `{ok: true, rounded: true, note}`, which
reconciles, renders as a quiet "rounded off by ₹0.01" line and "Reconciles · rounded off" on the chip,
asks nothing, and is stored on the fee line's `arithmeticNote` so the record says it was rounded.
Beyond ₹0.50 the warning and the reason field return exactly as before. Tax already allowed a rupee.

**Verified 24/24 in a browser** on a six-row fixture (two unread, two review, two ready): chip counts
equal the rows each shows and no unread row appears under Needs review; Total/Society/Status sort in
both directions with the empty rows last either way; "80850044", "27/055" and "ace aspire july" each
find their one row; the society and month selects narrow; the screenshot's own totals (84,141.52 +
15,145.47 vs 99,287) read "Reconciles · rounded off" with no reason field, and ₹1.01 out brings the
warning back. 909 unit tests, `tsc`/`lint`/`build` clean; no schema change.

## Day validity: a month measures from its complete days only (2026-09-15) — user-specified

**The rule, in the user's words**: out of 30 days, 4 with complete 24-hour readings, 7 with partial
hours, the rest at 0 — treat only the 4 as valid, mark the others invalid for partial or offline
readings, extrapolate the 4 days' savings to the month, and warn that 26 days were not used.

**Built in `invoice-month.ts`, pure and tested (22 cases)**: `classifyDay` — `complete` (24 hours
with data, kWh > 0, implied saving ≤ CON-45's 80% bound), `partial` (some hours), `offline` (a
zero day — the vendor writes 0 for a silent hour, so stage's July had 29 "24-row" days that were
whole days of silence), `suspect` (a full day whose saving no working meter produces); `tallyDays`;
`readingsNote` (the warning sentence). The measured % is the average over complete days alone,
needs `MIN_COMPLETE_DAYS_FOR_MEASURED = 4` of them (the user's own example), and is extrapolated
to the billed population for the whole month; fewer complete days → the agreed basis, with the
reason. The loader feeds each day's `dataHours` from the bound meter's hourly store (the same
`groupBy` the live-monitoring page uses) and falls back to the vendor's row count only where no
store covers the day. The note is shown on SCR-094's card 5, stored in the month's snapshot, and
rendered on the month's own page beside the basis. CON-47 (b), FEAT-110-AC-3 and the backlog
carry the rule.

## An invoice uploaded twice is a question, not a second row (2026-09-15) — user-caught on stage

**"Do not give duplicate rows. Instead give a retry option for already failed but uploaded
invoices. And if already successfully imported and the user uploads again, warn them — reprocess
or skip — and let them tick the ones to reprocess."** Stage's intake list had the same PDF three
times over after a run of Gemini 429s, each row carrying the raw Google quota paragraph.

**The identity of a file is its bytes.** `InvoiceIntake.fileHash` (migration
`20260915115750_add_invoice_intake_file_hash`) holds the SHA-256 the browser computes with
`crypto.subtle` before anything is uploaded — the same "different from what is already there is a
fact, not a guess" rule `StoredDocument` versioning already uses, and for the same reason: this
app's S3 credentials cannot delete an object, so a duplicate accepted and then discarded would sit
in the bucket forever. `checkIntakeDuplicates(hashes)` runs first; `createIntakeUpload` refuses a
live duplicate by hash as the server-side line behind it. A drop that contains files already in
the system holds EVERYTHING until the operator decides: the modal lists each one with its status,
society and month, a checkbox unchecked by default (skip), and one button whose label states the
outcome ("Skip these", "Reprocess 2 and continue", "Skip these and upload the rest"). A
**submitted** row is listed but not tickable — it is a month of record now, and voiding that month
is the route, not re-reading the PDF. Reprocessing and retrying both go through `retryIntake`,
which resets the SAME row to `reading` and extracts again; a `could_not_read` row in the list
carries a Retry button beside Enter by hand.

**The 429 is a sentence now, and it retries itself once.** `readWithOneRetry` waits the delay
Google asks for (capped at 20 s) before giving up; `friendlyExtractionError` turns whatever is left
into "The document reader is rate-limited right now — try again in about N seconds, or enter the
lines by hand." The raw message goes to the log line, never to the row.

**Verified 22/22 in a browser against the dev DB**, with Gemini's quota genuinely exhausted — so
the friendly message was tested live rather than simulated: one row per distinct file, hashed; a
second drop opens the modal and writes nothing on skip; ticking reprocesses on the existing row
(count stays 1, status passes through `reading`); Retry on the list does the same; a submitted
duplicate is disabled and named; a mixed drop uploads the fresh file and skips the duplicate.
Zero console/page errors; 868 unit tests, `tsc`/`lint`/`build` clean.

**Two limits stated**: rows uploaded before this change carry no hash, so only the review-level
"this society-month is already submitted" check catches them; and the dev server struck the
stale-Prisma-client trap a sixth time (`Unknown argument fileHash`) — and `pkill -f "next dev"`
also kills the DB tunnel `pnpm dev` opened, so both had to come back.

## The offer is a worksheet of the negotiated figures, and a draft is editable (2026-09-15) — user-redesigned

**The ask, from a screenshot of the offer page**: keep the offer editable, and instead of asking for
a percentage, ask for the figures the negotiation actually has — lights to install as per the
agreement, the pre-installation consumption of those lights extrapolated from the demo circuit, the
agreed savings % if it differs from the demo, the projected energy saving, the total saving in ₹
with the unit rate auto-populated and bound both ways, the monthly amount payable to FirsThing, the
society's take derived, both share percentages derived, and spare lights.

**The old form had the causality backwards.** It asked for a society share % and derived a fee. A
committee never agrees a percentage first — it agrees how many lights go in, what those burn, and
what it pays a month. `src/lib/offer-worksheet.ts` (pure, 12 cases) takes exactly those inputs and
derives everything else: per light type, pre-install kWh/day = demo baseline ÷ metered × agreed
lights (per light, never a society average — CON-11); saved kWh = pre × agreed %; totals at 30
days; ₹ = kWh × rate; society keeps = ₹ − fee; **the shares fall out of the fee** (FirsThing = fee ÷
saving, the party named, since this project has shipped that inversion twice). The stored
`revenueSharePct` is the derived society share, unrounded so billing reproduces the agreed fee to
the paisa; `describePricing` rounds to 2 dp for every screen. Two pairs are bound both ways in the
form: unit rate ⇄ ₹ saving (type either, the other follows), and the fee starts at 42% of the
saving until typed. The server never trusts the browser's figures — `buildOfferRecord` re-derives
from the pipeline's own base rows (`offer-base.ts`: the demo report's snapshot, or the survey's
circuits on the demo-skip path, where the pre-install consumption is typed because nothing
measured it). The offer stores `projectedSavedKwhPerMonth` / `projectedSavedValue` (migration
`…_add_offer_worksheet_figures`, additive) so it keeps saying what it was priced on (INV-02), and
each circuit term keeps the demo's measured % beside the agreed one, so a negotiated benchmark is
visible as one.

**The pre-install consumption has three bases, and the sheet starts on the higher** (the user's
rule, same day): the demo's measured baseline extrapolated per light; the theoretical draw of the
agreed lights — lights × watts × hours ÷ 1000, watts and hours prefilled from the circuit's load
inventory (count-weighted over the retrofitted lines, else the circuit's own wattage and working
hours) and editable; or a custom figure typed per month, the daily figure derived. `defaultPreInstallBasis` picks the higher of the
first two; the chosen basis and its inputs are stored on the circuit term and shown on the
per-circuit table, so an offer says which figure it was priced on. 14 unit cases.

**A draft is edited in place** (`updateOffer`) — it is a working document nobody outside has seen,
the same rule as a draft inspection; issuing freezes it, after which a change is a counter and a
new version, unchanged. The page renders the worksheet for a draft with Save beside Issue (one solid
button), and a read-only summary — lights, saving in kWh and ₹, fee, society keeps, shares — once
issued. The portal's offer card shows the society the same story.

**Acceptance applies the agreed light count to the circuit.** Otherwise the offer would be
decorative: the month is billed on `Circuit.representedLightCount`, and if the agreement said 1,800
lights while the record said 1,773 the bill would be computed on a number nobody agreed. Both
acceptance paths (back office and portal) write a `RepresentedCountChange` — the same audit row an
invoice's count correction writes, a population correction and deliberately NOT an INV-07 rescale;
on the portal path the row is owned by the admin who issued the offer, since a society account
cannot own one (INV-01). Recorded as FEAT-027-AC-6/7/8 in `03-features.md` and the backlog.

**Verified 32/32 in a browser against a disposable deal** (18 metered lift-lobby lights standing in
for 1,773, 77.12%, the screenshot's own figures), asserted on rows: defaults from the demo; rate
7.24 → ₹44,547.86; typing ₹50,000 → rate 8.13; fee typed → society keeps and both shares derived;
stored kWh/₹/share match an independent computation; the basis defaults to theoretical (851 > 266 kWh/day), halving the hours halves it, a custom 300 prices on 300, and a theoretical save stores 864 = 1,800 × 20 W × 24 h with its inputs; the draft reopens editable and saves in place
(still v1, agreed % changed to 70 with the demo's 77.12 kept beside it, figures re-derived); a fee
larger than the saving is **refused by the server** with nothing written; issued → read-only;
acceptance moves the circuit 1,773 → 1,800 with the audit row. Both widths clean at 0 px overflow.

**Also in this pass, user-caught**: "Unnamed · Lift Lobby and Staircase" on the intake review's
circuit picker — the candidate form had **no location field at all**; only the registry's config
edit and the backfill ever set one. The form asks for it now (stored on the circuit, verified
3/3), and `circuitLabelOf` renders an unlocated circuit as its light type alone rather than
"Unnamed". And the intake list: a single upload now lands straight on its review page (a list of
one is not what the operator wanted), a batch populates a proper table (invoice number, society ·
month, total, status with the note clamped to two lines, action) worked through row by row.
25/25 on the intake harness.

## KYC is a society fact, read across its deals (2026-09-15) — user-caught: "it's common for all the circuits"

**Reported from a second deal's KYC page** asking for the GST certificate and electricity bill the
society had already supplied on its first. FEAT-024 was built when a society had one deal (CON-24
before its amendment), so `KycRequirement` is keyed per pipeline, and every gate read only that
pipeline's rows. A society registers for GST once.

**The rows stay per pipeline; the answer is read across the society.** `src/lib/kyc-society.ts`
(pure, 5 cases): `bestKycAcross` takes every KYC row of every deal the society has and keeps the
best per document type — verified > not applicable > received > outstanding, the deal's own row
winning a tie — and `kycCounts` / `kycMissing` are what the deal spine (`pipeline-facts.ts`), the
agreement page and `prepareAgreement`'s GATE-01 check now read. The KYC page shows a document
recorded on a sibling deal as **already on file**, naming and linking the deal, with its files
visible and no upload / follow-up / not-applicable controls — collected once per society, never
once per deal. A received-but-unverified sibling does not settle the gate. Recorded as
FEAT-024-AC-6.

Verified 9/9 in a browser on a two-deal fixture: the second deal reads 2 of 2 settled from the
first, both cards say where the document came from and show its files, no controls are offered,
the spine's KYC step reads done, the agreement page ticks GATE-01, and the first deal is unchanged.
887 unit tests, `tsc`/`lint`/`build` clean. No schema change.

## Backdated deals: the offer and the agreement carry the dates they happened on (2026-09-15) — user-asked

"The demo was done in December 2025, the offer was issued and accepted in May 2026, installation
completed in May, billing started in June" — typed up in September. `correctOfferDates` (operations
only; deliberately NOT demo-mode gated, since a pre-system deal is the production case) moves an
issued or responded-to offer's dates behind a "Correct the dates" control on the read-only summary,
with every ordering rule holding both ways: not in the future, issued no earlier than the first
meeting (a real-world, itself-correctable date — never a row-creation stamp, the circular trap this
file has recorded three times), responded no earlier than issued and no later than the agreement's
signature. The agreement's print / notarise / sign buttons gained "Happened earlier?", which opens a
date and passes it to `markAgreementStep(…, on)`, ordered against the acceptance and each other.
The contract's term start and the installation certificate's date were already explicit inputs.
Recorded as FEAT-028-AC-6.

Verified 9/9 in a browser on a fixture: a pre-meeting issue date, a response before issue and a
future date are each refused BY THE SERVER with nothing written; issued 02-05-2026 / accepted
10-05-2026 stores and renders; printing dated before the acceptance is refused, dated after it
stores. 887 unit tests, `tsc`/`lint`/`build` clean. No schema change.

## The KYC number settles the gate; the document is chased on the society page (2026-09-15) — user's call

"Electricity bill and GST are optional… if not GST-registered mark not applicable and skip; if
available but not provided simply add the GST number and move forward… same for electricity, add
the unit price and move on; show a notification on the society page to upload the bill." Built
exactly so. `Society.gstNumber` / `electricityUnitRate` (with recorded-at stamps; migration
`…_add_society_kyc_facts`, additive) hold the facts; `recordKycFact` writes them from the KYC
checklist (GSTIN format checked — 15 characters, state code + PAN + entity + Z + check; a tariff
between 0 and 100 ₹/kWh). `kyc-society.ts` gained a derived state per document type — verified ·
not applicable · **fact_only** ("Recorded — document pending") · received · outstanding — and the
first three settle GATE-01, so the spine, the agreement page and `prepareAgreement` all move on
with the number alone. `kycDocumentsWanted` is the society page's chase: a banner per document
whose fact is on record but which no deal has a verified (or even received) file for, with an
**Upload GST certificate / Upload electricity bill** button that opens `/admin/documents?type=…&
societyId=…` with both preselected. The two KYC types in the document catalog are **society-scoped**
now (the file lands on the society's newest deal's row, which every deal reads); the recorded
tariff is where the offer's unit rate starts. Recorded as FEAT-024-AC-7.

Verified 14/14 in a browser: a malformed GSTIN is refused by the server with nothing stored; the
GSTIN and tariff land on the society; both cards read "Recorded — document pending" and the step is
2 of 2 with no `KycRequirement` row at all; the deal spine reads done; the society page shows both
banners naming the facts, the upload button lands on the documents tab preselected with no deal
picker; verifying the certificate clears its banner and leaves the bill's; the offer starts at
₹7.24. 891 unit tests, `tsc`/`lint`/`build` clean.

## An old installation day may be recorded without photos, saying so (2026-09-15) — user's call

"Skip for old records." FEAT-034-AC-3's photo rule is what makes a society's review and any dispute
resolvable, and it stays for any day not yet past. For a batch whose planned day is already behind
us — an installation completed before the system existed, typed up from the register — the form
offers "No photos — this day is being recorded after the fact" with a required reason;
`submitBatch` accepts it only when the planned day is genuinely past AND the reason is stated, and
stores it in `InstallationBatch.photosWaivedReason` (migration `…_add_batch_photos_waived`). Both
review surfaces — the back-office batch list and the portal's review card — say "recorded after the
fact: <reason>", so a reviewer can tell an old record from a day somebody forgot to photograph.
FEAT-034-AC-6. Verified 7/7: a past day without the waiver is still refused with nothing written, a
ticked waiver with no reason is refused by the server, a stated reason submits and shows on the
list, and a batch for today offers no waiver at all. 891 unit tests, `tsc`/`lint`/`build` clean.

## A past installation day can be confirmed by the office-bearer (2026-09-16) — user-caught

"Says awaiting the society, but on the society portal it doesn't show any option to approve." It
did show the day — to everyone in the society — but FEAT-035-AC-4 offers Approve only to the named
onlooker, and the account the user was signed in as was not that person. For a day recorded after
the fact there is no evening for the onlooker to look at photos on, so `checkBatchReview`
(`onlooker.ts`) gained one exception: when the planned day is already past, the **office-bearer**
may confirm as well, and the `BatchReview` note says so ("Confirmed by the office-bearer for a day
recorded after the fact"). A day not yet past keeps the named-onlooker rule exactly; committee and
manager accounts are never the fallback. The society still confirms its own record — CON-21's
design — through the one account every society has. FEAT-035-AC-7, 4 unit cases.

**One defect found by the harness, not by reading**: the first cut keyed the rule on
`viewer.portalAuthority`, but `resolvePortalViewer()` returns the authority as `role` — so the
office-bearer was never recognised and the rule silently never fired. Verified 7/7 afterwards: a
committee member sees the day and is told the onlooker approves; the office-bearer is offered
Approve for the past day and the review lands with the note; for a batch dated today the
office-bearer is offered nothing and the batch stays awaiting review. 895 unit tests,
`tsc`/`lint`/`build` clean. No schema change.

## A date picker on the last field of a page was unreachable (2026-09-16) — user-caught

The completion certificate's signature date sits in the last card on the installation page. Its
native picker opens downward, and in the browser the user runs stage in it is clipped by the
window rather than flipped above the field — and with nothing below the card there was nothing to
scroll, so the month's last rows could not be clicked. The shell's content wrapper now carries
`max(50vh, 340px)` of bottom padding (print already zeroes it), so the last control on any page —
admin or portal, both wear `NavShell` — can be scrolled far enough up for a picker to open clear.
Verified by scrolling the last control of a form page into view and measuring ≥340px of room
beneath it at a 700px-tall viewport. Not a data change.

## An inventory area's count can be corrected (2026-09-16) — user-asked

"Should be able to change the light count, as on installation light count can change." The
inventory row had Remove and nothing else. `updateLightingInventoryArea` (field permission, typed
errors, old and new in the log line) with an inline Edit count on the row — count, walked/estimated,
and the note an estimate still requires. **The first cut left the circuit alone** ("the circuit still represents 1,773 — correct it on
the circuit page"), and the user's next message was the answer to that: "Demo savings report still
shows 1773 even after regenerating, and on invoice upload it still shows old count." The inventory
IS the population. So the candidate circuit for the light type now follows the corrected total —
forward only, as a `RepresentedCountChange` effective the current month naming the inventory row
(the same audit row an invoice's count correction writes, CON-47 (d)): earlier months, and an
issued offer's own snapshot, keep saying what they were computed on, while the demo report
regenerated next and the intake's circuit picker read the new figure. The two guards on the circuit
page's own correction (billed on a released month; an offer issued) do not apply here because this
is forward-only, not a restatement. Where the total cannot be applied — two circuits carry the
type, or the total is not above the metered count — the row says so.

**And a second miss, same report an hour later ("still not reflecting")**: the inventory's light
type and the candidate's are two free-text fields, and on the user's own deal they read "Surface
Light 12W" and "Lift Lobby and Staircase" — an exact match found no circuit and applied nothing,
silently. The match is on `lightTypeKey` now and, failing that, a deal with ONE live circuit has
only one population the inventory can describe, so that circuit follows; a genuine mismatch on a
multi-circuit deal is now said on the row rather than swallowed. Re-verified 7/7 on a fixture
whose circuit type differs from its inventory's. FEAT-006-AC-7. Verified 7/7:
an estimate with no note refused by the server with the count unchanged; the correction stored;
the circuit moved 1,773 → 1,786 with its audit row effective this month; the totals re-read. One harness note: `getByLabel("Light count")` matched TWO controls once
the editor opened — the candidate form has one too — so the editor's labels are now
"Corrected light count" etc.

## The invoice intake accepts a zip (2026-09-16) — user-asked

A month's invoices arrive from Zoho as one archive. `src/lib/zip-browser.ts` is a minimal ZIP
reader for the browser — central directory, local headers, stored or deflated entries inflated
through the platform's own `DecompressionStream("deflate-raw")`, no dependency (the server-side twin
in `xlsx.ts` inflates through node:zlib and cannot be shared). A dropped zip is opened in the
browser and its PDFs join the drop exactly as if dropped loose — fingerprinted, deduplicated,
uploaded one row each; directories, `__MACOSX/` entries and non-PDFs are left out and named in a
note ("intake-batch.zip — 2 PDFs taken out; left out: notes.txt"), shown as information rather
than in the refusal style. Encrypted or oddly-compressed entries are reported by name, never
silently dropped. Verified 5/5 with a zip holding a deflated PDF, a stored PDF, a text file and a
macOS resource fork: two rows, both fingerprinted, the note stating what was left out.

**A batch is stored first and read one row at a time** — the user's instruction, given twice
("in case of multiple invoices, first upload and populate the list, and the user can come back
later to process the invoices one by one"), and the second time with the evidence: every file in a
drop was being sent to the reader at once, and the free-tier limit turned most of them into
"rate-limited — try again in 49 seconds" rows. New `InvoiceIntake` status `uploaded` (migration
`…_add_intake_uploaded_status`): a batch upload creates the rows and stops; each row offers **Read**
(which flips it through `reading` to needs_review / could_not_read) and *Enter by hand*, the
review page of an unread row offers **Read this invoice** at the top, and "Needs review" counts
the unread rows so they are never out of sight. A single dropped file is still read straight away
and opened. Re-verified 9/9 (zip) and 25/25 (dedupe): two rows from one archive both `uploaded`
with no reader call, Read on one row reads only that row, the other's review page offers the read.

**Stage then showed the leftover of the old behaviour** — 137 rows stuck at "Reading…" for eight
hours (each bulk-dropped file had its read started by the browser and never finished), and Retry
on the rate-limited ones failing identically. Three fixes: a data migration resets every `reading`
row to `uploaded` (a transient state with no process behind it); the list renders any read older
than five minutes as unread with a Read button, so a crashed read can never sit as "Reading…" for
good; and `readWithOneRetry` now honours the reader's own "retry in 49s" up to a minute — the
first cut capped the wait at 20 s, so a Retry clicked straight after the refusal waited too little
and was refused the same way. The message says "wait about N seconds before Retry", and a
daily-allowance refusal is told apart from a per-minute one.

**Then the actual cause, read off the live refusal rather than the message**: the stage key is a
FREE-TIER key, and Google's QuotaFailure names `GenerateRequestsPerDayPerProjectPerModel-FreeTier`,
`quotaValue: "20"` — **20 reads a DAY per model**. The "retry in 55s" the message carries is the
per-minute window and is simply misleading for a daily cap, which is why every Retry the user
pressed failed identically. The Interactions endpoint strips those details from what the SDK
throws (checked: the body holds only the message), so per-day and per-minute cannot be told apart
in code — instead `src/lib/gemini-models.ts` treats every quota refusal the same way: **try the
next model**, whose quota is its own (`GEMINI_MODELS`, default 3.6-flash → 3.5-flash →
flash-latest → flash-lite-latest; each answers the same JSON-schema request). Driven live against
the exhausted key: 3.6-flash refused, 3.5-flash read FT/2026-27/055 correctly. When every model
refuses, the row says so plainly and names the two real remedies — enter by hand, or a billed key
(pay-as-you-go on a flash model is a fraction of a rupee per invoice and lifts the cap). The
earlier per-day/per-minute wording was withdrawn as unprovable.

## A smart meter billed as "Energy Efficiency services" is a goods line (2026-09-16) — user-caught

"This line item is not light, it's a smart meter — why is it showing qty lights?" `classifyLine`
read the wording first ("Energy Efficiency services" → a savings fee) and looked at the HSN only for
chapters 84/85. The line's HSN was 94054090 — chapter 94, lamps and lighting fittings, i.e. goods.
The HSN is the tax code the invoice was raised under and settles goods versus services before any
wording does: chapter 99 is services; 84, 85, 90 (meters and instruments) and 94 are goods. And a
savings fee is priced per light for a month, so a quantity of one with no month named in the
description is a unit of something, not a light count — that tie-breaker covers a line with no HSN
at all. The review's quantity field reads "Qty (lights)" only on a service line, "Qty" otherwise.
Six new cases in `tests/invoice-intake.test.ts` (the user's exact line included). 901 unit tests.

## A finalised inspection stays editable (2026-09-16) — user's call: "KEEP THIS EDITABLE"

The inspection detail page rendered a finalised visit read-only with Void as the only act.
`updateInspection` (field permission, the same rules as finalising, findings replaced as a set in
one transaction, old and new totals logged) and `?edit=1` on the detail page reopen the finalise
form prefilled — total, representative, notes, every fixture — with Save changes / Cancel; the
signed-checklist photo is kept unless a new one is chosen, and the presign no longer refuses a
finalised inspection so the photo can be added after the fact. A voided inspection stays
read-only. Verified 7/7: prefilled, total 774 → 780, one fixture removed, one edited, one added
(renumbered 1..2), the view re-reads the new figures, and a fixture with no location is refused by
the server with nothing written.

**Then per line as well** ("editing should be both line-item wise and the whole form"): each
fixture on the read-only view carries Edit / Remove, opening that one row in place, and the list
ends in + Add fixture — `saveInspectionFinding` (update or create; a fixture cannot be added past
the total checked) and `removeInspectionFinding` (the rest renumbered so Sr stays contiguous),
same gate and rules as the whole-form edit. Verified 8/8: one row edited with the other untouched,
a blank location refused server-side, a third added as Sr 3, the first removed and the rest
renumbered 1..2, the summary re-reading 2 faulty, the whole-form Edit still beside it.

## KYC: the deal spine must agree with the actual gate it names (2026-09-18) — user-caught, two screens disagreeing

**Reported**: "the electricity bill was not uploaded and also not marked as not applicable... the
system was showing execute the agreement continue. and on click it takes to the agreement execution
page. but there it shows KYC not complete. check at both places are not same." Real, and traced to
a genuine bug rather than a caching or staleness issue.

**`kycCounts()`'s `total` silently shrank the moment one requirement type got anything recorded.**
It skipped any type with `state === "outstanding" && no record at all` from its own count —
`kyc-society.ts`'s original doc comment even said so: "how many types have anything recorded". So
settling the GST fact alone made `total` drop from 2 to 1, `resolved` read `1 of 1`, and both the
deal spine's `kycDone` (`pipeline-facts.ts` → `deal-progress.ts`) and the agreement page's own
banner read KYC as fully settled — while `prepareAgreement`'s actual refusal, driven by
`kycMissing()` (which has never had this shortcut — it just checks every fixed requirement
unconditionally), correctly still named the untouched electricity bill. The test suite had this
exact disagreement encoded and passing (`kycCounts` returning `{total:1,resolved:1}` in the same
test where the next line asserted `kycMissing` still names the second type). `total` is now always
`KYC_REQUIREMENTS.length` — the full fixed checklist, never gated on what happens to be touched —
so `kycDone` (`resolved >= total`) and `kycMissing().length === 0` can no longer disagree. A new
`kycStarted()` export carries the old "has anything been touched at all" signal, now used only for
phrasing ("not started yet" vs "N of M resolved"), never for the gate itself. 3 new unit cases in
`tests/kyc-society.test.ts`, one asserting the two functions agree by construction.

**The KYC page also folds now.** A settled card (verified, not applicable, or a recorded fact) used
to stay fully expanded — the upload dropzone, the fact form, the follow-up field, the empty state —
because `KycItem`'s own "chasing" logic is keyed on the raw DB `status` column, which a recorded
FACT never touches. Rather than teach that component a second settled-state, the whole record now
folds behind a "View the record" `<details>` toggle at the page level (`kyc/page.tsx`), leaving only
the title, hint and status chip visible by default — the same closed-by-default convention as
`StepSection`'s done rows.

Verified: `tsc`/`lint`/`pnpm test` (926) clean, `pnpm build` clean. Deployed to
`stage.firsthing.earth` (`1d0495f`), `unstable restarts: 0`.

## CSV readings: an operator-chosen date range, and full control over what's stored (2026-09-18) — user-asked

**The ask**: a vendor export can hold a year of history, and only a specific stretch of it should
feed a given benchmark — the upload should ask for a from/to range rather than silently taking
whatever the phase-derived window admits. Plus, for already-stored readings: delete unwanted days
outright (not just exclude them), keep full include/exclude control, and be able to clear a phase's
readings and re-upload from scratch.

**The range narrows, it never widens.** `narrowToChosenRange()` (`circuit-load.ts`, pure, 4 unit
cases) intersects the operator's chosen from/to with the phase-derived window
(`circuitReadingWindow`) — CON-19's boundaries (before the meter, the replacement day, today) stay
hard limits regardless of what the operator picks; the two date inputs on the upload panel are
themselves `min`/`max`-clamped to the full window so a reach-outside attempt is caught client-side
too, and the server re-derives and re-intersects independently rather than trusting either bound
from the client — the same "the client's rows are never authority" rule this pipeline has followed
since CON-45. `previewCircuitReadings`/`commitCircuitReadings` both take optional `rangeFrom`/
`rangeTo` now; a day outside the chosen (narrower) window gets the SAME `out_of_window` disposition
a day outside the phase window already gets, so the existing show/hide-out-of-window mechanism and
the commit's existing skip-on-`out_of_window` logic needed no changes at all — narrowing is just
another input to the one window a day is already checked against.

**Delete is a genuine removal, not the existing soft exclude** — `deleteStoredReading()`, for a row
that should never have landed at all (the wrong day pulled in from too wide a range) rather than a
real day being disputed, where exclude's struck-through, reason-carrying record is the right shape.
Same freeze rule as exclusion (`exclusionRefusal`, reused verbatim) — a day that can no longer be
excluded can no longer be deleted, and INV-03 makes a billed day untouchable regardless of which
action is asked for it.

**`discardStoredReadings(circuitId, phase, reason)`** clears every stored reading in one phase and
re-derives whatever figure they fed — the "wrong range uploaded, wipe it and re-upload the sheet"
case. Deliberately NOT demo-mode-gated, unlike the existing `discardDemoReadings` (a real upload can
go wrong too) — refuses outright if anything in scope is billed (INV-03), same message shape as
`discardDemoReadings`. Needs no explicit baseline/benchmark reset the way `discardDemoReadings`
does: `exclusionRefusal`'s freeze rule already blocks the action once the phase's figure is settled
(replacement recorded for pre-install, benchmark confirmed for post-install), so by the time a
discard is ever allowed to run, `recomputeCircuitFigures`'s own "while unfrozen" checks are already
true and naturally re-derive the figure — including back down to `null` — from whatever readings
survive.

**Verified end to end in a browser against the real DB (14/14, zero console/page errors)**: the
range inputs render defaulting to the full derived window; narrowing to a 5-day sub-range and
uploading a real 300-day SONOFF-format CSV produces a Save button reading "Save 5 readings," and the
database afterward holds exactly those 5 dates and no others; Delete on a stored row removes exactly
one row; Clear & start over on the phase empties it completely and the baseline re-derives to `null`.
`tsc`/`lint`/`pnpm test` (930)/`pnpm build` all clean.

## The legacy commissioning-window flow gets the same delete/clear control (2026-09-18) — user-caught, follow-on to the CSV-flow work above

**Reported against a real stuck circuit**: "After clearing its still on the same window" — the
CSV-flow discard I'd just built had no effect, because this circuit is on the OLDER
`CommissioningReading` flow (`usesLegacyFlow`, per-day manual entries, no CSV upload), which my new
work never touched at all. Then, in quick succession: "it should ask for new upload"; "also no
where i see premetering records. that should also be editable"; and, against a screenshot of a
"Pre-install baseline window ✓ No stored baseline — the lifecycle advanced past this step" line
with nothing else on it: "This also should show the readings. and the option to remove and restart
or re upload the readings for same period as previos."

**Two new actions in `monitoring-actions.ts`, mirroring the CSV flow's shape but for
`CommissioningReading`**: `deleteCommissioningReading()` (a single day, before its window has
completed — once complete the figure is frozen the same way `exclusionRefusal` freezes the CSV
flow's stored days, so the correction path becomes clearing the whole window, not one row) and
`clearCommissioningWindow(circuitId, windowType, mode, reason)`, where `mode` is the two doors the
user asked for: **`same_period`** clears every reading but leaves `windowStartAt` untouched, so the
same dates can be re-entered or re-uploaded (the straightforward "bad readings, do it again" case);
**`restart`** moves the window forward exactly as the existing `fixCommissioningAnomaly`'s restart
already does. Either way, a circuit stuck at `benchmark_review` moves back to
`post_install_monitoring` and any OPEN `DemoResultReview` is resolved — its own escalation was
raised against a measurement that, after this, no longer exists, and leaving it open is exactly
what "still on the same window" was reporting: the stale "attempt N" form kept rendering because
nothing had told the review it was moot. Resolved, never deleted (ADR-005).

**A real bug found by the browser check itself, not by reading the diff**: the first cut set
`state: "pre_install_monitoring"` unconditionally whenever the pre-install window was cleared. On
the exact reported shape — a circuit already at `benchmark_review` because of its POST-install
window, carrying two long-abandoned PRE-install rows that never produced a baseline — clearing
those two stray rows rolled the circuit's state all the way back to `pre_install_monitoring`,
discarding everything downstream (the replacement date, the post-install window, the escalation)
that was still perfectly real. Fixed to match `recomputeCircuitFigures`'s own discipline: the state
transition only fires when it is a genuine forward move (`circuit.state === "meter_installed"`);
otherwise clearing a pre-install window leaves `state` exactly as it was. A second script
(`pre-clear-noregress.mjs`) reproduced the exact shape and confirmed the fix: clearing the two
stray pre-install rows on a `benchmark_review` circuit now leaves it at `benchmark_review`, and the
open review untouched.

**The "premetering records" gap was a real display hole, not a data hole.** The pre-install step's
`step.status === "done" && circuit.preInstallBaseline == null` branch (the rank-inferred-done case,
when the lifecycle has moved on without ever settling a baseline) set only a summary line and
rendered no `body` at all — so an abandoned attempt's rows sat in the database, invisible on the
page, however many there were. Now renders `MonitoringWindowPanel` there too whenever
`preInstallReadings.length > 0`, matching the sibling "done, baseline set" branch just below it
which already did this.

**`MonitoringWindowPanel` gained two new props**, `canClear` and `frozen`, deliberately independent
of `canEdit` — the escalation view renders this panel `canEdit={false}` (day-by-day recording has
to go through the review's own resolution form, not be bypassed), but still needed a way out
without filling that form. `frozen` (the window's baseline/benchmark is already set) suppresses
both the per-row Delete column and the two Clear buttons entirely — "don't offer what can only
refuse," the same rule `ExclusionControl` already follows in the CSV flow. Wired at all seven call
sites in `page.tsx`: pre-install current/done-no-baseline get `canClear={canEdit}`, done-with-
baseline gets `frozen`; post-install current/escalation/`benchmark_review` get
`canClear={canOverride}` (the PER-01 proxy, matching `resolveDemoResultReview`'s own gate), done-
confirmed gets `frozen`.

**Verified end to end in a browser against the real DB, two scripts, 16/16, zero console/page
errors**: a fixture circuit at `benchmark_review` (occurrence 4, matching the reported screenshot)
with 2 abandoned pre-install rows and 5 out-of-band post-install rows — the pre-install readings
render where they were previously invisible; both Clear buttons render on both windows (4 total);
clearing the post-install window via "same period" empties it, keeps `postInstallWindowStartAt`
unchanged, resolves the stale review, and the page then renders a genuinely fresh "Record day" form
in place of the escalation — confirming "it should ask for new upload." The second script isolated
the no-regression fix: clearing only the pre-install rows on the same stuck circuit leaves `state`
at `benchmark_review` and the open review untouched. `tsc`/`lint`/`pnpm test` (930)/`pnpm build` all
clean. No schema change.

## The clear buttons need nothing to clear (2026-09-18) — user-caught on a real stage circuit, same day as the fix above

**Reported immediately after the deploy above**: "i dont see all those options for Paras Tiera,"
against a screenshot identical in shape to the one that started this whole thread — occurrence 4,
still open, no controls visible. Checked directly against stage's database rather than guessed:
`commissioning_post = 0`, `meter_readings = 0` — this circuit's stuck review has **nothing behind
it in either reading table**. The user then explained why: **they had already clicked my just-
deployed Clear button on this exact circuit before this second fix landed** — at that point the
readings genuinely existed, the click deleted them and reset the circuit's state correctly, but the
review-resolving step never ran, because both the button's own render gate and the action's
"nothing to clear" refusal were written assuming a clear always has rows to act on. The result was
exactly the reported "in-between" state: readings gone, state reset, review still open forever,
because nothing left ever satisfied `readings.length > 0`.

**Both gates widened from "readings exist" to "there's something actionable" — a stuck OPEN review
counts on its own.** `clearCommissioningWindow`'s refusal now reads `rows.length === 0 && !openReview`
rather than `rows.length === 0` alone, so clearing a window that's already had its readings removed
by hand still runs — it just skips the (now empty) delete and goes straight to resolving the review
and resetting state, which is the actionable part left undone. `MonitoringWindowPanel` gained
`hasStalledReview`, passed `true` only at the one call site that actually has an open review in
scope (the `openReview && urgency` escalation branch in `page.tsx`) — the sibling `benchmark_review`-
without-an-open-review-object branch is left alone, since there genuinely is nothing to resolve
there and showing a button that can only refuse would be the same mistake in reverse.

**Verified against the exact reported shape** (a fixture: `state: post_install_monitoring`, zero
rows in both `commissioning_readings` and `meter_readings`, one `demo_result_review` row still
`open` at occurrence 4) **— 7/7, zero console/page errors**: both Clear buttons now render where
they previously didn't at all; clicking "same period" resolves the review and leaves state
untouched (there was nothing to reset — it was already correct); reloading shows the escalation
genuinely gone, replaced by a working recording surface. **One thing the fixture surfaced, not a
bug**: with both reading tables at zero, `usesLegacyFlow` (`commissioningReadings.length > 0 &&
storedReadings.length === 0`) correctly evaluates false, so the circuit falls through to the modern
CON-45 CSV upload panel rather than the legacy per-day form — a reasonable landing spot, just
different wording than the first draft of the check assumed. `tsc`/`lint`/`pnpm test` (930)/
`pnpm build` all clean. No schema change. **This fix is what actually clears Paras Tiera** — the
button now works there; nothing was patched by hand in its data.

## The CSV flow's own phase derivation disagreed with the step map about which window is open (2026-09-18) — user-caught, real circuit

**Reported with a screenshot**: lights replaced 16-08-2026, but the step titled "Post-install window
→ benchmark" showed a valid period of 06-08-2026 → 15-08-2026 — "which is actually the pre install
window" — and the pre-install step above it showed no upload option at all, just "No stored baseline
— the lifecycle advanced past this step." The user's own expectation, stated plainly: "it should
first open the pre install window and ask for reading to set preinstall benchmark. after uploading
premetering readings then it should show post install reading upload window with correct valid
period."

**Two systems computing "which phase is this circuit in" disagreed, the same class this file has
hit and fixed repeatedly (most recently the KYC gate two entries above).** `circuitSteps()`
(`deal-progress.ts`) decides the numbered stepper's done/current/locked status by **rank** — `const
baselineDone = c.preInstallBaseline != null || rank >= 4`, the rank-OR-artifact rule from
2026-08-15, there so an early step doesn't read "current" while later ones read "done." On this
circuit the rank WAS legitimately high (replacement recorded, completion gate pass approved) even
though `preInstallBaseline` had genuinely never been set — no CSV of pre-install readings was ever
uploaded. Meanwhile `deriveUploadKind()`/`circuitReadingWindow()` (`circuit-load.ts`) — the SAME
function the CSV upload panel itself calls to decide what it's even asking for — derives phase from
**evidence alone**: `baselineUnsettled` (`lightReplacementDate === null || preInstallBaseline ===
null`) is true here, so it still says `"pre_install"`. That single shared `readingWindowDTO` is
computed ONCE at the top of the page and handed to whichever step happens to render the panel — so
when the rank-based map put "current" on step 8 (post-install), the SAME pre-install-shaped window
and upload rendered there, under the wrong title, asking for the wrong kind of readings measured
against the wrong pivot date (meter-install, not replacement).

**Fixed by making each step render only the panel that actually matches what it is, deferring to
the evidence-based `readingWindowDTO.kind` rather than the rank-based "done" checkmark for which
step gets the live upload:**
- The pre-install step's "done, no baseline" branch (already touched twice today) now also renders
  the real `CircuitReadingPanel` there — editable — whenever `!usesLegacyFlow && readingWindowDTO?.
  kind === "pre_install"`, so the step the user actually needs to act on is where the upload lives,
  under its own correct title and correctly-worded summary.
- The post-install step's "current" branch checks `readingWindowDTO?.kind === "pre_install"` FIRST:
  when true, it no longer renders the (mislabelled) upload at all — it states plainly that no
  pre-install baseline exists yet and points back at the step above, rather than silently asking for
  post-install readings that can't mean anything yet.
- Once a real pre-install baseline lands (readings uploaded, saved, `preInstallBaseline` set),
  `readingWindowDTO.kind` naturally becomes `"post_install"` on the next render, and the post-install
  step then shows its own upload, correctly windowed from the day after the REPLACEMENT date — no
  new state machine, just letting the same evidence-based derivation the panel always used finally
  reach the step that's asking for it.

**Verified against the exact reported shape, two scripts, 13/13, zero console/page errors**: a
fixture circuit (meter installed 05-08-2026, replaced 16-08-2026, rank high enough that pre-install
reads "done" with no baseline set) — the pre-install step now offers a real upload windowed
06-08-2026 → 15-08-2026 (day after METER install, correct for pre-install); the post-install step
states the missing baseline instead of rendering a second, mislabelled copy of the same upload;
exactly one upload surface exists on the whole page, not two. The second script walked the fix all
the way through: uploaded a real 10-day SONOFF CSV for the pre-install period, saved it,
`preInstallBaseline` landed at 12 (0.5 kWh × 24h, exact), reloaded, and the post-install step now
shows its OWN upload, correctly windowed 17-08-2026 onward (the day after the REPLACEMENT, not the
meter install) — the user's own stated expectation, walked for real rather than assumed.
`tsc`/`lint`/`pnpm test` (930)/`pnpm build` all clean. No schema change.

## The upload review table gets the same silent-hours warning the stored list already has (2026-09-18) — user-asked

**The ask**: "need to show whether these readings are full 24 hrs reading of some days are missing
few hours. 0 rrading means missing." The rule itself was already established and shipped — 2026-08-28's
"A 24-row day can still be mostly silence" entry — but only on the STORED readings listing
(`readings-explorer.tsx`), read after a file is committed. The REVIEW table shown before anything
is saved (`circuit-reading-panel.tsx`'s preview, visible in the user's own screenshot) had no such
signal at all: a day with 24 rows of which several are literal 0s (the vendor's own convention for
"the meter was offline that hour," not real zero consumption) looked identical to a fully-reported
day.

**`dataHours` (non-zero intervals) now flows the whole length of the pipeline, not just the stored
side.** `DailyReading` (`reading-normalize.ts`) gained the field, computed identically in both
`applyMapping` (the month-scoped AI-assisted path) and `applyMappingAllDays` (CON-45's circuit-page
path) — one `if (p.value !== 0) acc.dataHours += 1` alongside the existing `intervalCount` tally, so
the two parsers can't drift on what "has data" means. `ReviewRow` (`circuit-load.ts`) and
`PreviewRowDTO` (`reading-actions.ts`) both carry it through to the client untouched — the server
still recomputes everything at commit from the raw file, per this pipeline's standing rule; nothing
here changes what's authoritative, only what's shown before the decision is made.

**The review table's HOURS column now carries the exact same annotation and wording as the stored
list** — "Nh with data" / "no hours with data," amber, with the same explanatory title text — so a
day that looks complete in row count but is actually mostly silent reads the same way whether it's
being reviewed for the first time or looked up afterward. Shown only when `dataHours < intervalCount`
— a fully-reported day gets no extra text, matching the established "don't say what doesn't need
saying" convention.

**Verified in a browser with a real 3-day CSV (5/5, zero console/page errors)**: a fully-reported
24-hour day shows nothing extra; an 18-of-24 day (6 hours of zeros) reads "18h with data"; a
fully-silent day (24 zeros) reads "no hours with data" — all in the REVIEW table, before Save is
ever clicked. 3 new unit cases (`applyMapping`, `applyMappingAllDays`, `buildReviewRows` each
asserting `dataHours` independently) plus a fix to 8 existing `circuit-load.test.ts` fixtures that
needed the now-required field added. `tsc`/`lint`/`pnpm test` (934)/`pnpm build` all clean. No
schema change.

## Clearing a window now sweeps the stale pending upload and its demo overlap too (2026-09-19) — user-asked, against a real screenshot

**The ask, clarified through two questions rather than guessed**: after using a Clear action, the
"An upload was left mid-review" banner (a pending, never-committed `RawReadingFile`) should NOT be
offered again for review — the operator's own words: "once cleared just remove the old readings.
and ask the user to re upload the files. instead of showing again for review." And separately,
demo-generated readings overlapping that pending file's own date range should be deleted too, since
neither of the two Clear actions built the last two days touched a pending file at all — a stuck
upload from before the clear kept sitting there, resurfacing the exact confusion the clear was
meant to end.

**One shared helper, called from inside both Clear transactions** — `discardPendingUploadAndDemoOverlap()`
(`circuit-recompute.ts`, alongside `recomputeCircuitFigures` for the same "used by two 'use server'
files, so it has to live in a lib module" reason). It finds the circuit's own pending upload (status
`pending_normalization`/`awaiting_mapping`/`ready` — the same set `page.tsx`'s own `resumeFile` query
reads), and: (1) if the pending file recorded a `rangeStart`/`rangeEnd` (set at its own preview
time), deletes any `MeterReading` rows in that range tagged as demo-generated (`DEMO_RAW_KEY_PREFIX`,
the same mark `discardDemoReadings` already reads) — deliberately NOT scoped to the phase being
cleared, since a pending file can span more calendar ground than one window and the overlap can sit
in a sibling phase entirely; (2) marks the pending file `abandoned` with a reason, rather than
deleting the row outright (soft, same convention as every other correction in this schema) — a file
with rows already attached is left untouched, though that case can't actually occur for a genuinely
pending file (commit is what attaches rows).

Wired into both `discardStoredReadings` (the CSV/CON-45 flow, `reading-actions.ts`) and
`clearCommissioningWindow` (the legacy flow, `monitoring-actions.ts`) — a legacy-flow circuit can
still hold a pending CSV upload (a meter-page hand-off sitting in the same queue), so both needed
the sweep, not just the one the reported screenshot happened to show.

**Verified against the real database, two scripts, 13/13, zero console/page errors**: a fixture
circuit with a pending upload (recorded range 08-02→08-10), a demo-generated reading inside that
range, and real committed pre-install readings — clicking "Clear & start over" removes the real
readings, deletes the demo-generated reading, marks the pending file `abandoned`, and on reload the
banner is gone entirely, replaced by a plain upload form (not a "review it" invitation). The second
script repeated the same shape on the legacy flow's `clearCommissioningWindow`, confirming the sweep
runs there too alongside the review-resolving behaviour already built. `tsc`/`lint`/`pnpm test`
(934)/`pnpm build` all clean. No schema change.

## Four screens answering one question four ways (2026-09-20) — user-asked, a review pass

**The ask**: "review the whole process done so far... see if checks are same for same usecases
everywhere. i have noticed the same thing shows different statuses at different places" — plus the
nav, the admin home and the society list. Four real disagreements, all the same fault, all fixed
and verified against the dev database.

**1. `loadDealProgress` dropped two fields, so four pages gave the wrong next step.** Its candidate
select carried neither `replacementOwnerId` nor the booked `installation_day`, so
`replacementScheduled` was false on every page using it — the society page, the circuit page, the
KYC screen and the installation screen all said "Schedule the replacement and assign it to a crew"
for work already assigned AND booked, while the deal page (which wrote its own fuller query) said
to record it. The select is shared now, and `DealCandidateRow` is derived from it: the previous
hand-written type made both fields OPTIONAL, so a query that forgot them type-checked cleanly and
silently produced the wrong answer. A query that forgets one fails the build instead of the screen.

**2. `/admin/demo-monitoring` counted one of the two reading stores.** The pre-install window opens
the moment the meter install is recorded, so every commissioning circuit lands on that board —
including CON-45's CSV path, which never writes a `CommissioningReading`. Those rows read "0/5" and
"Not logged today" while the circuit's own page listed the days just uploaded. **The five-day gate
is the legacy window's alone** (CON-19); the CSV path averages every non-excluded day and settles
the baseline as soon as one exists, so "Day 3 of 5" is a true sentence about one flow and a
meaningless one about the other. `src/lib/window-progress.ts` (pure, 10 cases) answers for both and
returns the label each flow can actually support. **Found by the browser check, not by reading**:
the first cut fixed the count and left the variance figure reading the legacy table, so one row
said "4 days uploaded" and "Awaiting first reading" at once — the figures now read whichever store
the count came from.

**3. The societies list counted removed circuits in one column and not the next.**
`_count: { circuits: true }` had no `voidedAt` filter while the Lights column beside it, "Circuits
metered" and "No circuit yet" all excluded them — so a row could read "2 circuits · — lights", and
a society whose only circuit was removed never surfaced as having nothing to bill against. All four
read one live-circuit array now. The standing rule this missed is already recorded here twice: a
soft delete is only as good as the reads that honour it.

**4. The Portfolio was a fifth answer to "what needs attention".** Its "Needs a decision" card only
queried circuits in `benchmark_review` or `surveyed`. Four things that need a person had nowhere on
that page at all — an overdue invoice, a never-filed inspection, an open society request, and a
lead logged on someone's behalf and frozen until its owner confirms it, which was reported as a
number in a stat's subtitle with no way to reach one. `openTicketNotifications` folds requests into
`openNotifications()`, and `unreadNotificationCount` is counted off that one list — the bell had
been adding `db.ticket.count` to its total, which forced the notifications page to issue a matching
`findMany` "to show what the badge counted" (its own comment). The Portfolio reads the feed and
**deliberately excludes meter faults and below-band circuits**, which already have their own cards
in the same column; deal-blocking items sort above the routine feed so 14 overdue inspections
cannot bury one frozen lead.

**The IA held up better than the flow.** All 50 admin and 13 portal routes checked: nothing
duplicated, nothing orphaned; `/admin/monitoring`, `/portal/lighting` and `/portal/meters` are
legacy redirects doing their job. Left as recommendations rather than done unilaterally: "Readings"
reads as a synonym for "Meters" when it is the monthly upload board; Invoice intake sits below
Billing though CON-47 made invoice-first the primary path; Documents sits under Deals though it
scopes to a society first. The field open/closed discipline was checked and is already uniform —
`StepSection` and `ClickToEdit` are used consistently and no form stands open that should not.

944 unit tests (10 new), `tsc`/`lint`/`build` clean, no schema change. Verified 12/12 and 10/10 in a
browser on fixtures reproducing each defect — including that the badge and the notifications page
are now the same number and a society request is listed exactly once — fixtures removed by count.
Not deployed.

## The review pass's follow-ups: a drift guard, a collapsed reminder, three nav moves (2026-09-20)

**Four decisions put to the user rather than taken.** Answers: collapse the inspection reminder,
keep the Portfolio and bell counts separate, make three of the four nav changes, deploy.

**The drift guard, which is the one that prevents a repeat.** `circuitNextLabel` is a second,
hand-maintained statement of the ordering `circuitSteps` defines, and it has drifted twice — naming
the completion gate pass before the replacement for months after that order was corrected, and
knowing nothing about the replacement being assigned first. Both shipped. There are now 11 cases
asserting that for EVERY circuit state the label names whatever step the map calls current, plus a
table lookup that fails loudly ("add it here") when a step is added to the spine and not to the
label. **Both historical drifts were re-introduced deliberately to confirm the guard bites**: the
reorder fails the pre-existing scenario test, the assignment-unaware label fails the new systematic
one.

**The inspection reminder collapses to one row** (the user's call). With no inspection ever filed
against 14 active contracts, 14 of the bell's 15 items were the same sentence and the badge had
stopped being a signal — it read 15 permanently. One row now carries the count and links to
`/admin/inspections?missing=<period>`, a new panel naming every society with a prefilled "File it"
link, so nothing is hidden, only one click further away. A SINGLE overdue society still gets its own
named row: "Ace City's 2026-08 inspection was never filed" is more useful than "1 society has not
filed". `societiesMissingInspection` is exported and shared by the notification and the panel, so
the count on the bell and the rows on the page are one query — the same discipline this whole pass
was about. Badge 15 → 1, verified.

**Three nav moves, one declined.** Documents left Deals for Societies (the screen asks which society
first and scopes everything to it); Invoice intake moved above the billing board, which became
"Billing board" (CON-47 made invoice-first the primary monthly path, so intake is where the month
enters); "Readings" became "Monthly uploads" on both the nav and the page, because sitting beside
"Meters" the old label read as a synonym for it. The user declined adding Notifications to the nav —
the bell stays its only route. Group order unchanged.

**Two counts stay separate, deliberately** (the user's call): the Portfolio chip counts all work
waiting on a person, including circuit decisions and frozen leads; the bell counts notifications.
Each is correct for its own question and the card states its scope.

**One harness lesson worth keeping: the admin sidebar is an ACCORDION** — opening one group closes
the last — so a check that clicks every collapsed group in turn ends with only the final one open,
and reading the whole nav's text finds only that group's items. Three nav assertions failed against
a correct app for exactly this reason. Read one group at a time.

955 unit tests (11 new), `tsc`/`lint`/`build` clean, no schema change. Verified 14/14 on the nav and
the collapse, with the two earlier suites re-run green (12/12, 10/10).

## MS-09 closed: the re-derivation hook and SCR-092's batch publish (2026-09-22) — user-asked, closing PROJECT_CONTEXT's own "still open" note from 2026-09-16

**The two pieces MS-09's 2026-09-16 entry named as open** — "step 3 (SCR-092 batch publish) and
step 5 (the re-derivation hook that produces an AC-7 version)" — are both built, wired, and verified
against real reading commits and a real release. `docs/backlog.yaml` MS-09 flipped `proposed` →
`done`: all three of its exit criteria now hold, the third one (re-derivation) proven end to end
rather than assumed. No schema change — the migration `20260915090506_add_invoice_first_month` had
already added `rederivedAt`/`rederivedFromId` and the partial-unique invoice-per-month index months
before either piece was built; both are "wire this in" work against an already-designed shape.

**The re-derivation hook (`src/lib/invoice-rederive.ts`, FEAT-110-AC-5).** ADR-011 names the exact
trigger and the exact place it fires: beside `syncCircuitBandAlert`, at both reading-commit
convergence points (`meter-billing-handoff.ts`'s meter-store projection, and the circuit page's own
CSV/manual commit in `reading-actions.ts`). A live, RELEASED, invoice-sourced month whose line for a
just-touched circuit still rests on the `agreed` basis gets re-derived through the exact same
`deriveInvoiceMonth()` submit already uses; a new **version** is only written when that line's basis
genuinely flips to `measured` — not on every reading commit regardless of outcome, which would spam
a version per upload. The comparison is a pure, unit-tested function
(`anyLineImprovedToMeasured`, 6 cases) kept separate from the DB orchestration around it, this
codebase's standing split. The new version **inherits `releasedAt`/`releasedById`** from the one it
replaces — ADR-011's own stated, reversible choice: the accountant reviewed the BILL (CON-33), which
this never touches; the stats are a computation with no human input, so auto-publishing them needs
no second look. The SAME `BillingInvoice` row is re-pointed to the new calculation id rather than
recreated (FEAT-110-AC-5's own words: "the invoice and its amounts are unchanged") — confirmed
against a real row: `amount` stayed ₹16,579 throughout, only `monthly_calculation_id` moved.

**Verified against a real reading commit, not a mock.** A disposable fixture reproduced a published
`agreed`-basis month for a real circuit (Aditya Mega City's basement, TC-110-1's own real numbers —
₹14,050 fee, 605 lights, 36% FirsThing share, baseline 47.4 kWh/day), then a real 5-day SONOFF-format
CSV (~62% savings, comfortably inside CON-20's band) was uploaded through the actual circuit page's
review-and-save flow. Confirmed by direct query: the old calculation flipped to `status: superseded`
with `supersededById` set; a new version 2 landed `released`, `rederivedAt` stamped,
`rederivedFromId` pointing at the old row, `total_saved_kwh`/`total_saved_value` recomputed from the
real readings (5,886.82 kWh / ₹41,207.76, replacing the agreed-basis 5,575.40 / ₹39,027.78); the fee
line's `basis` read `measured` at 62.27%; and `billing.month_rederived` logged with the flipped
circuit named. **A sixth day committed afterward correctly produced NO new version** — the line was
already `measured`, so the hook found nothing to flip and stayed silent, confirmed by re-querying
(still exactly 2 versions) — proving the "not on every commit" design holds, not just asserted.

**SCR-092 batch publish (`/admin/billing/release-queue`, FEAT-054's scope note).** The stale triage
logic from an earlier design pass (`triage()`/`releaseBlockers()` in `arrears.ts`, written against
the pre-CON-47 base spec, confirmed dead code — unused anywhere in `src/app`) is removed; the
CON-47-revision criteria live in `src/lib/release-triage.ts` instead. Most of the revised table
(society/month confirmed, lines mapped, arithmetic reconciled, paid status chosen) is already
guaranteed true by construction for any row that reached `status: submitted` at all — `submitIntake`
refuses to create one otherwise — so those are kept as named, always-true checks (documenting the
full spec table honestly, per the spec's own "belt-and-braces, not an expected state" framing) rather
than faked precision. Only two conditions are genuinely computed fresh: the invoice total against the
society's trailing 3-month **invoiced** mean (>10% away → flagged, no history yet → not judged), and
whether any circuit's basis moved measured → agreed since the last released month (agreed → measured
is never a flag; the reverse is a real regression). `src/lib/release-queue-loader.ts`'s
`computeQueueRow()` is the single place both the page and the batch action read from, so the row an
accountant looked at and the check re-run before actually releasing can never disagree.

**Every row still releases through the existing single-item `releaseCalculation` transaction** — the
batch action (`releaseRoutineBatch`) adds only the layer SCR-092 requires on top: a needs-review row
is never bulk-releasable, re-checked fresh against the database on every call, never trusted from
whatever the client rendered a moment ago. The confirmation modal states the spec's own required
breakdown ("N routine · Y already paid · Z will start their clock"), computed client-side from
already-loaded rows. Gated `requireAccountant()` (PER-08 only, FEAT-054-AC-4's "including PER-01"),
matching the deviations queue's own established shape (ops-only, the other direction) — both sit
under the same broad `showBilling` nav boolean, each page doing its own tighter gate and redirect.

**Verified in a browser with real fixtures, 17/17 combined, zero console errors**: an ops account is
redirected away from the queue; an accountant sees two rows — a routine one (Ace City, first-ever
invoice month, no trailing history to judge against) and a genuine needs-review one (a second
Aditya Mega City month whose circuit had just gone `measured` → `agreed`, caught by the SAME basis-
regression check against the real re-derived row from the test above, not a separately synthesized
case) — reading "1 circuit moved from measured savings back to the agreed benchmark · Total is 114%
above the 3-month average" in the accountant's own language, exactly as SCR-092 specifies. Selecting
the routine row and confirming released it for real: `status: released`, `releasedAt` stamped,
`billing_invoices.status` flipped `attached` → `released` (unpaid, so CON-13's clock now applies),
while the needs-review row correctly stayed in the queue afterward. All fixture rows (three
calculations, their fee lines, invoices, invoice lines, one payment, six real `MeterReading` rows
and two `RawReadingFile` rows the CSV upload created) removed by direct query afterward — confirmed
by count (zero remaining) and by re-reading the real circuit's own `preInstallBaseline`/
`benchmarkSavingsPct`/`state` columns, untouched throughout (47.4 / 64% / `benchmark_confirmed`,
exactly as before any of this ran).

`tsc`/`lint`/`pnpm build` clean throughout; suite at 950 (net +2 — 15 new cases across
`invoice-rederive.test.ts` and `release-triage.test.ts`, minus ~13 removed with the dead
`arrears.ts` triage code and its own now-obsolete tests). `docs/backlog.yaml` MS-09 → `done`,
STORY-110-2 → `done` (all five of its ACs — AC-2/3/7/9 were already built as part of
`invoice-month.ts`'s derivation logic; AC-5 was the one this closes), FEAT-054's scope note records
the batch-release build. Not yet deployed to stage — this branch is not merged.

## SCR-093's own bulk bar: "Submit N ready" (2026-09-22) — the one adjacent piece MS-09's own
research flagged as unbuilt

**A batch of invoices still had to be submitted one at a time**, even after the previous entry's
work closed MS-09 — SCR-093's spec (`01-back-office-monthly.md`) names its own bulk affordance
("Submit N ready", selection of `Ready to submit` rows only) separately from SCR-092's batch
*release*, and a check while researching MS-09 found the row-by-row "Review" link was still the
only way in. Not one of MS-09's own exit criteria, so it did not block closing that milestone —
built as the next, directly adjacent piece.

**`submitReadyBatch()` (`src/app/admin/billing/intake/actions.ts`) adds nothing new underneath
it** — every row still submits through the existing `submitIntake()`, the same one function SCR-094's
single-row Submit button calls. The only new logic is the batch layer the spec itself asks for: a
row is re-fetched fresh and its `status` re-checked immediately before submitting (matching the
spec's own "billing ops (server re-check per row)" — a row can stop being `ready` between the list
loading and the click, a duplicate landing or the permission being pulled), and a per-row failure is
named rather than rolling back the rows that succeeded ("Partial success is reported, never rolled
back silently"). The client only ever offers a checkbox on a `Ready to submit` row — a `Needs
review` row has none, per spec.

**Verified against two invoices submitted through the real intake flow, not fixtures for the
verification itself** — though getting there took two dead ends worth recording. First: a stray
S3-object dedup collision (my own test PDF's byte-identical re-upload was correctly refused as a
duplicate by the existing FEAT-109 hash check, working exactly as designed — the fix was making the
test files genuinely unique, not a product issue). Second, more informative: **a Gemini extraction
call sat at `reading` for several minutes** while a sibling call on an identical-shaped file finished
in under a minute — traced to normal quota-backoff behavior (the row eventually resolved to
`could_not_read` on its own once the wait passed), not a hang. Rather than keep re-running slow,
occasionally-quota-throttled Gemini calls purely to reach the one state (`ready`) this feature
actually needed to test against, the two test rows were built directly against the exact review JSON
shape a real, already-verified browser run had produced moments earlier (proving the review-save
path itself, done once, for real) — with their `s3Key` pointed at the real PDF bytes an earlier real
upload had already placed in S3, so `submitIntake`'s own `GetObjectCommand` read real bytes, not a
fixture pretending to be one. Selecting both via "Select all ready" and clicking "Submit 2 ready"
produced "2 submitted." and, confirmed by direct query, two real `MonthlyCalculation` rows (TC-110-1's
own figures, ₹14,050 / ₹16,579, reproduced twice) and their `BillingInvoice` rows — both true
`status: submitted`, not a client-side illusion. `intake.batch_submit_completed` logged
`requested: 2, submitted: 2, failed: 0`. All fixture rows removed afterward, confirmed by count.

`tsc`/`lint`/`pnpm build`/`pnpm test` (950, unchanged — a thin action loop over already-tested code
needed no new pure logic) all clean. `docs/backlog.yaml` FEAT-109's scope note records the build. No
schema change.

**Deployed to `stage.firsthing.earth` (2026-09-22, `64ad18f`)** — this deploy carries everything
since the last one (`a60eeac`): MS-09's closure (the re-derivation hook, SCR-092's batch release
queue) and this entry's own bulk-submit bar. No schema change in either commit, so no migration
ran. Both pm2 processes restarted with a clean stopping/started pair in the log (no unattributed
crash) and `unstable restarts: 0` afterward. Verified over the public HTTPS path: `/login` returns
200, an unauthenticated `/` correctly 307s. No new browser pass beyond that — this deploy's own two
commits were already verified end to end against the dev database before being committed, and
nothing about the deploy itself (no schema, no new env var) introduces a path that verification
didn't already cover.

## MS-08 closed (2026-09-22, CON-47) — by the route already named when MS-09 was scoped, documented rather than assumed

**`docs/backlog.yaml` MS-08 status flipped from `proposed` to `done`.** This was left open since
2026-08-15 (see the "MS-08 in progress" section above) pending FEAT-050's `pricingBasis` mechanism,
the CAP-05 deviation pipeline, and FEAT-059/060's native savings report — all real, built, unit-
tested code, but none of it wired to a live path. Once MS-09 closed last week (the previous two
entries above), `11-development-plan.md §3` turned out to already state the resolution, written the
day MS-09 was scoped: "Delivers MS-08's third exit criterion... by a different route; MS-08's own
bill generation from readings becomes phase two." This entry is that reconciliation actually
carried out and verified against the code, not left as a forward-looking note.

**Checked each of MS-08's three exit criteria against what runs today, not assumed from the
note:**
1. *"The month's savings calculation runs automatically per CircuitFeeLine and prorates correctly
   for a partial first month."* True for the invoice-first primary path: `submitIntake` writes real
   `CircuitFeeLine` rows, and `deriveInvoiceMonth` (FEAT-110) calls `prorateFirstMonth`/
   `prorateFinalMonth` **verbatim from `billing-start.ts`** — the same functions FEAT-051's own
   tests exercise — rather than a second, possibly-drifting implementation. What is NOT automatic
   is the invoice *amount* itself, which was always going to be typed in Zoho and uploaded — FEAT-
   053's own text called this "the current real process" before CON-47 ever existed. "Zero manual
   arithmetic" was never a claim about the bill amount; it's a claim about the extrapolation and
   traceability figures, and those are computed, not typed, with `checkLineArithmetic`/
   `checkTotalsArithmetic` verifying the invoice's own printed numbers reconcile.
2. *"The accountant release gate (CON-33) blocks the report/invoice from reaching the society until
   approved."* True — FEAT-054's own CON-47 scope note already recorded this, and the batch release
   queue (SCR-092, `/admin/billing/release-queue`) it names was built and deployed at MS-09's close.
3. *"The society sees its invoice and savings report in its own portal, and the overdue clock
   starts."* True — the portal Billing page shows released invoices; FEAT-111's published-months
   view (`/portal/billing`, `/portal/electricity`) is what a society reads as its monthly figure
   (saved ₹, kept, paid, kWh, basis); CON-13's `arrears_sweep` job is live and keys its clock off the
   invoice's own due date.

**What genuinely stays open, stated rather than silently dropped**: FEAT-049's per-circuit
CON-01a tolerance-band check, FEAT-050's `actual_metered` pricing-basis flip, the whole CAP-05
deviation-review pipeline (FEAT-055–058, inspector assignment through management escalation), and
FEAT-059's native `SavingsReport` document (narrative, provenance, per-figure drill-down) are ALL
real, built, unit-tested code — `resolvePricingBasis` in `monthly-calculation.ts`, the
`DeviationReview` model and `/admin/billing/deviations` queue, `savingsReport.create` inside
`runCalculation` — that simply has nothing to run against, because `runCalculation` (FEAT-048's
*original* trigger) isn't called anywhere in the live monthly path anymore. The release queue's own
basis-regression check (`release-triage.ts`, built at MS-09) is a narrower, reactive substitute for
FEAT-049 — it flags a circuit whose stats basis moved *measured → agreed*, or an invoice total far
from the society's own trailing 3-month average, but it doesn't read the contract's tolerance band
or track a per-circuit consecutive-breach streak. All of this is exactly the "dashboard-generated
billing" work `11-development-plan.md` and FEAT-048's own scope note already named as **phase two**
— nothing here invents a new deferral, this entry just makes the deferral explicit at every feature
it actually touches (scope notes added to FEAT-049/059/060 in `03-features.md` and `backlog.yaml`,
matching FEAT-048/053/054's own established style) rather than leaving MS-08 looking stuck.

**No code changed in this pass** — this was a documentation reconciliation (`03-features.md`,
`docs/backlog.yaml`, this file), verified by reading the actual source (`invoice-month.ts`,
`billing-start.ts`, `monthly-calculation.ts`, `release-triage.ts`, `admin/billing/actions.ts`) to
confirm each claim rather than trusting the pre-written note. `tsc`/`lint`/`pnpm test`
(950)/`pnpm build` all still clean (nothing touched `src/`). Not deployed — nothing here changes
runtime behavior.

## Android field app: decided and planned, not started (2026-09-29) — user-asked

**Where to resume: `docs/engineering/19-field-app.md`, branch `android-app`.** The branch was cut
from `master`; merging `portal-redesign` into it was a no-op, because that branch (local and origin)
already sits at `master`'s commit `bb870a3`.

**The decision.** The Android app for the field team is an installable web app (a PWA) at
`/field` inside the same Next.js app. It is not a native app. This confirms ASSUM-12 / ADR-002 and
changes no blueprint document. The user asked for a recommendation "based on our use case — our
main purpose is to serve our in-field team". The reasons:
- the field work is forms, photos, scanning and checklists, and the stock scanner already proves
  the camera path in production;
- every rule already lives in `src/lib` and the Server Actions, and a second native client is the
  biggest drift risk available;
- one deploy updates every phone, with no second release train for a one-person team.

**Research findings that shape the build:**
- Chrome on Android supports one-off Background Sync, but it cannot be relied on alone, so the
  outbox also drains on open, visibility change and `online`.
- IndexedDB is evicted under storage pressure unless `navigator.storage.persist()` is granted, and
  Chrome grants that mostly to installed apps. So installing is the durability mechanism, which
  refines `05-field.md` §0.7's "no install required".
- A Play Store listing stays possible later as a Trusted Web Activity (Bubblewrap), with no rewrite.
- Capacitor is the fallback if background photo upload proves unreliable on real phones.

**Not yet done:**
- step 0, reconciling `05-field.md` (specified 2026-08-13) against everything since: demos per
  circuit, kept fixtures, tasks/schedule, inspections, inventory scanning, meters, correctable dates;
- the six open questions in §9 of the plan.

This Mac has no Java runtime and no Android SDK. They are needed only for the optional Play Store
package.

**Same day — step 1 and step 2's read path built** (full detail in the plan's §11).
- `/field` is its own surface: a manifest linked from its layout only, `next/og` PNG icons, and a
  hand-written service worker scoped to `/field`. The worker runs network-first for pages, keeps the
  last copy for no signal, never keeps a sign-in redirect, shows an offline page for a page never
  opened, and clears the kept pages on sign-out.
- Access is `manage_survey`, from the row (plan §9 Q2, answered provisionally), and a refusal is
  logged `field.access_refused`.
- Screens: Today, My work, Scan and More.
  - Today reads the person's own schedule in India's wall-clock date (`src/lib/field-today.ts`).
  - My work uses a loader now shared with the back office's Field work page
    (`src/lib/field-work.ts`).
  - Scan reuses the existing scanner.
  - More shows install status, whether saved data is protected (`storage.persist()` asked for on a
    tap), and whether the offline copy is active.
- `scheduleEventHref()` is shared by Tasks and Today.
- Verified 32/32 against a production build at Pixel 7 size, including network-off behaviour and
  both refusals. 1,178 unit tests; `tsc`/`lint`/`build` clean. No schema change.
- Next is step 3, the outbox.

**Same day — steps 3 and 4: the outbox, and the monthly inspection with no signal** (plan §12).
- Work is saved to IndexedDB first and sent by the service worker, the one sender, which also runs
  from Background Sync. Items go strictly in order.
- Each item carries a device UUID. **`FieldSyncReceipt`** (migration `20260929120000`, additive) is
  written in the same transaction as the work, so a retry never files twice.
- Replies:
  - 401 means sign in again, with no strike;
  - a refusal is a strike, and three strikes block the queue loudly, naming the office's reason,
    with Try again or Discard;
  - anything else is retried on a 15 s → 5 min backoff.
- Sign-out is refused while anything is waiting, and otherwise wipes the phone.
- The inspection files through `fileInspection`, which runs inspection.ts's own refusals.
- **A real bug fixed for the back office too:** visit times are stored wall-clock but were checked
  against the UTC instant, so a correctly typed time was refused as "in the future" for 5½ hours
  every day. `inspectionNow()` is India's wall clock, and both paths use it.
- **Found by the e2e:** the service-worker CSP from Next's guide blocked the worker's photo uploads
  to S3. `connect-src` now allows the bucket.
- Verified 27/27 offline→online (asserted on rows and log lines), plus step 1's 32/32 and
  1,186 unit tests. `tsc`/`lint`/`build` clean.

**Same day — step 5: stock scanning with no signal** (plan §13).
- The per-unit move rules moved into `src/lib/inventory-move.ts`, shared by the back office's
  `moveUnits` and the phone's queued `stock.move`. The back office's move is now one transaction;
  before, each unit had its own, so a crash could leave a move half-applied.
- The scanner (`ScanClient`) takes `lookup` and `recordMove` hooks. The back office is unchanged.
  On the phone, codes scanned with no signal are marked "Checked when sent", and the move is queued.
- A partly refused move still moves the rest. The worker keeps what the office said in a new `sent`
  store (IndexedDB v2), and More → Recently sent names every refused code with its reason.
- **Warm-up defect, found by repeated runs:** a page could be kept without its scripts and open
  offline as "This page couldn't load". Pages are now kept only after every `/_next/static` asset
  they name is stored.
- Verified 17/17 (scan, with a stock fixture) and 27/27 ×3 (inspection), plus 32/32 (step 1).

**Same day — step 6: a demo's on-site steps with no signal** (plan §14).
- `/field/demo/[demoId]` records the meter install with its load test (worked out on the phone)
  and the light replacement per fixture line, both queued; the replacement opens off a meter saved
  on the phone, and the queue sends them in order. My work links a replacement job there, and the
  person's own job pages join the warm-up.
- The two steps moved into `src/lib/demo-step-core.ts`, called by both the back office's actions
  and the sync route, so the phone is refused for exactly what the desk is. Receipts for these
  kinds are written after the work (the cores run their own transactions); a race is answered as a
  replay, and both steps set values.
- An out-of-tolerance load test is saved, not refused: the reply carries the warning and More shows
  "Saved — check this".
- Readings and the demo periods stay in the back office (a desk review of figures a benchmark rests
  on) — recorded as a scope call for step 0 to confirm.
- Fixed in the worker: a warm-up in flight at sign-out could re-cache a page after the cache was
  emptied. A generation counter now stops it.
- Verified 21/21 offline→online on a disposable demo (rows, receipts, replay, a server refusal),
  plus shell 32/32, inspection 27/27, scan 17/17; 1,191 unit tests.

**Same day — step 7: installation days, blockers and the certificate with no signal** (plan §15).
- `/field/installation/[pipelineId]` records a day (counts, skipped with reason, up to 12 photos,
  the work date), raises a blocker, and — for the operations lead only — saves the completion
  certificate; all queued. The office's four acts moved into `src/lib/installation-core.ts`, shared
  by its Server Actions and the sync route. Added on both: a certificate cannot be dated in the
  future.
- Photos go up before the day, one at a time with progress saved; keys are deterministic per
  planned day and number, and the route accepts only keys it issued for that day.
- A retry after a lost reply is recognised as the account's own earlier success rather than
  refused as "already submitted/signed"; the blocker commits with its receipt.
- My work (and the back office's Field work) now shows an installation to the crew assigned its
  days, not only to the surveyor.
- Verified 26/26 offline→online (rows, bucket objects, replays, a forged key, a 403, the
  certificate refused until ready then applied on its own retry), the office path 4/4, and every
  earlier field suite; 1,195 unit tests. Test photos remain under
  `Documents/Print_Back_Co/2026-09/Installation/` (PutObject-only credentials).

**Same day — step 8: the site survey on the phone** (plan §16–16e). The user chose:
- **Scope: "the full spec shell."** All four sections: profile and access, the lighting inventory,
  circuit selection, and the pump room with its logbook. Each section has its own state; the survey
  is submitted, and after that it is locked.
- **Double counting: "area claims."**

**What was built:**
- **Migration** `20260929140000_survey_shell` (additive):
  - `SiteSurvey.status` (draft → submitted), with the profile fields;
  - `SurveySection`, `SurveyPhoto`, `SurveyTypeOutcome`, `PumpRoomAudit` and `PumpRoomUnit`;
  - on inventory rows, who counted them and a soft void;
  - `Circuit.typicalityNote`;
  - `SocietyMember.primaryContact`, one per society;
  - two new positions: security in charge and electrician.
- **The lock** (`refuseSurveyWrite`) covers the phone and the office. A draft is open. After
  submission the field team is read-only except in a section the office has queried, which
  reopens that section only. Operations can still write. A survey filled in at the desk is never
  submitted, so it never locks.
- **The committee** is written into the society's member register, under the register's rules.
- **Location:** the surveyed location is copied to the society when the society has none.
- **Submission** is refused while an area is contested or while a teammate's phone still holds
  unsent work. It names the teammate.
- **Area claims.** Two phones' counts of one area are both kept and marked contested, left out of
  the total, and never summed or merged. They are settled by choosing one count with a reason; the
  other rows are voided. Every read of the inventory elsewhere now skips voided rows.
- **Circuits.** The office's candidate rules moved into `circuit-candidate-core.ts`, shared by the
  office and the phone. The phone also requires a typicality answer and a panel photo, and a light
  type can be marked as having no eligible circuit. The represented count is derived, never
  typed: the type's total less the demo's own lights.
- **The pump room.** Its structure generates a list of units, each with its own photo. The logbook
  pages are tagged with the month they cover, which the surveyor picks.
- **Survey photos** are filed at `Documents/{Society}/{YYYY-MM}/Surveys/…`, with keys issued per
  subject.
- **The office's review.** The office's survey page shows everything above. Operations can query
  a section, which is refused on the server without the permission and logged.

**Two defects found by running two phones at once, fixed:**
- two first writes to a section at the same moment failed on the unique key (a 500, then a
  minute's backoff); inserts now skip rows already present, and the survey's visit has a
  deterministic id;
- a worker request could hang as the signal dropped and hold the whole queue; requests now time
  out (worker v9).

**Verified** 27/27, 17/17, 20/20, 19/19 and 16/16 across the five survey slices. All earlier field
suites pass, 1,215 unit tests pass, and `tsc`/`lint`/`build` are clean. Test photos remain in the
bucket under `Documents/Print_Back_Co/…/Surveys/` (the credentials are PutObject-only, so they
cannot be deleted).

**Same day — step 0, done last: the blueprint reconciled with what was built** (plan §17).
`05-field.md` opens with a dated amendment: the v1 screens as built, the gate pass, commissioning
monitor and benchmark result left to the back office, and each departure from the spec's surface
rules (no autosave on blur, pages kept rather than per-visit data downloads, no 7-day purge, no
superseded revisions, the inventory row as the area claim, installing as the storage guarantee,
no per-visit scoping of links). Thirteen screens carry a `scope_note` in `docs/backlog.yaml`;
validator unchanged. §9's open questions are distribution, push, retention and session length.

**Same day — the §9 answers, push notifications and clearing old work** (plan §17–18). The user:
Add to Home screen (no Play Store), push for new assignments and meter alerts, clear synced work
after 7 days, the same session as the back office.
- **Clearing:** the worker stamps kept pages and, after each warm-up, removes pages no longer in the
  person's work that were kept over 7 days ago, and old "recently sent" notes. Unsent work is never
  touched. Worker v10.
- **Push:** `web-push` (Next's PWA guide), VAPID keys per environment in `.env.local`,
  `PushSubscription` (migration `20260929160000`, additive), `/api/field/push`, More →
  Notifications. Sent on survey, replacement, installation-day and task assignment, and on a meter
  alert to its owner; never for self-assignment. Best effort, 10 s timeout per phone (a push
  endpoint that never answered hung the worker's caller in the e2e), gone subscriptions removed.
- Verified: push 13/13 against a local HTTPS stand-in (signed, encrypted, 410 cleanup, meter alert
  once, shown on the phone), retention 8/8, earlier field suites unchanged, 1,224 unit tests.
- **Stage needs** its own VAPID keys added to `.env.local` before notifications can be turned on.

## Zoho Invoice feeds Invoice intake (2026-09-30) — user-asked

Invoices raised in Zoho Invoice are fetched into Invoice intake, with their PDFs. Each arrives with its figures already filled from Zoho's own record, so there is no upload and no document read. Design and decisions are in `docs/engineering/20-zoho-invoice.md`.

**The user's choices:**
- Zoho **Invoice** (not Books), on India's data centre (organisation `60070829320`);
- feed intake, rather than only listing the invoices;
- a **Fetch from Zoho** button plus an automatic fetch every 6 hours.

**How it works:**
- **Client.** `src/lib/zoho-invoice.ts` is read only by construction, with READ scopes only. It connects through a Self Client: the one-time grant code is exchanged for a refresh token. Calls are paced 700 ms apart, and a 429 waits once and retries.
- **Mapping.** `src/lib/zoho-invoice-map.ts` (pure, 10 cases) turns Zoho's record into the same `ExtractedInvoice` a PDF read produces. Each figure's source names the Zoho field. The month comes from a custom field, then the reference, notes and lines, never the invoice date. Zoho's payment status is proposed, and the operator confirms it.
- **Shared step.** `storeExtraction` was split out of `runIntakeExtraction`, so both ways in propose the same review.
- **Sync.** `src/lib/zoho-invoice-sync.ts`:
  - skips drafts and voids, and numbers already on record;
  - links a PDF-uploaded row that has the same number, and fills it if it was never read;
  - flags an invoice changed in Zoho after fetching, without applying the change.
- **Fetch limits.** The button fetches up to 25 invoices, the job up to 100 per pass (`zoho_invoice_sync`).
- **Refetch.** "Fetch again from Zoho" on the review page replaces the review, after a confirmation.
- **Settings.** Settings → Zoho Invoice is operations only and works as save-and-test. The secret and refresh token are write-only.

Migration `20260930090000_zoho_invoice` is additive: `zoho_invoice_config`, three columns on `invoice_intakes`, and one job type.

**Verified** 21/21 in a browser against a local Zoho stand-in (`ZOHO_BASE_OVERRIDE`, test-only):
- a wrong secret and a spent code are refused in words, with nothing saved;
- a non-operations save is refused by the server, with the team changed behind the open form, and logged;
- the secret and refresh token never reach the page;
- of five invoices, the draft and the void stay in Zoho;
- a sent invoice arrives read (society, month, total, unpaid, PDF stored), and a paid one proposes paid on its payment date;
- a PDF-uploaded row with the same number is filled on its own row;
- a second pass fetches nothing;
- a change in Zoho is flagged, not applied, and "Fetch again" takes Zoho's current figures.

1,239 unit tests; `tsc`, `lint` and `build` clean.

**Not yet run against the real account:** it needs the Self Client's id, secret and a fresh grant code. The verification left a few small test PDFs under `Invoices/_intake/` (PutObject-only credentials).

## Help from the field app: report, AI triage, team help desk (2026-09-30) — user-asked

A **Help** button on every field-app screen lets the in-house team ask how to do something, report something not working, or tell the office something on site is stopping their work. Design and decisions are in `docs/engineering/21-field-help.md`.

**The user's choices:**
- field (phone) app only;
- Gemini on the current key, with Claude possible later;
- a site blocker goes to whoever assigned the task, plus operations;
- bugs stay in the app only (the GitHub repo is public and third-party);
- bugs go to admins with a new **"Receives bug reports"** switch;
- voice is dictation on Android and a recorded voice note on iPhone, which Gemini transcribes.

**How it works:**
- **Screenshot.** Tapping Help first renders the app screen to an image with `modern-screenshot` (MIT, about 190 KB; chosen over html2canvas, which is 3.4 MB and handles modern CSS poorly). The capture is cropped to the viewport and excludes the Help UI. Only the app is captured.
- **The report.** It holds what's wrong (typed or dictated), a voice note, up to 4 camera photos, an optional one of the person's own tasks, and the page's recent errors.
- **Sending.** The report is saved on the phone as the outbox kind `help.report`, so a report from a basement with no signal still arrives. Attachments go first to the private `Help/{itemId}/` prefix and are served by signed links.
- **AI triage.** The sync route runs `runHelpTriage` after its reply (next/server `after`), and the worker's `help_triage_sweep` retries every 10 minutes.
  - Gemini is sent the field-app guide (`src/lib/help-guide.ts`), the screenshot, photos and audio. It returns a category, a title, a reply to the person and a transcript.
  - `routeHelp` (pure) decides who is told, from the category — never the model. The reporter is never notified of their own report.
  - When Gemini cannot read a report, it goes to operations unread rather than being lost.
  - The AI never changes data.
- **Phone screens:** More → My help requests, with the chat. A reply reopens an answered question.
- **Back office:** `/admin/help` "Team help desk", with the screenshot, photos, voice note, errors, the task and the chat. Reply, change the category (re-routed by the same rule), take it up, or resolve (a note is required). Acting is for operations, bug receivers and recipients.
- **Notifications.** Open reports are on the bell. Pushes go to recipients and to the reporter.

Migration `20260930120000_field_help` is additive.

**Verified** 20/20 against the dev database with real Gemini readings, on a phone-sized browser:
- the screenshot is taken;
- both reports reached the office through the phone's queue;
- "Save does nothing" was read as a bug and sent to the bug receiver only;
- the basement leakage, with a photo and a task, was read as a blocker and sent to the task's assigner and operations;
- the AI's reply is in the chat;
- the reporter's reply arrived;
- the office saw the screenshot via a signed link, replied, and resolving without a note was refused;
- a responder moved off operations behind the open page was refused by the server and logged;
- open reports are on the bell.

1,260 unit tests (15 new); `tsc` and `lint` clean.

**Not tested in a real browser:** dictation and voice recording, which need a real phone's microphone.

**Found while testing:** the S3 bucket's CORS rule allows uploads only from `localhost:3005` and stage, so the field app's photo uploads fail from any other local port.

## Pump room: savings against the before-FirsThing baseline, every day since the automation (2026-11-13) — user-specified from RG's own report

**The ask**, from RG Residency's *Water Pump Energy Savings Report* (30 Jul 2026): show the kWh per
kilolitre BEFORE the automation against now; from the difference, what the society saves in
electricity and money per day, month and overall, at the society's own unit price; the overall ₹
on the dashboard, everything else on the pump-room page. Then, the same day: the pump runs every
day, so every day since the installation must be shown whether its reading arrived or not — a day
with no data carries the average of the days read so far, marked as such, and the real figure
replaces it when the reading lands. Designed first on a canvas (four boards, drawn with the
report's figures and RG's live November days), then built.

**The baseline is a versioned record, never a typed figure.** `EmsPumpBaseline` (migration
`20261113060000`, additive) holds the period, its kWh and KL totals and the kWh/KL DERIVED from
them at record time (17,270 ÷ 21,868 = 0.7897 for RG — the report prints 0.79), the day savings
count from (the report's post-optimisation start, 24 Jun 2026), and the filed document it came
from. A correction supersedes the row with a reason and writes a new one (ADR-005); the live one
is the row with `supersededAt` null. Recording it is the operations-lead act (both
`manage_pipeline` and `manage_survey`) — it decides what a society is told it saved — not the
society-management permission that assigns a room. `refuseBaseline` refuses a start inside or
before the period, a future start, zero water, and a ratio no pump produces (> 5 kWh/KL).

**The rules live in `src/lib/pump-savings.ts`, pure, 17 cases**, read by one loader
(`pump-savings-loader.ts`) that the admin page, the portal page and the dashboard card all use:
- a day's saving = baseline × that day's KL − that day's kWh ("what the old pump would have drawn
  for today's water, less what it drew"); no projection, no 30-day month — only days count;
- `fillEveryDay` gives EVERY calendar day from `savingsFrom` to India's wall-clock yesterday a
  row; a day with no reading is ESTIMATED from the read-day average (kWh and KL averaged
  separately, so a day whose water register went backwards still contributes its electricity);
  a half-read day keeps its real figure and fills only the missing one. **Nothing is stored for an
  estimated day** — it is computed from the gaps at read time, so when the reading lands the gap
  closes and there is no stale estimate to clean up. With nothing read yet it returns [] rather
  than a page of invented days;
- ₹ = kWh × `Society.electricityUnitRate`; without a tariff the kWh shows and the ₹ is stated
  as missing, never assumed (RG's tariff is not yet on record on any environment);
- "Now" (the figure compared against the baseline) is total kWh ÷ total KL over the READ days in
  the last 30 — never the mean of ratios, never an estimate, which is the average by construction.

**Report days.** `EmsPumpReading` gained `origin` (`ems_email` | `report`) and
`sourceDocumentId`, with `lastKwh`/`lastTs` made nullable: the report's own daily table (RG's
15 post-optimisation days) can be pasted in one line per day (`parseReportDays`: a named month
or ISO; a numeric date with no month word is refused as ambiguous, and a bad line refuses the whole
paste by line number rather than silently dropping a day that would then read as estimated). A day
the meter has already reported is never overwritten by a typed figure, and the ingest's prior-day
lookup now filters `origin: ems_email`, since a report day carries no registers to difference.

**Screens.** Admin pump-room page: a "Before-FirsThing baseline" card (the form derives the
kWh/KL and will not let it be typed; source document picked from the society's filed documents)
and the shared `PumpSavingsPanel`: before/now bars on one scale with the −N% headline; Saved
tiles (yesterday · this month · since we started, each naming its estimated days); an amber
"N of M days are estimated" note; the day-by-day table newest first, the current month open and
earlier months behind `<details>`, estimated rows muted with an `est.` mark, a "would have
used at 0.79" column so a committee can check the arithmetic. Portal `/portal/pump-room` shows
the identical panel; the dashboard gets ONE card — "Pump room · saved with FirsThing", the overall
₹, 0.79 → 0.56, and the estimated-day count — linking to the page.

**Verified 27/27 in a browser** (system Chrome — the Playwright cache was gone) against a
disposable RG fixture on dev: a start inside the period refused with nothing written; the row
lands at 0.7897 from 24 Jun; 0.79 vs 0.56, −29%; every day since 24 Jun present (142) with 134
estimated, falling to 119 once the 15 report days are pasted; a bad line refuses the paste; without
a tariff the tiles are kWh-only; with ₹7 recorded the overall reads **₹1,84,999, matching an
independent SQL of the same rule to the rupee** (two earlier failures were the check's own
rounding — the baseline rounded to 0.7897, then kWh rounded before × 7 — not the page's); the
dashboard card and the portal page carry the same figures at 390px with no overflow; another
society sees no card; `manage_pipeline` revoked behind the open form → refused by the server,
nothing written, `pump_room.baseline_refused` logged. Fixture removed by its own id, RG's tariff
restored to null. 1,589 unit tests, `tsc`/`lint` clean.

**Stated, not hidden**: with 119 of 142 days estimated, RG's overall figure is ~84% average — the
rule the user asked for, and every surface says how many days are estimated. The 9 Jul – 1 Nov
gap is where almost all of them sit; the vendor re-sending those reports would read them in and
the estimates would vanish. Not yet deployed; RG's baseline and report days are entered on
production through the admin form once it is.

## Pump room: missing days are spread from the meter's total, and RG's baseline is live (2026-11-18) — user-caught, user-specified

**Reported**: RG's 17 Nov read 3,440 kWh / 6,166 KL. No reports reached the mailbox from the evening of
10 Nov to the morning of 18 Nov (the hourly sweep ran all 206 times and picks each report up within
~20 minutes, so the gap is upstream — the vendor or the forwarding), and the ingest differenced 17 Nov
against the last register on record, 10 Nov's: seven days on one.

**The user's rule, built as stated**: a day is differenced against the day BEFORE it; with no report
that day it takes its own sheet's opening-to-closing span, and the meter's rise across the missing days
(last report's closing → the next report's opening) is divided equally between them, each stored as its
own day with origin `distributed` and marked **spread** — so the totals equal the meter and no day is
blank. `src/lib/pump-gap.ts` (pure, `spreadGap`); `EmsPumpReading.openingKwh/openingTotalFlow` now
stored (migration `20261118090000`). A late report replaces its spread figure and the rest of the gap is
re-spread on both sides; a register that went backwards spreads nothing; days typed in from a report are
never overwritten. Driven end to end on dev through the real ingest and S3 (14/14): a fresh gap, a late
day splitting it, a late day closing it — 11–17 Nov totalled the meter's figure at every step.
`scripts/fix-pump-gap-days.ts` re-applied production's one affected day: 17 Nov → 493 kWh / 902 KL,
11–16 Nov 491.2 kWh / 877.3 KL each, still 3,440 / 6,166 in total. Also fixed: the day tables' header
cells carried `.lbl` (`display: block`), which stacked them on desktop.

**RG's baseline was never on production** — the 13 Nov verification recorded it on dev only, and the
post-deploy setup never ran. Recorded now, at the user's go: 12 May – 2 Jun 2026, 17,270 kWh / 21,868 KL
(0.7897 kWh/KL), savings from 24 Jun, source = the filed report; the report's 15 post days stored as
`report` days. RG's tariff was already on record at ₹7.24/kWh (not the report's ₹7) and was left as it
is. Live view read back on production: now 0.56 kWh/KL over 16 days; 147 days since 24 Jun, 116 of them
estimated (mostly 9 Jul – 1 Nov, before the EMS feed began).

## The inspection report is a PDF, and the signed copy comes after it (2026-11-18) — user-asked

**The ask**: once an inspector submits an inspection, a PDF report is generated automatically and can
be downloaded and signed from the customer portal and the admin panel; the inspector can download it
from the submit success page; the upload comes after the download. Two answers: a real PDF file, and
signing is print, sign on paper, upload a photo or scan — by the inspector or by the society.

**Research Gate — the decision**: `pdf-lib@1.17.1` (MIT, pure JS, no native or headless browser),
generating on demand from the filed record at `GET /api/inspections/[id]/pdf`. Nothing is stored, so
the PDF can never disagree with the inspection after an edit, and no orphan objects land in a bucket
this app cannot delete from. `src/lib/inspection-pdf.ts` is the pure builder: letterhead with the FT
mark drawn as vectors, visit details, the three summary figures, the findings table (paginated,
header repeated), notes, and two signature blocks (inspector; society representative with a stamp
box), footer with the company line and page numbers. The standard Helvetica faces carry WinAnsi only,
so every string passes through `safe()` (₹ → Rs., anything else undrawable → ?). The route sits under
`/api`, outside proxy.ts, so it gates itself: any active admin, or a portal member of THAT society
with the documents grant (INV-05); only a finished, unvoided inspection has a report.

**The photo moved out of filing.** Neither the back office's close-out nor the phone's form asks for
the signed-checklist photo any more. After the back office saves a visit it lands on the
inspection's page with an ok ribbon and a "Report" card (`InspectionReportSteps`, shared with the
portal): 1 Download PDF, 2 Upload the signed copy — offered only after the download or "next", a
photo or a PDF scan. The phone shows the same two steps in place of the form (not a new page, which
might not open with no signal): the download appears once the office has the inspection (polled
through `GET /api/field/inspection-receipt`, the sender's own receipt only), and the photo is queued
as the existing `inspection.photo` outbox item, so it works offline. The society's portal page
(`/portal/inspection/[id]`) replaced its print button with the same card, uploading through its own
actions scoped by the viewer's society and documents grant. All paths store into the one
`Inspection.evidencePhotoKey`, accepting only a key presigned for that inspection; every refusal is
logged as `inspection.signed_copy_refused`.

**Verified on dev** (system Chrome, rows and log lines asserted): admin 13/13 — no photo while
filing, ribbon and steps after save, upload offered only after the download, a real PDF downloaded,
the photo stored under the inspection's key; manage_survey revoked behind the open form → refused by
the server, logged, key unchanged; signed out and another society's member both get 404; the society
downloaded it and replaced the photo with a PDF scan; fits 390px. Field 7/7 at Pixel 7 size — saved,
download appeared once synced, the photo reached the office through the queue. 7 new unit cases;
1,607 total, `tsc`/`lint` clean. Fixtures removed by id. Not deployed.

## The monthly close desk: report → bill → email, per society (2026-11-18) — user-specified, designed first

**The ask**: one screen to close each society's month — open a society, review and publish its
savings report, fetch/process/release its Zoho bill, then email both to the customer as
attachments with a generic template editable from the back office; the list shows each society's
state. Designed on a canvas first (https://claude.ai/artifact/C4E8yzV7ggXicc21PxT7xy, six screens),
then built: **Billing → Monthly close** (`/admin/billing/close`).

**One door to existing decisions, not new ones.** Publishing goes through each circuit's own
`publishSavingsReport` (frozen, versioned snapshots — a society with two circuits publishes both in
one click); the fetch calls the same `runZohoSync` the intake's button does; checking the invoice
is the existing intake review and releasing is the existing accountant release on the calculation
page — the desk links to them and reads their state back. `src/lib/monthly-close.ts` (pure) owns
the states and order: report `none|draft|partial|published`, bill
`not_fetched|to_review|awaiting_release|released`, next step report → bill → email → done; the email
opens only when the bill is released and no report is left unpublished. `monthly-close-loader.ts`
is the one read for the list and the society page (a circuit "has a report" when it holds a
monitoring day in the month on or after its monitoring start — the circuit report page's own rule).
The default month is the one just ended, in India's time.

**The email.** Recipients are only current members of the society's own register with an email
(re-checked server-side — a typed address is refused). Attachments: the savings report as a PDF
built with pdf-lib from the PUBLISHED snapshots (`savings-report-pdf.ts`, one page per circuit, so
the attachment matches the portal exactly; it states the agreed and the month's saving without a
met/not-met verdict, since tolerance is the billing run's judgment), and the Zoho invoice PDF read
from S3. Sent through SES (`sendEmail` gained attachments) and recorded in `MonthlyCloseEmail` (who,
when, to whom, what was attached) — "emailed" on the list is that row. The template is
`MessageTemplate` key `monthly_close`, edited at **Settings → Monthly email** with fill-in words
(`{society}`, `{month}`, `{savings_pct}`, `{saved_rupees}`, `{saved_kwh}`, `{invoice_no}`,
`{invoice_total}`, `{due_date}`); an unknown word is refused on save, a missing value reads "—".
The savings figures come from the published month (`publishedMonthsFor`), the same source as the
portal. Publishing needs pipeline authority; fetching, sending and the template need the
operations lead; releasing stays the accountant's. The shared PDF letterhead moved into
`src/lib/pdf-kit.ts` (the inspection report uses it too). Migration
`20261118120000_monthly_close` is additive (two tables).

**Verified on dev** (system Chrome, rows asserted), 23/24 on a fixture society — the one miss was
the check reading a page mid-navigation, re-confirmed rendered: the list's states, filter and
search; email locked until both are final; the report published (one snapshot); the fetch answered
"Zoho is not connected" in words; a submitted invoice read as awaiting release; the accountant's
release reflected back; the email page filled the template with the society, month and invoice,
listed both attachments and the two register members; an unknown template word refused before save;
a saved template used on the next email; no sideways scroll at 390px. Both attachments were built
for real (the report PDF rendered and checked; the invoice read back from S3). **Not exercised: the
actual SES send** — this machine has no `SES_FROM_EMAIL`, so the screen correctly refuses; the first
real send happens on stage. Note: releasing a bill still sends the existing "invoice is ready" link
email too, so a society gets that plus the close email. Fixtures removed by id. Not deployed.

## Email leaves only from production; a filed report hides only its own month (2026-11-18) — user's rule, user-caught

**The rule, verbatim: "Never send mail to customer from staging, in fact anywhere other than
production."** Every email in the app goes through `sendEmail` (`src/lib/ses.ts`), so the guard is
there: nothing is sent unless the server says `APP_ENV=production`. Stage, dev and any copy default
to not sending, whatever SES settings they carry; a suppressed send logs
`email.suppressed_non_production`. `emailBlockedReason()` gives the screens the words (the monthly
close email step, Settings → Email's test send and its banner). **When production for this build is
stood up, set `APP_ENV=production` in its `.env.local`** — and only there.

**Published savings reports were hidden from the portal.** The 2026-10-17 rule — a hand-filed savings
report suppresses the system's generated ones on the portal — applied to the whole society, so one
filed July report hid every month published after it (French Apartment's published October never
reached its Documents tab; the same for every society with a filed report). It now applies per
month: a filed report replaces the published one for ITS month only (`society-documents.ts`). The
demo-report suppression on the dashboard and Documents is unchanged.

## Customer visits: logged by the relationship manager, counted once someone else approves (2026-11-18) — user-specified, designed first

**The ask**: a relationship manager visits every society at least monthly and logs each visit with
its agenda; someone in the back office approves it, and only then does it count; there can be many
visits for many reasons, but one feedback & upselling visit is required each month; the founders'
page summarises the month. Designed on a canvas first
(https://claude.ai/artifact/HwxPyi4MWChd64voc7CFqw), built with the defaults the user accepted:
a new `approve_visits` permission and never one's own visit; only an APPROVED `feedback_upsell`
visit meets the month; the phone's location is recorded; a society is late in the month's last 7
days.

**Model** (migration `20261118140000_customer_visits`, additive): `CustomerVisit` — society, visit
time (wall clock), period, purpose (`feedback_upsell | complaint_followup | payment_followup |
committee_meeting | other`), agenda, outcome, who was met, rating 1–5 and service interests
(feedback visits only), follow-ups, up to 4 photos (public `Documents/{society}/{YYYY-MM}/Visits/`),
location with distance from the society's recorded coordinates, status `pending | approved |
sent_back`, reviewer and note, soft withdrawal with a reason. Rules in `src/lib/customer-visits.ts`
(pure, tested): `monthVisitState`, `isVisitLate`, `refuseVisit`, `refuseReview`, distance and its
words (within 300 m = "at the society"). One loader (`customer-visits-loader.ts`) feeds the board and
the founders' page; the societies owed a visit are the billing ones.

**Screens**: Societies → **Customer visits** (`/admin/visits`): the month per society with its
feedback-visit state, other visits, last visit, filters and counts. **Log a visit**
(`/admin/visits/new`) is phone-first and asks for the location when saving (refusing it still
saves, and the visit says so). The visit page approves or sends back with a required reason (only
someone else holding the permission); the manager corrects a sent-back visit and it returns for
approval; approval is a compare-and-set so two approvers cannot both decide. **Visit approvals**
(`/admin/visits/approvals`) approves several at once; one's own are shown but not selectable. The
founders' page gains a Customer visits card and two "not on time" rows: no approved feedback visit
in the last 7 days, and a visit waiting over 2 days for approval.

**Verified on dev** (system Chrome, two accounts, rows asserted), 13/13: logged at phone width with
location (59 m, "At the society"); the manager offered no approval and refused the approvals page;
bulk approval counted; send-back stored its reason, the manager corrected and it went back to
pending; the approver's own visit (made so behind the open page) refused by the server; the board
and the founders' card read the month. Fixtures removed. 1,623 unit tests, `tsc`/`lint` clean.

## EPT tank monitors beside the Smart Life sensors (2026-12-30) — user-asked, researched first

**The ask**: integrate a new tank monitor (EPT, "API Interface Usage Guide") for new installations; the
Smart Life (Tuya) sensors already installed stay as they are, so **both vendors are live side by side**
(the user's rule). Research: `docs/research/reports/Tank monitor device integration.md`. The user
confirmed EPT's own app does everything else (registering a monitor, setting its tank's size); the API
is for monitoring only.

**What the API is**: a vendor cloud at `https://api.sensor.fd1905.com`, every call a POST.
`POST /auth/token?appKey&secret` returns `{accessToken, expireTime}` (a 7-day JWT, epoch ms — and **no
`result` field**, unlike every other reply; the first cut read that as a refusal). Other calls carry the
raw token in `Access-Token` and answer `{result: 1|0, …}`, so success is `result`, not the HTTP status.
`POST /liquid/get {mac, distanceUnit:"m"}` returns online, heartbeatTime (+ undocumented
heartbeatTimeUtc), sleep, ratio (level %), capacity/totalCapacity (litres), pump. No device list, no
history, no push, no local API: TestMonitor (`3c:8a:1f:68:62:70`) answered nothing on the LAN and is
known to the cloud but has never reported. The guide prints a working key pair — treat it as exposed
and ask EPT for keys issued to FirsThing.

**Built** (migration `20261230090000_ept_tank_monitor`, additive apart from one rename):
- `TankProvider` enum (`tuya | ept`) on `tank_api_config` and `water_tanks`; `water_tanks.tuya_device_id`
  renamed `device_id`, unique on `(provider, device_id)`; `last_volume_litres`, `total_volume_litres`,
  `last_sleeping`. For an EPT account, `accessId`/`accessSecret` hold the appKey and secret.
- `src/lib/ept.ts` — read-only by construction (token + `/liquid/get` only; `tests/ept-reading.test.ts`
  fails if a register or control path appears in the file — `/liquid/control` can switch a pump, INV-08).
  Token cached per appKey, refreshed once on a 401. `src/lib/ept-reading.ts` is the pure mapping:
  `normaliseMac` (the cloud 404s a MAC with colons), heartbeat read as UTC, a null `ratio` is "no level
  yet", never 0.
- The `tank_level_sample` job reads EPT accounts after the Tuya ones, one account failing recorded on
  its own row; the admin tank page and the portal read each tank from its own vendor. Readings, alerts,
  pushes and dashboards were untouched — they read the cached columns. The Tuya resolvers now return
  Tuya accounts only, so an EPT row can never be used as Tuya credentials.
- Settings → Water tank API: "Add an EPT tank monitor account" (offered even with no account), the
  account tested before it is saved, and **Monitors on this account**: add by the label's MAC + a name
  (one read must succeed — an unknown MAC is refused "EPT does not know this monitor"), remove only a
  monitor with no history or society. Operations only, refusals logged `tank.ept_add_refused`. The tank
  page shows the MAC and the water in litres.

**Verified on dev against EPT's real cloud** (browser, 10/10 plus the server refusal): a wrong secret
refused with nothing saved; the account saved; a non-MAC and an unknown MAC refused; TestMonitor added
as `3c8a1f686270`; a duplicate refused; the tank page and list open; the job's sync read it (1 monitor,
not yet reporting); operations rights removed behind the open form → refused by the server, nothing
written, logged; the society portal at 390px lists it. Test rows removed by id afterwards.

## Current Phase (archived application — history)

Backend migration Phases 2 and 3 are now **runtime-verified**, not just code-complete (2026-08-05 — Postgres container recreated, migrated, seeded, and actually driven end-to-end in a browser; see Validation History). Phase 1 (local Postgres + Prisma + NextAuth v5 + `proxy.ts` route protection) remains stood up. The rest of the app (11 files: `inspection/*`, `inspection-reports/*`, `energy-chart.tsx`, `FileUploader.tsx`) is still Supabase-backed — see Next Actions for Phases 4-7.

In parallel, the design-system rollout (5-theme tokens + new app shell, previously covering only the 4 customer pages) is now applied to **all 7 admin screens**: the Portfolio dashboard (rebuilt against the hi-fi design, wired to real data) plus a visual reskin of the other 6 (`societies`, `tanks`, `energy`, `invoices`, `reports`, `inspection-reports`) — see Architecture Decisions for why the reskin deliberately did **not** chase the prototype's actual information architecture for 5 of those 6.

## Current Repository State

- New app shell (`src/components/shell/*`) replaces 3 duplicated sidebars with one role-aware `AppShell`/`Sidebar`/`Header`, backed by a 5-theme CSS custom-property design system in `globals.css`.
- Auth is now NextAuth v5 (Credentials provider, JWT sessions) backed by a local Docker Postgres via Prisma — see `src/lib/auth.ts`, `src/lib/db.ts`, `prisma/schema.prisma`. `src/proxy.ts` enforces role-based route protection server-side (previously 100% client-side).
- 5 seeded local accounts (`admin@firsthing.local`, `customer@firsthing.local`, `inspector@firsthing.local`, `socmgr@firsthing.local`, password `password123` for all; plus a personal admin login `yogesh@firsthing.earth` / `Test@12345`) — see `prisma/seed.ts`.
- **Phase 2 done (2026-08-05)**: `(customer)/profile`, `invoices`, `reports` are now async Server Components calling `db` directly, scoped by `session.user.societyId` (no more `supabase.auth.getUser()`). `(customer)/water-tanks` is now a Server Component (initial render) + `water-tanks-client.tsx` (search/poll UI) + `GET /api/tanks` Route Handler for its existing 30s poll — shared query logic lives in `src/lib/tanks.ts`. Along the way: `water-tanks` picked up a real `societyId` scoping filter it was missing entirely before (used to fetch every society's tanks), and tank readings are now explicitly ordered `receivedAt desc, take 1` instead of relying on unordered array position for "latest." `(customer)/page.tsx` is now a real page (society summary + quick-glance counts linking to invoices/reports/water-tanks/profile) — deliberately a lighter interim dashboard, not the pre-redesign app's full energy-stats+chart+device-list version, since that depends on `energy-chart.tsx` (still Phase 6). `src/proxy.ts` now gates `/` to `["customer"]` (previously fully unprotected — there was no page there); `ROLE_HOME.customer` now points at `/` instead of the `/profile` stopgap.
- **Phase 3 done (2026-08-05)**: all 6 admin pages ported to Prisma. `societies` (list, `new`, `[id]`) got a new `src/app/admin/societies/actions.ts` with `createSociety`/`updateSociety`/`deleteSociety`/`updateSocietyLogin` — `createSociety`/`updateSocietyLogin` fully replace the 2 Supabase Edge Functions (see below). `tanks` (list, `new`, `[id]`) got `src/app/admin/tanks/actions.ts`; deleting a tank now cascades its readings automatically via the schema's FK (`TankReading.tank` is `onDelete: Cascade`) — the old Supabase version left them orphaned. `energy`, `invoices`, `reports`, `inspection-reports` each got their own `actions.ts` following the same pattern. Pages with only a list (`societies`, `admin/tanks/[id]`) are now plain Server Components; pages needing interactive forms/tables were split into a thin Server Component (initial data fetch) + a `"use client"` component that calls the Server Actions directly and refreshes via `router.refresh()`. `FileUploader.tsx` itself is untouched (still Supabase Storage) — an intentional interim state per the Phase 5 note below.
- **Real bug fixed in Phase 3, not carried forward**: `admin/invoices`' status dropdown offered `"Pending"`, which isn't a valid value of the schema's `InvoiceStatus` enum (`Issued | Due | Overdue | Disputed | Paid`, confirmed against `docs/SCHEMA_REDESIGN_MIGRATION.md`'s check constraint) — changed to `"Issued"` (the enum's own default).
- **Edge Functions fully replaced (2026-08-05)**: `create-society-user` and `update-society-user` are gone from the request path — `createSociety`/`updateSocietyLogin` in `src/app/admin/societies/actions.ts` do the equivalent work as direct Prisma calls with `bcrypt.hash()`. The `supabase/functions/` folder itself hasn't been deleted yet (still referenced by `AGENTS.md`'s docs-location exception and `supabase/functions/README.md`) — worth removing in a follow-up cleanup once Phase 3 is runtime-verified.
- **Admin Portfolio dashboard rebuilt (2026-08-05)**: `src/app/admin/page.tsx` replaced the hardcoded-stats stub with a real Server Component matching `docs/design_handoff_firsthing_platform/`'s hi-fi "Portfolio operations" screen. 6 of its 8 KPI tiles are backed by real Prisma queries — 3 from `MonthlySocietyMetric` (energy/bill/CO2 avoided, MTD vs last month), 2 more from `Society`/`Device` status counts, 1 from overdue `Invoice`s — and this is the **first thing to ever query `MonthlySocietyMetric`, `Exception`, or `Task`**, all three of which existed in the schema unused since Phase 1. The remaining 2 KPIs (Report Turnaround, Inspection Cycle) have no supporting timestamp fields in the schema — shown as "— Not yet tracked" rather than fabricated. `StatusChip` gained a `"neutral"` tone (`--card3`/`--m1`) for the plain-grey chips the design calls for that don't fit its existing 5 semantic tones. The chart's 12M/QTR/MTD range switcher is decorative, matching the hi-fi prototype's own (undocumented) behavior — not wired to different aggregations. Also fixed in passing: `src/lib/use-nav-badge-counts.ts` (the sidebar badge-count hook) was still querying a dead Supabase project directly for the admin nav's society/invoice counts, throwing 404s on every admin page — replaced with a new `GET /api/admin/nav-badges` Route Handler backed by Prisma.
- **Seed data enriched (2026-08-05)**: `prisma/seed.ts` now creates 5 synthetic societies (names/figures lifted from the design bundle's own mocks for continuity — Settlement Nexus, ASF Insignia, Brigade Cornerstone, Settlement Vega, Prestige Ferns), plus devices, 2 tanks+readings, 4 invoices (mixed statuses), 2 savings reports, 1 field inspection + items, 1 inspection report, 5 exceptions, 5 tasks, and 4 months of `MonthlySocietyMetric` per active society (with slight month-over-month growth so KPI deltas aren't flat 0%). Guarded by `if (societyCount > 0) return`, so safe to re-run. Also fixed a real gap this exposed: the seeded `customer@firsthing.local` account had no `societyId` at all — every customer-facing page would have shown its empty state regardless of data. Now linked to Settlement Nexus.
- **All 6 remaining admin pages visually reskinned (2026-08-05)**: `societies` (list got filter chips + the shared column-header/row table pattern; edit page got tokenized inputs/cards), `tanks` (list rebuilt as a card grid with a mini tank-level bar per card, matching the design; new/detail pages tokenized), `energy`, `invoices`, `reports`, `inspection-reports` (all tokenized forms/tables, `StatusChip` tones applied to `Invoice.status` and inspection fault ratios). **Important finding from the design research that shaped this**: the hi-fi prototype's actual screens for 5 of these 6 modules describe fundamentally different functionality than what's built — e.g. Invoices is meant to be view-only/immutable (no edit, ever — "corrections create v2"), Energy Data is meant to be a live IoT telemetry dashboard not a manual-entry form, Reports is meant to merge savings+inspection docs behind a draft→review→approved→published workflow with an audit trail, Inspection Reports is meant to be a task-board (planned→assigned→in progress→submitted→reviewed→closed) paired with a phone mockup of the inspector's app, and Societies has no detail/edit screen mocked at all (only an onboarding-wizard sidebar). **Decision (2026-08-05, user's explicit call)**: reskin only — keep all current CRUD functionality exactly as-is, apply only the visual language (cards/tokens/`StatusChip`/shared table pattern). The deeper IA questions above are explicitly *not* resolved and stay open for a future, separate product decision — don't assume they're settled if revisiting these screens.
- The rest of the app (11 files: `inspection/*`, `inspection-reports/*`, `energy-chart.tsx`, `FileUploader.tsx`) still reads/writes Supabase directly with the anon key — this is the bulk of the remaining migration work (see Next Actions).
- `docs/SCHEMA_REDESIGN_MIGRATION.md` documents the target schema, verified against a live reference Supabase project (not guessed) — `prisma/schema.prisma` is the Prisma translation of that same schema, already applied to the new Postgres database.
- Repo hygiene pass (2026-08-04): removed the empty stray `backup.sql`, the stray `package-lock.json` (pnpm is canonical, see README), and the orphaned shadcn `components.json` (its `@/lib/utils` / `@/components/ui` aliases pointed at nothing — both were already deleted with no `src/` replacement, and nothing imports them). `.gitignore` now also excludes `package-lock.json` and root-level `*.sql` dumps.
- **Admin/user table split + user management UI (2026-08-05)**: admin logins now live in a brand-new `AdminUser`/`admin_users` table, completely separate from `Profile`/`profiles` (which keeps `customer`/`inspection`/`socmgr`) — `admin` was removed from the `Role` enum entirely. See Architecture Decisions for the full rationale. `/admin/users` (previously a "Coming Soon" stub) is now a real two-tab screen: a "Users" tab (`src/app/admin/users/regular-users-panel.tsx` + `actions.ts`) covering all three non-admin roles with create/edit/disable/delete, and an "Admin Users" tab (`admin-users-panel.tsx` + `admin-actions.ts`) for admin accounts, each independently gated behind a new named-permission system (`AdminPermission`: `manage_admins`, `manage_users`) rather than a single role check — a tab only renders if the signed-in admin's session actually carries that permission. `src/lib/admin-permissions.ts`'s `requireAdminPermission()` is the Server Action gate, mirroring the existing `requireAdmin()` convention. Nav label and screen-meta title for `/admin/users` changed from "Society Users" to "Users" to reflect the broadened scope.
- **Staging deployment stood up (2026-08-05)**: `firsthing-dashboard` (`newUI` branch) now runs at `https://stage.firsthing.earth`, hosted on the `zenovaa` server (a separate box from the app's own `firsthing` production server — the two are unrelated infrastructure, see below), under pm2 (`firsthing-dashboard`, port 3005), backed by its own local `firsthing_prod` Postgres database on that same box. Full production-style setup: `pnpm build` output served via `next start`, nginx reverse proxy + Let's Encrypt SSL via certbot. This is separate from — and does not replace — the actual `firsthing.earth` production site, which still runs the pre-migration Supabase-backed codebase on `main` on the `firsthing` server and was not touched.
- **Unified admin "Documents" area added (2026-08-06)**: two new routes, `/admin/documents` (listing) and `/admin/documents/new` (upload), replacing what was initially a single combined page after user feedback that a merged upload+list page should be split like every other admin resource (`societies`/`tanks` already follow a list-page + `/new`-page convention). `src/app/admin/documents/page.tsx` merges `Invoice`/`SavingsReport`/`InspectionReport` into one `DocumentRow[]` via a live Prisma query (no new table, no migration — see Architecture Decisions) and renders `documents-list-client.tsx` (filter-by-type/society/month via `FilterCombobox` typeahead, sortable columns, colored left-border + icon per row, `StatusChip` tones reused for type pills). `/admin/documents/new/page.tsx` renders `new/documents-upload-client.tsx`: an icon-tile `DocTypePicker` (3 enabled: Invoice/Savings Report/Inspection Report; 5 disabled "Coming soon": Meter Readings/Pre-Demo/Post-Demo/Agreement/Gate Pass) plus a tone-colored explainer banner, then either `invoice-upload-panel.tsx` (the AI-extraction flow) or `simple-upload-panel.tsx` (manual entry) depending on the selected type. Both upload panels now use a shared `src/components/shell/FileDropzone.tsx` (drag-and-drop styled, replacing a bare native `<input type=file>`) and redirect to `/admin/documents` via `router.push()` on save (matching the `tanks/new`/`societies/new` post-create convention) instead of `router.refresh()`-in-place. The existing `/admin/invoices`, `/admin/reports`, `/admin/inspection-reports` pages are untouched and still fully functional — this is a second, additive way to reach the same underlying data, not a replacement.

## Architecture Decisions

- **Database**: standalone Postgres (local Docker for now, prod host undecided) via Prisma, not Supabase — a deliberate reversal of an earlier in-session decision to stay on Supabase, made once the priority became full platform independence rather than just a schema redesign.
- **Auth**: Auth.js/NextAuth v5, Credentials provider, JWT session strategy, no DB adapter (Credentials-only doesn't need one). `profiles.password_hash` (bcrypt) is the new credential store, replacing Supabase Auth.
- **Prisma 7 specifics** (worth knowing before touching the schema again): `datasource.url` can no longer live in `schema.prisma` — it's set via `prisma.config.ts`'s `defineConfig({ datasource: { url: env(...) } })`, which needs its own `import "dotenv/config"` since the Prisma CLI doesn't auto-load `.env`-style cascades the way Next.js does. `PrismaClient` now requires an explicit driver `adapter` (`@prisma/adapter-pg`'s `PrismaPg`) — there's no more "just pass a connection string to `new PrismaClient()`."
- **`@auth/core` must be a direct dependency**, not just a transitive one via `next-auth` — pnpm's strict `node_modules` won't expose it to app code otherwise, which silently breaks the `declare module "@auth/core/jwt"` type augmentation (the `token` in the `session` callback only keeps its narrowed custom fields because of this).
- **Testing**: Vitest, not Jest — `12-test-plan.md` deferred this choice to MS-01/02 explicitly; decided at MS-02 (see MS-02 section above) once a real test was actually needed (NFR-05's first slice). Server Actions and Route Handlers that call `auth()` internally (`cookies()`/`headers()` from `next/headers`) can't be unit-tested directly outside a live request context — the established pattern going forward is to factor the actual authorization/business decision into a pure function (e.g. `src/lib/portal-authority.ts`) that the thin Server Action wraps, and unit-test the pure function. Full request-level integration testing (hitting a running `next dev`/`next start` over HTTP) remains the fallback for what a pure function can't cover, same as the browser-driven verification this repo has used since the archived app.
- **Theme preference: resolved fresh from the DB every request via React `cache()`, never stored in the JWT session.** Same reasoning as the already-documented `portalAuthority` staleness gap (MS-02 section) — a JWT field only refreshes at next login, so a switcher click would appear to work but silently not survive whatever set the token. `src/lib/resolve-theme.ts`'s `resolveTheme()` is the one place this is decided; both the root layout (for the `data-theme` stamp) and any nav component needing the current value call it, deduped per-request by `cache()` rather than each issuing its own query.
- **Authorization reads the row, not the token (2026-08-14).** Every gate resolves the current
  `AdminUser`/`Profile` from the DB via `resolveAdmin()`/`resolvePortalViewer()`, memoized with
  React `cache()` — Next's own "Data Access Layer" pattern
  (`node_modules/next/dist/docs/01-app/02-guides/authentication.md`). A JWT proves *who* signed in
  and can never prove the account still exists, is still active, or still holds its authority; all
  three change after the token is minted. Any new gate must go through these helpers rather than
  reading `session.user.adminPermissions`/`role` directly. A viewer whose row no longer backs their
  token is sent to `/api/session-ended` to have the session actually cleared — redirecting them to
  `/login` instead causes an infinite proxy bounce (see the "Stale sessions" section above).
- **The AI proposes a mapping; it never touches a number (2026-08-14, MS-07).** `src/lib/gemini.ts`'s
  `inferStructure()` is sent a head+tail *sample* of a vendor meter export and returns a structural
  description — delimiter, header row, which column is date/time/value, the unit, interval vs
  cumulative. Every arithmetic operation happens afterward in `src/lib/reading-normalize.ts`, which
  is pure, so normalisation replays from the raw file plus the stored mapping alone. Two reasons,
  and both apply to any future extraction this codebase adds: **volume** (one circuit-month is ~720
  hourly rows and R0 assumes 800+ circuits, so transcription by a model is neither affordable nor
  checkable) and **INV-02** (a billed figure has to trace to something reproducible, not to a
  one-off model response). Where a model must decide something, the schema is designed so that
  *not knowing* is expressible — the prompt is told to ask rather than guess between DD/MM and
  MM/DD — and `mappingOverridden` records whether the operator accepted the proposal, so a
  systematically bad inference shows up in the data. Contrast the archived invoice extraction,
  where the model does return field values: that is a one-page document with a handful of fields a
  human reviews on screen before saving, which is a different risk shape entirely.
- **Observability**: `src/lib/logger.ts` — structured JSON lines to stdout (`{ts, level, event, ...fields}`), per `09-architecture.md` §7's design, captured by `pm2 logs` with no additional infrastructure. Established at MS-02 once the first real access-control decisions (GATE-04, INV-05) existed to log; call `logger.info`/`.warn`/`.error` at every future access-control decision and every future binding act, not just these two, so `pm2 logs` stays the real audit trail the architecture doc commits to rather than an aspiration.
- **Every self-hosted deployment needs its own `AUTH_URL` env var set to its real public origin** (e.g. `AUTH_URL=https://stage.firsthing.earth`) — found the hard way during MS-01's staged deploy (see above). `trustHost: true` plus nginx's `X-Forwarded-Host` header is *not* sufficient on its own: `next-auth`'s Server-Action helpers (`signIn`/`signOut`/`getSession`) do correctly build their URL from forwarded headers via `@auth/core`'s `createActionURL()`, but the actual `/api/auth/[...nextauth]` Route Handler path goes through `toInternalRequest()`, which uses `new URL(req.url)` directly — Next.js's own self-hosted `NextRequest.url`, unaffected by any proxy header. `AUTH_URL` sidesteps this gap entirely (`next-auth`'s `reqWithEnvURL()` rewrites the request origin from it before either code path runs), and is the officially documented fix for reverse-proxied self-hosting, not a workaround. Set this on every new environment (next: production, whenever that's decided) — don't assume `trustHost`/`X-Forwarded-Host` alone will carry over from a framework that auto-detects its own URL differently.
- **File storage**: AWS S3 replaces Supabase Storage's `documents` bucket for `FileUploader.tsx` — code-complete and **runtime-verified end-to-end (2026-08-05)** against the real bucket (`firsthing`, `ap-south-1`). **Upload pattern: presigned PUT, not a proxy through our server** (user's explicit choice) — `src/lib/uploads.ts`'s `getUploadUrl()` Server Action (gated the same way as every other admin action: `auth()` + `role === "admin"`) asks AWS for a short-lived (5 min) presigned PUT URL via `@aws-sdk/s3-request-presigner`, and the browser `fetch(uploadUrl, { method: "PUT", body: file })`s the file straight to S3 — AWS's own recommended pattern, keeps file bytes off the Next.js process and credentials off the client. `src/lib/s3.ts`'s `S3Client` is constructed with no explicit `credentials` — the SDK's default provider chain resolves `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` from env for local dev now, and would pick up an EC2 instance role automatically instead if one's ever attached to the deploy servers later, with zero code changes either way. **Bucket is public-read** (user's explicit choice) — matches the current Supabase bucket's behavior exactly (already fetched via `getPublicUrl()`, so this isn't a privacy regression), and keeps `FileUploader`'s `onUploadComplete(url)` contract a real permanent URL with no schema changes needed, versus a private+presigned-GET model that would've meant storing S3 keys instead of URLs and regenerating a fresh signed link on every render. The IAM user (`firsthing-bucket-user`) is deliberately scoped to `s3:PutObject` only, confirmed by testing — a `DeleteObject` attempt correctly failed with `AccessDenied`.
- **Document naming/folder convention (2026-08-05, user's explicit spec)**: every document type follows `Documents/{Society}/{YYYY-MM}/{DocTypeFolder}/{Society}_{DocTypeLabel}_{dateLabel}[_{identifier}].{ext}`, implemented in `src/lib/document-keys.ts`'s `buildDocumentKey()`. Society name comes straight from `societies.name` (slugified: non-alphanumerics → `_`), and the `{YYYY-MM}` **is always an explicit user selection at upload time, never inferred from file contents, a date range, or the upload timestamp** — this was a specific correction from the user after an initial proposal to derive it from a meter-reading CSV's date range. 8 fixed doc types are defined (`invoice`, `meterReadings`, `savingsReport`, `preDemoReport`, `postDemoReport`, `agreement`, `inspectionReport`, `gatePass`), though only 3 have upload UI wired up so far (see below) — the other 5 have no schema/UI yet. `invoiceMonth`/`reportMonth` (previously loose free-text like `"June 2026"`) were changed to `<input type="month">`, storing `"YYYY-MM"` directly — this is what now drives both the S3 folder *and* the DB column, no separate/redundant field. `src/lib/format-month.ts`'s `formatMonthLabel()` renders `"YYYY-MM"` back to a friendly `"June 2026"` at every display site (admin tables, customer-facing invoice/report pages) and gracefully passes through any old pre-convention free-text values unchanged, so existing seed/demo data doesn't break. `inspection-reports` needed no new field — its existing `reportDate` (`<input type="date">`) already gives both the exact date and, via `.slice(0, 7)`, the month.
- **Query layer**: Prisma (not raw SQL, not Drizzle) — chosen for the migration workflow and generated types.
- **Route protection**: `src/proxy.ts` is optimistic-only (per Next's own guidance) and its matcher explicitly excludes `/api/**` — every Route Handler/Server Action added in later phases must independently call `auth()` and check role/ownership; don't rely on the proxy matcher alone.
- **Data-fetching convention for the Supabase port** (refined from the earlier blanket "Route Handlers for reads, Server Actions for writes" note, grounded against `node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md` and `.../02-guides/server-actions.md`): one-shot reads (a page that loads data once per navigation) become plain **Server Components querying `db` directly** — no Route Handler needed. Route Handlers are reserved for the two cases where a Client Component must re-fetch without a full navigation (`water-tanks`' existing 30s poll, and `energy-chart.tsx`'s planned Realtime→polling swap in Phase 6). All writes become **Server Actions** (`'use server'`), each independently calling `auth()` + role/ownership check, using `revalidatePath` per Next's single-response mutation model.
- **Society deletion cascade**: `prisma/schema.prisma` has `onDelete: Cascade` from every child table to `Society` except `Profile.society`, which is `onDelete: SetNull` (deliberate, so a deleted society doesn't silently delete an unrelated login). The old Supabase code deletes the linked customer profile as part of society deletion. Decision (2026-08-05): **Phase 3 preserves that behavior** — `db.$transaction([profile delete, society delete])` explicitly, rather than relying on the schema's default `SetNull`, so deleting a society still removes its customer login rather than orphaning it.
- **Design-system rollout convention** (established 2026-08-05, rebuilding `/admin`): screens are rebuilt one at a time against `docs/design_handoff_firsthing_platform/`'s hi-fi HTML, reusing the existing shell primitives (`AppShell`, `Sidebar`, `Header`, `StatusChip`, `DeltaChip`, `EmptyState`) rather than inventing new ones — extend a primitive (like the new `StatusChip` "neutral" tone) only when the design calls for something the shell genuinely doesn't have yet. Every list-type panel gets a real `EmptyState`, since the wireframes companion file (`FirsThing Platform Wireframes.dc.html`) mandates loading/empty/error/degraded states for every list — empty is the only one of those four implemented so far (loading doesn't apply to a Server Component render; error/degraded need live-data monitoring not built yet). Where the schema can't back a piece of the design faithfully (the 2 untracked KPIs above), show that gap honestly rather than fabricating a number.
- **`node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md` confirms Server Components can call an ORM/DB client directly** — this is *why* the Portfolio dashboard has zero client-side JavaScript for its data (only a tiny client component to register the header's freshness pill, which needs a hook). Prefer this over a Route Handler + client fetch whenever a screen doesn't need to re-fetch without a full navigation.
- **The design bundle's screen boundaries don't reliably match this codebase's information architecture** — confirmed for 5 of the 6 non-portfolio admin modules (see the Repository State bullet above). Before assuming any other not-yet-redesigned screen (Society Manager dashboard, Inspector task screen, remaining customer-dashboard pieces) is a simple 1:1 restyle, research what the prototype *actually* shows for that specific screen first — don't assume the current codebase's feature set and the design's intended feature set line up just because the screen names match.
- **Dev/prod server port is now `.env`-configurable (2026-08-05)**: `node_modules/next/dist/docs/01-app/03-api-reference/06-cli/next.md` states outright that `PORT` "cannot be set in `.env` as booting up the HTTP server happens before any other code is initialized" — Next's own env-file loading runs too late to affect which port it binds. `pnpm dev`/`pnpm start` now go through `scripts/run-next.mjs`, a thin wrapper that loads `.env` then `.env.local` (override) with the already-present `dotenv` package (no new dependency — reused from `prisma.config.ts`'s pattern) and spawns `next` with `PORT` already sitting in `process.env`, equivalent to running `PORT=4000 next dev` by hand. `pnpm build` is untouched (doesn't bind a port). `.env` now has `PORT=3000` as the default; verified by actually changing the value and confirming `next dev` bound to the new port each time. Considered `dotenv-cli` as a dependency-based alternative — passed on it since `dotenv` is already a direct devDependency doing the identical job elsewhere in this repo.
- **Admin accounts split into their own table, not a `Profile.role` value (2026-08-05, user's explicit requirement)**: the ask was specifically that a non-admin user can never end up with admin access "by mistake." A shared `role` column enum can't structurally guarantee that — it only takes one bad `UPDATE`/bug to flip a row to `role = 'admin'`. Moving admin logins to their own `AdminUser` table with its own `authorize()` branch in `src/lib/auth.ts` (checked *before* `Profile`, by email) makes an admin session impossible to mint from a `Profile` row at all, not just unlikely. `Role` (the enum backing `Profile`) had `admin` removed entirely as part of this — existing admin profiles were migrated via a hand-edited data-copy step in `prisma/migrations/20260805175119_add_admin_users/migration.sql` (Prisma's own diff doesn't know how to migrate existing enum-value rows into a new table, so the generated `migrate diff --script` output was taken as a starting point and an `INSERT ... SELECT ... WHERE role = 'admin'` + `DELETE FROM profiles WHERE role = 'admin'` pair was inserted between the `CREATE TABLE admin_users` and the enum-recreation step, in that order, so the enum alteration wouldn't fail against still-existing `'admin'` rows).
- **Admin permission model: a named `AdminPermission[]` array, not a single "super admin" boolean (user's explicit choice)**: `AdminUser.permissions` is a native Postgres enum array (`admin_permission[]`), currently just two values (`manage_admins`, `manage_users`) — deliberately scoped to only the two capabilities actually asked for (creating/managing other admins, and managing regular users), not a broader permissions system retrofitted onto the existing admin nav (societies/tanks/energy/invoices/reports/inspection-reports stay plain role-gated, exactly as before — permission-gating was requested for "the tabs" being added, not the whole admin area). Chosen over a join-table-based RBAC system as unnecessary complexity for a small, mostly-static permission set; Prisma/Postgres native array columns support `has`/`hasSome` filtering directly, no join needed. `createAdmin`/`updateAdmin`/`deleteAdmin` (`src/app/admin/users/admin-actions.ts`) each guard against removing the last remaining active `manage_admins` holder (self-lockout of admin management would be a real, hard-to-recover failure mode) and against an admin deleting their own account.
- **AI-assisted document field extraction (2026-08-05/06, user's explicit design, starting with Invoices only)**: uses `@google/genai`'s Interactions API (`ai.interactions.create`), not the older `generateContent` — Google's own docs state the Interactions API is now GA and the recommended path. `src/lib/gemini.ts`'s `extractDocumentFields()` sends the uploaded file **inline as base64** (`{ type: "document", data, mime_type }`) rather than via Gemini's separate Files API upload/storage — appropriate since this is one-shot extraction, not multi-turn reuse, and our files are well under the 50MB inline limit. Structured output is enforced via `response_format: { type: "text", mime_type: "application/json", schema }`, a real JSON Schema, so the model can't return free text needing fragile parsing. **Model name required live-testing to get right**: `@google/genai`'s own bundled README examples use `gemini-2.5-flash`, which the live API rejects outright ("no longer available to new users") — `gemini-3.6-flash` is what's actually current as of this date; don't trust the installed SDK's README for model names, verify against a real call.
- **Society-name matching happens inside the same Gemini call, not via a separate fuzzy-matching library**: the prompt includes the full list of existing `societies.name` values and asks the model to return the exact matching string, or empty if none reasonably match. Verified working on a real (synthetic) test invoice: "Brigade Cornerstone Apartments, Whitefield" on the document correctly matched to the DB's "Brigade Cornerstone, Whitefield". **Schema has two separate name fields, not one** — `billedToName` (verbatim, always populated if found) and `matchedSocietyName` (exact existing-society match, empty if none) — an earlier single-field version that returned empty string on no-match silently discarded the actual extracted name, breaking the "offer to create a society for the unmatched name" flow entirely; found via real testing, not by inspection.
- **Upload-first UX, fields hidden until extraction resolves (user's explicit correction — the first cut showed all fields immediately, just empty)**: in `invoices-client.tsx`, the file input is the only visible field until `showFields` (`!!editingId || (!!file && !extracting)`) is true — i.e., the rest of the form appears only once extraction has actually finished, successfully or not (a Gemini outage/error still reveals the fields for manual entry, it just skips the pre-fill). Editing an existing invoice shows the full form immediately, since no fresh extraction is needed.
- **Two-phase upload: extract-on-select, but the actual S3 upload happens at Save time, not at file-select time (necessary, not optional)** — society and month (both required for the S3 key, per the naming convention above) aren't known until *after* extraction returns, so `invoices-client.tsx` no longer uses the shared `FileUploader` component at all (which assumes upload-immediately-on-select with `society`/`month` already available as props). It holds the raw `File` in state and calls the new `uploadFileToS3()` helper (extracted out of `FileUploader.tsx` into `src/lib/upload-to-s3.ts` so both can share it, with zero behavior change for `FileUploader`'s other existing callers — `reports`, `inspection-reports`) inside `handleSave`, once the (possibly AI-corrected, possibly manually-entered) society/month are final.
- **Unmatched-society quick-create, gated so Save is impossible without a real society (user's explicit requirement)**: when `matchedSocietyName` comes back empty but `billedToName` doesn't, the form shows `billedToName` next to a "Create Society" button calling a new, deliberately minimal `createSocietyQuick(name)` action (`src/app/admin/societies/actions.ts`) — creates a bare `Society` row with no linked customer login, unlike the full `createSociety` action (which requires city/email/password to bootstrap a customer account too). Forcing an admin filing an invoice to also fabricate a customer login on the spot would be the wrong UX; adding a login is still possible later from the society's own edit page. Save already required a truthy `societyId` before this existed, so "can't save until the society is created (or picked manually)" was free — no new validation needed. Verified for real: a synthetic invoice billed to "Zenith Meadows Residency" (deliberately not seeded) correctly showed the create button, and clicking it created and auto-selected a real `Society` row.
- **Society names are normalized to Title Case on every create/update path, not just the AI quick-create one (user's explicit rule)**: `src/lib/format-text.ts`'s `toTitleCase()` — a deliberately simple word-capitalization rule, no acronym special-casing (so e.g. "ASF Insignia" would become "Asf Insignia" if resaved) — is applied in `createSociety`, `createSocietyQuick`, and `updateSociety` alike, so the format stays consistent regardless of entry point. Existing already-seeded names are not retroactively touched.
- **`Invoice.issueDate` added (2026-08-06, user's explicit ask, migration `20260806000001_add_invoice_issue_date`)**: the schema previously only had `dueDate` — real invoices (see the sample) have a separate, earlier "Invoice Date". Now extracted by Gemini alongside the other fields, editable in the form, and used as the S3 key's `dateLabel` (falling back to `invoiceMonth` if not set) since a full date is more precise than a month for the filename, matching what the naming-convention doc already anticipated ("YYYY-MM-DD or YYYY-MM, use a full date when available").
- **Form fields now have real `<label>`s, not just placeholder text (user's explicit ask)** — placeholders disappear once a field has a value (including AI-prefilled values), which is a real accessibility/clarity problem for a form whose whole point is "review what the AI filled in."
- **Documents listing is a live-query merge across existing tables, not a new `Document` model (decided via plan-mode, user approved 2026-08-06)**: the alternative — a dedicated `Document` table populated alongside each save — was rejected to avoid two copies of the same data (invoice/report rows plus a shadow `Document` row) that could drift apart on edits/deletes. `page.tsx` fetches `Invoice`/`SavingsReport`/`InspectionReport` in parallel and normalizes them into a common `DocumentRow` shape at read time instead; adding a 4th real document type later means adding one more `Promise.all` branch, not a migration.
- **Documents upload/list split into two routes, not one combined page (user's explicit correction after seeing the first version)**: the initial build put an upload form and the listing table on the same `/admin/documents` page; the user pointed out this doesn't match how every other admin resource in this app works (`societies`, `tanks` are both list-page-plus-`/new`-page). Split into `/admin/documents` (list, with a header "Upload document" button via `screen-meta.ts`'s existing `primaryAction` mechanism) and `/admin/documents/new` (the picker + upload form, redirecting back to the list on success) to match that established pattern rather than introduce a one-off layout.
- **Icon-based `DocTypePicker` tiles replaced the plain `<select>` dropdown (user's explicit feedback: the original upload section was "very ordinary looking" and unclear what each type was for)**: `src/app/admin/documents/doc-type-meta.tsx` pairs each of the 8 planned document types with a `lucide-react` icon, a one-line description, and a `StatusChip` tone; the 3 wired-up types render as clickable colored tiles, the 5 unbuilt ones render greyed-out with a "Soon" badge. `lucide-react` was already a dependency used elsewhere in `src/app/admin/` (confirmed via a codebase check before adding new icons, per the "reuse shell primitives" convention) — no new icon library introduced. Selecting a type also switches a tone-colored explainer banner above the form ("Invoice. Upload the PDF — AI reads it and fills in the form for you.") so the purpose of each type is stated in plain language, not just implied by a label.

## Validation History

- `pnpm exec tsc --noEmit`, `pnpm lint` (clean except pre-existing repo debt predating this session), and `pnpm build` all pass.
- Manually verified end-to-end via curl: credentials login issues a correct session (role/societyId/societyName present), `/admin` returns 200 with a valid admin session, unauthenticated requests to `/admin` redirect to `/login?callbackUrl=...`, and a wrong-role session (inspector hitting `/admin`) redirects to that role's own home instead of erroring.
- Confirmed Postgres reachable, migrated, and seeded (`docker exec firsthing-postgres psql -U postgres -d firsthing -c "select email, role from profiles;"`).
- **Phases 2 and 3 (2026-08-05): now runtime-verified**, not just code-checked. The `firsthing-postgres` container was recreated (`docker compose up -d`), migrated (`pnpm prisma migrate deploy`), and seeded (`pnpm prisma db seed`) for real. This dev sandbox still has no `docker` binary and no `chromium-cli`/Playwright preinstalled, so verification used a throwaway scratchpad Node project (`playwright-core`, driving the machine's already-installed Google Chrome via `executablePath` — no browser download needed) rather than a full browser tool. Confirmed by actually logging in as `yogesh@firsthing.earth`: redirect to `/admin` succeeds, zero console errors, zero page errors, and `/admin/societies`, `/admin/tanks`, `/admin/invoices`, `/admin/reports`, `/admin/inspection-reports` all return 200 with no Next.js error overlay. **Still not manually clicked through**: the actual write flows (creating a society and confirming the temp password logs in as `customer`, editing login details, deleting a society and confirming its login is gone not orphaned, tank/energy/invoice/report/inspection-report CRUD, `FileUploader`'s Supabase Storage upload still working) — the automated check only confirmed pages load and render, not that every mutation works end-to-end. Worth a manual pass, or ask for another automated round targeting the write paths specifically.
- **Admin Portfolio dashboard (2026-08-05): runtime-verified the same way** — screenshotted, confirmed all 8 KPI labels render (6 real, 2 "Not yet tracked"), the chart/exceptions/tasks/societies panels render their `EmptyState` correctly against the current empty dataset, and the `use-nav-badge-counts` fix eliminated the 404s that were previously firing on every admin page load. Re-verified again after the seed enrichment: all panels now show real populated data instead of empty states, zero console/page errors.
- **All 6 reskinned admin pages (2026-08-05): runtime-verified** — logged in, screenshotted `societies` (list + detail), `tanks` (list + detail), `energy`, `invoices`, `reports`, `inspection-reports`, plus the `new` forms for societies/tanks. Zero console errors, zero page errors, all pages render with real seeded data and correct `StatusChip` tones. **Not verified**: actually submitting these forms (create/edit/delete round-trips) — only page renders were checked, not the mutations.
- The Playwright-based check here required real setup (system Chrome discovery, a scratchpad project, no ready-made driver) rather than working out of the box — a `run-*` project skill capturing this (dev-server-already-running detection, the Chrome `executablePath` trick, a login helper) would save that rediscovery next time; not built yet, flagged for whoever picks this up next.
- **Write-flow round trips (2026-08-05): now verified**, closing the gap the two bullets above left open. Same Playwright/system-Chrome approach, logged in as `yogesh@firsthing.earth`, drove real form submissions (not just page loads): societies create → edit → delete (delete confirmed via `confirm()` dialog, and confirmed the linked customer login row is actually gone afterward, not orphaned — validates the `db.$transaction` decision under Architecture Decisions); tank create (list picks it up correctly); invoice save correctly blocked client-side with "Please upload PDF first" when no PDF is attached (the guard works, not a bug); energy stat create. `reports` page renders cleanly (its save path shares the same PDF-gated pattern as invoices, not independently submitted). Zero console errors, zero page errors across the whole run. Test rows this created (1 society + linked profile, 3 tanks, 3 energy stats — the first two script iterations had selector bugs that left rows behind before the run that actually passed end-to-end) were deleted directly via `psql` afterward; no seed or pre-existing data was touched. **`FileUploader`'s actual Supabase Storage upload was not exercised** — every PDF-gated save path (invoices, reports, inspection-reports) was only confirmed to correctly refuse to save without a `pdfUrl`, not confirmed to succeed with a real uploaded file.
- **Admin/user table split + `/admin/users` (2026-08-05): runtime-verified**, not just build-checked. `pnpm exec tsc --noEmit`, `pnpm lint`, and `pnpm build` all pass; `/admin/users` builds as a dynamic route instead of the old static stub. Migration applied and confirmed by direct `psql` query: both pre-existing admin profiles correctly landed in `admin_users` with full permissions, and `select ... from profiles where role='admin'` now correctly errors (`invalid input value for enum role`), confirming the value is genuinely gone. Browser-driven (Playwright/system-Chrome) pass logged in as `yogesh@firsthing.earth` (both permissions): both tabs render, created a test admin scoped to only `manage_users`, created a test regular user, then in a **separate session logged in as that new restricted admin and confirmed the Admin Users tab does not render at all** for them (only the Server Action's own `requireAdminPermission` check is the real security boundary — the UI hiding the tab is a courtesy, not the guarantee) — 9/9 checks passed, zero console/page errors. Both test accounts deleted afterward via the UI itself (exercising the delete path), confirmed gone.
- **S3 storage + document naming convention (2026-08-05): genuinely runtime-verified against the live bucket**, the first real (non-mocked) test of Phase 5 since it was first built. `tsc`/`lint`/`build` clean. Re-seeded the local DB with the new `invoiceMonth`/`reportMonth` format, then drove a real browser session: logged in as `yogesh@firsthing.earth`, filled the `/admin/invoices` form (society, invoice number, `<input type="month">`), uploaded a small real PDF through the actual `FileUploader` component. Captured the resulting network traffic directly: the presigned PUT request hit `https://firsthing.s3.ap-south-1.amazonaws.com/Documents/ASF_Insignia_Gurugram/2026-08/Invoices/ASF_Insignia_Gurugram_Invoice_2026-08_TEST-001.pdf` and returned **200** — confirming the exact key shape matches the specified convention byte-for-byte. Then fetched that same URL with a plain unauthenticated `curl` (no session, no signature) and got **200** — confirming the bucket's public-read policy is correctly live, not just theoretically configured. Attempted to clean up the test object with the app's own IAM credentials afterward and got `AccessDenied` on `s3:DeleteObject` — expected and correct, confirms the IAM policy really is `PutObject`-only as designed, not overprivileged. That one test object is still sitting in the live bucket (see Current Blockers) since these credentials genuinely cannot remove it.
- **AI-assisted invoice extraction (2026-08-05/06): runtime-verified against the real Gemini API**, twice, covering both branches. `tsc`/`lint`/`build` all pass. First, a direct Node-script call (bypassing the browser) confirmed the extraction schema/prompt/matching logic against a synthetic invoice PDF (built via Playwright's `page.pdf()` from a small HTML file, not a fabricated binary) — correctly extracted invoice number/month/amount/GST/due date exactly, and correctly fuzzy-matched "Brigade Cornerstone Apartments, Whitefield" (as worded on the fake invoice) to the DB's real "Brigade Cornerstone, Whitefield". This run is also what caught the dead `gemini-2.5-flash` model name (see Architecture Decisions). Second, a full browser pass through the actual `/admin/invoices` UI with a deliberately-unmatched society ("Zenith Meadows Residency", not seeded): confirmed the field-hiding behavior (only the file input visible pre-extraction), the "Create Society" banner appeared with the verbatim extracted name, clicking it created a real `Society` row and auto-selected it, and the banner correctly cleared afterward. The first attempt at this second test exposed the `matchedSocietyName`/`billedToName` schema bug (see Architecture Decisions) — the initial single-field schema returned an empty string on no-match, discarding the name needed for the create-society flow entirely; fixed and reverified. Both test invoices (DB rows) and the earlier stray S3 test object were cleaned up afterward. **Not yet exercised**: a real (non-synthetic) invoice PDF through the actual UI, and the Gemini-unavailable/error fallback path (the code handles it — `extractionNote` shows an error and the fields still reveal for manual entry — but this hasn't been forced to fail in a live test).
- **Fixed in passing: a real, pre-existing theme hydration bug**, surfaced by the user's own browser console while testing the above (not something I was looking for). The inline pre-hydration script that applies a persisted `data-theme` from `localStorage` (`src/app/layout.tsx`) was silently being fought and reverted by React's hydration reconciliation on every page load — since React didn't know that attribute was intentionally mutated before hydration, it "corrected" it back to the server-rendered default, meaning a returning user's saved theme choice was invisibly discarded every single time. Fixed with `suppressHydrationWarning` on the `<html>` tag, the standard fix for this well-known pattern. Not yet re-verified after the fix (should confirm a persisted non-default theme actually survives a reload).
- **Unified Documents area (2026-08-06): runtime-verified end to end**, twice — once for the initial combined-page version, again after the list/upload split and visual redesign. `tsc`/`lint`/`build` all clean (one real lint error caught and fixed along the way: a `SortHeader` component was being defined inline inside another component's render body, which React Hooks lint correctly flags since it resets state every render — hoisted to module scope taking `sortKey`/`sortDir`/`onToggle` as props). Final browser pass (Playwright/system-Chrome, logged in as `yogesh@firsthing.earth`): all 5 pre-existing admin pages (`invoices`/`reports`/`inspection-reports`/`societies`/`tanks`) still return 200 (regression check — confirms the additive Documents work didn't touch them), a full invoice upload through `/admin/documents/new` correctly extracted via Gemini, saved, redirected to `/admin/documents`, and appeared in the merged list — 9/9 checks passed, zero console errors, zero page errors. Test invoice rows created during this and an earlier verification pass (`FT/2026-27/099` for Brigade Cornerstone, and a leftover `FT/2026-27/055` for "Aditya Mega City" from an earlier session) were deleted via `psql` afterward; the dev server on port 3005 was stopped once verification finished.
- **Deployed to `stage.firsthing.earth` (2026-08-06)** — the box (`zenovaa`) had fallen behind: git working tree was already at the latest `newUI` commit (`2b96831`, unclear how — possibly auto-synced), but the running pm2 process was 21h stale and its Postgres (`firsthing_prod`) was missing the two most recent migrations (`20260805175119_add_admin_users`, `20260806000001_add_invoice_issue_date`). Took a `pg_dump` backup first, then `pnpm install --frozen-lockfile` → `prisma migrate deploy` → `prisma generate` → `pnpm build` → `pm2 restart`. The admin-table-split migration's data-copy step ran for real against live staging data this time (not seed data): both existing admin logins (`admin@firsthing.local`, `yogesh@firsthing.earth`) correctly moved from `profiles` into `admin_users` with full permissions, confirmed via direct `psql` query, and `profiles.role = 'admin'` now correctly errors there too. The process crash-looped twice immediately after restart (`pm2` `restart_time` went to 2) — logs showed stale "Server Reference ID did not match" errors and one `ENOENT` on `.next/server/pages/500.html`, consistent with the old pm2-managed process still serving requests against a `.next/` directory that `pnpm build` was overwriting mid-request, not a code defect; it self-stabilized within ~15s and stayed stable. Verified for real afterward: logged into `https://stage.firsthing.earth` as `yogesh@firsthing.earth`, confirmed `/admin/documents` renders with live data, and all 7 admin routes (`documents`, `documents/new`, `users`, `societies`, `tanks`, `invoices`, `reports`, `inspection-reports`) return 200 with zero console/page errors.

## Current Blockers

- The remaining Supabase-backed files (`inspection/*`, `inspection-reports/*`, `energy-chart.tsx`, `FileUploader.tsx`) still depend on the Supabase project referenced by `NEXT_PUBLIC_SUPABASE_URL` — that project's RLS is off (confirmed live: its anon key reads `profiles`/`invoices`/etc. with no session at all), a real, separate security issue worth flagging to whoever owns that project.
- No decision yet on the *production* Postgres/hosting target for `firsthing.earth` itself (currently local Docker for dev only). A separate staging Postgres (`firsthing_prod` on `zenovaa`) now exists for `stage.firsthing.earth` — see Current Repository State — but that's explicitly a staging box, not a production hosting decision.
- Resolved (2026-08-05): S3 is fully live — bucket `firsthing` (`ap-south-1`, `Documents/` root prefix), public-read policy + CORS + scoped IAM user all provisioned by the user and confirmed working via a real upload+public-fetch test.
- Leftover test objects in the live bucket need manual cleanup (the app's own IAM credentials can't delete them, by design — `PutObject`-only): `Documents/ASF_Insignia_Gurugram/2026-08/Invoices/ASF_Insignia_Gurugram_Invoice_2026-08_TEST-001.pdf` (2026-08-05), plus two from MS-05's verification (2026-08-14): `Documents/Palmwood_Enclave/2026-08/KYC/Palmwood_Enclave_GSTCertificate_2026-08.pdf` and `Documents/Palmwood_Enclave/2026-08/Agreements/Palmwood_Enclave_Agreement_2026-08.pdf`.
- Two more leftover objects, same cause and same manual cleanup, from the stage-credential
  verification (2026-08-14): `Documents/_stage_smoketest/2026-08/stage-s3-check.txt` (14 bytes) and
  `Documents/ASF_Insignia/2026-08/KYC/ASF_Insignia_GSTCertificate_2026-08.pdf` (a 1-line stub PDF —
  note this is the *stage* `ASF Insignia`, distinct from the 2026-08-05 `ASF_Insignia_Gurugram`
  invoice object above). The database rows behind the second one were deleted; the object cannot be.
- More leftover test objects, same cause and same manual cleanup: everything under
  `Documents/Northwood_Grove/2026-08/Installation/` (MS-06's verification, 2026-08-14) — installation
  batch photos and one dispute-evidence photo, all 1×1 PNGs — and everything under
  `Ingest/Cypress_Court/` (MS-07's verification, 2026-08-14) — a handful of small meter-export CSVs
  from two full end-to-end passes.
- **One AWS change is outstanding and only the user can make it: narrow the bucket policy's
  public-read statement from `arn:aws:s3:::firsthing/*` to `arn:aws:s3:::firsthing/Documents/*`**
  (agreed 2026-08-14 when MS-07's raw-file storage was scoped). Until then the `Ingest/` prefix is
  private by convention only — the app never renders or stores a raw-file URL and serves every read
  through a gated, short-lived presigned GET, but an unauthenticated `curl` of a known key still
  returns 200, verified. This is the one deliberately-failing check in MS-07's verification suite,
  left asserting the correct end state so it flips to passing the moment the policy changes.
  **No second change is needed** — an earlier conclusion in the same session that the IAM user
  lacks `s3:GetObject` was wrong (S3 returns `AccessDenied` for a missing key when the caller lacks
  `s3:ListBucket`, which is a different grant); `HeadObject` and presigned reads both work today.
- **KYC documents and executed agreements are stored in a public-read bucket** (user's explicit choice, 2026-08-14, made with the alternative and the reasoning in front of them — see the MS-05 section). Anyone with or guessing a URL can fetch a society's GST certificate or signed agreement without a session. Worth revisiting alongside **SPIKE-02** (India DPDP Act review), which is still unresolved. The switch is cheap by construction: the DB stores S3 keys, not URLs, so it is a change to `publicS3Url()` plus a read path, not a data migration.
- Resolved (2026-08-14): **`stage.firsthing.earth` now has AWS + Gemini credentials and uploads work there** — see "Stage credentials" below. Was open for one day after the MS-05 deploy found the gap.
- **`AUTH_SECRET` is shared between the live stage app and the archived app, and has been exposed** (2026-08-14). Compared by hash on the box: `/zenovaa/code/firsthing-dashboard/.env.local` and the archived `firsthing-dashboard-newui-archived-20260814/.env.local` carry the *same* `AUTH_SECRET`, and the archived file's contents were pasted into a chat transcript. It is the secret currently signing every JWT session on stage. **Rotation offered and not yet actioned** — it is one line plus a `pm2 restart`, and the only user-visible effect is that everyone signs in again. The same paste also exposed `SUPABASE_SECRET_KEY` and the Supabase service-role key for project `rdgdzscmhcynluvabobz`; those are inert for this build (nothing in the new `src/` imports Supabase) but may still back the old production site.
- **The legacy Supabase project's `NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY` is a misnamed hazard, though it appears never to have shipped.** `NEXT_PUBLIC_` makes Next.js inline a variable into the *browser* bundle, and a service-role key bypasses row-level security entirely. Verified 2026-08-14: no code anywhere reads that variable — the only service-role usage is the two archived Supabase Edge Functions (`archive/supabase/functions/create-society-user/index.ts:29`, `update-society-user/index.ts:66`), which read the **non**-prefixed `SUPABASE_SERVICE_ROLE_KEY` via `Deno.env.get()`, server-side. Next only inlines variables it actually sees referenced, so nothing was emitted. Worth renaming or deleting in whatever still owns that env file, since one accidental reference makes it public. Compounds the already-recorded finding that this project's RLS is off.
- 5 of the 8 planned document types (meter readings, pre/post-demo reports, legal agreements, gate passes) have a naming convention defined but **no upload UI or schema yet** — only invoices, savings reports, and inspection reports are actually wired up.
- Mostly resolved (2026-08-14, MS-07): the CSV meter-reading upload/validation pipeline the user
  described back on 2026-08-05 — explicit period selection, ±5% variance flagging, a review/ignore
  workflow — is **built in the new `src/`** (FEAT-043..047, see the MS-07 section). The one part of
  that original description still unbuilt is auto-generating the monthly savings-report image,
  which belongs to MS-08's delivery work, not to ingest. The archived app's own version of this
  pipeline remains, as it always was, unbuilt and now irrelevant.
- Resolved (2026-08-05): the Postgres container naming/recreation blocker is done — `firsthing-postgres` is up under the correct name, migrated, and seeded.

## Last Completed Work

Built and shipped a unified admin "Documents" area: `/admin/documents` (a filterable/sortable list merging invoices, savings reports, and inspection reports via a live query — no new schema) and `/admin/documents/new` (an icon-tile document-type picker plus an upload form, AI-assisted for invoices, manual for the other two, with 5 more planned types shown as disabled "Coming soon"). Went through two rounds of user feedback in the same session: first split from one combined page into the list+`/new` two-route pattern used elsewhere in this app, then visually redesigned (icon tiles, a drag-and-drop `FileDropzone`, tone-colored explainer banners, colored row accents in the listing) after the first version was flagged as "very ordinary looking." Runtime-verified end to end including a real AI-extracted invoice save, with zero regressions on the 5 pre-existing admin pages it sits alongside.

Before that: Phase 5 (S3 file storage) went **runtime-verified against the real bucket** — the user provisioned the bucket/CORS/policy/IAM user themselves, provided credentials, and a real invoice upload was driven through the actual admin UI: presigned PUT to S3 (200), then a genuinely public unauthenticated GET of the resulting object (200), confirming the whole chain (auth-gated presign → direct browser upload → public read) works end to end. Alongside this, the user specified a full document-naming/folder convention (society → month → doc type, `Documents/{Society}/{YYYY-MM}/{DocType}/...`, month always an explicit user selection never inferred) which is now implemented (`src/lib/document-keys.ts`) and wired into all 3 existing upload flows (invoices, savings reports, inspection reports) — `invoiceMonth`/`reportMonth` moved from loose free text to `<input type="month">` as part of this, with a formatting helper (`src/lib/format-month.ts`) keeping existing display sites showing a friendly label. Also added AI-assisted invoice field extraction via Gemini (`src/lib/gemini.ts`), society fuzzy-matching with a quick-create flow, and pre-upload duplicate detection. Before that: split admin logins into their own `AdminUser` table with a named-permission system and built out `/admin/users` into a real two-tab, permission-gated screen (runtime-verified); stood up a staging deployment at `https://stage.firsthing.earth` on `zenovaa`.

## Next Actions

Manually delete the leftover test object in the live bucket (see Current Blockers) — the app's own IAM user can't do this itself (`PutObject`-only, by design).

5 of the 8 planned document types described by the user (meter readings, pre/post-demo reports, legal agreements, gate passes) have **no upload UI or DB schema yet** — only the naming convention is defined for them. Building any of these means designing the schema + a Server Action + a form from scratch, following the pattern in `src/app/admin/invoices/` (or `reports/`) as a template, and passing `society`/`month`/`docType`/`dateLabel` into the existing `FileUploader` exactly as those three do.

The CSV meter-reading upload/processing pipeline the user described — upload a CSV, pick a period + which month it's for, aggregate per-day readings, validate against a per-circuit benchmark (lights × wattage × hours, weighted against prior averages), flag days varying more than ±5%, let the user review/ignore flagged readings, then auto-generate the monthly savings report image — is a **substantial separate feature, fully unbuilt**, explicitly deferred by the user pending the storage convention being settled first. Needs its own design pass (a new schema for raw meter-reading rows, the benchmark/variance calculation logic, a multi-step review UI, and whatever renders the savings-report image) before implementation.

**Open decision, not yet made**: which design_handoff screen to redesign next — the Society Manager dashboard (currently a bare placeholder, no design applied at all), the Inspector's "My tasks" screen (still Supabase-backed, Phase 4 not started, so would mean doing the Prisma port and the redesign together), or further fleshing out the customer dashboard. Needs the user's prioritization call — not picked unilaterally. Whichever is picked, research that specific screen's actual prototype content first (per the IA-mismatch finding above) before assuming it's a simple restyle.

Full Supabase cutover plan (2026-08-05), phases 4-6 in this order, Phase 7 deliberately last:

- **Phase 4 — inspection module** (`inspection/page.tsx`, `inspection/new`, `inspection/history`, plus the shared `inspection-reports/page.tsx` + `[id]/page.tsx` viewer). Fixes along the way: `inspection/new`'s two unguarded sequential inserts become one `db.$transaction`; `inspection/page.tsx`'s 4 round-trip queries collapse to one aggregate query; `inspection-reports/[id]/page.tsx`'s unauthorized-viewer `alert()` gets an actual `return` after it (currently falls through and renders anyway — a real access-control bug, not to be carried forward).
- **Phase 5 — S3 storage: code-complete, blocked on AWS provisioning** — see the immediate action above.
- **Phase 6 — `energy-chart.tsx`'s Supabase Realtime → polling**, same pattern as `water-tanks`' existing `setInterval` poll; also fixes its `society_name`-string scoping (inconsistent with every other page's `societyId`).
- **Phase 7 — one-time data copy from the legacy Supabase project**, table by table, explicit confirmation before each run. Decision (2026-08-05): stays last, after Phases 2-6 are built and verified against seed data — lower blast radius against real customer data. Consider enriching `prisma/seed.ts` with a few extra synthetic societies/tanks/invoices along the way so list/empty-state UI paths get exercised before real data lands. **Blocked on the user supplying the legacy Supabase project's direct Postgres connection credentials** (`.env.local` today only has the anon key, which can't do a bulk table copy).

## Invoice intake: bulk file as document, bulk release to society (2026-09-25) — user-asked

Rows on the intake list can be selected in bulk (`src/lib/intake-bulk.ts` decides which rows take
which action — the checkbox, the bar's counts and the server's per-row re-check all read it):
**File as document** (a needs-review or ready row with a confirmed society and month; the PDF is
filed as a new `invoiceCopy` StoredDocument, or `nonServiceInvoice` when so flagged — never a
month of record, INV-02) and **Release to society** (a filed invoice goes onto the portal's
Documents page; a submitted month goes through the existing `releaseCalculation`). Prompted by
Mapsko Casa Bella: 11 invoices, but no circuit or contract on record, so none can ever be a
savings month. **Filing does not publish** — `StoredDocument.releasedToSocietyAt/ById`
(migration `20260925090000`) gates the two invoice types on the portal, and release is
`requireAccountant()` (CON-33), offered only to an account holding `release_billing`. A
same-number duplicate is refused filing. Verified end to end on dev: 2 filed, invisible to the
society's office-bearer, released, then both visible on the portal.

## Rejecting a society, closing a deal, terminating a contract (2026-09-25) — user-asked

"Give option to reject societies. before/after demo and even after billed... sometimes the contract
gets terminated mid way or even at start without paying a single invoice." Before this, a deal
could only be closed-lost at the demo-proposal decision; a society's status was a free dropdown
with no reason or effect; `ContractStatus.terminated` existed and nothing set it.

**One rule module, `src/lib/deal-close.ts`** (10 unit cases): a deal with no running contract is
closed as lost at whatever stage it reached (the stage kept in `closedLostStage`); a deal with a
contract is closed AND the contract terminated from a stated **last served day**
(`Contract.terminatedOn`). Both billing paths bill a terminated contract up to that day —
`servedUntil()` feeds the existing final-month proration ("one mechanism, both ends"), and nothing
after it; terminating on the start date bills nothing. **Two decisions were the user's**: unpaid
invoices **stay owed and keep being followed up** — only CON-13's automatic suspension stops
(`suspensionApplies`, read in the arrears sweep) since there is no service left to suspend; and
**portal accounts keep read access**. Society-level **Reject / terminate** (operations only)
applies the plan to every deal in one act with one reason; `terminated` left the free status
dropdown and the old action refuses it, so it is only ever set with a reason and a date.
**Reopen** restores each deal's stage and its contract, and is refused once the termination
month has been released (GATE-02). Nothing is deleted. Migration
`20260925100000_close_deals_terminate_contracts` is additive. Verified 12/12 on dev against Ace
City (real contract): preview, server-side refusal with the permission revoked behind the open
dialog, reject, the database state, reopen, and a byte-identical restore.

## Retail customers (2026-09-25) — user-asked

"We also sell some items as retail product to some customers... linked to a customer that can be
or not a society. Create a retail customer from the invoice itself... no portal access." New
`RetailCustomer` (name with a normalised `nameKey`, GSTIN — both unique, duplicates refused;
optional link to a society) and `RetailInvoice` (migration `20260925110000_retail_customers`).
On the intake review, **"This is a retail sale"** swaps the society picker for a retail-customer
picker, with **Create from this invoice** prefilled from the bill-to name, GSTIN and address; the
reader proposes the retail sale itself when a bill-to matches no society but does match a
customer (GSTIN first, then name). Submitting files a `RetailInvoice` under
`Documents/Retail/{customer}/…` — never a month of record, a circuit or a savings figure
(INV-02) — and the duplicate check now covers retail invoice numbers. `/admin/retail-customers`
lists customers with billed and unpaid totals; each customer page lists its invoices. Verified on
dev with an invoice shaped like INV80850065 (Park View Residency): customer created from the
bill-to, a second create refused, submitted, listed, and a second copy caught as a duplicate.

## Inventory & device lifecycle (2026-09-25) — user-asked, researched, three choices the user's

Design and decisions: `docs/engineering/17-inventory-lifecycle.md`. Supplier → purchase (the
supplier's invoice, PDF kept privately under `Inventory/`) → batch (one delivery line, code
`B{YYMM}-{nnn}`) → unit (`{batch}-{nnnnn}`, printed with a QR code). The user chose a **unique
code per light**, **no backfill** of the ~19 running installations, and which items are tracked
one by one (lights, meters, WiFi routers/extenders, SIM cards, tank monitors, actuator valves and
their controllers, float switches), **LAN wire by the metre**, the rest by quantity — seeded by
migration `20260925120000_inventory_lifecycle` (light item types join the catalog by name).
**Stock movements are an append-only ledger**; a serial unit's status/location is written in the
same transaction as the movement. `src/lib/inventory.ts` (10 unit cases) owns codes, allowed
lifecycle moves (a faulty unit cannot be deployed; a deployed one must come back before scrap or
return to supplier; scrapped/lost/returned are final), computed warranty expiry (from invoice or
installation), and ledger balances. Societies become stock sites on first deployment. Pages:
`/admin/inventory` (find by code, what is where, warranty ending ≤60 days, recent batches),
`/receive`, `/setup`, `/batches/[id]` (+ `/labels`, a printable QR sheet), `/units/[code]` (its
whole life). New dependency `qrcode` (server-side SVG). Verified 17 checks on dev: receive, 20
coded units, labels, range deploy, faulty-without-reason and faulty-deploy refused, return keeps
it faulty, timeline, 500 m of 300 m refused, 120 m moved, code search. One defect found by the
check: the "N recorded" message vanished with the form after a bulk move — now kept on the table.

## Tasks (2026-09-25) — user-asked

"A user should be able to create a task and assign it to someone; the auto-assignments from the
deal will work as usual and be part of the same flow; everyone sees a task summary on their
dashboard; a Tasks tab with pending and completed as line items, incomplete by default, all on
selecting All." Built as an extension of the existing **schedule module** rather than a second
system: `ScheduledEvent` gained kind `task`, `description`, `priority`, `allDay`, completion
(`completedAt/ById/Note`), and `societyId` became optional (migration `20260925130000_tasks`).
So the deal's survey visits, replacement days and demo meetings are the same rows and sit in the
same list, and a task with a date appears on the Schedule calendar. `src/lib/tasks.ts` (5 unit
cases): state by calendar day (due later today is not overdue), the dashboard summary, who may
act (assignee, creator, or operations). `/admin/tasks`: Open by default · Completed · All;
Assigned to me · Set by me · Everyone's (operations); create/edit/cancel for tasks, Mark done
(with a note) and Reopen for any. A deal-step entry can be marked done but not edited or
cancelled here — its deal owns it. The Portfolio opens with "Your tasks". Verified 16 checks
across three accounts on dev.

Also (user-asked, same day): an inventory item's **category comes from a managed list**
(`InventoryCategory`, migration `20260925131000_inventory_categories`, seeded from use) with "Add a
new category…" in the dropdown, the item name is picked from the light catalog (or typed), and the
item list and its add form are separate.

## Society members & positions (2026-09-25) — user-asked, researched

A member register per society, separate from portal accounts (`SocietyMember`, `MemberPosition`,
migration `20260925140000_society_members`; the MS-01 `SocietyContact` table was empty and never
used, so it was left alone rather than bent). Name, **mobile required** (normalised to 10 digits,
Indian mobile checked), email optional, position, since, notes. **Positions are a managed list**
(seeded: President, Vice-president, Secretary, Treasurer, AOA member, Technical manager, Facility
manager, Operator; `/admin/settings/positions` adds and hides) and the member form's dropdown ends
in "Add a new position…". **Lifecycle, never deleted**: *End* (date + reason) and *Replace* (the
old member ended and linked by `replacedById` to the successor in the same position); current
members show by default, past ones on request; *Edit* is for correcting a record, and says so.
The same mobile twice among a society's current members is refused. **Portal access from a
member with an email**: authority + the modules they may see, a temporary password shown once;
a second office-bearer is refused (the designation moves by transfer); ending a member offers to
deactivate their login but never deactivates the office-bearer's. The society's existing portal
accounts are offered as "Add as member" suggestions, linked — not imported. Rules in
`src/lib/society-members.ts` (8 unit cases). Verified 13 checks on dev, including signing in to
the portal with the temporary password. **A real defect the check found**: closing one native
dialog fires its own close handler, which wiped the password dialog that had just opened — the
password was never shown. Each dialog's close now clears only its own state.

Also the same day: a **quick-access bar** on the Portfolio (Societies · Live monitoring · Add
stock), and **advances on retail invoices** — a retail sale's payment is Paid / Advance received
/ Unpaid; the advance is prefilled from the paper's own Total − Balance Due, "still owed" is
total − advance, and the customer pages show both (migration `20260925150000_retail_advance`).

## Google Calendar & Meet (2026-09-25) — user-asked, researched

A task with a time, and every other open appointment, goes onto people's Google calendars. The
Schedule tab creates **meetings** with invitees and a Google Meet link. Decision and Google's
documented constraints are in `docs/engineering/18-google-calendar.md`.

**Route.** firsthing.earth is on Google Workspace, so the app uses a Workspace **service account
with domain-wide delegation**, scope `calendar.events` only. It acts as the organizer, and Google
itself sends the invitations. The alternatives were weighed and not chosen: an emailed `.ics` has
no email provider, no Meet link and no reliable updates; per-user OAuth needs token plumbing for
every person. A plain service account cannot invite attendees (Google answers 403), so delegation
is required.

**How it works.**
- **Direction:** one way, app → Google. Only RSVPs are read back.
- **Organizer:** the person who set the entry if their login is on the domain, else a configured
  fallback organizer.
- **Idempotent ids:** the Google event id is derived from the row id, so a push that runs twice can
  never create two events.
- **Sync marking:** the sync writes with `updatedAt` held, so pushing never re-dirties a row.
- **When pushes happen:** tasks and meetings push from their own action. Everything else — deal
  visits, retries, RSVPs — goes through the new `calendar_sync` job every 5 minutes.
- **What does not sync:** history (never-pushed entries more than a day old). Cancelled entries are
  deleted from Google; done entries are left in place.
- **Failures:** a failure is shown on the entry with **Try again**, and the sweep gives up after 5
  attempts.
- **Where things live:**
  - Pure rules: `src/lib/calendar-event.ts` (17 unit cases).
  - Google client: `src/lib/google-calendar.ts` — hand-written JWT/RS256, no `googleapis`
    dependency.
  - DB side: `src/lib/calendar-sync.ts`.
- **Migration:** `20260925160000_google_calendar` adds the sync columns on `scheduled_events`,
  `scheduled_event_attendees`, `google_calendar_config`, `ScheduleKind.meeting` and
  `job_type.calendar_sync`.

**Screens.**
- **Schedule tab:**
  - **New meeting** — date, start, length, colleagues by typeahead, other people by email, agenda,
    society, and Meet on by default.
  - Each meeting shows **Join Google Meet**, **Open in Google Calendar**, and each invitee's answer.
  - The host or operations can **Change** or **Cancel** a meeting.
  - An invitee sees the meeting on their own schedule.
  - A banner says when Google Calendar is not connected.
- **Dashboard:** "Coming meetings" with Join.
- **Tasks:** "on Google Calendar" and the Join link.
- **Settings → Google Calendar:** operations only, save-and-test, key write-only, with the
  Workspace-admin setup steps on the page.

**Limits, stated.**
- Google Meet cannot be embedded in another site, so Join opens Meet in a new tab.
- Edits made in Google Calendar are not read back.

**Verified** in a browser against the stand-in (`GOOGLE_CALENDAR_FAKE=1`), 24/24:
- A bad address is refused by name.
- A meeting is pushed with a Meet link and invitees (a colleague linked, an outsider by email).
- Join appears for the host and the invitee.
- The invitee cannot change the meeting. The server refusal was driven by moving ownership behind
  the open dialog, and it logged `meeting.act_refused`.
- Accepted reads back. A reschedule re-pushes.
- A timed task is pushed with its creator as organizer.
- The sweep pushes a survey visit booked elsewhere and never writes history.
- Cancel deletes.

The real signing path was checked against Google's token endpoint with a throwaway key: Google
accepted the request's form and refused the unknown account. **Not yet run against the real
account** — that needs the Workspace admin's service account and delegation grant.

## Every generated document on company letterhead (2026-09-25) — user-asked

Every system-generated document now wears the company letterhead, modelled on the investor term
sheet: the FirsThing logo top-left, "FirsThing.earth / BlueStonez Trailblazzer Pvt. Ltd."
top-right, and the contact line "FirsThing.earth | BlueStonez Trailblazzer Pvt. Ltd. |
www.firsthing.earth | info@firsthing.earth" as the footer. It appears on screen as the sheet and
on every printed page.

**Where it applies.** One component, `src/components/letterhead.tsx`, used by:
- the pre-installation report;
- the post-installation report;
- the monthly savings report (the same sheet serves the admin page and the portal's savings
  report);
- the printable agreement;
- the portal inspection report.

The company details live in `src/lib/company.ts`. Address and GSTIN are empty until the user
confirms them, and an empty field is not printed.

**No browser header or footer.** The browser's own date, time, title and URL are removed with a
named `@page letterhead { margin: 0 }`. Browsers draw those lines in the page margin, so with no
margin there is nowhere to put them. The page is named so that a label sheet or a list printed
from the app keeps normal margins.

**Rebuilding the margin.** The margin is rebuilt inside the document instead:
- the head and foot are `position: fixed`, which Chrome repeats on every printed page;
- `<thead>`/`<tfoot>` spacers stop content running under them.

**Keeping the monthly report on one page.** The letterhead costs each page about 40 mm, which
pushed the monthly report onto a second sheet. It fits one A4 again because on paper:
- the day rows are tighter;
- the "how the ₹ figure is sourced" note is screen-only;
- the report's own footer is smaller.

**Verified** by printing to PDF at a wide viewport and rasterising every page. The pre-install,
monthly and agreement documents are each one page, the header and footer repeat on page 2 of the
5-page post-install report, and there were no console errors.

**Fix, same day (user-caught, Safari's print preview): a one-page report printed on two pages.**
The first version made the head and foot `position: fixed`. Safari does not repeat fixed elements
on paper, and it keeps its own page margins, so the footer landed on a page of its own.

The head and foot are now the frame table's own `<thead>`/`<tfoot>`, in flow:
- **Chrome** repeats both on every page.
- **Safari** repeats the head and prints the foot once, after the content.

The print spacing was also tightened so that every report still fits one A4 page even when the
browser keeps a 12.7 mm margin on all sides:
- the letterhead's own padding;
- the band pills;
- the fact tiles.

**Verified** by printing each report twice, once with zero margins and once with Safari-like
margins:

| Report | Pages, both ways |
| --- | --- |
| Pre-installation | 1 |
| Monthly | 1 |
| Agreement | 1 |
| Post-installation | 4 (was 5) |

**Letterhead address (2026-09-25, the user's call):** the Noida office — "Office Number 724, 7th
Floor, Office Building Galaxy Diamond Plaza, Sector 4, Gautam Buddha Nagar, Uttar Pradesh 201318"
— is the address for all communications. It is printed as the footer's second line
(`COMPANY.address`), rather than under the name in the header, because a long line there would
wrap and cost every page its height. The monthly report still fits one A4 page with Safari-like
margins, with about 20px to spare.

## Two-way Google Calendar sync (2026-09-25) — user-asked

The 5-minute `calendar_sync` sweep now reads every clean, upcoming app entry back from Google,
from a day ago to 60 days ahead, up to 100 per pass.

**What comes back** (`readBack()` in `calendar-event.ts`, pure, 7 cases):
- a new time — Google's instant is converted to the app's IST wall-clock;
- a new title — a task's "Task:" prefix is stripped;
- guests added or removed on a meeting — never the organizer;
- the event deleted — a task or meeting is cancelled in the app with the reason "Deleted in
  Google Calendar".

A deal appointment deleted in Google is **flagged, not cancelled**: the booking belongs to its
deal step. It shows "Removed from Google Calendar — still booked here", with Try again.

**Who wins a conflict.** An entry edited in the app and not yet pushed is not read back, so the
app's change wins. A read-back marks the row clean at the instant it changes it, so it is never
pushed straight back.

**Also fixed:**
- A date-only deal appointment now goes to Google as all-day (`effectiveAllDay`), not
  midnight–1 am.
- Two overlapping pushes can no longer let a late failure overwrite a success: the write-back is
  conditional, and the sweep skips rows saved in the last 30 s. This was seen on stage, where
  Google rate-limited the second push.

**Verified against real Google on stage** with a throwaway task on the organizer's own calendar,
with no guests so no invitations went out:
- the push created the event;
- moving and renaming it in Google came back into the app;
- a second read changed nothing;
- deleting it in Google cancelled it in the app;
- the test row was removed afterwards.

## Phone scanning for stock (2026-09-25) — user-asked

**Labels.** A label's QR now holds a link, `…/i/{code}`, so any phone's own camera opens the unit
(through sign-in if needed). Labels printed earlier hold the bare code and still work in the
scanner. Set `LABEL_BASE_URL` to the production domain before printing labels that go on lights;
otherwise the link uses this deployment's own address.

**Screen.** `/admin/inventory/scan` (Inventory → Scan) uses the phone camera:
- It reads through the browser's own barcode reader (Chrome on Android), or through `jsqr`
  (Apache-2.0, no dependencies, about 280 KB) loaded only on that screen and only on phones
  without a built-in reader (iPhone).
- Two modes: **Open each unit**, or **Collect for a move** — a list of scanned units, looked up as
  they arrive, then one move recorded for all of them.
- A sticker still in view is counted once. Unknown codes are marked. A code can also be typed, or
  typed by a USB scanner.
- `codeFromScan()` (pure, 3 unit cases) reads a label link, an old bare-code label and a typed code
  alike.

**Verified** with a simulated camera pointed at a printed label, 12/12:
- the printed QR decodes to the unit's link;
- the link opens the unit;
- the camera read the label and looked it up;
- a second scan of the same sticker was not added again;
- two scanned units were deployed in one move;
- open mode navigates to the unit;
- there is no sideways scroll at phone width.

**Defect found by the test:** a successful move emptied the list, which unmounted the form and
took its "N recorded" confirmation with it. The scan screen now keeps the confirmation itself.

## Internal codes removed from everything people read (2026-09-25) — user-asked

"(INV-02)", "CON-20's band", "PER-04's action" and the like no longer appear in any screen text,
hint, message or printed report: 183 strings in 81 files.
- A code that stood for a meaning was reworded to that meaning: "the 60–80% band",
  "the field team's action", "Only one is allowed per project".
- A code that was only a citation was dropped.
- The admin-users team picker no longer shows the persona code.

Code comments and log lines keep their codes, because they are the developer's cross-reference to
the blueprint.

The edit was made with a TypeScript-AST pass over JSX text and string literals only, so comments
could not be touched. `tests/no-internal-codes.test.ts` walks every source file the same way and
fails if a code reaches user-facing text again. Text already stored in the database from before —
for example an old review's closing note — keeps its wording.

## Stock value at cost (2026-09-25) — user-asked

Cost per piece or metre was already captured at receiving; now it values the stock.

**Where the value appears:**
- The Stock overview's "What is where" table has a **Value at cost** column for each office and
  site, plus a total row.
- A **Stock value** tile shows what is held at offices.
- Stock from a batch with no cost is counted and named ("4 without a cost"), never valued at zero.
- A batch's cost can be added or corrected on its page (`setBatchCost`, logged). The batch page
  also shows the batch's total value.

**Rules.** `valueHoldings()` and `refuseUnitCost()` in `src/lib/inventory.ts` are pure, with
2 unit cases.
- The cost is before GST, as on the supplier's invoice; the field's hint says so.
- A negative or absurd cost is refused on the server.
- Units that left — scrapped, lost, or returned to the supplier — have no location and carry no
  value.

**Verified** in the browser, 9/9, against hand-worked figures:

| Check | Result |
| --- | --- |
| Office | ₹6,383 = 15 × ₹185.50 + 300 m × ₹12, with 4 SIMs named as without a cost |
| Ace City | ₹928 = 5 deployed × ₹185.50 |
| After adding the SIM cost | ₹7,383 |
| Negative cost at receiving | refused, nothing written |

**Deploy note, same day:** the stage build ran out of memory type-checking under the 1,200 MB
build heap. The failed build left `.next` without a `BUILD_ID`, so the site ran on the old
in-memory build until the next deploy succeeded. `deploy-stage.sh` now uses 1,600 MB, which fits
the 1.9 GB box with its swap.

## Batch of 2026-09-25 (evening) — user-listed, deployed together

**Inspections reassigned (data, stage only).** All 32 stage inspections now read inspector
"Yogendra", contact `yogendra@firsthing.earth`, filed by his account (`created_by_id`), at the
user's instruction. The update was a direct SQL `UPDATE` on `firsthing_blueprint`, not a migration,
because it is a correction of stage data rather than a rule.

**A light-count change now moves the society's published months.** French Apartment was rescaled
55 → 76 lights from 01-08-2026, and every screen showed the new baseline except the customer
dashboard. That dashboard reads the published (invoice-first) months, which only re-derived when
readings arrived and a line flipped agreed → measured.
- Recording, correcting or voiding a light-count change now re-derives every released
  invoice-sourced month from its effective month on, through `rederiveInvoiceMonthsAfterRescale`.
- A correction starts from the earlier of the old and new effective dates.
- A new version is written only when the figures actually moved (`linesMateriallyChanged`, pure,
  3 cases). As always the invoice is untouched and only the stats version changes (ADR-011).
- The derivation was already rescale-aware (`effectiveBaselineAt`); only the trigger was missing.
- The rescale's own effective date was already 01-08; the "25-09-2026" in the table was its
  recorded-at date.

**Payments: method, UTR, cheque details and copies, TDS.** Migration
`20260925170000_payment_details`.
- **Method:** bank transfer, UPI, cheque, cash or other. A transfer or UPI payment needs its UTR; a
  cheque needs its number, date and bank.
- **TDS:** `tdsAmount` counts towards settling the invoice. An invoice is settled when received +
  TDS covers it (₹1 tolerance), everywhere payments are added up: the invoice page, CON-13's
  arrears sweep and the portal. TDS can be entered as a rate on the pre-GST subtotal, rounded to
  the rupee (2% of ₹14,050 = ₹281).
- **Copies:** cheque copies and TDS certificates are uploaded to the private `Payments/{invoiceId}/`
  prefix, because they carry bank details, and are served by a short-lived signed link.
- Rules are in `src/lib/payment.ts` (pure, 5 cases).
- Verified 11/11. The UTR refusal comes from the server. The invoice reads "Paid" once
  ₹16,298 + ₹281 TDS = ₹16,579. The cheque copy's link serves the file.

**Demo periods.** The user specified this with a worked example. Migration
`20260925180000_demo_windows` adds `pre/postDemoFrom/To` on the circuit.
- **When a period is set,** only its days make the baseline (pre) and the benchmark (post):
  - the pre-installation report shows exactly the pre period;
  - the post-installation report shows the pre period and the post period, and nothing before,
    between or after.
- **When a period is unset,** the old rule stands for that phase.
- The monthly report still reads every day after the replacement (`postDays`); the demo reports
  read `preDays` / `demoPostDays`.
- `demoPhase()` and `refuseDemoWindows()` in `src/lib/demo-window.ts` are pure, with 8 cases
  including the user's own example.
- **Setting the periods** re-derives with `recomputeCircuitFigures(tx, id, { force: true })`, then
  re-derives published months. A forced re-derive:
  - never clears an existing baseline because the new window has no readings yet;
  - never touches a benchmark that came from demos or an agreed override;
  - never pulls an `active_billing` circuit out of billing.
- **Demo mode only:**
  - a day's reading can be added or its value changed (`setDemoReading`). A changed day keeps its
    replaced value; hand-entered days hang off one per-circuit file marked demo-generated;
    billed days are refused.
  - the meter-install and replacement date corrections no longer refuse once readings exist or
    the figures have settled — the figures re-derive instead. Readings left before a moved install
    date stay stored and simply stop counting.
- The same fields apply to circuits whose demo was skipped and that were entered from their old
  reports.
- Verified 11/11 with the example: baseline 12 from 11–15 Aug, benchmark 66.67% from 18–24 Aug,
  both reports holding exactly those periods, and a hand-changed day (12 → 17) re-deriving the
  baseline to 13 and keeping 12 as the replaced value. The reading editor is absent outside demo
  mode.

**Facility management companies.** Migration `20260925190000_facility_management`.
- **Companies:** `FacilityManagementCompany`, with a normalised `nameKey` so that "Sodexo
  Facilities Management Services India Pvt. Ltd." and "sodexo facilities management" are one
  company, and duplicates are refused.
- **Who runs a society:** `SocietyFmEngagement`, one open row per society (partial unique index),
  with a start and end date and an end reason.
- **Who works for whom:** `FmEmployment`, with the person identified by their normalised mobile
  across societies and one open row per mobile (partial unique index). It links to the society
  member record it came from, so a person is tied to both the society and the company.
- **Span rules** (`planSpanChange`, pure, 6 cases): a change closes the old span the day before;
  the same company is no change; the same day as the span began is a correction, not a move.
- **Screens:**
  - Societies → Facility management (list; each company's page shows its societies and people,
    now and past, including where a past employee went next);
  - the new-society form (optional company + since, with a type-to-search picker that can add a
    company inline);
  - a Facility management card on the society page (current, past, change with a reason);
  - "Employed by" on the member add and edit forms (the society's own company listed first), and
    the employer shown on the member row.
- Verified 8/8: duplicate refused; Sodexo 01-04 → JLL 01-09 with history and reason; a member
  employed by the society's company is linked to both; moving employer closes the old span
  "Moved to …" and JLL's page shows the person now at Sodexo.

**UI fixes, same evening (user-caught):**
- **One upload box.** `src/components/file-drop.tsx` replaces the browser's bare "Choose Files" control everywhere it was shown:
  - billing: the Zoho PDF, and payment cheque copies and TDS certificates;
  - deals: KYC files, installation photos, the signed agreement;
  - the inspection photo;
  - readings: monthly, circuit, and commissioning CSVs;
  - documents;
  - the supplier invoice;
  - the portal dispute photo.

  It is a dashed box with an upload icon, "Choose a file or drop it here", and the accepted types. It takes a click or a drop, and lists the chosen file with its size and a remove button. The real input stays in the page (visually hidden) for keyboard use and tests. The meter and intake screens already had their own designed buttons.
- **Billing month page.** Its cards had no inner padding, so text sat against the edge. A padding audit now covers 38 admin pages plus the billing month page. It flags any card with text within 6px of its edge. It caught the old page and passes the fixed one.
- **Facility management date field.** The society's facility management change form showed "No company since" before any company was picked. The date now appears only when there is something to date:
  - with a company picked, it reads "Running it since";
  - when clearing the current company, it reads "<Company> stopped on", meaning their last day, and saving records that.

  Save stays disabled until there is a change.

**Demo readings on a circuit already past its demo (2026-09-25, user-caught on French Apartment).**
French Apartment was commissioned before the system: meter 04-11-2025, replacement 14-11-2025,
benchmark 64.36% from its paper demo. The reading upload derived its step from the circuit's
state, which was "benchmark confirmed", so it only offered dates from the last monthly reading
onward (23-09-2026). With a single date range and no way to say which readings these are, the Nov
2025 demo readings could not be entered.

**The upload now asks what the readings are for:**
- **Before installation** (demo): from the day after the meter to the day before the replacement.
- **After installation** (demo): from the day after the replacement.
- **Ongoing monthly readings.**

The circuit's current step is marked as such. `circuitReadingWindow` takes an explicit `kind`.
When a demo period is set, the before and after choices are held to exactly that period. The same
window is enforced on the server in `deriveReview`, and `previewCircuitReadings` and
`commitCircuitReadings` take `targetKind`.

**Saving demo readings** re-derives the baseline and benchmark from them (a forced recompute), and
the published months follow, as they do after a light-count change.

**Which source wins**, decided here:
- once demo periods are set and hold readings, those readings produce the benchmark and the paper
  report's demos step aside;
- an agreed override still wins over both.

**Finding the periods.** When no demo period is set, the upload says so and links to the Demo
periods box (`#demo-periods`).

**Verified** 12/12 on a copy of French Apartment's situation:
- the upload asks what the readings are for;
- before installation is valid 05-11 → 13-11-2025, narrowing to exactly 06–12 Nov once the period
  is set;
- the review offered exactly the 7 days in the period;
- the baseline became 24 and the benchmark 66.67% (1 − 8/24), from the readings instead of the
  paper demo;
- the 213 monthly readings were untouched.

## Stored readings are listed by demo period (2026-09-25) — user-asked

"As the post installation period is clearly mentioned, the system should show only that period's
readings in the post installation section, and similarly a pre installation section." The circuit
page's stored-readings list still sorted days by the old rule (everything after the replacement =
post-installation), so a set post period was ignored there while the figures honoured it.
`readingSection()` (`src/lib/demo-window.ts`, 3 new unit cases on the user's own example) now
decides the section: a set period is the only source of its section; everything else is listed
under "Other readings — outside the demo periods"; the install and replacement days are listed
nowhere. Without periods the old rule stands (and post-replacement days are monthly readings when
the benchmark came from the demos or an override). "Clear & start over" reads the same rule, so it
clears exactly what its section shows. The other-readings average carries no savings figure when
it spans both sides of the replacement. Verified 8/8 in a browser: 5 / 7 / 13 days under pre /
post / other for 11–15 and 18–24 Aug, the old rule back once periods are cleared.

## Meter readings by meter, a dated meter history, per-demo commissioning (2026-09-26) — user-specified, researched first

**The ask**: raw readings stored hourly against the meter's permanent device id; a history of where
the meter was (society, circuit, from, to); readings falling into buckets by date alone (a demo's
pre period, its post period, monitoring from the contract start); demo reports holding only their
periods' days; the demo data typed into the database for the imported societies cleared and redone
in the app; the commissioning steps kept, editable until the demo is shared with the society (always
in demo mode, otherwise only by special request). Sixteen decisions were put one at a time; the
plan is at the top of this conversation's record and the choices are restated here where they bind.

**Measured against the industry before building** (IPMVP, FEMP 4.0/5.0, ASHRAE Guideline 14, MDM /
IEC CIM): the plan matched — raw interval data per permanent meter id, an effective-dated
meter→metering-point history with no gaps or overlaps, explicit baseline and reporting periods,
edits versioned with the raw read untouched. Two adjustments came from it: periods lock when the
report is shared (IPMVP's "fixed in the M&V plan"; changing them after seeing results is the
cherry-picking risk), and span assignment edits history entries rather than moving readings.

**The model now:**
- `MeterHourlyReading` (per meter) is the only raw store. `MeterInstallation` is the only record of
  where a meter was; `MeterDevice.circuitId/societyId` is a cache of the open entry. Every history
  entry names a circuit; hours no entry covers stay on the meter and feed nothing.
- **A demo owns its commissioning** (`CircuitDemo` gained the meter, load test, periods,
  replacement, combine rule, lock and origin). Its steps: eligibility → meter & load test → install
  gate pass → pre period & readings → schedule/assign the replacement → replacement → completion
  gate pass → post period & readings (`src/lib/demo-steps.ts`). A demo's days live in its own table,
  filled from the meter through the history or typed by hand (the meter figure kept beside a typed
  one), and count only once a person accepts them — versioned in `CircuitDemoAcceptance`, with
  "changed — re-accept" when a day moves afterwards.
- **One writer** of the circuit's cached baseline, benchmark and state: `resyncCircuitFigures`
  (`src/lib/circuit-figures.ts`). A second demo on different lights adds to the baseline; on the same
  lights it averages; the benchmark is the mean of the demos' percentages either way (Urban Casa's
  signed 66.72%). An agreed override still wins.
- **Monitoring rows** (`MeterReading`) run from the billing start (the certificate, else the
  contract's term start) and are a projection of the meter store through the history
  (`src/lib/monitoring-projection.ts`). The monthly upload fills days no meter covers; the meter
  wins a clash and the upload's value is kept on the row. The circuit-page CSV upload is gone.
- **The lock**: a demo in a shared demo report is read-only unless demo mode is on, or operations
  unlocks it for 24 hours with a reason (a job relocks it). Every edit writes `ChangeLog` with the
  old value. History edits and span assignment on the meter page are demo-mode only; a released
  bill's days never move.

**Data** (migrations `20260926090000` additive, `20260926100000` data, `20260926110000` drop):
the imported (`bf-`) demos, demo readings and demo reports are deleted (offers' pointers nulled
first); the imported circuits, contracts, invoices, meter history and figures are kept and read
"Agreed figure — demo pending re-entry" until a demo is redone. Every app-made circuit's
commissioning moved onto demo 1 with its days and accepted sets; the post period is the first run
of days whose mean reproduces the stored benchmark, which a read-only pass on stage showed matches
14 of 17 circuits exactly (one kept its paper demo's recorded figures; one baseline had averaged
days from before its meter and is corrected). `scripts/rebuild-demos-and-monitoring.ts` then
re-derives every circuit through the single writer (printing any drift) and rebuilds monitoring.

**Also fixed**: the portal's hourly meter view now shows a reused meter's hours only from the stays
at the viewer's own society (INV-05).

**Verified**: 1,056 unit tests; in a browser 25/25 on one demo walked through every step against a
test meter's hours (5 pre days → baseline 24, 7 post days → 66.67%, reports holding exactly the
periods, the report auto-generated with the demo's id, locked once shared, the lock refused by the
server behind an open form and logged, unlock logged); 12/12 on the meter history editor (a split
around an open entry, the last day inclusive, a correction logged with its reason, unassigned days
counted); 18/18 smoke across the admin and portal screens it touches.

## A circuit's light-count history, and a demo report that is only the demo (2026-09-26) — user-asked

**Light-count history.** The portal's "Your circuits" card and the Electricity page now show each
circuit's count as stages. The first stage is the count at the demo, running from the demo's
start until the day before the first change, with the demo's own period named inside it. Each
later stage is one light-count change, with its own from/to dates, and the last stage is marked
**Current**. Each stage also states:
- the baseline for that many lights (the rescaled figure, INV-07);
- the benchmark;
- the most the circuit may draw and still meet the benchmark, which is baseline × (1 − benchmark).

The stages are built by `lightCountStages()` in `src/lib/light-count-history.ts` (pure, 6 cases),
which follows the same replay rules as `benchmark-rescale`: voided events never count, and events
apply in date order. French Apartment reads 55 lights 04-11-2025 → 31-07-2026, then 76 lights
from 01-08-2026, current.

**The demo report is the demo.** `DemoReportView` now shows the demo's own light count and only
the demo's days. The layout was rebuilt because it wasted space:
- one headline band with the agreed saving, a before/after bar on the demo lights, and the
  society-wide figure;
- the demo's before and after periods with their day counts;
- a chart of the demo days beside the table behind it.

The per-circuit table now appears only when a report has more than one circuit.

A report generated before 2026-09-26 still carries whatever count it was generated with
(French Apartment's shared v4 says 76), because reports are versioned. Regenerating gives the
demo's count.

**Fixed in passing: letterhead tables.** The letterhead's screen rule `.lh-frame tr { display:
block }` matched every table row inside a letterhead document, which misaligned headers and
columns in reports. It is now scoped to the frame's own rows (`.lh-frame > * > tr`).

Verified in a browser, 12/12, on a fixture shaped like French Apartment, and the fixture was
removed afterwards.

**Same day, two follow-ups (user-caught):**

- **The portal showed the oldest shared report.** The dashboard picked one report per deal by
  building a `Map` from a list sorted newest-first. A Map keeps the last value written for a key,
  so it kept the oldest version. French Apartment's society was being shown v2: 212 monitoring
  days, 9.30 kWh/day, 76 lights. The dashboard now keeps the first report it sees for each deal,
  which is the newest.
- **Readings for the monitoring period, not the demo (corrected the same day).** A first cut put
  year → month tabs on the demo report's own days. That was a misreading, and it was reverted:
  the demo report keeps its before and after days side by side.

  What was asked for is a separate "Readings since billing started" section on the portal
  dashboard (`src/components/monitoring-readings.tsx`). It covers the period after full
  installation, from the billing start. Its main section holds:
  - "Before FirsThing", as one figure: the baseline in force, for the light count in force that
    month;
  - the month's average;
  - the saving against the agreed figure.

  Below that the readings are one list with no before/after split, picked by year and then by
  month, with the benchmark ceiling drawn on the chart. The current year and month always exist
  as tabs and open active. When the current month has no readings yet, the section says so and
  offers the latest month that has them.

**The deploy runs on the server.** Three deploys in a row lost their SSH connection during
`next build`, which killed the build and left stage with no build. The deploy is now split:
- **`scripts/stage-deploy-remote.sh` does the work, on the server:**
  - takes a size-checked backup;
  - installs, migrates, generates and builds, then restarts both processes;
  - refuses to run if another deploy is already running (flock);
  - checks that the build left a `BUILD_ID` and that login answers 200;
  - ends its log with `DEPLOY_DONE <commit>` or `DEPLOY_FAILED <reason>`.
- **`scripts/deploy-stage.sh` only triggers it, from the laptop:**
  - pushes the branch;
  - has the server check out that commit, so the server runs that commit's copy of the script;
  - starts the server script with `setsid nohup`, so it keeps running when the connection drops;
  - follows the log, reconnecting until it sees the done or failed line.

  `--follow` reattaches to the latest deploy's log.

**Demo report: printable from the back office, and one page on paper (same day, user-caught).**
- **Back office.** The back office's report screen had no way to print or download the report.
  It now has "Print / save as PDF" on the current version and a print link on each earlier
  version. Both open `/admin/pipeline/[id]/report/[reportId]`, which is any version, draft or
  shared, on the letterhead.
- **One document component.** The society's portal and the back office both render the same
  `DemoReportDocument` component, so the two printouts cannot drift apart.
- **Single page.** The report printed on two pages. On paper the report column is narrower than
  the width at which the headline band and the readings sit side by side, so both stacked and the
  readings moved to page 2. Print now forces both side by side, and the spacing is tighter.
  Verified one A4 page from both the portal and the back office, with zero margins and with
  Safari-like 12.7 mm margins.

**Demo report fills a portrait A4; the portal dashboard is laid out mobile first (same day,
user-caught).**

- **Print layout.** The report's screen layout shrunk onto paper read as landscape and left half
  the sheet empty. On paper it now runs top to bottom:
  - the two headline figures side by side;
  - the before/after comparison full width;
  - the before and after periods;
  - a full-width chart (a separate print-sized SVG);
  - the day table at a readable size.

  The print rules are under `.report-sheet .demo-report` in `globals.css`. They are specific
  enough to beat the container-query columns, which still match at print width. Measured at
  1025px against A4's 1123px, so it stays one page even with Safari's 12.7 mm margins.
- **Dashboard.** Every card is in one column on a phone, in reading order:
  1. the savings trend
  2. your circuits
  3. billing
  4. the monitoring readings
  5. the inspection and tanks
  6. recent activity
  7. the demo report

  From xl the cards split into a main column (the two charts) beside a side column of compact
  cards, with the demo report full width underneath. The column wrappers are `display: contents`
  below xl, which lets one `order` sequence interleave the two columns on a phone.

  The "Quick actions" card is gone. It repeated the sidebar's links, was already hidden on
  phones, and was the tall card that left the trend card half empty.
- **Monitoring readings made compact, and offline days kept out.** In the monitoring card the
  chart now runs full width, and the month's days sit below it in columns: two on a phone, up to
  four on a wide screen, reading down each column. The old layout put a 31-row table beside a
  short chart. A 0 kWh day is the vendor's mark for an offline meter, so it shows as
  "no reading" and is left out of the average. Averaged in, a dead month read as "100% saved"
  (CON-45's check-the-meter rule).
- **Safari printed a blank second page, and the print was pale and misaligned (user-caught).**
  - **Blank page.** Only the letterhead element carried the named `letterhead` print page, so
    the wrappers around it sat on the default page. A change of page name forces a page break,
    and the empty tail after the report became page 2. A printout that holds a letterhead is now
    on the letterhead page throughout (`html:has(.letterhead)`), and nothing beside the
    letterhead takes space on paper. On every letterhead page that neighbour was already only the
    toolbar, which never prints.
  - **Slack.** The page measures 969px of A4's 1123px. It stays one page in Chromium with
    20 mm margins on every side and backgrounds off.
  - **Colours.** The letterhead asks browsers to print its colours, so Safari keeps the
    before/after bars and the legend.
  - **Pale text.** Secondary text washed out on paper, so inside the letterhead the muted and
    subtle greys print near-black. The result was checked in greyscale.
  - **Alignment.** The period line, the chart and the day table share one before/after split:
    before in the left half, after from the midpoint, marked by a dashed divider in the chart.
    The table uses fixed 30/20/30/20 columns, and the period labels are inset to match its cells.

## A society with no tanks sees what it is missing, and can contact us (2026-09-26) — user-asked

The portal's water page used to show "No tanks connected yet". For a society with no tanks it is
now a short pitch (`src/app/portal/tanks/water-pitch.tsx`), laid out in the order a committee
decides:
1. **The problem they already have:** overflow wastes water and the electricity used to pump
   it, pumps run dry, and pumps are switched by hand.
2. **Proof from their own account:** the society's own published lighting saving, where there is
   one.
3. **The two offers:**
   - tank monitoring with automatic flow-control valves, for zero overflow;
   - complete pump-room automation, which is option 1 plus an automatic pump controller,
     dry-run protection, and VFDs where the pumps need them. This one is marked recommended.
4. **How it works:** ask → we visit → you decide → we install.
5. **A contact form, plus tap-to-call and tap-to-email links.** Manish Jhamb 9811322159 and
   Gomti Mishra 8510869322; info@ and gomti.mishra@firsthing.earth. The contacts live in
   `SALES_CONTACTS` in `src/lib/company.ts`.

**Claims.** The copy makes no claim the product cannot back: no invented percentage and no
"free survey". The automation runs on the controller on site, and the portal only shows it
(INV-08).

**The contact form lands in the back office.** Messages go on the existing request desk as a new
ticket type, `enquiry`, shown as "Sales enquiry" (migration `20260926140000_ticket_enquiry`). So
admins see them on `/admin/tickets` and in the notification bell. Details:
- Any member who can see the water page may send one, because an enquiry binds the society to
  nothing.
- A 10-digit mobile number is required, and it is checked on the server.
- A society cannot open a second water enquiry while one is open. The page then says the message
  was sent, and when.

**Dashboard.** It shows a short teaser linking to the water page for a society with no tanks.

**Verified** 11/11 on dev, and the test enquiry was removed afterwards.

## Two portal touches (2026-09-26) — user-caught

**Demo report legend.** In print, the readings table moves below the chart. The "Before replacement / After replacement" legend used to stay in the heading's right corner, away from the chart it describes. It now sits directly on top of the chart as two columns, each over its own half. It shows only the sides that have days.

**The water enquiry fills in the member's mobile.** Portal logins store no phone number; the society's member register does. The form is prefilled from one of two records:
- the current member record linked to the login;
- otherwise, a current member of the same society with the login's email.

An ended member's number is never used. The field stays editable, and a line under it says where the number came from. Verified 7/7 on dev.

## Unreplaced fixtures are excluded from the benchmark (2026-09-26) — user-specified

**The ask.** On the replacement step, a circuit showed "7 × Street light 50W — No compatible
device mapped" beside 93 tubes. The user asked for a way to exclude such devices from the
benchmark. Their load comes off the meter's daily averages when benchmarking, and the reports
say so clearly.

**The flag already existed.** `CircuitDevice.excludedFromCalculation` was set at the survey
(CON-16's 2026-08-26 amendment), and `excludedDailyKwh()` existed. Nothing that computed a saving
read either, so the figures were all gross.

**What changed:**
- **The replacement step.** Every line now offers **"Not replaced — exclude from the
  benchmark"**, and the survey's own flag preselects it. An excluded line needs no device, count
  or wattage. It states "Stays on the circuit · X kWh/day subtracted", and the form totals the
  subtraction. Excluding every line is refused both in the form and on the server. The flag moves
  with a `ChangeLog` row.
- **One rule: saving = (before − after) ÷ (before − excluded).** It lives in `savingsPct`,
  `demoSavingsPct`, `periodSavingsSummary` and `deriveCircuitFigures`, and it is applied at every
  caller:
  - the circuit figures writer (so the benchmark);
  - the demo report builder and the offer reconciliation;
  - the demo-monitoring board;
  - live monitoring (list and circuit);
  - the portal's electricity figures;
  - the band alerts;
  - the circuit reports.
- **The monitoring figures subtract the load too, deliberately.** A net benchmark judged against
  gross monitoring months would raise false out-of-band alerts on every circuit carrying
  unreplaced lights.
- **The baseline itself stays what the meter measured.** Days are read by the same meter, and the
  subtraction happens when a saving is taken.
- **The demo report:**
  - the agreed saving is a share of (baseline − excluded);
  - the saving is extrapolated by the lights actually replaced (represented ÷ replaced) — an
    unreplaced street light is not part of the population the metered tubes stand in for;
  - a "Lights on the circuit that were not replaced" section names them and shows the working.
- **The post-installation report** says the same in its result line and lists the line as "Not
  replaced — excluded from the benchmark".
- **The circuit's inventory** marks the line, and the folded card states the excluded kWh/day.

**Found while testing: the meter load check was wrong for mixed fixtures.** It compared the
displayed load with lights × the circuit's one wattage. A circuit of 93 × 20 W plus 7 × 50 W
expects 2,210 W but was checked against 2,000 W, so it failed at 10.5%.
`expectedDisplayedLoadW()` now sums the inventory whenever it describes the demo's lights, and
the meter form states that sum. Excluded fixtures count here, because the meter sees them.

**Verified:**
- 32/32 in a browser, walking a whole demo on a fixture (93 tubes plus 7 street lights at 12 h,
  4.2 kWh/day). The benchmark came out at **60.61%**: (24 − 12) ÷ (24 − 4.2). The gross figure
  would have been 50%. The baseline stayed at 24, both reports name the lights and show the
  working, and the demo report's extrapolation factor is 930 ÷ 93.
- 10 new unit cases.

**Stage.** Three circuits already carry survey-excluded lines: Aditya Mega City, Gaur Saundaryam
and Arihant Arden. None moves on deploy. Two have no accepted demo, so they keep their agreed
figures. Aditya Mega City's demo is mid-way, and its benchmark is an agreed 64% override. This
change is what reconciles that 64% with the 58.48% its readings gave when measured gross.

## The portal greeting (2026-09-26) — user-caught: "Good day, The"

Portal logins are sometimes named after the society ("The Hyde Park"). Taking the first word
greeted an article. `greetingName()` in `src/lib/greeting.ts` (4 cases):
- a login named after its society, or with no name, greets the society in full;
- a person is greeted by first name;
- a title or article ("The", "Dr.", an initial) is never used on its own.

Verified in a browser.

## A duplicate demo can be removed; a mistyped count corrected on a locked inventory (2026-09-26) — user-asked

**Removing a demo.** On the demos table, operations get **Remove** beside Reject, and must give a
reason (`removeDemo`).
- **Reject vs Remove.** Rejecting keeps a demo on the table as one that does not count. Removing
  takes a demo started by mistake or duplicating another off the table.
- **The record stays.** Nothing is deleted: the row is soft-voided with who, when and why, and
  its days and change log stay. It is listed under "N removed demos — kept on record".
- **What else moves.** Its booked replacement day is cancelled, any open out-of-band review is
  resolved, and the figures re-derive without it.
- **Shared reports.** A demo in a report shared with the society has to be unlocked first, as for
  any edit.
- **Freeing a slot.** Demo numbers are never reused, but the three-demo cap now counts demos still
  on record, so removing a duplicate frees its slot.

**Correcting a count that was typed wrong.** The locked inventory used to say "Contact an
administrator", and no route to one existed. Operations now get **Correct count** on each locked
line (`correctLockedCount`), with a reason required.
- **What follows the correction.** The plan is `planCountCorrection` in
  `src/lib/count-correction.ts` (3 cases). The wrong figure is fixed everywhere it was carried:
  the line, the replaced count on that line, the circuit's metered count, and each demo that
  metered that total. A figure that merely coincides is left alone.
- **The record.** Every old value goes to the change log.
- **Shared reports.** A carrying demo in a shared report must be unlocked first. The refusal names
  it.
- **Distinct from a light-count change.** A real change in the lights is still recorded as a
  rescale, which keeps the old count for the time before it. The dialog says so.

**Transactions: one default.** Removing a demo failed on dev with "expired transaction": the
figures resync ran 8 seconds against Prisma's 5-second default. `db.ts` now sets a 60-second
timeout and 20-second maxWait for every interactive transaction, instead of a timeout remembered
at each call site. Several demo actions had the same exposure.

**The portal greeting's second line** now names who is signed in: "You are logged in as <name>
(<email>) · committee". With no name on the account it shows the email alone. (The first cut showed
only the email for a login named after the society, and the user corrected it the same day.)

**Verified:** 18/18 in a browser on a fixture with demos at 55, 63 and 63 over a 63-light
inventory:
- the correction was refused while demo 2 was in a shared report, with nothing written;
- once allowed, the count went 63 → 55 on the line, the circuit and demos 2 and 3, with four
  change-log rows;
- demo 3 was removed with its reason, its day cancelled, it is listed as removed, and a new demo
  can start;
- a non-operations remove was refused on the server and logged.

The greeting check passed 2/2.

**Same day — a demo's light count can be changed in demo mode (user-asked).** Every demo row on
the demos table now has a **Change** control beside its light count, but only in demo mode
(`setDemoLightCount`). It writes the old value to the change log and re-derives the figures.

The demo-mode rule is enforced on the server. Switching demo mode off behind the open page makes
the click fail with a stated refusal, and nothing is written.

Outside demo mode a demo's count stays fixed; a count typed wrong goes through "Correct count" on
the inventory.

Verified 7/7 in a browser.

**Same day — before go-live, deleting a demo leaves nothing behind (the user's call).**
- **In demo mode:** Remove deletes a demo completely (`purgeDemo`). This removes:
  - the demo's days, accepted sets, gate passes, booked visits and reviews (by cascade);
  - every change-log line about it;
  - its id from any demo report.

  Figures re-derive. A demo removed earlier gets **Delete completely** in the removed list.
- **Why demo mode:** production runs without `DEMO_MODE`, so there Remove stays the soft,
  recorded removal above.
- **One deliberate exception:** the meter's own installation history is left alone. It records
  where a physical meter was, which stays true whichever demo recorded it.

Verified 8/8 in a browser.

## Societies list: filters as you type, sorts by any header (2026-09-26) — user-asked

- **Loading.** The page loads every society once. `SocietiesTable` filters as the user types:
  every word must appear in the name or location, in any order. There is no Search button any
  more.
- **Status chips.** They filter without a reload and count what matches the search. The search
  and status are written to the address with `replaceState`, so a filtered view is still a link
  that can be shared.
- **Sorting.** Every header sorts on click. Text starts A–Z; figures and dates start from the far
  end. A row with nothing in the sorted column sinks in both directions.
- **Default order.** Newest first by the new **Billing from** column. That column is the earliest
  billing start of a contract that has run (the completion certificate's date, else the
  contract's term start — the same rule invoices bill from). Where billing has not started, it is
  the date the agreement was signed, marked "agreement signed · not billing yet". Societies with
  neither date come last.
- **Where the rules live.** `src/lib/society-list.ts` (4 cases).
- **Verified 11/11** in a browser, including the default order against an independent SQL of the
  same rule.

**Also:** the removed Hyde Park demo 3 ("Duplicate") was deleted from stage at the user's request,
with its two change-log lines. It was the only removed demo on stage.

**Same day — what "active" and "paying" mean (the user's definitions).**
- **Active** means billing has started: the earliest billing start of a contract that has run is
  today or earlier. It does not mean the stored status was set when the agreement was executed.
- **Paying** means at least one bill payment has been recorded (money or TDS) against a bill that
  was not voided.
- **Suspended and terminated** stand as recorded.
- **Prospect** is everything before billing starts.

`societyStanding()` (3 cases) and `loadSocietyStandings()` decide these once. The societies list
has chips All · Prospect · Active · Paying · Suspended · Terminated, and its status column shows
"paying" or "no payment yet" under Active. The Portfolio's Societies tile counts from the same
loader.

Verified on dev (14 active, 0 paying, 8 prospect, each matching independent SQL).

## Kept fixtures come off the saving by the right rule, and every screen says how (2026-09-26/27) — user-specified

**The report.** On the Hyde Park demo circuit, 55 of 63 tubes were replaced and 8 kept. The
post-install step still showed 57.6% for a 12.14 kWh day against a 28.66 baseline. That is the
gross figure, as if all 63 had been replaced.

**The rule, in the user's words:** X = before ÷ 63 × 8, and the saving is
(before − after) ÷ (before − X). The user wrote "÷66"; the circuit has 63 lights, and 63 is used.
A follow-up message added: when the kept item is not the same kind (a street light, fan or TV),
its theoretical draw is what comes off.

**Two defects fixed:**
1. The day-by-day Saving column, and every other day-level figure, ignored the kept lights.
2. The deduction built the day before took the kept lights' rated draw (8 × 20 W × 24 h = 3.84).
   The user's rule takes their share of what the meter measured (28.66 ÷ 63 × 8 = 3.64). The
   meter saw what they really drew, so the measured share is the better figure.

**The model** (`exclusionOf` / `excludedKwhAt` in `src/lib/circuit-load.ts`):
- **Kept like-lights:** fixtures of a type that is being replaced elsewhere on the circuit. They
  come off as a share of the measured figure.
- **Different items:** everything else comes off at its rated draw.
- **With both on one circuit:** X(B) = fixed + (B − fixed) × share, where B is the before figure
  or the baseline in force. The share is by rated load within the like group, which for identical
  fixtures is exactly kept ÷ lights.
- **What counts as kept:** an excluded line, or the part of a line not replaced when the
  replacement recorded fewer lights than the line holds.
- **The stored baseline stays what the meter measured.** The deduction is applied wherever a
  saving is taken.
- **Extrapolation:** the saving is extrapolated from the lights actually replaced
  (`replacedLightCount`). Every kept fixture comes off when the inventory is the metered lights;
  otherwise only kept like-lights do.

**Where it applies** — every figure that takes a saving:
- demo figures, the circuit benchmark and the out-of-band review;
- the demo readings table's per-day Saving column and its summary;
- the pre-/post-installation and monthly reports, and the demo report (its agreed saving and its
  extrapolation);
- offer reconciliation;
- demo monitoring, live monitoring (list, circuit page, each day), the meter page's period
  comparisons, and monitoring projection flags;
- band alerts;
- the portal's month, society total, daily chart "% saved", monitoring readings, and light-count
  history ceiling (`benchmarkCeiling`);
- invoice-month stats: day classification, measured %, and the per-light baseline, which is now
  the replaced lights' baseline;
- the deviation review, which is phase two.

**Explanations.** `describeExclusion()` and `<ExclusionNote>` give the same sentences everywhere:
the post-install step, the demos table, both reports, the demo report, live monitoring and the
portal's Electricity page. The Hyde Park wording reads: "8 of the 63 Tube light 20W were kept,
not replaced … 28.66 ÷ 63 × 8 = 3.64 kWh/day" and "Saving = (28.66 − 12.53) ÷ (28.66 − 3.64) =
64.5% — the saving on the 55 lights that were replaced". The replacement form says which of the
two rules applies to each kept line.

**Verified:**
- 15 unit cases on the user's own numbers: 28.6633 / 12.53 gives 64.47% on the replaced lights,
  against a gross 56.29%.
- Two full browser walks. The Hyde Park shape gave a benchmark of 74.45% against a gross 65%, with
  the explanation, the per-day figures and both reports checked. The street-light shape gave
  60.61%, with extrapolation by 93. Fixtures were removed.
- Total: 1,095 unit tests.

**On stage.** Hyde Park's demo has its post days typed but not yet accepted. The readings table
shows the net figures at once, and accepting records the net benchmark. Its agreed override
(64.47%) still governs billing. Published invoice months keep the figures they were released with
until they are re-derived.

**Same day — the kept lights can be seen and changed (user-asked: "I don't want hardcoded values").**
Nothing was ever fixed at 8. The kept lights are whatever the replacement recorded, line by line.
What was missing was any way to see or change that:
- **The done Light replacement step** now shows each inventory line with Replaced and Kept, and
  has **Correct what was replaced and kept**. It reopens the replacement form prefilled.
  - "Replaced" is a count up to the line's size, and anything fewer is shown as "N kept".
  - A whole line can be marked kept.
  - Saving re-derives the figures, and each changed count is logged with its old value.
- **The load inventory** explains why a kept line exists and where to change it, and marks
  partly replaced lines "· N kept".
- **The agreed-override line** now shows the live measured figure next to the recorded reason.
  That reason is text written when the override was set; Hyde Park's still quoted the deleted
  paper demos' 56.28%.
- **The pre-/post-installation reports** are buttons, stating that they are built from the
  accepted days each time they open, so there is never anything to regenerate. Before the days
  are accepted, the step says the report opens once they are.

Verified in a browser: kept 8 → 9 on the Hyde Park shape re-derived the benchmark to 75.83%, and
every explanation said 9 of 63.

## A rescale entry can be removed before go-live; the society gets both installation reports (2026-09-27) — user-asked

**Removing a light-count change.** `removeRescaleEvent` (operations, **demo mode only** — outside it
the answer is "void it instead", the soft path that keeps the record) deletes the entry outright,
restores the circuit's metered count from the entries that survive (or the removed entry's own
"previous" count when none do), clears any correction link pointing at it, and re-derives every
published month from its effective date — the same trigger a record or void runs, so every figure
that read the rescaled baseline (live monitoring, the portal, invoice-month stats) follows.
Verified in a browser: refused outside demo mode; in demo mode removed, count back to 55.

**The society sees the pre- and post-installation reports.** The two report bodies became shared
documents (`reports/pre-install-doc.tsx`, `post-install-doc.tsx`) rendered by both the admin pages
and new portal pages `/portal/reports/{pre,post}-install/[demoId]`. The portal may open a demo's
reports only when that demo is in a **shared** demo report of the viewer's own society
(`src/lib/portal-demo-reports.ts`, INV-05), under the `documents` grant. Linked from the dashboard's
demo-report card and a "Demo reports" card on Documents. These reports are live — built from the
accepted days on every open — so there is nothing to regenerate. Verified 8/8: not openable before
sharing, both links present, both open with their figures, listed on Documents, another society
gets not-found.

**The Electricity page blanked on Hyde Park (user-caught).** Two causes. (1) The headline month was
taken from the newest stored day even when excluded — 1 September was a 10-of-24-hour partial, so
the page headlined an empty September; it now takes the newest *counted* day. (2) A completion
certificate recorded on 26-09-2026 (signed-on defaulting to today) set billing start 27-09-2026,
which outranks the contract's 06-07-2025 term start, so monitoring starts today and none of the 190
days count. A certificate cannot be corrected in the app; the date is the user's to supply.

## Installation dates can be set and corrected (2026-09-27) — user-caught on Hyde Park

**The report**: a batch recorded after the fact read "submitted 26-09-2026", the society's approval
"on 26-09-2026", and the certificate "Signed 26-09-2026 → billing starts 27-09-2026" for an
installation billed since July 2025 — with no way to choose those dates or change them afterwards.
The certificate's billing start outranks the contract's term start, so it also blanked the
society's Electricity figures (monitoring started "today").

**Setting it right the first time**: the batch form asks for the **date of the work**, defaulting
to the planned day when that day is past; the server refuses a future date.

**Correcting it later** (`correctBatchDates`, `correctCertificateDate`, one "Correct the dates"
control per batch and one on the certificate, closed until asked for):
- **Who** (`refuseDateCorrector`, the user's rule): in demo mode, anyone doing the data entry
  (field or operations), reason optional; once live, **operations only, and a reason is required**
  — the "special request". An approve-a-request flow for non-operations staff is not built.
- **Order** (`refuseInstallationDates`, pure, 7 cases with the demo/live rules), checked against
  the state *after* the correction: nothing in the future, an approval never before its work, the
  certificate never before any day's work and approval — and the refusal says which day to correct
  first.
- **The certificate carries billing with it**: billing start and the first month's proration are
  recomputed; monitoring is re-projected and released invoice months are re-derived from the
  earlier of the two starts (new versions only where figures move). Moving billing start *later*
  past a month already released to the society is refused (GATE-02).
- Every old value goes to the change log with the reason.

**Verified 12/12 in a browser** on a fixture shaped exactly like the report, on Hyde Park's deal:
the preview reads "Billing then starts 06-07-2025 — 26 of 31 days"; moving the certificate before
day 1's recorded dates is refused, naming the day, with nothing written; in demo mode the batch
moves to 04-07-2025 with no reason asked, both old values logged; with the admin's demo switch
turned off behind the open page, a blank reason is refused by the server; with a reason the
certificate lands at 05-07-2025 → billing 06-07-2025, 26/31, logged. Plus the work-date default on a
past day. Fixture removed and confirmed by count. 1,102 unit tests, `tsc`/`lint`/`build` clean.

**Hyde Park on stage is not corrected by this deploy** — its certificate still says 26-09-2026
until someone uses the control (or supplies the date).

## Every printed document is one page unless approved (2026-09-27) — user's rule

**Reported**: Hyde Park's demo savings report printed on two pages again. The kept-lights note (added
2026-09-26) took room on page 1, and the "Demo days" block — which must not split — jumped whole to
page 2. The fix before it held only until the report's data changed.

**The rule, in the user's words**: "the savings report will always be a single page report unless
approved to be more than that." Applied to every letterhead document:
- `Letterhead` prints on one A4 page by default. `OnePageFit` (client, hook in the letterhead)
  measures the sheet while print media is active and scales it with CSS `zoom` until it fits both
  Chrome's margin-free page (794 × 1123px) and Safari's margined one (698 × 1027px). It iterates,
  because under zoom the content lays out wider and full-width charts grow taller as the scale
  drops — one measurement under-shrinks (found by the check: 0.446 still printed two pages).
- A document may run longer only when approved: `<Letterhead multiPage>` with the reason in a
  comment beside it. None is approved yet. Written into `CLAUDE.md` so future work follows it.
- Layout comes first; the guard is the backstop. The demo report's print CSS was tightened (note,
  headline, table, chart, letterhead head) so Hyde Park's report fits at full size.

**Verified**: 9/9 on a Hyde Park-shaped fixture — the report fits unscaled at 1,009 of 1,015px, one
page with and without Safari-like margins; the same report made four times longer is scaled to
0.36 and still prints on one page at both margins; screen view unscaled afterwards. The other
documents under the guard: agreement 747px (untouched), pre-installation 0.89, post-installation
0.70 — both one page. 1,102 unit tests, `tsc`/`lint`/`build` clean.

**An incident on the shared dev database, mine**: cleaning up after the portal-reports check
(2026-09-27) I deleted "the fixture's society" by looking it up from the test circuit — which was
attached to Ace City — so `soc-ace-city` and everything cascading from it (its deal, circuits,
contract, demos, readings, invoices) is gone from `firsthing_dev`. Stage and production were never
touched. The two `@ace-city.test` portal logins survive with no society. Restoring is the user's
call. **The lesson**: a fixture cleanup deletes only rows it created, by their own ids — never a
parent looked up from a fixture row.

## Full installation vs demo lights, kept fixtures after the full installation, and every agreement date correctable (2026-09-27) — user-specified

**Full installation + demo lights (CON-11 amended).** The inventory showed 1,600 "LED lights installed"
for Hyde Park from the stored represented count, which every screen and invoice treated as the whole
population. The user's rule: the stored count is the **full installation** and excludes the demo
lights, installed before it; everything society-wide is **full + demo**. `src/lib/light-population.ts`
owns it: `demoLightsInstalled` = the initial (first live) demo's light count, capped at the lights
actually replaced on the circuit (the circuit's metered count when the demo was on paper);
`totalLights`, `fullFromTotal`, `refuseFullInstallationCount` (above zero — the user's 2026-09-08
Indiabulls rule carried over). Readers were classified one by one (49 files): inventory, invoice
matching/count checks/apply-forward (the invoice bills the total; apply-forward stores total − demo),
demo report extrapolation, offer pricing (the worksheet's "lights to install" is the full installation;
priced on full + demo; new offer terms carry `demoLightCount`, older terms are read as totals via
`termPricedLights`), the phase-two billing run, survey inventory correction (inventory total − demo),
the candidate form's suggested figure, inspection defaults, and every "N metered of M represented"
display (now `describeLights`: "1,600 (1,545 full installation + 55 demo)"). Migration
`20260927100000_split_demo_lights` applies the identical rule in SQL, once, with an audit row per
circuit; previewed read-only on stage first — every total unchanged, Hyde Park 1,600 → 1,545 + 55.

**Kept fixtures after the full installation.** The demo's deduction for kept fixtures applies to the
demo only. `CircuitDevice.keptReplacedCount/keptRemovedCount/keptRecordedAt` (migration
`20260927110000_kept_fixture_outcome`) record, on the installation page, what became of each kept line.
The deduction model gained a removed component: saving = (B − Xr − day) ÷ (B − Xk − Xr), ceiling =
(B − Xr) − pct × (B − Xk − Xr); `exclusionFromDevices(rows, "demo" | "monitoring")` — the demo view
(benchmark, demo report, pre/post reports, demo board, offer reconcile) ignores outcomes; the
monitoring view (live monitoring, portal, monthly report, invoice-month, projection, meter page,
alerts, deviation review) applies them from the billing start. `keptStory` gives the portal's
Electricity card two plain sentences — what the demo left out, what the full installation recorded —
so a change in the figures never reads as a mistake. A first recording is field work; changing one is
the date-correction rule.

**Dates.** Installation: the certificate and every day's dates are corrected together and checked
once (a certificate recorded before the ordering rule sat before its own day on Arihant Arden — each
correction alone was refused by the other; shipped separately as `7fa7e03`). Agreement & contract:
all eight dates (prepared, printed, notarised, signed, scan uploaded, activated, term start/end) in
one panel, `refuseAgreementDates`; the term start carries terms version 1 with it and, where no
certificate exists, re-projects monitoring and re-derives published months, never past a released
month. Rule for both: demo mode free, live operations with a reason; old values to the change log.

**Verified** on dev: kept flow 13/13 through admin and portal (before: "not yet recorded"; after:
"nothing is left out: the saving is on all 63 lights"); agreement dates 10/10 (out-of-order refused,
eight dates moved together, v1 followed, live blank-reason refused), dev data restored exactly;
deadlock 8/8. 1,121 unit tests, `tsc`/`lint`/`build` clean. **One environment note**: restarting the
dev server dropped the `DEMO_MODE=true` it had been started with — dev ran in live mode until
restarted with it. Restart dev with `DEMO_MODE=true`.

## A published month with no figures read as a ₹0 saving (2026-09-28) — user-caught on Arihant Ambar

Arihant Ambar's portal showed "₹0 saved · August 2026 · 0 kWh". All 12 of its released
invoice-first months were submitted on 2026-09-25 while its contract/certificate dates did not yet
cover them, so every invoice line was "not derivable" and each month stored ₹0 with **no fee
lines**. The later date correction re-derives months found **through their fee lines**, so these
were never found. Fixed: `invoice-rederive.ts` also finds released months through their invoice's
own service lines (`underivedMonthsBilling`), rebuilds a fee-line-less month from those lines, and
`rederiveUnderivedMonthsForSociety` repairs one society in one call. The portal leaves a month with
no derived lines out of its summary (`derived: false`) rather than showing ₹0. August's invoice line
separately points at the Basement circuit voided on 2026-09-16 ("older circuit") and needs repointing
to its replacement before it can derive. Not yet deployed or repaired on stage.

## Society timeline: one checked chronology per society, and date changes by request after go-live (2026-09-28) — user-designed

Built from `docs/research/reports/Society lifecycle timeline design.md` and the reviewed design
artifact ("Society Timeline"). `/admin/societies/[id]/timeline` (linked from the society header)
shows every recorded date as an indented tree — society → service line → deal → circuit → demo, and
billing months per line — with the date on a left rail, a glyph **and** a word per state, the gap
to the step before, and a summary bar whose counts jump to their rows.

**One rule table, checked over the whole society.** `src/lib/society-chronology.ts` declares every
ordering rule once (`CHRONOLOGY_RULES`: later ≥ earlier, day precision, looked up through the
tree's ancestors so a parallel deal or demo is only ever checked against its parent) and
`checkSocietyChronology` returns: out of order (the rules the correction actions already enforce —
error), check (the gaps the research found — warning, promote once stage data is clean), in the
future, not recorded (no date while a later step has one; otherwise "not reached"), borrowed (≈, a
date read from another record). **Where the design and the research differ, the design wins**: the
demo report's share date and the gate passes are record time (stamped when typed in), shown with
that note and never checked, so "offer before shared report" and "gate pass vs meter" are not
rules. `refuseProposal` judges a change by the errors it ADDS, never ones already there.

**Edits go through the action that owns the date** (`timeline/apply-date.ts`): the lead's dates via
`updateLeadDetails`, the proposal via `correctProposalDate`, the survey via `correctSurveyDate`, a
demo's via its step actions, the offer via `correctOfferDates`, the agreement/contract via
`correctAgreementDates`, the certificate via `correctCertificateDate` — so each keeps its own checks,
authority and side effects (billing start, re-derived months, demo figures). Where that action keeps
no reason, the timeline writes a `timeline_correction` ChangeLog row with it. Three stamped dates
had no correction path and are written directly with a ChangeLog row: service-line enrolment,
survey assignment, replacement assignment (the design's own out-of-order example). Not editable from
the timeline yet (link to their pages instead): installation days, gate passes, report share,
KYC, billing.

**Before go-live (demo mode)** a row opens an inline editor; reason optional. **After go-live**
nobody edits from the timeline: "Request a change" creates a `DateChangeRequest` (migration
`20260928120000_date_change_requests`) holding the value the requester saw and the one asked for,
with a required reason. The live value stays in force. One pending request per date (partial
unique index + a refusal in words). A different admin holding the new **`approve_date_changes`**
permission accepts or rejects it (`/admin/timeline/requests`, and on the society's timeline);
accepting re-checks that the date is still what the requester saw — otherwise the request closes as
`superseded` — re-checks the chronology, and applies through the same owning action as the
approver, with a reason naming the request. Because those actions require operations after go-live,
**an approver is in practice an operations lead**. No self-approval and no approval without the
permission — both refused at the decision and logged (`timeline.accept_refused`). Pure rules:
`src/lib/date-change-request.ts`.

**Open decisions for the user** (from the research, not settled here):
- The operations screens still allow a live direct correction with a reason (`refuseDateCorrector`).
  Only the timeline is request-only. Whether that stays as a break-glass path is the user's call.
- Whether the audit trail must meet India's accounting edit-log rule ("cannot be disabled", 8 years).
  Demo mode's purge still deletes a removed demo's ChangeLog rows; it must not survive into live use
  for anything billed.

**Verified** on a scratch Postgres built from every migration (19 societies) plus a Hyde Park demo
fixture carrying the design's dates: the out-of-order crew assignment is flagged with both dates and
the rule, fixed in demo mode to 15-03-2025 (ChangeLog old → new with reason); an out-of-order
replacement date refused in the rule's words, DB unchanged. Live: blank reason refused; three
requests pending with the dates unchanged; accepted → contract activation moved through
`correctAgreementDates` with a ChangeLog reason naming the request; rejected with a note; a request
whose date moved underneath closed as superseded; permission revoked behind the open form and a
self-approval both refused by the server with their log lines. Phone width: no horizontal scroll.
38 new unit tests; 1,160 total, `tsc`/`lint`/`build` clean. Not deployed to stage.

**Dates are checked from the end back, and a billed deal is anchored on its first invoice
(2026-09-28, the user's rule).** "The source of truth will always be the first invoice — it tells
you from which day billing started; everything before that should be dated before it", then "for
everything else check dates from the last step's date", then "always in reverse order, whether
billed or not". So `checkSocietyChronology` now also walks every branch **backwards**: each dated
step must be on or before the step after it, and when two disagree the **earlier** one is named —
the later date is trusted, and the walk keeps comparing against it so one bad date is named once.
The trusted end is:
- **a billed deal** — the day its first invoice bills from (`firstBillingDay`: the invoiced month's
  1st, or where that month was billed in part, the day its billed days begin, from the
  calculation's `proratedDays`/`daysInMonth`). It is its own row, "Billing started (first
  invoice)", marked *Source of truth* and never flagged; a demo under the deal is walked back from
  it too; anything after it (a termination) must not fall before it; and the certificate's billing
  start must equal it (`anchor.billing-start-early` covers the side the walk cannot);
- **anything else** — the branch's latest dated step.
The first invoice is found through the invoice's fee lines and printed lines whose circuits belong
to the deal. Record-time stamps and undated steps take no part. The declared pair rules follow the
same direction: by default they now name the earlier step of a pair (so "meter before the survey"
names the survey). The contract term moved after billing start in a deal's list, since the term
starts when billing does. Verified on Hyde Park with a July-2025 invoice billed 26 of 31 days: the
anchor reads 06-07-2025, and the lead and survey typed up on 28-09-2026 are the two dates named.

## The marketing homepage joins the same app, split by host (2026-10-02) — user-specified

**The ask**: www.firsthing.earth is today a separate static site. The user wants one app: `app.
firsthing.earth` serves everything this repo already builds, `www.firsthing.earth` serves the
marketing homepage, with a Login control that sends a visitor to `app.firsthing.earth/login`.

**Visual direction was the one real open question, and the user picked it**: rebuild the page on
this app's own design tokens (the three-theme palette, `BrandMark`, `.card`/`.btn-*`) rather than
pixel-matching the old static site's own styling — so the public site and the product read as one
brand, not two unrelated surfaces.

**Corrected the same day, from the user's own worked example.** The first cut rewrote EVERY path on
the public hosts to `/marketing`, which would have broken `www.firsthing.earth/admin` the moment DNS
pointed there — the user's actual structure is one whole app reachable on EITHER host
(`www.firsthing.earth/admin`, `/portal` and `app.firsthing.earth/admin`, `/portal` all the same
routes), with only the bare `/` differing by host. **The split is now a host check in `src/proxy.ts`
on `pathname === "/"` alone**, ahead of every existing rule — `MARKETING_HOSTS` (`www.firsthing.
earth`, the bare apex) rewrites just the root to `/marketing`; `/admin`, `/portal`, `/login`,
`/field` all keep working on either host exactly as they already do, since nothing about them
changed. Rewritten, not redirected, so the address bar still reads the host the visitor used. Every
other host — `app.firsthing.earth`, `stage.firsthing.earth`, local dev — is completely unaffected by
any of this; the existing auth/role gating below runs exactly as before, on every path. `/marketing`
itself (`src/app/marketing/page.tsx`) is a plain, public, unauthenticated Server Component — no new
route needs auth-gating, since it was never added to `ROUTE_ROLES`. The page's own Login control
pointed at the literal `app.firsthing.earth/login` at first, per the original instruction — **corrected
the same day** once the host split itself was corrected to "one app, reachable whole on either host":
a hardcoded `app.` destination is a dead link on every host that isn't literally `app.firsthing.earth`
(stage included, where it sent a visitor to a domain that resolves nowhere) and is unnecessary now
that `/login` already works identically on whichever host served the marketing page. The three Login
links are `/login` (relative) instead.

**Content basis**: the live site as fetched 2026-10-02 — hero claim, Who We Are, the EnergiTrack
solutions list, the three-step How It Works, two Products, three testimonials, and the footer's
real contact details (`src/lib/company.ts`'s `COMPANY`/`SALES_CONTACTS`, already the single source
for this). **Two of the live nav items are deliberately not reproduced, stated rather than silently
dropped**: Analytics points at a separate subdomain (`Analytics.FirsThing.earth`) this app does not
own, and Basement Parking names a page this pass had no content to recreate from.

**What this change does NOT do, and is not claimed to**: the actual DNS for `www.`/`app.
firsthing.earth` and the server's reverse-proxy config for the real production cutover are a
separate, explicit infra step — replacing the company's live public website is exactly the class of
hard-to-reverse, externally-visible change this session's own standing instruction says to go slow
on, and neither was touched. Until that cutover, the rewrite is inert on every host it currently
runs against; the page previews directly at `/marketing` on any already-deployed host (e.g.
`https://stage.firsthing.earth/marketing`).

**Verified**: `tsc`/`lint`/`pnpm test` (1,268, unaffected — no new pure logic, a thin rewrite and a
presentational page) all clean.

## A meter can be taken off a circuit in one click (2026-10-02) — user-asked, from a screenshot

**The ask**: "Also give option to unassign a meter if mistakenly wrong one assigned." The capability
already existed — opening Reassign, clearing the circuit (and the society filter above it), and
saving already calls `assignMeter({ circuitId: null })`, which closes the open `MeterInstallation`
and clears the device's cached circuit/society together — but it took two dropdowns and a save to
get there, for what is really one decision.

**`meters-list-client.tsx` gains a direct Unassign button**, shown beside Reassign/Read whenever
`m.assigned` is true, behind the same `window.confirm` guard this codebase already uses for
similarly reversible-but-consequential actions (the load-inventory line removal, a demo deletion).
It calls the existing `assignMeter({ meterId, circuitId: null })` — no new server-side logic,
since the server already handles a bare unassign correctly.

**Verified**: `tsc`/`lint`/`pnpm test` (1,268, unaffected — no new pure logic) all clean. Not yet
deployed — this branch is not merged.

## The society's own "added" date can be corrected (2026-10-02) — user-asked

**The ask**: "Allow to update the society Added date" — the Timeline's own first row,
"Society added to FirsThing," read `Society.createdAt` with no edit control.

**`Society.createdAt` is read nowhere else that orders or sorts by it** (checked directly — the
societies list's own default order is by billing start, not this) — so correcting it carries no
risk to anything downstream, unlike most of the dates this screen touches. Added to the Timeline's
existing, fully generic machinery rather than anything new: a `TIMELINE_FIELDS` entry, the step's
`edit` ref, and an `apply-date.ts` case mirroring `"engagement.createdAt"` exactly (the nearest
precedent — a plain row stamp with no owning Server Action elsewhere). Demo-mode-free editing,
live-mode change-request, the chronology refusal check and the permission gate all come for free
from the screen's own dispatch — nothing else needed touching. No new ordering rule was added
against it (unlike `enrolled`'s own "on or before the first lead" check) — the backfilled societies'
real add dates are long predate this system, and inventing a check here risked a wave of new
warnings across the fleet for a change nobody asked for.

**Verified**: `tsc`/`lint`/`pnpm test` (1,268, unaffected — no new pure logic, the field is wired
through generic machinery) all clean. Not yet deployed — this branch is not merged.

## Stage joins the marketing-host list (2026-10-02) — user-caught

**Reported**: `https://stage.firsthing.earth/` landed on `/login` instead of the marketing
homepage. Correct for the design as shipped — `stage.firsthing.earth` was deliberately left out of
`MARKETING_HOSTS`, with the homepage only previewable at `/marketing` there — but the user wants
stage's own root to show what the real domains will once DNS points here, since it is the one host
actually reachable before that cutover. Added to `MARKETING_HOSTS` in `src/proxy.ts`. Every other
path on stage — `/admin`, `/portal`, `/login` — is unaffected, same as the production hosts.

**Verified**: `tsc`/`lint`/`pnpm test` (1,268) all clean.

## Pre-install readings judged against the demo's count, not the circuit's stale inventory (2026-10-02) — user-caught

**Reported**: on Amrapali Princely Estate's circuit, a demo's light count was corrected 140 → 40
(the demos table's own "Change," `setDemoLightCount`) and its meter load test correctly updated to
read "800 W (0.0% from theoretical)" — but the pre-install readings table still showed every day as
roughly -71% "vs theoretical," for the identical demo.

**Confirmed against the row**: `circuit_devices.count` was still 140 (the raw load inventory —
`setDemoLightCount` deliberately never touches it, by design, since a demo can legitimately be run
on fewer lights than the full inventory lists). The meter load test already reads correctly because
`expectedDisplayedLoadW` keys its figure on the DEMO's own `meteredLightCount` — "a demo is measured
on the lights it was run on" (2026-09-26's own rule). The readings table's theoretical, independently
computed in two places (`circuits/[circuitId]/page.tsx` and the printed pre-install report's
`report-data.ts`), both instead used `theoreticalDailyKwh(circuit.devices)` — the raw, possibly
stale inventory total — so the same demo was being judged by two different populations on its two
own screens.

**Fixed with `expectedDailyKwh()`** (`src/lib/circuit-load.ts`), the daily-kWh counterpart of
`expectedDisplayedLoadW`: when the inventory's own total still matches the demo's count, it uses the
inventory's detailed per-line breakdown (handles mixed wattages, as the watts version already did);
otherwise it falls back to `meteredLightCount × wattage × workingHours ÷ 1000` — the same rule,
extended from the one-time load check to every day of readings. Both call sites (the circuit page
and the printed report) now pass the specific demo's own count through it, rather than the circuit's
raw inventory figure.

**Verified**: 3 new unit cases reproducing the exact shape (140-light inventory, 40-light demo:
19.2 kWh/day, not the stale 67.2) plus the inventory-matches-again and no-inventory-at-all cases.
`tsc`/`lint`/`pnpm test` (1,271) all clean. Deployed to stage as `7bd4392`.

## The dashboard's current-month figure now follows the last billed one, clearly labelled (2026-10-02) — user-asked

**The ask**: "Portal dashboard should show current month's savings percentage after previous/last
month's savings percentage. Otherwise the user gets confused as the dashboard shows current month's
and the user gets last month's savings report and compares with that."

**Confirmed the shape**: the hero's "Savings achieved" tile already reads the latest BILLED/
RELEASED month (`billed.savingsPct`) when one exists — the right figure, matching what an actual
released report says. But `energy.month`/`energy.totals` (`portal-energy.ts`) are scoped to "the
newest month with any counted reading" — i.e. the CURRENT, still-accumulating, not-yet-billed
month — and nothing on the dashboard ever surfaced that second, more recent number at all. A
resident reading their last report (last month's figure) had no way to see how the CURRENT month
was trending, and — per the report — no indication the dashboard's single % was for a specific
settled period rather than a live, moving one.

**Fixed by adding a second, clearly-labelled line, after the hero** (both the phone and desktop
layouts share it, same as the existing "since we started" note below it): "`X.X% so far in
[Month] — not yet billed; last billed month was [Month]`." Shown only when there genuinely is a
newer month of readings beyond the last billed one (`energy.month !== billed.period`) and a real
figure exists for it — never a duplicate of the same number restated. The hero itself is
unchanged — still the official, billed figure, first and primary.

**Verified**: `tsc`/`lint`/`pnpm test` (1,271, unaffected — no new pure logic, a presentational
addition reading figures `portal-energy.ts` already computes) all clean.

## Amrapali Princely Estate: a saving over 100%, traced to one stale inventory row, corrected (2026-10-02) — user-caught

**The earlier fix wasn't the whole story.** The pre-install readings bug fixed earlier today
(`expectedDailyKwh`) was the right code change, but it masked rather than closed the real gap: the
circuit's load inventory still said 140 lights while the demo's own count had been corrected to 40.
The user then reported the SAME root cause surfacing a third time — the Light-replacement step's own
record still read "140 x Tube light 20W / Replaced 40 / Kept 100" — and, worse, a fourth: **the
demo's own recorded saving read 227.83%**, a figure that is never possible (you cannot save more
than 100% of what you started with).

**Traced to the exact arithmetic, not guessed.** "100 kept, not replaced" invoked this project's own
kept-like-lights deduction (2026-09-26: `X = before ÷ lights × kept`), computed against the STALE
140-light total: `X = 19.14 ÷ 140 × 100 = 13.67`. The saving formula, `(before − after) ÷ (before −
X)`, then divided by a denominator collapsed to `19.14 − 13.67 = 5.47` — `12.46 ÷ 5.47 = 227.8%`,
matching the reported figure exactly. The deduction formula itself was never wrong; it was asked a
question whose premise — "100 more Tube lights are still on this circuit, still drawing power" — was
false. The circuit's own actual readings (19.14 kWh/day, ~800 W) match 40 lights almost exactly
(40 × 20 W × 24h ÷ 1000 = 19.2) and are nowhere near what 140 would draw (67.2 kWh/day) — there never
were 100 more lights to keep.

**The fix was the one row nobody had corrected yet**: `circuit_devices.count`, still 140 while
`circuit.meteredLightCount`, the demo's own `meteredLightCount`, and the same line's own
`replacementCount` had all already been corrected to 40 through the app (`setDemoLightCount`, then
the Light-replacement form's "Save the correction"). Verified by hand first — `planCountCorrection`'s
own rule means correcting the line to 40 touches nothing else (the circuit and the demo no longer
"carry" the stale 140, and the replacementCount, already 40, isn't equal to the line's old count so
is left alone) — then applied through a one-off script
(`scripts/fix-amrapali-princely-inventory-count.ts`, `--dry-run` first) that imports the REAL
`resyncCircuitFigures` and `logChange` rather than reimplementing the derivation in SQL. Confirmed
after: the demo's own `savingsPct` recomputed to **65.09%**, matching the agreed benchmark override
almost exactly — the number the demo always should have shown.

**A data correction, not a code deploy** — nothing in `src/` changed for this entry; the script is
checked in for the audit trail, matching this repo's own convention for one-off corrections
(`scripts/rebuild-demos-and-monitoring.ts` and others already there).

## The portal hero became the overall total, not one month (2026-10-02) — user-asked, supersedes this morning's "current month follows last month" entry

**The ask**: "We need to show overall savings here instead of current month" — the dashboard's four-
tile hero was reading one month's own billed figures (the ₹/kWh/% all scoped to the latest released
month), which this morning's own "current month follows last month" fix had only partly addressed —
the headline itself was still per-month, just with the live current month now following it.

**The headline is now `published.sinceStart`** — the total since billing began, already computed
(`published-months.ts`'s own month-by-month reduce, built for the "₹1,46,969 saved across 3 billed
months" line that used to sit below the hero) — gaining one thing it didn't have: an overall
**weighted** savings %, via the module's own pre-existing `weightedSavingsPct()` (weighted by each
month's own kWh, never a plain average of percentages — the same discipline the per-line version
already applies). Label reads "Total saved", detail states how many months and what was kept/paid in
total.

**Nothing is lost, moved below instead**: a "Last billed: [Month] — ₹X (Y%) — month by month →" line
replaces the now-redundant "₹X saved across N months" note (redundant the moment the total itself
became the headline), and this morning's "X% so far in [Month] — not yet billed" line stays, now
simply without restating which month was last billed (the line above it already says so).

**Verified**: 1 test updated (`sinceStart`'s shape gained `savingsPct`, asserted exactly — every row
in that fixture shares one rate, so the weighted total has to equal it). `tsc`/`lint`/`pnpm test`
(1,271) all clean.

## Email, per-day "under review", and the release gate extended to reading quality (2026-10-02) — user-asked, three answered decisions

**The ask, bundled**: enable sending invoices by email on release; for any month with an unresolved
reading anomaly, withhold that day's (and that month's) figures from the portal behind "under
review" until an admin has reviewed it; and when a manual savings-report document exists for a month,
prefer it over the system-generated one. Three decisions were put to the user first: **AWS SES**
(not Resend, not a separately-stored credential) for email; the anomaly review **is** the existing
CON-47 release gate, extended, not a second workflow; and the admin-facing task uses the **existing**
Tasks screen, not a new queue.

**Email (AWS SES).** `src/lib/ses.ts` — no DB-stored credential, by design: SES reuses the SAME AWS
account and env-based credential convention `s3.ts` already established (`AWS_REGION`/
`AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`), needing only its own `ses:SendEmail` IAM grant and a
verified `SES_FROM_EMAIL` identity — a materially different shape from Zoho/Google Calendar's own
settings pages, which genuinely need a UI to capture and rotate an OAuth-style credential. A thin
`/admin/settings/email` page states whether it's configured and offers a test send (operations
only); no secret is ever stored or shown. `src/lib/invoice-email.ts` sends "your invoice is ready" to
every portal account of that society holding the `billing` grant (the same set `/portal/billing`
itself is scoped to), wired into `releaseCalculation` as a best-effort call AFTER the release
transaction commits — a release must never fail because email had a problem, the same rule push
notifications already follow. **Deliberately links to `/portal/billing`, never the PDF directly or
an attachment** — the invoice is stored privately and read back through a short-lived presigned GET
minted per viewer; embedding one in an email would either go stale or be a standing, forwardable
link to a private document.

**Per-day and per-month "under review" (`portal-energy.ts`).** Reuses `classifyDay` (CON-45's own
day-quality check — `suspect`: a saving above the bound a working meter can produce; `offline`: a
dead-zero day) rather than inventing a fourth anomaly concept alongside the pre-install ±5/10%
check, the older CSV-ingest `ReadingAnomaly`/`blocksBilling` mechanism, and the invoice-first day
classification — this is the SAME check the invoice-first stats already apply, so a day cannot read
fine on the portal and suspect on the bill. A flagged day contributes nothing to any sum (the same
treatment an operator's own exclusion already gets) and carries its own `underReview` flag through
to `PortalCircuit.monitoring`, the society-wide `daily` series, and a new `totals.underReviewDays`.
The dashboard's "this month so far" line (built earlier the same day) now reads "Under review — N
days… need checking" instead of a % when the headline month has one; the consumption chart
(`consumption-chart.tsx`) draws a flagged bucket flat and in the warn colour rather than at a real
height — exactly the "a dead meter reads as 100% savings" mistake this project keeps fixing, just
drawn instead of computed — with the hover readout and floating callout both saying "under review."

**The release gate, extended (`release-triage.ts`/`release-queue-loader.ts`).** A new
`flaggedDayCount` check, computed FRESH at triage time (not carried from submission — new readings
can land after a month is submitted) by re-classifying every fee-line circuit's days for the period
through the identical `classifyDay` call the portal uses. A month with any flagged day is never
routinely releasable — SCR-092's own existing guarantee ("needs-review is never bulk-releasable")
now covers reading quality, not just the total-variance and basis-regression checks it already had.
`periodBounds` (the period→date-range helper) was exported from `invoice-month-loader.ts` rather than
reimplemented. 2 new unit cases in `tests/release-triage.test.ts`.

**Not yet built, stated rather than silently dropped**: the PROACTIVE task itself ("the system
should first create a task for an admin") — the release queue already refuses a flagged month and
names the reason to whoever opens it, which is the actual safety guarantee, but nothing yet creates
a Task the moment a flag appears (that write belongs in a new recurring job, matching `arrears_sweep`'s
own pattern, not inside the release-queue's own read-only loader) — and the manual-report-document
precedence (StoredDocument over the system-generated report, with figures read FROM the document).
Both are scoped and ready to build; checking in with the user before continuing given how much this
one bundle already covers.

**Verified**: `tsc`/`lint`/`pnpm test` (1,273, +2 new) all clean. Not yet deployed — this branch is
not merged.

## A planned installation day can be corrected, deleted, or re-entered (2026-10-02) — user-caught

**Reported**: Day 3 of a batch plan was planned for 14-Oct-2026 — in the future — and submitting
its work was correctly refused for missing photos, since the "recorded after the fact, no photos"
waiver (2026-09-15) only applies once a day's own planned date has already passed. The real
problem was the plan itself: the day was set up with the wrong date, with no way to fix it.

**Three new, narrowly-scoped actions in `installation/actions.ts`**, all gated through the existing
`dateCorrector` helper (demo mode free, live mode ops-only with a reason) and all refusing once ANY
batch for that day has been submitted — at that point the day IS the record of what happened, not a
plan, and `correctBatchDates` (already built) is the right tool:
- **`correctPlannedDayDate`** — edits `InstallationPlannedDay.plannedDate`/`startAt` directly.
- **`deletePlannedDay`** — a genuine hard delete, not a void: nothing (a reading, a payment) can yet
  rest on an un-submitted planned day, so there is nothing a struck-through row would be preserving.
- **`addPlannedDay`** — re-enter a day the same way project setup itself creates one (day/area/date/
  time/count), reusing `PlannedDayInput`'s own shape; refuses a duplicate `(day, areaKey)` pair.

**Deliberately does not re-check SCR-060's reconciliation** (the plan's total must equal the
contracted scope) — that is a setup-time invariant for the initial publish, and a single-row
correction relaxing it is consistent with how `correctBatchDates` also does not re-run every
invariant that applied at creation.

**UI**: `PlannedDayActions` (a `Modal`, matching this codebase's own "a form that has to fit inside
a table row will always lose" rule) adds "Correct the date" / "Delete" to each row of the Days
table, shown only while `canCorrectDates` and the row's own batch hasn't been submitted.
`AddPlannedDayForm` sits below the table, same gate.

**Verified**: `tsc`/`lint`/`pnpm test` (1,273, unaffected — no new pure logic; these mirror
`correctBatchDates`'s own established shape, which has no dedicated unit test either) all clean.

## Day-level reading validity: one persisted flag, read everywhere, overridable (2026-10-05) — user-asked, researched first (Plan mode)

**The ask**: every consumer of meter readings that averages or extrapolates — the dashboard's
daily/monthly/yearly/overall savings, the monthly report — must first decide which days are
actually usable, then compute only over those. A 24-hour circuit day missing even one of its 24
hours is invalid, not "close enough." A circuit that only runs part of the day (~12h street
lights) must not have its own ordinary off-hours mistaken for missing data. The decision has to be
a stored flag, not a different on-screen guess in every place that happens to compute it; an
operator processing the monthly report must be able to override an auto-invalid day back in as a
stated exception, and that override has to be visible on the resident's own dashboard too — never
a second, disagreeing number.

**What research found, before writing anything.** `classifyDay()` (`src/lib/invoice-month.ts`,
2026-09-15) was already the one real day-quality rule — `offline`/`partial`/`suspect`/`complete`
— but `partial` was hardcoded to `FULL_DAY_HOURS = 24`, with no notion of a circuit running fewer
hours, and it was **recomputed fresh by every caller**, never stored. `MeterReading.validityFlag`
already existed in the schema and was **written in exactly one place, read nowhere** — dead.
`anomalyFlag` was live but **display-only** — nothing that averages or bills ever read it.
`excludedAt` was the one mechanism genuinely read everywhere, but it only works in ONE direction:
an operator taking an otherwise-fine day OUT. There was no lever for the opposite case this ask
needed — a day the system auto-flags invalid that an operator wants to confirm and count anyway.
A separate, real finding mid-build: `monitoring-projection.ts` (2026-09-26) already auto-excludes
a meter-projected day under 24 hours via the ordinary `excludedAt` mechanism, tagged with a
`PARTIAL_REASON_PREFIX` string — this was the existing enforcement point, just hardcoded to 24 and
with no override; fixing it in place turned out to need less new machinery than first planned.

**Design.** `src/lib/day-validity.ts` (pure): `inferOperatingHours()` learns which hours (0–23) a
circuit is actually expected to draw power, from its own hourly history over a rolling 90-day
window — an hour clearing a low bar (>20% of sampled days) is "expected on"; below a 10-day
minimum sample, or with no hourly history at all, it returns `confident: false` and every caller
then treats all 24 hours as expected, which is exactly today's behaviour — a new circuit is never
penalised for lacking history yet. `classifyDayHours()` judges one day's hours-present against
only the EXPECTED hours (the learned mask, or all 24 when not confident) — missing even one
expected hour is `partial`; hours genuinely outside the operating window reading zero is never
counted against the day. A monthly-upload row with no per-hour breakdown is judged by COUNT
against the circuit's own learned expected-hour total instead of the specific mask.

**Schema** (additive, migration `20261005090000_reading_day_validity`): `MeterReading` gains
`dayClass` (`complete`/`partial` — a new `ReadingDayClass` enum), `dayClassHoursExpected`/
`dayClassHoursPresent` (the evidence shown beside the chip), and the one new manual-override
triple, `validOverrideAt`/`validOverrideById`/`validOverrideReason`. `offline`/`suspect` stay
dynamic — checked live against the baseline in force that day — since baking them into a stored
value would go stale the moment a circuit is rescaled; only the hours-based half of the question
is persisted. `classifyDay()` keeps its exact name and signature (minimal call-site churn): it now
prefers a row's persisted `dayClass` over recomputing from `dataHours`/`intervalCount` when one
exists, and an operator's `validOverride` makes a `partial` day count as `complete` — but never
waves through `offline`/`suspect`, which stay checked regardless (the override answers the hours
question only, not "trust any figure on this row"). A caller that hasn't selected the new columns
gets identical behaviour to before — fully backward compatible, rolled out file by file with no
flag day.

**Written once, read everywhere.** `monitoring-projection.ts` — already the single writer of
meter-projected `MeterReading` rows — now computes `inferOperatingHours` per circuit (over its
FULL meter history, deliberately unbounded by the billing start: a meter commissioned months
before billing began already shows the real pattern) and classifies each day against it, replacing
the old hardcoded `d.hours < 24`. The existing auto-exclude-on-partial mechanism is kept exactly as
it was (same `excludedAt`/`PARTIAL_REASON_PREFIX` shape every reader already respects) — just fed
a circuit-aware answer now, and newly gated on the operator's override: `validOverrideAt` suppresses
the auto-exclude outright, so a re-projection can never silently undo a stated exception. The
monthly-upload commit path (`src/app/admin/readings/actions.ts`) writes `dayClass` the same way
(count-based, no hourly breakdown available) but does **not** gain a new auto-exclude — that stays
`monitoring-projection.ts`'s behaviour alone, so a historical monthly-upload day that has always
counted does not newly stop counting just because this shipped.

**The practical effect, found while designing this**: because almost every consumer
(`invoice-month-loader.ts`, `portal-energy.ts`, `report-data.ts`, live monitoring,
`savings-band-alerts.ts`) already reads `excludedAt` consistently, fixing the ONE write point
(`monitoring-projection.ts`) to be circuit-aware already propagates correctly almost everywhere —
the printed monthly report's own `ExclusionNotes` already prints `excludedReason` verbatim, so the
new "N of M expected hours" message shows up there with zero changes to the report itself.
`invoice-month.ts`'s `classifyDay` and `portal-energy.ts`'s "under review" masking (2026-10-02)
were the two places that needed direct wiring, since neither simply filters by `excludedAt` — they
distinguish partial/offline/suspect for display, so both now select and pass through the persisted
`dayClass`/`validOverrideAt` instead of recomputing on the fly.

**New action**: `setDayValidOverride` (`src/app/admin/readings/exclusion-actions.ts`, sibling to
the existing `setReadingExclusion`, same `manage_survey` gate, same INV-03 billed-day freeze via
`exclusionRefusal`). Marking a day valid also clears the auto-exclude the partial classification
set — leaving it would mean the override changed nothing any reader actually checks. A genuine
MANUAL exclude (not the automatic one) is left untouched: this action overrides the automatic
classification, not somebody else's separate judgment call.

**UI**: `src/components/readings-explorer.tsx` (the one shared component behind live monitoring's
readings table) gains a "Partial — N of M hours" status chip and a "Mark valid anyway"/"Undo"
control beside the existing Exclude/Include button — the working surface an operator already uses
to process a month's readings, not the printed report (which stays a read-only snapshot of
whatever state the rows were in when generated, correctly, with no changes needed there).

**Backfill**: `scripts/backfill-day-validity.ts` (`--dry-run` supported), per this repo's own
one-off-script convention — imports the real `inferOperatingHours`/`classifyDayHours`/
`projectCircuitMonitoring` rather than reimplementing any of it. Per circuit: if it has meter
install history, re-runs `projectCircuitMonitoring` (the same authoritative writer ongoing data
uses, so a backfilled row and a freshly-projected one are computed by identical logic); whatever
that doesn't reach (monthly-upload/legacy rows) is classified directly, informationally only — no
new auto-exclude introduced retroactively. Hard-skips any row with `usedInCalculationId` set
(INV-03), counted and logged, never touched.

**Verified**: new `tests/day-validity.test.ts` (10 cases — the 23-of-24-hours case from the ask, a
confident 12-hour mask correctly ignoring its own off-hours, the rolling-window boundary, the
not-enough-history and all-zero-history fallbacks) and new cases in `tests/invoice-month.test.ts`
(persisted `dayClass` beating the hours fallback; an override counting a `partial` day as
`complete` while still correctly reading `offline`/`suspect`). `tsc`/`lint`/`pnpm test` (1,283, +12
new) all clean. The backfill script was run for real against the shared dev database with a small
disposable fixture (3 monthly-upload-origin rows, one deliberately short — 13 of 24 intervals):
classified correctly (`partial`, 13 of 24) with no new `excludedAt`, confirmed by direct query,
fixture removed afterward (dev's `meter_readings` table itself is currently empty — real reading
history lives on stage, not dev, so this was the only way to exercise the write path pre-deploy).
Not yet deployed or backfilled on stage — this branch is not merged.

## A task can require proof before it's marked done (2026-10-05) — user-asked

**The ask**: when creating a task, offer "this needs a document/photo as proof — a gate pass, or
any image" — and once checked, the assigned person cannot mark it done until they've uploaded one.

**Schema** (additive, migration `20261005100000_task_proof`): `ScheduledEvent` gains
`requiresProof` (set at creation/edit, applies only to a genuine task — the deal's own
assignments share this table but are never created through this form) and the provenance quartet
`proofKey`/`proofFileName`/`proofUploadedAt`/`proofUploadedById`. `proofKey` stays null whatever
`requiresProof` says until something is actually uploaded — "needed but missing" and "not needed"
are both a null key; `requiresProof` is what tells them apart.

**Upload follows the same shape as the inspection's own evidence photo**
(`getInspectionEvidenceUploadUrl`, 2026-09-12) rather than the generic catalog-driven
`admin/uploads.ts` path, since the permission here is "whoever may act on the task" (the assignee,
whoever set it, or operations — `mayActOnTask`), not a fixed admin permission. A new `taskProof`
`DocType` (`src/lib/document-keys.ts`) files it under the same public `Documents/` tree every
other filed document uses — `Documents/Internal/{YYYY-MM}/TaskProof/...` when the task isn't about
a society, under the society's own folder when it is.

**One pure rule, not inlined in the action**: `refuseTaskCompletion()` (`src/lib/tasks.ts`) — a
task needing proof refuses to close unless a key already exists on the row OR one was just
uploaded in this same call, so the assignee can pick a file and click "Mark done" once rather than
upload-then-complete as two separate steps. `completeTask` (`src/app/admin/tasks/actions.ts`)
accepts an optional `{key, fileName}` and writes both the proof and the completion in one update.

**UI** (`tasks-client.tsx`): the New/Edit Task form gains the checkbox, worded as the user asked
("Needs a photo or document as proof... required before it can be marked done"). The task list
shows a "Needs proof"/"Proof attached" chip on an open, proof-required task. The "Mark done" modal
gains a file input when proof is required and missing — the button stays disabled until a file is
chosen (or one is already attached), and clicking it presigns, PUTs to S3, then completes, exactly
the inspection evidence upload's own sequence. An already-attached proof shows a "view" link with
the option to replace it.

**Verified**: `tsc`/`lint`/`pnpm test` (1,287, +4 new in `tests/tasks.test.ts` —
`refuseTaskCompletion`'s four branches: no requirement, required-and-missing, required-and-just-
uploaded, required-and-already-stored) all clean. Not yet deployed — this branch is not merged.

## A Zoho-changed invoice refetches and re-reads itself (2026-10-05) — user-asked

**The ask**: if an invoice is edited in Zoho after it was fetched, the system should fetch the
updated PDF and ask to process it again — even for a small edit like the customer name — and the
updated PDF should be what's used everywhere from then on, not the stale one.

**What already existed**: `runZohoSync` already compares Zoho's own `last_modified_time` against
what was last seen, which catches ANY edit (Zoho bumps it on every save, the customer name
included — this needed no special-casing for "even a small field"). What it did with that
detection was the gap: it only ever set a `zohoChangedAt` flag and left the actual refetch to a
manual "Fetch again from Zoho" click — and that flag was explicitly hidden from the intake list
for a row already `submitted` (`zohoChanged: i.zohoChangedAt !== null && i.status !== "submitted"`
in `page.tsx`), so a change to an already-billed month produced **no visible signal anywhere**.

**Fixed, split by whether anything has been committed yet (INV-03/GATE-02's own line, drawn the
same way everywhere else in this codebase):**
- **Still in flight** (`uploaded`/`reading`/`needs_review`/`could_not_read`/`ready` — nothing
  committed to a calculation, a filed document or a retail sale yet): `runZohoSync` now calls
  `fillFromZoho` again immediately, the exact function a manual refetch already used — the new PDF
  is downloaded, read again by the AI, and the row lands back in Needs review exactly as a fresh
  upload would. That "lands back in Needs review" IS this app's own existing way of asking someone
  to process something, so no new notification channel was built for it. Counts against the same
  per-pass fetch limit as a brand-new invoice.
- **Already submitted** (a billed month, a filed document, a retail sale) or already
  discarded/refused: never silently rewritten — the flag is kept exactly as before, but it is now
  **shown on the list for a submitted row too** (the suppression was the actual bug), worded
  differently so the next step is clear: "Changed in Zoho since this was processed — open it to
  review," sitting right beside the row's own "Open month"/"View document"/"View customer" link.
  Reprocessing a committed row stays a deliberate, operator-driven decision — this app's standing
  rule for anything already billed — not something a sync pass does on its own.

**Verified**: `tsc`/`lint`/`pnpm test` (1,287, unaffected — `runZohoSync` is DB-impure like its
neighbouring sync/projection functions in this codebase and has no unit test file of its own; the
change reuses `fillFromZoho`, which the existing manual-refetch path already exercises) all clean.
Not yet deployed — this branch is not merged.

## Star partner societies, and each society's own payment rating (2026-10-21) — user-asked, researched first

**The ask.** The user wanted a section on the customer portal's home page showing "star" and "defaulter" societies. Societies would be ranked by payment punctuality, defaulter status and staff behaviour. The system would flag them, the back office would approve each one, and the back office could add one by hand with optional text. The cards would auto-scroll, with a stats strip above them.

**Research first.** The research is in `docs/research/reports/Star and defaulter society showcase.md`. It found that most of the effect comes from a private warning, not from public naming. No comparable product publishes a list of worst customers. Under Indian law, a peer-visible "defaulter" board carries real risk (the Kerala High Court case, BNS s.356, DPDP).

**The user's decisions.** These were put to the user one at a time:
- **Defaulters.** There is no public defaulter list. Each society gets a payment rating out of 5 instead. Other societies see only highly rated societies that agreed to be shown. Every society sees its own rating and nobody else's.
- **Consent.** The committee's consent is recorded before a society is shown.
- **Staff behaviour.** Left out for now; payment punctuality is the only factor.
- **Layout.** An auto-scrolling carousel.

**The rating** (`src/lib/payment-rating.ts`, pure, with tests):
- **Which invoices.** Every released, unvoided invoice due in the last 365 days.
- **Days late.** Each invoice counts its days late, measured on the day the last rupee arrived. TDS counts as paid, and an extension moves the due date. Paying within 2 days of the due date counts as on time.
- **Unpaid invoices.** An unpaid invoice counts its days overdue so far. A society that does not pay never looks better than one that pays late.
- **Average.** Days late are averaged weighted by amount, then mapped to stars by a published table: up to 2 days late is 5★, up to 7 days 4★, up to 15 days 3★, up to 30 days 2★, more than that 1★.
- **Cap.** An invoice unpaid more than 30 days holds the rating at 2★, and the society is told that reason rather than a band that does not match its average.
- **Too little history.** Fewer than 3 counted invoices means no rating at all.
- **Loader.** `payment-rating-loader.ts` reads the rows.

**The showcase** (`src/lib/star-showcase.ts`, pure, with tests):
- **Getting on and staying on.** It is harder to get on than to stay on. A society is raised for review at 5★ with nothing unpaid past due, and it stays shown at 4★ or more with nothing unpaid past due.
- **Expiry.** A listing lasts 90 days.
- **Turned down.** A society that is turned down is not raised again for 90 days.
- **Closed or defaulter.** A society that is closed, or marked a defaulter (the existing internal flag), is never raised.
- **Re-check at approval.** Approval runs the facts again against fresh rows. An approval without consent is refused. A manual proposal is never decided by the admin who made it. A proposal whose facts changed is closed as `superseded`, with the reason.
- **Kept true afterwards.** The portal shows a listing only while `stillShowable` holds. A society that falls behind simply stops showing, and nothing negative replaces it.
- **Card text.** The card's line is generated from the payments ("Paid all 12 invoices on time since July 2025."), never typed. The back office can only show or hide it.

**Schema.** Migration `20261021150000_star_showcase` is additive:
- `ShowcaseConsent` records who agreed, as they signed. Its rows are never deleted. Withdrawing consent ends any live listing in the same act.
- `StarListing` records the origin (auto or manual), the status (proposed, approved, rejected, withdrawn, superseded or expired), the figures at the time, the expiry and every actor. A partial unique index allows one live row per society.
- A new permission, `approve_showcase` ("Approve star societies"), gates approving.

**Back office.** The new page is `/admin/star-societies`, linked as "Star partners" under Societies. It has five sections:
- **Raised for review**, with Show and Not now;
- **Proposals awaiting a decision**;
- **On the showcase**, with show or hide for the line, Take off, and the reason a listing is hidden right now;
- **Every society's rating**, for the back office only;
- **Earlier decisions**.

The notification feed gains one aggregate row, "Star partner to review". Like every other source in the feed, it is derived from the rows rather than stored.

**Portal.**
- **Dashboard.** The home page shows "Star partner societies" to every member, with:
  - a stats strip: societies served, star partners, and how many societies have nothing unpaid past due (aggregate only);
  - the carousel: it advances every 5 s, has a visible Pause control, pauses on hover and focus, and starts paused for reduced motion, as WCAG 2.2 SC 2.2.2 and the W3C carousel pattern require; it is also a scroller a phone can swipe;
  - a "See all" link to `/portal/star-societies`.
- **Own rating.** A member with the billing grant sees "Your payment rating" on the dashboard. The billing page (`#payment-rating`) shows the full version: each unpaid invoice stated plainly ("Invoice FT/… of ₹… was due on … and is unpaid as of …"), and the published rule. The word "defaulter" never appears on the portal.

**Verified.** On a scratch database built from every migration, with fixtures for three cases: a society paying on time, one with a bill 41 days unpaid, and an unrated one.
- **Browser, 28/28, zero console errors:**
  - the notification is raised;
  - only the on-time society is raised, and Show is disabled until consent is recorded;
  - the consent is stored, and the approval writes the generated line with a 90-day expiry;
  - the proposer is not offered Approve on their own proposal;
  - approval without consent is refused in words, and a different admin approves after consent;
  - the portal shows both stars, the line and "1 of 2" with nothing unpaid past due;
  - the late society sees its own unpaid invoice stated plainly and "Held at 2 stars…", and never appears on the showcase or the full list;
  - reduced motion starts paused, and there is no sideways scroll at 390px;
  - withdrawing consent takes a society off the portal.
- **Server refusal.** `approve_showcase` was revoked in Postgres behind the open dialog. The server refused by name, wrote nothing and logged `showcase.approve_refused`.
- **Checks.** 1,511 unit tests pass (25 new); `tsc`, `lint` and `build` are clean.

**Not built, and why:**
- **Staff behaviour.** Left out at the user's call.
- **Private notice-and-reply.** The report's recommended sequence (a dated notice in the portal, at least 15 days to pay or dispute, and a dispute that pauses the flag) is not built. The own-rating card already states each unpaid invoice plainly.
- **Disputes.** The rating has no dispute exclusion because invoices have no dispute record yet.

**Before launch, counsel should check four things:** the consent wording, the confidentiality clauses in the agreements, the MSMED Act's applicability, and the final text of the BNS exceptions.

## The founders' "what is not on time" page (2026-10-23) — user-asked, researched first

**The ask, verbatim**: "Dashboard for Manish and Yogesh... 4 things — How many payments, live
metering issues, current installation status, my meetings, all customer complaints, demo status —
which are not on time." Researched first (`docs/research/reports/Founder operations dashboard.md`):
about two thirds of the data Portfolio already loads (meters, below-band circuits, the notification
feed, meetings), and the real gap across every domain was that "not on time" meant something
different in each one, or nothing at all, nowhere written down in one place.

**One new permission, one new page, one pure rule table.** `AdminPermission.view_founder_dashboard`
(migration `20261022210000_founder_dashboard_permission`, additive — one enum value), granted via
`/admin/users` like `approve_showcase` already is, not a second hard-wired email alongside
`isSuperAdmin` (whose own comment already says that is "not a general pattern"). `/admin/founders`
is a dedicated route, not an extension of Portfolio — Portfolio already runs 13 reads every admin
pays for, and this page's payment aggregates, installation board and demo facts are reads nobody
else needs. `src/lib/lateness.ts` holds every threshold in one written table, with tests: six item
types already had a real deadline somewhere in the code (invoices, tasks/visits via `taskState()`,
installation days via `evaluateDayGateChain()`, demo result reviews via `reviewUrgency()`, monthly
inspections, gate passes); three had none at all (complaint tickets, meter alerts, demo
pre/post-install windows) and are **PROPOSED** thresholds the report argues from industry/Indian
practice, named as proposals rather than facts — 1 day to take up a complaint / 5 to resolve it, a
meter alert reading red at 48h (offline) or 24h (out of range) with an unacknowledged marker at 4h,
a demo window reading amber at 7 days open / red at 10, a booked replacement 2 days overdue.

**The page**: a header chip + one-line summary ("1 meter issue · 1 open ticket"), a never-collapsed
"Not on time" table merging all five domains into one row grammar (type, society, item, a clock in
words, a tone chip, a named action link) — overdue invoices collapse to one row per society (the
same rule this codebase already learned once 14 identical inspection reminders made a bell
meaningless) — then a meetings strip (`<YourTasks>`, reused unchanged, not re-derived), then five
cards: Payments (received this month, outstanding, the 5-bucket aging bar matching Zoho's own
defaults so the founders can cross-check the source system, top-5 overdue societies, retail
invoices kept as a separate line since they are a different ledger and whether they count was the
user's call, not a default), Meters, Installations, Complaints, Demos.

**Each card degrades on its own.** The five reads run through `Promise.allSettled`, not `Promise.all`
— a thrown query loses only that one card's rows (logged as `founders_dashboard.card_failed`,
shown on the card as "Couldn't load this card's figures just now — the rest of the page is
unaffected"), never the whole page. INV-06's own rule ("every list surface defines loading, empty,
error and degraded states") was the reason to build this rather than let one bad read take the
founders' own page down.

**Deliberately not built, stated rather than silently dropped** (per the report's own list): deal-
stage ageing (needs a `stageEnteredAt` migration this pass didn't add); the CON-13 phase
(overdue/warning/suspended) as a line separate from "past due" on each invoice row — the figure is
correct, the extra phase label is a refinement for a follow-up, not required for the page to be
honest; per-card `<Suspense>` streaming (the degrade-on-failure behaviour is built, the latency
optimisation is not); pushing a notification when something breaches its threshold (the report's own
explicit "not in v1" call, to avoid training the founders to ignore a second alert channel).

**Verified in a browser (4/4 plus an earlier 2/2 refusal check, zero console errors)**: a non-founder
account sees no sidebar link and is redirected server-side on a direct URL hit (the gate is real, not
a hidden button); a real disposable fixture (one 6-day-old open ticket, one 50-hour-old offline meter
alert with no owner) rendered correctly in both the merged table and its own card, with the right
tone and the right fallback action ("Assign" rather than crashing on a null owner), then removed and
confirmed by count; the happy path shows no degraded-card notice and "All clear" when nothing is
late; no horizontal overflow at 390px. 1,540 unit tests (22 new in `tests/lateness.test.ts`),
`tsc`/`lint`/`build` all clean. Not yet deployed — this work is on its own branch,
`feat/leadership-dashboard-blocks`, not merged into `android-app`.

**One process note worth keeping**: a long-lived `next dev` process from earlier the same session
(up since 10:16AM) started throwing "Sign-in is unavailable right now" for every login attempt —
not a wrong password, `authorize()` genuinely throwing — because it had been running since before
the `view_founder_dashboard` migration landed and was holding a stale Prisma client. This is the
same lesson this file has recorded several times before (CLAUDE.md's own standing rule): restart
`next dev` after any migration, a long-lived process does not pick up a new generated client on its
own, and the symptom can look exactly like a credential failure rather than a stale-client one.


## The back-office menu reorganised, with a jump-to search (2026-11-19) — user-asked, designed first

**The ask**: "see everything is at its right place… most used prioritised to top, no duplicates, each
submenu under the correct menu", researched against other products; designed on the canvas
"Admin navigation" (https://claude.ai/artifact/WiWGqo73fwrAg15S1v9RvW) and then built, keeping the
jump-to search. Mid-build the user added: "make sure the user access don't get affected".

**The menu** (`src/components/app-shell.tsx`, CMP-19 in `00-global-patterns.md`): Home · Founders' page ·
Tasks · Schedule · **Approvals** (Corrections, Date changes, Visit sign-off, Bill release) | Societies ·
Lighting · **Service** (customer visits, inspections, society requests, team help desk) · Deals · Billing ·
Water · Inventory | **Settings**. Societies went from 12 links to 6. The three approval queues that sat in
three groups, plus the date-change queue that had a page and no link, are one group. Settings' eight links
became one page (`/admin/settings`, sections from `src/lib/settings-sections.ts`); its link lights on any
settings page, including `/admin/users` and `/admin/inventory/setup` (NavItem `alsoMatches`), and every
settings page's back link goes to it. Renamed, menu and page title alike: Portfolio → Home, Marketing
enquiries → Website enquiries, Support tickets → Society requests, Defaulter societies → Defaulters,
Pending approvals → Corrections (page: "Corrections waiting for approval"). Order is by role cadence —
there is no page-view data to rank by.

**Access unchanged, checked rather than asserted**: a throwaway script called the old and the new
`AppShell` for all 256 combinations of the seven permissions and the named account, and compared the
pages each could reach (menu ∪ Settings page). Identical, with two intended exceptions: Date changes
gained a link (the page was already open to every admin), and Bill release is hidden from anyone without
`release_billing` (the page always redirected them). No page's own gate changed.

**Counts** only on Approvals, and only what waits on this viewer (layout `approvalCounts`): corrections
for the named account; date changes for `approve_date_changes`, never one's own (the named account may);
visits for `approve_visits`, never one's own; release for the accountant.

**Jump to…** (`src/components/jump-to.tsx`, matcher `src/lib/jump-search.ts` with tests): under the brand
and at the top of the phone drawer; ⌘K / Ctrl K anywhere. Offers exactly the pages this viewer's menu
offers, each Settings page and Notifications, with the old names as keywords; plus every society
(read in the layout). Arrow keys, Enter, Esc.

Verified in a browser on dev: order, Approvals and Service contents, the Settings page and its lighting
on inventory setup, jump-to by keyboard (old name "support" → Society requests; "hyde" → the society) and
by click, the phone drawer with no sideways scroll. 1,630 unit tests, `tsc`/`lint` clean.

**Founders' page follows the defaulter rule (2026-11-19, user-caught)**: Mahagun Puram's offline-meter
alert showed on the Founders' page Meters card but not in the Notification centre the card links to —
it is one of production's 3 societies marked a defaulter (with Gaur Saundaryam and Ace City), whose
alerts the Notification centre moves to the Defaulters page. "It should be same": the Founders' page
now leaves defaulter societies' meter alerts out of both its "Not on time" list and its Meters card,
and the card says "N more from defaulter societies — Defaulters →". Society requests and the overdue
list were left alone: each links to its own full list (Society requests, Release queue), which
includes defaulters, so they already match where they point.

**The billing board is retired (2026-11-19, the user's call: "Monthly close is doing what Billing
Board was built for")**: the menu item is gone; `/admin/billing` now redirects to
`/admin/billing/close`, so old links and bookmarks still land somewhere useful, and jump-to still
finds Monthly close by "billing board". The calculation pages (`/admin/billing/[calculationId]`) are
unchanged; their back link now goes to that society's monthly close for the same month. Billing pages
that refuse a visitor now send them to `/admin` (not to the retired board), and their back links and
the intake's header link point at Monthly close. The board's "Run month" button (the readings-based
run, CON-47 phase two, not used in the live monthly path) went with it; `runCalculation` stays in
`src/app/admin/billing/actions.ts` for when that phase is built. Verified in a browser on dev.

**Deactivated portal accounts are listed, and can be reactivated (2026-11-19, user-asked)**: the
society page's Portal accounts card now ends with a collapsed "N deactivated accounts — cannot sign
in, hidden from the society" list, each with **Reactivate** (`reactivatePortalAccount`,
`manage_users`, logged `portal_account.reactivated` / `_refused`). Deactivation never deleted the row
(there is no hard delete for a portal account), so reactivating restores the old password and
grants. A former office-bearer returns as committee when another account holds the designation —
one office-bearer per society. The customer portal already showed active accounts only (its account
list, invoice emails and push recipients all filter `isActive`), so nothing changed there. Verified
in a browser on dev with two test accounts, removed afterwards.

**No review warnings or tariff on the customer portal (2026-11-19, user's call)**: the society no
longer sees "Under review — N days need checking", amber under-review bars on the Live savings
trend, the "off the top of this scale" note, the pump room's "N of M days are estimated" box,
"est."/"spread" marks, estimate counts and legend, the dashboard pump card's "N days estimated", or
"at ₹7.24 / kWh — your recorded tariff". Days still under review are simply left out of the chart
and the month-so-far figure (they were already excluded from the sums). `PumpSavingsPanel` takes
`forSociety`; the back office keeps every marking. **A real defect found doing it**: the portal's
society-wide daily series marked a date "under review" whenever ANY circuit's reading that day was
untrusted, hiding the other circuits' good days — RG Residency's lift lobby had a month of complete,
normal days (~12.5 kWh, ~61%) and the chart showed one bar. A date is now under review only when no
circuit's figure stands; the sum and baselines already held only the circuits that counted. Not yet
checked in a browser: dev has no society with both a good and a bad circuit, so RG on stage or
production is where it shows.

**The society's pump room page rebuilt for a phone (2026-11-19, user-asked: "mobile design is
cluttered and most of the info is unreadable"; designed on the canvas "Pump room on a phone",
https://claude.ai/artifact/D864vJ6LYMoZbWJioLiLTx)**: with a baseline on record, `/portal/pump-room`
renders `pump-savings-portal.tsx` instead of the three metric charts and the back office's savings
panel — one large "Saved since the automation started" figure with "<month> so far" and "Yesterday"
as full-width rows (no truncated tiles); one sentence for efficiency ("29% less electricity for every
kilolitre of water pumped") with two labelled bars; one 14-day chart with a Saved / Electricity /
Water switch plus best day and average; the day table as a list (date + weekday, kWh used / KL
pumped, ₹ saved in green) grouped by month, earlier months collapsed; the method stated once at the
bottom. No estimate or tariff marks, regular (not monospace) digits, 13–17px text, 44px+ targets. Same
savings view the back office reads; a room without a baseline keeps the old charts and table. New
`weekdayShort` in format-date. Verified at 390px and 1440px on a temporary dev fixture (no sideways
scroll, nothing truncated, no warning text, tabs switch), removed afterwards.

## More than one Smart Life (Tuya) account syncs at once (2026-11-19) — user-asked

"Give option to add multiple credentials so more than one account can sync at once." Settings →
Water tank API now lists every account, each with its own name, credentials (secret write-only) and
connection status, plus **Add another Smart Life account**. Migration
`20261119100000_tank_api_accounts` (additive): `TankApiConfig.label`, and `WaterTank.tankApiConfigId`
(the account a tank came from, `ON DELETE SET NULL`), backfilled to the existing `singleton` row. The
`singleton` row stays the first account — it carries the alert thresholds and cannot be removed; any
other account can (its tanks stay listed with their history and stop refreshing). Saving tests the
connection first and syncs the account; a second account with an Access ID already saved is refused.
The half-hourly `tank_level_sample` job and "Sync now" loop every account, each in its own try/catch
so one failing account (logged `job.tank_account_sync_failed`, error on that row) never stops the
others; live reads on the tank page and the portal use the tank's own account
(`resolveTuyaConfigFor`). Env credentials still work as a fallback when no account is saved.
Verified on dev against the real account (12 devices, 10 tanks, all 13 rows linked to `singleton`);
a duplicate Access ID and bad credentials were both refused with nothing saved. A real second account
needs its own Tuya cloud project's Access ID and secret. 1,630 unit tests, `tsc`/`lint` clean.

## A portal account's type can be chosen on reactivation and changed later (2026-11-19) — user-caught

Reactivating a former office-bearer silently brought it back as committee, and nothing let anyone
change an account's type afterwards. `setPortalAccountType` (`manage_users`, typed refusals logged
`portal_account.type_refused` / `reactivate_refused`) replaces `reactivatePortalAccount`. Reactivate
now opens a dialog asking what the account comes back as (defaulting to its old type), and every
active account has **Change type**. The one-office-bearer rule moves the designation rather than
refusing: making an account office-bearer turns whoever held it into committee (the dialog names
them first), and the sole office-bearer cannot be made anything else until another account is made
office-bearer. Verified on dev in a browser with test accounts on RG Residency (change to manager;
reactivate as office-bearer moved the designation; demoting the sole office-bearer refused), RG's
real accounts restored afterwards.

**Same day, corrected (user-caught on production): several office-bearers, and the back office sets
modules.** Making a second account office-bearer demoted the first, and committee/manager accounts
saw only the dashboard: accounts created from the back office were stored with no module grants,
and only the society's own office-bearer could grant them. The user's call: a society may have more
than one office-bearer, keeping at least one — `setPortalAccountType` no longer demotes anyone, and
ending/replacing a member refuses only when their account is the last office-bearer (members-flow
"second office-bearer" refusal removed). The society page's dialog is now **Change access** (type +
"What they can open" module checkboxes, office-bearers see everything implicitly), the same dialog as
Reactivate; `createPortalAccount` gives committee/manager a starting set (electricity, water tanks,
documents, inventory, tickets view). Portal copy that said "exactly one" office-bearer updated.
Existing accounts with no modules (e.g. RG's "karan") are fixed from the dialog. Verified on dev:
modules saved and shown as portal tabs for a committee account, two office-bearers side by side,
back to committee allowed while another office-bearer exists; fixture removed. The society's own
transfer act on the portal is unchanged.

## A forwarded batch of EMS emails is ingested report by report (2026-11-19) — user-asked

One email ("Fwd: RG emails") carried 50 earlier EMS reports as attached `.eml` files. Gmail lists the
attachments of attached emails alongside the outer message's (here 50 `.eml` + their 50 `.xlsx`), but the
sweep searched only the vendor's subject and took the first spreadsheet. Now: `GmailAttachmentRef.enclosedIn`
names the forwarded email an attachment sits in; the sweep searches `{subject:"EMS-Automated daily Report"
filename:"EMS-Automated daily Report"}`, files EVERY spreadsheet in a message as its own ingest
(`{messageId}:{nnn}`, labelled from the forwarded email's name), and skips a file whose SHA-256 is already
stored. Run on production the same day: 40 new RG days (17–18 and 22 Jul, 28 Sep – 1 Nov, 18 Nov; 10 files
byte-identical to reports already held were skipped), the gaps re-spread from the meter's total.
**Four July files (19, 20, 21, 23 Jul) are from a different meter** — decimal readings, no water column, a
~76,000 kWh register while RG's read 22,358 on 18 Jul and 24,927 on 22 Jul — so their days were removed and
their ingests kept as `parse_failed` with that reason; 19–21 Jul and 23 Jul – 27 Sep are now spread days.
Backup of the readings before the run: `/tmp/ems-readings-backup-*.json` on the production box. Not yet
deployed (the running worker still has the old sweep; daily vendor emails are unaffected).

**Second batch, same day ("Fwd: RG second lot", 50 reports, 9 Aug – 2 Oct), and the other meter handled in
code.** 14 more files were the second meter (no water column, register ~91,000–105,000 kWh), so
`applyIngestToMeter` now refuses, as `parse_failed` "Not this pump room's meter", a report with no water
reading once the room's own reports carry one (logged `pump_room.ingest_other_meter`). RG's pump days were
then rebuilt from every stored report in date order (email and spread days deleted, the typed-in report days
24 Jun – 8 Jul kept): 80 read days between 17 Jul and 18 Nov, 45 spread days, 18 reports set aside as the other
meter, no day above 708.5 kWh and no backwards register. Who the second meter is (RG's fire or STP room?) is
still to be confirmed.

**Third and fourth lots, and the "other meter" turned out to be RG's original meter (2026-11-19).** "RG 3rd
slot" (12 Jun – 8 Aug) and "RG 4th slot" (15 Apr – 12 Jun) brought 98 more reports; together the other,
electricity-only meter's reports run 15 Apr – 2 Sep, and its rise over RG's baseline period (12 May – 2 Jun) is
17,428 kWh against the baseline report's 17,270 — it is the pump room's original meter; the water meter began
24 Jun, and each day's email came from one or the other, never both. **User's call: count its electricity.**
New `EmsPumpReadingOrigin.other_meter` (migration `20261119120000`): once a room's water meter has days, a
report with no water reading is stored as an `other_meter` day — its kWh from its own report (differenced
against the previous day only when that is also an `other_meter` day), never differenced against by the water
meter's days, never replacing a water-meter or typed-in day. Inside a water-meter gap, `spreadGapAround`
(`pump-gap.ts`, tested) gives every day a share of the water rise, keeps the other meter's kWh, and divides
the rest of the electricity rise over days neither meter reported. `applyPendingIngestsForMeter` applies
water-carrying reports first so the judgement does not depend on arrival order. An older report no longer
replaces the meter's cached latest reading. RG rebuilt from all 197 distinct reports: 101 water-meter days,
84 other-meter days, 12 spread, 10 typed-in; estimated days in the savings view 116 → 1; overall since 24 Jun
₹2,20,876 / 30,508 kWh at ₹7.24. Known blip: 25 Apr's file is a part day (192 kWh) so 26 Apr reads 1,408.
To run this before a deploy, the enum value was added to production's database directly (`ADD VALUE IF NOT
EXISTS`, so the migration is a no-op on deploy) and the Prisma client was regenerated on disk there without a
restart; the code is not yet deployed.


**A typed-in report day no longer blocks a gap's spread (2026-11-19, user-asked: "why is 9 Jul estimated?").**
9 Jul sat between 8 Jul (typed in from the paper report, no registers) and 10 Jul (emailed); the water meter's
gap 7 → 10 Jul held the typed-in day, and `respreadGap` left any gap holding one unspread. `spreadGapAround`
now keeps a known day's own figures — a typed-in day's kWh and KL, an other-meter day's kWh — and divides the
rest of each register rise over the days lacking that figure. 9 Jul = (17,001 − 15,882) − 548 = 571 kWh and
(313,792 − 311,897) − 942 = 953 KL; RG's savings view now has 0 estimated days. Applied on production through
a temporary copy; the code is committed, not yet deployed.

**A device removed from the Smart Life account leaves the list (2026-11-19, user-caught).** "palm driv s6" (a
GR2PWS meter, `cz`) stayed on production's water tank list after it was deleted in the Smart Life app. The sync
refreshes names for every device the account still lists (all 12 refreshed fine). But the listing no longer
returned that meter, so nothing touched its row again. The row was deleted on production; it had no readings,
alerts or society. `syncTankDevices` now handles a row of that account whose device is missing from a
complete listing. If it has no readings, alerts or society, it is deleted. Otherwise it is kept and marked
offline, so a society's history never vanishes. Both cases are logged `tank.removed_from_account`. Nothing is
removed when the listing comes back empty or hits the page cap.

**A tank whose percentage sensor is stuck reads its float switches (2026-11-21, user-caught).** Palm Drive S6 (a different
"WATER LEVEL INDICATOR" model) showed 0% while the Smart Life app showed 50%: its `liquid_level_percent` has read 0 since
27-May-2026, and its level lives in four float switches the model labels Level 1–4 (switch_3 = 25%, switch_4 = 50%,
switch_5 = 75%, switch_2 = 100% — the same codes as the IT56WLCW controllers). `levelFromProperties` now takes whichever
reported last: the highest wet float switch when the switches changed more recently, else the analogue channel. On the
other tanks the analogue channel is the newer one, so they are unchanged. Its `switch_6` is named "开关6" (Switch 6), not
"Motor", so the valve status this device shows is not a motor reading.

**A gate pass is filed by its date and time, not a month (2026-11-21, user-asked).** A society can have several gate passes
in a month, even in a day, and the month slot made every one after the first "version 2" of it. `StoredDocument.issuedAt`
(migration `20261121090000_gate_pass_issued_at`) holds the date and time printed on the pass (typed, wall clock, UTC-read);
the catalog's `issuedAt` flag puts a datetime field on the upload form in place of the month, and the month is taken from it.
A gate pass's slot is (society, type, issued_at), so each timestamp is its own document and the same timestamp again files a
new version; the plain unique index became two partial ones (period slot where issued_at is null, issued slot where set).
An identical file is refused across all of the society's gate passes; a future date is refused; the read-the-pass check
compares to the day. Verified on dev: two passes on 20-Nov at 10:15 and 15:40 both filed as v1, the first file again at
18:00 refused as a duplicate, a 2030 date refused. Every other document type is unchanged.

## The stock workflow: plan, buy, issue, install, return (2026-11-23) — user-asked, designed first

Built from the ChatGPT prototype the user pointed at, after a design canvas
(https://claude.ai/artifact/KyjfSBxjimi4yhDjnPqXK6, 8 screens). Decisions and the model are in
`docs/engineering/17-inventory-lifecycle.md` § Stock workflow. The user's answers: lights required from the deal,
everything else typed by hand; stock received against a purchase requirement is not reserved, only counted as
on order; the portal's per-item counts come from the records (lights) plus stock (everything else); and,
mid-build, a way to set what is already installed at societies that predate stock tracking.

**Migration** `20261123090000_stock_workflow`, additive: `StockRequirement`, `PurchaseRequirement` (+ lines,
`InventoryBatch.purchaseRequirementId`), `IssueSlip` (+ `StockMovement.issueSlipId`), `StockLocation.kind
employee` with `adminUserId`, movement kind `issue`, unit status `written_off`.

**Code**: pure rules `src/lib/stock-plan.ts` (16 cases); shared core `src/lib/stock-workflow.ts` (issue, install,
return, installed-count correction, PR status), used by the back office's `workflow-actions.ts` and the field
sync route; reads in `stock-workflow-loader.ts`; lights by fitting `src/lib/lights-by-fitting.ts`.
`receiveHistoricalStock` now goes through the shared `recordHistoricalBatch`. Screens: Inventory → Procurement
planning, Purchase requirements, Issue stock, Who holds what; Receive stock can be received against a
requirement; the society's admin Inventory page gains "Lights by fitting" and an editable "Other equipment
installed"; the portal Inventory gains "By item"; the field app's Scan tab became **Stock** (My stock, then a
slip's Install / Return, both queued for no signal; Scan is linked from there).

**Verified on dev**, 24/24 through the browser plus the server refusal: typed requirement and the planning
row (required 4, free 3, buy 1); PR generated at the shortfall, below-shortfall refused, sent, receive form
preselected; over-issue blocked; slip in custody (10 battens, 40 m); due date moved; the phone's install (6 +
36 m) and return (3) reached the office through the outbox; a faulty return arrived faulty; the slip closed at
zero; a society's router count raised to 2, lowering blocked without a reason, then lowered to 1
(`written_off`); the portal listed "WiFi router 1 · LAN wire 36 m" with no sideways scroll at 390px.
Permissions revoked behind an open Issue form → refused by the server, nothing written,
`stock.issue_refused` logged. Fixtures removed by their own ids; counts back to before.

**Known limits, stated**: lights installed through the stock flow do not change the portal's light counts
(those stay the installation record's, by the user's call); overdue slips are not yet on the Founders' page;
no Play-Store-style push when stock is issued. `pnpm build` not run locally (the user's rule) — the deploy builds.

## Water levels read every 10 minutes, and the interval is a setting (2026-11-23) — user-asked

`TankApiConfig.sampleIntervalMinutes` (migration `20261123110000_tank_sample_interval`, default 10, was a 30-minute
constant in the worker). The worker reads it from the singleton row on every reschedule, so a change takes effect
on the next pass without a restart; it is clamped to 5 min – 24 h (`src/lib/tank-sample-interval.ts`, tested).
Settings → Water tank API has a "How often levels are read" card (operations only, like the thresholds); saving a
shorter interval also brings an already-scheduled pass forward. Copy that said "every 30 minutes" now reads the
setting or says "every few minutes". The portal's tank history sends the last two days at full detail and thins
older days to one reading per half hour, keeping every change of level (`thinHistory`), so the page is no
heavier than at half-hourly sampling. Verified on dev in a browser (shows 10, refuses 3, stores 15, pulls the
pending job forward), restored to 10. The running worker on each server picks this up only after the deploy
restarts it.

## A deal is named by its demo circuit on the society page (2026-11-23) — user-caught

Amrapali Princely Estate's service-lines card said "Lift Lobby Tower D" (the deal's scope, typed when the lead was
logged) while the survey's demo circuit was "Lift Lobby Tower G". The card now names each deal by its live demo
circuits' own names, as the survey shows them, falling back to the typed scope only for a deal with no circuit.
Renaming a circuit from the survey also renames its deal when the deal has exactly one live circuit and no other
deal of the same line at the society uses that name (logged `pipeline.scope_follows_circuit_name`), so the deal's
label elsewhere follows. The survey's wattage shows at most two decimals ("14.25W", not 14.24793388429752W).
Verified on dev (card shows the circuit name; a rename carries to the deal and the card), restored.
**Same day, user-asked:** the main admin account (yogesh, `isSuperAdmin`) gets an inline "Edit name" beside each
deal on the Service lines card (`renameDeal`, `societies/[id]/deal-name-actions.ts`). It writes the name to the
deal's scope and to its one demo circuit together; a deal with several circuits is not offered it (rename on the
survey), and a name another deal of the same line at the society uses is refused. Verified on dev: renamed both,
card updated; refused by the server when the account stopped being the main admin behind the open form
(`pipeline.rename_refused`); another admin is not offered it. Restored.

## One name per deal and circuit, everywhere (2026-11-23) — user-caught, the user's call

Amrapali showed "Lift Lobby Tower D" on the deal header, "Lift Lobby Tower G" on the society card and survey, and
"Tower G · Lift Lobby Tower G" on the circuit page. 33 production deals had a deal name different from their
circuit's, and the circuit field was mostly the light type ("basement", "Tube lights"), so the user chose: **the
deal's name everywhere**.

`Circuit.name` (migration `20261123130000_circuit_name`, NOT NULL) is the name every screen shows: backfilled to the
deal's name where the deal has exactly one live circuit, otherwise the old label with a "Tower G · Lift Lobby Tower
G" stutter collapsed. `20261123131000_deal_scope_from_circuit` names a deal that had no name after its single
circuit. `lightType` stays the light type the inventory and offer matching read. Every display (47 former
`circuitLabelOf` sites plus the `location || lightType` ones — circuit page, live monitoring, readings, billing,
deviations, reports, portal, notifications, alerts) now reads `name`. Renames keep the two equal
(`src/lib/circuit-name.ts`): the survey's Edit name and the society card's Edit name rename the deal and its single
circuit together (refused when another deal of the line at the society has the name); a lead edit's new deal name
carries to its single circuit; a new circuit takes the deal's name when it is the first, and a nameless deal takes
its first circuit's. A deal with several circuits names each circuit apart. Frozen documents (published reports,
offer snapshots) keep what they were issued with. Amrapali's deal still says "Lift Lobby Tower D" after the
migration — fix with Edit name once.

## The monthly savings report says how the saving is worked out (2026-11-23) — user-asked

A "How the saving is calculated" section on the report sheet (`monthly-sheet.tsx`, snapshot `basis`, absent on
copies published before): consumption before FirsThing for all the society's lights (demo kWh/day ÷ demo lights ×
total lights × days), kWh saved at the benchmark, × the contract's unit rate = "Saved this month", the arithmetic in
one line, and in bold that the saving is on the agreed benchmark, not the month's meter reading, changing only if
the measured saving moves more than the contract's ± tolerance — with this month's measured figure and whether it is
inside the band. The benchmark is shown exact (66.72%), never rounded where it multiplies. The stale screen-only
note claiming the rupee figure was never computed on the page was removed. Verified on dev with a fixture: one A4
page with zero and Safari-like margins, no page errors; fixture removed. The emailed PDF (`savings-report-pdf.ts`)
does not carry the section yet.
**Same day, user's correction:** the deal name is edited in ONE place — Lead details → Edit → "Deal name" (operations;
it was already there, labelled "Which part does this deal cover?"). The Lead details card now shows the deal name,
and the separate "Edit name" controls on the society card and the deal header were removed. Saving it renames the
deal's single circuit too (`updateLeadDetails`); the survey's per-circuit Edit name stays for naming circuits apart.
Amrapali's lift-lobby deal was set back to "Lift Lobby Tower G" on production (deal and circuit) at the user's word —
the migration had taken the deal's stored "Tower D".

## Homepage testimonials and results from the back office; clearer form submits (2026-11-25) — user-asked

**Testimonials** (`Testimonial`, migration `20261125090000_homepage_content`): a society member writes one in the
portal (new nav item "Share your experience", every member, no grant; consent to being shown with their name and
society is required and stamped; 3 a day per member). It arrives `pending`; Deals → **Testimonials** reviews it —
publish, hold ("Take off the homepage"), reject with a reason, edit the words or attribution, set an order — or adds
one by hand (starts on hold). The homepage shows only `published` ones, by order (section hidden when none). The
three quotes the earlier homepage carried were generic, unattributed placeholders, so they were imported **held**:
nothing shows until someone publishes it.

**Homepage results** ("Real Buildings. Measurable Results."): no longer hard-coded. Every society with a released
month is ranked from the figures its own portal shows (`publishedMonthsFor` — savings weighted by kWh, ₹ saved to
date); the homepage shows the top 3 (`HOMEPAGE_SOCIETY_LIMIT`): pinned societies first (by their order), then the rest
by savings %, then ₹ saved; held ones never (`HomepageSocietyStat`, Deals → **Homepage results**). Rules in
`src/lib/homepage-content.ts` (tested); one loader feeds the homepage and the back office so both show the same order.
A failed read leaves the section out rather than breaking the public page.

**Forms**: the homepage's "Request an Assessment" form now goes behind a spinner on submit, then a thank-you panel
(naming what was sent and the number we will call) with "Request another assessment"; the portal testimonial form
does the same. Homepage inputs and dropdowns are one height (Safari ignored a native select's padding).

Verified on dev, 19/19 in a browser plus a server refusal (pipeline access revoked behind the open page — refused,
nothing published, `testimonial.review_refused`): default ranking, ₹ on each card, equal field heights, spinner →
thank-you → another, consent required, pending → published (on the homepage) → held (gone), reject needs a reason,
pin and hold reorder the homepage. Fixtures removed.
**Same day, user-asked — real people, with photos.** A testimonial carries the person's photo and their building's
photo (`authorPhotoKey`/`buildingPhotoKey`, migration `20261125120000_testimonial_photos`; uploaded by presigned PUT
under the public `Documents/Testimonials/{Society}/` prefix, images only, up to 5 MB, keys checked server-side — a
portal member can only attach keys from their own society's folder). Both the portal form and the back office (add
and edit) upload them, uploading only when the form is sent. A role typed as the name ("RWA office-bearer",
"Secretary") is refused — "Full name" and "Role" are separate fields. In the portal only the society is filled in
(read-only); name and role start empty with placeholders, since a login is often named after its society. The
homepage card shows the building photo across the top and the person's photo (or initials) by their name.
Verified on dev 10/10 including real uploads; fixtures removed (the two tiny test images stay in the bucket —
PutObject-only credentials).

## Installation counts by what was installed, and a work completion certificate (2026-11-26) — user-asked

**The count.** The Days card summed every day's plan ("1653 planned + 50 demo = 1703 against 1200 — 503 over")
while 1,151 had been installed. A plan is only a plan: a day planned at 300 that installs 100 does not leave 200
owed on top of the next day's fresh plan. `src/lib/installation-tally.ts` (pure, tested): a logged day counts its
installed lights, only days not yet logged count their plan; the card now reads e.g. "1,151 installed in 12 logged
days + 50 on the demo circuit = 1,201 against 1,200 contracted — 1 over". The completion card shows "Installed in
total" from the logged days + demo (the count frozen at signing went stale when days were logged after it — 850);
a partial certificate keeps its certified figure.

**The certificate.** The completion card is now "Installation complete" (form: completed and signed off on, signed
off by (society), capacity; button "Mark the installation complete") — still the existing signing act, which starts
billing the day after. Once signed, "Work completion certificate" opens
`/admin/pipeline/[id]/installation/certificate`: letterhead, one A4 page; certificate number, a certifying
statement, summary tiles (demo · full installation · total · contracted), the demo circuits with their replacement
dates, the day-by-day table (date, area, lights installed, and optionally who reviewed and signed off each day —
toggled with "Hide/Show who reviewed each day", `?reviews=0`), the society's sign-off and two signature lines.
Rendered from the rows on every open. Verified on a dev fixture (fixture removed); one page with zero and
Safari-like margins. The society's portal does not show the certificate yet.

**Same day — any row can be corrected, and the certificate locks it to Yogesh (user's rule).** Every day row on the
installation page offers Correct the date, Planned, Installed (once logged) and Delete — including days already
submitted (the old "already submitted" refusals on planned date/count were lifted; deleting a submitted day removes
its logged work and approval with it, logged, and lowers the certificate's total). `refuseInstallationCorrector`
(`src/lib/installation-dates.ts`, tested) gates every installation correction: any admin with pipeline or field
access until the completion certificate exists, then only the main admin account (`isSuperAdmin`); once live a
reason is required. Verified 8/8 on dev, including the server refusal with the certificate generated behind an open
form (`installation.date_correction_refused`). Also on production (data, 2026-11-26): ATS One Hamlet's days 10 and
11 (1 light each) deleted and day 12 renumbered to 10, at the user's word, logged in the change log.

## Installation phases: 1 to 5 sign-offs, each starting billing for the lights installed by then (2026-11-26) — user-specified

**The ask.** ATS One Hamlet was signed off in two steps — 850 lights on 14-Nov (billing from 15-Nov), the full
installation on 23-Nov (billing from 24-Nov) — and the system had one certificate. Asked for: any number of phases from
1 to 5; after each logged day, "Mark phase X complete" or "Mark installation finished"; days after a closed phase fall
into the next phase on their own.

**Model.** `InstallationPhase` (migration `20261126100000_installation_phases`): number, `throughDay` (a phase holds every
day after the previous phase up to it), sign-off date and signatory, `lightsOverride` (cumulative full-installation
lights, demo excluded; null = from the logged days), `isFinal`, its own billing start. Rules in
`src/lib/installation-phases.ts` (pure, tested): which phase a day is in, each phase's figures, and the refusals — nothing
after a finished installation, at most 5 (phase 5 must be final), every day in the phase logged, finishing refused while
planned days remain after it, sign-off not before the phase's last work, not before the previous phase, not in the future,
an override above the previous phase. A phase may close on the same day as the previous one when that phase billed fewer
lights than its days hold (Prateek Laurel: 2,000 of 2,445 at day 7). The society's review gate applies to the phase's days.

**The user's answers.** Count from the logged days automatically, with an override (ATS phase 1 = 850); demo lights counted
once, in phase 1; each phase moves the circuit's billed count to the lights installed so far from its billing month
(`RepresentedCountChange`) — a single phase that is the whole installation leaves the count as agreed, as before; one
circuit per deal for a phased billed count (refused otherwise); Amrapali Tower G = phase 1 with phase 2 pending.

**Nothing existing moves.** Phase 1 IS the completion certificate: its signature and billing start stay the deal's first
billing day, which every billing and monitoring reader already takes. The migration turns each certificate into phase 1,
keeping its recorded count as an override where it differs from the logged days; a certificate with work logged after
its sign-off, or a partial one, is marked partial (installation open). Dry-run on production: 18 deals unchanged and
final; Prateek Laurel and Amrapali Tower G phase 1 with phase 2 pending; ATS One Hamlet split afterwards by
`scripts/fix-ats-one-hamlet-phases.ts` (run once, after deploy).

**Screens.** The Days table carries a band per phase ("Phase 1 complete · 1,048 lights · signed off … · billing from …",
"Phase 2 — in progress"), and the latest logged day of the open phase offers the two sign-offs (operations lead) in a
dialog: date (defaults to the day's work date), signed off by, capacity, the count from the logged days with "the sign-off
states a different count". "Installation complete" lists the phases. The work completion certificate is generated once the
installation is finished and lists every phase. Correcting installation rows is locked to Yogesh once the installation is
finished (was: once any certificate existed). Verified 13/13 in a browser on a one-circuit dev deal (fixture removed,
circuit restored).

**Same day — a recorded phase can be corrected (user-asked: "phase 1 is actually 1,000 lights").** Each row of the
phases table has **Correct**: the count (from the logged days, or as signed off), who signed off and their capacity, and
for phase 2 onward the date (its billing start follows; phase 1's date moves with the certificate under "Correct the
dates"). `refusePhaseCountCorrection` (tested) keeps phases in order — above the phase before, below the phase after.
Phase 1's correction also updates the certificate's recorded count and signatory; correcting the latest phase moves the
circuit's billed count from its billing month. Same authority as every installation correction (Yogesh once finished),
logged in the change log. Verified 5/5 in a browser (fixture removed).

**Same day — the Days table redesigned, and the onlooker can be changed (user-asked).** Each day is one line: day,
date, area, planned, logged, photos, society review, gate, then the day's next step (Start this day / skip the gate /
reopen a disputed day) and a ⋯ menu holding its corrections (planned date, planned count, installed count, work &
approval dates, delete day). The menu is fixed to the viewport so the table's scroll box cannot clip it, and opens
upwards near the bottom. Fixed column widths (`table-layout: fixed`) so opening a day's details never re-flows the
table. The phase sign-offs moved into the open phase's band ("Phase 2 — in progress · At day 3: Mark phase 2 complete ·
Mark installation finished"). The phases table shows installed and billed separately ("+151 new · +48 held over from
phase 1"). Phase 1's date is corrected in its own Correct dialog (through the certificate's date correction, so billing
follows); the separate "Correct the dates" button is gone; date checks compare each sign-off with its own phase's days.
`changeOnlooker` (same correction authority, logged) with a Change control beside the onlooker — days awaiting review
pass to the new onlooker. Note for CSS: rules placed beside `.tbl` land in a lower layer than the `.btn-*` rules, so a
rule meant to override a button must sit beside the button rules.

## 12-hour circuits: a day counts on 8 to 15 hours with a reading (2026-11-26) — user-specified

The readings validation learned each circuit's working hours from its own history; nothing let anyone say a circuit
runs 12 hours. `Circuit.workingHours` already held 24 or 12 (on production 24 at 24, 6 lift lobbies at 12, 23 unset),
so it is the switch: `scheduleOf(workingHours)` — 12 or fewer is a 12-hour circuit. `classifyDayHours` (tested) judges a
12-hour circuit on the hours that carried a reading: valid from 8 to 15, invalid below 8 (the meter missed most of it)
or above 15 (lights ran when they should not have), with the reason in words on the automatic exclusion. A 24-hour or
unset circuit keeps the learned rule unchanged. An older uploaded row whose hours-with-data are unknown (only its row
count, 24 whether or not those hours read zero) is not judged. Applied by the meter projection, the monthly upload
(now passing hours with data) and the backfill script. **A defect found by testing it:** re-projection skipped days
whose reading had not changed, so a new rule never reached existing days — it now re-judges a day when its class,
expected or present hours moved, and restates an automatic exclusion under the new rule (a hand exclusion is left
alone). The live monitoring page has a 24-hour / 12-hour switch (operations lead, logged, re-checks the circuit's days
at once); the registry's edit form re-checks them too when working hours change; the readings list labels an invalid
12-hour day "Too few hours — 7h (12-hour circuit: 8–15)" / "Too many hours — 16h …". Verified on dev with 181 real
hourly days: 24-hour 14 valid; 12-hour exactly the 2 days with 8–15 hours valid, 0 misclassified; back to 24 restores.

## The invoice intake list redesigned (2026-11-27) — user-asked, designed first

Designed on the canvas "Invoice intake listing" (https://claude.ai/artifact/GrQrppFUKtnCoisxzCrAAx), then built on
`/admin/billing/intake`. **Five tabs replace the thirteen chips** (`INTAKE_TABS` in `src/lib/intake-list.ts`): To do
(not read, could not read, duplicate, needs review, ready, sent back) · Awaiting release · Released (superseded included)
· Filed as document · All. The list opens on To do, which is always the same tab, so it stays predictable (2026-09-24's
reason for opening on All). Under To do, its parts are small sub-chips, shown only when they hold something, so the error rows keep a filter of their own.
`?view=` still accepts the old view keys. **Overdue only** is a red toggle on the tab row and answers across every tab.
Rows are **grouped by the confirmed month**, with each heading giving the count and total; rows with no month yet come first.
The Month column is gone, so full society names fit. **The status column is one cell**: the stage chip plus the payment
chip. A released bill that is past due reads "Unpaid · N days overdue": `daysPastDue` uses the live bill's due date, or the
review's. The payment chip is dropped while a bill is only attached, because the stage already says so. The Uploaded
column became **Due**, sortable and red when overdue. Totals drop a trailing ".00" and use regular tabular digits.
Row actions are short: Read / Retry + By hand, Review / Submit, Open month →. **The drop zone is one slim strip**
with Upload PDFs, and files can be dropped anywhere on the page (a page-wide overlay shows while dragging). The Zoho
line is a "Zoho connected / fetch failed" chip in the header. Bulk actions sit in a bar that appears once rows are
selected; select-all is in the table header. Below tablet width the rows show as a stacked list. Verified on dev with
temporary rows (removed afterwards): desktop at 1180/1440px and phone at 390px show no sideways scroll and no console
errors. 4 new unit cases; 1,695 tests pass.

## Each society has a public page at firsthing.earth/<name> (2026-11-27) — user-specified, from their own example

**The ask**: a page per society at an address like `firsthing.earth/hydepark`, which anyone with the link can open. The
RWA shows it to residents as evidence of the initiatives FirsThing carried out. The look came from the user's "Featured
Community" HTML. The user's rule: **no rupee amount anywhere**.

**The URL.** `src/app/[slug]/page.tsx` sits at the top level, beside the app's own folders. A static folder (/admin,
/portal, /login, /field, /api, /marketing, /i…) always wins over the dynamic route. `RESERVED_SLUG_KEYS` (in
`src/lib/society-slug.ts`) keeps every one of those words from being a society's address. A test reads `src/app` and
fails when a new top-level folder is not reserved. A visit matches on letters and digits only (`publicSlugKey`, unique),
so `/hydepark` and `/hyde-park` both work: the stored address ("hyde-park", `publicSlug`) is canonical and the other
form redirects to it permanently. Addresses come from the name, with a leading "The" dropped and the rest lower case
and hyphenated. Migration `20261127090000_society_public_page` backfilled every society this way, adding "-2" on a clash
and "-society" on a reserved word. New societies get an address when they are created, through
`newPublicPageFields`. The proxy needs no change: an unprotected path passes through. The stage access gate still covers
stage.

**What the page shows**, all of it from the records, through `src/lib/society-public-page.ts`:
- name and location;
- "partner since", from the billing start, or else the agreement's signature;
- the initiatives in place:
  - LED lights installed, counted by a new shared `installedLightTotals` (`src/lib/society-lights.ts`), which the
    portal's Inventory now uses too, so the two can never disagree;
  - the number of water tanks monitored;
  - for pump-room automation, the percentage less electricity per kilolitre;
- energy impact, from released months only: kWh saved, % saving, months verified, and the pump room's kWh saved;
- the society's latest published testimonial (published is the approval, as on the homepage), with its building photo as
  the page photo (otherwise a monogram panel, never a stock photo of some other building);
- RWA members by name and position only, while `publicShowLeadership` is on (on by default since the user asked the same day; the
  switch hides them for a society that does not want them shown);
- a printable certificate of recognition dated `publicPagePublishedAt`.

The page shows no rupee figures and no phone numbers. A terminated society or a page switched off answers 404. The page
asks search engines not to index it (`robots: noindex`), because it is shared by the society rather than found by
search.

**Back office.** The society page has a "Public page" card with the link (`firsthing.earth/<address>` in production,
otherwise this server's own address), Copy link and Open. Operations can change the address (reserved words and
clashes are refused) and the live switch, name the office-bearers, and give the RWA's own story paragraph
(`savePublicPage`, logged). Adding the root dynamic route made the `no-html-link-for-pages` lint rule flag the
timeline's CSV download link. That link is a route handler, so it keeps a plain `<a>`, marked as such.

**The domain.** `firsthing.earth/<address>` works once `firsthing.earth` is served by this app (the DNS / reverse-proxy
cutover, still a separate infra step). Until then the same page answers on whichever host serves the app.

Verified on dev in a browser:
- signed out, the page opens with no "₹" anywhere;
- `/adityaurbancasa` redirects to `/aditya-urban-casa`;
- an unknown address gives 404, and `/admin` still sends you to sign in;
- there is no sideways scroll at 390px;
- the admin card refuses "admin", saves a new address, and the joined form of the new address opens it;
- a society with installed lights (fixture, restored afterwards) shows the lighting cards.

6 new unit cases; 1,700 tests pass; `tsc` and `lint` clean.

**Same day — a dedicated section, and a switch per section (user-asked: "from where can I edit each society's page?
what to show what to not").** **Societies → Public pages** (`/admin/public-pages`) lists every society's page: its
address, whether it is live, and how many sections are shown. Each row opens an editor (`/admin/public-pages/[id]`)
with the address, the live switch, and one row per section. A row says what the section shows **now**, read from the
same loader the public page renders from (`loadPublicPageForSociety`), and has its own Show switch. Rows with nothing
to show yet ("No released month yet", "None published", "No current members") say so in amber and link to the screen
that fixes it (Testimonials, Members). The Community story row holds the RWA's own text.
`Society.publicHiddenSections` (migration `20261127110000_public_page_sections`; keys in
`src/lib/public-page-sections.ts`) records what is hidden. RWA members keep their own switch. The hero, the spotlight
card and the contact band always show. There is one Save, disabled until something changes. Editing is for
operations; anyone else sees the settings read-only. The society page's card became a summary with a link to the
editor. Verified on dev in a browser: hiding the story and the members took the story off the public page while the
certificate stayed; showing them brought it back.

## The Documents page redesigned (2026-11-27) — user-asked, designed first

Designed on the canvas "Documents page" (https://claude.ai/artifact/PZrS5ko3kSWEFWVuxhWCtv), then built.
**Step 1, "What are you filing?"** — the type dropdown became tiles in three groups (KYC · Agreements & bills · Past
reports & site papers). Each tile has an icon and one line on what happens to the file (`doc-type-display.ts`). The
catalog still decides validity and routing. **Only types filed here are offered:** the meter export and the filed
invoice copy have `uploadHere: false`. They used to sit in the dropdown and lead only to a pointer, and the user
asked why the meter export was offered at all. They now appear in one "Not here:" line naming their own screens. A
link that arrives with one of them in `?type=` still shows the pointer. Picking a tile folds the grid into one bar with
**Change**, so step 2 sits directly beneath it: the user found the note invisible under eleven tiles. **Step 2,
"Which society, and when?"**, holds the operation note, a society typeahead (`SearchSelect`, name plus location), the
month (or the issued date and time for a gate pass), the file drop with the accepted types, and the one Upload & file
button. All the existing checks (presign, the client-side and server-side sniff, the gate-pass read-back) are
unchanged. **Recently filed** (`recently-filed.tsx`) groups entries by the India day they were filed. Each entry has
its type's icon, a Filed / Withdrawn chip, its file, time and who filed it, and a search box. The header counts what
was filed and withdrawn in the last 7 days. Verified on dev at 1280px and 390px with no console errors: nine tiles
and no meter tile, the gate pass showing a datetime field with the note in view, and Change bringing the tiles back.

**Same day — a separate All documents page (user-asked: "this list is too long… the all-documents link is not there…
document listing should be a separate page").** The Documents page now shows only the **five** latest filings, with
an "All documents (N) →" link on the card and in the header. **`/admin/documents/all`** lists every filed document,
newest first: All / Filed / Withdrawn chips with counts, a search across society, type, file and who filed it, type and
society filters, 25 to a page with Newer / Older, and Open / Withdraw on each row. A withdrawn version stays with its
reason. A document's own page now goes back to this list. **One layout lesson:** a screen-reader-only header label
(`sr-only` is `position: absolute`) escapes an `overflow-x-auto` box that is not itself positioned, and widened the
whole page on a phone (scrollWidth 793 at 390px). The scroll box is now `relative`.

### Savings measured against benchmark OR theoretical consumption (2026-12-02, user-specified)

A saving is "(before − after) ÷ before". "Before" was always the demo's measured baseline. An
agreement can instead be priced on the lights' **theoretical** draw, so each circuit now stores both
figures side by side and names the one it uses:

- `Circuit.preInstallBaseline` — **benchmark consumption** (unchanged, demo-measured).
- `Circuit.theoreticalBaseline` — **theoretical consumption**: Σ count × W × h ÷ 1000 of the same
  lights (the load inventory when its lines add up to the demos' lights, else lights × the circuit's
  wattage × working hours — `expectedDailyKwh`). A cache like the baseline: written only by
  `resyncCircuitFigures`, and **frozen once a light-count change is on record** (the inventory may
  then carry lines the rescale added). The migration backfills it for commissioned circuits.
- `Circuit.savingsAgainst` (`benchmark` default | `theoretical`) + reason/by/at; changing it is a
  billing-affecting act (INV-03): operations lead only, reason required, old value to `ChangeLog`
  (`setSavingsAgainst`, `refuseSavingsAgainstChange`). `CircuitFeeLine.savingsAgainst` records what
  a bill was raised on, so a released bill is never restated by a later switch.

**One check, everywhere.** `src/lib/savings-baseline.ts` → `savingsBaselineAt(circuit, date)` reads
`savingsAgainst` and returns the relevant stored figure. A light-count rescale moves the theoretical
by the same newCount ÷ oldCount ratio as the benchmark. Every reader that states a *saving* uses it:
monthly calculation (`billing/actions.ts`, `invoice-month-loader.ts` → fee lines, invoice-first and
re-derive), the monthly report and its rupee estimate (`report-data.ts`), portal energy, meter view,
live monitoring, deviations review, band alerts. **Deliberately left on the benchmark**: day
*plausibility* (offline/suspect classification in `monitoring-projection`, portal "under review",
release-queue flagged days) — a data-quality check on what the meter measured, not a statement of
saving — and the demo's own reports/benchmark derivation.

Consequence to know: `contractedFeeForCircuit` derives the fixed monthly fee from the baseline in
force, so switching a circuit's basis moves that circuit's contracted fee. That is intended — the basis
is the number the agreement was priced on — but it is why the switch needs a reason and authority.

**Calculation trace** above every monthly savings report (`CalculationTrace`, `savings-trace.ts`,
operator pages only, `no-print`, not in the published snapshot): the basis, both stored figures, the
figure in force with its origin (demos / inventory lines / rescales), exclusions, the month's readings,
the saving with its formula, the contract comparison and the rupee figures, plus checks (trace vs
report, stored theoretical vs inventory, released bill vs report). A published snapshot only carries
`savingsAgainst` when it is `theoretical`, so existing published months still compare equal.

Verified on Galaxy North Avenue-II, Nov 2026 (read-only production query): benchmark reproduces the
report's ₹64,758.57 exactly (0.46789 kWh/day per light × 1,180 × 30 × 62.06% × ₹6.30). Not yet run:
`pnpm build`, the migration against any database, a browser pass.

## Menus renamed to what each page does, a Savings reports page, and society tabs (2026-12-03) — user-asked, from two research reports

Built on branch `feat/menu-reorg-savings-reports` from `docs/research/reports/Menu names audit.md` and
`docs/research/reports/Admin menu and savings reports.md`. No permission gate changed; every old label is a
jump-to keyword (`OLD_NAMES` in `app-shell.tsx`).

**Back office.** Field work moved to the pinned block (a field-only account no longer sees a "Deals" group
holding only it). Approvals: Billing changes (was Corrections) · Date changes · Visit approvals · Release to
society, each page retitled and stating which kinds it holds. Societies: Societies · Defaulters · Star partners
· FM companies · Documents · Date checks (was Timeline; each society's own chronology is now its Records tab).
Lighting: Savings vs benchmark · Meters · Monthly readings · Demos in progress · Light fittings catalog. Water
unchanged. Billing: **Savings reports** (new) · Monthly close · Invoice intake · Sent emails · Retail customers
— Deviations is off the menu (nothing in the live path raises one) and found by jump-to. Service: Society
visits (was Customer visits). Sales (was Deals): Leads & pipeline · Website enquiries · Testimonials ·
Featured societies (was Homepage results) · Public pages. Inventory: Stock with employees (was Who holds
what), Scan stock. Settings: Society member positions, Monthly email template, Pump-room mailbox (Gmail),
Email sending (AWS SES) — its subtitle corrected —, Cleanup switches, and **Water tank API (Smart Life)**
added (operations team, its page's own gate). Founders' page card "Complaints" → "Society requests".

**Customer portal.** Home · Savings · Bills & payments · Documents · Lighting & meters · Water tanks · Pump
savings (shown only when the society has a pump-room meter) · Installed devices · Complaints & requests ·
Committee & access · Share your experience. The phone bar follows the same order (Home · Savings · Bills &
payments). Documents labels invoices "Invoice copy"; the Savings tab's water card is "Pump room savings"; the
account page is "Change password".

**Savings reports** (`/admin/savings-reports`, billing readers): every monitored circuit of a billing society
for one month (default the month just closed), grouped by society, "Needs attention" first. Status per
circuit-month (`src/lib/savings-report-status.ts`, tested): No readings · Not published · Published vN ·
Withdrawn, with "Changed since vN" (the live snapshot rebuilt and compared with `sameSnapshot`) and the
month's close email date. Filters (status, society, basis, search) kept in the URL. Bulk: Publish N (each
through the circuit page's own `publishSavingsReport`, so every rule holds; refusals named per row) and
Download PDFs (`/admin/savings-reports/pdf`, the published versions, one page each). Withdraw stays on each
report's page; the email stays in Monthly close. A "12 months" view shows each society's worst status per month.

**Society tabs** (`society-tabs.tsx`): Overview · Lighting (circuit registry) · Water · Savings reports ·
Billing · People (members) · Service · Records (documents, timeline, public page, installed devices), each its
own URL. Lighting/Water show only when the society has that service; Savings reports once it has a circuit.
New tab pages: reports, water, billing, service, records. The header's Members/Timeline/Circuit
registry/Inventory buttons went into the tabs.

Verified on dev in a browser: every new and renamed page 200 with no console errors, tabs on every society
page, no sideways scroll at 390px on Savings reports. 1,764 unit tests, `tsc`/`lint` clean.

## Agreement files follow one name (2026-12-04) — user's rule

Every agreement file is named `<Society-In-Title-Case>-Agreement-<signing date YYYY-MM-DD>.pdf`, hyphens
throughout (`agreementFileName`/`titleHyphen` in `src/lib/document-keys.ts`; acronyms kept, e.g.
`ATS-Greens-Paradiso`). The executed-agreement upload names the file by the agreement's signing date; an
agreement filed from Documents takes the signing date of the society's agreement signed in that month, else
the month. The stored file name follows the key, not the uploader's own file name. A second file for the
same society and date takes `-v2`.

Applied to production the same day by `scripts/rename-agreement-files.ts` (backup
`~/firsthing-backups/prod-before-agreement-rename-20261204-0057.dump`): 52 objects copied to their new names
in the same folders, 80 rows (30 agreements, 50 filed copies) repointed, every one checked to open. 17 filed
copies with no signing date on record keep the month. The old objects stay in the bucket — the app's
credentials cannot delete.

Same day: the 10 data-import agreements whose PDFs were never uploaded (their links answered S3's
AccessDenied, its reply for a missing key) were re-uploaded by the user after the agreement page learned to
check the file is in the bucket and offer the upload when it is not (`s3ObjectExists` in `src/lib/s3.ts`).

## Late fees, the dues hold and the termination date (2026-12-04) — user-specified, replacing CON-13's clock

**The user's rules, settled one question at a time:** an unpaid bill brings a late fee on the next invoice;
another late month brings it again on the whole pending amount; a run of unpaid months puts the account on
hold (portal limited, services paused); a stated date after that, services are terminated. The portal says
it all plainly. Recorded as a CON-13 amendment in `00-intake.md`.

**Choices:** late fee = a % of the amount unpaid past due, charged once per late bill (`LateFeeCharge`, one
per trigger bill, fixed when charged, voided not edited); the rate is per contract with **no default**
(`Contract.lateFeePct`, set by the operations lead on the agreement page with a reason, ChangeLog) and so is
how many late bills in a row before it starts (`lateFeeAfterMonths`, default 1). Hold = `monthsBeforeHold`
bills in a row unpaid past due (default 3); termination date = hold + `daysToTerminate` (default 30); both in
Settings → Late payment & hold (`DuesSetting`). On hold the portal opens only Bills & payments, Documents and
the account page (`HoldGate`); termination stays operations' act — the system notifies, never terminates.
Paying everything past due lifts the hold; recording a payment re-runs the society's sweep at once.

**Safeguards, because the rules would otherwise act on history:** only bills falling due from
`DuesSetting.startsOn` count (set when the row is first written — the first sweep after deploy), and a late
fee applies only to bills falling due after the contract's rate was recorded (`lateFeeSetAt`). Operations
is notified 3 days before a hold (a payment nobody recorded would otherwise hold a society that has paid)
and when a termination date passes.

**How the fee reaches the invoice:** Zoho is read-only from here, so Monthly close lists the late fee to add
("Late fee" line) and intake marks the society's unbilled late fees billed when a submitted invoice carries a
late-fee line. `isLateFeeLine` keeps such a line from being read as a savings fee (it is usually under a 99xx
services code). Rules: pure `src/lib/dues.ts` (tested); reads and the sweep: `src/lib/dues-loader.ts`; the
`arrears_sweep` job now runs `sweepAllDues` (the old 17-day suspension logic and the same-day-confirmation
rule are gone). Migration `20261204090000_late_fees_and_dues_hold` is additive.

## The signed agreement read by AI, confirmed by a person, then saved (2026-12-04) — user-asked

"Use AI to read the agreement and auto fill the data after confirming with the user — read and put in a temp
field, show the data and ask to confirm; once confirmed save permanently." On the agreement page (main
admin account, as the correction it feeds): **Read the agreement with AI** reads the signed copy
(`src/lib/agreement-extract.ts`, Gemini with model fallback) for each area's minimum lights,
pre-installation consumption per month and agreed saving %, the pricing (share or fixed fee, the party
named), unit rate, tolerance, term, spare lights and the late fee. Every figure comes with the words it was
read from; anything unclear comes back as a question, never a guess.

The reading waits in `Agreement.termsExtraction` (temporary; migration
`20261204130000_agreement_terms_extraction`). A scanned agreement took ~3½ minutes to read on dev — longer
than the proxy in front of the app waits — so the read runs in `after()` and the page shows "Reading…" and
refreshes itself; a read the server never finished (a restart) is offered again after 10 minutes. The review
(`agreement-read-panel.tsx`, pure proposal in `src/lib/agreement-terms.ts`, tested) shows each term beside
what is on record, amber where they differ, editable. **Confirm and save** goes through the existing
`correctAcceptedOfferTerms` (the accepted offer and the contract's terms in force; the pre-installation
figure recorded as the agreement's own) and `setLateFeeTerms`, with the reason "Read from the signed
agreement (<file>) and confirmed by <email>", then clears the reading. **Discard** saves nothing.

Verified on dev against Gaur Saundaryam's real signed copy: read 2,000 lights, 28,800 kWh/month, 62.43%,
FirsThing 40% / society 60%, ₹6.67, ±5%, 36 months, 50 spare lights, late fee 1% after two consecutive
months, and asked about the blank signing date; confirming wrote exactly those into the offer and contract
and the change log, and cleared the reading. Dev restored afterwards.

## Savings measured "as per agreement" (2026-12-05) — user-chosen

Gaur Saundaryam's trace showed the circuit's theoretical consumption at 0.4749 kWh/day per light (42 × 20 W
+ 5 × 18 W surface lights, 24 h, ÷ 47) against the agreement's 0.48 (28,800 kWh/month ÷ 30 ÷ 2,000 — every
light priced as a 20 W tube): 1.1% apart. Of three fixes offered (bill on the agreement's figure, correct the
inventory, accept the gap) the user chose the first.

`SavingsAgainst` gains `agreement`, beside benchmark and theoretical. `Circuit.agreementKwhPerLight`
(migration `20261205120000_savings_against_agreement`, which also backfills it) caches the accepted offer
term's consumption per light — its stated pre-installation consumption ÷ the lights it priced
(`termKwhPerLight`, `src/lib/offer.ts`), else the demo's baseline per demo light. `syncAgreementKwhPerLight`
(`src/lib/agreement-kwh.ts`) rewrites it inside every write that accepts an offer (back office, portal, the
agreement import) or corrects an accepted offer's terms (so the AI agreement read's confirm too).
`savingsBaselineAt` on the agreement basis = per-light × the lights counted that day, so a light-count change
moves it by the same ratio as the other two figures. The switch keeps its rule (operations lead, reason,
change log) and refuses `agreement` when the accepted offer states no figure. Every reader goes through the
resolver; the circuit page shows the figure beside the other two, and the trace, report snapshot, live
monitoring, deviations, meter card, savings-reports filter and portal wording name it.

## Spare lights kept at societies: swap, exchange visit, signed gate pass (2026-12-08/09) — user-specified, researched and designed first

**The ask**: FirsThing leaves working spare lights at each society so it can replace a faulty light
itself; the society records how many it swapped; the team is told, an exchange task visible to everyone
opens, someone takes N fresh lights and brings N faulty back on an auto-generated gate pass, prints it,
gets it signed, scans and uploads it; the signed pass is always downloadable under the society's
documents, with a full per-society history. Research: `docs/research/reports/Spare light stock at
societies.md` (consignment stock; a "delivery challan cum gate pass" under CGST Rule 55(1)(c), not a
supply, no tax; e-way bill only above ₹50,000). Design canvas: https://claude.ai/artifact/VhJFe2hnGoPxk16BrqesoX.

**Model** (migration `20261208090000_spare_lights`, additive): `SpareLightEvent` is the ledger —
`opening | society_swap | visit | correction`, each with a working and a faulty delta; the balances
are sums, never typed totals, and rows are never edited. `SpareExchange` is one visit and its gate
pass: number `GP/<FY>/<nnnn>` (per Indian financial year, IST, ≤16 characters), `open → taken → done`
(or `cancelled`), planned give/collect, who took it, the visit day, its task, what actually changed
hands, the shortfall reason, the signed copy's key and its filed `StoredDocument`. At most one open or
taken exchange per society (partial unique index): a later report while one is live adds to its
planned counts. Spares are NOT installed lights — nothing here touches installed or billed counts, and
the inventory unit ledger is not involved (the spares are counted, not coded).

**Rules** (`src/lib/spare-lights.ts`, pure, tested): a report can't exceed the working spares on
record; levels are urgent at a fifth or fewer of the agreed spares, soon at half or fewer (no agreed
figure → urgent only at zero); a visit can't collect more faulty lights than are on record; a shortfall
needs a reason — "still at the society" keeps the gap as faulty and opens the next exchange for it,
"broken in handling / reported too many / lost" writes it off with a required note; nothing closes
without the signed copy. Agreed spares = the society's activated, unterminated contracts' term version
in force today (`spareStockCount`), summed.

**Flow and screens**: the portal's **Spare lights** page (inventory grant; shown once anything is on
record) — working out of agreed, faulty to collect, the visit on its way, signed gate passes, history;
**Record lights we replaced** for the office-bearer or a member holding tickets_manage. Recording
pushes to every field and operations account and opens the exchange. Back office: Inventory → **Spare
lights at societies** (every society, filters, Take it); the society's **Spare lights** tab (set
what's there and correct a count — operations only, reason required; record a swap told by phone —
field or operations; the open exchange; history with gate pass links); **Tasks → Up for grabs** and a
notification ("Spare lights to exchange") until someone takes it; taking it makes a task for that
person due on the visit day, which is moved only by its exchange (closing it by hand is refused). The
exchange page (`/admin/spare-lights/[id]`, phone-friendly, also listed in the field app's My work):
download the gate pass, enter given/collected (and the reason for a shortfall), upload the signed
copy → filed as a `gatePass` StoredDocument (so it shows under the society's Documents on both sides),
ledger rows written, exchange and task closed in one transaction. The gate pass PDF
(`src/lib/gate-pass-pdf.ts`, `/api/spare-exchanges/[id]/gate-pass`, admins or that society's members
with inventory or documents) is one A4 page on the letterhead: particulars, table A working given,
table B faulty received, before/after counts, three signature boxes, copy marking. GSTIN, HSN and value
are blank lines to fill in until `COMPANY.gstin` is set.

**Verified on dev** (29/29 plus 3/3, rows and log lines asserted, fixtures removed by count): opening
50; the society records 25 → 25/25 and `GP/2026-27/0001` opens; notification, Up for grabs and the list
show it; taken → task; PDF 200 for admin and the society, 404 signed out; a write-off without a note is
refused with nothing closed; closed at 25 given / 23 collected with the 2 written off → 50/0, gate pass
filed, task done; a second report opens a new exchange; **refusals driven through the server** —
Take it with the actor's permissions removed behind the open page (`spares.refused`) and a portal
member whose tickets_manage was removed behind the open form (`spares.portal_swap_refused`); no
sideways scroll at 390px.

**Not built, stated**: the field app's offline queue (the exchange page needs signal); linking the
lights handed over to issue slips and the faulty ones back into office stock as units; a reminder when
a taken exchange's visit day passes. For a CA: that the agreements keep title with FirsThing, whether a
scan is enough as the stored challan, and the out-of-State stock question (see the report).

## Document review, the naming rule, one savings report, two-decimal savings (2026-12-09) — user-asked

**Why.** A Hyde Park savings report was filed under Arihant Arden and shown on Arihant Arden's portal.

**Document review** (`/admin/documents/review`, Societies → Document review). Every filed document a society sees — agreement, savings report, pre/post-installation report, inspection report, gate pass (`REVIEWED_DOC_TYPES`, `src/lib/document-naming.ts`) — reaches the portal only once a person has reviewed it (`StoredDocument.reviewedAt`). Invoices keep their own release gate. Existing documents are hidden until reviewed, as the user asked.
- **AI reading.** The `document_review_read` job reads one unreviewed document every 30 minutes, oldest first (`src/lib/document-review-read.ts`). It reads the society printed on it and its dates: a report's month, a pass's or inspection's date, and an agreement's prepared-on (page 1) and signed-on (by the signatures). Each value is stored with the words it was read from in `DocumentAiReading`. A busy or rate-limited reader leaves no reading, so the next pass retries. A file it cannot read is marked so, and a person checks it by eye. The reading is never applied by itself.
- **Review screen.** The file is shown beside on-record vs AI-read values, with mismatches flagged (`reviewFlags`, tested). The form starts on what AI read. Saving moves the document when the society or month changed: it is filed in that slot with the next version, renamed, and copied in S3 (`CopyObject`). An agreement's `executedS3Key` follows. Every change goes to the change log with the old value. "Take off the portal" undoes a review, with a reason. Permission: the document type's own (`manage_pipeline`).
- **Lists the society sees.** The portal Documents list (`societyDocuments(…, { forSociety: true })`), portal notifications and the generated-report suppression read only reviewed filings. A spare-exchange gate pass is reviewed when filed: its society and date come from the exchange.
- Migration `20261209120000_document_review` is additive.
- **Verified** 22/22 in a browser on dev with a real agreement:
  - AI read Ace Aspire, prepared 18-Mar-2026 and signed 01-Apr-2026 (8 min on the free key);
  - the fixture filed under Settlement Nexus was hidden from that portal and flagged;
  - it moved and was renamed `Ace-Aspire-Agreement-2026-04-01.pdf`, and the file is in storage;
  - the change log holds the old values;
  - the server refused once the permission was removed behind the open form.

**Naming rule** (the user's): `<Society-Name>-<Type>-<Date>[-<Reference>][-vN].<ext>` for every filed type (`conventionalName`, `CONVENTIONAL_LABEL` in `document-keys.ts`).
- The date in each name: an agreement takes the day it was signed, a gate pass its date and time, a report or bill its month.
- Applied at upload. `fileName` follows the key, and `originalFileName` keeps the uploader's name.
- Existing files are renamed when reviewed.

**One savings report.** The user's rule: the demo savings report and the post-installation savings report are the same report.
- Every page that showed the deal's demo report now renders `PostInstallDoc` for each demo the report stands on, built from the accepted days (`src/components/demo-savings-docs.tsx`). Those pages are the portal's `/portal/reports/demo/[id]`, the back office's print page, and the deal's report page.
- The post-installation report gained the society-wide figure the demo report carried: saving on the replaced lights × total ÷ replaced.
- A report naming no demo with its lights replaced keeps the old layout.
- The portal dashboard card links to the report rather than drawing a second copy.
- The three reports now differ only in their days: pre-installation (before only), post-installation (before and after), and monthly (the month's days against the benchmark).

**Two fixes in the same pass:**
- **Monthly report.** It now shows "How the saving is worked out" for kept fittings (snapshot `exclusion`, present only when something was kept, so other published copies still compare equal).
- **Light counts.** Both reports now say "44 lights replaced (53 on the circuit, 9 kept)" where they said "53 demo lights stand in for 750" (the society figure was always extrapolated from the 44).

**Savings percentages show two decimals everywhere** (the user's rule): admin, portal, reports (`pct()` in `report-format.tsx`), emails, alerts and the public page. Load-test, variance, fault-rate and pump figures keep their own precision.

**Light-count changes scale only the counted lights (2026-12-09, the user's formula).** `rescaledBaselineFor` (`benchmark-rescale.ts`, tested) and `rescale-basis.ts`: `((commissioned baseline − kept fittings' draw) ÷ commissioned lights × new lights) + kept draw`, always from the commissioned baseline and the count it was measured on. Arihant Arden's 9 ramp lights (1.30 kWh/day) are no longer scaled with the tubes, and a later change is no longer divided by the current count instead of the commissioned one (the old second entry read 22.54 ÷ 54 × 51). Recording, correcting and the form's preview all use it. `scripts/fix-rescale-kept-draw.ts` recomputes the entries already on record. The production dry run lists 7 entries:
- Arihant Arden: 27.66 → 27.37 and 21.29 → 25.92;
- Gateway Towers: 20.65 → 25.57 (the same chaining bug);
- four more, by hundredths.

The production run is still waiting on the user's go-ahead.

**Corrected the same day (user-caught): the wrong report was kept, and 64.09 vs 64.12.**
- **The demo savings report format is the one that stays.** The demo report pages, the portal card and the deal's report page are back to `DemoReportView`. The circuit's post-installation page and the portal's post-installation page now show the deal's demo savings report standing on that demo (`findDemoReportFor`, `src/components/post-install-report.tsx`; only a shared one for the society). Where none has been generated yet, they show the day-by-day record. `demo-savings-docs.tsx` is removed.
- **Every saving is worked out from the figures as printed** (`savingsFromPrinted`, `circuit-load.ts`): baseline, average and the kept fittings' draw at two decimals. (22.54 − 8.92) ÷ (22.54 − 1.30) = 64.12%, never the unseen 22.539 / 8.923 / 1.296 giving 64.09% beside a formula reading 64.12. It extends the 2026-12-03 rule for demo averages to the kept draw, the per-day saving and the period summary (a single-baseline period uses the printed average). The demo report works its measured figure out from its own snapshot the same way, so an already-shared version agrees with its formula.

**Light-count to-do** (user-asked: visible until every one is fixed; they fix them one by one): `/admin/rescale-check` (Lighting → Light-count fixes).
- `loadRescaleMismatches` reads live which entries' stored baseline differs from the formula.
- **Apply corrected figure** (main admin account; `applyRescaleRecompute`) updates one entry, logs the old figure, resyncs the circuit and re-derives its published months.
- A standing notification ("Light-count figures to fix") stays in the bell until the list is empty.

## Kept fittings can change on a date (2026-12-09) — user-asked

"What if those 9 surface lights change — count and wattage, any of it or both? Since the day it changes the
system should use the updated count and wattage after that date. Like 9 × 12 W becoming 5 × 24 W."
`KeptFittingChange` (migration `20261209150000_kept_fitting_changes`, additive): a dated, voidable change to a
kept line's count, wattage and hours; the line itself is never edited, so every day before the change keeps the
old draw. `exclusionAt(ex, at)` in `circuit-load.ts` applies the latest change on or before a day: the kept line
comes off at its new draw and the before figure moves by the same shift (new − old), because the meter now
measures that draw instead — the replaced lights' share is unchanged. Every per-day saving passes its date
(`savingsPct`/`savingsFromPrinted(…, at)`: monthly report, live monitoring, monitoring projection flags, invoice
day classification, the portal's month view); `EXCLUSION_DEVICE_SELECT` carries the live changes so every reader
gets them. The demo's own figures never move (they take no date). Only a kept line of a kind that was not also
replaced takes a change — a kept line of the replaced kind is a share of the meter, corrected on the replacement
(`refuseKeptFittingChange`, tested). Not before the lights were replaced, not in the future, one per day, a note
required. Load inventory → kept line → **Record a change** / **Void** (operations lead), logged in the change
log; figures resync and published months re-derive from the change's month. `describeExclusion` explains each
change ("From 01-Dec-2026 the kept Ramp light 12W are 5 × 24 W for 12 h = 1.44 kWh/day, in place of …").
Verified 10/10 in a browser on dev (fixture demo removed afterwards).

**Same day — "Correct watts / hours" on a locked line (user-caught: Arihant Arden's kept ramp lights run 24 h,
not 12).** A figure wrong from the start is a correction, not a dated change: `correctLockedLoad` (operations
lead, reason required, change log per field, the same demo-lock rule as Correct count) rewrites the line's watts
and hours for every day, resyncs the figures and re-derives published months from the replacement month. "Record
a change" stays for fittings that really changed on a date. Verified on dev (preview 2.59 kWh/day, saved, logged).

**Same day — Arihant Arden's November report (user-caught: 45.23% where the user worked out 64.34%).** The
user's method — ((22.54 − 1.30) ÷ 44 × 51) = 24.62 for the replaced lights; from 01-Oct 5 × 24 W × 24 h =
2.88 kWh/day kept; (24.62 − (11.66 − 2.88)) ÷ 24.62 = 64.34% — is the system's formula, and the system reproduces
it exactly once its inputs are right. Three things were wrong: (1) the report's day rows used the demo's
deduction while its average used the monitoring one (rows 56%, average 45.23%) — rows now use the monitoring
deduction; (2) the full installation had recorded the 9 kept ramp lights as replaced, which leaves nothing kept,
so the monitoring view took nothing off and ignored the 01-Oct change — a dated change on such a line is now
refused, and the inventory line says so when one already exists (the record is corrected on the installation
page); (3) the stored baseline 21.29 is the old rescale formula's — the to-do's 25.92 is right.

**Same day — the monthly report works the saving out in plain words (the user's rule: "the report should always
clearly mention the extra lights, their consumption and how it is used for calculation — everything so simplified
that everyone can understand it").** `savingsWorking` (`src/lib/savings-working.ts`, pure, tested on the user's
Arihant figures) is stored in the report snapshot whenever lights that are not FirsThing's are on the circuit. The
sheet shows "Lights on this circuit that are not FirsThing's" (the demo's kept lights with their count, watts,
hours and kWh/day, and each dated change — "From 01-Oct-2026 there are 5 lights of 24 W in their place … 5 × 24 W ×
24 h = 2.88 kWh/day … taken off this month's meter reading") and "How this month's saving is worked out" in the
user's three steps: our lights before (22.54 − 1.30 = 21.24 for 44, ÷ 44 × 51 = 24.62), this month less the other
lights (11.66 − 2.88 = 8.78), saved and the percentage (15.84 ÷ 24.62 = 64.34%). The headline sentence and the
baseline tile read the same "our lights" figures. Printed (two-decimal) figures throughout, so the words equal
`savingsFromPrinted`'s result. The 9 ramp lights stay 12 W × 12 h on production (checked; never changed).

**2026-12-10 — the kept-fittings record said one thing and meant another (user-caught).** The installation page's
"How many were replaced with energy-saving lights?" opened PREFILLED with every kept fitting, so saving it untouched
recorded them all as replaced by FirsThing, which moves them into the saving and stops taking them off. Both
outcomes on production match that default: Arihant Arden's 9 ramp lights (09-Dec) and Aditya Mega City's 7 street
lights (27-Sep). The user read "replaced with energy-saving lights" as the society's own swap. Now: the field
defaults to 0 and asks "How many did FirsThing replace with our own lights?", saying lights the society swapped stay
not ours (record them as a dated change); the summary says what each outcome does ("replaced by FirsThing — counted
in the saving, no longer taken off" / "still on the circuit, not ours — consumption taken off"); the circuit's
inventory line shows both the demo record and the installation record; the dated-change refusal names the record
and the exact place to change it; and the installation form refuses to record none kept while a dated change is on
record. Data not changed — the two records are the user's to correct.

**2026-12-10 — two of the calculation-trace checks were wrong (user-caught on Arihant Arden).** "Verified savings:
trace vs report" worked the saving out its own way without the dated kept-fitting change (48.17% against the
report's 56.08%); the trace now takes `exclusionAt` per day and its figure from `periodSavingsSummary`, the report's
own function, so the two cannot differ. "Consumption per light" divided the demo's 22.54 by all 53 fittings,
counting the 9 kept ramp lights; on the benchmark basis it now takes the fittings not ours out and divides by the
lights replaced ((22.54 − 1.30) ÷ 44 = 0.4828). The fee check (₹14,080.63 vs ₹14,000) is a real difference, not a
bug: the agreement priced 0.48 kWh/day per light (360 ÷ 750, 20 W × 24 h) and the circuit measures against the
demo's 0.4828 — 0.6% more, and the report's saved ₹ follows it.

**2026-12-10 — an agreement's numeric dates are settled by the document itself (user-caught on Ace City).** The
document reader took the signature line's "11/10/25" as 11 October, putting the signature before the agreement was
prepared (23-Oct-2025), while the notary stamp says "10 NOV 2025" and the stamp paper "10/11/2025". The user's
rules, now `settleAgreementDates` (`src/lib/document-dates.ts`, tested on Ace City): a date written with the month
as a word is certain and decides how the document's numeric dates read; an agreement is never signed before it was
prepared nor before its stamp paper was bought; an ambiguous numeric date takes the reading these rules leave
standing, else the one nearest a certain date, else day-first. The reader now also returns every other date on the
document (stamp paper, notary, attestation) with its words, and the stored notes say which rule decided.

**2026-12-10 — a filed document is dated by itself, not by its upload (user-caught: every old record read
27-Sep-2026, its bulk-upload day).** The society's documents list (back office and portal) dates each filed document
by `documentOwnDate`: an agreement's signing date, the date confirmed on review, a gate pass's own date, what AI read,
and only then the upload time. Upload times are never rewritten — the detail line still says "uploaded …".
Same day, user-asked: the month tabs and the order within them follow the document's own date too, and a document
with no date of its own (not yet reviewed or read) is placed and labelled by the month it is filed for — never by
its upload day. Back office tabs and the portal's month groups use the same rule.

**2026-12-10 — a document filed as the wrong type can be re-filed (user-caught: a savings report filed as a gate
pass).** The AI reader was told "this should be a gate pass", so it said so; it is now told what the file was filed
as and that it may be wrong, to judge the kind from the page (with what a savings report vs a gate pass looks like),
and agreement-date settling follows the kind it read. `docTypeFromKind` (`document-naming.ts`, tested) maps the
reading to a filed type, and `reviewFlags` flags "Different kind of document". The review page shows a Document type
row (on record vs AI read) and a banner, and the form has a Document type select that starts on the type AI read.
Saving with another type re-files the document in that type's slot: next version there, renamed by the naming rule,
copied in storage, `issuedAt` cleared unless it becomes a gate pass, and the change logged (field `docType`). Needs
the permission of both types. Verified 9/9 in a browser on dev with a fixture (removed); the test PDF stays in the
bucket under `Documents/ATS_Greens_Paradiso/` (PutObject-only credentials).

**2026-12-11 — a document can be marked for re-upload, and review moves on to the next one (user-asked).**
`StoredDocument.reuploadRequestedAt/ById/reuploadReason` (migration `20261211090000_document_reupload_marker`,
additive). On the review page, **Mark for re-upload** with a reason saying what is wrong with the copy. The document
leaves the default "Not reviewed" list (and the header counts), goes under a **Needs a new copy** tab with its
reason, comes off the society's portal if it was reviewed, and the AI reader skips it. Its page shows a banner with
**Upload the correct copy** (the Documents page with type and society preselected), and **This copy is fine — clear
the marker**. Reviewing a marked document clears the marker. Both acts are logged. **Next document:** reviewing,
marking, and "Skip — next document" go to the document after this one in the list's own order (filed oldest first,
still to review, not marked), wrapping round. Before, saving always went back to the oldest one that AI had read.
Verified 8/8 in a browser on dev (fixtures removed).

**2026-12-11 — invoices on the Documents pages (user-asked: "it should have a section for invoices as well on
document page or at least a navigation button").** Released billing invoices were only on Bills & payments, so a
society's Documents list never showed them. The portal's Documents page puts the document list first, directly under
the title, with nothing above it (the user's rule); the shared demo reports, the latest inspection and an
**Invoices (N) — Bills & payments →** button follow below it — shown only to a member holding the billing grant, since due dates and payment
status are that grant's to show. (A full invoice card was tried first and withdrawn the same day, user-caught: it
sat above the documents and pushed them down — the Documents tab's purpose comes first.) The back
office's "Documents shared with the society" card ends with the same list (each number links to its billing
month) and a "Billing tab →" link. Same rule as Bills & payments: released months only, voided invoices left out.
Verified 8/8 in a browser on a dev fixture (removed), including 390px with no sideways scroll.

**2026-12-22 — the spare-lights list covers every signed or billed society, and every record is updated from it
(user-asked).** `/admin/spare-lights` now lists every society whose agreement is signed (pipeline not closed lost),
whose contract is running, or that has a released month — whether or not spares are on record — plus any society
holding spares or an open exchange. Each row has an Update column with the society tab's own acts (Set what's
there, Record a swap, Correct), each dialog naming the society. **The agreed figure can be corrected**
(`correctAgreedSpares`, operations; reason required): each running contract's term version in force and its
accepted offer take the new spare count, old values to the change log; spares never touch a bill. Rows of a
multi-part society list each deal's figure (`agreedSpareParts`). Columns read "Agreed spares". ATS One Hamlet's
1,200 (its light count typed into the spare field) is corrected from here. Verified 8/8 on dev (row count matches
SQL, blank reason refused with nothing written, 40 saved and logged, row dialogs open); dev restored.

**Same day — the spare-lights list redesigned (from the "Spare lights at societies" canvas,
https://claude.ai/artifact/C6hipMqtrqTFLJTtY69Eba).** The page opens with "N of M societies counted" (a bar) and the
totals, then a **Needs a look** card per society whose figures are probably wrong — `spareFlags` (pure, tested): agreed
spares at half the installed lights or more (ATS One Hamlet's 1,200 = its light count) or more working than agreed. The
table (`spares-table.tsx`, client) is grouped by need — needs a look, visit open, running low, not counted, counted —
with chips and a search that filter in place; one short place line per society instead of the whole address. Each row:
a pencil beside the agreed figure, the working/faulty bar, a level chip, last counted, and ONE next step (Record count,
Review agreed, Check count, Record a swap, Take the visit) with the rest in a ⋯ menu fixed to the viewport so the
table's scroll box cannot clip it (`SpareForms` slot mode). **Count several at once** (`/admin/spare-lights/count`,
operations): every uncounted society on one screen, one date for all, "Fill empty rows with the agreed figure", empty
rows skipped, one save (`setOpeningBalances`, each row through `setSpareOpening`; failures named per row, the rest
saved). The society's own Spare lights tab shows the same flag. Verified on dev: 9/9 (search, chips, menu, pencil, two
counts saved as two opening events, coverage updated, no sideways scroll at 390px, no console errors); events removed.

## Homepage images: relevant solution photos, and a society's own building photo (2026-12-24) — user-asked

The four solution cards (lighting, pumps, water, energy) had generic stock photos. They were replaced with options the user picked from labelled sheets: a basement car park under tube lights, two pump motors, an electrical control panel (Unsplash, free licence), and for water a drawn illustration (`public/home/water-tanks.svg`) of residential towers with rooftop tanks and a level card, since the free libraries have no usable photo of tanks on a multi-storey society. The user asked for society photos from Google Maps; not done — those photos belong to their uploaders and Google's terms forbid republishing them. Instead `Society.buildingPhotoKey` (migration `20261224090000_society_building_photo`): Sales → Featured societies has a Building photo column (upload / change / remove, pipeline access, under the public `Documents/Testimonials/{Society}/` prefix, key checked against that society's folder, logged `homepage.building_photo_set`). The homepage results card and the society's public page use it, else the society's published testimonial's building photo, else a stock image; the "images are illustrative" line shows only while a card uses a stock image. Verified on dev with a temporary released month (removed): upload → own photo on the card and no disclaimer; remove → stock and the disclaimer back; no sideways scroll at 390px.

## The unit lifecycle knows where a unit is, and stock can arrive straight at a society (2026-12-24) — user-caught, researched

The inventory guide's lifecycle diagram showed a faulty unit going from a society straight to repair. The
code allowed it: `nextState` read only the status, so a unit marked faulty at a society could be sent for
repair, recorded repaired (landing `in_stock` at the society), scrapped or returned to the supplier without
ever coming back. The user's rules, confirmed by `docs/research/reports/Device lifecycle states and
transitions.md` (ServiceNow keeps Defective/Pending repair under In stock, never In use; SAP, Dynamics,
Odoo and Zoho record the fault on a return document and move stock only when it is physically received;
vendors want failed units inspected and claimed together):
`nextState(status, kind, at)` now takes the unit's location kind (office / employee / site, read in
`applyUnitMove`), and a faulty unit at a society must be brought back to an office before repair,
repair-recorded, supplier return, scrap or transfer — each refused with "bring it back to an office first".
A repaired unit returns to office stock and is deployed from there; a unit out for repair cannot be deployed
or "brought back"; it can still be returned to the supplier or scrapped. The "Repaired" move reads
"Repaired or checked OK — back to stock" (the no-fault-found outcome). Receive stock gained **Straight to a
society**: the delivery's units are received at that society's site and deployed there from the arrival date
(one receipt row, as historical stock already is). The overview's faulty tile splits faulty at offices from
faulty to bring back from societies. Verified 11/11 in a browser on dev (receipt to RG Residency, faulty at
site, repair and scrap refused, brought back, sent, repaired, redeployed); fixtures removed by id.
**Not built, from the report**: a fault report on a deployed unit that is not yet removed, a separate
quarantine/NFF condition, an `awaiting_replacement` status and a link from a warranty replacement's new serial
to the unit it replaces, a "found" move for a lost unit, and challans for site → office and office → supplier.
