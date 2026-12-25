# 003: Plan

- **Status:** Built. Follows the choices of the plans of [001](../001-mvp-space/plan.md) and [002](../002-office-life/plan.md)

## An avatar is a number

`packages/shared/src/look.ts` turns every choice into one whole number and back. The account already had a number for its avatar, so the database, the messages between the server and the browsers, and existing accounts stay the same (FR-87).

| Number | Means |
| --- | --- |
| 0 to 7 | The 8 avatars from before |
| 100 to 999 | Unusual avatars, with room for 8 colours each |
| From 1000 | A person: each choice is a digit, in a number system where every digit has its own base |

The server refuses a number that is no avatar (AC-55). A browser that gets one from a newer server draws the first ready-made person.

New unusual avatars can be added at the end of their list. Adding a head, body, trousers or colour changes the meaning of the numbers from 1000, so that needs a new range.

## Drawing

There are far too many combinations for a picture file. The browser draws them itself with small rectangles, pixel by pixel, in `packages/client/src/avatars`:

- `picture.ts`: a picture of 24 × 32 pixels, with the dark line around it.
- `figure.ts`: the poses, which everyone shares: standing, walking, sitting and dancing, seen from the front, the back and the side. To the right is the mirror image of to the left.
- `person.ts` and `unusual.ts`: what differs, such as hair, clothes, ears and tails. The ghost has its own drawing, because it has no legs.
- `sheet.ts`: the 18 pictures of one avatar next to each other.

The map makes these 18 pictures once, when someone with that avatar comes in, and forgets them when nobody has it any more. After that, drawing costs as much as with a picture file (AC-57).

The editor (`app/avatar-editor.ts`) uses the same code, so its cards show exactly what the office shows. It consists of radio buttons, so it works with the keyboard and with screen readers.

`tools/art/avatars.py` still draws the 8 first avatars, only for the pictures of the office that people see before they sign in.

## Measured

28 avatars dancing around one viewer, in Chrome with drawing in software: the page used 0.82 and 0.86 of a processor core with equal avatars, and 0.86 and 0.86 with different ones. The difference is as large as the difference between two equal measurements.
