# Contributing

Everything in here is for someone changing the package. If you are *using* it, none of this
matters to you: read [README.md](README.md), [docs/EXAMPLES.md](docs/EXAMPLES.md),
[docs/API.md](docs/API.md) and the guides instead.

## Getting set up

```bash
npm install
npm test           # about two seconds
npm run type-check
```

There are **no runtime dependencies** and that is a published property, not an accident. If a
change needs one, it needs a decision first.

## The gates, and what each is for

| command | costs | proves |
| --- | --- | --- |
| `npm test` | ~2s | the pure layers, both backends against recording doubles, and every code block in the documents |
| `npm run type-check` | seconds | the types |
| `npm run gate:pack` | seconds | the built package installs and plain node can import it |
| `npm run gate:browser` | minutes | five gates in a real browser: the corpus on both backends, small frames both have to draw alike, the trace contract, a live surface |
| `npm run gate:card` | a desktop session and a graphics card | the only gate that reads real hardware: the corpus, then the small frames both backends have to draw alike |

Run `gate:browser`'s gates **one at a time** if you run them by hand. Several at once starve
each other under the software renderer and time out, which looks like a failure and is not
one.

## What the documents are held to

Two gates in the node suite, because a wrong document is worse than a missing one. A reader
copies it and blames the library.

**`tests/docs-code.test.ts` compiles every fenced JavaScript or TypeScript block that imports
the package entry.** It compiles them and does not run them. What goes wrong in a document is
that it names something which is not there, and a type-check catches exactly that. Two
conventions keep the blocks readable: a block may use `canvas` and `frame` without declaring
them, and a block whose first line is `// continues the block above` is checked with the
previous block of that document in front of it. Neither convention can hide a wrong argument
list or an invented property, which is the defect this gate exists for.

**`tests/api-signatures.test.ts` prints every run-time export's signature from the compiler
and matches it against `docs/API.md`.** A rename, an added argument, a widened return type or a
new undocumented export fails the gate instead of sitting in the reference as a lie. Nobody
writes those signatures by hand. They are pasted from what the checker prints.

Neither gate reads prose. A sentence about what a name is *for* is still only as good as
whoever wrote it.

`npm run example <name>` opens one of the pages in `examples/` in a browser. The examples are
not a gate, since nothing in them asserts a pixel. They are the only place the *whole* stack
runs the way a consumer runs it, so a change that breaks one has broken something no gate asked
about. [docs/DEVICES.md](docs/DEVICES.md) is the hardware log: one dated row per machine, taken
with `npm run device-report`, and the place a claim about a graphics card has to come from.

## What the cheap gates cannot see

This section is the one to read twice. It is where mistakes survive.

**Every headless browser launch reaches SwiftShader, the software renderer, whatever the flags
say.** So a pixel count from `gate:browser` belongs to a software renderer. It is a real result
about the translation and the draw path. It is not a result about a graphics card. `gate:card`
needs a visible window on a real display, plus `--enable-features=Vulkan` **and**
`--ozone-platform=x11` together. Without the second, the window renders as a flickering
transparent tile. Do not reach for `--use-angle=vulkan`: it moves the whole browser onto Vulkan
and produces that same tile.

**A test suite rewritten alongside the code it checks cannot catch a mistake in that code.**
When a change rewrites resolution logic and its tests move with it, the only independent
reading left is the browser batch's trace agreement. A node suite in the hundreds can go green
over its own rewritten snapshots while a defect walks straight through.

**No gate builds a surface on a real graphics card.** `gates/surface.mjs` drives
`createSurface` on both backends and runs headless, so its WebGPU arm is the software
renderer's. `gates/card.mjs` is the only gate that touches real hardware, and it builds the two
backends directly instead of going through `createFrameRenderer`. So nothing asserts the path a
consumer actually takes, which is `createSurface` with a WebGPU device from a real adapter. A
page can fail to get a device on real hardware while every gate here is green.

**A gate that reports a failure as a skip is worse than no gate.** One did that once. The
corpus gate treated a broken frame build as a capability refusal, went green, and let a defect
through. If you add a gate, make sure it can fail for the thing it exists to check.

## Two rules about numbers

**Never quote a number a gate did not produce.** Not an estimate, not a remembered figure, not a
number from another machine. If a claim needs a measurement, take it or say you did not.

**Name what a gate could not see.** A green gate over a picture that cannot move by construction
proves less than it looks like. One honest line, in the commit message.

## What a release owes a card

**A release commit says what `gate:card` read at the tree being tagged, or says that no card read
it.** One of those two lines is in the message, naming the adapter and the PASS/FAIL where there is
a reading, and naming what is left unread where there is not. Added on 2026-09-19, after `0.6.1`
shipped without a card reading and a run taken by hand afterwards found nothing had moved — the
release was honest about the gap and the gap was still open, because nothing asked.

