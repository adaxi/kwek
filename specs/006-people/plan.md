# 006: Plan

- **Status:** Built. Follows the choices of the plan of [001](../001-mvp-space/plan.md)

- **The list** needs nothing new from the server, because every page already knows everyone's name, avatar and position. `placeName` in `packages/shared/src/map.ts` turns a position into the name of a place. `ui/people-panel.ts` draws the list only while it is open.
- **Going to someone** is one message, `go-to`, with the id of the person. The server knows where they are now, so it chooses the place: `placeBeside` in `packages/shared/src/movement.ts` searches outwards from the person over tiles that can be walked on, within the same area. The answer is `arrived`, or `refused` with a reason.
- **Moving** uses the same code as being put outside a desk: steps that were on their way are forgotten, and the page takes over the new position as a jump.
- **Microphone and camera** close on the page before it sends `go-to`, so nothing can be heard on arrival. The server then connects them as if they had walked there.
