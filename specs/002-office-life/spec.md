# 002: Office life

- **Status:** Approved on 2026-12-24. Choices that the request left open are marked in [Decisions](#decisions)
- **Builds on:** [001: MVP space](../001-mvp-space/spec.md). Requirement numbers continue from there

## Goal

The office feels more alive, and people can see and show who can be talked to.

## User stories

- **US-9** I dance to celebrate something, and everyone sees it.
- **US-10** I need to concentrate or I am in a call elsewhere. I make myself unavailable, and people see that and for how long.
- **US-11** I cross the office quickly.
- **US-12** I sit down at my desk, in a meeting or on the sofa.
- **US-13** I see from afar who is working at their computer.
- **US-14** I see in the office whether it is day or night.
- **US-15** I have lunch with colleagues in the kitchen, and the meeting rooms are large enough for my whole team.
- **US-16** I sit in a group with my team, with a meeting room close by.
- **US-17** I react with an emoji, without turning on my microphone.

## Requirements

### Dancing

- **FR-46** Pressing **X** makes the avatar dance, and everyone sees it. Pressing it again, or walking, stops it. It also stops by itself after 1 minute. On a phone, *Dance* is in the menu.

### Emojis

- **FR-68** A person picks an emoji from an emoji picker. It opens with the **Emoji** button, which is always in the bar, also on a phone, or with **E**. The emoji appears above the head of their avatar for 5 seconds, and everyone sees it. A new one replaces the one that is still there.
- **FR-69** The emoji is shown in a speech bubble like in a comic, white with a dark outline and a tail that points to the avatar. It stays readable at night and does not cover the name.
- **FR-70** The picker shows all common emojis in groups, with a search field. At the top are the last 10 different emojis that the person used, the newest first. Their browser remembers these, also after signing out.

### Unavailable

- **FR-47** A person can make themselves unavailable for **15 minutes, 30 minutes or 1 hour**. Pressing **B** does it at once for 15 minutes, and pressing it again ends it.
- **FR-48** While someone is unavailable, no sound, camera picture or screen share passes between them and anyone else, in either direction and in every place, including private zones. The server enforces this, so it also holds for a modified client.
- **FR-49** Becoming unavailable turns off the person's microphone, camera and screen share. They cannot be turned on while unavailable. When it ends, everything stays off until the person turns it on (FR-33).
- **FR-50** The avatar shows clearly, from any distance on the screen, that the person is unavailable and how many minutes are left. The person sees the same, with a button to be available again.
- **FR-51** Unavailability ends by itself after the chosen time, and the person is told. It survives reloading the page, reconnecting and moving to another device. It ends when the server restarts.

### Walking and running

- **FR-52** People walk 6 tiles per second, which is 20% faster than before.
- **FR-53** Holding **Shift** makes the avatar run, at twice the walking speed. On a touch screen, tapping a place twice makes the avatar run there.

### Zooming

- **FR-71** The scroll wheel over the map zooms in and out, with the person's own avatar in the middle. A pinch on a touchpad does the same. It glides along with the wheel, and comes to rest where the drawing is sharpest. With **Shift**, it goes in small steps and stops at any size. The browser remembers the last zoom.

### Sitting

- **FR-54** Walking onto a chair, armchair, sofa, stool or bench makes the avatar sit, facing the way the seat faces. Walking away stands it up. A sofa and a bench seat two people.
- **FR-55** A seat holds one person. While it is taken, nobody else can walk onto it. Routes (FR-45) go around seats, unless the seat is the destination.
- **FR-56** The owner of a claimed desk can always take the chair at that desk. If someone else sits there, they stand up beside it, still inside the area, and are told why. Nobody can take the chair from the owner.

### Desks

- **FR-57** Desk and chair stand in the middle of their carpet.
- **FR-58** The screens on a desk are off, and turn on while someone sits at that desk.

### A bigger office

- **FR-63** The office is slightly bigger, 67 by 55 tiles instead of 68 by 46, which is 18% more. The house has the shape of an L around the garden, with a wing in the north and a wing in the west.
- **FR-66** There are 32 desks in 4 groups of 8, and no two groups have the same layout:

  | Group | Place | Layout | Meeting room near it |
  | --- | --- | --- | --- |
  | Desk 1 to 8 | North-west corner | An L around the library: 4 along the west wall and 4 in a row | Oak room |
  | Desk 9 to 16 | East side of the north wing | An island of 3 and 3 back to back, and 2 at the east wall | Fern room and Linden hall |
  | Desk 17 to 24 | Middle of the west wing | A long bench of 4 pairs that look at each other over their screens | Willow room (new) |
  | Desk 25 to 32 | South end of the west wing | A U around a place to sit | Birch room |

  This replaces the 30 desks of FR-27. Accounts and claims of the version before are not carried over: everything starts empty.
- **FR-67** Each group has a meeting room next to it. There are 6 meeting rooms: these five and the Greenhouse in the garden.
- **FR-64** Every meeting room has a table with at least 10 chairs. Linden hall has 12, and all 30 people fit in it standing or sitting.
- **FR-65** There is a kitchen, in the north wing beside the lounge, with counters, a cooking island with stools and tables to eat at. It is open space, so people talk there by standing or sitting near each other (FR-10).

### Day and night

- **FR-59** The office follows the real time in its time zone. During the day it is light. Around sunset it turns warm, and at night the garden is dark, the windows are dark, and the lamps and screens give light. Indoors it stays bright enough to work.
- **FR-60** The administrator chooses the time zone of the office from a list. Everyone sees the change at once, and all people see the same light, wherever they are.
- **FR-61** Sunrise and sunset are those of today in the city that the time zone is named after, so days are short in winter and long in summer.
- **FR-62** Names, controls and videos stay as easy to read at night as during the day.

## Acceptance scenarios

- **AC-36** (FR-46) A presses X and B sees A dance. A takes a step and the dance ends for both.
- **AC-37** (FR-47 to FR-50) A and B are talking. A presses B. Neither receives anything from the other, A's microphone is off, and B sees "15 min" at A's avatar. A presses B again: they are connected, and A's microphone is still off.
- **AC-38** (FR-48) A is unavailable inside a meeting room. Someone else who comes in neither hears A nor is heard by A.
- **AC-39** (FR-51) A is unavailable for 30 minutes and reloads the page. A is still unavailable, with the time that was left.
- **AC-40** (FR-52, FR-53) In the same time, someone who runs gets twice as far as someone who walks. A modified client cannot go faster than running.
- **AC-41** (FR-54, FR-55) A sits on a chair. B walks to the same chair and is stopped beside it. A leaves and B can sit.
- **AC-42** (FR-56) B sits at A's desk. A walks to the chair: A sits and B stands beside it, still inside the area with the microphone as it was. B cannot take the chair back.
- **AC-43** (FR-58) A sits down at a desk and its screens turn on for everyone. A leaves and they turn off.
- **AC-44** (FR-59 to FR-61) The time zone is Brussels, on 24 December. At 12:00 the office is light and at 22:00 it is dark. An administrator changes it to Auckland, and at the same moment everyone sees daylight. Someone who is not an administrator cannot change it.
- **AC-45** (FR-64) Ten people sit down in the smallest meeting room, and all of them hear each other.
- **AC-46** (FR-66, FR-67) The map has 32 desks to claim in 4 groups of 8. From every desk, the walk to the door of the meeting room of its group is at most 30 tiles, without crossing another desk or meeting room.
- **AC-47** (FR-68, FR-69) A picks an emoji. B sees it in a speech bubble above A for 5 seconds, and then it is gone. A modified client cannot show other text in it.
- **AC-48** (FR-70) A uses 11 different emojis and reloads the page. The picker shows the last 10, the newest first.
- **AC-49** (FR-71) A scrolls up and the map gets larger, scrolls down and it gets smaller. After reloading the page it has the same size.

## Out of scope

Other dances and gestures, text messages in the bubble, a status with your own text, choosing another duration, weather, sitting at the picnic tables, and moving data from one version to the next, until it is asked for.

## Decisions

| # | Decision | Asked or chosen |
| --- | --- | --- |
| D-17 | Dancing, unavailable with 15, 30 and 60 minutes, 20% faster, running at double speed, desks on their carpets, sitting, owners taking back their chair, screens that turn on, day and night in the time zone that the administrator chooses, a slightly bigger office, meeting rooms for at least 10 people, a kitchen, 32 desks in 4 different groups of 8 with a meeting room near each, emojis in a speech bubble for 5 seconds with the last 10 remembered | Asked |
| D-18 | The keys: X for dancing and B ("busy") for unavailable. They are in the same place on QWERTY and AZERTY and do not clash with walking | Chosen |
| D-19 | A dance ends after 1 minute, so that a forgotten one does not keep everyone's computer drawing (NFR-10) | Chosen |
| D-20 | Microphone and camera stay off when unavailability ends, in line with D-10 | Chosen |
| D-21 | You sit by walking onto a seat, without an extra key | Chosen |
| D-22 | Stools and benches work like chairs | Chosen |
| D-23 | The office starts in the time zone Europe/Brussels | Chosen |
| D-24 | Real sunrise and sunset instead of fixed hours. They are computed in the browser, so no weather or location service is needed | Chosen |
| D-25 | The house is an L, from the example in the request. It gives each group its own corner | Chosen |
| D-26 | The office still holds 30 people at the same time (NFR-1). The 2 extra desks can belong to colleagues who are not there | Chosen |
| D-27 | E opens the emoji picker | Chosen |
| D-28 | The last 10 emojis are remembered per browser and not in the account | Chosen |
| D-29 | Someone who is unavailable can still show an emoji, because it makes no sound | Chosen |
| D-30 | Existing accounts and claims are cleared. Moving data between versions is left out until it is asked for | Asked |
| D-31 | Zooming with the scroll wheel | Asked |
