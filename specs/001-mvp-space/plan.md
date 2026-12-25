# 001: Technical plan

- **Status:** Approved on 2026-12-24. [spec.md](spec.md) is approved, with no open decisions.

## Architecture

```mermaid
flowchart LR
  B[Browser: Phaser map, video UI] -- HTTPS and WebSocket :443 --> C[Caddy]
  C -- app and /ws --> A[App server: Node.js]
  C -- /rtc signalling --> L[LiveKit]
  B -- media UDP 7882, TCP 7881 fallback --> L
```

Three containers in one Compose file:

| Service | Role | Licence |
| --- | --- | --- |
| `app` | Serves the client, manages accounts, runs the world, issues LiveKit tokens | ours |
| `livekit` | Forwards audio, video and screen shares | Apache-2.0 |
| `caddy` | HTTPS with automatic free certificates. Optional if the server already has a reverse proxy | Apache-2.0 |

No Redis is needed: it is what lets LiveKit run across several nodes, and we have one. Accounts are stored in a SQLite file on a Docker volume, so no database container is needed. The world itself stays in memory: positions are lost on restart.

## Results of milestone 1

Measured on 2026-12-24 in Chrome 159 on a 4-core Linux machine without a graphics chip, with everything on one computer. T-04 repeats this on real devices and networks.

| Question | Result |
| --- | --- |
| Can someone receive media they should not? | No. A client that asks for everyone's tracks received 0 bytes, also at the moment someone leaves a zone |
| Audio starts after connecting (limit 1 s) | 84 to 159 ms over 20 rounds |
| Audio stops after disconnecting (limit 500 ms) | 208 to 251 ms over 20 rounds |
| Media with UDP blocked | Works over TCP 7881, with the same timing |
| Page alone, everything off | 1.4% of one core for the whole browser |
| 9 videos and voices, own microphone and camera on | 36% of one core and about 260 MB for the whole browser |

The test pictures are simple, so real faces will cost more. Memory is a low estimate, because two browsers shared part of it.

## Results of the complete version

Measured on 2026-12-24 on the same machine, with everything on it, in Chrome with test pictures and sounds.

| Question | Result |
| --- | --- |
| 30 people in one room (AC-6) | All 29 others hear the speaker. The 31st sees that the office is full |
| Server, meanwhile (NFR-11) | App: up to 24% of one core and 146 MB. LiveKit: up to 11% of one core and 105 MB |
| Frames drawn when nothing moves (NFR-10) | None |
| Memory of the page after meeting someone 12 times | From 12.5 to 12.9 MB of JavaScript memory, and no more page elements |
| Server and LiveKit silent for 10 seconds (AC-8) | Same place, and sound again within 1 second |
| LiveKit restarts | The microphone stays on, and sound returns by itself |
| App server restarts (NFR-7) | Open pages return by themselves, at the entrance |
| Backup restored on an empty installation (NFR-8) | Accounts and passwords work again |

Not yet known: real phones, Firefox, Edge and Safari, real microphones and cameras, and real networks (T-04, T-19).

## Technology

- **TypeScript** throughout, as npm workspaces: `packages/shared`, `packages/server`, `packages/client`.
- **Client:** Vite, Phaser 4 for the map (P-8), plain HTML and CSS for the interface, `livekit-client`.
- **Server:** Node.js 26, `ws` for real-time messages, `livekit-server-sdk` for tokens and removing people.
- **Storage:** SQLite through `node:sqlite`, which is part of Node.js, so nothing needs compiling.
- **Map:** Tiled JSON with our own tileset in the Garden house style (P-5). Collision, spawn points and zones are map layers, so custom maps stay possible later.
- **Tests:** Vitest for logic, Playwright with fake media devices for end-to-end checks in Chrome, including 30 people at once. Other browsers and real phones by hand.

Versions are pinned at setup. On 2026-12-24 the latest were LiveKit server 1.14.1, `livekit-client` 2.26.3, `livekit-server-sdk` 2.21.0 and Phaser 4.3.0.

## Key decisions

### P-1: One LiveKit room with permissions enforced per person

