# Development

Use Node.js 26, the same version as in the Docker images. Version 22.18 is the oldest that works.

| Command | Does |
| --- | --- |
| `npm ci` | Installs everything |
| `npm test` | Linting, type checks, unit tests and build |
| `npx playwright install chromium`, then `npm run e2e` | Real browsers in their own office. It needs the LiveKit of a running stack with `compose.local.yaml` and a `TEST_PAGE_KEY` in `.env` |
| `npm run bots -- --near "Your name"` | Adds 9 people who send video to you on the [test page](deployment.md#media-test-page) |
| `npm run measure` | Processor and memory use with 9 videos (Linux) |
| `python3 tools/art/build.py` | Draws the map and all pictures again (needs Pillow) |

The bots and the measurement read `TEST_PAGE_KEY` from the environment: `set -a; . ./.env; set +a`.

To work on the client, keep the local stack running and use `npm run dev:client`. For changes to the server, run `docker compose up -d --build app`. To go back to the published image, run `docker compose pull app` and `docker compose up -d app`.

## How it is built

The code is TypeScript, in three packages: `packages/client` for the browser, `packages/server` for accounts and the office itself, and `packages/shared` for the rules that both follow. The [technical plan](../specs/001-mvp-space/plan.md) explains the design.

## Workflow

1. **Specify.** Each feature gets `specs/NNN-name/spec.md`: behaviour and acceptance criteria, no technology.
2. **Approve.** Open questions are resolved and the status becomes `Approved`.
3. **Plan.** `plan.md` holds the design and `tasks.md` the ordered work. Every requirement maps to a task.
4. **Build.** Tests come from the acceptance criteria and name the requirement they cover, such as `FR-12`.
5. **Change.** When behaviour needs to change, the spec changes first, in the same commit as the code.

Every feature follows the rules in the [constitution](constitution.md).

## Specifications

| Specification | About |
| --- | --- |
| [001](../specs/001-mvp-space/spec.md) | The first version, with its [plan](../specs/001-mvp-space/plan.md) and [tasks](../specs/001-mvp-space/tasks.md) |
| [002](../specs/002-office-life/spec.md) | Sitting, dancing, emojis, being unavailable, day and night, and the larger office |
| [003](../specs/003-avatars/spec.md) | Making your own avatar, and the unusual ones |
| [004](../specs/004-desk-management/spec.md) | Finding a desk, and administrators who decide who sits where |
| [005](../specs/005-objects/spec.md) | Decorations in the office, and the things on your desk |
| [006](../specs/006-people/spec.md) | The list of people, and going to someone at once |
| [007](../specs/007-shortcuts/spec.md) | How people find the keyboard shortcuts |
| [008](../specs/008-attention/spec.md) | Getting the attention of someone who is not looking at Kwek |
