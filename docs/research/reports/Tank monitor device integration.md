# Run the new tank monitor beside Tuya

The new tank monitor is driven through a **vendor cloud HTTPS/JSON API** at `api.sensor.fd1905.com`. Every call is a POST authorised by an `Access-Token` header, and the token lasts **7 days**. A tank is read with one call per device, `/liquid/get`, which returns the raw sensor distance, depth, level percentage, volume, `online` and the last heartbeat. The API has **no device list, no history, no webhook, no local API and no published rate limits**, and it does have control endpoints that can switch a pump, which INV-08 forbids the app to call. The read-only check of the "TestMonitor" device found it on the LAN as `3c:8a:1f:68:62:70`, and the cloud knows that id. It has **never reported**: `online:false`, a null heartbeat and every reading null. It answered nothing on the LAN. So no populated payload has yet been seen from a real device.

The best fit is a **cloud-to-cloud poller in the existing `tank_level_sample` job**, behind a new tank-provider interface that Tuya and the new vendor ("EPT") both implement. **Run both vendors side by side during the changeover rather than replacing Tuya outright.** That needs a `provider` discriminator and a vendor-neutral device id, and it needs the app-wide thresholds moved off the Tuya singleton row. Because EPT has no device listing, its devices also need a MAC registry with a registration step. Everything downstream of the cached tank columns already works unchanged: readings, alerts, pushes, the portal and the dashboards.

Several things must be settled with the vendor before building on it: fresh credentials issued to FirsThing (the guide prints a working key pair), the report interval, the timezone of `heartbeatTime`, rate limits, a way to list or bulk-register devices, and an installer app for tank geometry.

## A cloud API with four safe calls and five dangerous ones

The guide documents ten endpoints on one host ([Guide p.1–13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)).

**Authentication.** `POST /auth/token` takes `appKey` and `secret` as query parameters ("provided by EPT"). Every later call carries the raw token in `Access-Token` (no "Bearer" prefix) with `Content-Type: application/json` ([Guide p.1–2](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)). A live call on 2026-12-29 returned an HS512 JWT whose `exp` is exactly seven days after `iat`. The response's `expireTime` is that expiry in epoch milliseconds (Probe, 2026-12-29). A client should cache the token and refresh it before `expireTime` or on an `error:401` reply. Tuya's client already caches its own ~2 h token the same way (`src/lib/tuya.ts:73-135`).

**Reading a level sensor.** `POST /liquid/get` takes `{mac, distanceUnit?}` and returns, with the guide's own comments, the following fields ([Guide p.3–5](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)):

| Group | Fields |
|---|---|
| Status | **`online`**; **`heartbeatTime`**, the "last reported message time"; `sleep` |
| Measurement | the raw **`distance`** from sensor to water; **`depth`**; **`ratio`**, the level 0–100 |
| Volume | `capacity`, the current volume; `totalCapacity` |
| Alarms | `upperLimit` and `lowerLimit` thresholds; `alertType` (0 none, 1 low, 2 high) |
| Geometry | `emptyDistance`, the installation height (1–10 m); `fullDistance`, the dead band (0.1–9.9 m); `shapeType` (1–9 tank shapes); `length` and `width` |
| Pump | `pump` (−1 none, 0 off, 1 on) |

`POST /liquid/get_attributes` returns a chosen subset ([Guide p.8–10](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)). The live payload carries two fields the guide's text never describes: **`temperature`** and **`heartbeatTimeUtc`** (Probe, 2026-12-29). The p.4 screenshot also shows `heartbeatTimeUtc`, identical to `heartbeatTime` in that sample. So it is still unclear whether `heartbeatTime` is server-local (probably China, UTC+8) or already UTC.

The guide's own samples imply how the cloud derives its figures, though it never states it:
- **depth = emptyDistance − distance.** This holds exactly: 2.9 − 0.29 = 2.61, and in the inch sample 114.17 − 11.1 = 103.07.
- **ratio ≈ depth ÷ (emptyDistance − fullDistance).** This gives 93.2% against a printed 93.0.