Everyone joins one room with `autoSubscribe: false`. The app server computes each person's **peer set** and sends it on every change. The client then:

1. calls `setTrackSubscriptionPermissions(false, <peers>)`, so LiveKit refuses its tracks to anyone else;
2. subscribes to the tracks of its peers and unsubscribes from the rest.

Step 1 delivers FR-12: the *publisher's* client limits access and LiveKit enforces it, so a modified listener gains nothing. Permissions must be set to deny everyone before the first track is published.

*Rejected:* one LiveKit room per conversation. Pairwise proximity does not divide into rooms, and changing rooms means reconnecting, which threatens the 1-second audio target.

### P-2: The server owns the world

- Clients send movement input. The server validates it against collisions and broadcasts changes at 15 updates per second.
- The local avatar moves immediately and is corrected if the server disagrees. Other avatars are interpolated.
- Peer sets come from a pure function: `peers(positions, zones, previousPeers)`. Checking all 435 pairs of 30 people each tick is trivial, so no spatial index is needed.

### P-3: Accounts

**Tables**

| Table | Content |
| --- | --- |
| `users` | id, username (unique, ignoring case), password hash, display name, avatar, role, disabled flag, created date |
| `sessions` | token hash, user id, expiry |
| `links` | token hash, kind (invitation or reset), user id for resets, creator, expiry, used date |
| `claims` | area id (unique), user id (unique), claimed date |
| `settings` | name, value. Added by [002](../002-office-life/plan.md) for the time zone |

- **Passwords** are hashed with scrypt, built into Node.js, with a random salt for each.
- **Sessions** are random tokens in a `Secure`, `HttpOnly`, `SameSite=Lax` cookie. Only their hash is stored. Keeping them in the database lets us end them at once and preserves them across restarts.
- **Links** are random tokens, also stored only as hashes. The token sits after the `#` in the address, so it does not reach access logs. A link is marked used in the same transaction that creates the account or changes the password.
- **Requests** that change something, and WebSocket connections, must come from our own origin. The server checks the role on every administrator action.
- **Failed sign-ins** are rate limited by IP address and by username, using delays rather than lockouts, so nobody can lock out a colleague.
- **Identity:** the LiveKit identity is the user id, never the username. LiveKit tokens are short-lived, valid only for the one room, and issued only to a signed-in person.
- **Removing access** ends the person's sessions, closes their WebSocket, removes them from all peer sets, and removes them from the LiveKit room. LiveKit's `token_revocation` setting, off by default and available in 1.14.1, is turned on so that a token already issued cannot be used to reconnect. T-22 proves this.
- **Links of a former administrator** are deleted in the transaction that takes away the role or disables the account.
- **Limits per person (NFR-12):** an allowance of 1500 grows by 60 per second. A step costs 1 and any other message 6; without enough left, the connection is closed. A connection with more than 1 MB waiting to be sent is ended too. Profile changes over HTTP have their own limit.
- **First administrator:** a command in the `app` container prints a one-time administrator invitation link.

*Rejected:* a separate identity service such as Keycloak. It adds a heavy container for one small team. Sending links by email is also left out, because it needs a mail service.

### P-4: Networking

| Port | Purpose |
| --- | --- |
| 80, 443 TCP | Certificates, app, LiveKit signalling |
| 7882 UDP | All media, through LiveKit's single-port mode |
| 7881 TCP | Media fallback when UDP is blocked |

Single-port mode avoids publishing 10,000 UDP ports from Docker. LiveKit advertises the server's public address, set as `NODE_IP` in `.env`.

A trusted certificate is mandatory, so a hostname is needed: a subdomain of a domain you own, or a free dynamic DNS name.

**Known limit:** networks that allow only port 443 will block media. LiveKit's built-in TURN/TLS solves this, but needs port 443 on its own address or a layer 4 proxy, so it is left out unless a teammate needs it.

### P-5: Art style, Garden house

A light wooden office that opens onto a garden, in classic top-down pixel art. Chosen on 2026-12-24.

![Garden house office and garden](art/garden-scene.png)

![The eight avatars](art/garden-cast.png)

