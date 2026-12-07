# @altpsyche/engine

A renderer for the browser and the engine above it, published as one npm package from one
import path. **The goal governs every judgement call: this is a world class package for people
doing graphics in a browser, and it is not shaped around the one website that consumes it.**
Where an argument for a design amounts to "the website needs it", throw the argument out and
look for a reason that stands on the package's own merits.

## The documents

| document | owns |
| --- | --- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | the stack as built: the door, **the layer map**, the three lifetimes, handles, the capability model |
| [docs/API.md](docs/API.md) | every name the door exports, grouped by what a reader is doing |
| [docs/GUIDE-backends.md](docs/GUIDE-backends.md) | the consumer guide to choosing a backend, and **the capability table**: each capability, what each backend answers, and why |
| [docs/GUIDE-frame-graph.md](docs/GUIDE-frame-graph.md) | the consumer guide to writing a frame, by hand or with `declaredFrame` |
| [docs/DEVICES.md](docs/DEVICES.md) | hardware readings, one row per machine per day |
| [CONTRIBUTING.md](CONTRIBUTING.md) | the gates, what each cannot see, and the rules that are not negotiable |
| [docs/ROADMAP.md](docs/ROADMAP.md) | what is available to work on, what is blocked, and what is only an idea |

**The queue, the register, the direction document and the session handover were deleted at
0.3.0**, when the queue they tracked was emptied — 107 items, every one landed, superseded by an
item that landed, or a standing obligation that cannot close. `git log` is the record now: a
landed change carries its measurement in its commit message, and `git log --grep '^item 27'`
still finds what item 27 landed. `git show` recovers any of the four deleted files from history.

**A queue exists again and it is [docs/ROADMAP.md](docs/ROADMAP.md)**, restarted on 2026-08-27
when the package took on the layer above the renderer. It says what is available, what is blocked
and what is only an idea. `git log` stays the record of what landed. What has not changed is the
standard a change is held to, which is the rest of this file.

## What a number may claim

**Never quote a number a gate did not produce.** Not an estimate, not a remembered figure, not a
number from another machine. If a claim needs a measurement, take it or say you did not.

**Name what a gate could not see.** A green gate over a picture that cannot move by construction,
or a count the recorder does not take, proves less than it appears to. One honest line is enough,
and it belongs in the commit message.

## The gates, and what each costs

| command | cost | when |
| --- | --- | --- |
| `npm test` | about 2 seconds | every step, always |
| `npm run type-check` | seconds | every step, always |
| `npm run gate:pack` | seconds | any step touching `package.json`, `index.ts` or the export surface |
| `npm run gate:browser` | minutes, four gates, needs Playwright's pinned browser | **once over a batch**, not per step |
| `npm run gate:card` | needs a desktop session and a real graphics card | **never in an unattended run.** Every headless launch reaches the software renderer whatever the flags say, and the gate's own header says so |

**Run the browser gates one at a time.** Several at once starve each other under the software
renderer and time out, which reads as a red gate and is not one.

## How work is chosen

**`Done when` is still the only definition of done**, whatever tracks it: if a change cannot be
checked by someone who did not make it, it is not finished.

**One change, one commit**, carrying the measurement it earned.

## Where a decision goes

**Into the code, at the point of the decision.** This codebase writes *why* in the doc comment
above the thing decided, which is why its comments are long and why they survive a file move. A
design decision that only exists in a document beside the code is one the next reader will not
find.

A call worth recording carries three things: what was decided, **how to reverse it**, and what
would change the answer. That belongs in the commit message.

## Commits

- The message says what landed and carries the measurement it earned.
- **Do not push, tag, or publish without Siva saying so in the session.** Committing is a session's
  to do; anything the outside world can see is not. That covers `git push`, a tag reaching the
  remote, and a release — and it covers moving a tag that is already out there, which is a delete
  and a re-push wearing one word.
- **A published version cannot be withdrawn**, so the asking is not a formality. npm's unpublish
  window is narrow and closes; a wrong version is fixed by publishing another one, and a declared
  entry point is a promise for as long as the package exists.
- **The release runs in CI and not from a session's terminal.** `.github/workflows/publish.yml`
  builds and publishes with provenance from the tag, using the job's own identity token, so there is
  no npm token anywhere and every published version carries an attestation naming the commit it was
  built from. A local `npm publish` would break that chain even where it succeeded. `gh workflow run
  publish.yml --ref <tag>` is the whole of it once Siva has said to go.
- One item per commit, except where an item's own text says it goes alone.
- **A release commit says what `gate:card` read at the tree being tagged, or says that no card read
  it.** `0.6.1` shipped without a reading and said so, which was honest and left the released tree
  unread; the run taken by hand afterwards is the 2026-09-19 row in [docs/DEVICES.md](docs/DEVICES.md).
  The rule is not that a release needs a card — CI has no display and no card, so that rule could not
  be kept — it is that the omission is stated. [CONTRIBUTING.md](CONTRIBUTING.md) carries the
  reasoning under what a release owes a card.

## Standing refusals

- No runtime dependency is added to this package without a deliberate decision. Zero runtime
  dependencies is a published property.
- **A capability in the layer above the renderer is admitted only where it produces a frame graph**,
  because `cost` and `refusal` each take one and nothing else, so a capability that is not a graph at
  the end of it is one this package can say nothing true about. The rule, what it admits, what it
  refuses and a worked example of each are in [CONTRIBUTING.md](CONTRIBUTING.md) under the rules that
  are not negotiable.
- **This package never imports `@altpsyche/maths`.** That package depends on this one, behind a
  dynamic import in its GPU painter, so a second import in this direction is a cycle. The case that
  looks like it needs one is a shader declaring a camera, and the answer there is that whatever holds
  both packages reads the camera from here and hands it to a figure as data.
- **No export moves out from behind a door this package declares.** `package.json`'s `exports` is
  the list of doors and `index.ts` is the first of them, so the shape of what is public is decided in
  the manifest and in the door files rather than by which file a caller happened to find. An
  undeclared subpath is not a door and never becomes one: `exports` refuses it outright, which is
  what makes a declared entry a decided surface instead of a matter of style. Two conditions hold
  the line. **Every name behind a second door is still exported by the first**, so adding a door
  changes no consumer's import line and removes nothing from `index.ts`. And **a second door is
  declared only where `tests/import-graph.test.ts` can hold its closure to a module that imports
  nothing** — that bound is what stops a declared entry becoming a way to publish the tree one file
  at a time, and it is the reason a door arrives on a measurement rather than on an argument.
- No backend grows a method the other has to throw from. Capability lives in the data.
