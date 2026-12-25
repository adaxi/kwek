# Constitution

Rules that apply to every feature. Changing one is a deliberate decision, recorded in the commit that changes it.

1. **No recurring cost.** Only free, self-hosted software and freely licensed assets. No paid service and no free tier that can start billing. The existing server and its domain are outside this rule.
2. **Spec first.** No behaviour ships without a requirement in an approved spec. Every requirement has a stable ID and an acceptance check.
3. **Simple to run.** One `docker compose up -d` on one host starts everything. Adding a service needs a written reason.
4. **The server decides.** Position, zone membership and who may talk to whom are computed on the server. Clients only send intentions.
5. **Private means private.** Leaving someone's earshot stops the media itself. It is never just muted or hidden in the interface.
6. **Nothing is recorded.** No audio, video or movement history is stored.
7. **Media is off until the person turns it on.** The interface always shows what is being sent.
8. **Rules are testable without a browser.** Movement, proximity and zone logic are pure functions with unit tests.