**The rule is not "a release needs a card reading", and that is deliberate.** `gate:card` needs a
desktop session, a real display and a graphics card. The release runs in CI from a tag, and CI has
none of those by construction, so a rule demanding a reading per release is a rule the release
process cannot keep — and a rule that cannot be kept is broken in silence, which is worse than the
gap it was written for. What *can* be kept is that the omission is stated rather than absent, which
turns an unread release from something nobody noticed into something someone decided.

**Where `git diff <last tag>..HEAD` touches `host/` or `gpu/`, a reading is wanted and a sentence is
the fallback.** That is the code a card is the only honest reader of: every other gate in this
repository draws under the software renderer. A release changing the path to a device and carrying
no card reading is a decision, and it is written down as one.

**What would change the answer**, and what reverses this: a `gate:card` that could run unattended
would make the sentence-fallback unnecessary, and the rule would become the stricter one. Nothing
here is enforced by a gate — no gate can read a commit message — so this section is a habit written
down, and deleting it costs nothing but the habit.

## How work is tracked

**In [`docs/ROADMAP.md`](docs/ROADMAP.md) and in commit messages.** The roadmap is the queue: it
says what is available to work on, what is blocked, and what is only an idea, and an item that has
landed carries its reading there under a `Landed on` heading. Every landed change carries the
measurement it earned in its commit message, so `git log` is the record of what was done and what
it cost — `git log --grep '^item 27'` still finds what item 27 landed.

This file said "there is no queue in this repository" until 2026-09-11, and that was true when it
was written: the queue, the register, the direction document and the session handover were all
deleted at 0.3.0 when the 107 items they tracked were emptied. A queue exists again, restarted on
2026-08-27 when the package took on the layer above the renderer, and the edit that restarted it did
not reach this file. `CLAUDE.md` has said so since that day.

If you want the reasoning behind a design, read the doc comments. This codebase writes *why*
at the point of the decision, not in a document beside it.

## Design rules that are not negotiable

- **No backend grows a method the other has to throw from.** Capabilities are data. A graph
  declares what it needs, a device reports what it has, and `refusal` names the gap before a
  driver is reached.
- **`graph/` imports nothing.** That is what keeps a frame graph serialisable, comparable, and
  answerable on a machine with no graphics card. `tests/import-graph.test.ts` enforces it.
- **Every entry point is declared.** Everything public leaves through a door named in
  `package.json`'s `exports`, and `index.ts` is the first door. Nothing reaches around the list: an
  undeclared subpath does not resolve. A second door is declared only where
  `tests/import-graph.test.ts` holds its closure to a module that imports nothing, and every name
  behind it is still exported by `index.ts`.
- **Zero runtime dependencies.**
- **A capability in the layer above the renderer is admitted only where it produces a frame graph.**
  `cost(graph, size)` and `refusal(graph, device)` each take a `FrameGraph` and nothing else, so a
  capability that comes out the other side as a graph can be priced and can be refused by name before
  a driver is reached, and one that does not cannot. That is this package's distinguishing claim and
  the bound is drawn to keep it true: **a capability the diagnostics cannot say anything about
  weakens the claim rather than extending it.** Chosen on 2026-09-12, and `docs/ROADMAP.md` carries
  the two candidates that lost and why neither was checkable.

  **What it admits, worked.** `sceneView` is a scene and its cameras, and it ends at
  `sceneView(arena, options).graph(world, views)`, which returns a `FrameGraph`. Everything a
  diagnostic promises therefore holds over a scene for free: the frame it describes can be costed
  without a card, refused by name on a device that lacks what it needs, and compared as JSON. A light
  as scene data would be admitted on the same ground, since a light that folds into a graph's
  uniforms is still a graph at the end of it.

  **What it refuses, worked.** A device-agnostic reading of pointer, key and touch state per frame
  produces no graph. `cost` has nothing to price, `refusal` has nothing to name, and a page that
  installed it would hold the one part of this package about which the package can say nothing true.
  It is refused for that and not for being small.

  **The three roles, because the bound governs one of them.** The tiers already on the door fill
  three roles and only the first is open. **Producers** — `toy/`, `declare/`, `scene/` — turn
  something into a graph, and that is where a new capability is admitted. **The vocabulary** —
  `graph/`, and `scene/maths.ts` under it — is what a graph is written out of, and it grows when a
  producer needs a word it does not have. **The edge** — `host/` — carries a graph to a device and
  reads what the device is, `probe` producing the `DeviceCapabilities` that is `refusal`'s other
  argument. **The edge is occupied and adding capability does not go there**, which is the answer to
  the argument that an input abstraction is an edge like `createSurface` and so is admitted by
  precedent. It is not: `createSurface` carries a graph and an input reading carries nothing.

## Commits

Say what landed and carry the measurement it earned. If a gate could not see something, say so
in the message and not only in a file.
