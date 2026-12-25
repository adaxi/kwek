# 006: Who is in the office, and going to them

- **Status:** Built. The request left some choices open; they are marked in [Decisions](#decisions)
- **Builds on:** [001: MVP space](../001-mvp-space/spec.md) and [002: Office life](../002-office-life/spec.md). Requirement numbers continue from 005

## Goal

People see at a glance who is in the office and where, and can be beside someone without looking for them on the map.

![The list](people.png)

## User stories

- **US-28** I come in and want to know who is here today.
- **US-29** I want to ask Sam something. I choose Sam in the list and stand beside them at once.

## Requirements

- **FR-117** A button that is always on the screen shows how many people are in the office. It, or the key **P**, opens the list of everyone.
- **FR-118** The list shows each person's avatar, name and place: the desk, the meeting room, the kitchen, the office or the garden. It also shows who is unavailable and for how long, and follows changes while it is open.
- **FR-119** **Go to** puts the person beside the one they chose, at once and facing them. Someone who was dancing or sitting stops.
- **FR-120** They arrive on a free place in the same area, never on a chair, on top of someone else while there is room, or behind a wall.
- **FR-121** Going to someone gives no more access than walking. Meeting rooms and desks of others are open to it, but someone who was asked to leave a desk (FR-30) cannot get in this way. They are told why.
- **FR-122** Going to someone turns off the person's microphone, camera and screen share, wherever they come from, and tells them (FR-33, FR-34).
- **FR-123** The rules are checked by the server, not only by the page.

## Acceptance scenarios

- **AC-74** (FR-117, FR-118) A, on a phone, sees "2" and opens the list. B is in the Oak room. B walks to the kitchen, and the list says so.
- **AC-75** (FR-119, FR-120, FR-122) B is in the Oak room. A has their microphone on, chooses **Go to** at B and stands beside B in the room. They are connected, and A's microphone is off.
- **AC-76** (FR-121, FR-123) B asked A to leave their desk. A cannot go to B while B is there, even when calling the server directly.
- **AC-77** (FR-120) Next to any place in the office where someone can stand, there is a place to arrive in the same area.

## Out of scope

Asking for permission before someone comes, inviting someone to come to you, people who are not in the office now, and going to a place instead of a person.

## Decisions

| # | Decision | Asked or chosen |
| --- | --- | --- |
| D-50 | A list on the screen, and going to someone from it | Asked |
| D-51 | Everyone can go to everyone, also in desks and meeting rooms, because they can walk there too | Chosen |
| D-52 | Microphone, camera and screen share turn off, so nobody arrives in a conversation while they are heard | Chosen |
| D-53 | People who are unavailable can be visited too. They still hear and see nobody (FR-48) | Chosen |