**Control and registration.** Five endpoints write: `/liquid/register/{mac}`, `/liquid/control/{mac}`, `/flow/register/{mac}`, `/flow/control/{mac}`, and the flow counter `reset` ([Guide p.2–3, p.6–8, p.10, p.13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)).
- **`/liquid/control` can set `pump` to on or off**, the "smart socket/drain" switch. That is direct actuation, which INV-08 forbids.
- The same call rewrites every geometry field and both thresholds, and every example sends the full parameter set. A partial body may therefore reset the fields it omits.
- A control call to an unreachable device fails with `error 503 "Device is not online"`, so the cloud relays commands to the device live rather than queueing them ([Guide p.8](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)).

**Flow meters.** The same account also serves flow meters (`/flow/get`: pulses, rate, cumulative count). That is not needed for tanks, but it is relevant to the pump-room line later.

**Errors.** Errors arrive in two shapes:
- an application envelope `{result:0, error, message}`, seen as 401 for a bad token ("AccessToken过期或异常", "expired or invalid") and 404 for an unknown or badly formatted mac;
- a Spring-Boot `{status:400, error:"Bad Request", path}` for a malformed request.

A client must therefore check `result`, not only the HTTP status (Probe, 2026-12-29).

**What the API does not have.** Across all 13 pages the guide states no rate limits, no pagination, no batch read, no device listing, no history or time-range endpoint, no webhook or MQTT, and no LAN API ([Guide p.1–13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)). The host resolved to 47.93.90.220. To the researchers' knowledge that is an Alibaba Cloud mainland-China range, but this was not verified (Probe, 2026-12-29).

**Errata in the guide.** The guide is careless in places. Register is shown with the MAC in the body in the text, but in the path in the screenshot. Shape 9 is "Pintail" on one page and "Coiled Tail" on another. The control example sends limits of 90/10 and claims they return 80/20. Two sample replies are not valid JSON ([Guide p.2, p.5–8, p.12](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)). Each of these is a reason to trust probes over prose.

## TestMonitor is known to the cloud but has never spoken

The device was found on the iPhone hotspot at 172.20.10.2, hardware address `3c:8a:1f:68:62:70`. That is the same `3c:8a:1f` prefix as the guide's example ids, which the researchers believe is an Espressif (ESP32) OUI; this was not verified.

**On the LAN** it answered nothing:
- no ping reply, including during a 60-second watch;
- no mDNS service;
- no open port among 22, 23, 53, 80, 443, 502 (Modbus), 1883/8883 (MQTT), 6668, 8080 and others.

Only its ARP entry showed it had joined the network (Probe, 2026-12-29).

**In the cloud**, `POST /liquid/get {"mac":"3c8a1f686270"}` returned `result:1`, so the id is known, while an arbitrary id returns 404. Every value in the reply was null or a default:
- `online:false` and `heartbeatTime:null`;
- every distance, depth, ratio and capacity null;
- `shapeType:1`, `alertType:0` and `sleep:false` (Probe, 2026-12-29).

The device has never reported and never been configured. The defaults are not readings, so the parser must treat `alertType:0` as "no data", never as "no alarm", when the heartbeat is null.

**Possible reasons it has not reported:**
- it is asleep between reports;
- the hotspot isolates clients or gives it no internet;
- it is not yet registered to this appKey;
- its cloud id differs by one from its LAN MAC (Espressif derives its station, access-point and Bluetooth MACs as base + 0/1/2, and the guide pairs ids ending `…c6` and `…c7`).

A read-only check of the ±1 neighbours was blocked as touching other devices, so the off-by-one hypothesis is untested.

**Next step on the device side.** Read the id on the device label, and confirm the device shows data in the vendor's own app, before writing any code that depends on a populated payload.

## What the app already has, and the one seam it lacks

Tank support today is a read-only Tuya mirror.

**The client.** `src/lib/tuya.ts` knows four GET endpoints and, deliberately, no command endpoint. Its module comment names INV-08 as the reason (`src/lib/tuya.ts:5-18`).

