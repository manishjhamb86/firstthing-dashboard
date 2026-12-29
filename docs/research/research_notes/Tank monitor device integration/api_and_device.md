# Tank monitor device: vendor API and the live "TestMonitor" device

Sources: the vendor's "API Interface Usage Guide" (13 pages, read in full) — cited as
[Guide p.N](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf);
and read-only probes made from this Mac on 2026-12-29 (~18:00 UTC) — cited as [Probe 2026-12-29](#).
Probe = my own direct observation; no URL other than the API itself exists for it.

Credential handling: the guide prints a sample appKey and secret on p.1 ("appKey and secret provided by
EPT"). They were read from the PDF into shell variables and never echoed or saved; the issued token was
kept in a mode-600 scratch file outside the repo and is redacted below. In the app these belong in a
write-only settings row like the existing Tuya/eWeLink config (inferred placement).

## 1. Protocol, base URL, auth, rate limits, pagination

### Takeaway
It is a vendor **cloud** HTTPS/JSON API at `https://api.sensor.fd1905.com`, every call a POST, authenticated
by an `Access-Token` header obtained from `POST /auth/token?appKey=…&secret=…`. No local LAN API, MQTT,
webhook, WebSocket or Modbus is documented, and the local device exposed nothing.

### Cited Findings
- Token: `POST https://api.sensor.fd1905.com/auth/token`, appKey and secret passed as **query parameters**;
  "appKey and secret provided by EPT". Response example `{"accessToken": "eyJhbGciOiJIUzUxMiJ9…", "expireTime": 1740726092929}` — [Guide p.1](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- Every backend call needs headers `Access-Token: <token>` and `Content-Type: application/json` (note: the
  raw token, no "Bearer " prefix) — [Guide p.2](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- Live: the token call with the guide's credentials returned 200 `{"accessToken":"<246 chars, redacted>","expireTime":1799172274107}`.
  The token is a JWT, header `{"alg":"HS512"}`, claims `sub` (string), `iat` 1798567474, `exp` 1799172274
  — i.e. **valid 7 days**; `expireTime` is epoch **milliseconds** equal to `exp`×1000 — [Probe 2026-12-29](#)
- Live: a bad token returns HTTP-body `{"result":0,"error":401,"message":"AccessToken过期或异常","timestamp":…}`
  (Chinese: "AccessToken expired or invalid") — [Probe 2026-12-29](#)
- Live: a request with no token / missing params returns a Spring-Boot-style
  `{"timestamp":…,"status":400,"error":"Bad Request","message":"","path":"/liquid/get"}` (400, not 401) — [Probe 2026-12-29](#)
- Live: `GET /` on the host returns 403; the host resolved to 47.93.90.220 — [Probe 2026-12-29](#)
- The guide states no rate limits, no pagination, no webhook/push and no local API anywhere in its 13 pages — [Guide p.1–13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)

### Inferences
- 47.93.x.x is, I believe, an Alibaba Cloud (mainland China) range — not verified; latency/availability from
  India and data residency are worth asking the vendor about.
- Errors come in two envelopes (`{result:0,error,message,timestamp}` for app errors, Spring `{status,error,path}`
  for malformed requests); a client must handle both, and must check `result` rather than HTTP status (I did
  not capture HTTP status codes for the `result:0` replies).
- With a 7-day token, the server should cache it and refresh on `error:401` or before `expireTime`.

### Gaps
- Rate limits, quotas, SLA, whether the guide's appKey/secret are a shared vendor demo key or keys issued to
  FirsThing (the guide says "provided by EPT"; who EPT is is not stated).

## 2. Endpoints (every one in the guide)

### Takeaway
Ten endpoints: token; liquid register / get / control / get_attributes; flow register / get / get-attributes
(same path) / control. **Read-only for us: `/auth/token`, `/liquid/get`, `/liquid/get_attributes`, `/flow/get`.**
Register and control endpoints write.

### Cited Findings — level sensor ("Liquid")
- **Register Liquid** — `POST /liquid/register/{mac}` (mac in the path; screenshot `…/liquid/register/3c8a1f6989c7`).
  Returns `{"result": 1, //0 failure 1 success  "timestamp": 1737211840981}` — [Guide p.2–3](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf). **Writes** (binds a device to the account) — not called.
- **Get Liquid** — `POST /liquid/get`, body `{"mac": "123456789012", //device id Required  "distanceUnit": "in" //length unit optional m cm in ft not required default m}` — [Guide p.3](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- Get Liquid documented response, quoted with the guide's own comments — [Guide p.4–5](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf):
  - `"online": true` — "device online status: true online false offline"
  - `"heartbeatTime": "2025-02-13 11:17:35"` — "Last reported message time"
  - `"sleep": false` — "device sleep state true sleep on false sleep off"
  - `"upperLimit": 90` — "Upper Limit Threshold Range:1-100 … must be greater than Lower Limit"
  - `"lowerLimit": 10` — "Lower Limit Threshold Range:0-99"
  - `"emptyDistance": 2.9` — "Installation height Range 1-10m"
  - `"fullDistance": 0.1` — "safe distance of the sensor from the horizontal plane Range 0.1-9.9m"
  - `"distance": 0.29` — "Sensor detection distance"
  - `"depth": 2.61` — "level depth"
  - `"shapeType": 1` — "1: Horizontal Gas Tank 2: Vertical Gas Tank 3: Rectangular Tank 4: Horizontal Oval Tank 5: Vertical Oval Tank 6: Horizontal Capsule Tank 7: Vertical Capsule Tank 8: Horizontal 2:1 Oval 9: Horizontal Pintail"
  - `"length": 3.0` — "tank length"; `"width": -1.0` — "tank width -1 means no"
  - `"pump": -1` — "smart socket/drain type:-1 no operation 0 off 1 on"
  - `"capacity": 18799.94` — "current volume"; `"totalCapacity": 19602.43` — "total volume"
  - `"ratio": 93.0` — "level percentage 0-100"
  - `"alertType": 0` — "alarm status 0 no alarm 1 lower limit alarm 2 upper limit alarm"
  - `"distanceUnit": "m"`, `"volumeUnit": "l"`
- The p.4 screenshot of a real call shows two fields the text omits: `"heartbeatTimeUtc": "2026-04-27 08:34:48"` next to
  `"heartbeatTime": "2026-04-27 08:34:48"` (identical in that sample), and `"emptyDistance": 47.24, "fullDistance": 3.94, "distance": 0.8`
  for a request with `"distanceUnit": "in"` — [Guide p.4](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- Unit/volume coupling: "returns the distance m cm corresponds to the volume unit l, in ft corresponds to the volume unit gal" — [Guide p.8](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- Tank-shape pictures label their dimensions: horizontal cylinder `l`; vertical cylinder `d`; rectangle `l`,`w`; horizontal/vertical oval `l`,`w`; horizontal capsule `a`; vertical capsule `d` — [Guide p.6](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- **Getting some of the Liquid parameters** — `POST /liquid/get_attributes`, body `{"mac": "1c69203e576e", "distanceUnit": "m", "attributes": ["distanceUnit","sleep","upperLimit","lowerLimit","emptyDistance","fullDistance","distance","depth","shapeType","length","width","pump"]}`.
  Sample response in inches: `{"result":1,"attributes":{"sleep":false,"fullDistance":3.94,"distanceUnit":"in","shapeType":1,"depth":103.07,"distance":11.1,"length":118.11,"width":-1.0,"upperLimit":90,"lowerLimit":10,"emptyDistance":114.17,"pump":-1}}` — [Guide p.8–10](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- **Control Liquid** — `POST /liquid/control/{mac}`, body `sleep` (0 off 1 on), `upperLimit`, `lowerLimit`, `emptyDistance`, `fullDistance`, `shapeType`, `length`, `width`, `pump` (−1/0/1), `distanceUnit`; returns the applied attributes. Offline device reply: `{"result": 0, "error": 503, "message": "Device is not online", "timestamp": 1774839900457}` — [Guide p.6–8](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf). **Writes** — not called.

### Cited Findings — flow meter ("Flow"), same account and token
- **Register Flow** — `POST /flow/register/{mac}`, header Access-Token, returns `{"result":1,"timestamp":…}` — [Guide p.10](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf). Writes.
- **Get Flow** — `POST /flow/get`, body `{"mac": "123456789012", "flowUnit": "l" (m3, l, ml; not required), "rateUnit": "m3/h" (m3/h, l/min, ml/min; not required)}`; response `online`, `heartbeatTime` "2025-02-13 16:15:37", `pause` (0 stop 1 counting), `count` 2998 (pulse number), `totalCount` 0 (cumulative pulse count), `cardinality` 5 ("base"), `flow` 0.0 ("flow rate"), `rate` 14990.0 ("rate"), `flowUnit`, `rateUnit` — [Guide p.11](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- **Getting the parameters of the Flow section** — same path `/flow/get` with an `attributes` list (`pause`, `count`, `totalCount`, `cardinality`, `flow` "number of flows", `rate`); sample `{"rate":14995.0,"count":2999,"rateUnit":"m3/h","flowUnit":"l","totalCount":0,"pause":false,"cardinality":5.0,"flow":0.0}` — [Guide p.12–13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- **Control Flow** — `POST /flow/control/{mac}`, body `pause` (0 stop 1 start), `reset` (1 clears the count), `cardinality` (0.1–10) — [Guide p.13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf). Writes.

### Cited Findings — what the live API actually returned
- `POST /liquid/get {"mac":"3c8a1f686270"}` → `{"result":1,"attributes":{"online":false,"heartbeatTime":null,"heartbeatTimeUtc":null,"sleep":false,"upperLimit":null,"lowerLimit":null,"emptyDistance":null,"fullDistance":null,"distance":null,"temperature":null,"depth":null,"shapeType":1,"length":null,"width":null,"pump":null,"capacity":null,"totalCapacity":null,"ratio":null,"alertType":0,"distanceUnit":"m","volumeUnit":"l"}}` — [Probe 2026-12-29](#)
- The live payload carries **`temperature`** and **`heartbeatTimeUtc`**, neither described in the guide's text — [Probe 2026-12-29](#)
- Same call with `"distanceUnit":"cm"` echoed `"distanceUnit":"cm","volumeUnit":"l"`, all else null — [Probe 2026-12-29](#)
- `/liquid/get_attributes` with every field name honoured all requested names including `online`, `heartbeatTime`, `ratio`, `capacity`, `totalCapacity`, `alertType` (not in the guide's list) — all null except `sleep:false`, `shapeType:1`, `alertType:0`, `online:false` — [Probe 2026-12-29](#)
- `mac` formatted with colons/uppercase (`3C:8A:1F:68:62:70`) or an unknown id (`000000000000`) → `{"result":0,"error":404,"message":"Resource does not exist",…}`; `/flow/get` for the same mac → 404 — [Probe 2026-12-29](#)

### Inferences
- The cloud only computes `depth`, `ratio`, `capacity` once geometry is set; with nulls everywhere and
  `shapeType` defaulted to 1, the device has likely **never reported** (heartbeat null) and has never been
  configured. `alertType:0` and `sleep:false` look like defaults, not readings — a null-safe parser must not
  read them as facts.
- From the sample (emptyDistance 2.9, distance 0.29, depth 2.61): **depth = emptyDistance − distance** and
  ratio ≈ depth ÷ (emptyDistance − fullDistance) ×100 → 2.61 ÷ 2.8 = 93.2% vs printed 93.0 (rounded?). Inferred,
  not stated. Similarly in the p.10 inch sample 114.17 − 11.1 = 103.07 = depth exactly.
- `mac` must be 12 lowercase hex characters, no separators (inferred from the 404 on the colon form).
- `heartbeatTime` is a naive "YYYY-MM-DD HH:mm:ss" string; its timezone is not stated. Its sibling
  `heartbeatTimeUtc` suggests heartbeatTime is server-local (China, UTC+8) — but the only sample shows both
  identical, so this is unresolved.
- Units of `temperature` unknown (°C most likely, unverified).

### Gaps
- Whether `distanceUnit` changes `capacity` units (cm → l; ft/in → gal per p.8 — "in" isn't mentioned there).
- Flow `flow` vs `rate` vs `count×cardinality` semantics are ambiguous in the guide ("flow rate", "rate",
  "number of flows"); not needed for tanks.

## 3. Device identity and listing devices

### Takeaway
A device is identified only by its `mac` (12 hex chars). There is **no list-devices endpoint**: the account
must know each mac and register it once (`/liquid/register/{mac}`).

### Cited Findings
- Every call keys on `mac`, described as "device id" / "registered device number" — [Guide p.2–3, p.8, p.11](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- The guide documents no device listing, no device name/label, no account endpoint — [Guide p.1–13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- The guide's example ids include `3c8a1f6989c6`, `3c8a1f6989c7`, `ece33495d17e`, `1c69203e576e` — [Guide p.3–4, p.7–10](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- The only other host on the LAN (an iPhone hotspot, 172.20.10.0/28) is 172.20.10.2 with hardware address
  `3c:8a:1f:68:62:70` — same 3c:8a:1f prefix as the guide's examples; the cloud returns result 1 for
  `3c8a1f686270` (known) but 404 for an arbitrary id — [Probe 2026-12-29](#)

### Inferences
- 3c:8a:1f is, to my knowledge, an Espressif (ESP32) OUI — not verified here. The device's cloud id is
  probably its Wi-Fi MAC; Espressif chips derive Wi-Fi STA/AP/BT MACs as base+0/+1/+2, and the guide itself
  pairs …c6 and …c7, so the id printed on the device's label could differ by one from the LAN MAC. Not
  verified — a check of neighbouring ids was blocked (see Gaps).
- "TestMonitor" (the name the user gave) does not appear anywhere the API returns; names live only in our app.
- Whether the found mac is registered to *this* appKey or merely exists in the vendor's database is unknown:
  the response does not say, and I did not call register.

### Gaps
- No device list ⇒ our app must store each mac by hand (or the vendor must supply a list).
- Querying the guide's example macs and the ±1 neighbours of `3c8a1f686270` (read-only `/liquid/get`) was
  **blocked by Claude Code's auto-mode classifier as unauthorized access to other devices**, so no populated
  live payload was seen and the ±1 hypothesis is untested. Needs the user's approval or the label id.

## 4. Device timestamp, reporting frequency, history

### Takeaway
The only time field is `heartbeatTime` (+ undocumented `heartbeatTimeUtc`): "Last reported message time".
The guide gives no reporting interval and no history endpoint — **we must sample and store history ourselves**,
as the current Tuya sampler already does.

### Cited Findings
- `heartbeatTime` = "Last reported message time", format "2025-02-13 11:17:35" — [Guide p.4](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- No history, time-range, interval or report-period setting appears in the guide — [Guide p.1–13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- `sleep` exists both as state (get) and as a switch (control) — [Guide p.4, p.6](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)

### Inferences
- Each `liquid/get` returns the *last* reading with its heartbeat — a poller should store a sample only when
  heartbeatTime changes, and staleness = now − heartbeat (the "connected is not reporting" lesson from Tuya).
- A sleep mode suggests a battery/low-power device reporting intermittently — consistent with the LAN device
  holding an ARP entry but answering nothing for over a minute (inferred).

### Gaps
- Report interval, whether it's configurable, battery level and Wi-Fi signal: none exposed in the guide or the
  live payload.

## 5. Online/offline

### Takeaway
`online` boolean on every get; control on an offline device fails with `error 503 "Device is not online"`.

### Cited Findings
- `"online": true, //device online status: true online false offline` — [Guide p.4](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- `{"result": 0, "error": 503, "message": "Device is not online", …}` — [Guide p.8](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- Live: `online:false` with `heartbeatTime:null` for 3c8a1f686270 — [Probe 2026-12-29](#)

### Gaps
- How long after the last heartbeat the cloud flips `online` to false is not documented.

## 6. Control / write endpoints — never call from a monitor-only app (INV-08)

### Takeaway
Five writes: `/liquid/register/{mac}`, `/liquid/control/{mac}` (incl. **`pump` on/off** — actuation),
`/flow/register/{mac}`, `/flow/control/{mac}` (pause/reset count). The client should know only token + the
three read paths, mirroring `tuya.ts`.

### Cited Findings
- `pump`: "smart socket/drain type:-1 no operation 0 off 1 on", settable via `/liquid/control/{mac}` — [Guide p.5–7](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- `/liquid/control` also sets sleep, thresholds and all tank geometry; `/flow/control` resets counts — [Guide p.6–8, p.13](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- None of these was called in this research — [Probe 2026-12-29](#)

### Inferences
- `/liquid/control` appears to require the full parameter set (all examples send every field); a partial
  body might reset unspecified fields — another reason to keep it out of our client. Registration, being a
  one-time account binding, is arguably acceptable as a manual, operator-run step (a decision for the user).

## 7. Tank geometry and calibration

### Takeaway
Geometry (installation height `emptyDistance`, dead band `fullDistance`, shape 1–9, `length`, `width`) is
**stored on the device/cloud and written via `/liquid/control`**; the cloud then computes depth, ratio and
volumes. Readable via get. Alternatively we can compute % ourselves from raw `distance`.

### Cited Findings
- emptyDistance "Installation height Range 1-10m"; fullDistance "safe distance of the sensor from the horizontal plane Range 0.1-9.9m"; shapeType 1–9; width −1 = none — [Guide p.5](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- The live device has all geometry null — [Probe 2026-12-29](#)

### Inferences
- Since the app may not write to the device, the installer would set geometry through the vendor's own app
  (none is documented in the guide) — or our app stores geometry and computes level % = (emptyDistance −
  distance) ÷ (emptyDistance − fullDistance), using only the raw `distance`. Volume for non-rectangular
  shapes would need the shape formulas the cloud already implements.
- The guide's dimension semantics are inconsistent: text says `length` / `width`, pictures say `l`, `w`,
  `d` (diameter), `a` — which field carries `d` for a vertical cylinder is unstated.

### Gaps
- Whether a vendor mobile app exists for installers; units of `length`/`width` follow `distanceUnit` (assumed).

## 8. Errors and ambiguities

### Takeaway
Known error codes: 401 (token), 404 (unknown mac), 503 (device offline), plus a Spring 400 envelope.
Many documentation gaps.

### Cited Findings
- 503 "Device is not online" — [Guide p.8](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- 401 "AccessToken过期或异常", 404 "Resource does not exist", Spring 400 — [Probe 2026-12-29](#)
- Doc errata: shapeType 9 is "Horizontal Pintail" on p.5 and "Horizontal Coiled Tail" on p.6; text names
  shapes "Gas Tank" while pictures say "Cylinder Tank"; the get_attributes URL on p.8 has a stray space
  ("fd1905.com/ liquid/get_attributes"); Register Liquid on p.2 writes `{ mac }` as if a body, screenshot
  shows it in the path; two sample Requested Returns are not valid JSON (`{"result":1,.`) — [Guide p.2, p.5–8, p.12](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf)
- The guide prints a working appKey/secret in plain text (p.1); I confirmed they issue a token — [Guide p.1](file:///Users/yugeshmkumar/.claude/uploads/09764550-6608-4de3-a5db-0ca515e90e4b/a11aeee7-API_Interface_Usage_Guide1.pdf); [Probe 2026-12-29](#)

### Inferences
- Because the PDF carries live credentials, it should not be committed to the repo or shared further; asking
  the vendor for keys specific to FirsThing (and rotation) is advisable.

## 9. The local "TestMonitor" device (LAN)

### Takeaway
Found at 172.20.10.2 (MAC 3c:8a:1f:68:62:70) on an iPhone hotspot, but it answered nothing — no ping, no
open common port, no mDNS service. It is reachable only through the vendor cloud, where it has never reported.

### Cited Findings (exact requests, all read-only)
- `ifconfig`: this Mac is 172.20.10.6/28 on en0 (hotspot; gateway 172.20.10.1) — [Probe 2026-12-29](#)
- `arp -a`: `172.20.10.2 at 3c:8a:1f:68:62:70`; ARP entry persisted throughout — [Probe 2026-12-29](#)
- `dns-sd -B _services._dns-sd._udp` (6 s): only Apple services (_airplay, _raop, _companion-link, _asquic); no
  _http or device service; `dns-sd -G v4 TestMonitor.local` returned nothing — [Probe 2026-12-29](#)
- `ping 172.20.10.2`: 100% loss, "No route to host"; ping sweep of .1–.14: only .1 and .6 up; a 60 s
  watch (ping every 5 s) never got a reply — [Probe 2026-12-29](#)
- `nc -z` on TCP 22, 23, 53, 80, 81, 443, 502 (Modbus), 1883/8883 (MQTT), 3333, 5353, 6668, 8080, 8081, 8266:
  none open (no reply at all) — [Probe 2026-12-29](#)
- Cloud `POST /liquid/get {"mac":"3c8a1f686270"}` → known, online false, all readings null (quoted in §2) — [Probe 2026-12-29](#)

### Inferences
- Either the device is in sleep between reports, the hotspot isolates clients, or it is offline from the
  cloud (consistent with `online:false`, heartbeat null). The ARP entry alone shows it joined the network
  at some point. A device that has never sent a heartbeat may not be registered to this appKey yet, may need
  internet egress the hotspot isn't giving it, or may use a different id than its LAN MAC.

### Gaps
- No local API to report; no live readings to show. Next checks for the user: the id printed on the device
  label/app; confirm it shows data in the vendor's own app; approve a `liquid/get` on `3c8a1f68626f` /
  `3c8a1f686271`; ask the vendor for the report interval, timezone of `heartbeatTime`, `temperature` units,
  rate limits, a device-list endpoint and whether any push/webhook exists.
