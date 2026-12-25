# 004: Desk management

- **Status:** Approved on 2026-12-25. Choices that the request left open are marked in [Decisions](#decisions)
- **Builds on:** [001: MVP space](../001-mvp-space/spec.md#claimable-areas). Requirement numbers continue from [003](../003-avatars/spec.md)

## Goal

Everyone finds a desk without help, and administrators can decide who sits where.

## What is there already

- Someone without a desk can claim a free one and give it up again. A person has at most one desk (FR-28, FR-31).
- An administrator can release a desk: while standing in it, or at the person in **Menu**, **Administration** (FR-31).

## User stories

- **US-21** I am new. I find a free desk, claim it, and give it up when I want another one.
- **US-22** I am an administrator. I see at once which desks are taken and by whom.
- **US-23** I am an administrator. A new colleague starts on Monday, and I give them a desk beside their team before they come in.

## Requirements

### Finding and claiming a desk

- **FR-88** The **Desk** button is always in the bar. Someone without a desk sees there how many are free, and a button that makes their avatar walk to the nearest one. Someone with a desk can walk to it from there, or give it up.
- **FR-89** While someone without a desk stands in a free one, the card at the top of the screen says so and has a button to claim it.

### Administrators

- **FR-90** **Administration** has a list of all desks in their 4 groups, with the owner of each or that it is free. It also shows how many are taken.
- **FR-91** An administrator can assign a desk to any person with an active account, including themselves and people who are not in the office now.
- **FR-92** The rule of one desk for each person stays. Assigning a desk to someone who already has one moves them: their old desk becomes free.
- **FR-93** A desk of someone else can be assigned too. The previous owner then has no desk. Two people can also swap their desks in one step.
- **FR-94** Before an administrator takes a desk from someone, the page says what changes for whom, and asks to confirm.
- **FR-95** An administrator can release a desk, so that anyone can claim it.
- **FR-96** The same is possible at the person in the list of people, and while standing in a desk.
- **FR-97** Everyone sees the new name on the desk at once. Someone in the office whose desk changed gets a message. It says which desk they have now, or that they have none.
- **FR-98** Everyone can still claim a free desk and give up their own, also one that was assigned.
- **FR-99** If a desk changed after the administrator opened the list, nothing is changed, and the list shows how it is now.

![Sketch of the list](desks.png)

## Acceptance scenarios

- **AC-58** (FR-88, FR-89) On a phone, A has no desk, walks to a free one with the button, claims it and gives it up.
- **AC-59** (FR-91, FR-97) An administrator assigns Desk 11 to B, who is not in the office. Everyone sees the name of B on it. B comes in and has the desk.
- **AC-60** (FR-92) B has Desk 3 and gets Desk 11. Desk 3 is free, and someone else can claim it.
- **AC-61** (FR-93, FR-94) An administrator gives the desk of A to B. The page asks to confirm and names both. After that A has no desk and gets a message.
- **AC-62** (FR-93) A and B swap desks. At no moment can someone else claim one of them.
- **AC-63** (FR-91) Someone who is not an administrator is refused, even when calling the server directly. An administrator cannot assign a meeting room, or a desk to a disabled account.
- **AC-64** (FR-99) Two administrators have the list open. One assigns Desk 11 to A, then the other assigns it to B. The second is told that the desk changed, and A keeps it.
- **AC-65** (FR-30, FR-93) A had removed C from their desk for 10 minutes. The desk goes to B, and C can enter it.

## Out of scope

Reserving a desk for a part of the week, desks for a team, locking desks so that people cannot change them, a history of who sat where, and clicking desks on a map to assign them.

## Decisions

| # | Decision | Asked or chosen |
| --- | --- | --- |
| D-38 | People claim one desk and can give it up. Administrators manage who has which desk | Asked |
| D-39 | An assigned desk is an ordinary claim: its owner can give it up and choose another (FR-98) | Chosen |
| D-40 | Giving a desk to someone who has one moves them, instead of refusing | Chosen |
| D-41 | Someone who is not in the office gets no message later. They see their name on the desk, and **My desk** in the bar | Chosen |
| D-42 | A list by group instead of a map, because it also works on a phone and with a screen reader | Chosen |
