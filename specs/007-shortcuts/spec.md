# 007: Finding the keyboard shortcuts

- **Status:** Built. Small enough to need no separate plan and tasks
- **Builds on:** the keys of [001](../001-mvp-space/spec.md), [002](../002-office-life/spec.md) and [006](../006-people/spec.md)

![The overview](shortcuts.png)

## Requirements

- **FR-124** The key **?** opens an overview of every key and what it does. **Keyboard shortcuts** in the **Menu** opens the same one, and shows the key.
- **FR-125** The item in the menu is absent on devices with only a touch screen.
- **FR-126** Buttons whose action has a key name it when the mouse is on them, as they did already.

## Acceptance scenarios

- **AC-78** (FR-124) A presses **?** in the office and sees the overview. **Esc** closes it. While A types in a field, **?** is only a character.
- **AC-79** (FR-124, FR-125) A opens it from the menu on a computer. On a phone the menu does not have it.

## Out of scope

Changing the keys.

## Tasks

- [x] **T-60** The overview, the key and the item in the menu.
- [x] **T-61** Install it on the team's computer.
