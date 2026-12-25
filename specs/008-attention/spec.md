# 008: Getting someone's attention

- **Status:** Built. Small enough to need no separate plan and tasks. The request left some choices open; they are marked in [Decisions](#decisions)
- **Builds on:** [006: Who is in the office](../006-people/spec.md) and [002: Office life](../002-office-life/spec.md)

## Goal

Someone in the office is often looking at another tab or program. A colleague can let them know that they are wanted.

![A wave arrives](wave.png)

## Requirements

- **FR-127** The list of people has **Wave** at everyone else. It works from any distance and tells the person who waved that it arrived.
- **FR-128** Whoever is waved at hears a short sound from the speaker they chose, and sees who it was with a button to go there. This message stays until they close it.
- **FR-129** While they are looking at another tab or program, the title of the tab shows the name too, and a notification of their system appears if they allowed those. A click on it opens Kwek. Kwek offers once to turn notifications on, and the **Menu** keeps the offer while they have not decided. Phones and tablets are not asked, because their browsers have no such notifications for a page like this.
- **FR-130** Someone who is unavailable (FR-47) cannot be waved at, and the list does not offer it.
- **FR-131** After a wave, the same person can be waved at again after 10 seconds.

## Acceptance scenarios

- **AC-80** (FR-127 to FR-129) B is in a meeting room and looks at another tab. A waves. B gets a notification with the name of A, the tab shows it, and C notices nothing. When B is back, the message is still there, and its button puts B beside A.
- **AC-81** (FR-130) B is unavailable. The list of A does not offer to wave at B, and the server refuses it.
- **AC-82** (FR-131) A waves twice within 10 seconds. B is notified once, and A is told to wait.

## Out of scope

Text with a wave, calling people who are not in the office, and waking up a phone on which Kwek is closed or in the background.

## Decisions

| # | Decision | Asked or chosen |
| --- | --- | --- |
| D-54 | A notification to someone who is not looking at Kwek | Asked |
| D-55 | Unavailable people are not disturbed, because that is what being unavailable is for | Chosen |
| D-56 | Notifications of the browser itself, without a service of another company, so there are no costs | Chosen |

## How it works

`wave` goes to the server, which checks it and sends `waved-at` to that one person. `ui/waves.ts` plays the sound, shows the message and the notification.

## Tasks

- [x] **T-62** Server, button, sound, message, title and notification.
- [x] **T-63** Install it on the team's computer.
