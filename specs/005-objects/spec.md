# 005: Decorations and things on your desk

- **Status:** Approved on 2026-12-25, with a separate limit for desks. Choices that the request left open are marked in [Decisions](#decisions)
- **Builds on:** [001: MVP space](../001-mvp-space/spec.md), [002: Office life](../002-office-life/spec.md) and [004: Desk management](../004-desk-management/spec.md). Requirement numbers continue from 004

## Goal

People decorate the office together for a birthday, Halloween or Christmas, and make their own desk look like theirs.

![The garden, decorated for Christmas and a birthday](office.png)

## User stories

- **US-24** It is Sam's birthday. I put balloons and a cake in the kitchen before Sam comes in.
- **US-25** I choose the computer on my desk, and put my teddy bear and a water bottle beside it.
- **US-26** Someone put a pumpkin in a silly place. I take it away.
- **US-27** I am an administrator. Christmas is over, and I clear all Christmas things in one step.

## Requirements

### Decorations in the office

- **FR-100** Everyone can put decorations in the shared space, indoors and in the garden. There are 18 of them in 3 groups: Party, Halloween and Christmas. All of them are available the whole year.
- **FR-101** Decorations cannot be put in desk areas or meeting rooms. They also cannot stand on furniture, seats, walls, water, doorways or the places where people arrive, and only one fits on each square.
- **FR-102** **Decorate** in the **Menu** opens the list. After choosing an object, the person clicks or taps a square. The squares where it cannot stand are marked, and the object is shown before it is put down.
- **FR-103** People walk through decorations, so nobody can block the way with them.
- **FR-104** Everyone sees an object appear or disappear at once. Objects stay after a restart, and when the person who placed them leaves.
- **FR-105** Candles, the pumpkin, the star light and the Christmas tree give light when it is dark in the office (FR-59).

### Your own desk

- **FR-106** The owner of a desk can put up to 3 things on it, chosen from 12.
- **FR-107** The owner chooses the computer on their desk, one of 6. Its screens turn on and off as they do now (FR-58).
- **FR-108** **My desk** has a preview of the desk with the choices. The owner can change it from anywhere in the office.
- **FR-109** The things and the computer belong to the person. They move along to another desk, and a desk without an owner looks as it does now.

![Three desks](desks.png)

### Limits and removing

- **FR-110** Each person can have 5 decorations in the office at the same time. The things and the computer on their desk do not count. The list shows how many are left.
- **FR-111** Everyone can remove any decoration in the shared space, also of someone else. It then no longer counts for the person who placed it.
- **FR-112** Only the owner and administrators can remove things from a desk.
- **FR-113** While **Decorate** is open, choosing an object in the office shows its name, who placed it, and a button to remove it.

### Administrators

- **FR-114** Administrators can place any number of decorations. Their own desk has the same 3 places as every other.
- **FR-115** **Administration** lists all objects, with who placed them and where. An administrator can remove one, all decorations of one person, or all of one group such as Christmas. Things on desks are removed one by one. Removing more than one asks to confirm.
- **FR-116** The rules are checked by the server, not only by the page.

## All objects

![All objects and computers](objects.png)

## Acceptance scenarios

- **AC-66** (FR-100, FR-102, FR-104) On a phone, A puts balloons in the kitchen. B sees them at once. After a restart they are still there.
- **AC-67** (FR-101, FR-116) A cannot put a cake in a desk area, a meeting room or on a sofa, even when calling the server directly.
- **AC-68** (FR-103) A row of pumpkins lies across a path. Everyone can still walk there.
- **AC-69** (FR-110, FR-111) A has 5 decorations and 3 things on their desk, and cannot place another. B removes one of them, and A can place one again.
- **AC-70** (FR-106, FR-107, FR-109) A chooses the old computer and a teddy bear. After moving to another desk, both are there, and the old desk is empty.
- **AC-71** (FR-112) B cannot remove the teddy bear from the desk of A. An administrator can.
- **AC-72** (FR-114, FR-115) An administrator places 8 objects. They then remove all Christmas things in one step, and the others stay.
- **AC-73** (NFR-10) With 200 objects in the office, Kwek uses no more processor time than it does without them, within the accuracy of the measurement.

## Out of scope

Uploading your own pictures, objects that move or make sound, decorations that appear or disappear by themselves on a date, turning or resizing objects, and moving the furniture.

## Decisions

| # | Decision | Asked or chosen |
| --- | --- | --- |
| D-43 | Decorations in the shared space, not in desks or meeting rooms. Everyone can remove them, but not things on the desk of someone else | Asked |
| D-44 | A limit of 5 for each person, and none for administrators | Asked, with 5 as the example |
| D-45 | The things and the computer on a desk do not count for the 5 | Asked |
| D-46 | People walk through decorations, so that nobody can lock someone in | Chosen |
| D-47 | All groups are available the whole year, so that nobody has to turn them on | Chosen |
| D-48 | At most 3 things on a desk, because more do not fit beside a computer | Chosen |
| D-49 | Accounts and desks that exist now are kept when this is installed | Chosen |
