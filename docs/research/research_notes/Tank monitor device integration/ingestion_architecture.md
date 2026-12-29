# Tank monitor device integration — ingestion architecture

Scope: how the new tank monitor ("EPT" vendor, API host `api.sensor.fd1905.com`) should feed the FirsThing app, given what its API document actually offers. Device probing on the LAN is covered by another researcher; this note uses only the vendor PDF and public docs.

Source for every "vendor doc" claim below: `API_Interface_Usage_Guide1.pdf` (13 pages), the vendor's API guide supplied by the user (local upload, `/Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf`). Cited below as **[Vendor PDF p.N]**.

## What protocol does the device's documented API actually use?

### Takeaway
The document describes only a **vendor cloud HTTPS REST API**: no local LAN API, no MQTT, no webhook or push, and no history endpoint. That makes our side a **cloud-to-cloud poller**, the same shape as today's Tuya integration. The NAT/gateway question only matters if the vendor cloud proves unusable. The API also exposes **write and control endpoints** (thresholds, tank geometry, sleep, a "pump" smart-socket switch, flow-counter reset), which our client must never call under INV-08.

### Cited Findings
- **Authentication:**
  - `POST https://api.sensor.fd1905.com/auth/token` with query parameters `appKey` and `secret` ("provided by EPT") returns `{accessToken, expireTime}`. `expireTime` is an epoch-millisecond value, and the token is a JWT (HS512 header). [Vendor PDF p.1]
  - Every later call needs the headers `Access-Token: <token>` and `Content-Type: application/json`. [Vendor PDF p.2]
- **Device registration:** `POST /liquid/register/{mac}` registers a device by its MAC and returns `{result: 0|1, timestamp}`, where 0 is failure and 1 is success. [Vendor PDF p.2–3] The prose shows `{ mac }` as if it were a body. The screenshot puts the MAC in the path (`/liquid/register/3c8a1f6989c7`), so the documented shape is inconsistent. [Vendor PDF p.2–3]
- **Reading a device:**
  - `POST /liquid/get` takes the body `{mac, distanceUnit?}`, where the unit is m, cm, in or ft and defaults to m. [Vendor PDF p.3]
  - It returns `online`, `heartbeatTime` ("Last reported message time", e.g. `"2025-02-13 11:17:35"`) and `sleep`.
  - Configuration fields: `upperLimit` (1–100), `lowerLimit` (0–99), `emptyDistance` (installation height, 1–10 m), `fullDistance` (0.1–9.9 m), `shapeType` (1–9 tank shapes), `length` and `width` (−1 = none).
  - Measured and derived fields: `distance` (sensor reading), `depth` (level depth), `capacity` (current volume), `totalCapacity`, `ratio` (level %, 0–100).
  - Status fields: `pump` (−1 no operation / 0 off / 1 on) and `alertType` (0 none / 1 lower-limit alarm / 2 upper-limit alarm).
  - Unit fields: `distanceUnit` and `volumeUnit`. [Vendor PDF p.4–5]
- **Undocumented field:** the screenshot response also carries `heartbeatTimeAuto`, which the field list does not describe. [Vendor PDF p.4]
- **Timestamp format:** `heartbeatTime` is a bare `YYYY-MM-DD HH:mm:ss` string with no timezone. [Vendor PDF p.4]
- **Partial read:** `POST /liquid/get_attributes` takes `{mac, distanceUnit, attributes:[…]}` and returns a chosen subset. [Vendor PDF p.8–10]
- **Control:**
  - `POST /liquid/control/{mac}` writes `sleep`, the upper and lower limits, `emptyDistance`, `fullDistance`, `shapeType`, `length`, `width` and **`pump`** ("smart socket/drain type: -1 no operation 0 off 1 on"). [Vendor PDF p.6–7]
  - When the device is unreachable it returns `{"result":0,"error":503,"message":"Device is not online"}`. That suggests the cloud relays control to the device live rather than queueing it. [Vendor PDF p.8]
- **Flow meters:**
  - The same API covers them: `/flow/register/{mac}`, `/flow/get` (returns `online`, `heartbeatTime`, `pause`, `count`, `totalCount`, `cardinality`, `flow`, `rate`, plus units), and `/flow/control/{mac}` (`pause`, **`reset`** count clear, `cardinality`). [Vendor PDF p.10–13]
- **Documentation inconsistencies:**
  - In the control example, the request sends `upperLimit: 90` and `lowerLimit: 10`, but the "Requested Returns" text shows 80/20. [Vendor PDF p.7]
  - A screenshot with `distanceUnit: "in"` shows `emptyDistance: 47.24` / `fullDistance: 3.94` (inches), while the field descriptions give metre ranges. [Vendor PDF p.4, p.10]
