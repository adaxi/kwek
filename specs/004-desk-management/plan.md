# 004: Plan

- **Status:** Built. Follows the choices of the plan of [001](../001-mvp-space/plan.md)

## One action for every change

Assigning, moving, swapping and releasing are the same request, `PATCH /api/admin/desks`, with one line for each desk that changes: the desk, who has it as far as the administrator knows, and who gets it.

- The server makes all changes in one database transaction, or none. So a swap never leaves a desk free in between (AC-62).
- If someone else has a desk than a line says, or a person has a desk that no line mentions, the server refuses with `desk-changed` (FR-99, AC-64).
- An assigned desk is an ordinary claim in the table that was already there, so the database stays the same.

This replaces the older request that could only release a desk.

## Telling people

The world sends the new owners to everyone, as after a claim, and `desk-assigned` to the people whose desk changed. Blocks of the previous owner end (AC-65), as when they had given up the desk.

## In the browser

`app/admin-desks.ts` has one dialog for every place where an administrator can start: the list of desks, a person, and the desk they stand in. `planDesk` works out which lines to send and what to say about them, so what the administrator reads is what happens.
