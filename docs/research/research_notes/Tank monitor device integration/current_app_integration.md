# How the app integrates Smart Life (Tuya) water-tank sensors today, and where a new tank-monitor vendor plugs in

All sources are files in this repo, cited as `path:line`. Line numbers were read on 2026-12-29 on branch `chore/aws-agent-rules` (commit a0fa451). Nothing was edited, migrated or run.

## 1. The client: `src/lib/tuya.ts` (signing, endpoints, read-only by construction, level reading, connectivity)

### Takeaway
All vendor knowledge lives in one 421-line module, `src/lib/tuya.ts`, plus a pure signing helper. It knows four GET endpoints and no command endpoint, which is how INV-08 is enforced. The module turns Tuya "properties" into the fields the app stores: level %, online, reported-at, motor on and motor status. "Online" is whatever Tuya's device list says. The app has stopped treating a quiet sensor as a fault, except for one leftover on the portal (§1 Inferences).

### Cited Findings
- **Read-only by construction.** The module comment says the only endpoints it knows are the token, the device list and a device's shadow properties. It has no command endpoint, "deliberately — INV-08 makes the platform monitor-only for pump hardware". — `src/lib/tuya.ts:5-18`
- **Config types.** `TuyaConfig = { baseUrl, accessId, accessSecret }`, `TuyaDevice` (tuyaDeviceId, name, productName, productId, category, isOnline) and `TuyaProperty = { code, value, time }`. — `src/lib/tuya.ts:20-31`
- **Accounts.** `resolveTuyaAccounts()` returns every `TankApiConfig` row, with "singleton" first, and falls back to the `TUYA_*` env vars when no row exists. `resolveTuyaConfigFor(accountId)` picks a tank's own account. `resolveTuyaConfig()` is the singleton or env, with default base URL `https://openapi.tuyain.com`. — `src/lib/tuya.ts:33-71`
- **Signing.** `stringToSign = METHOD \n sha256(body) \n \n path-with-query`; payload = accessId [+ token] + timestamp + stringToSign; sign = uppercase HMAC-SHA256. It is a pure module so it can be unit-tested (`tests/tuya-sign.test.ts`). — `src/lib/tuya-sign.ts:3-40`
- **Query parameters.** Tuya verifies the signature over the path with its query parameters sorted by key, and an unsorted query fails with "sign invalid". `signedPath()` sorts them. — `src/lib/tuya.ts:83-95`
- **Transport.** `tuyaGet` sends the `client_id`, `t`, `sign_method`, `sign` and `access_token` headers, with an 8 s timeout and `cache: "no-store"`. It throws `TuyaError` when `success` is false. — `src/lib/tuya.ts:97-121`
- **Token cache.** Tokens are cached per accessId and refreshed 5 minutes before Tuya's ~2 h expiry. The token comes from `/v1.0/token?grant_type=1`. — `src/lib/tuya.ts:73-135`
- **Device list.** `listTuyaDevices` calls `/v2.0/cloud/thing/device`. The result is a bare array; page size 20 is the cap, paginated by `last_row_key`, up to 25 pages. The name is `customName || name || id`. — `src/lib/tuya.ts:137-177`
- **Shadow read.** `getTuyaShadow` calls `/v2.0/cloud/thing/{id}/shadow/properties`. — `src/lib/tuya.ts:179-187`
- **Analogue level.** `levelFromProperties(props, max)` reads `liquid_level_percent` and normalises it by the device's declared max. — `src/lib/tuya.ts:189-218`
- **Analogue vs float switches.** When the float switches reported more recently than the analogue channel, they win. The Palm Drive S6 case: its analogue channel stuck at 0 while the floats tracked the real level. — `src/lib/tuya.ts:209-217`; PROJECT_CONTEXT.md:9687
- **Float switches.** Four switches mark 25/50/75/100%: `switch_3`=25, `switch_4`=50, `switch_5`=75, `switch_2`=100. The level is the highest wet switch, and its time is the latest switch change. The reading is null unless all four switches are present. — `src/lib/tuya.ts:220-241`
- **Motor.** `motorOnFromProperties` reads the `switch_6` boolean (named "Motor" in the device model) as the real on/off. `motorStatusFromProperties` reads `motor_status` verbatim, a fault flag ("Normal" | "Dryrun"), not on/off. — `src/lib/tuya.ts:243-276`
- **Normalisation.** `normaliseLevel(raw, max)` falls back to 100 for a zero or invalid max, then clamps and rounds to 0-100. — `src/lib/tuya.ts:278-284`
- **levelMax.** `getLevelMax` reads `/v2.0/cloud/thing/{id}/model` and takes `typeSpec.max` of `liquid_level_percent`, cached per productId. It defaults to 100 on failure. This is the "raw 45 is 75% on a 0-60 device" bug fix. — `src/lib/tuya.ts:286-323`; PROJECT_CONTEXT.md:4690
- **`syncTankDevices(cfg, accountId)` upserts each device:**
  - It upserts on `tuyaDeviceId` and sets `hasLevelSignal`, `levelMax`, `lastOnline` (Tuya `isOnline`), `lastLevelPercent`, `lastReportedAt` (the property's own `time`), `lastMotorStatus` and `lastMotorOn`.
  - A failed shadow read keeps the cached state. — `src/lib/tuya.ts:325-392`
- **`syncTankDevices` also handles removed devices.** A device missing from a complete listing (more than 0 and fewer than 500 devices) is handled in one of two ways:
  - deleted, if it has no society, readings or alerts;
  - otherwise kept and marked `lastOnline: false`.

  It then stamps `lastOkAt`, `lastDeviceCount` and `lastSyncAt` on the account row. — `src/lib/tuya.ts:393-421`; PROJECT_CONTEXT.md:9678
- **"Not reporting" withdrawn (admin).** The admin detail page states that the "connected is not reporting" warning was withdrawn. These sensors report in 25% steps, so a steady level is not a fault, and only an offline sensor gets a warning. It still shows an informational "Last change … ago" after 60 minutes. — `src/app/admin/water-tanks/[id]/page.tsx:72-73,150-170`; PROJECT_CONTEXT.md:2190 (withdrawn) vs PROJECT_CONTEXT.md:4734 (original rule)
- **IST times.** Machine instants (a reading's time) are rendered in IST through `formatInstant`, never in UTC. — `src/lib/format-date.ts:103-109`; PROJECT_CONTEXT.md:4734

### Inferences
- A new vendor client needs to supply the same six outputs per device:
  - a stable device id;
  - a display name;
  - a "has level" flag;
  - level 0-100 with the device's own timestamp;
  - online;
  - optional motor on/off and fault string.

  Everything after `syncTankDevices` consumes only those cached columns.
- **The portal still applies the old "stale" rule.** The portal tanks page still defines `STALE_AFTER_MS` = 1 h and `isStale()`, commented "Connected is not the same as reporting" (`src/app/portal/tanks/page.tsx:27-33`). It uses that rule only as "unchangedFor", while "quiet" = `!t.lastOnline` (`:146-151`). A vendor that reports continuously (not in 25% steps) might justify bringing back a "not reporting" rule. That is a product decision, not a code constraint.

### Gaps
- No test of `syncTankDevices` itself was found. `tests/tuya.test.ts` covers the motor and float-switch parsing and `tests/tuya-sign.test.ts` covers signing; `syncTankDevices` itself is DB-impure.

## 2. The data model (`prisma/schema.prisma`)

### Takeaway
There are four models: `TankApiConfig`, `WaterTank`, `TankLevelReading` and `TankAlert`, plus two enums, `TankAlertKind` and `TankSetup`.
- **Tuya-specific.** `TankApiConfig`'s credential columns and `WaterTank.tuyaDeviceId`, `productName`, `category` and `levelMax`.
- **Vendor-neutral.** Everything else: setupType, location, society assignment, cached state, readings and alerts.
- **App-wide settings on the singleton row.** The thresholds and the sample interval live on the singleton credentials row, so they are tied to "the first Tuya account".

### Cited Findings
- **`TankApiConfig`** (`@@map("tank_api_config")`, `id @default("singleton")`):
  - `label`, `baseUrl` (default the Tuya India URL), `accessId` and `accessSecret`;
  - `lastOkAt`, `lastError`, `lastDeviceCount` and `lastSyncAt`;
  - `lowLevelPct` (20), `highLevelPct` (90) and `sampleIntervalMinutes` (10).

  Its comments say the singleton carries the thresholds and that only the singleton's interval is used, for every account. — `prisma/schema.prisma:3949-3986`
- **`WaterTank` (`water_tanks`), Tuya-specific fields:**
  - `tuyaDeviceId String @unique`;
  - `productName`, `category` and `levelMax` (with the 0-60 comment);
  - `tankApiConfigId`, with `onDelete: SetNull`. — `prisma/schema.prisma:3991-4008`
- **`WaterTank`, vendor-neutral fields:**
  - `hasLevelSignal`;
  - `setupType` (`TankSetup` domestic/flush/stp) and `location` (free-text tower);
  - `societyId`, `assignedAt` and `assignedById`, which scope portal visibility (INV-05);
  - cache columns `lastLevelPercent`, `lastOnline`, `lastReportedAt`, `lastMotorOn`, `lastMotorStatus` and `syncedAt`;
  - `@@index([societyId])`. — `prisma/schema.prisma:3991-4056`
- **`TankLevelReading`** (`tank_level_readings`) holds one sample per tank per job pass: `recordedAt`, `levelPercent`, `online`, `reportedAt`, `motorOn` and `motorStatus`, with `@@index([tankId, recordedAt])`. — `prisma/schema.prisma:4058-4082`
- **`TankAlertKind`** = `offline | level_low | level_high`. — `prisma/schema.prisma:4084-4091`
- **`TankAlert`** (`tank_alerts`) holds open/close history (`openedAt`, `closedAt`, `closedReason`, `raiseCount`, `reraisedAt`). The comment says one open alert per (tank, kind) is enforced by a partial unique index (`tank_alerts_open_unique`, per `src/lib/tank-alerts.ts:9-12`). — `prisma/schema.prisma:4093-4122`
- **`TankSetup`** enum: domestic/flush/stp. — `prisma/schema.prisma:4720-4727`
- **Other enums.** A `water_tanks` portal grant value exists (`prisma/schema.prisma:105`), and the job type enum includes `tank_level_sample` (`prisma/schema.prisma:223`).
- **Existing `EmsPump*` models.** They are a separate pump-room energy-meter feed, read from vendor emails rather than an API. Their comment says they mirror WaterTank's own setupType/societyId assignment. — `prisma/schema.prisma:4124-4135`

### Inferences
- **Adding a second vendor beside Tuya** would need these changes:
  - a `vendor` (or provider) column on `TankApiConfig` and `WaterTank`;
  - a vendor-neutral device id (`externalDeviceId`), with uniqueness on (vendor, externalDeviceId) instead of `tuyaDeviceId @unique`;
  - optionally a JSON or credential column for vendors whose credentials are not accessId/secret/baseUrl.
- **Replacing Tuya outright** could reuse `tuyaDeviceId` as the vendor id, but that would be misleading naming. A rename migration would be cleaner.
- **Settings to move.** Thresholds and `sampleIntervalMinutes` would better live in a vendor-independent settings row, because removing or replacing the Tuya singleton would otherwise lose them. The singleton cannot be removed (`src/app/admin/water-tanks/actions.ts:147`).
- **`levelMax`** is Tuya-flavoured but generic enough ("raw scale max") to keep, or to ignore if the new device reports a true percentage.

### Gaps
- The partial unique index on `tank_alerts` was not verified in the migration SQL. It is cited only from the code comment.

## 3. The background job: `tank_level_sample` (`scripts/job-worker.ts`)

### Takeaway
One recurring job, re-scheduling itself:
1. Loop every Tuya account through `syncTankDevices`; a failure in one account is recorded on that account's row and does not stop the others.
2. File one `TankLevelReading` per level-bearing tank from the cached columns.
3. Evaluate offline/low/high alerts.
4. Reschedule in `finally` at the singleton's interval.

Only step 1 is vendor-specific.

### Cited Findings
- **Imports.** `resolveTuyaAccounts` and `syncTankDevices` come from `src/lib/tuya`, and `evaluateTankConditions`, `openTankAlert` and `closeTankAlert` from `src/lib/tank-alerts`. — `scripts/job-worker.ts:3,6,14`
- **Interval.** `tankSampleIntervalMs()` reads `sampleIntervalMinutes` from the singleton row on every reschedule (default 10), clamped by `clampTankInterval` (5–1440). — `scripts/job-worker.ts:33-45`; `src/lib/tank-sample-interval.ts:4-11`
- **Dispatch.** `case "tank_level_sample": await runTankLevelSample()`. — `scripts/job-worker.ts:180-181`
- **No credentials.** With no accounts it logs `job.tank_sample_skipped` and returns; the chain keeps ticking. — `scripts/job-worker.ts:243-251`
- **Per-account sync.** Each account goes through try/catch; a failure logs `job.tank_account_sync_failed` and writes `lastError` to the row. — `scripts/job-worker.ts:252-265`
- **Readings.** The job reads all tanks with `hasLevelSignal: true` (from every account) and the singleton's thresholds, then files a reading for every tank with a non-null `lastLevelPercent`. — `scripts/job-worker.ts:266-299`
- **Alerts.** For each kind (offline / level_low / level_high) an alert opens or closes on the transition, with messages built from the tank name. — `scripts/job-worker.ts:301-332`
- **Alert rules.** `evaluateTankConditions` is pure: offline when `!online`, and level conditions are skipped while offline because the level is stale. Opening is idempotent and catches P2002. A push is sent only on open. — `src/lib/tank-alerts.ts:15-83`
- **Reschedule in `finally`.** "A Tuya outage must not kill the chain." — `scripts/job-worker.ts:334-338`
- **Single link.** `scheduleTankSample` refuses a second pending job (logged as `duplicate_suppressed`). `ensureTankSampleScheduled` seeds the chain at worker start. — `scripts/job-worker.ts:592-610,789`
- **Other sync entry points.**
  - "Sync now" (`syncTanksNow`, `manage_users`) loops the accounts the same way. — `src/app/admin/water-tanks/actions.ts:212-239`
  - Saving credentials tests them with `listTuyaDevices` before the upsert, then syncs. — `src/app/admin/water-tanks/actions.ts:70-132`

### Inferences
- **What a new provider must offer.** It has to provide "list accounts" plus "sync account → upsert WaterTank cache rows". After that, the reading, alert and reschedule code works unchanged.
- **Two vendors side by side.** The worker loop would iterate providers, then accounts. The alert loop already reads `waterTank` without any vendor filter.

### Gaps
- The `claimJob` compare-and-set code for this job type was not re-read. Its use is inferred from the shared worker pattern recorded in PROJECT_CONTEXT.md (the "job queue was forking" entry).

## 4. Screens and every other reader of tank data

### Takeaway
Three screens make **live vendor calls**: the admin tank detail, the portal tanks page, and the settings save/test. Every other reader uses only the mirrored columns, so those are vendor-neutral. The admin list and the portal also show raw Tuya-specific fields such as the device id, product name and category.

### Cited Findings
- **Admin list `/admin/water-tanks`:**
  - it reads all `waterTank` rows ordered by `hasLevelSignal` and the singleton config;
  - "low" is hard-coded as `< 25`;
  - each row's `deviceId` is `t.tuyaDeviceId`. — `src/app/admin/water-tanks/page.tsx:31-41,97`
- **List client.** It filters by `hasLevelSignal`, with an "Other devices" chip for non-level devices of "whatever Tuya category". Bulk assignment is allowed only for level-bearing, unassigned rows. — `src/app/admin/water-tanks/tanks-list-client.tsx:57-88,164,237`
- **Admin detail `/admin/water-tanks/[id]`:**
  - a best-effort live `getTuyaShadow` + `levelFromProperties` with the tank's own account (`resolveTuyaConfigFor(tank.tankApiConfigId)`), which writes back to the cache;
  - the history comes from `tankLevelReading`;
  - the subtitle and the "Device ID" row show `tuyaDeviceId`. — `src/app/admin/water-tanks/[id]/page.tsx:11,36-82,104,249,399`
- **Settings `/admin/water-tanks/settings`:**
  - Tuya data-centre options (in/eu/us/cn);
  - an "From Tuya Developer Platform" hint;
  - add-account defaults to the tuyain URL;
  - the server enforces `baseUrl` matching `^https://openapi.tuya` and refuses a duplicate accessId.
  — `src/app/admin/water-tanks/settings/settings-form.tsx:73-97`; `src/app/admin/water-tanks/settings/add-account.tsx:28`; `src/app/admin/water-tanks/settings/page.tsx:52,69`; `src/app/admin/water-tanks/actions.ts:86-101`
- **Vendor-neutral write actions:**
  - `assignTanks` (bulk; it refuses devices with no level signal);
  - `saveTankAssignment`, `setTankSetup` and `setTankLocation` (all `manage_users`);
  - `saveTankAlertThresholds`, `saveTankSampleInterval` and `removeTankApiAccount` (operations team; the singleton cannot be removed). — `src/app/admin/water-tanks/actions.ts:16-63,140-210,247-400`
- **Portal `/portal/tanks`:**
  - gated by the `water_tanks` grant;
  - scoped to `societyId` with `hasLevelSignal`;
  - live reads per tank through the tank's own account (`getTuyaShadow`, level, motor);
  - 45 days of history thinned by `thinHistory`;
  - "quiet" = `!lastOnline`, and low = hard-coded `LOW_PCT = 25`;
  - with no tanks it shows `WaterPitch`, the sales pitch. — `src/app/portal/tanks/page.tsx:14-33,62-140,146-183,316`; PROJECT_CONTEXT.md:8311
- **Portal dashboard tank card** — mirror columns only (`lastLevelPercent`, `lastOnline`, `setupType`). — `src/app/portal/page.tsx:77-81`
- **Other mirror-only readers:**
  - society detail (`src/app/admin/societies/[id]/page.tsx:121,557-566`);
  - society Water tab (`src/app/admin/societies/[id]/water/page.tsx:21`);
  - the tab-visibility count (`src/app/admin/societies/[id]/society-tabs.tsx:17`);
  - admin and portal inventory pages (`src/app/admin/societies/[id]/inventory/page.tsx:87`, `src/app/portal/inventory/page.tsx:77`);
  - the public society page's "tanks monitored" count (`src/lib/society-public-page.ts:78`).
- **Notifications:**
  - portal notifications list the last 10 tank alerts (`src/lib/portal-notifications.ts:52-58,111`);
  - pushes go to every active member holding the `water_tanks` grant (`src/lib/push-notify.ts:179-195`);
  - the message text is built in `src/lib/push-messages.ts:53-62`.
- **Founders' page and admin notification centre.** A grep of `src/app/admin/founders` and `src/lib/notifications.ts` found no tank references.
- **Navigation.** The "Water tanks" and "Pump rooms" sidebar items depend on `showTanks`. — `src/components/app-shell.tsx:171-172`
- **Shared components.** `tank-visual.tsx`, `tank-history-chart.tsx` and `valve-status.tsx` take plain numbers and booleans. `ValveStatus` renders "—" when both `motorOn` and `motorStatus` are null. — `src/components/valve-status.tsx:16-28`
- **Backups.** `scripts/rebuild-sql.sh` dumps `tank_api_config`, `water_tanks` and `tank_level_readings` for a stage rebuild. Its comment says production re-syncs tanks from the Tuya account. — `scripts/rebuild-sql.sh:24-31,96-97`

### Inferences
- **Inconsistent "low" levels.** The alert job uses the configurable `lowLevelPct` (default 20), while the admin list and the portal use a hard-coded 25. A new integration is a good moment to unify them.
- **Live reads to abstract.** The live reads in the admin detail page and the portal page are the only places outside the sync job that would need a provider dispatch. The new vendor might not support an on-demand read (for example, a push or MQTT device). In that case those pages could rely on the mirror alone, because both already fall back to it.

### Gaps
- The full JSX of the portal page and the list client was not read line by line. Field usage is taken from the grep results.

## 5. Existing provider-abstraction patterns to copy (ADR-010, `MeterProvider`, fake provider)

### Takeaway
The meter side already has the pattern a tank provider should copy:
- a `MeterProvider` type with a `name`, a capability flag, an account-wide `connectivity()` and a per-device `readNow()`;
- one real implementation (eWeLink) and an env-gated, loudly logged fake;
- a resolver.

ADR-010 is the governing decision: "a vendor can only ever be swapped, never force a rewrite."

### Cited Findings
- **ADR-010.** It is accepted, and its reversibility is rated cheap. It requires a provider-agnostic interface, one implementation per vendor, and downstream code that sees only the canonical shape. — `docs/engineering/adr/ADR-010-vendor-api-isolation.md:1-40`
- **`MeterRead`.** It carries online, the electrical figures, `scaleKnown`, and `reportedAt: Date | null`, where null means unknown, not now. — `src/lib/meter-provider.ts:4-35`
- **`MeterProvider`** has four members:
  - `name`;
  - `reportsDeviceTime`;
  - `connectivity(): Promise<Map<string, boolean>>`, for the whole account in one call, because eWeLink's per-device status read carries no connectivity;
  - `readNow(deviceId, uiid)`.
  — `src/lib/meter-provider.ts:37-50`
- **Real implementation.** `ewelinkProvider(cfg)` wraps the vendor client. — `src/lib/meter-provider.ts:52-78`
- **Fake implementation.** `fakeProvider()` is deterministic: a device id ending in "-down" is offline. It is env-gated (`EWELINK_FAKE_METERS=1`) and logged every pass (`meter.fake_provider_active`). — `src/lib/meter-provider.ts:80-130`; `src/lib/meter-poll.ts:51,68`
- **Resolver.** `resolveMeterProvider()` returns fake, real or null. — `src/lib/meter-provider.ts:132-138`
- **Callers.** `pollMeters` takes an injectable provider (`opts.provider`), which is what makes it testable. — `src/lib/meter-poll.ts:50-51`; `src/app/admin/meters/actions.ts:430`

### Inferences
- **A tank provider could look like this:**

  ```ts
  type TankProvider = {
    vendor: string;
    listAccounts(): Promise<Account[]>;
    listDevices(acct): Promise<{ externalId, name, model, category, online }[]>;
    readNow(acct, device): Promise<{
      level: number | null;
      reportedAt: Date | null;
      motorOn: boolean | null;
      motorStatus: string | null;
    } | null>;
    reportsDeviceTime: boolean;
  };
  ```

  `syncTankDevices` would then be refactored into a vendor-neutral `syncTankAccount(provider, acct)` that does the upsert and removal handling currently inlined in `tuya.ts:325-421`. A fake tank provider could follow `fakeProvider` exactly, so the alerts, history and portal can be built before the real device credentials work.
- **Tuya today does not follow this pattern.** The worker, actions and pages import Tuya functions directly, so a provider layer would be new for tanks.

### Gaps
- No tank-specific ADR or engineering doc exists. `docs/engineering/` has none: the only hits for "tuya" are the eWeLink doc and the portal disclosure research. The tank design decisions are recorded only in PROJECT_CONTEXT.md (lines 4643, 4690, 4734, 4857, 5700, 8311, 9579, 9678, 9687, 9740).

## 6. Tuya-specific vs vendor-neutral, and what breaks if a second vendor is added beside Tuya

### Takeaway
Replacing Tuya means swapping the client and renaming a few columns. Adding a second vendor beside it needs a vendor discriminator, which today exists nowhere: not in the schema, the worker, the settings UI or the live-read pages.

### Cited Findings
- **Tuya-specific code and data:**
  - `src/lib/tuya.ts` and `src/lib/tuya-sign.ts` (whole files);
  - the datapoint codes `liquid_level_percent`, `switch_2..switch_6` and `motor_status` (`tuya.ts:207,228-233,258,274`);
  - `WaterTank.tuyaDeviceId @unique`, `productName`, `category` and `levelMax` (`schema.prisma:3993-4003`);
  - `TankApiConfig.baseUrl`, `accessId` and `accessSecret` (`schema.prisma:3960-3962`);
  - the settings form's Tuya data centres and the server's `^https://openapi.tuya` check (`settings-form.tsx:73-76`, `actions.ts:88`);
  - the `TUYA_*` env fallback (`tuya.ts:62-69`);
  - direct Tuya imports in `scripts/job-worker.ts:6`, `src/app/admin/water-tanks/actions.ts:9`, `src/app/admin/water-tanks/[id]/page.tsx:11` and `src/app/portal/tanks/page.tsx:14-21`.
- **Vendor-neutral:**
  - the cached state columns, `TankLevelReading`, `TankAlert` and `tank-alerts.ts`;
  - `tank-sample-interval.ts`, the assignment, setup and location actions;
  - the portal and dashboard rendering, push and portal notifications, and the UI components. (See §4 citations.)
- **Coupling through the singleton.** The thresholds and the interval are read from the singleton `TankApiConfig` (`job-worker.ts:42,279`; `actions.ts:177,200`), and the singleton cannot be removed (`actions.ts:147`).
- **Removal logic is scoped by account.** It looks up rows with `tankApiConfigId` and `tuyaDeviceId notIn listed` (`tuya.ts:400-405`).

### Inferences
- **What breaks or needs work with two vendors:**
  1. **The unique key.** `tuyaDeviceId` cannot hold another vendor's ids without collision risk. Add `vendor` and change the key to unique (vendor, deviceId).
  2. **`TankApiConfig` assumes Tuya.** Its shape (baseUrl/accessId/secret) and the Tuya-only URL check need a `vendor` column, plus per-vendor credential fields or a JSON blob.
  3. **The worker** must dispatch per vendor.
  4. **The live-read pages** (admin detail, portal) must dispatch per vendor, or skip live reads for a vendor without them.
  5. **The settings UI** needs a vendor picker.
  6. **App-wide settings** (thresholds, interval) should move off the Tuya singleton.
  7. **Removal handling** is per account and already generic once it is keyed by the vendor id.
  8. **Admin labels** that say "Smart Life / Tuya" (`settings/page.tsx:52`) and device ids shown raw need wording.
- **What a replacement can reuse unchanged:** if the new device can be mapped to level 0-100, online, reported-at and optional motor on/fault, then readings, alerts, pushes, the portal, dashboard cards, assignment and history work with no change. Cached columns are written only by `syncTankDevices` and the live-read pages.
- **Keep both during migration.** Tuya can stay as one implementation during the replacement, so existing `TankLevelReading` history stays continuous on the same `WaterTank` rows. A device swap at a society could also move the society assignment to a new row, which loses the continuity of the history chart. A deliberate design choice is needed: either re-point the old row to the new device, or link the old and new rows.

### Gaps
- Whether the new device reports a true percentage, a raw scale, discrete levels or volume is unknown here. It decides whether `levelMax` and float-switch logic apply. Other researchers cover the API document.
- No existing "device replaced on the same tank" flow exists for tanks; the meters have `MeterInstallation` lifecycle history (PROJECT_CONTEXT 2026-09-09/10 entry). I found no equivalent for tanks.

## 7. Decisions and defects already recorded in PROJECT_CONTEXT.md

### Takeaway
Six recorded lessons should carry over to any new vendor:
1. Learn the device's declared scale before turning a raw value into a percentage.
2. Never claim a device reported "now" without a device timestamp.
3. Render machine instants in IST.
4. Don't warn on a sensor that is merely quiet.
5. Never let one account's failure stop the sync.
6. Keep the integration monitor-only.

### Cited Findings
- **The original build (2026-08-25):**
  - a read-only mirror, with pages reading the mirror and not Tuya;
  - live `/v2.0/cloud/thing/device` shape quirks (a bare array, page size ≤ 20);
  - a checkbox double-toggle bug. — PROJECT_CONTEXT.md:4857
- **A raw level is not a percentage.** `levelMax` comes from the thing model; raw 45 of 60 is 75%. — PROJECT_CONTEXT.md:4690
- **Connected is not reporting.** Instants are rendered in IST. The sorted-query signing bug is also recorded here. — PROJECT_CONTEXT.md:4734
- **The "not reporting" warning was later withdrawn**, because of the four discrete levels. — PROJECT_CONTEXT.md:2190
- **The vessel visual and the per-reading chart dots.** — PROJECT_CONTEXT.md:4643
- **Tower location and tank grouping.** — PROJECT_CONTEXT.md:3221
- **List defects (2026-09-15).** The list showed meters; the API's `category` and `hasLevelSignal` now split them out; Assign silently did nothing. — PROJECT_CONTEXT.md:5700
- **Water pitch.** The sales pitch shown to a society with no tanks. — PROJECT_CONTEXT.md:8311
- **Multiple accounts (2026-11-19).** `tankApiConfigId` and per-account failure isolation. — PROJECT_CONTEXT.md:9579
- **A device deleted in Smart Life leaves the list.** — PROJECT_CONTEXT.md:9678
- **Float switches beat a stuck analogue channel** (Palm Drive S6). — PROJECT_CONTEXT.md:9687
- **The interval is 10 minutes and configurable;** the portal thins history. — PROJECT_CONTEXT.md:9740

### Inferences
- The Palm Drive S6 case shows that even one vendor ships models with different datapoints. The new device's datapoint and model mapping should be read from its own documentation and probed on the live "TestMonitor" device, never assumed.

### Gaps
- None beyond those noted in §1–§6.
