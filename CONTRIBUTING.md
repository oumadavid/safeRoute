# Contributing

How a change gets into SafeRoute. Who builds which sprint is in [docs/sprint-implementation.md](docs/sprint-implementation.md). Local setup is in [docs/development.md](docs/development.md).

`main` is the line that deploys. Work lands through a pull request from a branch.

## Branches

Name the branch with a prefix and a short description:

| Prefix | Use |
| --- | --- |
| `feat/` | A new behaviour |
| `fix/` | A broken behaviour |
| `perf/` | A speed or load change |
| `docs/` | Documentation only |
| `test/` | Tests only |

Example: `feat/whatsapp-webhook`.

Keep one reviewable piece on a branch. A sprint can be several pull requests. The sprint file stays "not started" until that sprint's "done when" section is true.

## Commits

One sentence, imperative, with a prefix:

```
feat(whatsapp): receive a signed sandbox webhook
fix(checkin): send the expiry SMS once
docs: assign who builds each roadmap sprint
```

Use `feat`, `fix`, `perf`, `docs`, `test`, or `chore`. Add a scope when the area is not obvious from the rest of the sentence.

## Pull requests

Say what changed and how you checked it. Link the sprint file when the change belongs to one.

Someone other than the author reviews the pull request before it merges. David reviews changes to the webhook, the message log, outbound send, authentication, or the check-in watcher.

## Protected `main`

GitHub enforces these rules on `main` (ruleset "Protect main"):

- No direct pushes. Every change lands through a pull request.
- One approving review from someone other than the person who pushed last. A new push dismisses earlier approvals.
- All review conversations resolved before merging.
- The **Backend checks** CI job passes (`.github/workflows/ci.yml`): it loads every backend module and runs the WhatsApp webhook checks. The **Backend tests** job (`npm test`) also runs on every pull request; it is not a required check yet.
- No force pushes and no deleting `main`, for anyone.

The repository admin can merge their own pull request without an approval, for urgent fixes or when no reviewer is available. That bypass works only through a pull request; it never allows a direct or force push. Use it sparingly and say why in the pull request.

Merged branches are deleted automatically. A deleted branch can be restored from its pull request page.

## Owners

| Area | Who |
| --- | --- |
| Webhook, message log, outbound send, data rules, check-in watcher, payment records | David |
| Chat flow and the web screen that shows the same state | Ken |
| Screens and the exact words a person sees | Vanessa |
| Tests, uploads, payment screens, native shell | Lydia |

Vanessa's agreed wording is the text that ships. Code does not paraphrase it.

Ken and Lydia call the one outbound service. They do not add a second WhatsApp client.

## What a change includes

- Update the matching page in `docs/` in the same change when behaviour changes.
- Run `npm run lint` in `frontend/` when the pull request touches the web app.
- A safety-path change includes a test in `backend/test/` (`npm test`, see [docs/development.md](docs/development.md)). Where a path has no tests yet, the pull request says what was run by hand.
- Leave `.env`, API keys, database URLs, VAPID private keys, and Meta tokens out of git. `backend/.env` and `frontend/.env` are already ignored.
- Leave local PDF exports and files in `backend/uploads` untracked.

## Channel boundaries

These hold for every sprint, including Sprint 1:

- WhatsApp uses the official Meta Cloud API. SMS stays on Africa's Talking for numbers that have not opted in.
- The inbound webhook verifies the provider signature and rejects unsigned requests.
- A retried provider event does not apply twice.
- The map, route drawing, and the admin dashboard stay in the web app. Chat sends a summary and a link.
- Unofficial WhatsApp libraries, WhatsApp Web automation, and a personal WhatsApp account used as the bot stay out of the repo.
- Route safety stays the current rules engine. These sprints do not train a model.