- **What the document does not mention:**
  - webhooks or callbacks, MQTT, a LAN or local endpoint;
  - batch or multi-device reads, a device-list endpoint, history or time-series endpoints;
  - rate limits, pagination, error-code tables, token refresh.

  (Absence across all 13 pages.) [Vendor PDF p.1–13]
- **Credentials in the document:** the PDF prints a concrete-looking `appKey`, `secret` and a full `accessToken`. [Vendor PDF p.1–2]

### Inferences
- **Fleet model.** There is no device listing, so our app must keep the authoritative MAC list itself: register each MAC, then read each MAC. This differs from Tuya, where the sync discovers devices from the account. *(inference)*
- **One HTTP call per tank per poll.** With no batch endpoint, 200 tanks at a 5-minute interval is about 57,600 calls a day, or 0.67/s. That is trivial for us, but whether the vendor tolerates it is unknown because no limits are published. *(inference — see Gaps)*
- **No backfill.** There is no history endpoint, so a missed poll is a permanently lost reading. The vendor cloud keeps only the latest state, as far as documented. *(inference)*
- **Deduplicating on `heartbeatTime`.** It changes only when the device reports. Two polls that return the same `heartbeatTime` are the same reading, so `(device, heartbeatTime)` is a natural idempotency key. The string has no timezone, so its zone must be established empirically, likely China (UTC+8) or the account's zone. Store it next to our own `polledAt`. *(inference)*
- **Sleep and offline.** `online` together with `heartbeatTime` gives a vendor-side liveness signal. A `sleep: true` device may legitimately stop reporting; treat it as its own state ("sleeping"), never as "offline". *(inference)*
- **Monitor-only.** Our client should, by construction, know only `auth/token`, `liquid/get`, `liquid/get_attributes`, `liquid/register` and the flow get/register endpoints. It should never know `liquid/control` or `flow/control`. This mirrors how `tuya.ts` and `ewelink.ts` are built (PROJECT_CONTEXT: "External clients are read-only by construction"). `pump` is a direct actuation path, and a geometry write or counter `reset` would corrupt readings. *(inference)*
- **Credential handling.** The keys printed in the PDF should be treated as exposed. Ask EPT to rotate them, and store the new pair write-only in a config row, as `TankApiConfig` does for Tuya. *(inference)*

