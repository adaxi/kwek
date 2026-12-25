# 001: Tasks

- **Status:** Built. What remains needs real devices, networks and people: T-04, T-19 and T-24.

The riskiest parts come first. Work in the order listed; task numbers are only labels. Each milestone ends with something that can be tried.

## M1: Prove the media path

- [x] **T-01** Create the repository, workspaces, linting, tests and a CI-ready `npm test`.
- [x] **T-02** Write the Compose file with app, LiveKit and Caddy, plus `.env.example`. (NFR-6)
- [x] **T-03** Build a bare test page: three clients in one room, with peer sets switched by buttons. Confirm unauthorised tracks are refused, measure connect time, and confirm that a simulated zone exit turns off microphone, camera and share before new peers can receive them. Measure processor and memory use with 9 videos. Results are in [plan.md](plan.md). (FR-12, FR-34, NFR-3, NFR-9, AC-5)
- [ ] **T-04** Deploy it to the real server and test from the team's networks, over UDP and TCP. Include an iPhone and an Android phone on mobile data, with the browser in the background and the screen locked. Measure 9 videos on a real laptop and on each phone, and propose the limits for NFR-9. (NFR-4, NFR-5, FR-37)

**Gate:** T-03 passed. On request, M2 to M4 were built before T-04. If T-04 fails, the plan is revised, and the limits in NFR-9 are agreed after it.

## M2: Walk around together

- [x] **T-05** Shared logic, tests first: movement, collision, map parsing, and finding a route around walls and private zones. (FR-6, FR-14, FR-45, AC-35)
- [x] **T-06** Account storage, sign-in, sign-out, sessions, password change and rate limiting. (FR-1, FR-23, NFR-6, AC-1)
- [x] **T-21** Invitation and reset links, and the first-administrator command. (FR-22, FR-24, FR-26, AC-10, AC-12)
- [x] **T-07** World server: join, move, leave, one instance per account with takeover, resume. (FR-5, FR-7, FR-8, FR-9, FR-43, FR-44, AC-33, AC-34)
- [x] **T-25** Garden house tileset: floors, walls, furniture, plants, garden and pond, following plan P-5.
- [x] **T-26** Eight avatars in four directions, standing and walking, following plan P-5. (FR-2, FR-7)
- [x] **T-08** Garden house map with office, garden, collisions, spawn points, at least three meeting zones and 30 claimable desks, with room for 30 people. (FR-14, FR-27, NFR-1)
- [x] **T-09** Map client in Phaser: loop that sleeps when nothing moves, avatars, names, camera, whole-number zoom, drawing order, prediction, interpolation. Measure processor and memory use before adding more. (FR-6, FR-7, NFR-2, NFR-9, NFR-10, AC-26)
- [x] **T-29** Tap to walk, with a destination marker, and the phone layout, in portrait and landscape. Later screens follow the same layout. (FR-6, FR-35, FR-45, AC-23, AC-35)
- [x] **T-10** Sign-in and join screens, with display name and avatar saved to the account, and the "already open" screen. (FR-1, FR-2, FR-5, FR-43, AC-32)
- [x] **T-22** Administrator page: list, disable, delete, roles, links. Prove that removed people cannot reconnect, including to LiveKit. (FR-25, FR-26, AC-11, AC-13, AC-14)

## M3: Talk

- [x] **T-11** Peer-set function, tests first. (FR-10, FR-11, FR-14, FR-15, AC-2, AC-3, AC-4)
- [x] **T-12** Connect peer sets to LiveKit permissions and subscriptions. (FR-12, NFR-3)
- [x] **T-13** Device selector for microphone, speaker and camera, on the join screen and in the space: tests, switching during a conversation, remembered choices, unplugged devices, and missing or blocked devices. (FR-3, FR-4, FR-38, FR-39, FR-40, FR-41, FR-42, AC-9, AC-27, AC-28, AC-29, AC-30, AC-31)
- [x] **T-14** Microphone and camera controls that only the person can turn on, video tiles with the 9-camera cap, pausing unseen video, releasing media on disconnect, turning devices off after an interruption, muted and speaking indicators, and the ring around connected people. (FR-13, FR-18, FR-33, FR-37, NFR-9, NFR-10, AC-19, AC-25, AC-26)
- [x] **T-15** Zone display: name, occupants, enter and leave. Turn off microphone and camera on leaving, with a notice. (FR-16, FR-17, FR-34, AC-22)
- [x] **T-27** Claimable areas on the server, tests first: claim, release, remove, block, readmit, storage. (FR-27, FR-28, FR-30, FR-31, FR-32, AC-15, AC-16, AC-17, AC-18)
- [x] **T-28** Claimable areas in the client: claim and release, nameplate, remove and readmit controls, notice to the removed person, release by administrators. (FR-28, FR-29, FR-30, FR-31, AC-21)

## M4: Share and harden

- [x] **T-16** Screen sharing, late joiners, enlarged view, viewer list, and ending the share on leaving a zone. Hide the control where the browser cannot share. (FR-19, FR-20, FR-21, FR-34, FR-36, AC-7, AC-20, AC-24)
- [x] **T-17** Recovery from network loss and server restart. (FR-9, NFR-7, AC-8)
- [x] **T-18** Load test with 30 people; record server CPU and memory. Results are in [plan.md](plan.md); a real laptop and phone follow in T-04. (NFR-1, NFR-2, NFR-5, NFR-9, NFR-11, AC-6)
- [ ] **T-19** Browser pass: Chrome, Edge, Firefox and Safari on computers, Android, iPhone and iPad. (NFR-4, AC-23)
- [x] **T-23** Account backup and restore, tested on a fresh install. (NFR-8)
- [x] **T-20** Operating guide: install, update, create the first administrator, back up, troubleshoot.
- [x] **T-64** Security fixes from the analysis of 25 December 2026: links of former administrators, limits per person, and secrets kept out of Git. (FR-25, NFR-12, AC-83, AC-84)
- [ ] **T-24** One-day team trial. Findings become changes to the spec.