**The sync.** `syncTankDevices(cfg, accountId)` turns vendor properties into six cached columns on `WaterTank` (`src/lib/tuya.ts:325-392`):
- `hasLevelSignal`;
- `lastLevelPercent`;
- `lastOnline`;
- `lastReportedAt`, the property's own timestamp;
- `lastMotorOn`;
- `lastMotorStatus`.

It also deletes or marks offline any devices that have left the account (`src/lib/tuya.ts:393-421`).

**The job.** `tank_level_sample` in `scripts/job-worker.ts` runs these steps on each pass (`scripts/job-worker.ts:243-338`):
1. Loop every `TankApiConfig` account through that sync, isolating each account's failure.
2. File one `TankLevelReading` per level-bearing tank from the cache.
3. Evaluate offline/low/high alerts through the pure `evaluateTankConditions`.
4. Reschedule itself in `finally`, at the singleton row's `sampleIntervalMinutes` (default 10, clamped 5–1440).

**Only the first step is vendor-specific.** Everything downstream reads mirror columns only: readings, `TankAlert`, pushes, portal notifications, the dashboard card, society tabs, inventory counts, the public page and the shared `tank-visual`/`tank-history-chart`/`valve-status` components.

**Where the code is still tied to Tuya.** The vendor's name is in the data model and in a handful of imports:
- `WaterTank.tuyaDeviceId @unique`, `productName`, `category` and `levelMax` (`prisma/schema.prisma:3991-4008`);
- `TankApiConfig.baseUrl`, `accessId` and `accessSecret`, with the server refusing any `baseUrl` not matching `^https://openapi.tuya` (`src/app/admin/water-tanks/actions.ts:86-101`);
- the app-wide alert thresholds and sample interval, which live on the undeletable `singleton` credentials row (`prisma/schema.prisma:3949-3986`, `actions.ts:147`);
- live vendor calls outside the job in three places: the admin tank detail page, the portal tanks page, and the settings save-and-test. Each imports Tuya functions directly (`src/app/admin/water-tanks/[id]/page.tsx:11`, `src/app/portal/tanks/page.tsx:14-21`, `actions.ts:9`).

**The pattern to copy.** The meter side already has it. ADR-010 requires a provider-agnostic interface, so that "a vendor can only ever be swapped, never force a rewrite" (`docs/engineering/adr/ADR-010-vendor-api-isolation.md:1-40`). `MeterProvider` follows it, with a `reportsDeviceTime` flag, a real eWeLink implementation and an env-gated, loudly logged fake (`src/lib/meter-provider.ts:37-138`). Tanks never got this layer, so it would be new, but it is a copy of a proven shape rather than an invention.

## Run both vendors behind one provider, not a rip-and-replace

**Why side by side.** Replacing Tuya outright is the smaller code change: swap the client and rename `tuyaDeviceId`. It is the wrong choice for the changeover, for two reasons:
1. The new device has not yet produced a single reading, so cutting over would bet the society portal's water figures on an unproven feed.
2. Sensors at societies will be swapped one site at a time. Every live society would otherwise need its hardware changed on the day of the deploy.

Running both vendors lets each tank move when its sensor is swapped, and it leaves Tuya as one implementation to delete once the last tank has moved. That is exactly the reversibility ADR-010 promises.

### The interface

Define `TankProvider` in `src/lib/tank-provider.ts` on the `MeterProvider` model. Its members:
- `vendor`;
- `reportsDeviceTime`;
- `syncAccount(account)`, which returns `{externalId, name, model, hasLevelSignal, online, levelPercent, reportedAt, motorOn, motorStatus}` per device;
- an optional `readNow(account, externalId)` for the two pages that read live.

**Tuya.** `tuyaProvider` wraps today's code unchanged, including `levelMax` and the float-switch rule.

**EPT.** `eptProvider` is a new `src/lib/ept.ts` that, by construction, knows only `/auth/token`, `/liquid/get` and `/liquid/get_attributes`. It gets a unit test asserting the string `/control` never appears in the file, in the spirit of `tests/no-internal-codes.test.ts`. Registration, the one write it arguably needs, belongs in a separate, operator-only action (below), not in the polling client.

**Fake.** A `fakeTankProvider` behind `TANK_FAKE=1` lets alerts, history and the portal be exercised before TestMonitor reports. It follows the meter fake exactly (`src/lib/meter-provider.ts:80-130`).