### Gaps
- No rate limit, quota or SLA is published, and no batch read exists. Ask the vendor about both.
- The token lifetime and refresh behaviour are not stated. The example `expireTime` is 1740726092929 ≈ 28-Feb-2025 07:01 UTC; the actual lifetime is unknown.
- What `register` binds the device to (our appKey's account?), and whether a device can be re-registered after being moved, are not documented.
- The timezone of `heartbeatTime` is not stated.
- How often the device itself reports to the vendor cloud is not documented, and neither is whether the interval is configurable. This is crucial: polling faster than the device reports gains nothing.
- Data residency and hosting region of `api.sensor.fd1905.com` are not stated, and the vendor could not be identified by web search. A search for "fd1905" found nothing relevant ([search, 2026-12-29](https://www.bing.com/search?q=%22fd1905%22+sensor+liquid+level)).

## If only a local LAN API exists: reaching devices behind society NAT

### Takeaway
The vendor document shows a cloud API, so this question is a **fallback** (vendor cloud unreliable, discontinued, or local access preferred). If a fallback is needed, the lowest-burden option is an **outbound-only on-site agent**: it polls the device locally and pushes to our HTTPS ingest. A VPN subnet router (Tailscale) suits field debugging but is a poor primary data path for a one-person team at tens of sites.

### Cited Findings
- **Tailscale subnet router:** one device on the LAN running Tailscale advertises the subnet's routes, so other members of the private network ("tailnet") can reach LAN devices that cannot run a client. Routes must be approved by an admin or by `autoApprovers`, and the policy must allow the traffic. — [Tailscale: Subnet routers](https://tailscale.com/kb/1019/subnets)
- **NAT traversal:** Tailscale traverses NAT with simultaneous outbound UDP probes coordinated through a server, aided by STUN. It aims to work without reconfiguring firewalls, and it falls back to its DERP relay over HTTP when direct paths fail, at some latency and bandwidth cost. Hard NATs are harder to traverse. — [Tailscale: How NAT traversal works](https://tailscale.com/blog/how-nat-traversal-works)

### Inferences
- **Option comparison** *(inference, based on the app context and the sources above):*

  | Option | Reliability | Cost | Security | Maintenance |
  |---|---|---|---|---|
  | **Vendor cloud (documented)** | Depends on the vendor; single point of failure we don't control | Zero hardware | Vendor holds data; credential at our server only | Lowest; same as Tuya today |
  | **On-site agent (Pi or small router) polls LAN, pushes HTTPS out** | Good; can buffer readings offline and replay later | ₹3–6k hardware per site *(estimate)*, plus power and SD-card failure risk | Outbound-only; per-agent secret; no inbound ports | High per site: OS updates, physical access, society WiFi changes |
  | **VPN (Tailscale/WireGuard subnet router) + central poll** | Our poller depends on every tunnel being up; DERP fallback helps | Same hardware, plus VPN plan | Exposes the whole society subnet to our network unless ACLs are tight | Similar hardware burden, plus tunnel and ACL admin |
  | **Device configured to push to our endpoint** | Best if supported | None | Needs per-device auth | Low, but needs firmware support the PDF does not show |

- **If a site agent is ever built:** it should push to our HTTPS ingest and never accept inbound connections. A tunnel is worth keeping only as a remote-maintenance path. *(inference)*

### Gaps
- Whether the device exposes any local HTTP, MQTT or Modbus interface, and whether it can be pointed at a custom server. This is not in the PDF; the parallel device-probe researcher should answer it.
- Indian Raspberry Pi and router hardware prices were not researched; the ₹ figure above is an unsourced estimate.

## If the device or a gateway can push (MQTT/HTTP): broker choice, device auth, idempotency

### Takeaway
At tens to low hundreds of devices, **an HTTPS ingest route on our own Next.js app is the simplest option**: one bearer secret per device or agent, plus a `(deviceId, readingTimestamp)` unique key for idempotency. **AWS IoT Core** costs well under a dollar a month at this volume. It is worth it only if devices speak MQTT with X.509 natively, because it adds a second system (rules, then a Lambda/SQS hop to our database). Running our own Mosquitto broker is the highest ops burden of the three.

### Cited Findings
- **AWS IoT Core pricing** (example regions; Mumbai rates are not on the page):
  - connectivity: $0.08 per million connection-minutes;
  - messaging (MQTT/HTTP): $1 per million messages, metered in 5 KB increments, up to 128 KB per message;
  - Device Shadow and registry: $1.25 per million operations;
  - rules: $0.15 per million triggered, plus $0.15 per million actions.

  — [AWS IoT Core pricing](https://aws.amazon.com/iot-core/pricing/)
- **AWS IoT Core HTTPS publish:** a device POSTs to `https://<endpoint>/topics/<topic>?qos=1` authenticated by an X.509 client certificate (mutual TLS), on port 8443, or on 443 with ALPN `x-amzn-http-ca`. HTTPS publish has no `clientId`. — [AWS IoT: HTTPS publish](https://docs.aws.amazon.com/iot/latest/developerguide/http.html)
- **AWS IoT lifecycle events:**
  - Events are published on `$aws/events/presence/connected|disconnected/{clientId}`, with `disconnectReason` values including `CONNECTION_LOST` and `MQTT_KEEP_ALIVE_TIMEOUT` (no traffic for 1.5× keep-alive).
  - Lifecycle messages "might be sent out of order" and may be duplicated.
  - AWS recommends waiting and re-checking before acting on a disconnect.

  — [AWS IoT: Lifecycle events](https://docs.aws.amazon.com/iot/latest/developerguide/life-cycle-events.html)
- **Mosquitto Dynamic Security plugin** (Mosquitto 2.0+, not on by default):
  - gives per-client username and password, optionally with a client ID that must also match;
  - groups and roles carry topic ACLs, with `%c`/`%u` placeholders;
  - it is managed at runtime through `$CONTROL/dynamic-security/v1` or `mosquitto_ctrl dynsec`;
  - disabling a client disconnects it and blocks reconnection.

  — [Mosquitto: Dynamic Security](https://mosquitto.org/documentation/dynamic-security/)

### Inferences
- **Cost at our scale.** 200 devices × 288 msgs/day ≈ 1.7M messages/month ≈ $1.7, plus connectivity of about 8.6M connection-minutes ≈ $0.7. Roughly $2–3/month on AWS IoT Core, so the fee is not the deciding factor; operational complexity is. *(inference, from the published rates above; Mumbai rates may differ)*
- **HTTPS ingest design for our app** *(inference):*
  - Use a Route Handler under `/api/ingest/tank`, since `/api` is outside `proxy.ts`.
  - **Per-device or per-agent secret:** a random 32-byte token, stored hashed, shown once at provisioning, and rotatable from the back office.
  - **Signing:** optionally an HMAC over `timestamp + body` with a ±5-minute clock-skew window to stop replays.
  - **Idempotency:** a unique `(deviceId, readingTs)` constraint with `ON CONFLICT DO NOTHING`. Duplicates and retries become no-ops, and out-of-order arrivals are inserted at their own timestamp rather than overwriting a "latest" field.
  - Update the cached latest level only when `readingTs > latestTs`. The same rule already applies in this codebase, where an older pump report no longer replaces the meter's cached latest reading.
- **mTLS / X.509:** the stronger device auth, but certificate provisioning and rotation is real work for a one-person team. Use it via IoT Core only if the hardware already supports it. *(inference)*

### Gaps
- Whether the EPT device firmware supports MQTT, custom HTTP push, or X.509 at all is unknown.
- AWS IoT Core Mumbai (ap-south-1) per-unit rates were not confirmed from the pricing page.

## Vendor cloud: poll vs webhook, and rate limits

### Takeaway
The document offers only polling: no webhook, no batch call, no published limits. **Reuse the existing ADR-003 job pattern** (`tank_level_sample`, self-rescheduling, compare-and-set claim) with a new provider, and pace the calls conservatively.

### Cited Findings
- The vendor API endpoints are request/response POSTs only; no callback registration is documented. [Vendor PDF p.1–13]
- The existing app already polls the Tuya cloud on a configurable interval (default 10 min, clamped 5 min–24 h), loops multiple accounts with per-account error isolation, and keeps an account-to-tank link. — PROJECT_CONTEXT.md, "Water levels read every 10 minutes" and "More than one Smart Life (Tuya) account" (2026-11-19/23), repository file `PROJECT_CONTEXT.md`.

### Inferences
- **Shape of the poller** *(inference):*
  - a new `EptProvider` behind the existing tank provider interface (the same ADR-010-style abstraction the meter side uses);
  - one cached token per appKey, refreshed shortly before `expireTime`;
  - sequential `liquid/get` calls with a small gap (for example 200–500 ms), with backoff on errors.
- **Persist only new readings.** A reading is stored only when `heartbeatTime` advanced. Every poll updates `lastPolledAt` and the `online` flag. *(inference)*
- **Interval.** Match the device's own report interval, once measured. Polling faster than the device reports wastes calls, and slower polling loses readings because there is no history to backfill. *(inference)*

### Gaps
- Vendor rate limits, token lifetime and expected uptime must be asked of EPT directly.

## Push vs poll, reporting interval, offline detection

### Takeaway
For tank levels, a **5–10 minute** interval is enough for trend and overflow-prevention visibility. "Offline" should be judged on **last-seen time** (`heartbeatTime`, and our own successful-poll time), with a grace window of several missed intervals and a separate "sleeping" state. A single connection flag is not enough.

### Cited Findings
- AWS treats a keep-alive timeout of 1.5× the keep-alive interval as a disconnect. It warns that presence events can be duplicated or out of order, and recommends delaying before acting on a disconnect. — [AWS IoT: Lifecycle events](https://docs.aws.amazon.com/iot/latest/developerguide/life-cycle-events.html)
- The vendor API exposes `online` and `heartbeatTime` ("last reported message time"). [Vendor PDF p.4]
- The app already learned that "connected is not reporting": Tuya's `online: true` held while the sensor was silent for hours, so the screen now shows "Not reporting" after a silence threshold. — PROJECT_CONTEXT.md, "Connected is not reporting" (2026-08-25).

### Inferences
- **Device states** *(inference):*
  - **reporting** — `heartbeatTime` is newer than 2–3× the report interval;
  - **not reporting** — the vendor says online but `heartbeatTime` is stale;
  - **offline** — the vendor says offline, or `heartbeatTime` is older than about 1 hour;
  - **sleeping** — `sleep: true`;
  - **API unreachable** — our own call failed; this must not raise a fleet-wide alarm, which is the same lesson as the eWeLink connectivity fallback.
- **Alerting.** Raise on the transition only, and keep `offlineSince`. This is the established pattern in this codebase for meters. *(inference)*
- **Vendor alarms.** `alertType` (upper or lower limit alarm) can feed the existing tank alerts. Thresholds are configured on the device, though, so FirsThing's own thresholds should stay authoritative to avoid diverging rules. *(inference)*

### Gaps
- No source found giving an industry-standard reporting interval specifically for building water tanks; the 5–10 minute recommendation is a judgment call.

## Storing time-series in Postgres, and two vendors side by side

### Takeaway
At this scale, plain Postgres is enough: one row per reading, a `(tank_id, read_at)` b-tree for per-tank queries, an optional BRIN index on time, and monthly partitioning only if retention by `DROP` is wanted. No time-series database is needed. During the migration, keep one `WaterTank` model with a `provider` column, and one reading table fed by both providers.

### Cited Findings
- **BRIN indexes** store one summary per block range, not per row. They are therefore very small and suit naturally ordered columns such as append-time timestamps. They are lossy, and new ranges need summarising (`autosummarize`). — [PostgreSQL docs: BRIN](https://www.postgresql.org/docs/current/brin.html)
- **Partitioning for retention:** dropping or detaching a partition is "far faster than a bulk operation" and avoids the VACUUM overhead of a bulk DELETE. Partitioning normally pays off only when a table would be very large; the rule of thumb is a table bigger than the server's RAM. Too many partitions hurt planning. — [PostgreSQL docs: Table partitioning](https://www.postgresql.org/docs/current/ddl-partitioning.html)

### Inferences
- **Scale** *(inference, arithmetic):* 200 tanks × 1 reading every 5 minutes ≈ 57.6k rows/day ≈ 21M rows/year, roughly 2–3 GB/year with indexes at about 100–150 bytes/row. That is manageable without partitioning for several years.
- **Retention.** Partition by month once the table approaches the server's RAM, or downsample: keep raw readings for 90 days and hourly min/max/avg after that. The portal already thins history for display. *(inference)*
- **Two vendors** *(inference):*
  - add `WaterTank.provider` (`tuya` | `ept`) and `externalId` (Tuya device id or EPT MAC), unique per provider;
  - keep `tankApiConfigId` generalised to a provider-account table;
  - both pollers write the same `tank_level_readings` shape (level %, depth, volume, `readAt` from the device, `polledAt`);
  - a tank swapped from Tuya to EPT keeps its tank id and history, with an effective-dated device binding — the same idea as `MeterInstallation`;
  - each provider normalises to a percentage in one function, which repeats the lesson of the `levelMax` bug, where a raw value was mistaken for a percentage.

### Gaps
- No benchmark sourced for row sizes; the figures are estimates.

## Security on customer networks, and provisioning a device at a society

### Takeaway
With the vendor cloud, the device talks only to EPT. Our exposure is one credential pair on our server, plus the read-only-by-construction client. Provisioning in the field should be: the engineer scans or enters the device MAC, picks the tank in the field app, and the server calls `register` and binds the tank. Nothing at the society needs inbound access.

### Cited Findings
- The OWASP IoT project lists categories that include insecure remote control, lacking or weak encryption, and lack of input/output filtering. The full Top 10 2018 is in the linked PDF, which was not retrieved. — [OWASP Internet of Things Project](https://owasp.org/www-project-internet-of-things/)
- The vendor registers devices by MAC with an account-scoped token. [Vendor PDF p.2]
- AWS IoT Core uses per-device X.509 certificates for mutual-TLS publish. — [AWS IoT: HTTPS publish](https://docs.aws.amazon.com/iot/latest/developerguide/http.html)

### Inferences
- **Society networks** *(inference):*
  - Devices should need only outbound internet to the vendor's cloud: no port forwarding, no UPnP.
  - The society's WiFi credentials are entered at install (the vendor app's job, presumably) and are never stored by us.
- **Our credentials** *(inference):*
  - keep the appKey/secret in a write-only config row; rotate the leaked PDF pair;
  - never log the token;
  - the client module must not contain the control URLs, an INV-08 guarantee by absence;
  - consider a code test asserting that the strings `/control` do not appear in the client file, like the existing no-internal-codes test.
- **Provisioning flow** *(inference):*
  - The field app's Stock or Scan screen reads a QR code or label carrying the MAC; inventory units already have QR labels.
  - The engineer selects society → tank (setup type, tower).
  - The server calls `register`, does an immediate `liquid/get` to confirm `online` and a plausible `ratio`, and binds with the actor and timestamp recorded.
  - Tank geometry (emptyDistance, shape) is configured in the vendor's own app, not through our control API. Our app records the geometry it reads back for sanity checks, such as `depth` ≤ `emptyDistance`.
- **Moving a device** between tanks or societies should be an effective-dated rebinding, so its readings stay attributed correctly. *(inference)*

### Gaps
- The OWASP IoT Top 10 2018 item list itself was not retrieved (only the project page).
- How the device is first joined to the society WiFi (vendor app, SoftAP, BLE) is not in the PDF.
- Whether re-registering a MAC under another appKey is possible, which matters if devices are bought through a reseller, is unknown.