These images are the reference for the look. [art/draw-reference.py](art/draw-reference.py) draws them and is the starting point for the real sprites.

**Drawing rules**

- Tiles are 16 × 16 px. The map is shown at whole-number zoom only, 3× by default and 2× on phones, with no smoothing.
- Avatars are about 20 × 28 px, with a large head and a 1 px dark outline (`#3a3234`). The outline also applies to furniture, plants and trees.
- Furniture shows its top and its front. Light comes from the upper left, and shadows are soft ovals on the floor.
- People and objects are drawn in order of their base line, so someone can stand behind a desk or a tree.
- Name tags, status dots and other interface text use normal fonts, not pixel art, so they stay readable.

**Palette**

| Part | Colours |
| --- | --- |
| Wooden floor | `#ecd4ac`, `#e2c69a` |
| Walls | `#eef4e2`, base `#82a468`, top `#5c7054` |
| Meeting room carpet | `#ba92ba`, `#ae86b0` |
| Furniture wood | `#c48c5c` |
| Grass and path | `#86c068`, `#f0e0be` |
| Pond | `#60b0d6`, `#70c0e2` |

**Map**

- *Office:* desks, bookshelves, whiteboard and plants. Each desk with the floor around it is a claimable area, marked by a small rug and a nameplate.
- *Meeting room:* purple carpet, long table and wall screen. It is a private zone.
- *Garden:* stone path, pond, bench, trees and flowers. It is open space with normal proximity conversations.

The drawing covers 20 × 13 tiles and one meeting room. The real map is larger, so that 30 people fit comfortably, and has at least three private zones that cannot be claimed, plus 30 claimable desks (D-9). [002](../002-office-life/spec.md) replaces it by a larger map with 32 desks. It repeats the same materials and adds no new style.

**Avatars:** the eight in the drawing. Each needs four directions, with a standing pose and a walk cycle.

**Conversations:** a pale ring on the ground surrounds connected people, as drawn.

*Licence:* all artwork is made for this project, so it needs no third-party licence and costs nothing. No sprites are copied from Gather or WorkAdventure.

### P-6: Claimable areas

Covers FR-27 to FR-32.

- **Map data:** each zone has a permanent `id` and a `claimable` flag. Claims refer to the `id`, so areas can be moved or redrawn without losing owners. At startup the server deletes claims whose area no longer exists or is no longer claimable.
- **Claiming:** the `claims` table allows each area and each user only once, so the database settles simultaneous claims.
- **Removing someone:** the server checks ownership, moves the person to the nearest free tile outside, and recomputes peer sets at once. It also blocks that user id from the area for 10 minutes. The collision check treats a blocked area as a wall for that person, so it holds for modified clients. Position restore after a reconnect (FR-9) makes the same check.
- **Blocks** are kept in memory and end on a server restart.
- **Later customisation:** the owner and permanent area `id` are what a future spec needs. Nothing else is built for it now.

### P-7: Microphone, camera and screen share

- **Turning on:** only the click handlers of the controls can start a device or a share. Code that handles movement, zones or peers can only turn them off.
- **Leaving a zone:** the client compares the zone in each `peers` message with the previous one. If it has left a zone, it turns off the microphone and camera and ends the share *before* it gives any new peer permission to receive its tracks (P-1). That order is what keeps the last moments of a private conversation private.
- **Going directly from one zone to another** counts as leaving the first.
- **Choosing a device:** a chosen device is requested exactly, because Chrome ignores a mere preference. If it is gone, the request is repeated for the system default (FR-42).
- **Reconnecting:** a return to the same zone within 30 seconds (FR-9) is not leaving. A return anywhere else is, including after a server restart, which loses positions.
- **Our own capture:** LiveKit switches to another microphone by itself when one is unplugged, which FR-40 forbids. The client therefore opens devices itself and hands LiveKit the finished track.
- **Turned off means released:** the browser stops using the microphone and camera, so its recording indicator and the camera light go off too.

### P-8: Light on processor and memory

The aim is low processor and memory use. Download size does not matter, and bandwidth matters only if it costs money.

**Browser**

