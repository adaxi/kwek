# 005: Plan

- **Status:** Built. Follows the choices of the plan of [001](../001-mvp-space/plan.md)

## What there is to choose

`packages/shared/src/objects.ts` has the names and groups of all objects, and the rules: `canDecorate` says where a decoration can stand, and `toDeskSetup` what can be on a desk. The page uses them to show what is possible, and the server to check it (FR-116). The map has a layer with the doorways.

## On the server

- Two tables are added: `decorations`, one for each tile at most, and `desk_setups`, one for each person. A database without them gets them when Kwek starts and keeps everything it has (D-49). An older backup can still be restored.
- A decoration whose account is deleted stays, without a name. What someone has on their desk belongs to the person, so it moves along with them (FR-109).
- Everything goes over the connection that is there already. After a change, everyone gets the list of all decorations, or the desks with what is on them. Changes are rare and the list is short, so this is simpler than sending only the difference.

## Drawings

`tools/art/objects.py` draws everything. A computer has 8 drawings: from the front, the back and both sides, on and off. The page puts them on an empty desk together with the things, on the map and in the preview. Someone who never changed their desk keeps the desk as it is on the map.

## In the browser

- `ui/decorator.ts` is the tray for decorating. It knows what was chosen; the map shows it and reports clicks and taps. A mouse shows the object where it points and a click puts it down. With a finger, a tap shows it there and **Put it here** puts it down. This button also works without a mouse, because a free place beside the person is proposed.
- While the tray is open, the map moves up, so that people see the place around them.
- `app/desk-setup.ts` is the page for the own desk, `app/admin-objects.ts` the list for administrators.

## Cost

With 200 decorations, a page where nothing moves still draws nothing, and walking around took as much processor time as without them: 1.12 to 1.13 cores against 1.14 to 1.15, on a machine without a graphics card (AC-73).
