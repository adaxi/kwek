# 002: Technical plan

- **Status:** Approved on 2026-12-24, with [spec.md](spec.md). It adds to the [plan of 001](../001-mvp-space/plan.md), whose decisions still hold.

## Overview

Nothing new runs on the server, and nothing outside it is needed. The additions fit into the parts that exist:

| Part | Addition |
| --- | --- |
| `packages/shared` | Running, seats, unavailable people, the position of the sun, new messages |
| `packages/server` | Dances, emojis, unavailability and seats in the world; a `settings` table |
| `packages/client` | Poses, speech bubbles, light, the emoji picker, the panel for being unavailable |
| `tools` | The new map and pictures, the list of emojis, the positions of time zones |

## Key decisions

### P-12: Running is two steps in one

A step of the movement keeps its fixed length, now 0.2 tiles. A running step is two of them in a row, so running never passes through a wall and never needs other rules (FR-53). It costs as much of a person's allowance as a walking step, so a modified client can run but not go faster (AC-40).

### P-13: Seats are part of the map

- The map has a layer `seats`: rectangles of whole tiles for one person, with the way the seat faces, the place of the feet, and the object whose screens turn on.
- Someone sits when their feet are on a seat. Nothing is stored or sent for it: every browser sees it from the position.
- A taken seat is closed in the same way as an area that someone was removed from. The browser and the server run the same check, so nobody is pulled back (FR-55).
- For the owner of a desk its seat is never closed. When the owner arrives, the server moves the other person to the nearest free tile in the same area, so their connections and microphone stay as they were (FR-56).

### P-14: Being unavailable is a rule of the peer set

An unavailable person has no peers. This is the one place that decides who receives what (P-1), so it holds for sound, camera and screen, in zones and outside, and also for a modified client (FR-48). The end time is kept in the server's memory by account, so it survives reloads and other devices (FR-51).

### P-15: Emojis pass through and are not kept

The server accepts a message only if it is exactly one emoji of the Unicode standard, so the bubble cannot carry text (AC-47), and at most four per second from one person. It passes the emoji on and forgets it. Bubbles and name tags are ordinary page elements, so they are sharp and the light does not darken them (FR-62). The picker's list is a file of our own, loaded when the picker opens for the first time.

### P-16: Light is computed in the browser

- The time zone of the office is in the database, and the server sends it to everyone (FR-60).
- A formula gives the height of the sun for the city of the time zone (FR-61). Between 6 degrees above and 6 below the horizon the light changes gradually.
- The light is a coloured layer over the map: one colour for the garden and a milder one indoors, with dark windows and glows at lamps and screens. It is checked once a minute, which draws a single frame, so a quiet page stays quiet (NFR-10).

### P-17: A new version starts with empty accounts

The database has a version number. The server refuses a database of another version instead of changing it, and names the reason in its log. Moving data between versions is left out until it is asked for (D-30).

## Numbers

| What | Value | Where |
| --- | --- | --- |
| Walking and running | 6 and 12 tiles per second | FR-52, FR-53 |
| A dance ends after | 1 minute | FR-46 |
| An emoji shows for | 5 seconds | FR-68 |
| Last used emojis | 10, in the browser | FR-70 |
| Unavailable for | 15, 30 or 60 minutes | FR-47 |

## Tests

- **Unit tests** cover the rules on the map, in the world and in the settings, and check the map itself: 32 desks in 4 groups, a room near each, 10 chairs in every room, and a way to every free tile.
- **Browser tests** in `e2e/office-life.spec.ts` follow AC-36 to AC-48.
- **By hand:** how the light, the poses and the bubbles look, in the day and at night, on a computer and on a phone.