- **Phaser, kept idle when nothing happens.** Phaser reads Tiled maps and handles sprites, animation, zoom and touch, so there is less code of our own. By default it redraws constantly, so we use its built-in controls: a limit of 30 frames per second (`fps.limit`), and stopping its loop (`game.loop.sleep()`) when nothing moves or the page is hidden. The next movement, resize or map change wakes it.
- **Only the parts we need.** No physics engine and no Phaser audio: the server handles collisions and LiveKit handles sound.
- **Decode only what is seen.** Decoding video is likely the largest cost in the browser. LiveKit's `adaptiveStream` matches video quality to the tile size and pauses tiles that are not visible. `dynacast` stops a sender from encoding sizes that nobody watches. Hiding the page also unsubscribes from video, while audio continues.
- **Modest video.** Cameras send at most 360p in VP8, with a smaller second size for small tiles. This is to save processor time, not bandwidth.
- **Clean up.** Tracks, video elements and audio nodes are released on every disconnect, so memory stays level all day.

**Server**

- LiveKit forwards media without re-encoding it. In LiveKit's own [benchmark](https://docs.livekit.io/transport/self-hosting/benchmark/), 150 people all sending and receiving 720p video used 85% of a 16-core server. That is 150 × 150 streams, against 30 × 4 for us, so 2 cores should be ample. T-18 measures it.
- The app server sends movement only while someone moves. Compose sets memory limits, so a fault cannot take over the host.

*Alternative kept in reserve:* our own small Canvas 2D renderer. It would probably use less memory but means more code to write and maintain. T-09 measures Phaser first, and we switch only if it misses NFR-5, NFR-9 or NFR-10.

### P-9: Phones and tablets

