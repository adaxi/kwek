# 003: Avatars

- **Status:** Approved on 2026-12-24. Choices that the request left open are marked in [Decisions](#decisions)
- **Builds on:** [001: MVP space](../001-mvp-space/spec.md) and [002: Office life](../002-office-life/spec.md). Requirement numbers continue from there

## Goal

People recognise each other from afar, because everyone can make an avatar that looks like them, or one that looks like nobody.

## User stories

- **US-18** I make an avatar that looks like me: my hair, my skin colour, my clothes.
- **US-19** I am in a hurry and pick a ready-made avatar.
- **US-20** I walk around as a panda, a ghost or an alien.

## Preview

![People, their parts and the unusual avatars](avatars.png)

The drawings show the direction. Small details can still change when they are drawn from all sides.

## Requirements

### Choosing

- **FR-72** A person chooses between **Person** and **Unusual**. This replaces the 8 fixed avatars of FR-2. The choice is on the screen where someone joins for the first time, and later in *Your profile*.
- **FR-73** There are 12 ready-made people. Each can be used as it is or as a start for changes.
- **FR-74** A large example shows the avatar as it is now. It changes at once with every choice, and can be turned to see all four sides. Nothing changes for others until the person saves.
- **FR-75** *Surprise me* puts together a random person, or picks a random unusual avatar.
- **FR-76** Every choice shows a whole avatar, on a phone too, and can be made with the keyboard. Colours have a name for screen readers.

![The editor](editor.png)

### A person of your own

- **FR-77** **Head:** 16 styles: short, side part, very short, bald, curls, afro, bob, long, bun, ponytail, braids, mohawk, headscarf, turban, cap and woolly hat. There are 8 skin colours and 10 hair colours. Headwear has the 12 colours of clothes. A beard, and glasses or sunglasses, can be added to every head.
- **FR-78** **Body:** 8 styles: T-shirt, sweater, stripes, hoodie, shirt and tie, jacket, cardigan and dungarees, each in 12 colours.
- **FR-79** **Trousers:** 5 styles: trousers, turn-ups, shorts, skirt and long skirt, each in 12 colours.
- **FR-80** All parts can be combined freely.

### Unusual avatars

- **FR-81** There are 12: ghost, alien, robot, panda, cat, dog, fox, rabbit, frog, penguin, unicorn and dinosaur. Each comes in 2 to 4 colours.
- **FR-82** An unusual avatar is complete. It has no separate head, body and trousers to choose.
- **FR-83** The ghost floats instead of walking.

### In the office

- **FR-84** Every avatar walks, runs, sits and dances, and is drawn from all four sides. All have the same size, speed and place on a seat, so none has an advantage.
- **FR-85** When someone saves another avatar, everyone in the office sees it within a second, without reloading.
- **FR-86** Two people can have the same avatar. The name above it tells them apart.
- **FR-87** Accounts stay as they are. Someone who chose one of the 8 avatars before keeps one that looks the same or nearly the same.

## Acceptance scenarios

- **AC-50** (FR-76) On a computer and on a phone, every choice shows exactly one whole avatar.
- **AC-51** (FR-74, FR-77 to FR-80) A chooses curls, a hoodie and shorts, each with another colour. The example shows them at once. A saves, and B sees the same avatar.
- **AC-52** (FR-81, FR-85) A becomes a panda while B is watching. B sees the panda within a second. A signs in on another device and is still a panda.
- **AC-53** (FR-84) Each of the 12 unusual avatars walks in four directions, sits on a chair and dances.
- **AC-54** (FR-75) *Surprise me* gives another avatar. Closing without saving keeps the old one.
- **AC-55** (FR-72) A modified client that sends an avatar that does not exist is refused, and others see nothing strange.
- **AC-56** (FR-87) Someone with an account from before signs in with the same password and still has an avatar and their desk.
- **AC-57** (NFR-10) With 30 different avatars in the office, the browser uses no more processor time than with 30 equal ones, apart from the moment when they appear.

## Out of scope

Your own pictures, clothes for unusual avatars, pets that follow you, hats for special days, separate dances for each animal, and avatars that must be earned.

## Decisions

| # | Decision | Asked or chosen |
| --- | --- | --- |
| D-32 | A larger selection, choosing head, body and trousers, and unusual avatars such as ghosts, aliens, a panda and a cat | Asked |
| D-33 | Which 12 unusual avatars there are, and their colours | Chosen |
| D-34 | Unusual avatars are complete characters and wear no clothes, so that each stays easy to recognise | Chosen |
| D-35 | A beard and glasses are extras for every head | Chosen |
| D-36 | Every style and colour is open to everyone, without a choice of gender | Chosen |
| D-37 | Accounts are kept, because this needs no change to how they are stored | Chosen |