### The data model

The migration is additive except for one rename. The table summarises each change:

| Change | Why |
|---|---|
| `TankApiConfig.provider` (`tuya` \| `ept`); EPT uses `accessId`/`accessSecret` for appKey/secret, and `baseUrl` validated per provider | One account table, per-vendor credentials, secret still write-only |
| `WaterTank.provider` + `externalDeviceId`, unique on `(provider, externalDeviceId)`; backfill from `tuyaDeviceId`, then drop it | Tuya ids and MACs share no namespace |
| New `TankSettings` singleton holding `lowLevelPct`, `highLevelPct`, `sampleIntervalMinutes` (copied from the Tuya singleton) | Removing or replacing the Tuya account must not lose app-wide settings |
| EPT-only nullable columns on `WaterTank`: `distanceM`, `depthM`, `volumeL`, `totalVolumeL`, `temperatureC`, `sleeping`, `vendorAlert`, plus geometry read back (`emptyDistanceM`, `fullDistanceM`, `shapeType`) | Raw evidence behind each percentage, and sanity checks such as depth ≤ emptyDistance |
| `TankLevelReading.reportedAt` becomes the idempotency key with `@@unique([tankId, reportedAt])` for EPT rows | One heartbeat is one reading however often it is polled |
| `WaterTank.registeredAt/ById` for EPT | There is no listing, so the app is the device registry |

`levelMax` stays, as a Tuya-only field.

**The percentage.** For EPT, request `distanceUnit:"m"` explicitly. Store the vendor's `ratio` as the percentage only while the geometry read back is non-null. Otherwise store `null` and say "tank not configured". This repeats the `levelMax` lesson that a plausible wrong number is worse than none (PROJECT_CONTEXT.md, "A raw level is not a percentage"). If the vendor never supplies an installer app for geometry, the fallback is for the app to hold the geometry itself and compute (emptyDistance − distance) ÷ (emptyDistance − fullDistance). The app must not write it to the device.

### The job and the pages

`tank_level_sample` loops providers, then accounts. The EPT account sync works like this:
1. Read each registered MAC sequentially, with a few hundred milliseconds between calls and backoff on errors.
2. Update `lastOnline` and the cache on every call.
3. File a reading only when `heartbeatTime` advanced. There is no history endpoint, so a missed poll is lost for good, while polling faster than the device reports is wasted.

Parse the heartbeat from `heartbeatTimeUtc` once the vendor confirms it is UTC. Never stamp "now" as the device time (the "never claim a device reported now" rule, `src/lib/meter-provider.ts:4-35`).

**Liveness** gets four distinct states:
- reporting;
- not reporting: `online` is true but the heartbeat is stale beyond two or three report intervals;
- sleeping: `sleep:true`, which is not an alert;
- offline.

A failed call to the EPT API is treated as "unknown", never as offline, so a vendor outage does not raise a fleet-wide alarm, as the eWeLink connectivity fallback already learned. A continuously reporting ultrasonic sensor justifies bringing back the "not reporting" warning that was withdrawn for Tuya's 25% steps. The portal still carries a `STALE_AFTER_MS` helper for it (`src/app/portal/tanks/page.tsx:27-33`).

**Alerts.** Keep FirsThing's own thresholds authoritative over the device's `alertType`, so there is only one rule. Unify the hard-coded `< 25` "low" on the admin list and portal with `lowLevelPct` while touching them.

**Pages.** The admin detail and portal pages call `provider.readNow`. Both already fall back to the mirror when a live read fails. The settings page gains a vendor picker on "Add account". Labels that say "Smart Life / Tuya" are reworded.

### Swapping a sensor on a live tank

Create the EPT device as its own `WaterTank` row, and **hand the tank's identity across** rather than starting a new chart:
- copy `societyId`, `setupType` and `location`;
- link the new row to the old one;
- retire the Tuya row from the portal from the swap date.