- **Movement:** after a tap, the client finds a route on the map's tile grid with a small A* search in `packages/shared`, then sends the same direction messages as the keys. The server still checks every step, so it needs no change. Private zones other than the destination, and areas the person is blocked from (FR-30), count as walls. If someone starts inside a zone, that zone is open to them. If the page goes to the background, the avatar stops.
- **Layout:** one page that adapts. On a narrow screen the video tiles become a strip above the map that scrolls sideways when they do not all fit, and the controls sit at the bottom within thumb reach.
- **Screen sharing** depends on the browser, so the control appears only if `getDisplayMedia` exists. According to [Can I use](https://caniuse.com/mdn-api_mediadevices_getdisplaymedia), it is missing in Chrome and Firefox on Android, and present in Safari on iPhone from iOS 27.
- **Interruptions:** phones can stop the microphone, camera or connection in the background, and this differs by phone and browser. The client watches for ended or muted devices, switches the control to off and never restarts it by itself. A lost connection follows FR-9.
- **Screen lock:** the client asks the browser to keep the screen on while the person is connected to someone.
- **iPhone browsers** generally share Safari's engine, so Safari's limits apply to most of them.
- **Mobile data:** nine videos use at most 4 Mbps, or about 1.8 GB per hour. Small tiles receive the smaller size and tiles scrolled out of view are paused, so normal use is lower.

### P-10: Device selector

- **One component** is used on the join screen and in the space. It lists devices with the browser's own functions and follows its `devicechange` event. Switching replaces the published track without reconnecting (P-7).
- **Names** appear only after the browser has given permission, so the selector asks for it when it is first opened, with a short explanation.
- **Tests** use a separate local track that is never published. The level meter runs only while the selector is open, to save processor time.
- **Speaker choice** works in Chrome, Edge and Firefox on computers. It is unavailable in Chrome and Firefox [on Android](https://caniuse.com/mdn-api_htmlmediaelement_setsinkid). Safari has the function since 18.4, but LiveKit 2.26.3 switches it off there, because Safari does not apply it to call audio. There, and in iPhone browsers, sound follows the system setting.
- **Remembering** happens in the browser's local storage, not in the account, because device ids differ per browser. Both the id and the name are stored: browsers can change ids, for example after site data is cleared, so a device is looked up by id first and then by name. If neither matches, the system default is used without overwriting the stored choice (FR-42). P-7 describes how a missing device is handled.

### P-11: One open instance

- **The server decides**, because it sees every tab, browser and device. When a client connects while the same account has a live connection, the server answers `occupied` and sends no LiveKit token, so the second instance cannot join the media either.
- **Same browser or elsewhere:** each browser keeps a random id in local storage and sends it when connecting. The server compares the two ids to choose the wording of the screen.
- **Taking over:** `takeover` closes the first connection with `replaced`, removes it from the LiveKit room, and then lets the new one in at the same position. A client that receives `replaced` stops its automatic reconnection.
- **Reloads and crashes:** a closed connection no longer counts as live, so a reload enters at once and resumes its position (FR-9). Each open page also has its own random id, kept only in memory, so a client that reconnects after a network loss replaces its own old connection instead of being told it is occupied. A connection that vanished without closing is noticed by the heartbeat within 10 seconds (FR-8). Until then, *Use Kwek here* works as well.
- **Waiting screen:** it loads neither the map nor any device, and keeps one idle WebSocket so it can say when the other instance has closed.

## Real-time messages

[messages.ts](../../packages/shared/src/messages.ts) defines them, and [api.ts](../../packages/shared/src/api.ts) defines the HTTP requests for accounts.

| Direction | Message | Content |
| --- | --- | --- |
| client → server | `hello` | ids of the browser and the open page |
| client → server | `input` | sequence number, direction |
| client → server | `media` | whether microphone, camera and share are on |
| client → server | `takeover` | none |
| client → server | `claim`, `release` | area |
| client → server | `remove`, `readmit` | area, person |
| server → client | `welcome` | own identity, all players, area owners, closed areas, LiveKit token |
| server → client | `state` | changed positions, last processed input |
| server → client | `joined`, `left`, `player` | someone who came, went or changed |
| server → client | `peers` | connected identities, current zone |
| server → client | `areas` | all area owners |
| server → client | `blocks` | for an owner: who is kept out |
| server → client | `removed`, `readmitted` | area, how long it stays closed |
| server → client | `refused` | why a claim or removal did not happen |
| server → client | `occupied` | whether the other instance is in the same browser |
| server → client | `vacant` | the other instance has closed |
| server → client | `replaced` | the person moved to another instance |
| server → client | `signed-out`, `full` | none |

Whether someone's microphone, camera or share is on travels in these messages, so everyone sees it on the map (FR-13). It is only information and gives no access. Who is speaking comes from LiveKit.

## Bandwidth estimate

Server upload, using LiveKit's preset bitrates: 0.45 Mbps for 360p video and 2.5 Mbps for a 1080p, 15 fps screen share. Audio is small by comparison.

| Situation | Calculation | Upload |
| --- | --- | --- |
| Six groups of five, all cameras on | 30 × 4 × 0.45 | about 54 Mbps |
| All 30 in one zone, 9 cameras each | 30 × 9 × 0.45 | about 122 Mbps |
| The same, plus one screen share | 122 + 29 × 2.5 | about 194 Mbps |

If the server has less, lower the camera cap or tile resolution first. **Check that the hosting plan does not bill for traffic**: eight hours of the first row is about 194 GB.

## Risks

| Risk | Response |
| --- | --- |
| Permissions and subscriptions race when people move quickly, including turning off microphone and camera on leaving a zone | Prove it first, in task T-03, before building the map |
| Media fails behind strict firewalls | Test from real team networks in T-04; add TURN/TLS if needed |
| LiveKit signalling does not sit cleanly beside the app on one hostname | Use a second subdomain, as LiveKit's documentation does |
| The accounts file is lost or damaged | Keep it on a named volume; document backup and restore, and test them in T-23 |
| Drawing our own sprites takes longer than expected | Build with plain placeholder sprites first; art can be replaced without code changes |
| Safari differs in autoplay and screen sharing | Start audio on the Enter click; test Safari by hand at each milestone |
| Phones stop calls in the background, differently per browser | Try it on a real iPhone and Android phone in T-04, before building the map |
| Nine videos are too heavy for a mid-range phone | Measure it in T-04. Lower the video size on phones first, not the number of people shown |
| The app grows heavy over time | Idle and memory checks run with the tests (AC-26) |