The cleaner long-term model is an effective-dated `TankInstallation`, the tank-side twin of `MeterInstallation`. With it, a physical tank keeps one history while its sensor changes underneath. The handover is simpler and enough for a changeover measured in weeks; build `TankInstallation` if sensors will keep moving between tanks afterwards.

### Provisioning

The field engineer scans or types the MAC (inventory labels already carry QR codes) and picks society, tank, setup and tower. Then the server:
1. calls `/liquid/register/{mac}`, as an operator act that is logged and gated to operations;
2. performs an immediate `/liquid/get`;
3. refuses to bind unless the device is online and its geometry is set.

Tank geometry is entered in the vendor's own app, never through `/liquid/control`. The society's network needs only outbound internet to the vendor cloud.

**Fallback if the cloud proves unusable.** The fallback is an outbound-only on-site agent pushing to an HTTPS ingest route, with per-agent secrets and a `(device, readingTs)` unique key. A VPN subnet router is the alternative. [Tailscale's subnet routers](https://tailscale.com/kb/1019/subnets) do reach LAN devices that cannot run a client, through [NAT traversal with a relay fallback](https://tailscale.com/blog/how-nat-traversal-works). But a central poller that depends on every society's tunnel being up is a poor primary data path for a one-person team. [AWS IoT Core](https://aws.amazon.com/iot-core/pricing/) would cost a few dollars a month at this volume, but it is worth it only if the device speaks MQTT with X.509 natively, which the guide does not suggest.

**Storage.** Plain Postgres is enough. 200 tanks at one reading every five minutes is about 21 million rows a year. That fits the existing `(tankId, recordedAt)` index, with [monthly partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html) or a [BRIN index](https://www.postgresql.org/docs/current/brin.html) only once the table nears the server's memory. That figure is an estimate, not a benchmark.

## Ask the vendor seven things before writing the client

The first question is security. **The guide prints a working appKey and secret in plain text, and they issued a live token.** Treat them as exposed:
- do not commit the PDF or share it further;
- ask EPT for a key pair issued to FirsThing, and how to rotate it;
- ask whether the printed pair is a shared demo account. If it is, the "known" response for TestMonitor may say nothing about FirsThing's own account.

The remaining questions:
1. **Report interval.** How often does the device report, and can it be configured? This sets the polling interval.
2. **Heartbeat timezone.** What timezone is `heartbeatTime` in, and is `heartbeatTimeUtc` the field to rely on?
3. **Rate limits.** What are the rate limits, quotas and expected uptime? Where is the service hosted (data residency for Indian societies)? Is a batch or multi-device read available?
4. **Listing and registration.** Is there a device-list or bulk-registration endpoint? What does `register` bind a device to? Can a device move between accounts, which matters if units come through a reseller?
5. **Device id and setup.** Is the cloud id the Wi-Fi MAC printed on the label? How is the device joined to the society Wi-Fi? Is there an installer app that sets geometry?
6. **Undocumented fields and units.** What do `temperature` (units) and `sleep` mean? How long after the last heartbeat does `online` turn false? Does `distanceUnit` change the volume units?
7. **Push.** Does any webhook, MQTT or custom-server push option exist?

**Get TestMonitor reporting first.** Before any of that, find out why TestMonitor has never reported: check its label id, check its internet access on the hotspot, and check the vendor app. Then capture one populated `/liquid/get`. Every mapping decision above (`ratio` versus computing from `distance`, the heartbeat timezone, the sleep behaviour) should be confirmed against that payload, not the guide.

## Conclusion

This vendor is not a drop-in Tuya replacement. It is a different kind of integration.

Tuya is a discovered fleet reporting coarse steps. EPT is a **registered fleet reporting a raw physical measurement**, and the app must own the list of devices and every judgement about whether a percentage is trustworthy. That shifts work from the client to the app: a device registry, a geometry check before any percentage is shown, and heartbeat-based de-duplication, because no history can repair a missed poll.

The tank code has never had a provider layer, so the integration is the moment to build one. Doing it this way makes the changeover reversible tank by tank and lets the app keep the vendor's pump switch out of its code entirely. The flow-meter endpoints on the same account also point to a later step: the pump-room savings line, today fed by vendor emails, could one day read water volume from the same cloud through the same interface.
