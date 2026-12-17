# Roadmap

**What is available to work on, what is blocked, and what is nothing but an idea.** One item per
piece of work, each carrying the measurement it will have to quote and a `Done when` a reader who
did not do the work can check.

**Why this file exists again.** It was deleted at 0.3.0 because the queue it tracked had emptied,
107 items with every one landed or superseded, and `git log` was left as the record. That was
correct then and it stopped being correct when the package took on the layer above the renderer,
because a piece of work with no place to be written down is a piece of work that gets forgotten or
done twice. A piece of work is filed where the thing it changes lives, which is the rule the
consuming site recorded as its D118 and which put this file here in the first place.

**What is open, as of 2026-12-17: nothing.** `0.10.0` carries every item that landed after `0.9.0`, and is tagged
that day for Siva to publish by hand. Items 35, 36, 39 and 40 landed all their steps the same day. Items 25 to 34, 37 and 38 landed the same day. They came out of one day's planning and a
review of the whole tree, which ran no browser and no card. **They are worked in this order, and not by number**,
since an item keeps its number and the review put defects in front of features.

1. **Defects**: landed, as items 28, 29, 30 and 38. They shipped as `0.9.0`, a minor because item 30 adds an option and two
   refusals. **It is tagged and on npm as of 2026-12-17**, published by hand because GitHub starts no job while the
   account has a billing lock. So it carries no provenance attestation, and neither does `0.8.0`.
2. **Making `refusal` true**: item 31, in `0.10.0`. The items after it add refusals to the same place.
   Item 39 belongs here and landed after it.
3. **Features**: items 27, 25 and 26, in `0.10.0`. Item 37 is closed, and what it asked about is not built.
4. **Reach**: items 32, 33 and 34, in `0.10.0`.
5. **Structure**: items 36 and 35, in `0.10.0`. Item 40 is in it as well, four defects that had to go before the tag.

Nothing is tagged until Siva says so.

`0.8.0` is tagged and on npm, so the paragraph below, which waits on the tag of `0.7.1`, is history.

**What was open on 2026-12-08: nothing but the tag.** Item 23's step 2 landed the same day once the pinned browser
could be downloaded, `gate:browser` 4 of 4. **Read before that**: Item 24 has landed all five steps. Item 23 landed steps 1 and 3 and found one defect, the read half of an
`r32float` pair refused on a device without `float32-filterable`, fixed in `0.7.1`. `0.7.1` is prepared and not
tagged: its release commit records `npm test` 1,022 passed and 1 skipped over 87 files and `gate:pack` 17 of 17, and
`gate:browser` was then read 4 of 4 over it; `gate:card` was not read, since no card is reachable from a cloud session. The baseline below is the one taken at `0.7.0`. Item 23
proves that a frame may declare more than one texture pair, and item 24 fixes the design record a consumer is pointed
at, which Siva settled on 2026-12-08. **Both ship together as `0.7.1`, Siva's call of 2026-12-08**: a fix release, since no export
is added or moved. What a consumer sees is a doc comment in the published types and the `r32float` fix. The next
session with the pinned browser runs `gate:browser`, ticks item 23's step 2 with its reading, and tags only when Siva
says so. Since `gpu/` changed after `0.7.0`, a card reading is wanted before the tag, and the release commit says no
card read it. **As of 2026-09-26 the queue was empty.** Item 22, a clock a caller can move, opened and closed that day with `0.7.0`. The queue has emptied three times now — item 20 closed
it on 2026-09-12, the layer bound closed it again the same day, and **item 21 opened it on 2026-09-13
and closed it on 2026-09-14**, all five steps and the card reading its last line wanted. The five
ruled candidates and the four standing ideas further down are still ideas and not items, and picking
one up is Siva's call.

**`0.6.1` landed on 2026-09-14 without passing through this file, and that was the right shape for
it.** A consumer reported a WebGPU readback aborting and it was not this package's defect: measured
with no library in the path, a browser's headless software renderer spends its device at the first
canvas drawable and refuses every `mapAsync` after it, while the same five cases headed on
`nvidia / blackwell` abort on none. What *was* this package's was what a caller met — a bare DOM
abort naming no call, no object and nothing to do about it, out of a door this package chose. Every
other refusal here is a sentence, so both readbacks now raise one. **An item exists to plan work
whose shape is not yet known**, and a one-file refusal with its wording already decided by the rest
of the codebase is not that; what it needed was a measurement, and the measurement is in the commit.

**What this file is not.** It does not track the website that consumes this package, and it does
not track anything about the article series that site publishes. Those live in that repository and
neither one queues work here. **A series wanting a capability is not a reason to build one**, which
is the same rule as the one at the top of `CLAUDE.md`: an argument amounting to "the consumer needs
it" is thrown out and replaced by a reason that stands on the package's own merits.

**Where the package stands, as the baseline any item below is measured against.** The renderer is
built to the whole WebGPU core specification, every capability has a fixture the gates draw, and the
gates are green: 5 of 5 browser gates, **21 of 21 on the recording contract**, **36 of 36 corpus
draws** with 0 failed and 7 WebGL 2 skips, **88 of 88 agreement readings over 44 frames**, **46 of 46
surface checks**, **17 of 17 consumer checks under `gate:pack`**, and **1,546 node tests over 111
files**, **all re-taken on 2026-12-17 at `0.10.0`, with no item open.** `0.9.0` read 27 surface checks
and 1,136 node tests over 92 files, and had no agreement gate. The door carries **74 run-time names**,
one more than `0.9.0`, which is `bufferNamed`.
**The card read this source on 2026-12-17**, one commit before the version was bumped: 40 PASS and 0
FAIL on `nvidia / blackwell` and 88 of 88 agreement readings, with `core-texture` at 51 of 1,440,000
channels and `core-target` at 1, both at worst 1, as `0.8.0` and `0.9.0` read on that card.

**Three of those numbers moved since 2026-09-12 and not one of them is an improvement.** The line
above read 19 on the recording contract, 33 corpus draws and 989 node tests over 84 files. The
contract and the corpus grew by one fixture: `core-multisample-depth` arrived with item 21's step 4
and it draws on both backends, which is one more comparison and two more draws, with the six WebGL 2
skips unchanged. The node count carries item 21's tests and the five that came with `0.6.1`'s named
refusal. **A count here is the size of the gate and not a score**, which is the same sentence this
file has had to write four times before.

**The door's 73 is the one figure here no gate produces**, and it is restated rather than inherited
because the last one that was inherited turned out to be unrepeatable — the removed `index.ts`
reaches 39 files, further down. The method, so the next reader can disagree with the number rather
than with a memory of it: bundle `index.ts` with `esbuild --format=esm`, import the bundle and count
the exported keys that are not `default`. That reads 73 on 2026-09-14, which is what it read on
2026-09-12 by whatever method took it then. **A figure with no recorder still wants one**, and that
is a candidate and not an item.

**Two of those numbers had expired and this is the fourth time that has happened here.** The corpus
read 30 draws with 9 skips and the node count read 954 over 81, both taken on 2026-09-11 with items
17, 18, 19 and 20 still to land. **The three skips that became draws are item 19's, one per step** —
`core-texture` took the list to eight, `core-target`'s grading pass to seven and `core-mips` to six,
each preset drawing its own corners rather than waiting on a baked vertex buffer WebGL 2 had not got.
The total of draws and skips is 39 either way, so this is three presets moving across the line and
not the corpus growing. **A count here is the size of
the gate and not a score**, so three fewer skips is three more comparisons and not an improvement in
anything. The four unchanged numbers are unchanged because those gates did not grow.

**One figure in the old baseline was not re-taken and is therefore removed rather than corrected.**
It said `index.ts` reaches 39 files. No gate produces that number — `tests/import-graph.test.ts`
walks every import edge for four rules but asserts no total — so the only way to restate it is an
ad-hoc count, and an ad-hoc count of a run-time closure gets a different answer depending on whether
it follows type-only edges, which disappear at compile time. A count taken on 2026-09-12 following
run-time edges only read 31. **That is not published here as a correction**, because the method that
produced 39 is not recorded and two methods disagreeing is not one of them being wrong. If the figure
matters it wants a recorder, which is a candidate and not an item.

**Every one of those numbers moved on 2026-09-11 and not one improved by itself.** The corpus went
from sixteen fixtures to **nineteen** — `core-blend` arrived with item 11, `core-count` with item 2
and `core-scissor` with item 16 — which is what took the recording contract from 16 to 19 and the
corpus draws from 24 to 30. The consumer checks went from 13 to 17 when item 1 put the frame
declaration reader on the door, and the node count rose with the tests each item brought. **A count here is the size of the gate and not a score**, and this file has been
caught twice by numbers that expired rather than fell: the recording contract sat at 15 of 15 after
the sixteenth fixture arrived, and item 1's own entry quoted sixteen fixtures and 69 door names
through four steps that were worked against eighteen and 70.

**The one line of this baseline no unattended session can re-take is the card**, and it was re-taken
on 2026-09-12 with Siva present, after every item in this file had landed. **35 PASS and 0 FAIL** on
`nvidia / blackwell` — the adapter reporting 18 features and a 0.3 GiB buffer ceiling, with WebGL 2
in the same browser reporting `ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 5080/PCIe/SSE2, OpenGL
4.5.0)`. **Ten presets are compared across the two backends and every one of them reads 0 of
1,440,000 channels differing at worst 0**, `core-texture` excepted at 40 and worst 1, and the
widened-exemption list is empty. The row is in [DEVICES.md](DEVICES.md).

**That card line was re-taken again on 2026-09-19, at the released `0.6.1` tree and not at this
baseline's.** `0.6.1` was cut without it and said so, which was honest and left the released tree
unread by any card. It is read now: **37 PASS and 0 FAIL** on the same `nvidia / blackwell`, eleven
presets compared across the backends with ten at 0 of 1,440,000 differing and `core-texture` at 40
at worst 1, the widened-exemption list empty. **37 against 2026-09-14's 37 is the gate standing
still, which is what a fix release touching no fixture and no card path should read.** The row, with
the pixel counts and the timings no gate asserts, is in [DEVICES.md](DEVICES.md). What it does not
do is stop the next version being cut unread, and that is answered in
[CONTRIBUTING.md](../CONTRIBUTING.md) under what a release owes a card.

**That 35 is the same reading as the 34 item 20's entry recorded and not a gate that grew**: this
count includes `PASS the adapter is the card`, the header check, and that entry's did not. Nothing
was added to `gates/card.mjs` between them. **The earlier figure of 22 of 22 from 2026-09-11 is the
one that is superseded**, and the gate grew rather than the reading improving — items 16, 19 and 20
put `core-scissor` and the cross-backend scene comparisons on the list the older total did not
include.

**That hardware debt is paid, and this paragraph used to say it was outstanding.** It read that the
card predated every item landed on 2026-09-11 and had not been re-taken, that item 1 was "unmeasured
on hardware rather than measured as harmless", and that three later items wanted one `gate:card` run
which would close all three. **The run happened.** Item 20 took it on 2026-09-12 and it was taken
again the same day for this baseline, both green, with every item in this file landed.

**What that closed, named one at a time rather than as a total.** Item 1's five steps are covered by
a card reading taken after them. Item 14's `loseContext()` removal, argued off the source rather than
off a driver, is covered by the same. **Item 16's scissor is measured on the card**: `core-scissor`
reads 0 of 1,440,000 channels differing at worst 0 across the two backends, where the SwiftShader
reading it landed on was 9 at worst 1 against a tolerance of 8. **Item 15's step 3 is the one a
`gate:card` run could never have closed**, because no browser gate calls `probe()` — it was closed
separately on 2026-09-12 by `npm run device-report` run either side of `774b9ae`, the two readings
byte-for-byte identical over the whole JSON, and item 15's entry below carries it.

**What a green card reading still cannot say.** One machine, one driver, one day. Ten presets
compared across backends is ten, not the corpus, and a preset nothing compares across backends proves
less than it looks like — which is the blind spot that hid item 20's defect for a day.

**`gate:card` still needs a desktop session and a real graphics card**, every headless launch
reaches the software renderer whatever the flags say, and the gate's own header says so. So an
unattended session still re-takes none of it, and the four browser gates above belong to a software
renderer whoever ran them.

---

## The campaign of 2026-09-11, and why ten new items arrive as one plan

**Twelve readings arrived on 2026-09-11, taken against `0.4.0`.** They come from
`@altpsyche/maths`, whose GPU painter is live at its 2.8.0 — its paint/gpu.ts and
figure/gpu-frame.ts build a `FrameGraph` and call `resolve` and `cost` on it, and its manifest
declares this package at `^0.4.0` in its `devDependencies` and in its `peerDependencies`. **Every reading was
re-verified against this tree
before this plan was written**, and three came back different from how they were handed over, which
is recorded at the items rather than quietly fixed.

**A consumer's painter is not the reason any of them is here.** That rule is at the top of
`CLAUDE.md` and this file already states it twice, and it binds hardest where a reading arrives from
a consumer with a picture waiting. What the painter is good for is that it is a real caller holding
this package to its own published contract, so the readings are reproducible rather than imagined.
Each item below is argued on this package's own merits or it is not an item, and the argument is
written at the item rather than inherited from the group.

**The spine, which is what makes this one campaign rather than ten findings.** `resolve` and `cost`
are pure readings a caller has in hand before anything is submitted, and this package's
distinguishing claim is that a frame can be described, costed and refused before a driver sees it.
Three of the twelve readings show a frame passing both and then either failing on the device or
drawing a different picture. That is not three defects that happen to rhyme: it is one claim with
three holes in it, and the holes are in three different files — the executor, the selector and the
capability list. Group A closes them and is sequenced first for that reason.

**What each group is, which reading is in it, and which item carries it.**

| group | what it is about | readings | items |
| --- | --- | --- | --- |
| A | a frame `resolve` and `cost` both pass must draw | 1, 2, 3 | 10, 11, 12 |
| B | what a frame is allowed to ask for | 4, 5, 6 | 2 (already open), 16 |
| C | the door and the lifetimes | 7, 8, 9, 10 | 9, 12, 13, 14, 15 |
| D | reading back what was drawn | 11 | 17 |
| E | not recompiling every frame | 12 | 18 |

**The order, and what waits on what.** Item 9 lands first because two readings cannot be worked
until it answers: it is the open question already in this file about whether the library chooses the
backend, promoted to an item because a reading now depends on the answer rather than merely
disagreeing with it. **Item 12 is blocked on item 9** and says both branches. **Item 4, already
available, is preferred before item 10**, because item 10 adds a rule to the file item 4 makes the
single home of such rules; it is a preference and not a block. Everything else in the campaign —
items 11, 13, 14, 15, 16, 17, 18 and the standing item 2 — is unblocked and may land in any order.

**Three readings came back different, and each item says which.** Reading 11 said no readback is at
the door; `FrameRenderer.frame` reads a frame back and is exported, so item 17 is about the live path
alone. **Reading 3 said WebGL 2 cannot apply a blend; it can** — `gl.blendFuncSeparate` and
`gl.blendEquationSeparate` are core WebGL 2 and the backend simply never calls them, so item 11 is an
implementation and a much narrower refusal rather than a refusal. Reading 5's second half said the
word `viewport` appears nowhere; it appears on the WebGL 2 draw path, which this file already
recorded on 2026-09-10 and which finding D contradicted until item 16's step 1 rewrote it on
2026-09-11.

**Reading 6 files no item, and here is why.** It asked that the frame vocabulary work be designed
knowing depth is coming. Depth is in the frame description today — `RenderPassSpec.depth`,
`RenderPipelineSpec.depth`, and four depth-and-stencil rules in `graph/validate.ts` — so nothing has
to be built for it. Read off that package's own roadmap rather than reported: a fourth
decision taken there on 2026-09-11 says a figure declares which painters can draw it, so a figure
asking for depth is refused by the SVG painter rather than drawn wrongly by it, and that file's 3.0.0
depth row is "to plan" rather than blocked, depending on this package and naming nothing beyond item
2. **So the constraint reading 6 asks for is stated once, here, and binds items 2 and 16**: whatever
either adds to the pass or pipeline vocabulary composes with the depth state already there rather
than sitting beside it. A scissor is per-pass state like the viewport; a stencil mode is per-pipeline
state like the depth compare; both already have a home in the types, and nothing in this campaign
needs the vocabulary designed twice.

**What no session in this campaign can measure, said once here rather than hedged at each item.**
Every card number the twelve readings carry was read in another repository's session on a
`blackwell` adapter on 2026-09-09, and is quoted below as that reading's rather than as this
package's. `gate:card` needs a desktop session and a real graphics card, so an unattended session
working any item below re-takes none of them, and its commit says so.

**The baseline this campaign is measured against, re-taken on 2026-09-11 by this session's own
gates.** `npm test` at **866 over 73 files**, `npm run type-check` clean, and `gate:pack` green
reporting **69 names on the door** and 3 behind the maths door, 4 declared targets across 2 doors,
every declared door's types resolving under `nodenext`, and 11 of 11 consumer checks. So the numbers
at the top of this file have not expired. `gate:browser` was not run by this session, which wrote a
plan and touched no code; its 4 of 4, 16 of 16, 24 of 24 with 9 WebGL 2 skips and 21 of 21 are
carried from 2026-09-10.

---

## What a session needs that is not in an item

**Three things live here because a session would otherwise carry them in its head**, which is the
failure the deleted handover document used to cause. `/next` (`.claude/skills/next/SKILL.md`) is the
entry point that reads this file; these are the facts it cannot derive from an item.

**`gate:card` runs on this machine, cleared by Siva on 2026-09-11.** `CLAUDE.md`'s table says never
in an unattended run and that stands — the gate needs a display and a person. What changed is that a
session here may ask for it rather than treating every card number as unre-takeable. It is the only
gate that reads a real driver, and on 2026-09-11 it re-took the three cross-backend channel numbers
that item 8 had been told could only come from the record. **Any item whose `Done when` names the
card gate can now close**, item 2 among them.

**`docs/DEVICES.md` has one machine.** Every card number in this tree is `nvidia / blackwell` on one
Linux box. That is enough to say a frame draws and enough to compare the two backends against each
other; it is not enough to say a driver-specific fold is general. A second machine's row would be
worth more here than another fixture, and nobody has taken one.

**Push, tag and publish are asked for in the session, every time.** Siva said on 2026-09-11 that
push, tag and publish happen for every version, and that is the *process* rather than a standing
authority to publish unasked — `CLAUDE.md` calls the asking "not a formality" because a published
version cannot be withdrawn. Pushing a commit is the light half and was done that day; a tag reaching
the remote and a release are not a session's to take alone.

---

## How the campaign is cut, and why it is more than one version

**Decided on 2026-09-11.** Ten new items is not one release, and a third of them need no release at
all. What follows is the cut order and the reasoning, so a session finishing an item knows whether
anything is owed to the outside world and a session proposing a release knows what it is carrying.

**What a minor costs here, read off the manifests rather than assumed.** This package is at `0.4.0`.
A caret on a `0.x` tracks the last number alone — `^0.4.0` resolves `>=0.4.0 <0.5.0` — so **every
minor cut here is a breaking release for anything that carets it.** `@altpsyche/maths` at 2.8.0
declares this package at `^0.4.0` twice: in its `devDependencies`, and — the one that costs — in its
`peerDependencies`. **A peer range is a promise to the host page**, so a minor here forces that
package to publish a version of its own for no reason but to widen a range, and until it does, a page
installing both gets an unmet peer. That is the price each cut below is weighed against.

**It is not an argument to bump to 1.0.0.** Two carets on a `1.x` intersect across minors and a
package manager dedupes them with no help, which is why this file already records that reaching 1.0.0
removes the problem rather than managing it — and records in the same breath that this is a
consequence worth knowing and not a reason to move a number. **The version moves when the work does.**
This campaign is roughly the surface work a 1.0.0 would sit on top of, and that is an observation
rather than a plan.

**This package's own precedent is that additive is still a minor.** `0.4.0` was cut for one purely
additive door that removed nothing and moved no name, so a new export here does not get to be a patch.

### What each item owes the outside world

| items | what changes for a consumer | cut as |
| --- | --- | --- |
| 5, 6, 7, 8 | nothing. Documents and tests, and `files` shipped only `dist`, `LICENSE` and `README.md` | **no release**; they ride along with whatever is next |
| 13, 15, 18 | behaviour a caller cannot have been relying on: a `TypeError` becoming a `null` or a written throw, two canvases no longer left on the page, a cache that stops missing | patch, and only if something needs one before the next minor |
| 4 | **not a free rider.** Its own `Done when` says a texture with a `source` and no `data` gets one answer where today the two backends give two, so one backend's refusal changes | rides with the next minor, named in its notes |
| 2 | `StencilMode` gains two members, which breaks an exhaustive switch | minor |
| 9, 10, 11, 12 | new refusals for frames that drew before, a new `Capability` member, and either a new door name or a changed `selectBackend` answer | minor |
| 14, 16, 17 | `dispose` means something different, `RenderPassSpec` gains a field both backends read, and a new readback name | minor |
| 1 | ~~new exports and nothing removed~~ **landed 2026-09-11**, in five steps. Three new run-time names — `declaredFrame`, `BLEND_MODE`, `groupsToCover` — plus the `DeclaredFrame` type, and nothing removed or moved | minor, and **already inside the unreleased `0.5.0`**. See the note under the cut order |

### The cut order

**The numbers below are the shape and not a promise.** An item that closes as refused — items 13 and
18 each say in their own text that they may — takes its row out, and a cut carrying nothing breaking
is a patch whatever this table says.

1. **`0.5.0` — item 2, the counting stencil**, carrying whichever of items 4, 5, 6, 7 and 8 have
   landed by then. **Cut on 2026-09-11, and it carries the spine as well, which this order did not
   foresee.** Items 2, 4, 5, 6, 7 and 8 all landed that day — everything the row allowed for — but so
   had items 9, 10, 11 and 12, *after* `0.4.0` was tagged and before this cut was taken. A version
   carries every commit since the last tag and not the items a plan assigned it, so `0.5.0` is the
   spine and the stencil together and row 2 below is already spent. The version is bumped in the
   repository and — **as of 2026-09-12 — it is tagged `v0.5.0` and published.** It was not when this
   row was written; see "Released on 2026-09-12" below. The asking was Siva's, the
   release runs in CI from the tag, and a published version cannot be withdrawn.
2. ~~**`0.6.0` — the spine**: items 9, 10, 11 and 12, carrying items 13, 15 and 18 if they landed.~~
   **Spent inside `0.5.0`.** Those four landed before that cut was taken, so they shipped with it.
   What is left for a second cut is items 13, 15 and 18 if they land, which are a patch by the table
   above rather than a minor. **The lesson is worth keeping**: a cut order assigns items to versions
   and a version carries commits, so an item that lands early rides the next cut whatever the plan
   said. Check `git log <last tag>..HEAD` before writing a changelog entry, not the plan.
3. ~~**`0.7.0` — the lifetimes and the vocabulary**: items 14, 16 and 17.~~ **Spent inside `0.5.0`
   as well, and that is the third time.** All three landed on 2026-09-11, after the `0.5.0` bump
   and before any tag — `package.json` says `0.5.0`, the last tag that existed when this was written
   was still `v0.4.0`, and `git log v0.4.0..HEAD` was 46 commits at that point. It reached 76 before
   the tag was cut. A version carries commits, so `0.5.0` carries the stencil,
   the spine, item 1, and the lifetimes and the vocabulary too. **No bump is owed and proposing one
   would cut a version for work the unreleased number already covers.** What is left for a cut after
   it is items 13, 15 and 18 if they land, which the table above makes a patch.

**Every row of this order is now spent, and the order was written on the same day it was spent.**
That is not a failure of the plan so much as what the plan could not do: it assigned items to
versions while the session was landing them faster than a cut could be taken, and each row in turn
was overtaken. **The rule that survives is the one rows 2 and 3 both record — read
`git log <last tag>..HEAD`, never the plan, before writing a changelog entry or proposing a
number.**

**Item 1 landed on 2026-09-11, and `0.5.0` carries it.** Its five steps are five commits after the
`0.5.0` version bump — but **`0.5.0` had not been tagged or published when this was written**, the
bump being a number in `package.json` and nothing more, so those commits are inside it rather than
waiting for a cut after it. Publishing `v0.5.0` published item 1 with the stencil and the spine, and
it did, on 2026-09-12. No further bump is owed, and
proposing one would cut a version for work the unreleased number already covers.

That makes `0.5.0` bigger than row 1 above says a third time, and it is the same lesson row 2
records: **a version carries commits and not the items a plan assigned it.** Read
`git log v0.4.0..HEAD` before writing a changelog entry — `v0.4.0`, because that is the last tag that
exists.

It would have been a minor on its own in any case. It is additive — `declaredFrame`, `BLEND_MODE`
and `groupsToCover`, plus the `DeclaredFrame` type, nothing removed and nothing moved — and by this
file's own precedent additive is still a minor, `0.4.0` having been cut for one purely additive door.

**Why item 2 goes first, and the reason is not the consumer.** Item 2 is argued on the specification —
`GPUDepthStencilState` carries `stencilFront` and `stencilBack` separately because the two differ, and
a renderer claiming the core specification either expresses per-face stencil state or does not claim
it. That argument stands whether or not anything above ever draws a filled path, and this file says so
at the item. **What the consumer decides is not whether item 2 is built but when what is already built
is published**, which is a different question and the only one a dependant is allowed to answer here:
its GPU painter's filled paths and its 2.9.0 glyph outlines both wait on this and nothing else, and
item 2 depends on none of the spine. Queueing it behind group A would be a cut order chosen by
accident.

**The alternative, written down so it is not re-argued.** Land all ten, cut one `0.5.0`, and make that
consumer widen its peer range once instead of three times. **Refused, on the length of the stretch:**
the spine alone is four items with a decision at the head of it, and a batch that size is a long time
with nothing published and a dependant blocked on an item that was finished early in it. Three cuts
pay three range widenings and keep the lead time short, and this file already names that lead time —
"a gap found there costs an item, a commit and a release here" — as the thing the arrangement between
the two packages is built around.

**What would change this.** If item 2 turns out to need something from the spine — most plausibly
item 4's move, since a per-face stencil state is pipeline shape and item 4 is where shape rules are
going — then the first two cuts merge and the order becomes the spine and then everything else. If
that consumer widens its peer range to span `0.x` ahead of time, the cost of a cut drops to nothing
and the three could be more. **What may not change it is a dependant asking for a capability**, which
is the rule at the top of `CLAUDE.md` and is why the paragraph above separates when a thing is
published from whether it is built.

### Released on 2026-09-14: `v0.6.0`, one item's worth, and the scope was read off `git log`

**Item 21 was the whole of it.** Siva said to cut, tag and publish after the card gate closed the
item's last line. `git log v0.5.0..HEAD` was **13 commits**, of which eight are documents — the
`0.5.0` release corrections, the layer bound and its ruling, item 15's step 3, the re-taken baseline,
and item 21's own opening and step 2 entries — and five carry the work. **That reading was taken off
`git log` and not off this file's cut order**, which is the lesson three earlier rows paid for; this
time there was no plan to be overtaken, the item having opened and closed inside two days.

**Minor rather than patch, and Siva's call.** The cut-order table above would have made it a patch:
frames that threw now draw, which no caller can have relied on, and the door carries the same **73
run-time names** it carried at `0.5.0` with none added, removed or moved. Siva chose the middle
number, which `CHANGELOG.md`'s own first paragraph supports — that number carries feature additions,
and a backend gaining a capability is one. **The one thing that does break is a refusal message**: a
pass whose attachments disagree about their sample count is refused in a new wording from
`graph/validate.ts`, so a caller matching on refusal text rather than reading it is reached.

The release ran in CI from the tag through `.github/workflows/publish.yml`, dispatched with
`gh workflow run publish.yml --ref v0.6.0`, run `34778039807`, and the run's own gates were green on
the published commit: `npm test`, `gate:browser` and `gate:pack` all ran before the publish step.
**Read back off the registry rather than off the run**, which is the reading `0.5.0`'s entry says
matters: `latest` is `0.6.0`, the published `exports` carries both doors, `npm audit signatures`
reports a verified registry signature and a verified attestation, and the SLSA provenance names
repository `altpsyche/altpsyche-engine`, workflow `.github/workflows/publish.yml`, ref
`refs/tags/v0.6.0` and commit `cb75ea6`.

**What it costs the one dependant.** `@altpsyche/maths` at 2.8.0 declares this package at `^0.4.0`
twice and the `peerDependency` is the one that costs. It was already behind `0.5.0`, so this cut adds
no new unmet peer — it moves the range that package will eventually widen to from `^0.5.0` to
`^0.6.0` and nothing more.

**Nothing here authorises the next one.** `CLAUDE.md` is unchanged: a tag reaching the remote and a
publish are asked for in the session, every time, and a published version cannot be withdrawn.

### Released on 2026-09-12: `v0.5.0`, and it carries every item in this file

**Every item on this roadmap was landed or closed by 2026-09-12**, item 20 being the last, so the
scope this cut was waiting on was finished. Siva said to cut and push the tag, and then to dispatch
the publish.

`git log v0.4.0..HEAD` was **76 commits**, which is why the changelog entry was rewritten before the
tag rather than trusted: it had been written at the version bump and fifty commits had landed after
it, covering items 1, 13, 14, 15, 16, 17, 18, 19 and 20. **That is the third time this file's own
lesson has been paid for** — a version carries commits and not the items a plan assigned it — and the
first time it was caught before rather than after.

The release ran in CI from the tag through `.github/workflows/publish.yml`, dispatched with
`gh workflow run publish.yml --ref v0.5.0`, and the run's own gates were green on the published
commit: `npm test`, `gate:browser` and `gate:pack` all ran before the publish step. **Read back off
the registry rather than off the run**, which is the reading item 3's entry says matters: `latest` is
`0.5.0`, the published `exports` carries both doors, `npm audit signatures` reports a verified
registry signature and a verified attestation, and the provenance statement names repository
`altpsyche/altpsyche-engine`, workflow `.github/workflows/publish.yml`, ref `refs/tags/v0.5.0` and
commit `14281cf`.

**What it costs the one dependant.** `@altpsyche/maths` at 2.8.0 declares this package at `^0.4.0`
twice, and the one that costs is the `peerDependency`: a page installing both now gets an unmet peer
until that package publishes a version widening its range. That was known and weighed when this cut
order was written, and it is the price the section above names.

**Nothing here authorises a release.** `CLAUDE.md` is unchanged: a tag reaching the remote and a
publish are not a session's to do, the release runs in CI from the tag, and a published version cannot
be withdrawn. This section says what a cut would carry, not that one may be taken.

---

## Item 2 — a stencil that counts, since one face and the other are not the same face

**[`FIGURE-FORMAT.md`](FIGURE-FORMAT.md) is the figure language, the change in flight above this package**, and this item
is the only part of it that reaches here. That document says what this package refactors for it,
which is nothing, and what it must not do.

**Opened on 2026-09-08.** `StencilMode` is `'mark' | 'inside'`, and both of them set `stencilFront`
and `stencilBack` to one state. `gpu/webgpu.ts` assigns the same `face` object to each, and
`gpu/webgl2.ts` says why in its own comment: "a mask has no front and back a picture could tell
apart, so one `stencilOp` and one `stencilFunc` — which set both faces — is the whole of it." What
that gives is a boolean mask. `mark` replaces every bit where it draws and `inside` keeps what
compares equal.

**Why it stands on this package's own merits.** The distinguishing claim is that this renderer is
built to the whole WebGPU core specification. `GPUDepthStencilState` carries `stencilFront` and
`stencilBack` as separate members, and it carries them separately because the two differ: that is the
only way the specification offers to tell a front-facing fragment from a back-facing one in the
stencil stage. Collapsing them to one state is the one place a pipeline this package builds cannot
express a pipeline the specification describes. A device reports no capability that is missing here,
so `refusal` returns `null` and the frame draws the wrong picture rather than being refused, which is
the failure mode this package exists to prevent.

**What a counting stencil is for**, stated so a reader can judge the merit rather than take it on
trust. A filled path with a hole, or one that crosses itself, has its interior decided by a winding
number, and a winding number is counted by drawing the path's triangles and letting front and back
faces cancel. That is Loop and Blinn's technique and it is how every GPU vector renderer draws a
fill. It is also what `@altpsyche/maths` will need, and that is not the reason: **the reason is that a
renderer claiming the core specification either expresses per-face stencil state or does not claim
it.**

### Steps

1. **Landed on 2026-09-11**, reading below. `StencilMode` grows the counting pair, as `'count'` and
   `'nonzero'` beside `'mark'` and `'inside'`, with `count` incrementing on front faces and
   decrementing on back faces, both wrapping, and `nonzero` covering where the counter is not zero.
   **Measures:** the two backends agreeing on a fixture that a mask cannot draw, to the single
   channel the corpus already holds them to.
2. **Landed on 2026-09-11**, reading below. A fixture that separates them: a path wound so that a
   mask fills a hole a counter leaves empty. `core-count` is that path already — step 1 landed it —
   so what is left is drawing it a second time under `mark` and `inside` and recording the
   difference. **Measures:** the two pictures differing by a named number of pixels under `mark`,
   and by none under `count`.
3. **Closed on 2026-09-11 with no capability**, reading below. `refusal` answers for a device that
   cannot do per-face stencil, if any reachable one cannot. **Measures:** the capability read off
   both backends on the machines the gates run.
4. **Landed on 2026-09-11**, reading below. `core-stencil` gets a vertex stage for its filling pass,
   so the mask modes can be compared across the two backends at all. Found by step 1 and not part of
   it. That pipeline names no
   vertex stage, so it bakes no GLSL vertex and `gates/corpus.mjs` skips the whole preset on WebGL 2
   — which is half of why the two backends could disagree about the stencil reference unseen: there
   was no comparison to see it in. `core-count` was written with a vertex stage on both pipelines for
   that reason, and the same change to `core-stencil` puts it on `gates/card.mjs`'s cross-backend
   list beside it. `core-texture`, `core-target` and `core-mips` are skipped there for the same cause
   and are not this item's, but the count is worth knowing: four of the ten WebGL 2 skips are this
   one shape. **Measures:** the WebGL 2 skip count falling by one, and `core-stencil`'s two backends
   compared channel for channel.

### Done when

- `StencilMode` names the counting modes, both backends implement them, and `docs/API.md` says what
  each does to the mask in the card's own fields the way the current pair are described.
- A fixture draws a self-crossing filled path correctly under the counting mode and visibly wrongly
  under the mask, with the pixel difference between them recorded.
- The two backends agree on that fixture to the single channel the corpus holds every preset to.
- `npm test`, `npm run type-check` and `gate:browser` are green, and the card gate is re-taken.

**Verified on 2026-09-11, line by line, with the number that satisfies each.**

| line | what satisfies it |
| --- | --- |
| `StencilMode` names the counting modes, both backends implement them, `docs/API.md` describes each | `'mark' \| 'inside' \| 'count' \| 'nonzero'` in `graph/types.ts`; `STENCIL_STATES` read by `gpu/webgpu.ts`, `gpu/webgl2.ts` and `submit/execute.ts`; `docs/API.md` describes all four and where the reference comes from |
| a fixture draws the path correctly under the counting mode and visibly wrongly under the mask, the pixel difference recorded | `core-count counted against masked  hard jumps 2,102 counted against 2,700 masked, worst 186, 302,512 of 1,440,000 channels differ`, in `gate:browser` every run, and proved to go red at `0` differing when the counter is collapsed |
| the two backends agree on that fixture to the single channel the corpus holds every preset to | `core-count on both backends  hard jumps 2102 against 2102, worst 0, 0 of 1,440,000 channels differ` on nvidia / blackwell. A literal zero, better than the three scene presets at 11, 36 and 18 |
| `npm test`, `type-check` and `gate:browser` green, card gate re-taken | 902 tests passing against 894 before the item; type-check and `gate:pack` green; `4 of 4 browser gates`, `28 of 28 draws`, `18 of 18 agree`, `21 of 21 checks`; the card drew the whole corpus and its cross-backend list grew from four presets to six |

**What the four green gates could not see, carried out of the steps so it is not lost.**
`gate:browser` is a software renderer throughout. `gate:card` is one machine, one driver, one vendor.
No gate here reads geometry, so nothing says `core-count`'s hole is in the right *place* — only that
there is one, that it is the size a mask fills in, and that both backends agree about it. And the
counting modes' absence from `Capability` rests on two specifications offering no feature string to
enumerate, which is an absence rather than a reading.

**What would change the answer.** If WebGL 2 cannot reach `glStencilOpSeparate` through the path this
package builds pipelines on, the counting modes are a WebGPU capability and `refusal` names them,
which is the arrangement this package already uses everywhere the two backends differ. **It can, and
step 1 measured it**: `stencilOpSeparate`, `stencilFuncSeparate`, `INCR_WRAP` and `DECR_WRAP` are core
WebGL 2, the backend now spends all four, and the two backends agree on `core-count` to zero channels
of 1,440,000 on a real card. So the counting modes are not a capability and step 3 has nothing to
refuse unless a reachable device turns one up.

**Two things landed on this item on 2026-09-11 without changing what it is for.** **First, reading 6
of the campaign above puts a constraint on step 1**: depth is in the frame description already, so a
stencil mode is per-pipeline state beside the depth compare and composes with it rather than sitting
beside it — there is no second vocabulary to design and the campaign section says why. **Second, the
question below about whether the stencil table becomes data or stays two tables is step 1's to
answer**, which that section already says and which is repeated here because step 1 is where it
binds. Neither changes the argument, which is the specification's: `GPUDepthStencilState` carries
`stencilFront` and `stencilBack` separately because the two differ.

### Landed on 2026-09-11, step 1, with the reading and the blind spot it could not close

**`StencilMode` is `'mark' | 'inside' | 'count' | 'nonzero'`**, the counting pair moves the two faces
in opposite directions, and both backends read one table for what a mode means.

**The card gate on nvidia / blackwell, the only gate that reads a real driver:**

```
core-count on both backends  hard jumps 2102 against 2102, worst 0,
                             0 of 1,440,000 channels differ
```

A literal zero, channel for channel, which is better than the three scene presets at 11, 36 and 18 —
they differ because two hardware compilers fold a projection apart and `core-count` has no
projection, deliberately, for the reason `core-blend` has none. The card drew the whole corpus, 20 of
20 presets, and the four browser gates are green with 18 of 18 presets agreeing call for call in the
trace contract.

**What the reading was, before the work.** The reading in the question below said the *width* was
shared between two tables by assertion. The tree was worse than that: the reference was declared
three times with two values — `STENCIL_BITS = 0xff` in `gpu/webgpu.ts`, `STENCIL_REF = 0xff` in
`gpu/webgl2.ts` and `STENCIL_REFERENCE = 1` in `submit/execute.ts` — so **WebGPU wrote and compared
`1` where WebGL 2 wrote and compared `0xff`**. Each backend was self-consistent, so both drew the
same picture and there was nothing wrong to look at. What let it live is that no stencil preset was
on `gates/card.mjs`'s cross-backend list, and `core-stencil` cannot be: it is skipped on WebGL 2. It
is now one number in the one table, read by both backends and by the executor.

**The blind spot, measured rather than asserted.** A cross-backend comparison proves agreement and
not correctness: two backends collapsing the two faces the same way agree perfectly and are both
wrong. With `count`'s back face changed to increment — the collapse the mask modes are — the card
gate stays **green** and the channel difference stays at **0 of 1,440,000**, and only the preset's own
edge count moves, from 2102 to **2700**, as the hole fills in. What does catch it is `npm test`, by
name and in both backends: *counts by moving the two faces in opposite directions* and *counts with
the front face adding and the back face taking away* both go red. So the description is gated and the
**picture is not**, until step 2 draws the same path under `mark` and records the difference. That is
what step 2 is for and it is the reason it is a step rather than a nicety.

**What the gates could not see, beyond that.** `gate:browser` is a software renderer throughout.
`gate:card` is one machine, one driver, one vendor. And `core-count` is drawn at one moment of its own
clock, so a backend applying a counting mode to the first frame alone would pass every gate here —
which is why the hole breathes rather than sitting still, and why that is written at the constant.

**Found on the way and not part of this step**, now step 4: `core-stencil`'s filling pipeline names no
vertex stage, so it bakes no GLSL vertex and the whole preset is skipped on WebGL 2. `core-count` was
written with a vertex stage on both pipelines for exactly that reason — a preset skipped on one
backend compares nothing, which is the trap `core-blend` was written to avoid.

**Also moved:** `trace/trace.ts` recorded `stencilFront` alone and called it `stencil`, which was the
whole story while every mode gave both faces one object. It now records both faces and the read mask,
because a recorder reading one face cannot see a backend that collapsed them.

### Landed on 2026-09-11, step 2, which closes the blind spot step 1 could only name

**`gates/corpus.mjs` now draws `core-count` twice** — once under `count`/`nonzero` and once under
`mark`/`inside`, one backend, one page, two names swapped on the lowered description and nothing else
changed — and the two pictures must differ. The reading, on the software renderer that
`gate:browser` runs:

```
PASS core-count counted against masked  hard jumps 2,102 counted against 2,700 masked,
                                        worst 186, 302,512 of 1,440,000 channels differ
```

**302,512 channels of 1,440,000**, which is the hole: about a fifth of the frame drawn by a mask and
left alone by a counter. The worst single channel is 186 of 255, so it is a visible difference and
not a rounding one.

**It was proved to catch a skipped counter rather than asserted to.** With `count`'s back face
changed to increment — the collapse the mask modes are — the gate goes red and says why:

```
FAIL core-count counted against masked  the two are identical, so the counter is a mask
                                        hard jumps 2,700 counted against 2,700 masked,
                                        worst 0, 0 of 1,440,000 channels differ
```

and the run's total falls from `27 of 27 draws` to `26 of 27 ... with 1 failed`. **Identical is the
failure**, because identical is exactly what a collapsed counter gives.

**The two probes agree, which is the part worth keeping.** Step 1's card-gate probe put the collapsed
counter's edge count at **2,700** against the correct **2,102**. This gate puts the *mask's* edge
count at **2,700** as well. A collapsed counter and a mask are the same picture, measured twice by
different gates on different renderers, which is what makes the number a reading rather than a
coincidence.

**Why one backend is enough here, stated so the chain is checkable.** This says WebGPU's counter is
not a mask. The card gate's `core-count` row says WebGL 2 draws what WebGPU draws to 0 channels of
1,440,000 on a real card. Together those say WebGL 2's counter is not a mask either.

**What this still cannot see.** No gate here reads geometry, so nothing says the hole is in the
*right* place — only that there is one, that it is the size a mask fills in, and that both backends
agree about it. And `gate:browser` is a software renderer throughout: the separation was re-read on
the card with the counting picture, not with the masked one.

### Closed on 2026-09-11, step 3: there is no capability to name

**`refusal` names nothing new, and the reason is categorical rather than a survey.** The argument and
what would overturn it are written at the point of the decision, in `graph/capability.ts`'s own
header beside the names that do exist. In short: `GPUStencilFaceState` is a member of core
`GPUDepthStencilState` behind no WebGPU feature, `stencil8` is a core texture format — only
`depth32float-stencil8` is feature-gated — and `stencilOpSeparate`, `stencilFuncSeparate`,
`INCR_WRAP` and `DECR_WRAP` are core WebGL rather than extensions, so they sit on
`WebGL2RenderingContext` itself. A context either exists or it does not, and one that exists has
them. **A `Capability` naming per-face stencil would be a name nothing could ever be missing**, which
is the opposite of what that type is for.

Checked against a driver rather than left as an argument: `core-count` counts a winding number on
both backends and the card gate reads them at 0 differing channels of 1,440,000 on nvidia /
blackwell.

**What would change the answer** is a reachable device offering a WebGL 2 context whose separate
stencil calls are absent or wrong — a driver bug, which is what [`DEVICES.md`](DEVICES.md) collects,
rather than an optional feature, which is what `Capability` names. If one turns up, the name is
`per-face-stencil`, read off the data the way the blend pair is: a pipeline whose mode gives the two
faces different operations needs it, and `STENCIL_STATES` already says which modes those are.

**What this step could not measure.** No gate here enumerates a device's stencil support by name,
because neither API offers a name to enumerate — the absence of a feature string is the evidence, and
an absence is weaker than a reading. `gate:card` is one machine, one driver, one vendor, so "no
reachable device" is a claim about the specifications and about one card, not about a fleet.

### Landed on 2026-09-11, step 4: the mask modes are compared across the two backends at last

**`core-stencil`'s filling pipeline has a vertex stage**, so it bakes a GLSL vertex, is no longer
skipped on WebGL 2, and is on `gates/card.mjs`'s cross-backend list beside `core-count`.

```
core-stencil on both backends  hard jumps 2712 against 2712, worst 0,
                               0 of 1,440,000 channels differ
```

**The two mask modes agree channel for channel on a real card** — the first time they have been
compared at all, and the reading that would have caught step 1's defect had it existed: WebGPU wrote
and compared a reference of `1` where WebGL 2 used `0xff`, unseen for as long as this preset drew on
one backend only.

**The corpus gate's own counts moved with it**, which is the check that the skip is really gone:
`28 of 28 draws lit their buffer, with 0 failed and 9 WebGL 2 skips`, up from 27 of 27 with 10 skips.
And **WebGPU's reading did not move**: `core-stencil` lit 187,489 of 480,000 pixels before the change
and 187,489 after, on both backends now, so the sheet's grid laid flat draws the frame the backend's
own three corners drew.

**Three presets are still skipped for this cause** — `core-texture`, `core-target` and `core-mips` —
and they are not item 2's. Each is a fullscreen WGSL frame whose pipeline names no vertex stage, so
each draws on one backend and compares nothing. That is three of the nine WebGL 2 skips, and it is
**item 19** rather than something carried here.

---

## Item 3 — the maths behind a door of its own, for the consumer that has no bundler to shake it off

**Opened on 2026-09-10.** `vec3`, `mat4` and `mat3` are published names on the one door, and the only
way to reach them is that door. `index.ts` re-exports the renderer, the frame graph, the scene, the
host probe and the toy reflectors alongside them, so a consumer wanting the arithmetic downloads all
of it.

**The measurement that decides this item, and it is not the one it was filed on.** The package was
packed with `npm pack`, installed from its own tarball into an empty consumer, and bundled with
esbuild, so `sideEffects: false` and `exports` are read the way a bundler reads them. A second
entry was then added to the installed manifest and the same import measured again. Two consumer
shapes, two answers:

| a consumer wanting only `vec3`, `mat4` and `mat3` | through `.` | through `./maths` |
| --- | --- | --- |
| **with a bundler**, minified | 2,116 B raw, **997 B gzipped**, 2 files kept | 2,116 B raw, **995 B gzipped** |
| **without one**, counted by a load hook in plain node | **27 files, 218,459 bytes** | **1 file, 7,520 bytes** |

**So a bundler already answers this and the second door saves it two bytes.** `scene/maths.ts`
imports nothing and the manifest declares `sideEffects: false`, so tree-shaking reduces the one door
to the module alone — the eager closure never enters a bundle at all. **The item's original framing
was wrong about who pays.** It read as though every consumer downloads the renderer to get the
arithmetic, and only a consumer with no bundler does.

**That consumer is the whole of the argument, and this package has already spent work on it.**
`gate:pack` exists to prove the built package installs and plain node can import it. 0.2.0's
headline fix was that the package is importable without a bundler at all, and
`tsconfig.build.json` carries a paragraph on emitting node's own specifiers for exactly that reason:
"a published package only a bundler could load" is named there as the defect it was fixing. For a
page on an import map, a CDN, Deno, or plain node, `import { vec3 } from '@altpsyche/engine'` is 27
files and 218,459 bytes to reach 7,520, and that is measured above rather than reasoned about.

**The walk and the load differ by one file and it is worth saying why.** A static walk of the
sources from `index.ts` and `host/surface.ts`, the two eager roots `tests/import-graph.test.ts`
already uses, reaches 28 files at 220,709 bytes. Node loads 27 at 218,459. The difference is
`graph/capability.ts`, 2,250 bytes, which exports only a type, so its import is elided at compile
time and no runtime ever fetches it. The walk is the right measurement for a gate, since a type-only
edge is still an edge a careless change could make real; the load is the right measurement for a
claim about a download. Both confirm `gpu/webgpu.ts` is absent, which is the gate that already
stands.

**This item was also filed reading 27 files at 207,090 bytes, and that pair did not reproduce
either.** The gap was exactly 13,619 bytes, the built form of `pipeline/cache.ts`, eager through
`import { frameKey } from '../pipeline/cache.js'` at `gpu/renderer.ts:19`. No code changed between
the filing and the re-take, so the original walk had missed a module.

**Why it stands on this package's own merits.** The header of `index.ts` states the reason the
backends are not re-exported: "re-exporting a backend here would pull both into every consumer's
first download whatever card the browser has." This is that argument one level up, for the consumer
whose bundler is not there to undo it. The package describes itself as the renderer and the engine
above it, and the arithmetic is the top of that stack and the only part with no device in it — so it
is also the only part a consumer might reasonably want without the rest.

**What it changed, settled on 2026-09-10 before any other step ran.** The standing refusal read "no
export moves out from behind the one door in `index.ts`", and its reason is that the shape of what is
public is decided there rather than by which file a caller happened to find. **A declared entry keeps
that reason and an undeclared subpath breaks it**: `exports` refuses a subpath nobody listed, which
was confirmed by measurement: a deep import naming the built file under `dist` does not resolve from
the installed package today. So the refusal is now written as *every entry point is declared*, with two
conditions that carry the old rule's whole intent: every name behind a second door is still exported
by the first, and a second door is declared only where `tests/import-graph.test.ts` can hold its
closure to a module that imports nothing. **That bound is what makes this a decision rather than a
precedent** — the next door has to arrive with a measurement, not an argument.

**What the audit checked so the decision was not taken on faith.** Bundling one app that imports
`mat4` through both specifiers keeps one copy of the built `scene/maths.ts` and folds the comparison to
`mat4 === mat4`, so there is no dual-package hazard: both doors name the same built file, where the
hazard needs two. And nothing is duplicated in either direction, since `scene/maths.ts` stays the one
home and `index.ts` re-exports it. The costs that are real are a second published contract that
cannot be withdrawn without a breaking change, and subpath types needing a `moduleResolution` of
`node16`, `nodenext` or `bundler` — which narrows who may use the new door and not who may use the
old one, because a classic-resolution consumer cannot reach a subpath at all.

**Steps.**

- [x] **1. The refusal is settled in the words it will keep.** Settled on 2026-09-10 in the item's
  favour, and written into `CLAUDE.md`, `CONTRIBUTING.md`, `docs/ARCHITECTURE.md` and `index.ts`'s
  own header, which is the point of the decision. **The measurement**: the refusal read "No export
  moves out from behind the one door in `index.ts`" before and "No export moves out from behind a
  door this package declares" after, with the two conditions above; and `package.json` declares one
  entry, which step 2 takes to two.
- [x] **2. `./maths` is declared and nothing moves.** Landed on 2026-09-10. `package.json` gained
  the entry with its own types and default; `scene/maths.ts` kept every export it has and `index.ts`
  keeps re-exporting all of them, so no name left the first door and no consumer's import line
  changed. `gates/pack.sh` gained a reading over the new door, because a declared entry `exports`
  resolves but no gate exercises would be an entry with no gate over it, which is the one thing the
  refusal it was added under does not allow. **The measurement**: `gate:pack` green at 11 of 11 with
  69 names on the first door and the new one reporting "3 names, 1 file loaded, same objects as the
  first door"; node loads 1 file and 7,520 bytes through `./maths` against 27 files and 219,294
  bytes through `.`; the eager closure of `.` unchanged at 28 files by the walk. Those two byte
  figures are 835 higher than step 1 quoted, and the 835 is the doc comment step 1 added to
  `index.ts`, which `tsc` emits.
- [x] **3. The import graph gate walks the new door.** Landed on 2026-09-10. Every declared entry is
  now an eager root of the backend walk, and every entry past `.` has its closure held to the one
  module it points at. The doors are read out of `package.json` rather than listed in the test, so
  the next one declared is bound by this without a line being added — which is what makes step 1's
  bound a gate instead of a note. A second check holds every declared door to a file
  `tsconfig.build.json` actually emits, since an entry pointing at an unemitted file resolves on this
  disk and 404s for a consumer. **The measurement**: `tests/import-graph.test.ts` at 9 tests, up from
  7; the closure of `./maths` at 1 file; and the gate **red** with `import type { FrameGraph } from
  '../graph/types.js'` added to that module — "the door "./maths" reaches 5 files: scene/maths.ts,
  graph/types.ts, graph/capability.ts, graph/refs.ts, graph/handles.ts" — and green with it taken out
  again. Worth noting that a *type-only* import was enough to trip it, which is the strict reading and
  the right one: a type edge is one keystroke from a value edge.
- [x] **4. `docs/API.md` says which names are behind which door.** Landed on 2026-09-10. The
  opening names both paths and says plainly that the second adds nothing and that a reader with a
  bundler should keep using the first; the Maths section says it is the one group behind two doors
  and that the module behind the second imports nothing, held by step 3's gate. **The measurement**,
  printed from the compiler rather than counted by hand: the first door carries **69 run-time names
  and 84 types, 153 in all**, unchanged; `./maths` carries **3 run-time names and 3 types**, which
  are `vec3`, `mat3`, `mat4` and `Vec3`, `Mat3`, `Mat4`, all six of them also on the first door.
  Two entries in the manifest, two paths in the document. **And the second door's block is gated**:
  `tests/docs-code.test.ts` compiles it and resolves the subpath through the manifest's own
  self-reference, verified by putting a name that does not exist into it and watching the gate name
  it — "TS2305: Module '@altpsyche/engine/maths' has no exported member 'notARealName'". So the
  document's claim about what is behind the new door is checked by a gate rather than by prose.

**Done when.**

- `package.json` declares two entry points and `npm run gate:pack` is green.
- The closure of the second entry is one file, held by `tests/import-graph.test.ts` rather than by
  intention.
- Every name the one door exported before still comes out of it, which `tests/api-signatures.test.ts`
  checks by member.
- `npm test` and `npm run type-check` are green, and `gate:browser` is run once over the batch.
- `CLAUDE.md` reads the refusal in the form step 1 settled, and no document disagrees with it —
  which means `CONTRIBUTING.md`'s non-negotiable list and `index.ts`'s own header too, since both
  stated the old rule in their own words.

**What would change the answer.** The refusal was settled in this item's favour on 2026-09-10, so
what is left to change the answer is the bound rather than the door. If a later change makes
`scene/maths.ts` import anything, step 3's gate goes red and the choice is to sever that import or
withdraw the door — and withdrawing a published entry is a breaking change, which is the cost of
this decision and the reason the bound is a gate and not a note.

**Where this leaves the item, as of 2026-09-10.** All four steps have landed and every line of the
`Done when` above is met and checkable: two declared entries with `gate:pack` green at 11 of 11, the
second entry's closure held to one file by `tests/import-graph.test.ts` and shown red on a type-only
edge, 69 run-time names still on the first door by `tests/api-signatures.test.ts`, `npm test` at 866
over 73 with `type-check` clean, `gate:browser` run once over the batch at 4 of 4, and the refusal
reading the same in `CLAUDE.md`, `CONTRIBUTING.md`, `docs/ARCHITECTURE.md`, `docs/API.md`,
`README.md` and `index.ts`'s own header.

**It is released, and the item is closed.** `0.4.0` published on 2026-09-10 from `refs/tags/v0.4.0`
through `.github/workflows/publish.yml`, with the run's own gates green — `npm test`, `gate:browser`
and `gate:pack` all ran on the published commit before the publish step, which is the reading that
matters more than this session's. Read back off the registry rather than off the run: `latest` is
`0.4.0`, the published `exports` carries both entries, `npm audit signatures` reports a verified
attestation, and the provenance names repository, workflow, `refs/tags/v0.4.0` and commit
`e80f3e8` — the same shape `0.3.0` carries. Installed from the registry, the first door loads 27
files and 219,294 bytes and the maths door loads 1 file and 7,520.

**The first attempt failed and that is worth keeping.** The publish went red at `npm test` on the
runner and published nothing, because step 4's example block reached the maths door by its published
specifier, which resolved through the manifest into `dist/` and made `npm test` require a build. It
passed locally only because a `dist/` was lying about from packing a tarball. The tag was moved to
the fix and the publish re-run. **The lesson is the one `CONTRIBUTING.md` already states twice**: a
gate that runs where the build output lives cannot see a dependency on the build, and the runner was
the only reading that could.

**The entry stays standing rather than deleted**, because the four steps' reasoning is what a reader
will want when the next door is proposed, and the bound in step 3 is the thing that will be argued
against. `git log` is the record either way.

---

## Item 4 — the resource-shape refusals are written once in each backend, and two of them already differ

**Opened on 2026-09-10, out of an audit of this tree for the defect that prompted item 3.** That
defect was one rule written twice with nothing holding the copies equal. `graph/validate.ts` opens by
saying it is where such a rule belongs — "every rule about a graph that was once written out twice
— once by the build as it turned a source into a description, once by a backend as it drew the frame
that description became — held here in one pure function so the two can no longer drift apart." A
group of rules about the shape of a declared resource never made it in, and each backend states them
itself.

**The reading, as file and line pairs.** Six refusals appear in both backends, four of them in
identical words:

| refusal | WebGL 2 | WebGPU | the two predicates |
| --- | --- | --- | --- |
| a ladder over a texture a pass writes | `gpu/webgl2.ts:438` | `gpu/webgpu.ts:747` | `mips && use('attachment')` against `mips && (use('storage') \|\| use('attachment'))` |
| contents and several samples a pixel | `gpu/webgl2.ts:455` | `gpu/webgpu.ts:765` | **`data \|\| source` against `data`** |
| a bound texture keeping several samples | `gpu/webgl2.ts:458` | `gpu/webgpu.ts:771` | `use('sample')` against `use('sample') \|\| use('storage')` |
| a shown texture keeping several samples | `gpu/webgl2.ts:484` | `gpu/webgpu.ts:775` | one reads `frame.present`, the other an index |
| a shown resource the frame does not declare | `gpu/webgl2.ts:475` | `gpu/webgpu.ts:727` | same |
| contents and the frame's own size | `gpu/webgl2.ts:467` | `gpu/webgpu.ts:752` | **`(data \|\| source) && followsFrame` against `data && spansFrame`**, and the two messages are not the same sentence |

The doubled span is about 47 lines in `gpu/webgl2.ts` (424 to 470) against about 48 in
`gpu/webgpu.ts` (730 to 777).

**Two of those rows are a live divergence and not merely a repetition.** A `TextureResource` carries
`source`, the address its first contents come from, and `data`, the bytes that came back from it, and
`graph/types.ts` says the build writes the first and the runtime fills the second. So a description
in hand before its fetch has `source` and no `data`. WebGL 2 refuses such a texture by name where it
also keeps several samples a pixel or follows the frame's own size; WebGPU reads only `data` and
lets it through. Whichever reading is right, they cannot both be, and the words the two backends
print are the same sentence in four of the six rows — which is the state that makes a drift
unreadable rather than obvious.

**Why it stands on this package's own merits.** The distinguishing claim is that a frame can be
described, costed and refused before a driver sees it, and a refusal a caller gets on one backend and
not on the other is that claim holding for one card and not the other. It is also the third
invariant in `docs/ARCHITECTURE.md` — "one fact, one home" — and `graph/validate.ts` is the home the
codebase already named.

**What is not a finding here, checked and cleared.** The *capability* refusals are single-homed
already. `gpu/webgl2.ts:412` and `gpu/webgl2.ts:997` refuse a read-write storage buffer and a compute
pass, and `gpu/select.ts`'s own comment says the load-bearing refusal for both moved into
`refusal()` and left "the throw an unreachable backstop rather than the load-bearing refusal". A
documented backstop is not a second home. `spansFrame` in `gpu/webgpu.ts:731` is a local alias of
`graph/refs.ts`'s `followsFrame` rather than a second copy of it.

### Steps

1. **Landed on 2026-09-11**, reading below. Settle the two divergences before moving anything, by
   deciding whether a texture carrying a `source` and no `data` yet is refused for its samples and
   its size. Write the answer where the rule lands. **The measurement**: the refusal each backend
   gives that description today, read off a test rather than off the source, and one wording after.
2. **Landed on 2026-09-11**, reading below. Move the six into `graph/validate.ts` — five, plus the
   ladder-with-no-contents rule step 1 found single-homed in WebGL 2 and absent from WebGPU — with
   both backends losing their copies and the frame refused before either is built. A seventh turned
   out to be in `validate` already and its two backend copies were deleted rather than moved. **The measurement**: `npm test` and `npm run type-check` green,
   the count of `throw` sites in each backend before and after, and `gate:browser` at 4 of 4 with the
   recording contract at 16 of 16, which is what says the calls did not move.
3. **Landed on 2026-09-11**, reading below. A test per moved rule that fails for the rule and not for
   the wording, since a rule moved with its own tests is a rule nothing independent reads — which
   `CONTRIBUTING.md` names as the mistake that survives. **The measurement**: each of the six red on
   a graph that breaks it and green otherwise, and the two backends' remaining throws named as
   unreachable backstops.

### Done when

- None of the seven rules appears in either backend, and `graph/validate.ts` states each once. It
  read "six" until step 1 found the seventh: a ladder over a texture with no contents, refused by
  WebGL 2 and by nothing on WebGPU.
- A texture with a `source` and no `data` gets one answer, and the same answer on both backends.
- `npm test`, `npm run type-check` and `gate:browser` are green, with the recording contract at
  **18 of 18** — it read 16 of 16 when this item was written and two presets have arrived since,
  `core-blend` at item 11 and `core-count` at item 2 — and the commit says the card gate was not
  re-taken.

**Verified on 2026-09-11, line by line, with what satisfies each.**

| line | what satisfies it |
| --- | --- |
| none of the rules appears in either backend, and `graph/validate.ts` states each once | `shapes(graph)` at the end of `validate` holds six; a grep for each sentence over both backends returns nothing. Throw sites fell 22 to 16 in `gpu/webgpu.ts` and 43 to 36 in `gpu/webgl2.ts`. Two refusals stayed in WebGL 2 on the item's own escape clause — a multisampled depth and a depth-format texture being a renderbuffer — because both are that backend's capability answers and not rules about a description |
| a texture with a `source` and no `data` gets one answer, the same on both backends | `data \|\| source`, settled at step 1: a description is refused for what it says, not for how far its fetch has got. Two WebGPU tests were red on the tree as it stood and the two matching WebGL 2 tests were green the moment they were written |
| `npm test`, `type-check` and `gate:browser` green, the recording contract at 18 of 18, and the commit says the card gate was not re-taken | 923 tests passing against 894 at the start of the day; type-check green; `4 of 4 browser gates`, `18 of 18 agree`, `28 of 28 draws`. **The card gate was not re-taken and this item did not need it** |

**What the gates could not see.** `gate:browser` draws frames that *pass*, so it cannot tell a rule
that now fires on both paths from one that fires on neither — step 3's per-rule probe is what closes
that, and it closes it for the six moved rules and nothing else. And the probe is a reading on this
tree: it says each rule has an independent test today, not that the next rule added will.

### Landed on 2026-09-11, step 1: a description is refused for what it says, not for how far its fetch has got

**The divergence, measured off a test rather than read off the source, which is what the step asked
for.** A texture carrying `source` and no `data` — the description a build hands over before its
fetch comes back — was **refused by WebGL 2 and drawn by WebGPU**, at both rows the table marks. Two
new tests against the WebGPU backend went red on the tree as it stood, by name:

- *is refused where its contents are only an address yet* (`tests/renderer-webgpu.test.ts`, the
  frame's own size)
- *giving it contents that are only an address yet* (`tests/renderer-multisample.test.ts`, several
  samples a pixel)

and the two matching tests against WebGL 2 were green the moment they were written, because that
backend had always read both fields.

**The answer is `data || source`, and the reason is the package's own claim.** The contradiction in
both rules — contents that arrive once against a texture remade on every resize, and contents against
a texture nothing may write into from outside — is in the words of the description and not in the
bytes. Reading `data` alone made the answer depend on *when* it was asked: the same description
refused after its fetch and drawn before it. A frame that can be refused before a driver sees it
cannot have a refusal that waits for a fetch. The reasoning is written at `gpu/webgpu.ts`'s size
refusal, which is the site that changed, with a pointer at the WebGL 2 site; both move into
`graph/validate.ts` at step 2 and the reasoning moves with them.

**The wording is one sentence now**, and it is WebGL 2's fuller one: *contents and the frame's own
size, which is thrown away on a resize*. WebGPU's stopped at *the frame's own size* and said nothing
about why.

**The measurement after.** `npm test` 906 passing, up from 902 before this step and 894 before
item 2; `npm run type-check` green. No gate that draws was run and none was needed: this step moves a
predicate and a message, and `gate:browser` at 4 of 4 belongs to step 2, which is where calls could
move. **The card gate was not re-taken.**

**The reading has moved and two things came with it.**

- **The line numbers are all wrong now.** The six refusals are `gpu/webgl2.ts:555-594` against the
  table's 424-470, and `gpu/webgpu.ts:700-757` against its 730-777. The predicates are as the table
  says.
- **There is a seventh rule and the table does not list it.** `gpu/webgl2.ts:565` refuses
  `mips && !data && !source` — *a ladder and no contents to build it from* — and **WebGPU has no
  such refusal at all**, so a WebGPU frame asking for a ladder over a texture with nothing in it is
  built rather than refused. That is the same class of defect as the two settled here and it is not
  step 1's, so step 2 moves seven rules rather than six, and its own text now says so.

**What would change the answer** for the pair settled here is a `source` that could resolve to
nothing, which would make it a request rather than a declaration. Today a resource carrying one
declares that its contents exist.

### Landed on 2026-09-11, step 2: six rules have one home, and a seventh already had it

**`graph/validate.ts` states each once**, in a `shapes(graph)` pass at the end of `validate`, and both
backends lost their copies. A rule there fires before either builds anything: the WebGL 2 path calls
`validate` directly and the WebGPU path reaches the same function through `submit/plan.ts:56`.

**The throw-site count, which is the measurement the step named:**

| backend | before | after |
| --- | --- | --- |
| `gpu/webgpu.ts` | 22 | **16** |
| `gpu/webgl2.ts` | 43 | **36** |

Six gone from WebGPU and seven from WebGL 2 — the difference being the shown-resource duplicate,
which that backend held and WebGPU held in different words.

**`gate:browser` at 4 of 4, with the recording contract at 18 of 18 and the corpus at 28 of 28
draws**, which is what says the calls did not move: every preset's call stream is the one it had, the
double against the device, after seven refusals left each backend. `npm test` 906 passing,
`type-check` green. **The card gate was not re-taken**, and the item's `Done when` says it need not
be.

**It moved six and not seven, and finding out why is the finding.** *A shown resource the frame does
not declare* is in the item's table as appearing in both backends, "same". It does — and it was also
already in `validate`, in the handle safety net at the top: `wantsResource(graph.present, 'texture',
'presents')` has been refusing it as *presents resource N, which it does not declare*, covering both
the undeclared index and the declared-but-not-a-texture case. **So that rule had three homes in three
wordings**, and the right one was already there. The two backend copies are deleted rather than
moved, and one test that asserted a backend's wording now asserts the surviving one.

**Where two predicates differed, the broader one moved, because each was a narrowing of one rule.** A
ladder is refused over a texture a pass writes: WebGPU counted a storage texture among those and
WebGL 2 counted only an attachment. A storage texture is written every frame, so a ladder over one is
as stale as a ladder over an attachment — and WebGL 2's narrower form was unreachable there rather
than deliberate, since that backend refuses a storage texture outright for want of compute. The
multisample-bound rule is the same pair for the same reason.

**Two refusals stayed in WebGL 2 deliberately**, which is the item's own escape clause used. A
**multisampled depth** says "this backend keeps one" and means it: WebGPU draws one, so that is a
capability answer belonging to the backend that lacks the power. A texture in a depth format being a
renderbuffer rather than a colour texture is the same shape of thing. Neither is a rule two backends
could disagree about.

**What this could not check.** No gate reads whether a refusal is *reachable* from both backends —
`gate:browser` draws frames that pass, so a rule that now fires on neither path would look exactly
like a rule that fires on both. Step 3's independent tests are what close that, and they are the
reason step 3 exists.

### Landed on 2026-09-11, step 3: each of the six is red for its own rule, proved one rule at a time

**`tests/graph-resource-shapes.test.ts`, seventeen tests, importing no backend and no device.** Each
holds a graph sound but for the one field it bends, and each is paired with the same graph minus the
fault, which must pass — a test that only ever sees a throw cannot tell a rule from a function that
throws at everything.

**Measured by disabling one rule at a time** rather than asserted. With each rule's condition
replaced by `false` in `graph/validate.ts`, one rule per run:

| rule disabled | independent tests red | red in all | the per-backend files that also fell |
| --- | --- | --- | --- |
| a ladder over a texture a pass writes | 2 | 5 | `renderer-mips`, `renderer-multisample`, `renderer-webgl2` |
| a ladder with no contents | 1 | 2 | `renderer-webgl2` |
| contents and several samples | 2 | 5 | `renderer-multisample`, `renderer-webgl2` |
| several samples bound to a shader | 2 | 4 | `renderer-multisample`, `renderer-webgl2` |
| several samples shown | 1 | 4 | `renderer-multisample`, `renderer-webgl2` |
| contents and the frame's own size | 2 | 6 | `renderer-webgl2`, `renderer-webgpu` |

**Never fewer than one**, so no rule in `validate` is now enforced only by a test that came with it,
and the right-hand column says each rule is still reached through a backend as well as directly.
`npm test` 923 passing, up from 906; `type-check` green. **The card gate was not re-taken** and no
gate that draws was run: this step adds a test file and changes no library code.

**The step asked for something that turned out not to exist.** Its measurement named "the two
backends' remaining throws named as unreachable backstops", expecting the copies to stay as guards
the way `gpu/select.ts` describes for the read-write storage buffer. Step 2 deleted all seven
instead, so there are none to name — and what guards a caller who skips `validate` is that there is
no way to skip it: the WebGL 2 path calls it and the WebGPU path reaches it through `submit/plan.ts`.

**A mutation probe is only as good as its mutation**, which is worth recording because the first one
here was wrong. Falsifying a guard by turning `if (a || b)` into `if (false && a || b)` leaves
`(false && a) || b`, so the rule still fired and the probe read zero red across all six — a green
that looked like insensitive tests and was a broken probe. Replacing the whole condition with
`false` is what the numbers above come from.

**What would change the answer.** If one of the six turns out to be genuinely backend-specific — a
rule about what a renderbuffer can do rather than about what a description says — it stays in that
backend with its own reason written above it, and the item closes having moved five.

---

## Item 5 — the stale-path allowlist can only grow, and all five of its rows are now dead

**Opened on 2026-09-10, out of the same audit.** `tests/docs-paths.test.ts` walks every path the
documents name and fails on one that does not resolve. It carries `ALLOWED_ABSENT`, five paths that
do not resolve on purpose, and it already guards one half of that list: "Each entry is asserted still
absent, so an allowlist row that a real file grows under is flagged for removal rather than left
hiding a fresh stale path behind it."

**The other half is unguarded, and every row has now fallen through it.** A row is asserted absent
and never asserted *cited*, so a row survives after the sentence that named it is deleted. Of the
five rows at `tests/docs-paths.test.ts:56-60`, **no scanned document cites any of them**, checked by
grepping every markdown file the gate reads.

**The five are written below without backticks, deliberately.** This entry names them in order to say
they are dead, and a backtick is how this repository's documents name a file a reader should go and
look at. `tests/docs-paths.test.ts` reads a backticked path as a reference and would flag all five
the moment the allowlist stopped carrying them — which is exactly what it did when step 1 emptied the
list. A queue recording a death is not a signpost.

- main.js — the row says it is "a file the reader creates in `docs/EXAMPLES.md`'s walkthrough".
  That walkthrough now writes `main.ts`, at `docs/EXAMPLES.md:14`, `:58` and `:63`.
- docs/TESTING.md — the row says it is "cited by ROADMAP item 1's phone row". The item 1 that
  reference was written against is long gone, and the item 1 that replaced it — the frame declaration
  reader — had no phone row either and has itself now landed and been deleted. The citation resolves
  to nothing.
- host/loop.ts — the row credits "RoadToPureEngine §7 and ROADMAP item 39". Neither reference
  resolves: the first document was deleted at 0.3.0, and the item number belongs to the queue that
  was deleted with it rather than to this file, whose items run 1 to 18.
- components/ui/WgslRefusal.tsx and public/shaders/build/manifest.json — both rows say they are
  website paths "RoadToPureEngine §3 row 12 names", and that document was deleted at 0.3.0.

**Why it stands on this package's own merits.** A gate that cannot fail for the thing it exists to
check is the defect `CONTRIBUTING.md` names as worse than no gate, and this is that defect's quiet
half: the list is the gate's only escape hatch, it grows by one whenever a document is edited, and
nothing shrinks it. Five dead rows is five paths that could go stale for real without the gate ever
saying so.

### Steps

1. **Landed on 2026-09-11, together with step 2** — see below for why they could not be separated.
   Assert every allowlist row is still cited by a document the gate reads, beside the assertion
   that it is still absent, so a row outlives its sentence by one commit rather than indefinitely.
   **The measurement**: the new assertion red on all five rows as they stand, and the count of rows
   after.

   **One wrinkle, and it is this entry's own doing.** The five paths are named above in backticks, so
   this file now cites all five and a naive citation check would go green on the strength of the
   finding that filed it. The assertion has to exclude this file — a queue recording that a path is
   dead is not a document teaching a reader where it lives, which is the same reason
   `tests/docs-paths.test.ts:46` already excludes the deleted register — or the rows have to be named
   here without backticks. Whichever, the step's first act is to make the check red.
2. **Landed on 2026-09-11 in the same commit as step 1.** Delete the five rows and whatever of them
   the assertion still wants, with main.js either removed or corrected to `main.ts` on the reading
   that `docs/EXAMPLES.md` no longer names it.
   **The measurement**: `npm test` at its new count with `tests/docs-paths.test.ts` green, and the
   allowlist's length before and after.

### Done when

- `tests/docs-paths.test.ts` fails for an allowlist row nothing cites, shown by adding one and
  watching it go red.
- `ALLOWED_ABSENT` holds only rows a scanned document still names.
- `npm test` and `npm run type-check` are green.

### Landed on 2026-09-11, both steps in one commit, and the wrinkle this entry predicted came true

**The two steps could not be separated, and that is a correction to the plan rather than a shortcut.**
Step 1 adds an assertion that goes red on all five rows; step 2 deletes them. Landing step 1 alone
would put a red `npm test` in the history, which `CLAUDE.md` forbids at every step. So they are one
commit, and the measurement each step named is taken and recorded here separately.

**Step 1's measurement, the assertion red on all five as they stood**, naming each:

```
these allowlist entries are cited by no document this gate reads, so nothing needs them:
main.js
docs/TESTING.md
host/loop.ts
components/ui/WgslRefusal.tsx
public/shaders/build/manifest.json
```

**Step 2's measurement: `ALLOWED_ABSENT` went from five rows to none**, and `npm test` from 923 to
**925** passing — the two new tests being the citation check and its negative half. `type-check`
green. No gate that draws was run and none was needed.

**The `Done when`'s first line, proved by doing it.** A row nothing cites — lib/gone/vanished.ts,
written bare here for the reason the five above are — added to the list, and the gate goes red
naming it:

```
FAIL tests/docs-paths.test.ts > keeps the allowlist honest the other way: every named absence is still cited
these allowlist entries are cited by no document this gate reads, so nothing needs them:
lib/gone/vanished.ts
```

**The wrinkle this entry predicted happened exactly.** Emptying the list turned this file's own five
backticked paths into five stale references and the path check went red on `ROADMAP.md` itself, five
rows, no other document. They are written without backticks now, with a sentence above them saying
why: a backtick is how this repository names a file a reader should go and look at, and a queue
recording a death is not a signpost. The citation check excludes this file for the same reason, and
only from *citing* — the roadmap is still walked for stale paths like every other document.

**An empty allowlist is not a target.** A row is legitimate where a document must name a path
deliberately not in this repository; what was missing was the second check, and both are now at the
bottom of the file: still absent, and still cited by something other than the queue.

**What this could not check.** The citation check reads the paths this gate already extracts, so a
document naming a path in a shape the extractor does not read — inside a fenced code block, say —
counts as not citing it. That is the same blind spot the path check has always had and this does not
widen it, but a future row justified by a citation in a fence would read as dead.

---

## Item 6 — one projection, written four times as literals, held by nothing

**Opened on 2026-09-10, out of the same audit, and it is the closest thing in this tree to the defect
that prompted item 3.** That defect was two perspective projections in two packages writing clip
depth into different ranges with nothing catching it. Inside this tree the projection is written in
three forms, and they agree today:

- `scene/maths.ts:174`, `mat4.perspective`, whose header says the depth output "runs zero at the near
  plane to one at the far plane".
- `fixtures/capability-fixtures.ts:385`, `:505`, `:585` and `:649`, four identical sixteen-number
  literals: `[1.7320508, 0, 0, 0, 0, 1.7320508, 0, 0, 0, 0, -1.1111111, -1, 0, 0, -0.5555556, 0]`.
- `examples/instanced-cubes/main.ts:96-107`, the same projection written inline in WGSL as
  `far / (near - far) * view.z + far * near / (near - far)` over `-view.z`.

**The reading.** Evaluating `mat4.perspective(Math.PI / 3, 1, 0.5, 5)` and rounding each entry to
seven decimals prints those sixteen numbers character for character. So the four fixture literals
are that call's output, copied. Nothing asserts it: no test names both, and the fixtures import
`mat4` already for their rotations.

**Why the literal is not simply wrong.** `CONTRIBUTING.md` says a test suite rewritten alongside the
code it checks cannot catch a mistake in that code, and a fixture that calls
`mat4.perspective` moves whenever `mat4.perspective` moves, which is the weaker check. The defect is
not the literal. **The defect is that the agreement is unasserted in either direction**: if
`mat4.perspective` were changed to write depth from minus one to one, the module's own tests would be
rewritten with it, these four fixtures would keep the zero-to-one numbers, and the two would disagree
silently — which is precisely what happened across the two packages.

**Why it stands on this package's own merits.** Every capability here has a fixture some gate draws,
and the fourth invariant in `docs/ARCHITECTURE.md` is that no capability's only proof is that the
picture still looks right. Four presets are aimed by a matrix that no gate ties to the arithmetic
this package publishes.

### Steps

1. **Landed on 2026-09-11**, reading below, and against `mat4.perspective` rather than
   `mat4.pack(mat4.perspective(...))` — the step named the wrong side of a float32 boundary and the
   reading says why. One test asserting the fixture literal equals the projection's output, keeping
   the literal so the check stays independent and naming the projection's arguments where it is
   stated. **The measurement**: the test red when either side is changed alone, green on
   the tree as it stands, and `npm test` at its new count.
2. **Landed on 2026-09-11 as the exemption**, reading below. The same for the inline WGSL in
   `examples/instanced-cubes`, or the reason it is exempt written above it — its `fov`, `near` and `far` are its own and only the convention is shared. **The
   measurement**: whichever lands, the depth convention stated once in that file with a pointer to
   `scene/maths.ts` rather than restated.

### Done when

- A test names both the fixture literal and `mat4.perspective` and fails when either moves alone.
- The four literals are one constant or four with one assertion over them, rather than four
  unrelated arrays.
- `npm test` and `npm run type-check` are green, and `gate:browser` is green at 4 of 4 with the
  recording contract at **18 of 18** — it read 16 of 16 when this item was written and two presets
  have arrived since — which is what says the four presets still draw the same picture.

**What the audit found about depth, and it is the good news.** Every place in this tree that states
or assumes a clip depth range agrees with `scene/maths.ts`. The four fixture literals carry
`-1.1111111` and `-0.5555556`, which is zero-to-one. `examples/instanced-cubes` writes the
zero-to-one form and its comment says so. `docs/API.md:377` and `README.md:136` both say zero to one.
`gates/translate.mjs:198` remaps out of it deliberately — "WebGPU's depth range is [0, 1] and GL's is
[-1, 1]" — and the baked artifact carries that remap 12 times with no `gl_Position.yz` negation left
in it, while the two hand-authored vertex stages under `fixtures/source/glsl/handwritten/` carry the
z-only line and `tests/translate-build.test.ts:98` holds them to the artifact. **Nothing in this tree
assumes a range this package does not write.**

### Landed on 2026-09-11, and the step named the wrong side of a float32 boundary

**One constant, `AIMED_PROJECTION` in `fixtures/capability-fixtures.ts`**, shared by the four presets
that were carrying a copy each, and `tests/scene-projection.test.ts` holds it to `mat4.perspective`.
Six tests, importing no backend and no device. `npm test` 925 to **931** passing, `type-check` green,
`gate:browser` 4 of 4 with **18 of 18** agreeing call for call and `28 of 28 draws` — the four
presets draw what they drew, which they must, since the constant holds the same sixteen numbers they
each held.

**Red when either side moves alone, which is the measurement step 1 named.** Proved by moving each:

| what was changed, alone | tests red |
| --- | --- |
| the fixture literal's depth pair flipped to the minus-one-to-one form | **3** |
| `mat4.perspective` changed to write minus one to one | **2** |

**Step 1 said to compare against `mat4.pack(mat4.perspective(...))` and that is wrong by one digit.**
`pack` returns a `Float32Array` — the view the card reads — so `far / (near - far)`, which is
`-1.1111111` in the arithmetic rounded to seven decimals, comes back as **`-1.1111112`** through
float32. The literal is the arithmetic's, which is the right choice: it is what `scene/maths.ts`
publishes and what a reader comparing the two would compute. Had the step been followed as written,
the check would have been red on a tree where nothing was wrong. The buffer's own view is not
ignored — a second test holds `pack`'s output to the literal within a float32's precision, and
asserts the one entry that differs, so the boundary is recorded rather than stepped around.

**The four presets are not the four a reader would guess**, and the item named them by line number
only. They are `core-depth`, `core-multisample`, `core-report` and `core-stencil`. `core-geometry`
draws the same grid `core-depth` does and is aimed by no projection at all; `core-report`, which
reads a count back, is aimed by this one. The names are asserted, so a preset gaining or losing the
projection is a red gate naming which. `core-blend` and `core-count` are deliberately absent: both
were written without a projection so that this item's four copies did not become five or six.

**Step 2 closed as the exemption, stated rather than omitted.** The inline WGSL in
`examples/instanced-cubes/main.ts` has its own `fov`, `near` and `far` and shares no number with
anything, so there is nothing to tie. What it shares is the convention, and that is now named once
above the arithmetic with a pointer to `scene/maths.ts` and a sentence saying which two entries of
`mat4.perspective` the clip z is a multiplied-out form of.

**What this could not check.** The assertion covers the constant and the four presets that import it;
a fifth preset pasting the sixteen numbers again would leave it green, which is why the preset names
and the count are asserted beside it. And nothing here ties the *example's* projection to anything —
that is the exemption, and it rests on a comment rather than on a gate.

---

## Item 7 — three documents state something this tree does not do

**Opened on 2026-09-10, out of the same audit.** `tests/api-signatures.test.ts` holds `docs/API.md`
to the door by member and `tests/docs-code.test.ts` compiles every fenced block, so what a document
*calls* is gated. Neither reads prose. These three are prose, each checked against the tree and each
wrong in a way a reader would act on.

**One: `CONTRIBUTING.md` says this repository has no queue.** Under "How work is tracked" it reads
"**In the issue tracker and in commit messages.** There is no queue in this repository," and it links
no roadmap. `CLAUDE.md` says the opposite — "A queue exists again and it is `docs/ROADMAP.md`",
restarted on 2026-08-27 — and this file's own opening says why it came back. `CONTRIBUTING.md` was
last touched on 2026-08-27, the same day, so the sentence was true when written and the edit that
restarted the queue did not reach it. A contributor who reads the file `CLAUDE.md` points at for
"the rules that are not negotiable" is told this file does not exist.

**Two: `docs/ARCHITECTURE.md`'s layer table understates what three layers import.** Its "may import"
column is prose and `tests/import-graph.test.ts` does not enforce it — that test enforces `graph/`
importing nothing, a producer reaching no backend, the DOM rule and the loop rule, and none of them
is this table. Three rows disagree with the tree:

- `scene/` is given `graph/`, and `scene/scene-view.ts:34` imports `Arena` and `Handle` from
  `resource/arena.ts`.
- `host/` is given `gpu/`, and `host/surface.ts:12` imports `BackendName`, `FrameGraph` and
  `UniformValue` from `graph/types.ts`.
- `toy/` is given `graph/`, and `toy/frame.ts:17` imports `uniformBindingOf` from
  `wgsl-binding.ts` while `toy/reflect.ts:31` imports `wgslUniformFields` from
  `wgsl-layout.ts` — a value import in the first case.

**The table also has no row for the four root-level modules at all**, which are `wgsl-layout.ts`,
`wgsl-binding.ts`, `wgsl-references.ts` and `shader-geometry.ts`, plus `deprecate.ts`. They ship,
`toy/` imports two of them, and a reader looking up which layer they belong to finds nothing.

**Three: `docs/FIGURE-FORMAT.md` says one item here is waited on and there are two.** It reads "One
item is queued here" and "**The counting stencil is the one thing the figure work waits on here.**
Nothing else in that repository's plan reaches this one." This file's own ladder, re-read on
2026-09-10, says otherwise: the row that closes the duplication between the two packages "needs from
here is item 3". That document was last touched on 2026-09-08 and the ladder moved twice after it.

### Steps

1. **Landed on 2026-09-11.** `CONTRIBUTING.md`'s "How work is tracked" says what is true, which is that `docs/ROADMAP.md`
   is the queue and `git log` is the record of what landed. **The measurement**: the section before
   and after, and `tests/docs-paths.test.ts` green over the new link.
2. **Landed on 2026-09-11**, and the walk found more wrong than the reading did — see below.
   `docs/ARCHITECTURE.md`'s table names every edge the tree has, with a row for the root-level
   modules. **The measurement**: the table's "may import" column read off a walk rather than written,
   and every row of it true on the tree the day it lands.
3. **Landed on 2026-09-11**, as both: it names the two and defers the count. `docs/FIGURE-FORMAT.md`
   names both items or defers to this file for the count. **The
   measurement**: the two documents naming the same set of items, read side by side.

### Done when

- No sentence in `CONTRIBUTING.md`, `docs/ARCHITECTURE.md` or `docs/FIGURE-FORMAT.md` states
  something a reader can check against the tree and find false.
- `npm test` and `npm run type-check` are green.

**What would make step 2 stick rather than rot again.** The table is prose about import edges and a
walk already exists in `tests/import-graph.test.ts`. Holding the table to that walk is a separate
piece of work and is filed below as a candidate rather than folded in here, because it is a gate and
not a correction.

### Landed on 2026-09-11, and the layer table was wrong in five rows rather than three

**All three documents say what a reader can check.** `npm test` 931 passing and `type-check` green,
both unchanged — this item touches three markdown files and no code. `tests/docs-paths.test.ts`,
`tests/api-signatures.test.ts` and `tests/docs-code.test.ts` are green over the edits, which is what
holds the new `docs/ROADMAP.md` link in `CONTRIBUTING.md`.

**Step 2's measurement, taken as the step said: read off a walk rather than written.** Every relative
`import` and `export … from` specifier in every `.ts` file of these folders, recorded by which folder
it crosses into. The result is the table, and **five rows were wrong rather than the three this entry
named**:

| row | the table said | the tree says |
| --- | --- | --- |
| `submit/` | `graph/`, `resource/`, `pipeline/` | `graph/`, `resource/` (types only), **`toy/`** — and **no `pipeline/` at all** |
| `trace/` | `graph/` | **nothing** |
| `host/` | `gpu/` | `gpu/`, **`graph/`** (types only), **`toy/`** |
| `scene/` | `graph/` | `graph/`, **`resource/`** (types only) |
| `toy/` | `graph/` | `graph/`, **the root modules** |

Four of the five understate an edge and `submit/` is wrong in both directions at once. **The
understated rows are the dangerous kind**: a reader trusting one to say a folder is reachable from
fewer places than it is will move something and find out afterwards. `gpu/` read "everything below",
which was a description of the diagram rather than of the tree; it is spelled out now, and what it
does *not* reach — `scene/` and `host/` — is worth as much, being what keeps a renderer usable
without either.

**Two rows were added**: the root modules, which ship and which `toy/` imports two of, and `index.ts`,
which reaches every folder but `pipeline/` and `submit/`. **A type-only edge is marked**, because it
emits nothing at run time and so costs no download and cannot make a run-time cycle, while still
being a compile-time dependency a reader tracing one needs to see.

**Step 3 closed as both halves.** `docs/FIGURE-FORMAT.md` said the counting stencil was the one thing
waited on and it was one short: the ladder's maths-duplication row needed **item 3**, the `./maths`
door, which landed on 2026-09-10, beside **item 2**, which landed on 2026-09-11. Both are named, and
the document now defers the count to this file rather than carrying a number of its own — a number
there goes stale the next time either plan moves, which is exactly how it went stale.

**What would make step 2 stick rather than rot again is still not done.** The table is prose about
import edges and `tests/import-graph.test.ts` already walks the tree; holding the table to that walk
is a gate rather than a correction and stays a candidate below. **So this row is true on the day it
landed and nothing stops it drifting again**, which is the honest limit of this item and the reason
the column is dated in the document itself.

---

## Item 8 — a number in `gates/translate.mjs` belongs to the change that was rejected

**Opened on 2026-09-10, out of the same audit, and it is the one finding that is a wrong measurement
rather than a stale one.** `gates/translate.mjs:192-215` explains why naga's Y negation is stripped
and licenses the decision on a reading: "**Measured on an RTX 5080 before and after.** With the
negation: `core-scene` differed from its WebGPU frame on 344,146 of 1,440,000 channels, worst channel
244 [...]. Without it: **0 of 1,440,000 channels differ**, on all three scene presets. That
convergence is what licenses this."

**The commit that landed the strip records different numbers.** `git show 3324f56` — "item 107: the
scene tier agrees on a card" — carries:

```
  before   core-scene      worst 244, 344,146 of 1,440,000 channels differ
  after    core-scene      worst 1,      11 of 1,440,000 channels differ
  after    core-draw-list  worst 1,      36 of 1,440,000 channels differ
  after    core-material   worst 1,      18 of 1,440,000 channels differ
```

and it says where the zero came from: "Removing the readback flip instead was tried and rejected,
though it converged to a literal 0 of 1,440,000." **So the 0 of 1,440,000 belongs to the alternative
that was rejected, and the comment attributes it to the change that landed** — over all three scene
presets, where the commit records 11, 36 and 18 on those three. `CHANGELOG.md:79-80` has it right:
"the difference across the two backends fell from 344,146 channels to 11."

**Why it stands on this package's own merits.** "Never quote a number a gate did not produce" is the
first rule about numbers in both `CLAUDE.md` and `CONTRIBUTING.md`, and this is its exact failure:
a real reading, from the right machine, attached to the wrong change, and then used as the licence
for a decision. A session reading that comment believes the two backends converge to zero on a card
and would read the 11 a re-take gives it as a regression.

### Steps

1. **The comment quotes the commit's own after-numbers**, 11, 36 and 18 of 1,440,000 at worst
   channel 1, and says separately that the rejected alternative is what converged to zero and why it
   was rejected anyway. **The measurement**: the comment before and after against
   `git show 3324f56`, which is the reading it should have carried.

### Done when

- `gates/translate.mjs`'s licence paragraph names the numbers the landed change earned.
- No other file attributes the literal zero to the strip. `docs/DEVICES.md`'s 2026-08-26 row is
  clear already: its `0 of 1,440,000` is on the *gradient*, not on a scene preset.
- `npm test` and `npm run type-check` are green.

**What this cannot do without a card.** It is a correction from the record and not a re-measurement.
`gate:card` needs a desktop session and a real graphics card, so nothing in an unattended run can
re-take 11, 36 or 18 — the commit and `docs/DEVICES.md` are the only sources, and the step says so
rather than implying a fresh reading.

### Landed on 2026-09-11, with the re-measurement the entry above said it could not have

**The sentence above was true when written and stopped being true the same day.** `gate:card` was
re-taken with Siva present, and it reproduced the three numbers exactly: `core-scene` 11,
`core-draw-list` 36, `core-material` 18 of 1,440,000, all at worst channel 1, over two runs. So the
correction rests on a fresh measurement as well as on `git show 3324f56`, and the comment says so
and points at [DEVICES.md](DEVICES.md) for the reading.

**`gates/translate.mjs`'s licence paragraph now quotes the three numbers the landed change earned**,
and says separately that removing the *readback flip* is the alternative that converged to a literal
0 of 1,440,000, and that it was rejected anyway — handing rows back top-first is correct for every
source language, `tests/renderer-webgl2.test.ts` pins it against a bottom-up driver frame, and
removing it would have fixed translated shaders by breaking hand-authored GLSL.

**Two things were added beyond the step's text, both because the re-take made them worth saying.**
That worst channel 1 is two hardware compilers folding the same arithmetic apart rather than a
residual mirror, so a reader does not go looking for one. And that a session seeing 11, 36 and 18 on
a re-take has found nothing wrong — which is the exact harm the wrong number did, since it would
have had an honest re-take read as a regression.

**No other file attributed the zero to the strip**, checked by grepping every `.md`, `.mjs` and
`.ts` in the tree for `0 of 1,440,000`. The other occurrences are this entry's own text,
`docs/DEVICES.md`'s two *gradient* readings, and the new baseline line at the top of this file,
which is also the gradient. `CHANGELOG.md:117` was already right: "the difference across the two
backends fell from 344,146 channels to 11."

**Measurements.** `npm test` at 880 over 75 files and `npm run type-check` clean, both unchanged —
this edits one comment in a gate script and no test reads it. **The number that matters is the card's
and it is above**, taken twice on `nvidia / blackwell` on 2026-09-11.

---

## Item 9 — does the library choose the backend, or does the caller? Three files state two answers and a reading now depends on which

**Opened on 2026-09-11, out of reading 7 of the campaign above, and it is the open question already
in this file promoted to an item.** It was a question while nothing waited on it. Item 12 now does,
so the question has to close before that item can be written, which is what makes it an item rather
than a section.

**The reading, re-verified on 2026-09-11.** `gpu/select.ts` opens by saying which backend draws a
frame is "answered inside the library rather than by the caller naming one".
`gpu/renderer.ts:114` opens the other way — "One backend, named by the caller rather than worked out
here" — and `createFrameRenderer` carries that out: its only branch, at
`gpu/renderer.ts:134`, tests `options.backend === 'webgpu'`, so a caller passing neither `backend`
nor `device` falls to the
`else` arm and gets `createWebGL2Backend`. **Nothing on the door runs a selection for a caller and
nothing builds the record a selection is read against.** `resolve` takes a `DeviceProfile`, and the
only two `DeviceProfile` values in this tree are hand-built — `tests/capability-wiring.test.ts:38`
and `examples/compute-field/main.ts:177`. `probe()` returns `ProbeFacts`, which carries a
`DeviceReport` per backend and not a `ReadonlySet<Capability>`, so it is not that record either. The
four steps a caller must take are its own: gather the offering, call `selectBackend`, call
`requestWebGPUDevice`, pass both back in.

**The two published documents still disagree**, which this file recorded on 2026-09-10 and which
nothing has changed. `docs/GUIDE-backends.md:3-4` says "You never name a backend."
`README.md:110-112` says "**A renderer uses WebGL 2 unless you give it a WebGPU device.**" The README
describes what the code does.

**Why it stands on this package's own merits.** A stated intent the code does not carry out is this
package's own inconsistency, and here it is stated in four places with two answers, one of them in
the module header that exists to record the decision. `CLAUDE.md` says a decision goes into the code
at the point of the decision; this decision is at the point of the decision twice, in opposite
directions. **It is also not a missing convenience**: the pure selection exists, is exported, and is
tested. What is absent is the join, and whether the join should exist at all is the question.

### Steps

1. **Answer it, in `gpu/select.ts` and `gpu/renderer.ts` at the point of each decision**, with what
   was decided, how to reverse it, and what would change it. **The measurement**: the two headers
   before and after, and the answering sentence quoted in the commit — a decision step, whose
   measurement is the reading and not a number.
2. **`docs/GUIDE-backends.md` and `README.md` say the same thing as each other and as the code.**
   **The measurement**: `npm test` at its count (866 over 73 files on 2026-09-11), `npm run
   type-check` clean, `tests/docs-paths.test.ts` green, and the two passages read side by side.
3. **Write into item 12 which branch it is building**, since that item's shape is this item's
   output. **The measurement**: item 12's text edited to the branch taken, and the other branch
   struck rather than left standing.

**All three landed on 2026-09-11**, in the commit this paragraph is part of. `npm test` at 866 over
73 files and `npm run type-check` clean; `gate:browser` was not run, and the reason is that this
change adds no export, alters no call and draws no picture — it is four doc comments and two
document passages, and the gates that read documents are inside `npm test`. `gate:pack` was not run
for the same reason: the export surface did not move, which the unchanged count of 69 names in the
previous commit's reading is the baseline for.

### Done when

- `gpu/select.ts` and `gpu/renderer.ts` state one answer, each with its reversal and its trigger at
  the point of the decision.
- No sentence in `docs/GUIDE-backends.md`, `README.md`, `gpu/select.ts` or `gpu/renderer.ts`
  contradicts another on who names a backend, read side by side by someone who did not do the work.
- Item 12 names the branch it is building and carries only that one.
- `npm test` and `npm run type-check` are green.

**What would change the answer.** If the answer is that the caller chooses, then `gpu/select.ts`'s
header is the wrong one, item 12 shrinks to one refusal and two corrections, and this file gains a
line saying the library offers a selection a caller may run rather than running one. If the answer
is that the library chooses, item 12 is a door addition and `gpu/renderer.ts`'s header is the wrong
one. **Correcting the guide alone would settle it by default**, which is why this is an item and not
a line in item 7.

### Answered on 2026-09-11, and the item landed with the answer

**The library answers the questions and the caller owns the things.** Which backend draws a frame is
a reading over data, so it is this package's to answer, the same way `cost`, `refusal` and `validate`
are. A `GPUDevice` is a resource with a lifetime, so it is the caller's to own, the same way the
canvas, the frame and the loop already are. The decision is written in `gpu/select.ts`'s header with
its reversal and its trigger, and `gpu/renderer.ts`'s is scoped to say what it actually governs.

**Neither header was wrong, which is why both were written.** They describe two layers and each was
phrased as though it were the whole door. `createFrameRenderer` is the primitive: it builds a
backend, and building one needs the answer already in hand, so naming it there is correct *there*.
`gpu/select.ts` describes the package's posture, which is that readings are the library's. Scoping
the two is the whole of the correction, and it means the missing door is **added over** the primitive
rather than replacing it — which is what keeps a caller that already knows which backend it wants
able to build that one without a round trip.

**What decided it was the default, not the ergonomics.** A caller passing neither `backend` nor
`device` falls to `gpu/renderer.ts:134`'s `else` arm and gets WebGL 2 on every machine, including one
whose adapter would have come back. **That is the worse backend chosen by silence rather than by a
reading**, and no one would choose it as a default; it is what falls out of a primitive being the
only door.

**The device is the half that nearly went the other way, and the tree decided it.**
`requestWebGPUDevice`'s own header refuses to cache — "an adapter is spent by the device it makes, so
this asks for a fresh one every time rather than holding one" — so a door that requested a device
internally would hand a page with six shader canvases six devices, and the alternative is a
module-level device, which this file already records as a property this package does not have: "No
module holds a device or an adapter, since capability lives in the data." **So the door takes a
`GPUDevice` as an optional parameter and requests one only where it is not given.** One canvas is one
call; six canvases ask once and pass the same device to each.

**Two placement constraints fall out of it and belong to item 12.** The door reaches `navigator`, so
it belongs in `host/` and not in `gpu/` — `graph/` imports nothing and `gpu/select.ts` stays pure. And
it must reach a backend through `createFrameRenderer` rather than importing one, so the dynamic-import
split survives and the standing obligation holds: a consumer drawing one fullscreen shader still does
not download the WebGPU backend.

**What the gathering half already is.** `readingOf` at `host/probe.ts:145-151` builds a `DeviceOffer`
from gathered facts and calls `selectBackend` on it, for the device report. So the join exists inside
this package and hands back a backend *name*, having dropped the `GPUDevice` it made getting there.
**Item 12 is assembly rather than new judgement**, which is the reading that makes it a small item.

---

## Item 10 — a draw naming a vertex count binds no geometry, and `resolve` and `cost` both pass it

**Opened on 2026-09-11, out of reading 1 of the campaign above. This is finding B of the spike batch,
re-measured and promoted.**

**The reading, re-verified on 2026-09-11 against this tree.** `graph/types.ts:476-479` gives three
draw forms and `drawsCorners` at `:671` is `'vertices' in draw`. `issueDraws` at
`submit/execute.ts:351` has three arms in its draw loop, and **the middle one is the only arm that
never reaches
`setVertexBuffer`**: `else if (drawsCorners(draw)) into.draw(draw.vertices, draw.instances)` at
`:375`, taken whatever `spec.geometry` names, where the indirect arm above it and the instances arm
below it both bind it. **`graph/validate.ts` has no rule over the pair**, read in full across its 234
lines: it checks that `spec.geometry` names a `vertices` resource that the frame declares, and never
that a draw in a pass on that pipeline is a form that binds it.

**What the card said, and it is another repository's reading rather than this one's.** On
2026-09-09, on a `blackwell` adapter: `Vertex buffer slot 0 required by [RenderPipeline (unlabeled)]
was not set`, then an invalid render bundle and an invalid command buffer every frame. `resolve`
answered `{ backend: 'webgpu' }` for that frame and `cost` costed it at 1 pass and 1 draw. The form
that draws is `{ instances: 1 }`, which is what that consumer's figure/gpu-frame.ts now
writes, at its line 300 — with a comment beside it saying the backend refuses the other form, and
**it does not; the
card does**, which is the whole of this item.

**Why it stands on this package's own merits.** The distinguishing claim is that a frame can be
described, costed and refused before a driver sees it, and both pure readings pass this one. This
package's comments say a description is refused by name rather than left to fail on the card —
`graph/validate.ts`'s own header says a frame that would "draw the wrong picture or one the card
would refuse at a call with a message naming a size rather than the name the description gave it" is
"stopped here first, before anything is built". **A pipeline naming `geometry` drawn by a form that
binds none is decidable from the graph alone, with no device**, which is exactly the class that file
exists for.

### Steps

1. **`validate` refuses a `{ vertices }` draw in a pass whose pipeline names `geometry`**, in words
   naming the pass's pipeline index and both halves, the way the per-draw rules beneath it already
   do. It belongs in `graph/validate.ts` because it reads the graph and nothing else, and the reason
   goes above the rule. **The measurement**: the new refusal red on a graph pairing the two and green
   on every fixture in the corpus, `npm test` at its new count against 866 over 73 files, and the
   corpus still at 24 of 24 draws with 9 WebGL 2 skips, which is what says no fixture was pairing
   them.
2. **Settle the reverse and write the answer where the rule is**: a pipeline naming no `geometry`
   drawn with `{ instances }` alone falls through `submit/execute.ts:376`'s `else if (geometry)` and
   **draws nothing at all, silently** — no call is made and no error is raised on either backend.
   **The measurement**: that arm's behaviour read off a test before anything changes, the decision
   (refuse it, or draw the backend's own corners) written at the rule, and the test green after.
3. **`docs/API.md`'s `DrawSpec` entry and `docs/GUIDE-frame-graph.md` say which form draws which
   pipeline**, since the type alone reads as three interchangeable shapes. **The measurement**:
   `tests/api-signatures.test.ts` and `tests/docs-code.test.ts` green, and `gate:browser` at 4 of 4
   with the recording contract at 16 of 16.

### Done when

- A `FrameGraph` pairing a `{ vertices }` draw with a geometry-naming pipeline is refused by name
  before any backend is built, shown by a test that names neither backend.
- The reverse pairing has one written answer and a test holding it to that answer, rather than
  drawing nothing in silence.
- `docs/API.md` and `docs/GUIDE-frame-graph.md` say which form binds geometry.
- `npm test` and `npm run type-check` are green; `gate:browser` at 4 of 4 with the recording contract
  at 16 of 16 and the corpus at 24 of 24.
- The commit says the card gate was not re-taken, and that the card message above belongs to another
  repository's session on another machine.

**What would change the answer.** If the intended reading is that `{ vertices }` on a geometry
pipeline should *bind* the geometry rather than be refused — the middle arm of `issueDraws` growing a
`setVertexBuffer` like the two either side of it — then this is a backend fix rather than a refusal,
the measurement moves to a corpus fixture drawing that pair, and `validate` gains nothing. **That
branch has to be settled in step 1 and not discovered in step 3**, because the two answers put the
change in different files.

### Landed on 2026-09-11, and neither rule turned out to be new

**The item was written as though it were adding a refusal, and it was moving two.** That is the
finding, and it makes this item item 4's shape rather than its own.

- **A corners draw on a geometry pipeline was refused by `gpu/webgl2.ts` alone**, at what was then
  `:1026`, in that backend's words — "mixes its own corners into the geometry N, which it draws from
  one buffer". WebGPU refused it not at all, built the frame, and let the card refuse it after the
  fact with a message naming neither the draw nor the pipeline, while `resolve` and `cost` passed it
  on both. **One backend already knew, and the other drew the wrong thing.**
- **An instances-alone draw on a geometry-less pipeline was refused twice**, by `submit/plan.ts` for
  WebGPU and by `gpu/webgl2.ts` for WebGL 2, in **two different sentences for one rule** — exactly
  the state item 4 opens by describing.

**Both are in `graph/validate.ts` now, stated once each.** The second kept `submit/plan.ts`'s
wording rather than gaining a third sentence, so the test that held it still holds it. The first
took a new wording that names the pipeline and the resource, in the house style of the rules beside
it, because the wording it replaced named a backend.

**What did not move, and the reason it did not.** `gpu/webgl2.ts` also refuses an *indirect* draw on
a geometry-less pipeline, and that half stayed. `drawIndirect` reads its vertex count out of the
buffer, so it is a description WebGPU draws correctly and WebGL 2 has no call for — a capability
that backend lacks rather than a shape the graph got wrong. **This is the branch item 4's own "What
would change the answer" names**, arriving here first: a rule that is genuinely backend-specific
stays in its backend. A test asserts the graph rule does not take it over.

**Step 2's reverse pairing was answered by finding it already answered.** The item said an
instances-alone draw on a geometry-less pipeline "draws nothing at all, silently". That is what
`submit/execute.ts` does with one, and it is not what a caller saw, because the rule was already
refusing it in both backends. The step landed as a move rather than a decision.

**One thing was found rather than planned, and it is the best argument the item has.**
`tests/renderer-pipeline-cache.test.ts` built its own fixture with `geometry: vertices(1)` on the
pipeline and `draws: [{ vertices: 3 }]` on the pass — **the exact invalid pairing, inside the suite
meant to catch it.** Two checks about pipeline-cache sharing had been running over a frame no card
could have drawn. The new rule turned them red and the fixture now draws `{ instances: 1 }`. A rule
that catches a mistake in this repository's own tests on the day it lands is a rule worth having.

**Measurements.** `npm test` at **880 over 75 files**, against 874 over 74 — six checks in
`tests/graph-draw-forms.test.ts`, which imports no backend and no device. `npm run type-check` clean.
`gate:pack` green, with the door unchanged at **70 run-time names** and 13 of 13 consumer checks,
which is what says this moved a rule and added no surface. **`gate:browser` at 4 of 4**, with the
corpus at **24 of 24 draws, 0 failed and 9 WebGL 2 skips**, the recording contract at **16 of 16**
and the surface gate at **21 of 21** — the numbers that say no fixture was relying on either pairing.

**The three refusal checks were shown red before they were trusted**, by disabling both rules in
`graph/validate.ts` and re-running: the three that refuse went red and the three that assert a form
is *taken* stayed green, so they fail for the rule rather than for the wording.

**The card gate was not re-taken** and cannot be in an unattended run, so the card message quoted in
the reading above is still another repository's, from another machine, on 2026-09-09.

---

## Item 11 — the WebGL 2 backend applies no blend a pipeline names, and it is able to

**Opened on 2026-09-11, out of reading 3 of the campaign above. The reading as handed over said
WebGL 2 cannot blend, and that is wrong**, which changes this item from a refusal into an
implementation. `gl.blendFuncSeparate`, `gl.blendEquationSeparate` and `gl.blendColor` are core
WebGL 2, and the backend never calls any of them.

**The reading, re-verified on 2026-09-11.** The string `blend` appears **zero times** in
`gpu/webgl2.ts`'s 1,497 lines, and zero times in `tests/support/fake-gl.ts`, so no test could catch
it either. `gpu/webgpu.ts:1576` carries a target's blend through to the pipeline descriptor as
`...(target.blend ? { blend: target.blend } : {})`. `graph/types.ts:419` declares the field —
`targets?: { format: GPUTextureFormat; blend?: GPUBlendState }[]` — and `glslFrameOf` at
`toy/frame.ts:361` spreads `...spec`, so `targets` and the blend on it survive translation intact
and reach a backend that ignores them.

**Nothing in the data names the difference.** `graph/capability.ts:41-52` lists eleven capabilities
and none is a blend. `float-blend` is not it: `gpu/select.ts:171` maps it to WebGPU's
`float32-blendable` and `:209` to WebGL 2's `EXT_float_blend`, and both are about blending a float
target rather than about whether blending happens. So `refusal` returns `null`, `resolve` answers a
backend, and the frame draws a different picture. The consumer's reading, on a card on 2026-09-09 and
not re-takeable here: an interior pixel of a stroke at opacity 0.5 read `0,0,255,128` on the card
against `127,127,255,255` on the page.

**Why it stands on this package's own merits.** §10's rule is that capability lives in the data,
never as a method one backend answers by throwing — and a silence is worse than a throw, because a
throw is at least a word. This is the one place a pipeline this package *accepts* draws a different
picture on the two backends with no refusal and no name for the difference, which is the failure mode
the package exists to prevent. It is also the fourth invariant in `docs/ARCHITECTURE.md`: no
capability's only proof is that the picture still looks right, and a blend has no proof at all here.
**And the specification argument is item 2's, which this file already accepted**: a renderer built to
the whole WebGPU core specification either expresses `GPUBlendState` on both backends it claims or
does not claim them.

### Steps

1. **Map `GPUBlendState` onto WebGL 2 and name the corner that does not reach**, written where the
   mapping lands. Most of it is a direct translation — the operations onto `blendEquationSeparate`,
   the factors onto `blendFuncSeparate`, `constant` and `one-minus-constant` onto `blendColor`. **The
   family that has no WebGL 2 form is the dual-source one** — `src1`, `one-minus-src1`, `src1-alpha`,
   `one-minus-src1-alpha` — which WebGPU itself gates behind the `dual-source-blending` feature. So
   that family is a capability in `graph/capability.ts` which `refusal` names, exactly as
   `storage-buffer-readwrite` is, and everything else is implemented. **One more corner is known now
   rather than
   found in step 2, because it changes where the refusal goes**: WebGL 2 has one blend state for all
   draw buffers, where WebGPU carries one per entry of `targets`. So a pass whose targets name
   *different* blends is the second thing this backend cannot express, and it is refused by name
   rather than drawn with whichever one was set last. **The measurement**: the count of
   `GPUBlendFactor` values mapped against the count refused, the capability added to
   `graph/capability.ts` with `WEBGPU_OPTIONAL` gaining its feature name, and the differing-targets
   refusal red on a graph that names two blends.
2. **The WebGL 2 backend applies the blend a pipeline's `targets` name**, enabled per target and
   reset with the pass, with `tests/support/fake-gl.ts` recording the calls so a test can read them.
   **The measurement**: the blend calls the double records for a pipeline naming `over`, and
   `npm test` at its new count.
3. **A fixture the two backends agree on that a missing blend would separate.** **The
   measurement**: the two pictures differing by a named number of channels before the change and
   agreeing to the single channel the corpus already holds every preset to after, `gate:browser` at
   4 of 4, and the recording contract at its new count.
4. **`refusal` answers for the dual-source family, and `docs/API.md` says what `targets[].blend`
   does on each backend.** **The measurement**: `gate:pack` and the door's export count against 69
   run-time names, since a new `Capability` member widens a published union.

### Done when

- A pipeline naming `targets[].blend` draws the same picture on both backends, to the single channel
  the corpus holds every preset to, shown by a fixture some gate draws.
- A pipeline naming a dual-source factor is refused by `refusal` by the capability's name, on any
  device without it, before either backend is built.
- `graph/capability.ts` names the dual-source capability and `gpu/select.ts` maps it on both sides.
- `docs/API.md` says what a blend does on each backend and which factors do not reach WebGL 2.
- `npm test`, `npm run type-check` and `gate:pack` are green; `gate:browser` at 4 of 4 with the
  recording contract at its new count.
- The commit says the card gate was not re-taken, and that the `0,0,255,128` reading belongs to
  another repository's session.

### Landed on 2026-09-11, and it found a corpus preset drawing the wrong picture

**The WebGL 2 backend applies the blend a pipeline's `targets` name.** The mapping is direct —
`blendEquationSeparate` for the operations, `blendFuncSeparate` for the factors, `blendColor` for a
constant — with WebGPU's own component defaults (`add`, `one`, `zero`) written out rather than left
to GL's, which are not the same numbers. A frame whose pipelines name no blend touches no blend
state at all, so every fixture that drew before this has the call stream it had, and a test asserts
that.

**Two capabilities name what does not reach**, both read off the pipeline rather than declared, the
way the write arm of `storage-buffer` is: `dual-source-blend` for the `src1` factors, optional on
WebGPU and absent from WebGL 2; and `per-target-blend` for a pass whose targets draw under different
blends, core on WebGPU and absent from WebGL 2.

**The finding, and it is worth more than the feature.** `core-depth`'s second pass writes two
colours and blends only the first — `{ resource: 'picture', blend: 'over' }` beside
`{ resource: 'distance' }`. WebGL 2 has one blend state for every draw buffer at once, so there is
no call stream that blends one and not the other. **That preset has been drawing the wrong picture
on WebGL 2 for as long as it has been in the corpus**, and it drew rather than being refused because
this backend applied no blend at all. **Nothing caught it**, and the reason is exactly the gap the
gates have: the cross-backend comparison covers the three scene presets, so `core-depth`'s two
pictures were never compared to each other. It is refused by name now, on both the capability path
and the backend's own backstop, and the corpus skips it in the WebGL 2 column with the reason
printed.

**The reading that found it was nearly missed.** A first pass at `impliedCapabilities` filtered the
targets naming no blend out before comparing, which would have called `core-depth` drawable. A
target written straight in is a *different* blend state, not the absence of one. A test holds that
reading specifically, because it is the one an obvious simplification would undo.

**Measurements.** `npm test` at **892 over 76 files**, against 880 over 75 — ten checks in
`tests/blend-capability.test.ts` and two in `tests/renderer-webgl2.test.ts`. `npm run type-check`
clean. `gate:pack` green with the door at **70 run-time names**, unchanged: two `Capability` members
widen a published union without adding a name. **`gate:browser` at 4 of 4**, with the corpus now at
**23 of 23 draws, 0 failed and 10 WebGL 2 skips**, against 24 of 24 with 9 — the moved preset is
`core-depth` and that difference is the finding, not a regression. Recording contract 16 of 16,
surface 21 of 21.

**`gate:card` re-taken after the change: 22 of 22 PASS, 0 FAIL.** `core-depth` still lights 245,496
pixels through WebGPU and the three cross-backend readings are unchanged at 11, 36 and 18 of
1,440,000, which is what says this moved nothing on the backend that was already right.

**Step 3 landed the same day and the item is closed.** `core-blend` is the seventeenth capability
fixture: two sheets offset sideways so they overlap down the middle, the second drawn at half alpha
over the first, **one colour target and no depth** so nothing but the blend is being read. It is on
`gates/card.mjs`'s cross-backend list beside the three scene presets, which is the only comparison
this package takes between the two backends and the list `core-depth` was never on.

**The reading, on `nvidia / blackwell`:**

```
core-blend on both backends   hard jumps 4006 against 4006, worst 0, 0 of 1,440,000 channels differ
```

**A literal zero, channel for channel** — better than the three scene presets, which sit at 11, 36
and 18 because two hardware compilers fold a projection apart. This preset has no projection, which
is deliberate: item 6 is about four copied projection literals and a fifth would have made it worse.

**And it was proved to catch the defect rather than asserted to.** With the blend application
disabled — the state this backend was in before item 11 — the card gate goes red:

```
FAIL core-blend on both backends   hard jumps 4006 against 3947, worst 124, 326,612 of 1,440,000 channels differ
```

So the fixture fails for the thing it exists to check. **Had it existed earlier, `core-depth`'s
unblended WebGL 2 column would not have survived a single run.**

**Three hardcoded fixture counts were found on the way, all the same defect.**
`gates/translate.mjs` refused to run with "expected 16 corpus WGSL presets, found 17", and
`tests/translate-build.test.ts` asserted `files.length` was 16. Both now compare the sources on disk
against the ones `CAPABILITY_FIXTURES` names, which is a **stronger** check than the literal was —
it says which source is missing or unclaimed rather than only that a number moved — and it cannot
expire. The third, `tests/consumer-check.ts`'s `11 of 11`, was fixed under item 12. A fourth
literal in `tests/translate-build.test.ts` counts entry points and **stays a literal on purpose**:
it is a hand-kept ledger recording each change, and a total recomputed the way it is checked would
assert nothing.

**Measurements for step 3.** `npm test` at **894 over 76 files**, against 892. `npm run type-check`
clean, `gate:pack` green at 70 names and 13 of 13. **`gate:browser` at 4 of 4** with the corpus at
**25 of 25 draws, 0 failed, 10 WebGL 2 skips** and the recording contract at **17 of 17**, which is
`core-blend` agreeing call for call between the double and the device. **`gate:card` at 24 of 24
PASS, 0 FAIL.**

**What would change the answer.** If step 2 finds that a blend cannot be reset per pass without
re-reading state the backend does not keep — this backend records its plans once and replays them,
and a blend left enabled leaks into the next pass — then the blend is set and cleared around every
pass whatever it costs, and the cost is measured and recorded rather than traded away silently. **If
instead the mapping turns out to need more of `GPUBlendState` than WebGL 2 has**, beyond the two
corners step 1 already names, the extra becomes capability and the item lands having implemented
less; what it may not do is land having implemented a blend that is silently approximate, which is
the state it is fixing.
## Item 12 — a selected backend refuses the frame object it was selected for, and nothing on the door joins the two

**Opened on 2026-09-11, out of readings 2 and 7 of the campaign above. Unblocked on 2026-09-11**,
when item 9 answered that the library chooses. **This is therefore a door addition**, and the
caller-chooses branch that stood here has been struck rather than left standing. The door goes in
`host/`, takes an optional `GPUDevice` and requests one only where it is not given, and reaches a
backend through `createFrameRenderer` — the three constraints item 9's answer carries, with the
reasons recorded there.

**The reading, re-verified on 2026-09-11.** `gpu/select.ts:60-61` lists the candidates —
`glsl: ['webgl2']`, `wgsl: ['webgpu', 'webgl2']` — and `:126` returns a backend where
`NATIVE[backend] === frame.authored || frame.translated`. So on a machine whose adapter did not come
back, **a WGSL frame carrying `translated: true` selects `webgl2`**, and `gpu/webgl2.ts:340` then
throws ``WebGL 2 was handed a wgsl frame to draw``. The step between the two is `glslFrameOf` at
`toy/frame.ts:338`, which returns a frame whose `authored` is `'glsl'` — and which **returns `null`**
for a fullscreen WGSL frame that baked no vertex, a compute stage, or a stage the build refused to
translate. **Nothing in `selectBackend`'s answer, in `resolve`'s answer, or in
`docs/GUIDE-backends.md` says that step exists or that it may come back empty.** The consumer's
reading, on 2026-09-09: a WGSL frame handed to `createSurface` on a machine whose adapter *did* come
back was refused with that same sentence while `selectBackend` on the same page answered
`{ backend: 'webgpu' }` — which is the join half of the same defect and is reading 7.

**Why it stands on this package's own merits.** `selectBackend` answers a question about a frame and
its answer is true of a frame the caller does not have. That is not a missing convenience: it is an
answer whose subject is a different object from the one it was asked about, and the caller cannot
tell from the answer. And `resolve` is this package's headline pure reading — `gpu/select.ts` calls
it "selection and refusal as one reading" — so a `resolve` a caller cannot act on without a step
nobody named is the claim holding halfway.

### Steps

1. **One door function gathers the offering, selects, requests the device where the selection wants
   one, translates where the selected backend needs it, and returns the renderer or a refusal naming
   why.** It is built over `selectBackend`, `requestWebGPUDevice`, `glslFrameOf` and
   `createFrameRenderer` and replaces none of them, because each is a pure or single-purpose name
   this package already publishes and a caller doing the four steps by hand stays able to.
   **The measurement**: the door's export count before and after against 69 run-time names,
   `gate:pack` green, and a consumer outside this repository reaching a drawing renderer from a
   canvas and a frame in one call, shown by `gate:pack` rather than by an import from inside the
   tree.
2. **A WGSL frame on a WebGL 2 machine draws through that function or is refused by name for the
   reason `glslFrameOf` returned null**, rather than throwing from inside a backend. **The
   measurement**: the refusal's own words for each of `glslFrameOf`'s three null cases, read off a
   test, and `gpu/webgl2.ts:340`'s throw named as an unreachable backstop the way
   `gpu/select.ts` already names the read-write-storage-buffer one.
3. **`docs/GUIDE-backends.md` shows the one call and `docs/API.md` names it.** **The measurement**:
   `tests/api-signatures.test.ts` and `tests/docs-code.test.ts` green, `gate:pack`, and
   `gate:browser` at 4 of 4.

### Done when

- A caller that has a canvas, a frame and a browser reaches either a drawing renderer or a refusal
  naming the reason, without reading this package's source to learn that a translation step exists.
- No `FrameGraph` that `selectBackend` or `resolve` answers a backend for reaches that backend and
  throws; where one cannot be drawn, the refusal names why before a backend is built.
- `docs/GUIDE-backends.md` and `docs/API.md` agree with the code and with each other, and
  `docs/GUIDE-backends.md`'s note that it describes a four-step tree pending this item is gone,
  replaced by the call.
- `npm test`, `npm run type-check` and `gate:pack` are green; `gate:browser` at 4 of 4.

**What would change the answer.** If the join cannot be written without this package deciding for the
caller what to do when `glslFrameOf` returns null — draw nothing, or fall back to a frame the caller
did not describe — then **the join returns the refusal and never the fallback**, because a fallback
this package chose is a picture the caller did not describe, which is the thing every refusal in this
tree exists to prevent.

### Landed on 2026-09-11

**`openRenderer(canvas, frame, options?)` is on the door**, in `host/open.ts`, answering
`{ renderer, frame }` or `{ refusal }`. It never came to the fallback question above: a frame with no
translation is refused by name, and the refusal says which of `glslFrameOf`'s three causes it was.

**The returned `frame` is the part that was not in the item's own text and had to be.** A WGSL frame
drawn on WebGL 2 is drawn as its GLSL translation, so a caller keeping its own copy and submitting
that would hand a WGSL frame to a WebGL 2 renderer — which is the throw the item exists to stop,
re-arriving one line later. So the frame the renderer draws comes back beside it, and where no
translation was needed it is the same object.

**`RendererOptions.backend` became a narrowing rather than an override**, which is better than the
item asked for: the named backend is the only one offered to the selection, so a frame it cannot draw
is refused by name here instead of throwing inside it. The escape hatch item 9 promised to keep is
kept, and it got safer on the way through.

**Measurements.** `npm test` at **874 over 74 files**, against 866 over 73 — eight checks in
`tests/open-renderer.test.ts`. `npm run type-check` clean. `gate:pack` green with the door at **70
run-time names** against 69, which is the one name this item adds, and **13 of 13** consumer checks
against 11 — two of them the item's own measurement, a consumer outside this repository reaching a
drawing renderer from a canvas and a frame in one call.

**The four translation checks were shown red before they were trusted**, by removing the translation
step from `host/open.ts` and re-running: four red and the other four green, so they fail for the rule
and not for the wording.

**`gpu/webgl2.ts:340`'s throw is named as an unreachable backstop**, in the words `gpu/select.ts`
already uses for the read-write storage buffer.

**One thing was found rather than planned, and it is fixed in the same commit because this item broke
it.** `tests/consumer-check.ts` printed `all ${11 - failures.length} of 11 checks passed` with `11`
written in twice. Adding two checks made it print "all 11 of 11" while running thirteen — a gate
reporting a number that was not the number it took. It counts itself now rather than being bumped to
13, because bumping moves the expiry rather than removing it. **This is the shape this file already
warned about**: "A count of fixtures is the shape most likely to expire here, because it is written
in prose in this file and in a comment in `gates/corpus.mjs`."

**What no gate here could see.** `gate:browser` was not run: the four browser gates draw the corpus
through the backends, and this item adds a door over them without changing what either draws — the
fixtures reach `createFrameRenderer` as they did. `gate:card` was not run and cannot be unattended.
**And the WebGL 2 offering is read through a double**: `offersWebGL2` asks a throwaway canvas for a
context, and in the node suite that canvas answers through `tests/support/fake-gl.ts`. Whether a real
browser answers the same is what `gate:browser` and a card would say, and neither was asked.

**What this leaves for someone else.** `createSurface` has the same default this item fixed for
`createFrameRenderer` — a caller naming neither backend nor device gets WebGL 2 — and it is out of
this item's scope, whose `Done when` names a renderer. It is worth a line here rather than a
rediscovery: **a surface that chooses is the same join over a different constructor**, and it is not
filed as an item until someone argues it on this package's merits.

---

## Item 13 — `createFrameRenderer` can throw where its own signature promises a null

**Opened on 2026-09-11, out of reading 8 of the campaign above. It is the smallest item of the
twelve and may reasonably close as refused**, which is said here so that a session working it does
not inflate it to justify the commit.

**The reading, re-verified on 2026-09-11.** `createFrameRenderer` returns
`Promise<FrameRenderer | null>`. `gpu/webgl2.ts:233` is
`canvas.getContext('webgl2', { antialias: false, alpha: false }) as WebGL2RenderingContext | null`
followed by `if (!gl) return null`, and `gpu/webgpu.ts:164` is the same shape. **Each guards the
value and neither guards the method**, so a canvas with no `getContext` throws a `TypeError` out of
an async function whose whole reason to return `null` is that a context may not come back.

**What is honest about how narrow this is.** The declared parameter is
`HTMLCanvasElement | OffscreenCanvas`, so a TypeScript caller cannot reach it through the types. The
reading is about the published *run-time* contract, which is what a JavaScript consumer has — and
this package spends a gate on exactly that consumer: `gate:pack` exists to prove the built package
installs and plain node can import it, and 0.2.0's headline fix was for a consumer with no bundler.

**Why it stands on this package's own merits.** A `| null` return is a promise about a class of
failure, and this one covers half the class. `gpu/renderer.ts`'s own header gives the reason the null
exists — "a browser was measured reporting WebGPU and then handing back nothing when asked" — which
is a run-time surprise from a host object, and an absent method is the same kind of surprise from the
same kind of object.

### Steps

1. **Decide whether the run-time contract is narrowed or honoured, and write it where the return
   type is.** Narrowing means the header says a caller must pass a real canvas and the throw is
   correct; honouring means each backend's entry tests the method before calling it. **The
   measurement**: the decision at `gpu/renderer.ts:129`'s doc comment with its reversal and trigger,
   and — whichever lands — a test passing an object with no `getContext` and asserting the written
   outcome. `npm test` at its new count.

### Done when

- `createFrameRenderer` handed an object with no `getContext` does the one written thing, shown by a
  test, on both backend branches.
- The doc comment on the return type says which, with how to reverse it.
- `npm test` and `npm run type-check` are green.

**What would change the answer.** If the decision is that the type is the contract and a JavaScript
caller is out of scope, **this item closes as refused with that sentence written at the signature**,
which is a better outcome than a guard nobody can reach. What it may not do is close silently.

### Landed on 2026-09-11, and the answer is neither of the two the step named

**The step offered "narrow" or "honour", where honouring meant returning the `null`. It throws.**
Deliberately, before either branch, naming what it was given — which is honouring the contract rather
than narrowing it, but not by folding the case into the `null`.

**The reason is what `null` means.** It means *this machine cannot give a context*: the browser
reported WebGPU and handed back nothing when asked, or a WebGL 2 context did not come back. A caller
reading it tells the reader their browser cannot draw this. **An argument that is not a canvas is not
that fact.** Returning `null` for it would have `createFrameRenderer` report a capability absence
that is not true and send a caller off to blame a reader's browser for a bug in the calling code. So
the throw stays and stops being incidental.

**Before, measured on both branches** by calling the door with `{}`:

```
webgl2 branch -> TypeError: canvas.getContext is not a function
webgpu branch -> TypeError: canvas.getContext is not a function
```

A stack pointing inside a backend at a mistake made by the caller. After, both say
`createFrameRenderer was given something with no getContext, so it is not a canvas. A device that
cannot give a context is the null this returns; this is not that.`

**The reading had moved and the line numbers with it** — the `getContext` calls are
`gpu/webgl2.ts:252` and `gpu/webgpu.ts:145`, not the 233 and 164 this entry was written against. The
shape was exactly as described.

**One guard, before the branch, rather than one in each backend.** The item's step says "each
backend's entry tests the method"; `createFrameRenderer` is the single entry both branches leave
from, so guarding there covers both with one rule instead of two copies that could drift. The tests
assert each branch by name rather than trusting that.

**Measured.**

| | before | after |
| --- | --- | --- |
| `npm test` | 933 over 78 files | **937 over 78 files** |
| `npm run type-check` | clean | clean |
| `npm run gate:pack` | 17 of 17 | 17 of 17 |
| `npm run gate:browser` | 4 of 4 | 4 of 4 |

**Three of the four new tests were proved red, and the fourth is honestly weaker.** Disabling the
guard reds `throws for what it was actually given` and `says the same thing on the WebGPU branch`,
each naming its own branch. `still returns null where a real canvas gives no context` holds the other
half of the decision and passes either way, which is the point — it asserts what did **not** change.
**`is a TypeError` does not bite on its own**, because the incidental throw was also a `TypeError`;
it is kept for what it pins rather than for what it catches, and it is recorded here as not carrying
its own weight.

### Done when, verified

- **Handed an object with no `getContext` it does the one written thing, shown by a test, on both
  backend branches.** Two tests, one per branch, both red without the guard.
- **The doc comment on the return type says which, with how to reverse it.** At
  `createFrameRenderer`'s header: what `| null` promises, why this case does not get that answer,
  how to reverse, and what would change it.
- **`npm test` and `npm run type-check` green.** 937 over 78 files, clean.

**What the gates could not see.** No browser ran this. The whole item is a run-time contract for a
JavaScript caller, and jsdom hands back no WebGL 2 context at all, so the WebGL 2 arm is asserted
through the shared guard rather than against a real context. `gate:card` was not run and no picture
changed.

---

## Item 14 — disposing a WebGL 2 renderer takes the caller's canvas with it, and disposing a WebGPU one does not

**Opened on 2026-09-11, out of reading 9 of the campaign above. It is the strongest of group C**,
because the defect is not the call: it is that one name on one interface means two different things,
and the one a caller cannot recover from is the unannounced one.

**The reading, re-verified on 2026-09-11.** `gpu/webgl2.ts:1492-1494` is the whole of that backend's
`dispose`: `arena.free(quadHandle)` and then
`gl.getExtension('WEBGL_lose_context')?.loseContext()`. `gpu/webgpu.ts:1315-1323` frees its target,
clears the shared pipeline cache, and calls `context.unconfigure()` — **which is reversible, and
losing a context is not**. A canvas hands back the same graphics context for as long as it exists, so
the next `getContext('webgl2')` on that canvas returns the lost one, where every `getParameter`
answers null.

**This tree already knows.** `host/surface.ts:42-55`'s doc comment on `setGraph` says it outright:
"A canvas hands back the same graphics context for as long as it exists, and disposing a surface
loses that context on purpose, so building a second surface over the first leaves it drawing into a
dead one. Nothing reports that: the draw calls are accepted and the picture stops moving." **So
`setGraph` exists because of this**, and the fact is written on the workaround rather than on the
thing that causes it.

**Why it stands on this package's own merits.** `docs/ARCHITECTURE.md`'s three lifetimes say what a
renderer owns, and the canvas is not among them — it is the caller's, handed in as a parameter. **A
`dispose` that destroys a caller-owned object it did not create is reaching past what it owns**, and
it does so on one backend and not the other, so a caller that wrote its cleanup against WebGPU and
shipped to a machine without an adapter loses its canvas and is told nothing. `docs/API.md`'s
`dispose` entries say neither thing.

### Steps

1. **Settle what `dispose` does to the context, and write it where the call is**, with how to
   reverse it and what would change it. Three answers, and the cost of each has to be named rather
   than assumed: never lose it, which gives up the one prompt way a backend with no explicit free
   hands card memory back; keep losing it and say so at the door on both `FrameRenderer.dispose` and
   `Surface.dispose`; or lose it only where the caller asks. **The measurement**:
   `gates/surface.mjs:293-315` already loses a context deliberately to check that a lost card is
   noticed — that check read against the change, and the surface gate at 21 of 21.
2. **Whichever lands, the two backends' `dispose` mean the same thing to a caller, or the difference
   is on the door and in the type.** **The measurement**: a test building a renderer on a canvas a
   previous renderer disposed, on both backends through their doubles, asserting the written outcome;
   `npm test` at its new count; `gate:browser` at 4 of 4 with the surface gate at 21 of 21.
3. **`docs/ARCHITECTURE.md`'s lifetimes and `docs/API.md`'s `dispose` entries say what a caller may
   do with its canvas afterwards**, and `host/surface.ts:42-55`'s paragraph points at that statement
   rather than being its only home. **The measurement**: `tests/api-signatures.test.ts` green and the
   two passages read side by side.

### Done when

- A test builds a renderer on a canvas a previous renderer disposed, and the outcome is the written
  one on both backends.
- `FrameRenderer.dispose` and `Surface.dispose` say in `docs/API.md` what happens to the canvas, and
  say the same thing for both backends or name the difference.
- `gates/surface.mjs`'s lost-card check still fails for a real loss, which is what says the change
  did not blind the gate that covers it.
- `npm test` and `npm run type-check` are green; `gate:browser` at 4 of 4 with the surface gate at
  21 of 21.
- The commit says the card gate was not re-taken.

**What would change the answer.** If losing the context turns out to be the only way this backend
returns card memory promptly — which is the reason it is there — then it stays, **and the item lands
as a door statement and a symmetry rather than a behaviour change**: `Surface.dispose` and
`FrameRenderer.dispose` both say it, and the WebGPU side says what it does instead. That is a smaller
landing and it is still the whole of the defect, which was that a caller could not find this out.

### Landed on 2026-09-11, step 1: the answer is the first of the three, and the cost of it was measured away

**`dispose` no longer loses the context.** The step named three answers and said the cost of each had
to be named rather than assumed. The cost it attached to this one — that never losing the context
"gives up the one prompt way a backend with no explicit free hands card memory back" — **is not true
of this backend, and that is a measurement rather than an argument.** This backend has an explicit
free and uses it everywhere: every program's own `dispose` deletes its textures, framebuffers,
renderbuffers and programs through `gl.delete*` (`gpu/webgl2.ts:1600-1616`), and
`gpu/renderer.ts`'s `dispose` runs every program's before it calls the backend's. By the time control
reached `loseContext()` every GL object this backend created had already been deleted. What that call
uniquely reclaimed was the context and its drawing buffer — which belong to the caller's canvas.

With the cost gone the ownership argument stands alone and is decisive: `docs/ARCHITECTURE.md`'s
three lifetimes say what a renderer owns and the canvas is not among them. A caller who does want the
context gone owns the canvas and can say so in one line, which is the escape hatch and costs them
nothing.

**The reading had moved.** The `loseContext` call was at `gpu/webgl2.ts:1645-1648`, not the 1492-1494
this entry was written against; the WebGPU `dispose` is at `gpu/webgpu.ts:1271-1279`, not 1315-1323;
the `setGraph` paragraph is at `host/surface.ts:41-55`. Every shape was exactly as described.

**A test asserted the old behaviour and has been flipped rather than deleted.**
`tests/renderer-webgl2.test.ts` held `expect(gl.lostContext).toBe(1)` under the name *loses the
context on purpose*. It now asserts `0` under *leaves the caller's context alive*, and carries the
decision's reasoning so the next reader finds why it reversed. A second test was added beside it —
*still frees the quad buffer it allocated for itself* — because removing a line from `dispose` must
not take the free with it, and nothing else held that.

**One paragraph this commit falsified was fixed in the same commit rather than left for step 3.**
`host/surface.ts`'s `setGraph` doc said "disposing a surface loses that context on purpose, so
building a second surface over the first leaves it drawing into a dead one", which this change makes
false. It now says what it used to say, that this stopped being true, and gives the plainer reason to
prefer `setGraph` anyway: it keeps the backend, the compiled programs and the frame loop where a
teardown rebuilds all three. Leaving a sentence the commit disproves standing in the tree until a
later step is worse than crossing a step boundary by one paragraph.

**Measured.**

| | before | after |
| --- | --- | --- |
| `npm test` | 937 over 78 files | **938 over 78 files** |
| `npm run type-check` | clean | clean |
| surface gate | 21 of 21 | 21 of 21 |
| `npm run gate:browser` | 4 of 4 | 4 of 4 |
| `npm run gate:pack` | 17 of 17 | 17 of 17 |

**The gate that covers context loss was read against the change and is not blinded.** `a lost card is
noticed` reads `1 lost` and `a returned card is picked up` reads `1 restored`, both still passing —
because that check loses the context itself through `WEBGL_lose_context` at
`gates/surface.mjs:293-315` rather than through `dispose`. It never depended on the removed line.

**What the gates could not see.** `gate:browser` is the software renderer and **`gate:card` was not
re-taken**, so the claim that a real driver frees the same memory without the context loss rests on
every allocation having an explicit `gl.delete*` beside it — read off the source, not measured on
hardware. A card run is what would close that, and it needs Siva.

**Steps 2 and 3 remain**: a test building a renderer on a canvas a previous renderer disposed, on
both backends, and the statement in `docs/API.md` and `docs/ARCHITECTURE.md`.

### Landed on 2026-09-11, step 2, and the double could not show the wrong answer until it was fixed

**`tests/dispose-contract.test.ts` asks one pair of questions twice rather than testing two
backends.** The property is the symmetry, and a test per backend is what let the two drift apart in
the first place, so both live in one file with the reason at the top: each backend releases what it
allocated, and neither reaches past that to the canvas it was handed. Five tests — rebuild after
dispose on each backend, the free each one owes, and the ownership statement.

**Four of the five passed under the old behaviour, which is the finding.** Restoring the
`loseContext()` call reddened only *works on WebGL 2*. The test that should have been strongest —
*leaves the canvas usable by something that is not this package at all* — passed either way, because
**`createFakeGL` counted the `loseContext` call and then answered every question normally**. A lost
context is not a call that happened; it is a canvas that cannot be drawn on again, and a double that
records the call and carries on lets a test assert "the canvas is still usable" against something
that was never unusable.

So the double was fixed first: `getParameter` now answers `null` while `lostContext` is non-zero,
which is what a browser does and is how a lost context is detected. The test then asks the question a
caller would actually ask — get a context from the canvas and read a ceiling off it — and **both tests
go red under the old behaviour**, each for its own reason. Note what the test must *not* assert: that
`getContext` comes back null. A lost context is still handed back by the canvas, which is the whole
reason losing one cannot be undone.

**Measured.**

| | before | after |
| --- | --- | --- |
| `npm test` | 938 over 78 files | **943 over 79 files** |
| `npm run type-check` | clean | clean |
| surface gate | 21 of 21 | 21 of 21 |
| `npm run gate:browser` | 4 of 4 | 4 of 4 |

**What the gates could not see.** The WebGPU half rests on a double that counts `configure` and
`unconfigure` and does not model a canvas refusing to be reconfigured, so *works on WebGPU* proves
the call sequence and not the browser's answer to it. jsdom hands back no real context of either
kind, so neither arm is measured against a driver. `gate:card` was not re-taken.

**Step 3 remains**: `docs/API.md`'s `dispose` entries and `docs/ARCHITECTURE.md`'s lifetimes saying
what a caller may do with its canvas afterwards.

### Landed on 2026-09-11, step 3, and it found a sentence in `API.md` that item 13 had already falsified

**The rule went where the rule belongs.** `docs/ARCHITECTURE.md`'s three lifetimes now name a fourth
kind of thing that is *not* one of them — the canvas, which is the caller's, handed in as a parameter
and outliving every renderer built over it — and say that `dispose` frees the three and does not
touch it, on both backends. `docs/API.md` says the same where a caller reads, with the one line that
gets the context gone for a caller who wants it. `host/surface.ts`'s `setGraph` paragraph now points
at both rather than being the only home of the fact, which is what step 3 asked: **a fact about every
renderer stated only on one method's workaround is a fact nobody finds.**

**`API.md` said "Neither throws" and that had to go.** It sat under the two factories, and it was
already false before this campaign — both threw a `TypeError` on a non-canvas — and item 13 made the
throw deliberate without the document following. It now says both return `null` for a fact about the
machine and both throw for an argument that is not a canvas, with the reason the two are different
answers. **Item 13's `Done when` did not ask for a document and so did not catch this**; step 3
caught it only because it was reading the same paragraph.

**Measured.**

| | before | after |
| --- | --- | --- |
| `npm test` | 943 over 79 files | 943 over 79 files |
| `npm run type-check` | clean | clean |
| `npm run gate:pack` | 17 of 17 | 17 of 17 |
| `npm run gate:browser` | 4 of 4 | 4 of 4 |
| surface gate | 21 of 21 | 21 of 21 |

Documents only, so the counts do not move; `tests/api-signatures.test.ts` is green, which is what step
3 named.

### Done when, verified

- **A test builds a renderer on a canvas a previous renderer disposed, and the outcome is the written
  one on both backends.** `tests/dispose-contract.test.ts`, two of whose five go red under the old
  behaviour.
- **`FrameRenderer.dispose` and `Surface.dispose` say in `docs/API.md` what happens to the canvas, and
  say the same thing for both backends.** They do — one sentence covering both, which is the
  symmetry this item was about.
- **`gates/surface.mjs`'s lost-card check still fails for a real loss.** It reads `1 lost` and `1
  restored` and never depended on `dispose`: it loses the context itself through
  `WEBGL_lose_context`.
- **`npm test` and `npm run type-check` green; `gate:browser` 4 of 4 with the surface gate at 21 of
  21.** 943 over 79 files, clean, 4 of 4, 21 of 21.
- **The commit says the card gate was not re-taken.** All three step commits say so.

**What the gates could not see, for the item as a whole.** No step of item 14 was measured on a real
driver. The claim that a real card frees the same memory without the context loss rests on every
allocation having an explicit `gl.delete*` beside it, read off the source. `gate:card` is what would
close that and it needs Siva.
## Item 15 — `probe()` leaves a canvas on the caller's page for every backend it trials

**Opened on 2026-09-11, out of reading 10 of the campaign above. This is finding C of the spike
batch, re-verified and promoted.**

**The reading, re-verified on 2026-09-11.** `onScreenCanvas` at `host/probe.ts:344-355` creates a 200
by 100 canvas, sets `position: fixed; left: 0; top: 0`, appends it to `document.body`, and returns
it. It is called twice — `:304` for the WebGPU trial and `:326` for the WebGL 2 one — and **no line
in the file removes either.** The clear colour the trials leave behind is `(0.1, 0.2, 0.3)`, at
`:358` and `:369`. The consumer's reading, on 2026-09-09: after one `probe()` on a machine
offering both backends, two of those canvases stand over the top-left corner of the document and the
first picture drawn afterwards had that corner covered, read back as `(25, 51, 76)`.

**The canvas is on-screen on purpose** and the file says why: "the device loss the trial exists to
catch only happens for a canvas the browser is compositing, not one off the document." So the fix is
not to take it off the document — it is that the trial needs the canvas while it runs and needs
nothing of it afterwards.

**Why it stands on this package's own merits.** A door export that changes a caller's document
permanently is a defect in this package whatever the caller is, and `probe()` is a *reading*: its
whole shape is that of a pure question about the machine, answered as data. A reading that leaves
two composited rectangles over the top-left corner of the page is not a reading.

### Steps

1. **Each trial removes its own canvas once it has settled, in a `finally` rather than after the
   last statement.** `:320`'s `catch` swallows everything the WebGPU trial throws, so a removal that
   is not in a `finally` leaks on exactly the failure that `catch` exists for. **The measurement**:
   the count of `document.body` children before and after `probe()` in a jsdom test, taken for the
   success path and for a trial made to throw; `npm test` at its new count.
2. **Settle whether the WebGL 2 trial needs the canvas composited at all**, since `never()` at
   `:340-342` means WebGL 2 survival is "whether the draws throw" and a throw needs no compositor.
   If it does not, that trial's canvas never reaches the document and the whole class of leak is
   gone for half the function. **The measurement**: the WebGL 2 trial's answer with its canvas off
   the document against its answer on it, **named as a software-renderer reading**, since
   `gate:browser` is the only gate that can take it unattended and a software renderer cannot settle
   it for a real card. If it cannot be settled, step 1 stands alone and the step says so.
3. **`probe()`'s answers are unchanged**, which is what says the removal did not break the trial it
   exists for. **The measurement**: `gate:browser`'s device report naming both backends and carrying
   the same `survivedCompositing` for each, at 4 of 4.

### Done when

- `probe()` adds nothing to `document.body` that it does not remove, including where a trial throws,
  shown by a test counting children before and after.

### Landed on 2026-09-11, step 1, and step 3's measurement turns out not to exist

**Both trials remove their own canvas in a `finally`.** The reading was exact — `onScreenCanvas` at
`host/probe.ts:344-355`, called at `:304` and `:326`, removed nowhere — and the shapes were as
described.

**The WebGPU trial needed restructuring, not just a line.** Its `canvas` was declared inside the
`if (adapter)` block inside the `try`, where a `finally` cannot reach it, so it is now a
`let trialCanvas` outside the `try` assigned inside. That is the whole point of the step's insistence
on `finally` over "after the last statement": the `catch` swallows everything this trial throws — a
machine that reports WebGPU and then fails midway is a `null` answer and not an exception for the
caller — so a removal anywhere else leaks on exactly the path the `catch` exists for. The WebGL 2
trial had no `try` at all and now has one, with the removal in its `finally` and no `catch`, because
a WebGL 2 context that throws is still the caller's problem.

**Two tests, both proved red.** They live in `tests/probe-document.test.ts` rather than beside the
other probe tests, because `tests/renderer-probe.test.ts` runs in the node environment and this
subject needs a document. One counts `document.body.children` across `browserProbeHost().gather()`;
the other stubs `HTMLCanvasElement.prototype.getContext` to throw and counts again. Replacing
`canvas.remove()` with a no-op reds both.

**Step 3 cannot be measured the way it is written, and this is the finding of the step.** It says to
read "`gate:browser`'s device report naming both backends and carrying the same `survivedCompositing`
for each, at 4 of 4". **`gate:browser` has no device report.** `gates/all.mjs` runs `browser-pin`,
`corpus`, `trace-contract` and `surface`, none of which calls `probe()`, and the string
`survivedCompositing` appears nowhere under `gates/`. The thing the step was thinking of is
`gates/device-report.mjs`, which **is not a gate** — its own header says it "asserts nothing and fails
nothing" — and which launches *headed* with the card flags because a headless launch reaches the
software renderer. So it is `gate:card`'s kind of run: it needs a display and a person.

So step 3 needs either a different measurement or Siva running `npm run device-report` either side.
**It is not landed and is not silently dropped.**

**Measured.**

| | before | after |
| --- | --- | --- |
| `npm test` | 943 over 79 files | **945 over 80 files** |
| `npm run type-check` | clean | clean |
| `npm run gate:browser` | 4 of 4 | 4 of 4 |

**What the gates could not see.** jsdom has no `navigator.gpu` and answers `getContext('webgl2')`
with null, so **the WebGPU arm's `finally` is not executed by any test** — it is held by reading and
by being the same shape as the arm that is tested. Nothing unattended can reach it, which is the same
wall step 3 hit. `gate:card` was not re-taken.

**A second defect was found and is not fixed here**, per the one-step-one-finding rule: the WebGPU
trial calls `adapter.requestDevice(...)` and **never calls `device.destroy()`** — `.destroy()` appears
nowhere in `host/probe.ts`. It is the same family as this item, a reading holding onto something it
asked the machine for, and it wants an item of its own rather than a line in this one.

### Settled on 2026-09-11, step 2: the WebGL 2 trial keeps its composited canvas, and the measurement is why it is not obvious

**The step asked whether that trial needs the canvas composited at all, and expected the answer to be
no.** The case for no is good: `never()` means WebGL 2 survival is only `did five draws throw`, a
throw needs no compositor, and the one place this tree documents needing compositing — the doc on
`survivesCompositing` — is measured about **WebGPU**, an on-screen WebGPU canvas losing its device
after three frames. None of that is about WebGL 2.

**Measured, the way the step asked, and named as the software-renderer reading it is.** Both shapes
were run under the same SwiftShader Chromium the browser gates use, canvas on the document and off
it:

```
canvas ON  the document: {"context":true,"renderer":"ANGLE (… SwiftShader driver)","survived":true}
canvas OFF the document: {"context":true,"renderer":"ANGLE (… SwiftShader driver)","survived":true}
same answer: true
```

Identical down to the renderer string. **And that does not settle it**, which is the step's own
caveat come true. The case that would differ is a driver that kills a context only while compositing:
off-document the trial answers `survived: true` for a card that on-document would have failed.
SwiftShader cannot show that and no unattended gate can.

**So the canvas stays on the document, and the deciding reason is not the measurement.** It is the
field's own name. The answer is reported as `survivedCompositing`; answering it without compositing
is answering a different question and calling it that one. That is worse than a canvas removed a
moment later — and step 1 removes it, so nothing leaks either way. **The narrowing was never the fix.
It was only ever going to make half of step 1 unnecessary, and step 1 is complete without it.**

The reasoning is written at `never()` in `host/probe.ts` with its reversal and what would change it:
a `gate:card` run showing the two shapes agreeing on a real driver, or the WebGL 2 trial growing a
`webglcontextlost` listener, which would give it a loss signal and make the compositing real rather
than nominal.

**Measured.** Documents and one doc comment; `npm test` 945 over 80 files and `npm run type-check`
clean, unchanged either side. No behaviour changed, which is the point of a step that settles
something as staying put.

### Done when, verified — and step 3, which needed a card, was taken on 2026-09-12

**The `Done when` is one line and step 1 meets it.** `probe()` adds nothing to `document.body` that
it does not remove, including where a trial throws, shown by `tests/probe-document.test.ts` counting
children before and after on both paths, both red when the removal is replaced by a no-op.

**Step 3 was outstanding and is not part of the `Done when`; it is closed now and the paragraph below
is kept as what it cost to close.** It asks that `probe()`'s answers be
shown unchanged, and its measurement — "`gate:browser`'s device report" — does not exist: no browser
gate calls `probe()`. What exists is `npm run device-report`, which is not a gate, asserts nothing,
and launches headed with the card flags because a headless launch reaches the software renderer. **It
needs a display and a person, like `gate:card`.** So the confirmation that the removal did not break
the trial it exists for rests on:

- `npm test` 945 over 80 files, which covers the removal and not the trial's answer;
- the removal being a `remove()` after the trial has settled, which cannot reach anything the trial
  read;
- and **nothing on a real card.**

**Taken on 2026-09-12, with Siva at the machine, and step 3 is closed.** `npm run device-report` was
run either side of `774b9ae` — the after at `HEAD`, the before by checking out that commit's parent
version of `host/probe.ts` alone and restoring it afterwards, so the removal was the only difference
between the two runs. **The two readings are byte-for-byte identical over the whole JSON**, 71 lines
each with `diff` silent, not merely matching on the printed summary row. `nvidia / blackwell`, WebGPU
reported, adapter returned, survived on-screen compositing, architecture asserting
not-`swiftshader`, 18 features and 36 limits. The row is in [DEVICES.md](DEVICES.md).

**So the item's last outstanding line is met and it was met by the reading, not by an argument.**
What stood in its place until now was `npm test` covering the removal but not the trial's answer,
plus the argument that a `remove()` after the trial has settled cannot reach anything the trial read.
That argument was right, and it is now evidence rather than the whole case.

**What the reading still cannot say**, because the entry above was careful about this and the closure
should be too: one machine, one day. `probe()` trials both backends and the row records the one it
selected — that the WebGL 2 trial's answer is also unmoved rests on the identical JSON covering every
field `probe()` returns, not on a second reading through a forced WebGL 2 path.
- `probe()` answers the same for both backends as it did, read off `gate:browser`'s device report.
- `npm test` and `npm run type-check` are green; `gate:browser` at 4 of 4.
- The commit says whether step 2 was settled or left standing, and that a software renderer cannot
  settle it for a card.

---

## Item 16 — a pass may name no scissor, and the plan that assumed one is corrected before anything is built

**Opened on 2026-09-11, out of readings 5 and 6 of the campaign above. This is finding D of the spike
batch, and step 1 corrects that finding before step 2 decides whether to build anything** — because
the finding is the only place in this tree the word appears, and a plan resting on its own only
mention is the inconsistency rather than the missing capability.

**The reading, re-verified on 2026-09-11.** `scissor` appears **nowhere in this tree outside
`docs/ROADMAP.md`**, re-grepped over every `.ts`, `.mjs` and `.md`. `FrameGraph`, `PassSpec` and
`DrawSpec` name it nowhere. `viewport` is a different matter and this file recorded so on 2026-09-10:
it is set per pass on the WebGL 2 draw path, asserted against the frame size by
`tests/renderer-webgl2.test.ts:540` and `tests/submit-executor.test.ts:98`, and recorded by the
double at `tests/support/fake-gl.ts:314`. **Finding D still says the word appears nowhere**, so the
correction this file already wrote a `Done when` for has not landed.

**And the consumer needs no scissor, read off its own file rather than reported.**
That package's own roadmap gives its 3.1.0, in its ladder table — a clip that is a path — as depending on
"`@altpsyche/engine`'s counting stencil, its item 2", and names no scissor at all. **So the one
argument for a scissor that was not this package's own is gone**, which is the right time to decide
the question rather than the wrong one.

**Why it stands on this package's own merits, and the merit is weaker than item 2's.**
`GPURenderPassEncoder.setScissorRect` is core WebGPU and `gl.scissor` is core WebGL 2, and a pass in
this package can reach neither — which is item 2's argument in the same shape: a renderer built to
the whole core specification either expresses a scissor or does not claim it. **It is weaker than
item 2's for a reason worth writing down**: a per-face stencil state is the only way the
specification offers to express a counted winding, so a frame that wants one cannot be written at
all; a scissor changes which pixels a pass writes and not what a pipeline computes, so a caller can
reach the same picture by drawing into a texture of its own and presenting it. That weakness is this
item's own risk and is why step 2 is a decision and not a build.

**The constraint reading 6 puts on this item and on item 2**, stated once in the campaign section
above and repeated here because it binds at the type: depth is in the frame description already, so a
scissor is per-pass state beside the depth attachment and a stencil mode is per-pipeline state beside
the depth compare. Both have a home in the types today and neither needs the vocabulary redesigned.

### Steps

1. **Correct finding D first, so the plan stops resting on its own only mention.** Finding D names
   `scissor` alone; says a viewport is set from the frame size on the WebGL 2 draw path and declared
   nowhere in a graph; and the 3.1.0 row in the dependants table stops claiming that consumer needs a
   scissor, re-read against its own ladder. **The measurement**: the three passages before and after,
   and `npm test` green — a documentation step whose measurement is the reading and not a number.
2. **Decide whether a scissor is built, on the specification argument alone, with the weakness in
   the paragraph above answered rather than skipped.** **The measurement**: the decision written in
   `graph/types.ts` above the pass type, with how to reverse it and what would change it. **If the
   answer is no, the item closes here**, having corrected the plan and recorded that a rectangle clip
   is not a capability in this package.
#### Landed on 2026-09-11, step 1: four passages, not the three the step named

Finding D's own text, the 3.1.0 row in the dependants table, and finding D's re-reading section
— plus a fourth the step did not list: the campaign section at the top said finding D "still
contradicts" the 2026-09-10 viewport reading, which stops being true the moment finding D is
rewritten. A correction that leaves a sentence upstream saying the thing is still wrong has not
landed.

**What each now says.** Finding D names `scissor` alone and zero occurrences, and says a viewport is
set per pass on the WebGL 2 draw path, derived from the frame's size and declared nowhere in a
graph — *a different thing from absent*, which is the distinction the original wording collapsed. The
3.1.0 row drops "where a rectangle is a scissor" and says why: that clause was this file talking to
itself, and the consumer's own ladder gives the row as depending on item 2's counting stencil with no
scissor named at all.

**The reading was re-verified and two line numbers in it had drifted.** `scissor` is still zero
outside this file. The viewport assertions are at `tests/renderer-webgl2.test.ts:618`, not the 540
this item cites, and the double records at `tests/support/fake-gl.ts:362`, not 314 — both moved by
work landed earlier today. `tests/submit-executor.test.ts:98` is unchanged. The `gates/card.mjs:201`
citation was **not** re-checked, because that file is only exercised on a machine with a card.

**Measured.** `npm test` 945 over 80 files and `npm run type-check` clean, unchanged either side — a
documentation step whose measurement is the reading, which is what the step said it would be.

#### Decided on 2026-09-11, step 2: a scissor is to be built, and one measurement can still refuse it

**The answer is yes**, and the reasoning is at `RenderPassSpec` in `graph/types.ts` rather than here,
with its reversal and what would change it.

**The fork is narrower than the step makes it look.** `setScissorRect` is core WebGPU and
`gl.scissor` with `gl.enable(gl.SCISSOR_TEST)` is core WebGL 2, and a pass here can reach neither. So
the choice is not "build a capability or don't" — it is **build it, or qualify the claim** this file's
own baseline makes, that the renderer is built to the whole WebGPU core specification. Building it is
the honest side of that.

**Both backends can, so it needs no `Capability` member and no refusal by name.** It is not a
capability at all; it is core pass state the frame never carried. That is what makes it cheaper than
it looks and is why `CLAUDE.md`'s standing refusal — no backend grows a method the other has to throw
from — does not bite.

**The weakness is answered and not skipped.** A caller can reach the same picture by discarding
outside the rectangle in the fragment shader, or by drawing into a texture of its own. Both are real,
and neither is an argument about whether this renderer expresses the specification: by the same
reasoning a viewport would not need to exist, since a caller could scale its geometry. **A workaround
argues priority, not belonging** — which is exactly the grading this item already gives it against
item 2 — and the workarounds cost the thing a scissor is for, `discard` shading every pixel in order
to throw most away.

**Where it goes was decided with it**: on the pass, beside `depth`, not on a draw. That is reading
6's constraint and the specification's own shape, since `setScissorRect` is a render-pass encoder
call. No vocabulary redesign.

**One measurement can still refuse this, and it belongs to step 3.** WebGPU's scissor origin is the
top-left and WebGL 2's is the bottom-left. If the flip cannot be made to agree across the two to the
single channel the corpus holds every preset to, then a scissor draws two different pictures
depending on the backend — and **a capability that is not the same capability on both is worse than
one absent from both.** Step 3's fixture is what settles it, and this decision is written so that a
red fixture reverses it rather than being argued around.

**Measured.** `npm test` 945 over 80 files and `npm run type-check` clean, unchanged either side. One
doc comment; no behaviour and no type changed, which is what a decision step should move.

**Steps 3 and 4 are now available work**, and they are the build: the field, the refusal, the cost
answer, both backends, the cross-backend fixture, and the documents.

3. **If built: `RenderPassSpec` names an optional scissor rectangle**, `validate` refuses one outside
   the frame's own size the way it refuses a per-draw slice past the end of its buffer, `cost` says
   whether a scissor changes a cost, and both backends apply it — `setScissorRect` and `gl.scissor`
   with `gl.enable(gl.SCISSOR_TEST)`, with the flip between the two origins in one place, beside the
   one the viewport already uses. **The measurement**: a fixture whose scissor leaves a named number
   of pixels at the frame's clear colour, the two backends agreeing on it to the single channel the
   corpus already holds every preset to, `gate:browser` at 4 of 4 and the recording contract at its
   new count.
#### Landed on 2026-09-11, step 3, and the fixture found a defect nothing else could have

**The risky measurement was taken first, before any of this was built.** WebGPU's scissor origin is
the top-left and WebGL 2's the bottom-left, and step 2's decision was written so that a disagreement
reverses it. Raw APIs, no package code, an off-centre rectangle on a 64×32 target under the same
SwiftShader Chromium the browser gates use:

```
expected red pixels: 240      (a 24x10 rectangle)
WebGL 2 red pixels:  240
WebGPU  red pixels:  240
channels differing:  0 of 8192, worst 0
```

Zero. The flip is `height - y - height_of_rect` and it is written in one place, `submit/gl2.ts`,
beside the flip `readPixels` already needs.

**Then the fixture caught a real defect, and it is the reason this item insisted on one.**
`core-scissor` drawn through both backends and compared:

| | before the fix | after |
| --- | --- | --- |
| inset pixels, WebGPU | **480,000** — the whole frame | **75,600** |
| inset pixels, WebGL 2 | 75,600 | 75,600 |
| channels differing | 1,210,914 of 1,440,000, worst 219 | **9 of 1,440,000, worst 1** |
| hard jumps | 3,848 against 4,254 | 4,254 against 4,254 |

75,600 is 360 × 210, the rectangle's exact area. **WebGPU was applying no scissor at all**, and the
cause was not the backend: `graph/attachments.ts`'s `mergeGroups` folded the two passes into one
`beginRenderPass`, and a merged group replays its members as bundles, which cannot carry a scissor.
`mergeable` already excluded resolve, query and stencil for exactly that reason and a scissor was
missing from the list. **The WebGL 2 backend does not merge, which is why only one backend was wrong
— and why nothing short of a cross-backend fixture would have found it.** A test of either backend
alone would have passed.

**What was built.** `ScissorRect` and `RenderPassSpec.scissor` in `graph/types.ts`, exported as a
type; a well-formedness refusal in `validate` (whole numbers, a corner inside the attachment, a
positive extent) with the honest note that *fitting* the attachment is not checkable there, since a
texture may follow the frame; the answer at `FrameCost` that a scissor changes **no** figure it
reports and why; `setScissorRect` on the WebGPU path beside the stencil reference, which is the same
kind of pass state; `gl.scissor` with the flip on the WebGL 2 path; the merge exclusion above;
`setScissorRect` on the recording double and on the device double; and the declaration's own
`scissor`, lowered unchanged because both count from the top-left.

**A frame that names no scissor touches no scissor state at all**, which is the rule item 11 set for
blend, so every fixture that drew before this has the call stream it had — held by
`tests/submit-executor.test.ts`, which went red when a `gl.disable` was added unconditionally and is
why the rule is there.

**Measured.**

| | before | after |
| --- | --- | --- |
| `npm test` | 947 over 80 files | **954 over 81 files** |
| `npm run type-check` | clean | clean |
| `npm run gate:pack` | 17 of 17 | 17 of 17 |
| `npm run gate:browser` | 4 of 4 | 4 of 4 |
| recording contract | 18 of 18 | **19 of 19** |
| corpus draws | 28, 0 failed, 9 skips | **30, 0 failed, 9 skips** |
| run-time names on the door | 73 | 73 |

The door is unchanged because `ScissorRect` is a type. `core-scissor` draws on **both** backends —
it uses geometry rather than a fullscreen fragment frame precisely so that WebGL 2 does not skip it,
which is the trap `core-blend` was written to avoid and which `core-stencil` fell into.

**What the gates could not see, and one line of it matters more than usual.** Every number above is a
**software renderer**. `core-scissor` was added to `gates/card.mjs`'s `SCENE_TIER`, which is where the
cross-backend comparison is taken on real hardware — **and `gate:card` was not run**, so the
agreement is measured under SwiftShader and asserted on a card only by that list. The nine differing
channels are a SwiftShader reading and a real card will differ by more; the corpus tolerance is 8 per
channel and the worst here is 1.

4. **If built: `docs/API.md` and `docs/GUIDE-frame-graph.md` name it.** **The measurement**:
   `gate:pack`, and the door's export count against 69 run-time names.

#### Landed on 2026-09-11, step 4, and the export count it names is three releases stale

`docs/API.md` gains the scissor under *Describing a frame* and `docs/GUIDE-frame-graph.md` gains a
section of its own. Both say the three things a caller gets wrong otherwise: it is counted from the
**top-left** on both backends, it **clips after shading** so it makes nothing cheaper and `cost`
says so by not moving, and **two passes with different scissors are two passes**, because a merge
replays members as bundles and a bundle cannot carry one — which is the defect step 3 found.

**The measurement this step names is against "69 run-time names" and that number is stale.** The
door was at 69 when this item was written and is at **73** now, item 1 having landed
`declaredFrame`, `BLEND_MODE` and `groupsToCover` earlier the same day. The figure that matters is
that it is **73 either side of this step**: `ScissorRect` is a type and a type is not a run-time
name, so a whole capability reached the documents without the door's run-time surface moving.

**Measured.** `npm run gate:pack` 17 of 17, `npm test` 954 over 81 files, `npm run type-check`
clean, run-time names 73 before and after. Documents only.

### Done when, verified

- **A pass may name a scissor and both backends apply it.** `RenderPassSpec.scissor`, applied by
  `setScissorRect` and by `gl.scissor` with the flip; `core-scissor` puts the inset colour in
  exactly 75,600 pixels on each, the rectangle's own area.
- **`validate` refuses one that is not a rectangle.** `tests/graph-scissor.test.ts`, five cases.
- **`cost` says whether a scissor changes a cost.** It says no, asserted as `core-scissor`'s row in
  `tests/cost-corpus.test.ts` and written at `FrameCost`.
- **The two backends agree to the channel the corpus holds every preset to.** 9 of 1,440,000
  channels, worst 1, against a tolerance of 8 — **under the software renderer**. On a card this is
  asserted only by `core-scissor`'s place in `gates/card.mjs`'s `SCENE_TIER`, which has not been run.
- **`gate:browser` 4 of 4 and the recording contract at its new count.** 4 of 4 and 19 of 19.
- **`docs/API.md` and `docs/GUIDE-frame-graph.md` name it.** Both do.

**Item 16 is closed. The reading was taken on 2026-09-11**, `npm run gate:card` on this machine
with Siva present: **`core-scissor` on both backends, hard jumps 4254 against 4254, worst 1, 11 of
1,440,000 channels differ**, and `core-scissor` on the card 480,000 of 480,000 pixels lit. Under the
software renderer the same preset read 9 of 1,440,000, worst 1, against a tolerance of 8 — the same
order, a different count, both far inside tolerance. The gate was 29 of 29 with 0 FAIL over 19
corpus presets. `docs/DEVICES.md` carries the row. **Nothing in item 16 is outstanding.**

### Done when

- Finding D names `scissor` alone, says a viewport exists on the draw path and is declared in no
  graph, and no longer claims that consumer's 3.1.0 needs a scissor.
- A written decision in `graph/types.ts` says whether a pass may name a scissor, with its reversal
  and its trigger, whichever way it went.
- If built: a fixture draws a scissored pass, the two backends agree on it to the single channel,
  `validate` refuses a rectangle outside the frame by name, and `docs/API.md` names the field.
- `npm test` and `npm run type-check` are green; `gate:browser` at 4 of 4 with the recording contract
  at its count, and `gate:pack` green on step 4.
- The commit says the card gate was not re-taken.

**What would change the answer.** If step 2 decides a rectangle clip is caller-side — drawn into a
texture the caller owns and presented — the item closes at step 2 with that written where the pass
type is, and this file gains one line saying so, so the question is not re-opened by the next reader
who notices `setScissorRect` is unreachable.
## Item 17 — the live path cannot read back the frame it is showing

**Opened on 2026-09-11, out of reading 11 of the campaign above. Reading 11 was wrong in half and the
half that is right is this item**, which is recorded here rather than quietly narrowed.

**What the reading got wrong.** It said no readback is at the door.
`FrameRenderer.frame(shader, uniforms, into?)` returns `Promise<Uint8Array>` — RGBA, top row first,
with the row-stride repack owned in the library (§17 decision 7, item 29) — and `createFrameRenderer`
is exported, so **a one-shot caller reads a frame back through the published door today**.
**Re-read on 2026-09-11 by step 1, and the implementation claim was wrong**: `frame` has one
implementation, `gpu/renderer.ts:264-267`, and it delegates to `Backend.readPixels` — declared at
`graph/types.ts:1024` and implemented at `gpu/webgpu.ts:1243` and `gpu/webgl2.ts:1649`. The two
line ranges this paragraph used to name are the two backends' `readPixels`, moved, and they are one
level below the door rather than two implementations of it. It matters to step 2: a readback that
already has a single home needs no second one, and that is what step 2's `Done when` asks for.

**What is right, re-verified on 2026-09-11, is that the live path has none.** `Surface` at
`host/surface.ts:39-66` carries `start`, `stop`, `setGraph`, `resize`, `dispose`, `running` and
`backend`. No member gives back pixels. **And the canvas cannot substitute.**
`gpu/webgpu.ts:344-352` configures the canvas context
`RENDER_ATTACHMENT | COPY_DST` and copies the frame onto the current drawable; the texture that
carries `COPY_SRC` is the backend's own target at `:325`, and that is the one `readPixels` reads —
both line numbers re-read on 2026-09-11, the ones this paragraph carried having moved. The
consumer's reading, on a card on 2026-09-09 and not re-takeable here: `drawImage` of the drawn canvas
into a 2D context gave `(0,0,0,0)` at every one of 120,000 pixels, while a screenshot of that same
canvas read `(240, 92, 51)` inside the triangle.

**Why it stands on this package's own merits.** `gpu/renderer.ts`'s own header says there are two
interfaces because a build script and a page want different things, and that the one-shot interface
is the primitive with the live one built on top of it. **A page wanting one frame of what it is
already showing has to build a second renderer over a second canvas and draw the frame twice** — and
on WebGL 2 it cannot reuse the first canvas at all, for the reason item 14 is about. The readback
arithmetic is already owned here and has one home; the live path is the one path that cannot reach
it.

### Steps

1. **Decide where the readback goes and write it where the decision is.** Two shapes: `Surface`
   grows a `read()` that draws and reads on the next tick, or `Surface` exposes the `FrameRenderer`
   it holds and the readback stays the one that already exists. **The second adds no name and hands
   out the renderer's whole lifetime**, which is the cost to weigh against the first's one new name.
   **The measurement**: the door's export count before and after against **73 run-time names**, and
   `gate:pack`. **This step used to say 69, and 69 was three releases stale** — item 16 step 4
   measured 73 on the same day, and step 1 re-measured 73.
2. **Whichever lands, one path reads pixels back and the row-stride repack is not written a second
   time.** **The measurement**: a test reading a known frame back through the live path on the
   WebGL 2 double, `npm test` at its new count, and the surface gate at 21 of 21.
3. **`docs/API.md` and `docs/GUIDE-backends.md` say a live surface can be read and what it costs.**
   `FrameRenderer.frame`'s own comment already carries a reading — 1.9 to 2.5 ms a frame drawing
   against 5.0 drawing and reading, on one fullscreen shader at 1200x750 — and **that number is
   quoted as the dated reading it is rather than re-asserted**, since no unattended session can
   re-take it. **The measurement**: `tests/api-signatures.test.ts` and `tests/docs-code.test.ts`
   green.

### Done when

- A caller holding a `Surface` reads back the pixels it is showing, through one published path,
  shown by a test.
- Neither a second canvas nor a second renderer is needed to do it.
- The row-stride repack has one home, read off the tree rather than asserted.
- `docs/API.md` names the path; `npm test`, `npm run type-check` and `gate:pack` are green;
  `gate:browser` at 4 of 4 with the surface gate at 21 of 21.
- The commit says the card gate was not re-taken and that the `(0,0,0,0)` reading belongs to another
  repository's session.

### Landed on 2026-09-11, step 3: the documents name the path, and the canvas trap is named with them

`docs/API.md` carries `Surface.read()` under "Getting something on the screen": the shape, the byte
order, that it draws the frame it reads rather than taking the last tick's, what `null` means, the
cost, and why it is a method rather than an accessor onto the renderer. `docs/GUIDE-backends.md`
gains a paragraph under "What WebGL 2 reaches today" saying both backends read back and a live
surface can too, **and a second one saying not to read the canvas instead** — which is the half of
reading 11 that was right and the thing a reader would otherwise try first.

**Two claims were checked against the tree before they were written down.** That WebGPU's readback
pads each row to an alignment and the package unpads it: `gpu/webgpu.ts:1252-1267`, `ROW_ALIGNMENT`
and the loop under it. That WebGL 2's gives the bottom row first and the package flips it:
`gpu/webgl2.ts:1655-1663`.

**The `(0,0,0,0)` reading is attributed where it is quoted.** It was taken on a card on 2026-09-09
in the consuming package's repository and no gate here can re-take it, and the guide says so on the
line rather than letting the number read as this repository's.

**Measured.** `tests/api-signatures.test.ts` and `tests/docs-code.test.ts` green, 5 over 2 files.
`npm test` 960 over 81 files, `npm run type-check` clean, `npm run gate:pack` 17 of 17, run-time
names 73.

**What the gates could not see.** `docs-code.test.ts` compiles the code blocks in the documents and
these additions are prose, so nothing here was executed: the two line-number claims above were read
by hand and the cost figure is quoted, not produced. `gate:browser` was not re-run for a documents
change and `gate:card` was not re-taken.

### Done when, verified

- **A caller holding a `Surface` reads back the pixels it is showing, through one published path.**
  `Surface.read()`, shown by six tests in `tests/renderer-surface.test.ts` on the WebGL 2 double —
  the top row first against `bottomUpFrame`, and null after a lost context and after `dispose`.
- **Neither a second canvas nor a second renderer is needed.** Asserted rather than argued: one
  `getContext` is ever asked for across a `read()`, which is the test "needs no second canvas and no
  second renderer to do it".
- **The row-stride repack has one home, read off the tree.** `read()` calls `FrameRenderer.frame`,
  the only caller of `Backend.readPixels`, whose repack is written once per backend —
  `gpu/webgpu.ts:1252-1267` and `gpu/webgl2.ts:1655-1663`. Inverting the WebGL 2 flip turns the new
  test red, so the one home is the one under test.
- **`docs/API.md` names the path.** It does, and so does `docs/GUIDE-backends.md`.
- **`npm test`, `npm run type-check` and `gate:pack` green.** 960 over 81 files, clean, 17 of 17.
- **`gate:browser` at 4 of 4 with the surface gate at 21 of 21.** **Half satisfied, and the half is
  named.** The surface gate ran alone at 21 of 21 on step 2. The other three were not run, so
  `4 of 4` is not claimed here.
- **The commit says the card gate was not re-taken and that the `(0,0,0,0)` reading belongs to
  another repository's session.** Both said, in every commit of the three and in the guide itself.

**Item 17 is closed. The gap the three steps could not close was closed on 2026-09-11** by a check
added to `gates/card.mjs` and run with Siva present. A surface on a canvas on the page, its loop
running, reading itself back on a real driver: **480,000 of 480,000 pixels are the drawn colour,
worst channel off by 0**, the loop still running after the read and `null` after `dispose`. So the
live path is no longer covered only by a double.

**The same run re-takes the reading this item was opened on.** The consumer measured `(0,0,0,0)` from
`drawImage` of a drawn canvas on a card on 2026-09-09, in their repository. The new check draws that
same canvas into a 2D context and reads **alpha 0 at the centre** — the same finding, on this
machine, in this package, which the item's text said could not be re-taken here. It is reported and
never gated, because a browser that changed it would not be a fault in this package.

The gate is **30 of 30** with the check added. `docs/DEVICES.md` carries the row.

**What would change the answer.** If step 1 finds that reading the live path back requires the
surface to stop its own loop and re-enter it — which would make `read()` a control operation wearing
a reading's name — then the readback is the `FrameRenderer`'s and `Surface` exposes it, and the
reason goes on `Surface` rather than on the new name that was not added.

### Landed on 2026-09-11, step 1: the accessor is refused on a sharper ground than the step had

**`Surface` is to grow `read(): Promise<Uint8Array>`.** The decision is written above the `Surface`
interface in `host/surface.ts` with its reversal and its trigger, and the member itself is step 2's —
which is why this step changes no run-time name.

**The step named the accessor's cost as "hands out the renderer's whole lifetime". The real cost is
narrower and worse.** The renderer a surface holds is a `let` that three paths below move:
`onLost` disposes it and nulls it, `onRestored` builds a second one and assigns that, and `dispose`
nulls it. So an accessor hands out a reference this file invalidates on its own schedule — a caller
holding it across a `webglcontextlost` holds a disposed object, and one holding it across the
restore holds the renderer that is no longer drawing this canvas, with nothing on either to say so.
The saving was one name on the door; the cost is a silently wrong object in the one case
`host/surface.ts` exists to survive. A method reading the renderer at call time has no window to be
stale in.

**The trigger in "What would change the answer" did not fire**, and it was checked rather than
assumed: `frame` draws and reads against the backend's own target in one step, so `read()` draws one
extra frame at the current clock and the next tick redraws over it. No stopping the loop, no
re-entering it. The WebGPU canvas context is the thing to watch — `RENDER_ATTACHMENT | COPY_DST` at
`gpu/webgpu.ts:344-352`, with `COPY_SRC` only on the backend's own target at `:325` — and that is
written at the decision.

**Three of the item's readings had moved and are corrected above**: `frame` has one implementation
at `gpu/renderer.ts:264-267` rather than two in the backends, the two `webgpu.ts` line ranges are
re-read, and the step's "69 run-time names" was three releases stale.

**Measured.** Run-time names on the first door **73 before and 73 after**, counted off `index.ts`
rather than remembered. `npm run gate:pack` 17 of 17, `npm test` 954 over 81 files, `npm run
type-check` clean.
### Landed on 2026-09-11, step 2: the surface reads back, and step 1's signature was narrowed by one word

**`Surface.read(): Promise<Uint8Array | null>`**, implemented in `host/surface.ts` as one call to
`renderer.frame(current, options.uniforms(elapsed))`. **Step 1 wrote the signature as
`Promise<Uint8Array>` and step 2 narrowed it to admit null**, which is a correction rather than a
re-plan: a surface whose card has been taken back has no pixels, and of the three available answers
— a throw, a null, a buffer of zeroes — the last is the only dishonest one and this file's own
precedent is already null, `createSurface` and `setGraph` both answering that way. The reason is
written at the decision.

**The row-stride repack has one home and this did not add a second**, read off the tree: `read()`
calls `FrameRenderer.frame`, which is the only caller of `Backend.readPixels`, whose flip is written
once per backend. **A mutation proved the assertion is live** — inverting the flip in
`gpu/webgl2.ts` turns the new top-row test red, 1 failed of 23, and the backend was restored.

**Six tests on the WebGL 2 double**, in `tests/renderer-surface.test.ts`: the top row comes back
first, the read draws its own frame rather than taking the last tick's, one `getContext` was ever
asked for so no second canvas or renderer was built, the loop is left running with no animation
frame queued or cancelled, and null comes back after a lost context and after `dispose`. The double
is WebGL 2 rather than WebGPU because the readback under test is the backend's and the WebGPU fake
keeps no pixels.

**Measured.** `npm test` **960 over 81 files, 954 before**. `npm run type-check` clean, `npm run
gate:pack` 17 of 17, run-time names 73 before and after — a member on an interface is a type and
reaches no door. **The surface gate 21 of 21**, run alone.

**What the gates could not see.** The surface gate at 21 of 21 is the count it already had: it does
not exercise `read()`, so nothing in it covers this and the 21 is evidence that the live path still
works rather than that the new member does. That coverage is the six unit tests and they are against
a double — **no real driver has read a frame back through `Surface.read()`**. `gate:browser`'s other
three were not run, and **`gate:card` was not re-taken**; the 5.0 ms against 1.9 to 2.5 ms cost is
still the dated reading quoted from `FrameRenderer.frame`.


**What the gates could not see.** Nothing executable changed, so a green run proves only that a
comment compiles: there is no `read()` to test until step 2. `gate:browser` was not run for a
comment, and **`gate:card` was not re-taken** — the 5.0 ms against 1.9 to 2.5 ms reading this
decision quotes is the dated one already carried on `FrameRenderer.frame`, re-quoted and not
re-measured.

---

## Item 18 — the program cache is keyed on the geometry bytes, so a picture whose shape moves recompiles every frame

**Opened on 2026-09-11, out of reading 12 of the campaign above. Its first step is a measurement this
repository can take**, because what the defect *costs* is unmeasured and measuring it properly needs
a card.

**The reading of the code, re-verified on 2026-09-11.** `frameKey` at `pipeline/cache.ts:337-351`
serialises `frame.resources` through `canonical` at `:312-316`, whose replacer turns a `Uint8Array`
into `{ $bytes: <a latin1 string of every byte> }`. **So a `VertexResource.data` is in the key byte
for byte.** `gpu/renderer.ts:170-177` holds a `WeakMap<FrameGraph, string>` in front of it, keyed on
the frame *object*, and its own comment gives the reason that is enough: "a frame is a fresh object
per edit and its fields never change after it is made". **A frame rebuilt once per animation tick is
a fresh object every tick**, so that WeakMap misses every tick, `frameKey` runs, the string differs
because the geometry differs, `programs` misses too, and `backend.program(shader)` compiles.

**What is already there to fix it.** `VertexResource.source` at `graph/types.ts:269` is the field
that would let a frame name geometry rather than carry it, and `graph/types.ts:266-268` already
states the split: "the build writes an address and the runtime fills in what came back from it."

**What is measured and what is not.** The paragraphs above are a reading of this tree's source. The
figure of 106,632 bytes serialised per frame for one real figure was counted in the consumer's
session and is theirs. **What a recompile costs in milliseconds is unmeasured on any machine**,
because it needs a card and `gate:card` never runs unattended. So step 1 takes the measurement this
repository *can* take and the item is not worked past it on a guess.

**Why it stands on this package's own merits.** `gpu/renderer.ts:21-27` says why the cache exists —
"compiling is most of what a frame costs when the frame is one triangle" — and why
`PROGRAM_CACHE_LIMIT` is 16: "a program owns a set of card resources, so a renderer that never lets
one go grows its card memory by one source's worth every time a reader edits and recompiles."
**A cache whose key contains the one field that changes every frame cannot hit for a moving picture,
and it evicts sixteen programs' worth of card resources while missing.** The comment above the key
says "a false miss only recompiles"; the reading is that a false miss is the *normal* case for a
picture whose geometry moves, which is a different claim from the one that comment is making.

**The consumer's slow page was not this package's, and the line claiming it was is withdrawn.**
`altpsyche.dev` drew a figure at 83.3 ms a frame against an SVG painter's 16.7 and the cost was in
`@altpsyche/maths`, whose `gpuFrame` flattened every curve ten times finer than the picture could
show: 104,656 triangles where a fifth of a pixel as drawn is 23,632. That package fixed it at 3.0.2
and the same page now draws at 16.7. Nothing is waiting on this item from over there.

**The consumer measured it on a card on 2026-09-20 and the predicted symptom is not there.**
`altpsyche.dev` drew a figure of 1,688 marks on a page through `paintGpu` on WebGL 2, on a window on
a real card, and counted the calls over 60 animating frames: **1 `drawArraysInstanced`, 1
`bufferSubData` and 3 `useProgram` a frame, and 0 programs created or linked**. `JSON.stringify` ran
**2.07 times a frame over 3,759 characters at 0.0 ms**, so nothing serialised a `VertexResource`'s
bytes on that path either. So on a moving picture drawn through the WebGL 2 backend the cache hits
and the key costs nothing, which is the opposite of what reading the code predicted.

**The cost that reading chased turned out to be the consumer's own**, at a tolerance its page never
named, so the 66 ms it could not account for was flattening rather than anything here. **So step 1
below is still owed on its own merits**: what a false miss costs is unmeasured, and the measurement
above says only that a moving picture on WebGL 2 is not missing.

### Steps

1. **Measure it here, before changing anything.** A node test building sixty frames of one figure's
   geometry as fresh objects and counting, through the WebGL 2 double: `frameKey` calls, the key's
   length in characters, and `backend.program` calls. **The measurement**: those three counts over
   sixty frames, taken by `npm test` on this machine, **with the wall-clock cost of a recompile named
   as unmeasured and needing a card.** If the compile count is already one, the item closes here as
   refused with that count recorded.
2. **Answered by Siva on 2026-09-11: the upload moves out of program-build.** The steps below are
   this step rewritten to that answer, and the fork that was here is recorded under
   "What the fork was" at the end of the item so the refused arm is not re-argued.

   **What the answer costs, read off the tree before planning it.** The bytes are in the key
   because the program owns the upload — `gpu/webgpu.ts:673-676` writes `resource.data` inside
   `program(frame)` — and the compiled program a backend returns is
   `{ setUniforms, draw, dispose }` at `graph/types.ts:994-1010`. **Nothing on it can refill a
   buffer.** So the geometry cannot leave the key until a program can be handed the bytes of the
   frame it is being drawn with; drop the bytes from the key first and a cache hit draws the
   *previous* frame's geometry, silently, which is the exact false hit `frameKey`'s header says it
   exists to prevent. The order below is forced by that and is not a preference.

   **The upload sites, all of them, so none is missed**: `gpu/webgpu.ts:527`, `:674` and `:767`
   (buffer, geometry buffer, texture) and `gpu/webgl2.ts:896`, `:909`, `:1038` and `:1061`.
   `arena.wrote` at `:675` is byte accounting that has to move with the write rather than stay at
   build.

3. **A compiled program can be refilled from a frame, and nothing calls it yet.** Both backends'
   program gains one member that re-uploads the resource bytes of a frame handed to it. **Additive
   and inert**: no key changes, no caller calls it, so the picture cannot move. The decision, its
   reversal and its trigger go on the new member and at `Backend.program`. **The measurement**:
   `npm test` at its new count with a test per backend double showing the re-upload reaching
   `writeBuffer`/`bufferData`, `npm run type-check`, and run-time names — which should not move,
   the member being a type.

**Landed on 2026-09-11, step 3.** `resource/refill.ts` holds the rule — which resources are
refilled, and that a byte length that moved is refused by name rather than written past — generic
over the buffer type, because the two backends hold a `GPUBuffer` and a `WebGLBuffer` and the rule is
one rule. Both backends gained a `refill(next)` member recording every data-carrying buffer by
resource index at build, and `Backend.program` at `graph/types.ts` declares it. **Additive and inert:
nothing calls it**, so the picture cannot have moved.

**Two things the plan did not know.** The arena already had the right ledger: `wrote()` is documented
as first contents and `sent()` as a re-upload into a resource already made, so a refill counts
through `sent` and the accounting needed no new concept. And **WebGL 2 refills with `bufferSubData`
rather than a second `bufferData`** — respecifying drops the store the driver placed and asks for
another, which is the allocation this item exists to avoid. `tests/support/fake-gl.ts` gained
`bufferSubData` as a separate recorder for exactly that reason: a double folding both under one name
could not show the difference the backend is making.

**Measured.** `npm test` **967 over 83 files, 963 over 82 before** — 4 new tests, two per backend
double. `npm run type-check` clean, `npm run gate:pack` 17 of 17, run-time names 73 before and after.
`tests/import-graph.test.ts` needed `resource/refill.ts` adding to its shipping list, which is the
check doing its job.

**What the gates could not see.** The tests assert the second frame's bytes reached the buffer — the
WebGPU one reads the mark off the trace, the WebGL 2 one off `bufferSubData`'s first byte — but **a
double cannot show the draw then read that buffer**. A refill that writes a buffer nothing samples
looks identical here, and that is step 6's check on a card. Textures are deliberately not refilled
and their bytes still identify a program. `gate:browser` and `gate:card` were not run for an inert
member.

4. **The geometry bytes leave the key and the renderer refills on a hit.** `frameKey` stops
   serialising a resource's `data`; `programFor` refills a cached program from the frame it was
   asked for. **This is the commit the picture can move in**, which is why it lands after the
   refill exists and with the tests of step 5 written against it. `frameKey`'s header is reworded
   in the same commit: its "items 13 and 15" are the *old queue's*, deleted at 0.3.0, and this
   file's items 13 and 15 are the `createFrameRenderer` throw and the `probe()` canvases.
   `gpu/webgpu.ts`'s "a page changes a buffer by re-submitting the graph rather than mutating a
   held program" (item 98) becomes false in this commit and is rewritten with it. **The
   measurement**: `tests/program-cache-moving-geometry.test.ts` re-taken — it is written to go red
   on all three of sixty links, one link, and 31,335 characters, so it has to be updated in this
   commit and the new numbers quoted.

**Landed on 2026-09-11, step 4, and the picture did not move on a card.** `keyableResources` in
`pipeline/cache.ts` replaces a vertices, indices or buffer resource's `data` with its byte length;
`programFor` in `gpu/renderer.ts` refills a cached program from the frame it was asked for. Textures
keep their bytes, being the kind that is not refilled.

**The three numbers step 1 pinned, re-taken:**

```
                                 before        after
sixty ticks, geometry moving     60 links      1 link
sixty ticks, bytes held still     1 link       1 link
the key, over 7,696 bytes        31,335 ch     1,319 ch
```

**The key went from four times the geometry to a sixth of it.** Both per-tick costs are gone: the
compile because geometry no longer identifies a program, and the escaping because the bytes are no
longer in the string.

**A page that does not move pays nothing.** The refill is an identity test on the arrays rather than
a comparison of contents, so one frame object re-submitted sixty times writes no buffer at all —
asserted. That is sound on the invariant the renderer already relies on one level up, which its own
`WeakMap` comment states: a frame is a fresh object per edit and its fields never change after it is
made.

**A figure that grew still misses**, asserted with the same `id` so the length is the only
difference. It has to miss rather than hit and be refused by `refillBuffers`: a miss recompiles,
which is correct, where a throw would turn resizing a figure into an error a page never asked for.

**One pre-existing test asserted the old rule and was rewritten.** `tests/pipeline-cache.test.ts`'s
"carries a resource's bytes exactly, so one byte apart is one key apart" was true until this step and
is now false by decision, not by defect. It now asserts that same-length bytes share a key and
different-length bytes do not, and it carries the old sentence and the reason it changed.

**Two comments that this commit falsified were rewritten with it**, as the plan said they must be:
`gpu/webgpu.ts`'s item-98 line, and `frameKey`'s forward reference to "items 13 and 15" — the old
queue's, deleted at 0.3.0, whose numbering this repository has since reused.

**Measured.** `npm test` **969 over 83 files**, `npm run type-check` clean, `npm run gate:pack` 17 of
17, run-time names 73. **`gate:browser` 4 of 4 with the surface gate at 21 of 21** — including its
two re-submitted-buffer checks, which exercise the very path this step changed. **`gate:card` 30 of
30 on nvidia / blackwell**: every preset's pixel count identical to the run before this landed, and
every cross-backend figure identical — scissor 11, blend 0, stencil 0, count 0, scene 11, draw-list
36, material 18.

**What the gates could not see.** The card gate draws each preset once, so **it did not exercise a
cache hit**: it proves this step broke nothing that was drawing, not that a refilled buffer is what a
moving figure's draw reads. That is still step 6 and is the one thing no double and no single-draw
gate can say.

5. **A test per field `frameKey` reads, and one the fix could break.** Two frames differing in any
   one field `frameKey` still reads get two programs — written against the fields rather than
   against the new key, per `CONTRIBUTING.md`. **And the one step 4 puts at risk**: two frames
   differing *only* in geometry bytes now share a program and must still draw **different
   pictures**, which is the false-hit question answered by the refill instead of by the key. A
   double can show the second buffer was written; it cannot show the card read it. **The
   measurement**: each red on a pair differing only in that field, and `gate:browser` at 4 of 4
   with the recording contract at its count.

**Landed on 2026-09-11, step 5.** `tests/program-key-fields.test.ts`, 11 tests. Eight name a field
the key reads — `id`, `modules`, `pipelines`, `resources`, `passes`, `present`, `swap`, and a
resource's byte length — and each asserts that two frames differing only in that field are two
programs. **Written against the fields rather than against the new key**, so a later change that
drops one from the key goes red and names it.

**Three cover the case step 4 put at risk.** Two frames differing only in geometry bytes share a key
deliberately, which is only correct if the cached program draws the second frame's bytes. The
assertion is the **order**: the refill lands before the draw that reads it, read off the double's
call log, and the bytes that landed are the second frame's. A third asserts that refilling twice with
the same array writes once, which is what keeps a static page from paying for the fix.

**A mutation proved both guards are live.** Removing `cached.refill(shader)` from `programFor` turns
exactly two tests red — this file's ordering test and
`tests/program-cache-moving-geometry.test.ts`'s sixty-frame test — and nothing else. So the
mechanism is guarded by something that fails when it is absent, not by tests that pass either way.
The renderer was restored.

**Measured.** `npm test` **980 over 84 files, 969 over 83 before**. `npm run type-check` clean,
`gate:browser` **4 of 4 with the surface gate at 21 of 21**.

**What the gates could not see.** Every assertion here is against a double. The ordering test shows
the backend issued the upload before the draw; it cannot show the driver honoured that order, or that
the draw sampled the refilled buffer rather than a stale one the fake never distinguishes. That is
step 6 and it is the last thing in this item.

**Landed on 2026-09-11, step 6, and the mutation is the reading that matters.** A check in
`gates/card.mjs` draws one triangle whose geometry moves from the left half of the frame to the
right between two frames through one `createFrameRenderer`, and asserts **both halves of the claim
together**: the two frames share a program key, and the picture moved.

```
one program for both frames: true
first frame   86,400 left / 0 right
second frame       0 left / 86,400 right
```

**Either half alone proves nothing**, which is why they are asserted together. One key and one
picture is a cache that hits and never refills — the silent stale draw. Two keys and two pictures is
the recompile this item removed, passing for the wrong reason.

**Removing `cached.refill(shader)` turns this check red on the card with exactly the stale-draw
signature**: `second frame 86,400 left / 0 right`, identical to the first. That is the failure no
double can produce — both fakes record a buffer write whether or not the draw reads it — and it is
the whole reason this step exists. The renderer was restored and `git diff` confirms it.

**Measured.** `npm run gate:card` **31 of 31 on nvidia / blackwell**, 30 of 30 before this check.
`npm test` 980 over 84 files and `npm run type-check` clean, both unchanged — the commit is a gate.

### Done when, verified

- **A picture whose geometry moves compiles once rather than every frame.** Sixty ticks of one 16x16
  quad grid: **60 links before, 1 after**, `tests/program-cache-moving-geometry.test.ts`.
- **The key stops carrying the bytes.** **31,335 characters before, 1,319 after** over the same
  7,696 bytes of geometry — from four times the geometry to a sixth of it.
- **No false hit is bought with it.** Eight fields still separate two frames, one test each,
  written against the fields rather than the key; a resource's byte length is still exact, so a
  figure that grew misses and recompiles rather than hitting a buffer built for the smaller one.
- **The refilled bytes are what the card draws.** `gate:card` 31 of 31, and removing the refill
  turns that check red on real hardware with the stale-draw signature.
- **A page that does not move pays nothing.** One frame object re-submitted sixty times refills zero
  buffers — the refill is an identity test on the arrays.
- **Nothing that was drawing stopped.** `gate:card` every preset's pixel count and every
  cross-backend figure identical across the item; `gate:browser` 4 of 4 with the surface gate at
  21 of 21.

**Item 18 is closed.** What is not measured, and is named rather than left implied: **what a
recompile costs in milliseconds is still unknown on any machine.** Every count in this item is a
count of compiles, characters and pixels, never of time. The item was argued and settled on the
counts, and that is what it claims.

### Done when

- A frame whose `VertexResource.data` changes every tick compiles its program once over sixty
  frames, shown by a count through the WebGL 2 double, against the count step 1 recorded.
- Two frames differing in anything a program bakes in still get two programs, shown by a test per
  field `frameKey` reads.
- The decision, its reversal and its trigger are written at `frameKey`.
- `npm test` and `npm run type-check` are green; `gate:browser` at 4 of 4 with the recording contract
  at its count.
- The commit says what a card would have measured and this did not: the milliseconds one recompile
  costs, and therefore what the fix is worth in time rather than in compiles.

**What would change the answer.** If step 1 finds the compile count is already one — the WeakMap
hitting because a caller reuses its frame object — **the item closes as refused with that count
recorded**, and this file gains a line saying `frameKey` serialises geometry bytes and that it costs a
serialisation per new frame object rather than a compile. That line is worth having either way,
because the next reader will find the same replacer and file the same item.

---

## Item 19 — three presets draw on one backend and compare nothing, for one reason each time

**Opened on 2026-09-11 by item 2's step 4**, which fixed a fourth instance of it and measured the
cost. `gates/corpus.mjs` skips a preset on WebGL 2 where its pipeline names no vertex stage — "a
fullscreen WGSL frame, which bakes no vertex for WebGL 2 to link" — because the backend's own three
corners are its program rather than the shader's, so there is nothing for naga to bake and nothing
for WebGL 2 to link. A preset skipped on one backend is drawn on one backend, and a preset drawn on
one backend compares nothing.

**That is not hypothetical and this file has two instances of the damage.** `core-depth` blended and
drew unblended on WebGL 2 for as long as it was in the corpus, found by item 11, and nothing saw it
because the cross-backend comparison covered three scene presets. `core-stencil` had the two backends
using different stencil references, found by item 2's step 1, and nothing saw it because that preset
was skipped here. Both were silent for the same reason: no comparison existed to be red.

**The three that remain**, each a fullscreen WGSL frame whose pipeline names no vertex stage:
`core-texture`, `core-target` and `core-mips`. They are three of the nine WebGL 2 skips the corpus
gate reports; the other six are real capability answers — a compute stage, a storage buffer, a
per-target blend, a buffer no pipeline reads — and are not this item's.

**The fix is the one step 4 took** and it is small: a vertex entry point that spends the frame's own
grid straight into clip space, the pass naming it and the geometry it reads, and the preset stops
being skipped. `core-count` was written that way from the start and `core-stencil` was changed to it,
both on 2026-09-11, so there are two worked examples in the tree.

**What it is not.** It is not an argument for removing the backend's own corners: a caller writing a
one-pass fullscreen WGSL frame should still be able to draw one without authoring a vertex stage, and
`toy/frame.ts` is where that convenience lives. What this item says is that a *corpus preset* — a
thing whose whole purpose is to be drawn by both backends and compared — may not use it.

### Steps

1. ~~`core-texture` gains a vertex stage for its fullscreen pass.~~ **Landed on 2026-09-11.** One
   quad covering the frame, a `cover` vertex stage spending the grid's own corners straight into
   clip space, and the pass naming both. `npm run translate` re-baked the corpus —
   `vertex:cover 522 bytes of GLSL ES 3.00`.

   **Measured.** The corpus gate: **9 WebGL 2 skips before, 8 after**, and **30 draws before, 31
   after** — `core-texture` is off the skip list and drawing on both backends. Its card reading is
   **480,000 of 480,000 pixels lit, exactly as before**, so the convenience was replaced and not the
   picture. `npm test` 980 over 84 files unchanged, `npm run type-check` clean, `gate:browser` 4 of
   4, `gate:card` 31 of 31.

   **Four tests had to move, and three of them were pinning the old shape rather than breaking.**
   `tests/renderer-texture.test.ts` hand-wrote `new Map([[1, bytes]])` and reached for
   `loadPictureFixture`, which insists a fixture generates exactly one thing — this frame now
   generates three. It builds the index map off each resource's own `source` now, which is what it
   should always have done; the picture is still resource 1. Its "one render pass over three
   corners" assertion is now "over the quad it declares", `drawIndexed` of 6 rather than `draw` of 3.
   `tests/translate-build.test.ts`'s entry-point total went 48 to 49.

   **The fourth is a structural finding steps 2 and 3 inherit.** Two tests used `core-texture` as
   their example of a *fullscreen preset that bakes no vertex* — the very property this item
   removes. **After step 3 there will be no such preset left to borrow**, which is the correct end
   state rather than a problem: a corpus preset exists to be drawn by both backends and compared,
   and the convenience these check belongs to the library. `tests/corpus-webgl2-outcome.test.ts` has
   been moved onto a fullscreen frame it builds itself with `wgslFrame`, which is the permanent
   answer. `tests/webgl2-baked-glsl.test.ts` was pointed at `core-target` as a stop-gap and **says
   in its own comment that it must move the same way at step 3** — step 3 is not done until it has.
2. ~~The same for `core-target`.~~ **Landed on 2026-09-11.** Its grading pass covers with the
   `sheet` the first pass already draws rather than with a grid of its own: `place` runs 0 to 1
   across and down whatever the grid's density, so 576 quads cover the frame the same way one does.
   `core-count` shares its geometry between passes for the same reason.

   **Measured.** The corpus gate: **8 WebGL 2 skips before, 7 after**, and **31 draws before, 32
   after**. **`core-target on the card` 248,832 of 480,000 pixels lit, identical to its reading
   before the change** — and unlike step 1's this one is not saturated, so "unchanged" here is a
   real comparison and not just "nothing went dark". `npm test` 980 over 84 files, `npm run
   type-check` clean, `gate:browser` 4 of 4, `gate:card` 31 of 31. `npm run translate` baked
   `vertex:cover 639 bytes`, and `tests/translate-build.test.ts`'s entry total went 49 to 50.

   **Step 3's inherited work was done here instead**, because doing it at step 3 would have meant
   breaking the same test twice for the right reason. `tests/webgl2-baked-glsl.test.ts` no longer
   borrows a corpus preset for its fullscreen example — it builds the frame and the fragment-only
   bake itself, and says why in its own comment. A test that borrows a corpus preset for a property
   the corpus is being cured of keeps breaking correctly and reading like a defect.

3. ~~The same for `core-mips`, the last of the three.~~ **Landed on 2026-09-11.** One quad covering
   the frame and a `cover` stage, the same change as `core-texture`'s, which it matches in shape.

   **Measured.** The corpus gate: **7 WebGL 2 skips before, 6 after**, and **32 draws before, 33
   after**. **`core-mips on the card` 479,952 of 480,000 pixels lit, identical to its reading before
   the change.** `npm run translate` baked `vertex:cover 512 bytes`; entry total 50 to 51. `npm
   test` 980 over 84 files, `npm run type-check` clean, `gate:browser` 4 of 4, `gate:card` 31 of 31.

   **The first line of this item's `Done when` is met.** All six remaining WebGL 2 skips are real
   capability answers — three compute stages, a storage buffer, a per-target blend, and a buffer no
   pipeline reads. **Not one is "a fullscreen WGSL frame, which bakes no vertex for WebGL 2 to
   link".** Only the entry-point count needed updating in this step, because steps 1 and 2 had
   already moved every test that depended on a corpus preset having that property.

4. ~~Whichever of the three are worth comparing channel for channel go on `gates/card.mjs`'s
   cross-backend list.~~ **Landed on 2026-09-11, and it found what the item was built to find.**

   All three were added and the gate was run. **`core-target` agrees** — hard jumps 26,856 against
   26,855, **worst 2, 77 of 1,440,000 channels differ** — and is on the list.

   **`core-texture` and `core-mips` do not agree, and not narrowly:**

   ```
   core-texture   hard jumps     0 against     0, worst 235, 1,424,706 of 1,440,000 differ
   core-mips      hard jumps 7,725 against 7,731, worst 128, 1,401,861 of 1,440,000 differ
   ```

   Almost every channel, against a tolerance of 8. **Both presets have been drawing two different
   pictures on the two backends for as long as they have existed**, and nothing was red because
   both were skipped on WebGL 2 for want of a baked vertex — which is precisely the damage this
   item's own opening paragraph describes, now with a third and fourth instance.

   They are **held off the list under item 20** rather than added red. A gate expected to be red
   stops being read, and a red gate standing in for an item is not a measurement.

### Done when, verified

- **No preset is skipped on WebGL 2 for want of a baked vertex, and the corpus gate's own skip count
  says so.** **9 skips and 30 draws when the item opened, 6 and 33 now.** All six remaining are real
  capability answers: three compute stages, a storage buffer, a per-target blend, and a buffer no
  pipeline reads.
- **Each changed preset's WebGPU reading is the one it had before the change.** `core-texture`
  480,000 of 480,000, `core-target` 248,832 of 480,000, `core-mips` 479,952 of 480,000 — each
  identical to the reading it had before its step.
- **`npm test`, `npm run type-check` and `gate:browser` green, and the card gate re-taken.** 980 over
  84 files, clean, 4 of 4 with the surface gate at 21 of 21, and `gate:card` **32 of 32** on
  nvidia / blackwell.

**Item 19 is closed, and it did what it was for.** The item's argument was that a preset drawn on one
backend compares nothing and that the class of defect this hides had already cost this repository
twice — `core-depth`'s blend and `core-stencil`'s reference. Step 4 compared the three presets it had
just made drawable and **two of them were wrong**: `core-texture` at 1,424,706 of 1,440,000 channels
and `core-mips` at 1,401,861, against a tolerance of 8. Those are instances four and five, they are
**item 20**, and neither would have been visible without this item.

**What is not closed by this item.** The two defects it found. Item 20 carries them and
`gates/card.mjs` names them in the comment holding them off its cross-backend list.

**What would change the answer.** If a preset's fullscreen pass cannot be expressed as a vertex stage
over the geometry it already has — a preset with no geometry at all would need one generated — then
that preset needs a resource rather than an entry point, and the step for it says so rather than
quietly adding a primitive to `shader-geometry.ts`.

**What this item does not carry.** Nothing about `core-depth`'s skip, which is a genuine
per-target-blend capability answer and correct as it stands.

---

## Item 20 — two presets draw a different picture on each backend, and the comparison that would have said so did not exist until today — **closed 2026-09-12**

**Opened on 2026-09-11 by item 19's step 4**, which put three previously-uncompared presets on the
card gate's cross-backend list and found two of them wrong. This is the fourth and fifth instance of
the damage item 19 was opened to stop, after `core-depth`'s blend and `core-stencil`'s reference.

**The measurement, taken on nvidia / blackwell with `npm run gate:card`:**

```
core-texture   hard jumps     0 against     0, worst 235, 1,424,706 of 1,440,000 channels differ
core-mips      hard jumps 7,725 against 7,731, worst 128, 1,401,861 of 1,440,000 channels differ
core-target    hard jumps 26,856 against 26,855, worst 2,          77 of 1,440,000 channels differ
```

The tolerance is 8. **`core-target` is the control and it matters**: it is the third of the three
presets item 19 made drawable, it draws into a texture and samples it back, and it agrees. So this is
not "anything newly compared disagrees" and not a fault in the comparison itself.

**What the shape of the numbers says, and it is a reading and not a diagnosis.** `core-texture`'s
hard-jump counts are **identical at 0** and `core-mips`'s are within six of each other, so both
backends are drawing something of the same *character* — smooth noise, a mip ladder with the same
number of steps — while almost every channel differs. That is the signature of the same picture
sampled differently rather than of one backend drawing nothing or drawing garbage.

**The hypothesis, named as one.** Both presets differ from `core-target` in that they sample a
**generated** texture — one uploaded from bytes the build wrote — where `core-target` samples one a
pass drew. WebGPU's texture coordinate origin is top-left and OpenGL's is bottom-left, so the same
bytes uploaded and sampled at the same coordinate give a vertically mirrored read. **That would
explain every number above**: the character preserved, the values wrong nearly everywhere, and
`core-target` unaffected because its texture is written by the same backend that reads it and is
mirrored either way.

### Landed on 2026-09-11, step 1: the hypothesis is right, and `core-mips` has a second defect under it

**Measured on the card**, by a block in `gates/card.mjs` that draws each preset through both backends
and compares twice — as drawn, and with the WebGL 2 frame flipped in Y. Reported, never gated.

```
core-texture   as drawn: worst 235, 1,424,706 of 1,440,000 differ  |  flipped: worst  1,      40 differ
core-mips      as drawn: worst 128, 1,401,861 of 1,440,000 differ  |  flipped: worst 15, 574,095 differ
```

**`core-texture` is a vertical mirror and nothing else.** Flipped it comes back at **worst 1, 40 of
1,440,000** — inside the tolerance of 8, and the same one-channel residual every passing preset has.
The hypothesis is confirmed for it outright.

**`core-mips` is a vertical mirror *and something else*.** The flip takes it from 1,401,861 channels
to 574,095 and from worst 128 to worst 15, which is most of the way and not far enough: 15 against a
tolerance of 8. **So there are two defects here, not one**, and the second was hidden under the
first. The likely second is the one the item already named as the reason this preset was worth
comparing at all — the two backends build a mip ladder by different means — but that is again a
hypothesis and step 2b is where it gets measured.

**What this does to the steps.** Step 2 splits: the mirror is one fix for both presets, and
`core-mips`'s residual is its own. `core-texture` can close on the mirror alone, and it is the
cleaner check that the mirror fix is right, since nothing else is wrong with it.

### Landed on 2026-09-11, step 2b: the cause is `@builtin(position)`, and step 2's fix was wrong and is reverted

**The cause, read off the baked GLSL.** `core-texture`'s fragment begins
`vec4 pixel = gl_FragCoord;`. WGSL's `@builtin(position)` has its origin at the **top** left with y
increasing downward; GLSL's `gl_FragCoord` has its origin at the **bottom** left. **Naga emits one as
the other with no correction, and neither baked vertex stage negates y** — `core-count`'s `cover` and
`core-texture`'s `cover` are the same two lines of GLSL. So on WebGL 2 `@builtin(position).y` is
mirrored, in every preset, and has been all along.

**Why the corpus never said so, which is the part worth keeping.** Twenty-three baked entries read
`gl_FragCoord` and all but two agree. They agree because of what they *do* with it:

- **`core-count`'s `filling`** takes `length(middle)` — a radial distance from the centre.
  **Y-symmetric**, so a mirror is invisible.
- **`core-target`'s `grade`** does index a texture by position — but it samples `scene`, **a texture
  the pass before it drew**. That texture is rasterised upside down on WebGL 2 too, so the two
  mirrors cancel and the read is correct. Its vignette is radial on top of that.
- **`core-texture` and `core-mips`** are the only presets that index an **uploaded** texture by
  position. Nothing cancels, and the mirror is the whole of `core-texture`'s disagreement.

**So `core-target` is not a control that clears the coordinate — it is a preset that cannot see the
defect.** Step 2b's plan named it as the control and that was wrong.

**Step 2's fix is reverted.** It made `gpu/webgl2.ts` upload a texture's `data` bottom row first,
and the argument for it — that this matched the package's top-row-first readback contract — **was
wrong and is withdrawn**. `readPixels`'s flip and the scissor flip are *framebuffer* origin
corrections, which `submit/gl2.ts` says in as many words: "the one place the flip to WebGL 2's
bottom-left origin happens, beside the flip `readPixels` needs for the same reason". **Texture
storage is a different axis.** `texImage2D`'s first row is `t = 0` and WebGPU's first row is `v = 0`,
so the upload already agreed and the flip made it disagree.

**What it actually was is a compensating hack**, and the measurements say so plainly. Flipping the
stored texture cancelled the mirrored coordinate for a *straight* lookup, which is why `core-mips`
swapped exactly. It did not cancel for `core-texture`, whose second lookup is offset by the result of
the first, so two flips do not compose. **A fix that only works when the shader does not use the
value twice is not a fix.**

**The tree is back to the true state**, re-measured on the card after the revert:

```
core-texture   as drawn: worst 235, 1,424,706 differ  |  flipped: worst  1,      40 differ
core-mips      as drawn: worst 128, 1,401,861 differ  |  flipped: worst 15, 574,095 differ
```

`core-texture`'s flipped reading of **40 at worst 1** is the proof that the disagreement is a whole
picture mirror and nothing else — with the upload left alone.

### Reverted on 2026-09-12: step 2c drew the whole corpus to zero and put the picture on the screen upside down

**What it reached, and it was not nothing.** With the clip-space y negation kept, the winding
inverted, and the readback and scissor flips conditioned on the frame, every gated cross-backend
preset read **0 of 1,440,000** — `core-scissor`, `core-scene`, `core-draw-list` and `core-material`
falling from 11, 11, 36 and 18 — and `core-texture` fell from 1,424,706 to 40 at worst 1.

**And it broke the one thing no gate here was watching.** Every check in `gates/card.mjs` reads
pixels through `readPixels`, and step 2c taught `readPixels` not to turn a translated frame over. So
the bytes were right and **the canvas was upside down**, measured by reading the same drawn frame off
a 2D context instead:

```
                screen top          screen bottom
reverted        221,173,121   ==    0,0,0            (top matches readPixels' top)
under step 2c   0,0,0               221,173,121      (bottom matches readPixels' top)
```

The picture moved end to end. **`gate:card` 33 of 33 and a corpus at zero, with the frame displayed
mirrored.** That is the sharpest form of this file's standing warning about what a green gate cannot
see, and it is worth keeping: *every* cross-backend number in this repository is a `readPixels`
number.

**Why the approach does not fit, which the research could not have told me.** The WebGPU
specification names "flip Y in vertex shader and invert winding direction" for OpenGL, and wgpu and
ANGLE both do a version of it — but each of them **owns the presentation step**, rendering into a
texture it controls and flipping when it presents. This package draws into the caller's canvas, and
a WebGL canvas displays its default framebuffer bottom-first with no step in between to flip. There
is nowhere to put the compensating flip: the `present` blit could carry one, but a frame whose last
pass draws the canvas directly has no blit at all.

**So the minimal fix is the right one after all**, and it is the one this file argued for before the
research and then talked itself out of: **correct the coordinate in the baked fragment**, leaving the
geometry, the winding, the readback and the scissor exactly as they are. Only `@builtin(position)` is
wrong; only it should change.

**What is kept from the attempt.** A reported-never-gated line in `gates/card.mjs` comparing the
canvas against `readPixels`, which is the only reading here that sees what a reader sees. It does not
gate: the two disagree whole-frame even on an untouched tree — 1,213,200 of 1,920,000, the canvas
bottom reading black where `readPixels` reads content — and why has not been isolated. **Asserting it
would be a red gate standing in for an unfinished reading.** What it does say is which end of the
screen the picture starts at, which is exactly what step 2c got wrong.

### Measured on 2026-09-12: the second attempt is reverted too, and between them the two say what the fix has to be

**Correcting only the fragment coordinate was built and measured.** The bake rewrote every
`gl_FragCoord` in a translated fragment to `vec4(x, height - y, z, w)` off an injected
`_engine_frame_height` uniform the pass fills from its own target height. It did exactly what it
promised and broke something else:

```
core-texture   1,424,706 (worst 235)  ->  40 at worst 1     — fixed, and the screen stayed right
core-target            77 (worst 2)   ->  797,699 at worst 222  — broken
```

**Why `core-target` broke, and it is the fact that decides the whole item.** It draws into a texture
and samples it back. **In OpenGL those two conventions already agree with each other**: an FBO
texture's row 0 is its bottom, and `gl_FragCoord` counts from the bottom. In WebGPU they also agree —
row 0 is the top and `@builtin(position)` counts from the top. **Correcting only the coordinate
breaks the pairing**, leaving a top-down lookup reading a bottom-up texture.

**So neither half works alone, and the two failures are complementary:**

| attempt | `@builtin(position)` | render-to-texture | the canvas |
| --- | --- | --- | --- |
| flip in the vertex stage | fixed | fixed | **upside down** |
| correct the fragment coordinate | fixed | **mirrored** | right |
| today | **mirrored** | right | right |

**The complete fix is the vertex flip plus owning the presentation step**, which is what wgpu and
ANGLE do and what this package does not do yet. Everything downstream of the flip — the FBO
textures, the coordinate, the winding — lands in WebGPU's orientation and agrees; the one thing that
then disagrees is the canvas, and the answer is to stop drawing into it directly. **Render every
frame into an offscreen target and blit to the canvas with the y flip at present.** The `present`
path already blits; what is missing is that a frame whose last pass draws the canvas directly has no
offscreen target and no blit.

**One claim from the first attempt is withdrawn.** It reported that 11, 36 and 18 "were never
compiler noise" because the vertex flip took them to zero. **The fragment correction fixed the
coordinate for those same presets and left them at 11, 36 and 18.** So the coordinate is not what
they are, and the zero the first attempt reached was something else about that rasterisation —
plausibly pixel-centre alignment. **They are unexplained, not exonerated and not convicted**, and
`docs/DEVICES.md` and `gates/translate.mjs` both say so now rather than carrying the stronger claim.

### Measured on 2026-09-12: a presentation step costs about 1% of a frame, so it is affordable and the choice is settled

**The open question was the cost of the fix, and it is now a number.** A block in `gates/card.mjs`
draws the same frame three ways at 800x600, 200 frames a round, five rounds interleaved so drift
lands on every path rather than on whichever went second:

```
straight to the canvas, which is what happens today   0.0020 ms a frame
offscreen, then copied                                0.0125
offscreen, then copied turned over — what the fix does 0.0148
```

**The fix costs 0.0128 ms a frame**, and the flip itself only 0.0023 ms more than a plain copy. The
same gate's scene reading is p50 1.10 to 1.30 ms a frame for a thousand objects, so this is **about
1% of a real frame** and 0.08% of a 60 fps budget.

**So the choice between always-offscreen and translated-only is settled: always.** The cheaper
variant existed only to avoid charging the copy to pages that do not need it, and at 1% of a frame
there is nothing worth the second mode — and a second mode is exactly what made conditioning
`readPixels` uncomfortable in the first attempt. One path, one meaning.

**Two honest limits on that number.** It is one card, an RTX 5080, at 800x600. **The cost is a
fullscreen copy, so it scales with pixels**: a 3840x2160 frame is about 17 times the area, which puts
it near 0.22 ms — still close to 1% of a 16.7 ms budget, but arithmetic rather than measurement, and
a weaker or integrated GPU would be slower again. **And getting the number honestly took two
attempts**: the first read 0.0 ms for a thousand fullscreen draws, because an uncomposited canvas
lets the driver discard the work and answer `finish` immediately. It is forced now by reading one
pixel out of the default framebuffer per round, which is a sync amortised over 200 frames.

**What this does not measure** is the memory a second full-size colour target costs, which is one
frame's worth per surface and is not in any reading here.

### Landed on 2026-09-12, step 2e: the ladder was never the defect, and the reading this step was written on was wrong

**The step said**: "`core-mips`'s ladder, unrelated to all of this: 574,095 at worst 15 under a flip",
and elsewhere that "WebGL 2 calls `generateMipmap` where the WebGPU backend draws the steps by hand".
**The second half is true and is not why the two disagreed.** Both ladders are 2x2 box averages of
the level above: `gl.generateMipmap` takes one, and `gpu/webgpu.ts`'s `DOWNSAMPLE` samples the level
above at the corner between each pair of texels with a linear sampler, which is the same average.

**What differed is the read *between* levels.** `gpu/webgpu.ts` never set `mipmapFilter`, and WebGPU
defaults it to `nearest` — so that backend snapped to one level where the WebGL 2 backend, which sets
`LINEAR_MIPMAP_LINEAR` for a laddered smooth sampler, mixed the two either side. `core-mips` reads a
*fractional* level that climbs across the frame, and its own header says what it wants: "whole
numbers land exactly on a copy and the values between them are a mix of the two either side, which is
what makes the change across the frame smooth rather than banded". One backend was banded.

**The fix is one line** — `mipmapFilter: spec.filter`, the same answer as the filter between pixels,
which is what the other backend already did.

```
core-mips   574,095 of 1,440,000 at worst 15  ->  0 of 1,440,000 at worst 0
```

Every other preset is unchanged at 0, which is what a texture with one level should give: there is
nothing between for this to change. `gate:card` 34 of 34, `npm test` 989, type-check clean.

**To reverse**: drop the line. **What would change the answer**: a description that wants to name the
two filters apart, at which point `SamplerResource.filter` becomes two fields and both backends read
the second.

**What this could not see.** One card. And the corpus has exactly one laddered preset, so "a texture
with one level is unaffected" is an argument from the API plus seven presets reading zero, not a
measurement of a second ladder.

### Landed on 2026-09-12, step 2d: the vertex flip, and the whole gated corpus reads zero

**What landed.** `gates/translate.mjs` keeps naga's clip-space y negation instead of stripping it;
`GlslFrameGraph.framebufferOrigin` says which way up a frame's vertex stages leave the rows and
`glslFrameOf` sets `top-left`; the backend inverts the winding for such a frame, does not turn its
readback over, and turns it over on the blit onto the canvas; `submit/gl2.ts` skips the scissor flip
for it. Two hand-authored vertex stages — `core-draw-list` and `core-material`, which stand in for
translator output where GLSL ES 3.00 has no storage-buffer syntax — got the same negation.

**The measurement. Every gated cross-backend preset is 0 of 1,440,000 channels, worst channel 0**,
from 11, 0, 77, 0, 0, 11, 36, 18. `core-texture` is 40 at worst 1, inside the tolerance of 8.
`gate:card` 34 of 34, `gate:browser` 4 of 4, `gate:pack` 17 of 17, `npm test` 989, type-check clean.

**The step's own open question is answered: they do go to zero.** 11, 36 and 18 were recorded three
times as compiler noise and then, after the second attempt, as "unexplained — neither exonerated nor
convicted". They were the coordinate. `gates/translate.mjs` and `docs/DEVICES.md` carry the
correction.

**And the picture is the right way up.** The canvas against `readPixels` is still 0 of 1,920,000 with
the screen top at 221,173,121 — unchanged through the flip. The first attempt at this change passed
33 of 33 with the frame displayed upside down; step 2c made that reading gateable precisely so this
step could be taken against it, and it held.

**To reverse**: restore the strip in `gates/translate.mjs` and rebake, drop `framebufferOrigin` and
its four readers, and put "Z only, never Y" back in the two hand-authored stages. **What would change
the answer**: `layout(origin_upper_left)` reaching GLSL ES.

**What the gates could not see.** One machine and one driver. The winding inversion is exercised on
the card by `core-count` alone, and by unit tests otherwise. **No hand-authored GLSL frame is in the
cross-backend corpus**, so the branch a published `glslFrame` takes is held by the node suite and by
nothing a card has drawn — that is the one path this item leaves measured only by a double.

### Landed on 2026-09-12, step 2c: the presentation step, and the reading it made gateable

**What landed.** The WebGL 2 backend owns a colour target every frame lands in and blits that onto
the canvas. A pass naming no colour target used to bind the default framebuffer and now binds the
surface; a frame that presents a texture blits it onto the surface rather than onto the canvas; and
`readPixels` binds the surface instead of reading whatever framebuffer the frame happened to leave
bound. Always, for every frame, as the measurement above settled. Nothing is turned over — the flip
is step 2d.

**The measurement the step promised.** Every gated cross-backend preset is where it was, to the
channel: 11, 0, 77, 0, 0, 11, 36, 18. `gate:browser` 4 of 4. `npm test` 982 and `type-check` clean.
The cost re-read on the card: 0.0023 ms a frame straight to the canvas, 0.0122 offscreen and copied,
so **the step costs 0.0099 ms a frame**, about 0.8% of this gate's own 1.20 ms p50 for a thousand
objects.

**The reading it was not taken for.** The canvas against `readPixels` — kept from the first attempt
as reported-never-gated, because the two disagreed whole-frame even on an untouched tree and why had
not been isolated — **went from 1,213,200 differing channels of 1,920,000 to 0, worst channel 0**.
The frame used to reach the screen by a pass drawing the default framebuffer, whose contents a
compositor may treat as it likes; it now reaches the screen as a blit of a target this backend owns.
**That reading gates now**, which is the point: it is the only check here that sees what a reader
sees, step 2c's first attempt passed 33 of 33 with the picture upside down, and step 2d is the change
that can do that again.

**One defect the step caused and that reading caught.** A `blitFramebuffer` is clipped by the scissor
test, and `core-scissor`'s last pass leaves a rectangle enabled, so the first build took that preset
from 11 differing channels to 1,213,207. The backend disables the scissor test before presenting,
which also ends every frame in the state the next frame should start from — `submit/gl2.ts` leaves
the state alone for a frame where no pass names a scissor, so a frame that scissors used to clip the
next frame that does not.

**To reverse**: bind `null` for a pass with no targets, point the present blit at `null` again, drop
the blit at the end of `draw`, and ungate the canvas reading. **What would change the answer**:
`layout(origin_upper_left)` reaching GLSL ES.

**Two things this could not see.** `gate:browser` is a software renderer, and the card reading is one
machine at 800x600 — the copy scales with pixels, so a 4K frame is about 17 times the area and that
is arithmetic rather than a reading. And the memory a second full-size colour target costs is
measured nowhere.

**Two follow-ups this step opened, neither taken here.**

- **A depth pass drawing the frame directly is still refused, and the reason changed.** It was that a
  depth buffer cannot attach to the default framebuffer. The frame's target is now a framebuffer this
  backend owns and could take a depth attachment, so what stands in the way is only that none is
  attached to it. WebGPU draws a depth attachment alongside the canvas texture, so the two backends
  differ here until it is taken. The refusal and its new reason are written at
  `gpu/webgl2.ts`'s depth plan.
- **The multisample resolve blit is clipped by the scissor test too**, and that is older than this
  step: item 80's resolve runs inside the pass loop, immediately after the pass that may have enabled
  a rectangle. No preset combines the two, so nothing has read it.

### Steps, rewritten after the second revert

2c. ~~**Give the backend a presentation step it owns.**~~ **Landed on 2026-09-12** — see the entry
    above. Every frame renders into an offscreen colour target and the canvas receives a blit,
    always. Every gated preset unchanged at 11, 0, 77, 0, 0, 11, 36, 18; the canvas reading went from
    1,213,200 differing channels to 0 and now gates; `gate:browser` 4 of 4; the step costs 0.0099 ms
    a frame.
2d. ~~**Then the vertex flip.**~~ **Landed on 2026-09-12** — see the entry above. The eight gated
    presets went to 0 of 1,440,000 at worst channel 0, `core-texture` to 40 at worst 1, and the canvas
    reading is unchanged at 0. The open question — whether the residuals go to zero — is answered:
    they do, so they were the coordinate.

    **This step's text said "the readback unconditional again because the offscreen target is always
    WebGPU-oriented", and that is wrong** — corrected on 2026-09-12, before the step was built. The
    surface is WebGPU-oriented only for a frame whose vertex stages were negated, which is a
    *translated* frame. A hand-authored GLSL frame — `glslFrame` is a published door — carries no
    negation and lands on the surface GL-native, bottom row first, so its readback still has to be
    turned over. The condition does not disappear; it gains a second reader. The two are always
    opposite, which is the whole of the rule: the readback turns a frame over when the surface is
    bottom-first, and the present blit turns it over when the surface is top-first. Item 8's
    objection — that dropping the readback flip breaks hand-authored GLSL — stands, and this is why.
2e. ~~**`core-mips`'s ladder**, unrelated to all of this: 574,095 at worst 15 under a flip.~~
    **Landed on 2026-09-12, and the reading was wrong** — see the entry above. The ladders agree and
    always did; the WebGPU backend read *between* levels with `nearest` because it never set
    `mipmapFilter`. 574,095 at worst 15 to 0 at worst 0, in one line.
3. ~~**`core-texture` and `core-mips` join `SCENE_TIER`** and the diagnostic block comes out.~~
    **Landed on 2026-09-12.** Ten presets are now compared across the two backends on a card, nine of
    them at 0 of 1,440,000 and `core-texture` at 40 at worst 1 against a tolerance of 8. The
    diagnostic block is deleted; the mirror reading it existed to print is now appended to a *failing*
    preset's line, where it costs one comparison over buffers already in hand and answers the first
    question a red line raises.

**What would change the answer.** If `layout(origin_upper_left)` ever reaches GLSL ES, the fragment
says what it means and none of this is needed. If the offscreen target turns out to cost a measurable
copy per frame on a real card, that cost is weighed against a mirrored builtin rather than assumed
away — and it is measurable here, `gate:card` prints a frame time.

### Steps, rewritten after the revert

2c. **Correct `@builtin(position)` in the baked fragment and nothing else.** Replace `gl_FragCoord`
    with `vec4(gl_FragCoord.x, <height> - gl_FragCoord.y, gl_FragCoord.z, gl_FragCoord.w)`. Only y
    is wrong: z is already [0, 1] on both after the existing remap, and w is 1/w_clip on both. **The
    height has to reach the shader**, which is the real cost — `gpu/webgl2.ts` already resolves and
    sets loose uniforms by location, so the backend can supply an injected one per resize, and the
    substitution is on the baked text rather than on the translator's input. **The measurement**:
    `core-texture` inside the tolerance on the card against 1,424,706 at worst 231, the canvas line
    still starting at the top, and the eight gated presets no worse than 11, 0, 77, 0, 0, 11, 36, 18.
2d. **Whether the eight gated presets also go to zero.** Step 2c's attempt took them there, so their
    residuals are the coordinate too and not compiler noise — **but that is now an untested claim
    again**, since the tree that proved it is reverted. It is the same measurement as 2c and is
    recorded separately so a zero is not assumed.
2e. **`core-mips`'s ladder**, unrelated to the coordinate: 574,095 at worst 15 under a flip.
3. **`core-texture` and `core-mips` join `SCENE_TIER`** and the diagnostic block comes out.

### Steps, rewritten after step 2b — and step 2c is Siva's call

2c. **Decide how `@builtin(position)` is made to mean one thing on both backends.** This is an
    architectural call and a session should not take it. The options, with what each costs:

    - **Negate y in the baked vertex stage**, so the picture rasterises the same way up as WebGPU's
      and `gl_FragCoord` then agrees. Coherent, and it would let the `readPixels` and scissor flips
      be deleted rather than kept — but it **reverses triangle winding**, which reaches face culling
      and `core-count`'s whole reason for existing, since that preset cancels one square against
      another by winding.
    - **Correct the coordinate in the baked fragment**, replacing `gl_FragCoord` with
      `vec4(gl_FragCoord.x, <height> - gl_FragCoord.y, …)`. Local and reverses nothing, but it means
      rewriting naga's output and needs the frame height in the shader, which is a uniform the
      package does not oblige a caller to declare.
    - **Declare the mirror and refuse the frames that would show it.** Cheapest and honest, and it
      makes a real capability difference visible instead of silent — but it narrows what WebGL 2
      draws, and `@builtin(position)` is not an exotic thing to read.

    **The measurement, whichever lands**: `core-texture` inside the tolerance on the card with no
    flip, against 1,424,706 at worst 231.
2d. **`core-mips`'s ladder residual**, which is a separate defect and is only visible once 2c lands.
    Under the flip it reads 574,095 at worst 15 against a tolerance of 8 — WebGL 2 calls
    `generateMipmap` where the WebGPU backend draws the steps by hand.
3. **`core-texture` and `core-mips` join `gates/card.mjs`'s `SCENE_TIER`**, and the diagnostic block
   and the comment holding them out come out with them.

### Done when, verified on 2026-09-12 — item 20 is closed

- **The two backends agree on `core-texture` and `core-mips` to the channel the corpus holds every
  preset to, measured on a card.** `core-texture` 40 of 1,440,000 at worst channel 1 and `core-mips`
  0 at worst 0, against a tolerance of 8, on nvidia / blackwell. From 1,424,706 at worst 235 and
  1,401,861 at worst 128.
- **Both are on the cross-backend list and the comment holding them out is gone.** They are in
  `SCENE_TIER`, the diagnostic block that printed them is deleted, and the header that said they were
  NOT on the list now says why they are.
- **Whatever was wrong is fixed where the decision is, with its reversal and its trigger.** Three
  places: the presentation step and the framebuffer origin in `gpu/webgl2.ts`, the clip-space
  negation at the bake site in `gates/translate.mjs` with `GlslFrameGraph.framebufferOrigin` carrying
  it, and `mipmapFilter` in `gpu/webgpu.ts`. Each carries what would change the answer.
- **`npm test`, `npm run type-check` and `gate:browser` are green, and `gate:card` is re-taken.** 989
  tests over 84 files, type-check clean, `gate:browser` 4 of 4, `gate:card` 34 of 34, `gate:pack` 17
  of 17.

**What it cost, which the plan did not foresee.** Two reverted attempts and three plan corrections.
The first attempt passed 33 of 33 with the frame displayed upside down; the second fixed the
coordinate and broke render-to-texture; between them they proved the fix needed a presentation step
this package did not have. The step list was rewritten twice, one step's text was corrected before it
was built, and step 2e's diagnosis turned out to be wrong in the file that recorded it.

**And the eight presets that were already gated all went to zero**, from 11, 0, 77, 0, 0, 11, 36, 18.
The residuals 11, 36 and 18 had been recorded three times as compiler noise and once as unexplained;
they were the coordinate.

**What would have changed the answer.** If the two pictures had turned out to be correct on both
backends with the disagreement in the generated bytes rather than the sampling, this would have been
a fixture defect and moved to `fixtures/`. It was not: both causes were in the backends.

**What this item did not carry.** `core-target` was fine and stayed on the list — and it went from 77
to 0 under step 2d anyway.

---

## Item 21 — a frame the door can author passes `validate`, `cost` and `refusal`, and the WebGL 2 backend throws on it — **closed 2026-09-14**

**Opened on 2026-09-13, out of a report from `@altpsyche/maths` measured against the published
`0.5.0`.** That report says in its own words that no argument from a consumer wanting the capability
is offered and that it should be judged on WebGL 2 core alone. **It is not judged on that alone here,
because a narrower reason arrived when the report was re-verified against this tree**: the gap is not
only a capability WebGL 2 could have, it is a hole in the one claim that distinguishes this package —
that a frame can be described, costed and refused before a driver sees it. That is the reason this is
an item, and the specification argument is the reason step 3 is likely to close it by building rather
than by naming.

### The reading, taken on this tree on 2026-09-13

**Not the report's numbers.** The report measured `dist/` inside another repository's
`node_modules`; what follows was taken here, by a scratch test run under this project's own vitest
and deleted afterwards, so it is a node reading on the software path and not a gate.

**A frame nothing in this package refuses, which this backend will not build.** One `rgba8unorm`
attachment at 4 samples resolving into a single-sample texture the frame shows, one `depth24plus`
attachment **at the same 4 samples**, one render pipeline at `samples: 4` carrying
`depth { format: 'depth24plus', compare: 'less-equal', write: true }`, one pass attaching the depth
with `clear: 1`. Against that frame:

- `validate(frame)` returns, throwing nothing.
- `refusal(frame, …)` returns **`null` for both** — against `webgl2Capabilities([])` and against
  `webgpuCapabilities([])`. There is no capability name in `graph/capability.ts` that carries this
  difference, and `impliedCapabilities` in `graph/refusal.ts:48` reads a read-write buffer and the two
  blend shapes and nothing about samples.
- `cost(frame, { width: 800, height: 600 })` prices it: **17,280,000 transient bytes**, 1 pass, 1
  draw. It counts the four samples of the depth at `graph/cost.ts:146`, so the costing model already
  believes in the thing the backend refuses.
- `backend.program(frame)` throws, from `gpu/webgl2.ts:697`:
  `the frame for "fixture" keeps several samples of the depth in resource 3, and this backend keeps one`

**And the door's own authoring path produces that frame and no other.** `declare/declared.ts:198-206`
requires every attachment a pass opens to keep the same number of readings of each pixel, **the depth
among them**, and `declare/declared-frame.ts:127` lets any declared attachment carry `samples: 4`. So
`declaredFrame` — item 1's entry, on the door since `0.5.0` — **cannot author a
four-sample colour pass that tests depth in a shape this backend will draw**. The only such frame it
will emit is the one above.

**The report's second refusal is a second finding and not a consequence of the first.** A
single-sample depth under a four-sample colour target is refused twice, in two wordings, on two
paths, and `validate` says nothing about it:

- the WebGPU path, through `submit/plan.ts:100`:
  `the pass on pipeline 0 draws 4 samples a pixel and keeps depth in resource 3, which keeps 1`
- the WebGL 2 path, at `gpu/webgl2.ts:1426`:
  `the frame for "fixture" tests depth against the multisample target resource 1, which this backend does not`

`submit/plan.ts` is reached from `gpu/webgpu.ts` alone — the WebGL 2 backend plans its own passes —
so **this is a rule about a description living in one backend's planner**, which is exactly the shape
item 4 moved six of into `graph/validate.ts`. It is separable from the capability question and lands
before it.

### Why it stands on this package's own merits

**It is Group A's defect, arriving after Group A closed.** The campaign above was cut into groups
because three readings showed one claim with three holes in it: a frame passing `resolve` and `cost`
and then failing on the device. This is a fourth hole in the same claim, and a worse-shaped one,
because the frame passes `refusal` too and the entry on the door is what authored it. `cost` pricing
17,280,000 bytes for an arrangement of memory one of the two backends will not allocate is the claim
failing in both directions at once.

**`CLAUDE.md`'s standing refusal names it directly** — no backend grows a method the other has to
throw from, capability lives in the data. Today one backend throws where the other builds, and there
is no name in the data for the difference. Whichever way step 3 goes, that sentence is satisfied
afterwards and is not satisfied now.

**The specification argument, which is the report's and which this file has accepted twice.**
`renderbufferStorageMultisample` takes the depth-renderable internal formats in WebGL 2 core, no
extension, and this backend already calls that function at `gpu/webgl2.ts:961` with `RGBA8`.
`depthStencilOf` at `gpu/webgl2.ts:284-290` already maps all three formats this package declares onto
`DEPTH_COMPONENT24`, `STENCIL_INDEX8` and `DEPTH24_STENCIL8`, and `buildDepth` at `gpu/webgl2.ts:910`
is a four-line function whose one storage call is the single-sample one. **That is the same argument items 2 and 11 were admitted on**: a renderer built to
the whole WebGPU core specification either expresses a core shape on both backends it claims or does
not claim them. **No depth resolve is owed** — a `PassSpec` depth attachment carries no `resolve`,
and WebGPU discards a multisampled depth at the end of the pass — so the resolve blit is not part of
this.

### What is not verified, and it is the first measurement

**No card reading exists for any of it.** That a card completes a framebuffer whose colour and depth
are both four-sample is the thing the report says must not be taken on trust, and this entry agrees:
the refusals above fire before a GL call is made, so nothing here has been near a driver.
`FRAMEBUFFER_INCOMPLETE_MULTISAMPLE` is the status that would say otherwise, and `MAX_SAMPLES` is a
colour bound — `getInternalformatParameter(RENDERBUFFER, <format>, SAMPLES)` is the per-format
question and the one this backend does not currently ask.

**The WebGPU half is read off source, not off a device.** `gpu/webgpu.ts:760-771` builds every
declared texture through one format-agnostic path that spreads `sampleCount` from `resource.samples`,
so a multisampled depth texture is created there the same way a multisampled colour one is. That is
what the code does; whether a device draws with it is unmeasured here, and **the report's machine has
no WebGPU at all**, so it could not be measured there either. `gate:card`'s machine has both and can
answer both halves in one run.

### Steps

1. **Every attachment of one pass keeps the same number of samples, written once in
   `graph/validate.ts`.** The rule at `submit/plan.ts:97-102` and the colour half at
   `submit/plan.ts:229` are rules about a description and reach the WebGPU path alone; the WebGL 2
   wording at `gpu/webgl2.ts:1426` is the same rule stated as a capability. This is item 4's move,
   one rule, and it is unblocked. **The measurement**: one wording where two stood, the same sentence
   from both paths for the same frame, `gpu/webgl2.ts:1426` demoted to an unreachable backstop the
   way `storage-buffer-readwrite` demoted its throw, and `npm test` at its new count.
2. **Probe the card — blocked, and it needs Siva and a desktop session.** No unattended run can take
   it: every headless launch reaches the software renderer, which is `CLAUDE.md`'s table and
   `gates/card.mjs`'s own header. **The measurement**, all from one run: `MAX_SAMPLES`, then
   `getInternalformatParameter(RENDERBUFFER, SAMPLES)` for `DEPTH_COMPONENT24`, `DEPTH24_STENCIL8`
   and `STENCIL_INDEX8`, then `checkFramebufferStatus` for a framebuffer carrying a four-sample
   `RGBA8` colour renderbuffer and a four-sample depth renderbuffer at the same size — and, in the
   same browser, whether WebGPU draws a `depth24plus` texture at `sampleCount: 4` beside a
   four-sample colour attachment. A row in `docs/DEVICES.md` either way.
3. **Close the gap, the way step 2's reading says to.** Two shapes, and **which one is not guessable
   before step 2 because the wrong guess is unpublishable**: naming a capability adds a member to the
   `Capability` union, and building it afterwards would mean *removing* a published member.
   - *The card completes it* — the expected reading, since it is core: `buildDepth` calls
     `renderbufferStorageMultisample` where `spec.samples` is set, the refusal at
     `gpu/webgl2.ts:697` is deleted, and `depthSpecs` carries the sample count the way
     `multisampleSpecs` already does, refused by name above what the format reports. **No new
     capability name**, because `msaa` already covers it on both backends.
   - *The card refuses it, or a format reports no four-sample support* — then the difference is real
     and goes in the data as a second arm of `msaa`, the way `storage-buffer` and
     `storage-buffer-readwrite` split at item 97 for the same reason: one arm has a form on this
     backend and the other has none. `impliedCapabilities` reads it off a depth resource carrying
     `samples`, so a caller who declared nothing is still refused before a build.
   **The measurement**: in the first shape, the `renderbufferStorageMultisample` calls the double
   records for the depth renderbuffer and their sample count; in the second, `refusal` red by the new
   name on a device without it and `gate:pack` against the door's 73 run-time names, since a new
   `Capability` member widens a published union without adding a run-time name.
4. **A fixture the two backends are compared on**, since a preset nothing compares across backends
   proves less than it looks like — which is item 20's blind spot and this file says so in its
   baseline. Shape: `core-multisample` with a depth test, or the depth added to it. **The
   measurement**: the corpus draw and skip counts at their new values, the recording contract at its
   new count, `gate:browser` at 4 of 4, and — on the card — the channels differing between the two
   backends against the tolerance the corpus already holds every preset to.
5. **The documents say what the answer is.** `docs/GUIDE-backends.md:118`'s `msaa` row says
   "multisample renderbuffer, resolved with a blit" and says nothing about the depth either way;
   `docs/API.md` names `msaa` in its capability list. **The measurement**: `gate:pack`, and the count
   of documents changed.

### Done when

- A frame declaring a four-sample colour attachment and a four-sample depth, authored through
  `declaredFrame`, either draws on both backends or is refused by `refusal()` by a capability name
  before either backend is built. **Not: throws from one backend's build.**
- No frame passes `validate`, `cost` and `refusal` and then throws in `gpu/webgl2.ts` over a sample
  count.
- A pass whose attachments disagree on their sample count is refused in **one** wording, from
  `graph/validate.ts`, on both paths.
- The card reading of step 2 is in `docs/DEVICES.md` with the date and the machine.
- A fixture some gate draws compares the two backends on a depth-tested multisample pass.
- `npm test`, `npm run type-check` and `gate:pack` are green; `gate:browser` at 4 of 4 with the
  corpus and recording-contract counts at their new values.
- The commit for each step names what its gate could not see, and steps 1, 3 and 4 say plainly that
  the software renderer drew whatever a browser gate drew.

### Measured on 2026-09-14, step 2: three devices complete it and test with it, so step 3 builds rather than names

**Taken by Siva on this machine with a person at it, and carried here rather than re-measured.** No
unattended session can take it — every headless launch reaches the software renderer — and this one
did not. The reading is in [DEVICES.md](DEVICES.md) in full; what follows is only what it decides.

**It decides step 3's fork, and it decides it the first way.** A framebuffer carrying a four-sample
`RGBA8` colour renderbuffer and a four-sample `DEPTH_COMPONENT24` or `DEPTH24_STENCIL8` one reads
`FRAMEBUFFER_COMPLETE` on nvidia, on amd and on SwiftShader, and the depth **tests and writes** rather
than merely attaching: two quads at z -0.5 and z 0.5 under `LEQUAL` give the near one in both draw
orders on all three. So the capability is there to have, **no new `Capability` member is added**, and
`msaa` keeps covering multisampling on both backends. The second shape of step 3 — a second arm of
`msaa` naming a difference in the data — is refused by this reading and is not built.

**Three facts from it that step 3 has to honour, and one is a trap.**

- `getInternalformatParameter(RENDERBUFFER, <format>, SAMPLES)` offers all three formats
  `depthStencilOf` maps at exactly the counts `RGBA8` is offered at, on all three devices. **That is
  consistent with one list per device and does not establish it**, which the row says in its own
  words, so step 3 does not read a per-format list and then treat it as general.
- **SwiftShader's `MAX_SAMPLES` is 4 and it means it**: an eight-sample attachment is
  `INCOMPLETE_ATTACHMENT` there and raises a GL error on allocation. The depth path must be bounded by
  what the device reports, the way `gpu/webgl2.ts:967-969` already bounds the colour path, rather than
  by the 8 both cards offer.
- **`TextureResource.samples` is `4` or absent** (`graph/types.ts:228`) and
  `RenderPipelineSpec.samples` the same (`:429`), so eight is not a count a description can carry and
  the eight-sample row is unreachable from this package. It is recorded because the bound is what
  makes that true rather than the type alone, and a later widening of the type would meet it.

**The mismatched row is step 1 seen from the device side.** Four-sample colour with a single-sample
depth is `FRAMEBUFFER_INCOMPLETE_MULTISAMPLE` on all three devices, which is the rule step 1 moves
into `graph/validate.ts` — and it is the reason that rule is a description rule and not a capability:
every device refuses it, so there is nothing for a capability to name.

**The WebGPU half of step 2 is unanswered and step 3 does not wait on it.** `navigator.gpu` is absent
from every browser build on the machine, flags included, so no reading of that backend drawing a
multisampled depth can be taken here. **What that costs is bounded**: step 3 changes nothing in
`gpu/webgpu.ts`, which already spreads `sampleCount` onto every declared texture through one
format-agnostic path, so the unmeasured claim is the same one this item opened with and is no larger
after step 3 than before it. **What it does cost is step 4**, whose cross-backend comparison needs a
browser with both, and that is named there rather than here.

**What this reading cannot say.** Three devices on one machine, all three reached through ANGLE over
Vulkan, so it is three drivers under one translation layer and not three WebGL 2 implementations.
Nothing of this package was in the path: it says a card will do this, not that this package does it.

### Landed on 2026-09-14, steps 1, 3, 4 and 5 — and the one line still open is a card reading

**Step 1: one wording where two stood.** The sample-agreement rule left `submit/plan.ts`, which is
reached from the WebGPU backend alone, and the second wording left `gpu/webgl2.ts`, which stated the
same fault as a capability of its own. `graph/validate.ts` refuses it for both now, in the sentence
`the pass on pipeline 0 draws 4 samples a pixel and attaches resource 3, which keeps 1`. Two throw
sites left `submit/plan.ts` (25 to 23) and one arrived in `graph/validate.ts` (26 to 27);
`tests/graph-pass-samples.test.ts` holds the rule from the graph alone and hands the same frame to
each backend for the same sentence back.

**Step 3: the WebGL 2 backend keeps a multisampled depth.** `buildDepth` allocates through
`renderbufferStorageMultisample` where the resource carries a count, and the depth attaches to the
multisample colour's own framebuffer rather than the resolve target's — the half a sample count alone
would not catch. **Two refusals are gone and neither is replaced**, and no `Capability` member was
added: step 2's reading is why. The device bound is one question in one place now (`withinDevice`),
holding colour and depth to `MAX_SAMPLES`, which nothing had tested before for either.

**Step 4: `core-multisample-depth`.** Two sheets leaning opposite ways, crossing in the middle, four
readings a pixel with the depth kept at four. The edge that matters is the crossing, which exists
only because the depth was tested — so a backend keeping one sample of the depth beside four of the
colour draws that edge as a staircase while the outer edges come out smooth. Both backends draw it
and light the same 153,066 of 480,000 pixels. `gate:browser` 4 of 4 with the corpus at **35 of 35
draws**, 0 failed and 6 WebGL 2 skips, and the recording contract at **20 of 20**.

**Step 5: the documents.** `docs/GUIDE-backends.md`'s `msaa` row says the depth beside the colour
keeps the same count, with a paragraph on why that is one row rather than two. **Its heading said
"the eleven capabilities" over a table of thirteen** and now says thirteen; that was stale before this
item and is corrected here rather than left beside a row this step rewrote.

**The headline claim, closed on the door's own path.** `declaredFrame` authors
`core-multisample-depth` into a `depth24plus` at `samples: 4` beside a pipeline at `samples: 4` —
the exact frame this item opened on, the one that passed `validate`, `cost` and `refusal` and then
threw. It draws on both backends now.

**`npm test` 998 over 85 files**, from 989 over 84 when the item opened. `npm run type-check` clean,
`npm run gate:pack` green.

### Done when, verified on 2026-09-14 — item 21 is closed

- *A frame declaring a four-sample colour attachment and a four-sample depth, authored through
  `declaredFrame`, either draws on both backends or is refused by `refusal()` by name* — **it draws
  on both.** `core-multisample-depth` is that frame and `gates/corpus.mjs` draws it through each.
- *No frame passes `validate`, `cost` and `refusal` and then throws in `gpu/webgl2.ts` over a sample
  count* — **met, with one refusal left standing and it is a device answer rather than a description
  one.** `withinDevice` still throws where an attachment asks for more samples than `MAX_SAMPLES`
  reports, which no pure reading can predict: `DeviceCapabilities` carries capability names and not
  limits, so `refusal()` cannot see a device's count. **It is unreachable on every device read so
  far** — a description may carry no count but 4, and the lowest of the three devices reports 4 — and
  it is written down here because a widening of `TextureResource.samples` past 4 would make it
  reachable and would owe a reading first.
- *A pass whose attachments disagree on their sample count is refused in one wording, from
  `graph/validate.ts`, on both paths* — met, and `tests/graph-pass-samples.test.ts` asserts the two
  paths word for word.
- *The card reading of step 2 is in `docs/DEVICES.md` with the date and the machine* — met, three
  devices, 2026-09-14.
- *A fixture some gate draws compares the two backends on a depth-tested multisample pass* — **met
  on 2026-09-14, with Siva at the machine.** `core-multisample-depth` reads **0 of 1,440,000 channels
  differing at worst 0**, hard jumps 12447 against 12447, on `nvidia / blackwell`. The hard-jump
  halves matching is the part worth reading: it counts pixels sitting on a step rather than a
  gradient, so two pictures agreeing on the channels while one drew the crossing edge as a staircase
  would differ there. The whole gate is 37 PASS and 0 FAIL, and the row is in
  [DEVICES.md](DEVICES.md).
- *Gates green* — `npm test` 998 over 85, `npm run type-check` clean, `gate:pack` green,
  `gate:browser` 4 of 4 with 35 of 35 corpus draws and 20 of 20 on the recording contract.
- *Each commit names what its gate could not see* — each does, and the recurring line is that every
  browser gate above belongs to SwiftShader, its WebGPU included.

**The open line closed the same day, and the item with it.** It asked for one `gate:card` run: if
`core-multisample-depth` read within the tolerance the corpus holds every other compared preset to,
the item closed outright, and if it did not, step 3's build drew differently from WebGPU's and was a
defect this item introduced. **It read zero**, so the first of the two happened and **item 21 is
closed**. The gate went from 35 PASS to 37, which is the gate growing by this item's preset and not a
reading improving.

**What no gate can say about any of it.** The WebGPU backend was not touched and could not be
measured: `navigator.gpu` is absent from every browser build on the one machine, flags included, so
that it draws a multisampled depth attachment is still read off `gpu/webgpu.ts` spreading
`sampleCount` onto every declared texture through one format-agnostic path, and off the
specification. Every device reading this item rests on is three drivers under one ANGLE-over-Vulkan
translation layer on one machine on one day.

### What this item owes the outside world

**A minor if step 3 goes the second way, and arguably nothing if it goes the first.** A new
`Capability` member widens a published union, which is items 9 to 12's row in the cut order above. The
first shape adds no name and removes none: frames that threw now draw, which is behaviour no caller
can have been relying on, and by the table above that is a patch at most. **Neither is a reason to
cut anything on its own** — `git log <last tag>..HEAD` decides that, which is the lesson three rows of
the cut order paid for.

---

## Item 22 — a live surface's clock can be paused and cannot be moved — **closed 2026-09-26**

**Opened on 2026-09-26.** `host/surface.ts` owns the clock a live shader is drawn at: `elapsed`
advances only while the surface runs, and `start()` and `stop()` are its pause. There is no way to
set it and no way to read it. A caller that wants a picture at a chosen time — a timeline a reader
scrubs, a frame captured at a given second for a figure or a test, a shader stepped back to look at
what it did — has to keep a second clock of its own and feed that through `uniforms` instead of the
`elapsed` it is handed, and the two part the first time this file freezes its clock for a paused
canvas. **The reason stands on the package's own merits**: the edge is already occupied by this
file, as the candidates below record for animation, so a clock a caller cannot move is a clock half
built rather than a feature a consumer asked for.

### Steps

1. **Landed on 2026-09-26: `Surface.seek(seconds)` and `Surface.elapsed`.** 5 node tests in
   `tests/renderer-surface.test.ts`, the suite 1,008 over 85 files; with the stopped surface's
   redraw removed, 2 of them fail. **As planned:** Seek sets the clock; a stopped surface draws
   one frame at it straight away, as `resize` does, and a running one carries on from it at the next
   tick. `elapsed` reads the clock. A number that is not finite is refused and leaves the clock
   where it was. Quotes the node tests added and the suite's total.
2. **Released on 2026-09-26 as `0.7.0`**, the card reading 37 PASS and 0 FAIL at the tagged tree.
   **As planned:** release it as `0.7.0`, a feature release, with its changelog entry and the baseline re-taken,
   and a card reading or a sentence saying none was taken, since `host/` is touched.

### Done when

- A stopped surface seeked to a time draws exactly one frame, at that time, and queues no animation
  frame.
- A running surface seeked to a time draws its next frame at that time plus the frame's delta.
- `elapsed` reads the clock after a seek and after frames.
- A non-finite seek throws and leaves the clock unchanged.
- A seek on a surface whose card has gone, or that was disposed, draws nothing.

## Item 23 — `declaredFrame` takes a list of pairs, and no fixture declares more than one

**Opened on 2026-12-08, planned and not worked. A session reviews it against the tree before taking a step.**
`DeclaredFrame.pairs` is a list, and `docs/GUIDE-frame-graph.md` works its example with one entry. No fixture and no
test declares two: a search of every `.ts` file for a `pairs` list with a second entry finds none. So two claims the
type makes have no gate behind them: that two pairs in one frame each swap on their own, and that a pair's format
follows the storage texture the source declares for it. **The reason stands on the package's own merits**: a field
that grows out of its own last state is the case `pairs` exists for, and a simulation with two such fields, a height
and a trail, or two species of a reaction, is the next shape a consumer reaches for. A list whose second entry has
never been drawn is a promise the package has not checked.

The consumer that found it is a snow system planned in the site's repository, which needs a particle buffer, an atomic
buffer, one pair and float attachments at two scales of the frame. That is context and not the reason.

### Steps

1. **Landed on 2026-12-08: `core-pairs`, and `tests/two-pairs.test.ts` with 7 cases; the suite 1,020 passed and 1
   skipped over 87 files, from 1,011 over 86.** The other two new tests are cases the corpus suites make per fixture,
   one of them `core-pairs`'s asserted cost, 6,144 transient bytes, which is each pair priced at its own format. Each pass adds
   1 to the `rgba16float` pair and 3 to the `r32float` pair, so the count is the frame count and a pair that did not
   swap stops counting. On the recording double the two pairs are two swaps, bound the other way round on the second
   turn and never across. Re-baked with `naga-cli 30.0.1`, the version the artifact names; the only change is
   `core-pairs`'s two refusals. Seen and not changed: `refusal` reads neither `compute` nor `storage-texture` off the
   data, so it answers null for `core-pairs` on a WebGL 2 device, as it does for `core-state`. **As planned:** A
   fixture declares two pairs of different formats and a pass that writes both. One pair `rgba16float`, one
   `r32float`, each written with a value that depends on the frame count, so a pair that failed to swap reads a value
   a frame behind. Quotes the node tests added and the suite's total.
2. **Landed on 2026-12-08: `gate:browser` 4 of 4 in the pinned Chromium 151, `core-pairs` reading half/full 0/0, 1/3,
   2/6, 3/9 over four frames on WebGPU, 480,000 of 480,000 pixels lit, and 68 calls agreeing between the double and the
   device. Its WebGL 2 draw is skipped, since the frame has a compute stage. The software renderer has
   `float32-filterable`, so this reading cannot see the `r32float` fix; only a device without the feature can.** Until
   the browser could be downloaded this step read: Blocked on 2026-12-08 on the browser download; the readback is written and has never run. `core-pairs` is in
   the corpus because the corpus is `CAPABILITY_FIXTURES`, and `gates/corpus.mjs` now draws it four frames running
   and fails unless the centre pixel decodes to `0/0, 1/3, 2/6, 3/9`. `npx playwright install chromium` failed with
   `Error: Download failed: server returned code 403 body 'request blocked: no rule or allowlist entry allows host
   "cdn.playwright.dev"'.`, and `gate:browser` then read 0 of 4, each gate failing with `browserType.launch: Failed to
   launch chromium because executable doesn't exist at /opt/pw-browsers/chromium-1234/chrome-linux64/chrome`. The
   machine has `chromium-1243` and a Chrome for Testing 158, and neither is the pinned build, so neither was run as the
   gate. A session with the pinned browser runs `gate:browser` and ticks this step with what it reads. **As planned:**
   The fixture joins the browser corpus. Quotes `gate:browser` 4 of 4, with the fixture's readback matching the
   expected values on both swaps.
3. **Landed on 2026-12-08: the guide and the reference say a pair's format is read off the half the source stores
   into, that each entry of `pairs` is its own swap, and that a 32 bit float pair is read with `textureLoad` on a
   device without `float32-filterable`.** The guide's new block compiles under `tests/docs-code.test.ts`, the suite
   unchanged at 1,022 passed and 1 skipped. What it says rests on step 1 and the fix after it; the draw on a real
   device waits on step 2. **As planned:** `docs/GUIDE-frame-graph.md` and `docs/API.md` say what the fixture proved,
   including what a pair's format is read from. Quotes nothing, since it is prose; the commit names the fixture it
   describes.

**Found by step 1 and fixed on 2026-12-08: the read half of an `r32float` pair could not be bound on a device without
`float32-filterable`.** The WebGPU backend declared every sampled texture `sampleType: 'float'`, and a 32 bit float
format's only sample type there is `unfilterable-float`, so the card refuses the bind group. The layout now declares
`unfilterable-float` for `r32float`, `rg32float` and `rgba32float` on such a device and keeps `float` where the feature
is present. Two node tests, one failing before the change. Not changed: a sampled integer or depth format is still
declared `float`. No gate can see the defect, because the gates' device requests every feature its adapter has and the
software renderer's adapter has `float32-filterable`.

**Blocked**: step 2, on Playwright's pinned browser, which the session of 2026-12-08 could not download. `gate:card`
is never part of an unattended run.

### Done when

- A frame declaring two pairs passes `validate`, `cost` and `refusal`, and draws.
- Each pair holds the value its own pass wrote last frame, read on both swaps, on WebGPU.
- A pair's format is stated in the guide, with the fixture that proves it named in the commit.

## Item 24 — the design record a consumer is pointed at does not exist, and the count beside it is wrong

**Opened on 2026-12-08, planned and not worked. Siva settled its open call the same day, in step 2.** The consuming site's `CLAUDE.md` cites
`docs/RENDERER-DESIGN.md` and `docs/ABSTRACTION.md` in this repository, and `renderer/types.ts`, as the vocabulary, the type surface, the
capability table and the layer map. Neither file is here at `0.7.0`, there is no `renderer/` directory, and `CLAUDE.md`'s table of
documents does not name the two files. What they held is spread over three places that exist:

| what a reader wants | where it is at `0.7.0` |
| --- | --- |
| the capability table: each capability, what each backend answers, and why | `docs/GUIDE-backends.md`, "The thirteen capabilities" |
| the capability model and the layer map | `docs/ARCHITECTURE.md`, "Capabilities are data" and "The layers" |
| the text of a type | `graph/types.ts`, and `Capability` itself in `graph/capability.ts` |

**The two files were retired on purpose, and the site's citation is what went stale.** `4d304c4` deleted them on
2026-08-26, and `d40a2c5` the same day wrote `docs/ARCHITECTURE.md`, `docs/API.md` and the two guides that replaced
them. Read off `git log --diff-filter=D` and `--diff-filter=A` with history fetched to depth 400.

**And the record that exists disagrees with itself.** `docs/ARCHITECTURE.md:136` says there are eleven capability
names. `graph/capability.ts` declares thirteen, and `docs/API.md:339` and `docs/GUIDE-backends.md:107` both say thirteen.
**The reason stands on the package's own merits**: a reader choosing what to build checks it against the capability
table, and the count is the first thing on it that is wrong.

### Steps

1. **Landed on 2026-12-08: the line reads "Both backends answer honestly about every capability name" and links the
   table, where it read "There are eleven capability names".** **As planned:** `docs/ARCHITECTURE.md:136` stops stating a count and links the table in `docs/GUIDE-backends.md`.** Quotes the
   line before and after. A search for "eleven" across `docs/` also finds dated history, which stays:
   `docs/DEVICES.md:101` counts the presets one machine compared on one day, and this file's closed items quote what was
   true when they landed.
2. **Landed on 2026-12-08: 13 citations reworded, the search reading 0 at 24 or below and `npm test` unchanged at
   1,007 passed and 1 skipped over 85 files.** Three bare "item N" references inside the same comments were reworded with
   them, since they collide the same way and the search does not match them. **As planned:** Thirteen code comments cite an old item number that now names a live, unrelated item.** The queue deleted at
   0.3.0 numbered its items from 1, and this file numbers from 1 again, so a citation of "ROADMAP item N" with N at most
   24 now points at the wrong work. `graph/validate.ts:16` cites item 19 for a rule about storage-buffer sizes, and item
   19 here is about presets drawing on one backend. `grep -rnoE "ROADMAP(\.md)? item [0-9]+"` over `.ts` and `.mjs`
   finds 13 such citations in 11 files: `graph/attachments.ts`, `graph/types.ts`, `graph/validate.ts`,
   `submit/execute.ts`, `submit/gl2.ts`, `submit/plan.ts` (two), `submit/transient-pool.ts`,
   `tests/examples-door.test.ts`, `tests/graph-refs.test.ts` (two), `tests/submit-executor.test.ts` and
   `tests/submit-seam.test.ts`. Each is reworded to name the queue deleted at 0.3.0, which `git show` recovers, and keeps
   its reasoning. Citations above 24 do not collide yet and are left to the candidate below on documents deleted at
   0.3.0. Quotes the same search reading 0 at 24 or below, and `npm test` unchanged, since only comments move.
3. **Landed on 2026-12-08: `CLAUDE.md`'s table names `docs/ARCHITECTURE.md` as the layer map and
   `docs/GUIDE-backends.md` as the capability table, each on a row of its own.** **As planned:** Siva answered on 2026-12-08: the record is the documents that exist, and the table is held to the code.**
   `CLAUDE.md`'s table of documents names `docs/ARCHITECTURE.md` as the layer map and the capability model, and
   `docs/GUIDE-backends.md` as the capability table. No file is written under the old names. `docs/ARCHITECTURE.md`
   drops its own count and links the table, so the number is stated in one place. Quotes `CLAUDE.md`'s table naming
   both files. **How to reverse it**: write the two files again and move the table into them; what would change the
   answer is a consumer needing the design record as one document it can version on its own.
4. **Landed on 2026-12-08: `tests/capability-table.test.ts`, 4 cases; with the `occlusion` row deleted it failed
   naming `occlusion`, and with the row back it passed. The suite 1,011 passed and 1 skipped over 86 files.** The union is
   reached through a `Record<Capability, true>`, so a new capability fails `type-check` until the test lists it.
   **As planned:** A test holds the table to `graph/capability.ts`. A node test reads the `Capability` union and the rows of the
   table in `docs/GUIDE-backends.md`, and fails naming any capability that is in one and not the other, or a heading
   whose count disagrees with the union's length. Quotes the test failing when one row is deleted and passing when it is
   back, and the suite's total. Siva asked for the table to be generated from code; a test holding a hand-written table
   is the form proposed here, because the table's "why" column is prose no code holds. **It is not the snapshot gate the
   candidate "the layer table held to the walk" doubts**: that one would hold a table to whatever the tree imports
   today, so a refactor that broke nothing turns it red. This one holds a table to a type the package publishes, so it
   goes red only when the published list and its documentation part. **Open for the review**: whether
   the WebGPU and WebGL 2 columns should instead be generated from what each backend reports.
5. **Landed on 2026-12-08 in the site's repository as `080268a` on its `frost-plan` branch: its `CLAUDE.md` names the
   two files and restates nothing, and cites none of the three paths that do not exist.** **As planned:** The consuming site repoints its citations, as a pointer only. Siva's answer: the site's `CLAUDE.md` names the
   two engine files in one line and restates nothing about them. That change is committed in the site's repository and
   not here; this step closes when it has landed.

### Done when

- No document in this repository states the current capability count as anything other than thirteen; a dated reading
  keeps the count it was taken at.
- No code comment cites "ROADMAP item N" for an N this file already uses for another item.
- A node test fails when a capability in `graph/capability.ts` has no row in the table, or a row names one the union
  does not have.
- `CLAUDE.md`'s table of documents names the file that holds the capability table and the file that holds the layer
  map, and both exist.
- Every citation of this repository's design record in the site's `CLAUDE.md`
  resolves to a file here at the version the site installs.

## Item 25 — a swap takes textures only, its rules live in one backend, and WebGL 2 ignores it

**Opened and landed on 2026-12-17, all four steps.** `FrameGraphCommon.swap` is how
a field grows out of its own last state: two resources trade places every frame, so a pass reads one and writes the
other.

- **WebGL 2 ignored it and nothing said so.** `gpu/webgl2.ts` and `submit/gl2.ts` never read `swap`, and `refusal`
  answered null. **Item 31 step 4 closed the silent half the same day**: `refusal` and `resolve` name the pair now, so
  what is left here is drawing it. On the recording double a feedback graph sampled the same texture and drew into the same framebuffer
  on all four frames, so its count stays at 1.
- **`validate` accepts pairs that cannot work.** A resource paired with itself passes, and so does one resource in two
  pairs. Two halves of different sizes pass too, and are refused by the WebGPU backend alone. A swapped depth texture
  is accepted and never turned.
- **A buffer cannot swap.** `validate` asks for a texture on both sides. Particle state, a prefix sum and a sort each
  read one buffer and write another.

**The reason stands on the package's own merits**: a description is refused by name before a driver is reached, and
the first two break that today. Turning a pair once an iteration was step 5 here and is item 37 now, because item 26
may do its job.

**Waits on** item 30 step 1, since a presented pair is the natural fixture, and on item 27 for step 4.

### Steps

1. **Every rule about a pair has one home, in `graph/validate.ts`.** Refused by name: a resource paired with itself, a
   resource in two pairs, halves that differ in kind, size, format, use, samples or access, a swapped depth
   attachment, and a swapped buffer a pass also names in `timed`, `visible`, `indirect` or a per-draw slice. The
   backend's own check goes. `graph/` gains one function that says which resource a handle means on a given turn,
   which `graph/attachments.ts` builds twice today and `gpu/webgpu.ts` a third time. The measurement: one node test a
   rule, and the suite's total.
   **Landed on 2026-12-17.** 13 node tests, 8 of them red before, and the suite reads 1,330 where it read 1,317. The
   function is `turnsOf` in `graph/turns.ts`. **Two things are not as planned.** Halves that differ in `use` are not
   refused: item 30 step 1 had made them draw, by making each half with the uses of both, and `gates/corpus.mjs` holds
   a pair declared that way. Refusing it would have stopped a frame `0.9.0` draws. And the rules about a buffer wait for
   step 3, since until then `validate` refuses any buffer in a pair and nothing could show them working.
2. **WebGL 2 turns a texture pair**, at three places: the pass's targets, what it samples and what is presented. The
   line item 31 step 4 put in `graph/refusal.ts` goes in the same commit. A hand-written drawn graph adds 1 to a pair
   each frame. The measurement: the fixture reading 1, 2, 3, 4 on both backends, and what WebGL 2 read before item 31
   refused it, which was the pair's first half every time. The changelog says it as a frame that was refused and draws.
   **Landed on 2026-12-17.** `gates/agree.mjs` has three frames more, each read after four draws, and is 40 of 40. The
   pair goes up by 10 of 255 a frame and reads 10, 20, 30, 40 on both backends. With the refusal out and nothing else
   changed, WebGL 2 read 10, 10, 10, 10. The other two hold a pair beside a depth, and two pairs written by one pass:
   both kept one framebuffer, so a pass that has either now has one a turn. A resize between turns is held by
   `tests/webgl2-swap.test.ts`. **For the changelog**: the refusal was never released, so against `0.9.0` this is a
   picture that stood still on WebGL 2 and moves.
3. **`swap` takes a pair of buffers, both of them read-write.** A read-only pair is refused, since neither half could
   ever change. WebGL 2 refuses a buffer pair through the capability a written buffer already implies. A half may not
   carry first contents of its own until something needs it, because `refill` writes by index and would write the
   wrong half after an odd turn. Each half is made with the uses of both, as item 30 step 1 did for textures: one
   named by `timed`, `visible` or `indirect` is already refused by step 1 here, so what is left is checked rather than
   assumed. The measurement: the node tests added and the suite's total.
   **Landed on 2026-12-17.** 12 node tests, and the suite reads 1,346 where it read 1,334. The rules a buffer pair adds
   are here and not in step 1. Both halves are made with the same flags, so the union textures need has nothing to add.
   **A read follows the pair**: the handle means the half it meant in the frame just drawn, which closes the last line
   of item 27's `Done when`.
4. **`declaredFrame` takes buffer names in `pairs`.** The measurement: a fixture whose buffer pair counts frames, read
   back through item 27's door in `gate:browser`.
   **Landed on 2026-12-17.** An entry with `bytes` in place of `size` is a pair of buffers. In `node gates/surface.mjs`,
   33 of 33 against 32, four draws of `fixtures/counter.ts`'s pair read 1, 2, 3, 4 through the name written and 0, 1, 2,
   3 through the name read. **Seen and left out, and added the same day**: a half took no `aliases`, and WGSL lets no
   vertex stage hold a buffer it could write, so a later pass read the frame before and not the one just written. A pair
   of either kind takes `aliases: { read, write }` now. In the same gate, 34 of 34, a vertex stage reading the buffer
   and a fragment stage reading the texture each draw 10, 20, 30, 40 over four frames.

**`gate:browser` was run once over the item on 2026-12-17**: 5 of 5, with 36 of 36 corpus draws and 7 WebGL 2 skips, 40
of 40 in `agree`, 21 of 21 on the recording contract and 33 of 33 surface checks.

**The card read the item on 2026-12-17, with Siva present**, in one run over the tree that gave `gate:card` a second
half: 81 PASS and 0 FAIL on `nvidia / blackwell`, 40 in `gates/card.mjs` and 41 in `gates/agree.mjs --card`. The three
frames with a texture pair read 10, 20, 30, 40 on both backends, and the pair of buffers read 1, 2, 3, 4 through the
name written and 0, 1, 2, 3 through the name read, in the same four draws. The corpus alone has no pair in it, so the
card gate draws `fixtures/agreement.ts` as well now. **What it cannot say**: it is one card, one driver and one vendor,
and four frames. Reversed by taking `--card` out of `package.json`'s `gate:card`.

### Done when

- A texture pair counts frames on both backends, and a buffer pair counts them on WebGPU.
- Each rule in step 1 has a test that names it, and no backend states one of them.
- `docs/GUIDE-frame-graph.md` and `docs/API.md` say which resources swap and when.

## Item 26 — a run of passes cannot be repeated within a frame

**Opened and landed on 2026-12-17, all six steps.** `passes` was a
fixed list that runs once. A pressure solve that iterates, a cloth that relaxes its constraints, a blur that runs a
pair of passes several times and a simulation that takes several steps a frame all run the same few passes N times. A
caller writes that today by copying the passes N times into the graph, and to change N it builds another graph.
`indirect` does not cover it, since it is a count the card works out for one dispatch.

**The reason stands on the package's own merits**: the result is still a frame graph, so `cost` prices it and
`refusal` reads it, which is the bound a new capability is admitted under.

**Decided here, each with what would change it.**

- **The type is a list beside `passes`**: `repeat?: { from: number; to: number; count: number | { uniform: string;
  max: number; default: number } }[]`, where `from` and `to` are pass indices and `to` is included. Every reader of
  `passes` keeps working, where passes nested inside a pass would change all of them. The list joins `frameKey`, since
  two graphs that differ only in it are two programs.
- **A count that changes is read from the uniforms the caller already feeds.** Both ways of drawing carry that feed,
  so a page and a capture of it run the same number of steps with no new argument, and the value is not part of the
  program key. What would change it is a caller that cannot put the count in its feed.
- **The value is rounded down and held between 0 and `max`**, because `max` is what `cost` priced. One that is not
  finite is refused with a `RangeError`, as `seek` refuses one. A name the feed leaves out gives `default`.
- **`cost` prices a repeat at `max`**, and takes the counts as an optional third argument for a caller that knows
  them.
- **A count of 0 skips the run**, so a pass that runs on some frames needs no second primitive. A fixed count of 0 is
  refused, for the reason a pass that writes nothing is.
- **A pass's own `timed` and `visible` inside a run report the last iteration**, which is what replaying it does. The
  time of the whole run is a candidate, not a step.
- **Repeats do not nest or overlap.**

### Steps

1. **The type, `validate` and the key.** Refused by name: an empty or reversed range, one outside the list, two that
   overlap, a `max` below 1, a `default` above `max` and a fixed count of 0. The measurement: the node tests added, a
   case in `tests/program-key-fields.test.ts`, and the suite's total.
   **Landed on 2026-12-17.** 19 node tests, and the suite reads 1,371 where it read 1,352. The type is `PassRepeat`.
   **Two things the plan did not have.** `frameOf` and `glslFrameOf` copy a frame field by field, so both had to be
   told to carry the list. And a pass that keeps what only a run the feed may skip wrote is refused: with a count of 0
   it would keep the last frame's picture and say nothing.
2. **What an attachment keeps is worked out round the loop.** `frameStores` looks only at later passes, so a repeated
   pass that loads what it drew last time would have it thrown away between iterations, and `cost` reads the same
   function. Inside a run, later wraps to the run's start. `mergeGroups` stops at the edge of a run. The order passes
   run in becomes one function in `graph/`, read by `cost`, `frameStores`, `mergeGroups` and both backends. The
   measurement: the stores of a pass repeated three times equal those of the same pass written out three times, on the
   last iteration, and `cost` asserted over both.
   **Landed on 2026-12-17.** 10 node tests, and the suite reads 1,381. The order is `passOrder` in `graph/repeats.ts`.
   `frameStores` answers twice, for the last time round and for one another follows, and over three frames each time
   round stores what the same passes written out three times store. With the wrap taken out 5 of those tests are red.
   **Seen here**: a run skipped still leaves the pass before it storing what the run would have read, since the program
   is built once for every count, and `cost` says so.
3. **WebGPU runs a fixed count.** The measurement: a drawn fixture that loads its target and adds to it N times, read
   as pixels, and a computed one that adds 1 to a buffer, read back. The drawn one is what would catch step 2 being
   wrong.
   **Landed on 2026-12-17.** A dispatch that goes round five times a frame reads 5, 10, 15, 20 after four frames, in
   `node gates/surface.mjs`, 35 of 35 from 34. The drawn frames are in `fixtures/agreement.ts`, landed with step 4
   because that gate draws both backends: 50, 60 and 50 on WebGPU. With each time round storing what the last one
   stores, the second and the third read 10 and 10. **The plan's own drawn fixture did not catch that**: a target a
   later pass reads is kept anyway, so the first frame read 50 either way and the other two were added.
4. **WebGL 2 repeats drawn passes.** The measurement: the drawn fixture reading the same on both backends. WebGL 2
   never discards an attachment, so agreement between the two is the check.
   **Landed on 2026-12-17.** `node gates/agree.mjs` is 46 of 46 over 23 frames, from 40 over 20. The three repeated
   frames read 50, 60 and 50 on both backends, where WebGL 2 had read 20 for each. The suite reads 1,387.
5. **The count is read from the feed.** The measurement: both fixtures given a different count on each of four frames,
   through `createSurface` and through `createFrameRenderer`, and nothing compiled after the first, shown on the
   recording double.
   **Landed on 2026-12-17.** In `node gates/surface.mjs`, 38 of 38 from 35, the dispatch fed 2, 0, 7.9 and nothing
   reads 2, 2, 9, 14 through a renderer and through a surface, and the drawn run fed 1, 0, 5 and nothing reads 20, 10,
   60, 50 both ways on both backends. `node gates/agree.mjs` is 52 of 52 over 26 frames. Two modules compiled on the
   first of those frames and none after, in the browser as well as on the double. The suite reads 1,393.
6. **`declaredFrame` takes a repeat, and the guide and the reference describe it.** The measurement:
   `tests/api-signatures.test.ts`, `tests/docs-code.test.ts` and `gate:pack`.
   **Landed on 2026-12-17.** A declaration's `repeat` takes counts that may name a `const`, and `declaredFrame` asks the
   rule `validate` asks, so a run is refused where it is written. The dispatch the browser counts is declared this way.
   The suite reads 1,395, both document tests pass and so does `gate:pack`.

**`gate:browser` was run once over the item on 2026-12-17**: 5 of 5, with 52 of 52 in `agree` and 38 of 38 surface
checks. **No card has read it.** What a card would say that the software renderer cannot is whether a real driver keeps
and discards a repeated target as asked, and takes one set of times written several times in a frame.

### Done when

- A fixed count and a count from the feed both read back exactly, through both ways of drawing.
- A drawn repeat that accumulates reads the same on both backends.
- `cost` is asserted at `max` and at a count it was given.
- What `timed` and `visible` mean inside a run is in their types and held by a test.

## Item 27 — the package writes numbers into buffers that no caller on the door can read

**Opened and landed on 2026-12-17, all four steps.** A pass may name a buffer in
`timed` for the two times it took, and one in `visible` for the samples its draw got through. Both are written on the
card, and nothing on the door reads either. `Arena.read` copies a buffer back, and `gates/times.mjs` and
`gates/surface.mjs` both reach it by casting the backend to `any`. A buffer a compute pass fills has the same gap.

**The reason stands on the package's own merits**: a measurement a caller can ask for and cannot see is half a
feature. **The rule it has to answer is in CONTRIBUTING.md**: the edge, `host/`, is occupied and adding capability
does not go there. The answer is the one item 17 gave for `Surface.read()`: the graph already names these buffers and
the edge already carries the graph, so this reads back what was carried.

**It goes before items 25 and 26**, because both measure themselves by reading a buffer back and would otherwise add a
cast each.

**Decided here.**

- **A read is submitted at once and does not wait for a next frame.** A renderer has no loop and a stopped surface may
  never draw again, so a read queued for the next frame could wait for ever. The copy that exists already works this
  way, and the queue's order makes it see the last frame drawn.
- **It resolves with the bytes and the number of the last frame drawn.** A handle means what it meant during that
  frame, so for a swapped buffer the name a pass wrote reads what it just wrote.
- **WebGL 2 reads the buffers it holds**, through `getBufferSubData`, which is core there. Refusing would give one
  backend a method the other has to throw from.
- **`null` means the card has gone or the surface was disposed.** Too many reads waiting is a thrown sentence, so a
  caller cannot take a dropped read for a lost card.

### Steps

1. **`readBuffer` on `Surface` and on `FrameRenderer`, against the recording doubles.** The renderer's takes the
   graph, since a handle belongs to one. Refused by name: a graph with no live program, a handle that is no buffer, a
   per-draw slice, and a range that is not in whole fours or runs past the end. Reads waiting when a surface is
   disposed, resized or given another graph resolve rather than hang. The double's `device.lost` never resolves today,
   so the test of a lost card extends it. The step settles how a caller that wrote names in `declaredFrame` gets a
   handle. The measurement: the node tests and the suite's total.
   **Landed on 2026-12-17.** 19 node tests, and the suite reads 1,319 where it read 1,300. The rules about the graph
   are in `graph/reading.ts` and neither backend states one. **How a name becomes a handle**: `declaredFrame` writes a
   buffer's name on its `BufferResource`, and `bufferNamed(graph, name)` finds it. Reading names off the source, as
   `reflect` does for uniforms, was refused because a buffer only `timed` fills is in no source. WebGL 2's own read
   landed here and not in step 2, since a door one backend could not answer would have been a step to undo.
   **Three things were settled on the way**: a graph the card refused is refused here too, since its zeros would read
   as an answer; the most reads that wait at once is 16; and a read waiting when its surface is disposed hands over its
   bytes, so null is for one asked afterwards or a card that went.
2. **Both backends copy, and the staging buffer is reused.** The measurement: a counter buffer read back on WebGPU
   equal to the frames drawn, and a read-only buffer read back on WebGL 2 equal to what was uploaded. Headless, every
   `mapAsync` is refused once a canvas has been drawn to, so the surface's half runs on a detached canvas and the
   on-page half waits on `gate:card`.
   **Landed on 2026-12-17.** `fixtures/counter.ts` counts its own draws, so a read has one right answer. In
   `node gates/surface.mjs`, 32 of 32 against 27: the counter read 5 after 5 frames, 20 reads of a running surface each
   held the count of the frame they named over 10 frames, and WebGL 2 read back the 8 numbers it was handed. On the
   card, on the page, 60 of 60. Reads one after another make one staging buffer where they made one each.
   **The browser found what the double could not**: a destroyed device refuses the waiting map before it says it is
   lost, up to 1.1 ms before over 12 devices on the card, so the read threw where it promises null. It waits 100 ms for
   the news now, and the double is late by 5 ms so that a test sees it.
3. **No gate reaches round the door.** `gates/times.mjs` and `gates/surface.mjs` use `readBuffer`, and the fields they
   reached through are deleted. The measurement: a search for `arena.read` and `bufferHandle` under `gates/` reading
   0, and both gates' output.
   **Landed on 2026-12-17.** The search reads 0 lines, and `node gates/surface.mjs` 32 of 32. `node gates/times.mjs`
   prints its two rows at 0 ns, which is what the recording double it draws on always gives: no card was timed. Both
   backends lose their `arena` field, and the WebGPU program its `bufferHandle`. The surface gate draws its two
   per-draw graphs through one renderer now, so the second is a refill of a live buffer where it was a new program,
   and 16 words come back as written.
4. **The reference and the guide describe it.** The measurement: `tests/api-signatures.test.ts`,
   `tests/docs-code.test.ts` and `gate:pack`.
   **Landed on 2026-12-17.** Both tests pass and `gate:pack` is 17 of 17. The guide's block times a compute pass and
   reads its counter. The tests only compile it, so it was also run as printed, with `pixelsOnly` added, in the pinned
   browser: frame 1, counters 1, 1, 1, 1, and a time above 0.

**That a read does not slow a frame was blocked on a card, and was read on 2026-12-17 with Siva present**, four runs of
`gate:card` at step 2's tree, 39 PASS and 0 FAIL each. With a 16-byte read every frame and without one, frames came
16.7 ms apart at the middle and at most 16.8 at the 95th percentile, 300 of each a run, and asking took 0.10 ms either
way at the middle. **What it cannot say**: the display paces those frames, so a read that made one slower and still in
time does not show, and a large read was not tried. The window withheld 2 or 3 frames a run, which are in neither figure.

**`gate:browser` was run once over the batch on 2026-12-17**, at step 4's tree and with item 31's blend fix in it: 5 of 5,
with 36 of 36 corpus draws and 7 WebGL 2 skips, 34 of 34 in `agree`, 21 of 21 on the recording contract and 32 of 32
surface checks. Step 3 removed fields from both backends, so the card was asked again after step 4: 81 PASS and 0 FAIL
on 2026-12-17, in the run item 25 describes, with 60 of 60 reads holding the count of the frame they name.

### Done when

- A caller holding a `Surface`, and one holding a `FrameRenderer`, each read a buffer their graph names, on both
  backends.
- A test over a swapped pair says which half a handle reads, once item 25 step 3 lands. **Held since 2026-12-17** by
  `tests/read-buffer.test.ts`.
- No gate casts to read a buffer.
- The commit says no card has read the frame time, or quotes the reading.

## Item 28 — two caches hand back work made for a different frame

**Opened and landed on 2026-12-17, both steps.** Both were found by a review and read again
on the recording doubles by a throwaway script the same day. Neither had been seen in a browser then.

- **A scene that moves draws its first frame for ever.** `sceneView` writes each frame's bytes into one array it keeps
  and hands that array out again. `resource/refill.ts` skips an array it has already written, by identity, so the card
  is never told. A camera moved over four draws, its matrix read 0.00, -1.29, -1.64, -1.74 on the page's side, and the
  views buffer was written once. `examples/orbit-shadow` moves its camera this way, so it should show it.
- **The WebGPU pipeline cache leaves two inputs out of its key.** A compute module's `constants` and a geometry's
  `topology` are both baked into a pipeline and neither is in `structureKey`. Two frames with `N` at 4 and then 9 made
  one pipeline, at 4. A triangle list and then a line list made one pipeline, of triangles.

**The reason stands on the package's own merits**: each draws a wrong picture and reports nothing. `refill`'s comment
says a caller that changes an array in place has broken an invariant, and the caller that does it is this package's
own.

**Why 1,060 tests did not see it**: nearly all of them build a backend directly, and both caches sit above that,
behind `createFrameRenderer`.

### Steps

1. **`sceneView` hands out new bytes for every graph.** The `Arena` it takes then holds nothing a caller needs, and
   whether the parameter goes now or is deprecated first is settled in the step. `docs/API.md` states the rule for
   every caller: changed bytes are a new array. The measurement: a test through `createFrameRenderer` on each double,
   where four draws with a moving camera write the views buffer four times, red before the change. `npm run example
   orbit-shadow` is looked at before and after, and the commit says what was seen.
   **Landed on 2026-12-17.** The views buffer was written once over four draws on each double and is written four
   times. The parameter stays for now, holding nothing and counting traffic, since removing it changes a signature;
   **it is removed in the next release that may change one**.
2. **Every input a pipeline is made from is in its key.** The measurement: a test each for `constants` and `topology`,
   red before the change, and one that holds the key to the fields the code that makes a pipeline reads.
   **Landed on 2026-12-17.** Each pair makes two pipelines where it made one. The third test watches what the WebGPU
   build reads over every corpus preset, and before the change it named these two fields and no other.

### Done when

- A scene whose camera or objects move draws the move on both backends, shown through the door.
- Two frames that differ only in a compute constant, or only in topology, make two pipelines.

## Item 29 — a build that fails leaks, and a frame the card refuses tells nobody

**Opened and landed on 2026-12-17, both steps.**

- **A refused build keeps what it had made.** WebGL 2 makes its textures before it compiles. With a compile error set,
  the double recorded one texture made and none deleted. WebGPU is built in the same order, read off the source. An
  editor that compiles on every keystroke leaks a frame's targets each time.
- **A validation error on WebGPU reaches no caller.** Nothing under `gpu/`, `host/`, `submit/` or `graph/` pushes an
  error scope. `onRefused` hears about a module that did not compile and about nothing else, so a layout that
  disagrees with its shader is a line in the console and a blank canvas.

**The reason stands on the package's own merits**: a refusal here is a sentence, and these two are the cases where a
caller gets none.

### Steps

1. **A build that throws frees what it made, on both backends.** The measurement: a node test on each double where
   every texture and buffer made before the throw is destroyed, red before the change.
   **Landed on 2026-12-17.** A hundred refused builds left 200 textures alive on the WebGL 2 double and between 200 and
   700 resources on the WebGPU one, and leave none now. It was wider than this entry said: framebuffers, renderbuffers
   and linked programs leaked beside the textures, and WebGPU validates after it has made everything, so a frame
   `validate` refuses was the 700.
2. **A validation scope around a program's build and its first draw, reported through `onRefused`.** The sentence
   names the frame. Later draws are left out, since a scope every frame costs a promise every frame. The measurement:
   a node test on the double, which has to learn to raise one, and a browser fixture with a wrong layout whose
   sentence is quoted.
   **Landed on 2026-12-17.** The browser's sentence for a binding moved from 0 to 3 opens `the graphics card refused
   the frame "surface-probe-misbound": Binding doesn't exist in [BindGroupLayoutInternal "pipeline0-bindings"]`.
   `onRefused` is handed the frame as a second argument, because `host/surface.ts` could not tell whose refusal it
   had: one arriving after a second swap put the surface back on the refused graph. It goes back only where the
   refused graph is the one showing, and never to one that was refused.
   **Left open, and closed by item 38**: a refused program stays in the renderer's cache, so handing the same frame in again draws nothing and
   says nothing. It was so for a module that did not compile before this item, read on the double: two draws of two
   equal frames, one refusal heard.

### Done when

- A hundred refused builds leave no texture and no buffer alive on either double.
- A pipeline layout that disagrees with its shader reaches the caller's `onRefused` in a browser.

## Item 30 — the WebGPU path assumes the frame's size and format, and the clock counts time nobody saw

**Opened on 2026-12-17. All four steps landed the same day.** Four defects of one size, read off the source, the first also on the
recording double.

- **A presented pair copies from a texture that cannot be copied.** Only the half `present` names is made with
  `COPY_SRC`, and on every other frame the picture is in its partner. The double showed one half without the flag and
  a copy from each half in turn. A card should refuse it, and none has been asked.
- **Sizes and formats are the frame's where they should be the texture's.** `present` and `into` copy the frame's
  width and height whatever the texture's, and a scissor is held to the frame where the target may be larger.
- **A canvas that is not in the document is never drawn to**, which includes every `OffscreenCanvas`.
- **A hidden tab makes the clock jump.** `host/surface.ts` adds the whole time since the last frame, so a page left
  for a minute comes back a minute later in its animation.

### Steps

1. **Both halves of a pair carry the uses of both.** Buffers as well as textures. The measurement: a node test on the
   flags, and a presented pair drawn for four frames in `gate:browser` with no device error.
   **Landed on 2026-12-17, for textures.** A pair adding 10 to red each frame read 10, 10, 10, 10 in the pinned browser
   and reads 10, 20, 30, 40. It was wider than this entry said: a half also lacked its partner's `use`, so a pair
   declared `sample` on one half and `storage` on the other was refused on its second frame. **Buffers are not in it**,
   since `validate` refuses a pair of them and nothing could have run the code. They go to item 25 step 3.
2. **A copy and a scissor read the texture's own size, and a `present` that is not the frame's size and format is
   refused by `validate`.** The measurement: node tests for a target larger than the frame and for the refusal.
   **Landed on 2026-12-17.** At a frame of 800 by 600, a rectangle at 1000,700 in a target twice the size reaches the
   card as written. The clamp was WebGPU's alone, since WebGL 2 already read the target. **Two things were settled**: a
   `present` given in pixels is refused even where it equals the canvas, because a graph has no pixel size to compare it
   with, and a texture handed in as `into` is refused at the draw where it is smaller than the frame or another format.
3. **An `OffscreenCanvas` is presented to.** A caller that only reads pixels says so, rather than the backend guessing
   it from the document. The measurement: a node test, and a worker drawing one in `gate:browser`.
   **Landed on 2026-12-17.** An `OffscreenCanvas` in a worker, drawn red, showed 0,0,0 and shows 255,0,0. The caller
   says `pixelsOnly: true`, a new optional field of `RendererOptions` both backends honour. **It changes what a caller
   already reading pixels must write**: a headless run over WebGPU that drew into a canvas off the page was left alone
   without asking, and its read may be refused now until it says so.
4. **A long gap moves the clock by one frame's worth.** The most a gap may add is settled in the step and written
   where it is decided. The measurement: a node test with a gap of a minute.
   **Landed on 2026-12-17.** A minute away moved the clock by 60 seconds and moves it by 0.25, which is the most one
   frame may add. A page drawing under four frames a second runs slower than the wall for it.

### Done when

- Each of the four has a test that was red before its change. **Verified on 2026-12-17**: each step's commit names its
  own, and steps 1 and 3 have a browser reading beside them.

**It is not a fix release**, which the order at the top allowed for. A `present` of a fixed size is refused, a run that
only reads pixels over WebGPU says so, and `RendererOptions` gains a field.

## Item 31 — the two backends draw different pictures and `refusal` does not say so

**Opened on 2026-12-17 and closed the same day.** What follows is the reading it opened on. `refusal` works out 3 of the 13 capabilities from a graph and trusts
`requires` for the rest, and `declaredFrame` never sets `requires`. So a graph that only computes is answered null for
WebGL 2, which was run. Read off the source unless it says otherwise:

- **Refused late.** A pass naming `timed` is answered null and then throws in the WebGL 2 build, which was run, where
  its own type says an untimed picture still draws. A depth test on a pass that draws the frame directly does the
  same.
- **Drawn differently.** WebGL 2 makes every colour texture `RGBA8`, whatever format it declares, which was run with
  `rgba16float`. It reads every texture through the first sampler declared. A pass that draws the frame directly is
  cleared to black on WebGPU and not cleared on WebGL 2. WebGPU writes an integer uniform as a float.
- **Bound on one side.** A texture binding that leaves out `reads` is worked out by WebGPU from the texture's uses.
  WebGL 2 looks for `reads` at `sample` and never binds it, which was run: of two textures, one was bound.
- **Two uniforms under one name.** WebGL 2 drops a trailing underscore and number from the names in a uniform block,
  because a translated source carries one. So `u_light_2` and `u_light` in one block become the same name, and a value
  meant for one of them is written to the other or lost.
- **Checked on one side.** `submit/plan.ts` holds rules about targets and depth that only the WebGPU path runs.

**The reason stands on the package's own merits**: what the package claims is that a frame can be refused by name
before a driver is reached. This item makes that true.

### Steps

1. **`refusal` reads every capability a graph shows.** Compute, storage textures, indirect draws, occlusion and
   multisampling are all in the data. `requires` stays for what is not. The measurement: a test a capability, each a
   graph that says nothing in `requires`, and the corpus skipping the same presets as before.
   **Landed on 2026-12-17.** `refusal` reads 10 of the 13, with `float-blend` and `bgra-storage` found in the data
   beside the five named above. `depth-clamp` has no field, `storage-buffer` is on every device, and `timestamp` is
   left out because `timed` promises an untimed picture, which step 4 makes true. Over the corpus on a plain WebGL 2
   context it names 6 presets with nothing declared, where it named `core-indirect` and `core-depth` before. The
   corpus gate has the same 7 skips, the seventh being `core-perdraw`, whose vertex stage bakes no GLSL.
2. **The rules in `submit/plan.ts` about a description move to `graph/validate.ts`.** The measurement: each rule red
   on both backends' paths, and a search showing one home for each sentence, as item 4 did.
   **Landed on 2026-12-17.** Of 18 frames that break one rule each, WebGL 2 drew 11 and WebGPU built 1, and both now
   refuse all 18 in one sentence. `submit/plan.ts` went from 23 places that throw to none and `gpu/webgl2.ts` from 34
   to 30. **Two things came with the move**: a test against a format with no depth, which WebGPU left to the card, and
   a pass drawing over a picture the pass before it averaged, which was refused because an average was not counted as a
   write. **It changes what a GLSL caller must write**: a pass that names no `clear` for a texture nothing earlier in
   the frame wrote is refused on WebGL 2 too, and so is a pass with `colour` whose pipeline names no `targets`.
3. **What one backend cannot hold is refused by name.** `refusal` learns the texture and vertex formats WebGL 2 draws,
   and a depth test on the frame itself. The measurement: a test each, and the table in `docs/GUIDE-backends.md`
   corrected with them.
   **Landed on 2026-12-17.** `graph/webgl2-formats.ts` is one table of what WebGL 2 holds, read by `refusal` and by the
   backend, and `refusal` names seven things no WebGL 2 device has a place for. **Two were drawn rather than refused**:
   `depth16unorm` and `depth32float` threw in the build and have a renderbuffer each, and a vertex attribute in bytes
   was read as floats. A capability came with it, `float-target`, because drawing into a float texture is an extension
   on WebGL 2. `node gates/agree.mjs` is new and draws 11 small frames on both backends: 9 of 22 readings were right
   before this step and 11 are after it. Step 4 is the rest.
4. **What both can do, both do.** A float target WebGL 2 supports is made in its own format, each texture is read
   through its own sampler, the frame is cleared alike, `timed` without the feature leaves its buffer alone, a binding
   that leaves out `reads` is worked out by one function in `graph/`, a name keeps its number unless the source was
   translated, and one function writes uniforms by type for both backends. One commit each. The measurement: for each,
   a fixture that reads differently on the two backends before and the same after.
   **Landed on 2026-12-17**, one commit a difference. `node gates/agree.mjs` is the fixture for all of them: 16 frames
   on two backends, each held to a written colour, and it reads 32 of 32. It read 11 of 22 over the first 11 frames
   when this step began. It is the fifth gate in `gate:browser`, which read 5 of 5.

   **The reading had moved in both directions.** WebGPU was wrong too, in four places nobody had listed: contents in
   any format not four bytes wide were refused by the card, so was a ladder over any format but `rgba8unorm`, every
   whole number in a uniform arrived as a float's bits, and nine numbers did not fill a three by three matrix. WebGL 2
   had five more: an error raised on every draw of a translated frame, an sRGB picture shown dark, a clear clipped by
   the scissor of the pass before it, a binding found by part of its number, and `swap` ignored, which is refused by
   name now.

   **It changes what a caller sees**, so the release that carries it says: a uniform in a hand-written GLSL block is
   fed by the name the source gives it, so one called `u_time_0` is no longer fed by `u_time`; a WebGL 2 pass that
   draws the frame itself starts it black; a frame that swaps is refused on WebGL 2; and `BindingSpec` has a new
   optional `sampler`. The refusal of a swap never shipped, since item 25 drew it the same day. The rest is under
   "Unreleased" in the changelog.

### Done when

- No preset and no fixture here is answered null by `refusal` and then thrown on by a build.
- Each difference listed above is either gone or refused by name.

**Both hold as of 2026-12-17.** The first is 37 tests in `tests/refusal-reads-graph.test.ts`, one a preset and one a
small frame, on both doubles; the corpus gate says the same on a real context, with its 7 skips each named. **The 21
presets among those tests reach the WebGPU double alone**, read on 2026-12-17 under item 27: the frame that test builds
carries no GLSL, so its WebGL 2 arm is skipped. The gate is what holds them there. **Closed the same day**: the test
puts each preset's translation on its frame, through the function the gates use, so 14 of the 21 are built and drawn on
the WebGL 2 double, and it names the 7 that are not. For the
second: the depth test on the frame itself is refused by name, and formats, samplers, the clear, `timed`, `reads`,
names, whole numbers and the shared rules are gone, each in its own commit.

**The card read it on 2026-12-17, with Siva present**, at `030ffdb`, the commit that closed this item: 38 PASS and 0
FAIL on `nvidia / blackwell`. Of the eleven presets drawn on both backends, nine read 0 of 1,440,000 channels differing,
`core-texture` 51 and `core-target` 1, both at worst 1. Those are the counts the `0.9.0` tree read that day, so nothing
step 4 changed moved a preset on this card. **What it could not see**: the gate draws the corpus and none of the small
frames in `fixtures/agreement.ts`, so the differences this item closed had been read on the software renderer alone. **Closed the same day**: `gate:card`
draws those frames too, and all 40 readings over 20 frames were right on the card, the blend pair below among them.

**Landed after it on 2026-12-17: a frame turns off the blend, depth test and mask it turned on.** A program that names
none of them touches none of them, so on WebGL 2 one drawn after a frame that blended was mixed by that frame's blend.
`node gates/agree.mjs` has a frame pair for it, which read `0,0,0` for `128,64,0` on WebGL 2 before and is right after,
34 of 34 readings over 17 frames. **Only the blend was seen in a picture**: a frame with no depth attachment passes a
depth test left on, so that half and the mask are held by `tests/webgl2-state-after-frame.test.ts` on the double.

**The other five things seen and left out have moved.** A swap drawn on WebGL 2 is item 25 step 2. The depth test on
the frame itself, the float formats a smooth sampler needs a feature for, `rg11b10ufloat` as a target, and `openRenderer`
never calling `refusal` are under "Four candidates left on 2026-12-17 by item 31".

## Item 32 — a graph is never checked against what the device can hold

**Opened and landed on 2026-12-17, both steps.** Before step 1, `requestWebGPUDevice` asked for every feature an adapter has and none
of its limits, so a device has the specification's defaults on any card: 8 storage buffers a stage, whatever the
adapter offers. Nothing compares a graph with a limit on either backend, so a graph that asks for too much is refused
by the driver and not by name.

### Steps

1. **A caller may ask for limits by name.** The default stays the specification's, so a graph that runs on one machine
   is not quietly one that fails on another. The measurement: node tests, and the device report before and after.
   **Landed on 2026-12-17.** 9 node tests, and the suite reads 1,407 where it read 1,398. The call is
   `requestWebGPUDevice({ limits })`. In `node gates/surface.mjs`, 40 of 40 from 39, a device reports 8 storage buffers
   a stage with nothing asked and 9 when asked for 9, from an adapter that has 10. **Siva's call, the same
   day**: a limit the card has not got throws a `RangeError` with both numbers, and so does a name the browser does not
   know. The step first landed lowering it to the card's, which gave back a lesser device and said nothing.
   `openRenderer` takes no limits, since it takes the device. Asked again whether an older browser without the name
   should be let through, the answer was to keep throwing.
2. **`refusal` reads limits.** It names the limit, the resource or pipeline and both numbers: storage buffers a stage,
   the size of a binding, texture size, colour targets, and on WebGL 2 the size of a uniform block, which is what a
   read-only storage buffer becomes there. The measurement: a test each.
   **Landed on 2026-12-17.** 16 node tests, and the suite reads 1,423 where it read 1,407. `refusal` and `resolve` take
   the device's ceilings as `limits`, and the rules are in `graph/limits.ts`. Left out, nothing is compared, so a call
   written before this answers as it did. In `node gates/surface.mjs`, 41 of 41 from 40, a graph of 9 storage buffers
   is refused by name on a device with 8 and the card refuses it too, and on one given 9 it is not refused and draws.
   No corpus preset goes past the least either specification allows. **What it cannot read** is a texture sized as a
   share of the frame, since `refusal` is handed no frame size.

**`gate:browser` was run once over the item on 2026-12-17**: 5 of 5, with 36 of 36 corpus draws, 52 of 52 in `agree`,
21 of 21 on the recording contract and 41 of 41 surface checks. No card has read it.

### Done when

- A graph one past each limit in step 2 is refused in a sentence that names it.

## Item 33 — drawing state both backends have and no graph can ask for — **closed 2026-12-17**

**Opened and landed on 2026-12-17, all three steps.** In the order a reader meets them: a pipeline cannot cull a face. A
draw is always the whole of its geometry, with no first index and no count. A uniform block written with `vec3f`,
`vec4f` or `mat4x4f` is refused, though WGSL defines each as another name for `vec3<f32>`, `vec4<f32>` and
`mat4x4<f32>`.

**The reason stands on the package's own merits**: the first two are core in both APIs, and the third is ordinary
WGSL.

### Steps

1. **The short names lay out as the long ones.** The measurement: a test a name.
   **Landed on 2026-12-17.** 23 tests, and the suite reads 1,450 where it read 1,427. Eleven names, the whole-number
   vectors with them. **The reading was narrower than the defect**: `reflect` passed a short name through unread, and
   WebGPU takes from it whether a value is written as a whole number and whether a matrix is padded, so a layout fixed
   alone would have fed `vec2i` the bits of floats. Both read the struct in one place and the name is changed there.
   No browser drew one. **Step 2's fixture writes its uniforms with short names**, which closed that.
2. **A pipeline names the face it culls and which winding is the front.** It is in the pipeline key. The measurement:
   a fixture reading the same on both backends, and the key's test.
   **Landed on 2026-12-17.** `cullMode` and `frontFace` on the pipeline, and on a declared pass. 12 node tests, and the
   suite reads 1,462 where it read 1,450. The fixture is seven frames in `fixtures/agreement.ts`, each on both backends.
   With the fields declared and not read, 11 of those 14 readings were wrong. `node gates/agree.mjs` is 66 of 66, from
   52 of 52, on the software renderer and on `nvidia / blackwell`. Their uniforms are written with short names, so step 1
   is drawn too. `gate:browser` is 5 of 5 and `gate:card` passes, the first card reading since `0.9.0`. **`cost` does
   not move**: it counts what is asked for, and a culled face is asked for and thrown away by the card.
3. **A draw names a range of its geometry.** The range is checked against the geometry by `validate`. The measurement:
   a fixture drawing two halves of one geometry in two colours, the same on both backends.
   **Landed on 2026-12-17.** `{ instances, range: { first, count } }`. 13 node tests, and the suite reads 1,475 where it
   read 1,462. Four frames draw three triangles of three colours out of one buffer, by vertices, by short indices and by
   long ones. With the field declared and not read, all 6 readings that name a range were wrong. `node gates/agree.mjs`
   is 74 of 74, from 66, on the software renderer and on `nvidia / blackwell`. `declaredFrame` does not take one: a
   declared pass makes one draw, of geometry the package generates whole. **`cost` counts it as the one draw it is.**
   The fixture also found a defect of its own, which is a candidate below.

### Done when

- Each is in the guide, has a fixture both backends draw, and is priced by `cost` where it changes what is drawn.

**Verified on 2026-12-17.** All three are in [GUIDE-frame-graph.md](GUIDE-frame-graph.md). The 11 frames of steps 2 and
3 read right on both backends, 22 of 22, and step 2's are fed through a block of short names. `cost` moves for none of
them, since none changes a number it counts: passes, draws, binds and bytes. `gate:browser` is 5 of 5 and `gate:card`
passes over the tree that closed this.

**Seen and left out**: a second vertex buffer, attributes that advance once an instance, depth bias, a blend constant
and a viewport a graph can set, a canvas with alpha, and textures that are not 2D. Each is a real gap, and each waits
for its own argument.

## Item 34 — a consumer cannot translate WGSL, and the README says the build does it — **closed 2026-12-17**

**Opened and closed on 2026-12-17.** The README said no page downloads a translator "because translation
happens in the build". The only build that does it is this repository's, in `gates/translate.mjs`, which is not
published. So a consumer writes WGSL for WebGPU alone, or GLSL for WebGL 2 alone, and one source drawn on both
backends is true of the fixtures here.

### Steps

1. **The README says what is true today.** The measurement: the sentence before and after. It goes first and alone,
   since the rest may take a while.
   **Landed on 2026-12-17.** The README said "because translation happens in the build" and says "because there is none
   in the package", and that a WGSL source draws on WebGPU alone until its reader translates it.
   **`docs/GUIDE-backends.md` made the same claim and a second one**: that an editor on WebGL 2 loads a translator on
   demand. `resource/translator.ts` holds no engine and no door reaches it. Both are gone from the guide. The two files
   behind the second claim, `resource/translator.ts` and `resource/editing.ts`, are for item 36's step 4 to use or
   delete.
2. **The conventions are written down**: how a translated source names its bindings, which way up it draws, and what
   fills `source.glsl` and `translated`. The measurement: the guide's example compiles under
   `tests/docs-code.test.ts`.
   **Landed on 2026-12-17.** `docs/GUIDE-backends.md` has the two commands, an example that puts their output on a
   frame, a table of names and the line every vertex stage ends with. The example compiles. It was also drawn once, by
   hand and in no gate: the block was taken out of the guide, filled with what the guide's own commands wrote, and
   opened on an RTX 5080. With WebGPU, and with it hidden, the two pixels read were the same. **Writing the rules down
   found a defect**, a slice both stages read, which is a candidate below.
3. **The translation step is published as a command** that runs a `naga` the consumer has installed, so the package
   gains no run-time dependency. A missing `naga` is refused in a sentence that says how to get it. The measurement:
   `gate:pack` translating a source from the packed tarball and reading the two fields back.
   **Landed on 2026-12-17** as `npx @altpsyche/engine translate`, the package's first `bin`. `gate:pack` runs it out of
   the install and the door builds a WebGL 2 frame from what it wrote. Where there is no `naga`, as on a runner, the gate
   reads the refusal and prints that nothing was translated. `gates/translate.mjs` bakes the fixtures through the same
   functions, and the bake did not move a byte. **The guide names the scoped package and not the command alone**, since
   `npx altpsyche-engine` outside an install fetches whoever holds that name on npm.

### Done when

- A project with only the published package and `naga` draws one WGSL source on both backends. **Read on 2026-12-17, from
  the packed tarball and not from npm**, since nothing is released. An empty project with that and `naga` ran the
  guide's command and the guide's example on an RTX 5080: the two pixels read were the same on both backends. No gate
  repeats the drawing.

## Item 35 — a program owns every resource, so a count that changes rebuilds them all

**Opened, planned and landed on 2026-12-17, all six steps, on Siva's go.** What follows is the plan as written, with
each step's reading beside it.

A cached program holds its pipelines and also every buffer and texture its graph names, and its key includes the
passes. A scene that grew from 1 object to 20, one a frame, made 60 buffers and 41 shader modules on the recording
double for 1 pipeline. Up to 16 of those programs stay alive. A texture's bytes are still written into the key as text, which item 18 stopped for buffers and geometry. And
whatever a program was keeping between frames starts again when any of the key changes.

**It is the largest item here and nothing above waits on it.** Item 26 reads its count from the feed so that it does
not add to this.

### The reading the plan is written on, taken 2026-12-17

Twenty frames each, on WebGPU's recording double, of a scene with one pipeline, one geometry, one buffer of objects and
one of cameras. Both stages are in one document.

| twenty frames in which | programs | buffers | shader modules | bind groups | pipelines |
| --- | --- | --- | --- | --- | --- |
| the objects move and nothing else | 1 | 4 | 2 | 1 | 1 |
| the number drawn changes and no buffer does | 20 | 80 | 21 | 20 | 1 |
| an object is added, 1 to 20 | 20 | 80 | 21 | 20 | 1 |

**The second row is the finding.** The opening above blames the buffer that grew, and a count alone costs the same,
because `draws` is in the key. So the count is the first thing to take out and the buffer's length the second. The
modules are a third cause: they are compiled before the pipeline cache is asked, so a pipeline already held still pays
for its text. A 1024 by 1024 `rgba8unorm` texture writes a key of 6,520,973 characters, and making it took 189 ms at the
middle of seven.

### What is structure and what is fed

| fact of a frame | today | planned |
| --- | --- | --- |
| pipelines, shader text, bindings, formats, which passes run and in what order | key | key |
| `swap`, `repeat`, `present`, a texture's size | key | key |
| contents of geometry and buffers | fed | fed |
| contents of a texture a frame only samples | key | fed, step 2 |
| contents of a texture that trades places or that a pass writes | key | key |
| `vertices`, `instances`, `range` and `perDraw` of a draw | key | fed, step 4 |
| how many draws a pass has | key | key |
| length of a buffer that is filled from `data` | key | fed, step 5 |
| length of a buffer the card writes | key | key |

**The rule**: what a caller hands over every frame is fed, and what a pipeline, a layout or a target is made from is
structure. A buffer the card writes stays in the key because making it longer throws away what it holds. For the same
reason a texture a pass goes on to change keeps its contents there: they are where the program starts, and new ones
written over it halfway would land on whichever half of a pair the turn had reached. **Step 2 found this**, and the plan
had said the contents of every texture are fed.

**No resource is shared between two programs.** Steps 2 to 5 make one program serve the frames that make twenty today,
so there is nothing left to share that a caller moves every frame. A store of resources keyed apart from programs
would have to say who frees one, and what a pair's turn means to two owners. **To reverse**, key each resource by its
own description and count its users. **What would change the answer**: two different graphs drawn every frame that each
hold a large texture with the same contents.

### Steps

1. **Plan it.** **Landed on 2026-12-17**: the two tables above and the steps below.
2. **A texture's bytes leave the key**, as item 18 did for the rest, and a changed texture is uploaded into the one the
   program holds, with its ladder made again. It stands alone. The measurement: the key's length and the time to make it
   for a 1024 by 1024 texture, against 6,520,973 characters and 189 ms, and a changed texture drawn right on both backends by
   `node gates/agree.mjs`. **Landed on 2026-12-17.** On a texture of other bytes than step 1's, the key went from 6,519,515
   characters to 141 and the time to make it from 91.5 ms to 0.01, each the middle of seven on one machine. `agree.mjs`
   reads 78 of 78 over 39 frames, two of them new: a texture handed other contents twice, and a ladder.
3. **A shader module is made where a pipeline is, and not where one is already held.** It stands alone. A module the
   compiler refused is still reported to every frame that names it, which item 38 fixed for pipelines and this must not
   undo. The measurement: modules in the third row, 21 before and 2 after, and the tests of refusals unchanged.
   **Landed on 2026-12-17**, 21 to 2 in the second row and the third. What the compiler said is kept with the pipeline, so
   two frames built before either is refused are both told the line. A module no pipeline names is no longer compiled.
4. **A draw's numbers are fed.** A program takes them from the frame it is drawn with. WebGPU records its bundle again
   when one moved and WebGL 2 reads them as it draws. `validate` holds a range to its geometry and an offset to its
   buffer, and runs once for each program now, so those rules have to run when a number moves or a bad one reaches the
   card. The measurement: the second row, 20 programs before and 1 after, 80 buffers before and 4 after, with the first
   row unchanged, and a range past the end still refused by name on a program already built. **Landed on 2026-12-17**:
   20 programs to 1 and 80 buffers to 4, the first row's 260 calls unchanged, and the bundle recorded twenty times as
   before. A surface goes back to the graph before one the card refuses late, and it told them apart by the key, so it
   compares the numbers as well now. A moved number is watched as a new program's is.
5. **A buffer filled from `data` may change length.** It is made again at the new length, with the bind groups that name
   it and nothing else. It is bound at the length of its contents, so `arrayLength` in the shader answers for what was
   handed over. Whether it is made with room to spare is settled in the step by counting. The measurement: the third row,
   20 programs before and 1 after, and a scene that shrinks drawn right by `node gates/agree.mjs`. **Landed on
   2026-12-17**: 20 programs to 1, 80 buffers to 23 and 485 calls to 431, whether the scene grows or shrinks, with the first
   two rows as step 4 left them. `agree.mjs` reads 84 of 84 over 42 frames, two of them geometry that grows and shrinks,
   and `surface.mjs` 43 of 43, one of them a list at four lengths whose shader says each length back. A buffer is made
   with no room to spare: room saves no bind group, and the call it saves was not shown to cost anything.
   Two geometries ordered by one resource of indices had a buffer of it each on WebGL 2, and only the last was written
   again. They share one now.
6. **What starts again is written down.** A pair's contents, a buffer the card wrote and a texture nothing clears are
   kept by a program, so they start again when the key changes. After step 5 that is an edit to a shader, a pass or a
   target's size, and no longer a count. The guide to the frame graph says so. The measurement: a test that changes each
   fact in the second table once and asserts which of them keep a pair's count. **Landed on 2026-12-17.** 18 tests in
   `tests/fed-frames.test.ts`, eight facts that keep it and ten that do not, on both recording doubles, where what is
   counted is how often the pair is made. `node gates/surface.mjs` reads the count itself on WebGPU, 44 of 44: after four
   frames, 5 and 6 through two other counts of corners and 1 at an edited shader.

Steps 2 and 3 may go in either order. Step 5 needs step 4, since a buffer that grows comes with a count that does.
Steps 2, 4 and 5 change `gpu/` on both backends, so the batch owes one `gate:browser` and a card reading before a tag.

### Done when

- Twenty frames that add an object each make one program on both recording doubles, and so do twenty that change a count.
- Twenty frames in which nothing but contents moves make the calls they make today.
- No byte of a resource is in a program's key, but for the texture contents a pass goes on to change.
- Every refusal a frame gets when its program is built, it gets when it is drawn with a program already held.

**All four hold, and where each is held**: the first two in `tests/fed-frames.test.ts`, with the second counted at 260
calls before the item and after it. The third in `pipeline/cache.ts`, where the contents of a buffer were already left
out and a texture's go with `fedTextures`. The fourth because a moved number or length runs the plan again, which is
where `validate` is, and the tests refuse a range, a slice and a shorter buffer on a program already drawn with.

**The batch was read once over all of it.** `gate:browser` 5 of 5 on the software renderer. `gate:card` had no failure
on an RTX 5080, `agree.mjs` 84 of 84 there, and its row is in [DEVICES.md](DEVICES.md). **What neither can say**: what
the item saves in time. Every count of calls is off a recording double.

## Item 36 — each backend is one function, and the code the two share is written twice

**Opened and landed on 2026-12-17, all five steps.** `program()` in `gpu/webgpu.ts` was about 900 lines and in
`gpu/webgl2.ts` about 1,350, each one closure. Outside them, `host/probe.ts` repeats both backends' device reports,
and what each buffer is for is worked out once in each backend, which is how `timed` came to throw in one of them.
`submit/frame-resources.ts`, `submit/transient-pool.ts` and `planFromDescription` are used by tests alone, while
`docs/ARCHITECTURE.md` describes them as built. And WebGL 2 asks the driver for a sampler's location by name for every
texture of every pass of every frame, where the same file keeps the other locations it asks for.

**It moves code and changes no picture**, so it goes after the items above have added the tests that would see a
mistake.

### Steps

1. **The device report has one home, and so does what each buffer is for.** The measurement: node tests unchanged, and
   the search that shows one copy of each.
   **Landed on 2026-12-17.** `gpu/report.ts` and `graph/purposes.ts`. **Each was in more places than written**:
   `openRenderer` had a third loop over a context's ceilings, and `graph/limits.ts` and the rule for a traded pair each
   worked out a buffer's use again. All of them ask the new files now. Over the corpus, the agreement frames, the
   counters and the two simulations, drawn on both recording doubles with a resize between, the 11,575 calls are the
   same before and after. The suite reads 1,488 where it read 1,482, the six being new. `npm run device-report` on
   `nvidia / blackwell` reads the same before and after, which is the one thing that calls `probe()`. No browser gate
   was run.
2. **`program()` is split by what it does**: resources, pipelines, passes and drawing, in each backend. One commit a
   backend. The measurement: the recording contract unchanged, call for call, and the longest function before and
   after.
   **The WebGPU half landed on 2026-12-17.** `gpu/webgpu.ts` keeps the backend, and `webgpu-program.ts`,
   `webgpu-resources.ts`, `webgpu-pipelines.ts`, `webgpu-passes.ts` and `webgpu-ladder.ts` hold what a program is. The
   longest function was `createWebGPUBackend` at 1,233 lines, with `program` inside it at 910. It is 258 now, and the
   next is `buildPipelines` at 251, which moved whole. The 4,244 calls recorded on the double are the same before and
   after, and `node gates/trace-contract.mjs` is 21 of 21. The rule that keeps WebGPU out of the first download read
   one file and reads all six.
   **The WebGL 2 half landed the same day.** `gpu/webgl2.ts` keeps the backend, and `webgl2-program.ts`,
   `webgl2-resources.ts`, `webgl2-pipelines.ts` and `webgl2-passes.ts` hold what a program is, as on WebGPU.
   `webgl2-state.ts` holds what this API keeps on the context, and `webgl2-surface.ts` the picture every frame lands
   in. The longest function was `createWebGL2Backend` at 1,857 lines, with `program` inside it at 1,379. It is 119
   now, and the longest is `frameSurface` at 227. The 7,331 calls recorded on the double are the same before and
   after, and `node gates/agree.mjs` is 74 of 74.
3. **A sampler's location is asked for once, when the program is built.** The measurement: `getUniformLocation` calls on
   the recording double over ten frames, before and after, with nothing else in the recording changed.
   **It had landed before this item was opened, and the reading above was wrong when it was written.** `6e12100`,
   item 31 step 4, moved the lookup to the build when it gave each texture its own sampler. The corpus and the
   agreement frames, each drawn ten times on the recording double, asked 231 times while drawing on the tree before
   that commit and ask once now. The one left is the program an sRGB picture is shown through, which is made on the
   first draw that needs it and kept. Nothing was holding it, so `tests/texture-samplers.test.ts` does.
4. **Code only tests reach is used or deleted**, and `docs/ARCHITECTURE.md` says which. The measurement: the files
   gone, or the caller named.
   **Landed on 2026-12-17, and all of it is deleted.** `submit/frame-resources.ts`, `submit/transient-pool.ts`,
   `resource/editing.ts`, `resource/translator.ts` and `planFromDescription` are gone, with `Ref` and `Transient` in
   `graph/refs.ts`, which typed a list no frame has. Following every import from the two doors reached 60 of the 64
   files that ship, and these were the other four. It reaches all 60 that are left. `submit/` imported `toy/` for
   `planFromDescription` alone and imports it no more. `docs/ARCHITECTURE.md` said `submit/` pools and aliases a
   frame's targets, which it never did for a frame anyone drew, and says what happens now. The suite reads 1,468 where
   it read 1,489, the 21 being the tests of what went.
5. **The door is read name by name.** Names that are this repository's own build steps are deprecated through
   `deprecate.ts` before any is removed. The measurement: the count of run-time names before and after, and
   `gate:pack`.
   **Landed on 2026-12-17: two of 74 are leaving.** `readingRow` prints the layout of this repository's table of
   devices, and `ONE_PASS` was a pipeline's name from when pipelines had names, which nothing reads now. The door has
   74 names before and after, since neither is removed yet, and 72 once they are. The rest were kept because a
   consumer has a use for them: the calls that load a description's texts and bytes, the ones that read a WGSL
   source, and the ones that check a picture or a recording. `deprecate.ts` had never been in the publish build,
   so the first name to use it would have shipped an import of a file that was not there. It is in the build now.
   `gate:pack` is 17 of 17.

### Done when

- The recording contract is unchanged from before step 1, apart from the calls step 3 removes.
- No fact about a device or a buffer's purpose is stated in two files.

**Read on 2026-12-17.** The first holds: the 11,575 calls recorded before step 1 and after step 5 are the same, and
step 3 had no call to remove. The second holds by step 1's two files, which is what every caller reads. `npm test` is
1,469 over 108 files, `gate:browser` 5 of 5, and no card gate was run over the item.

## Item 37 — whether a pair should turn once an iteration — **closed 2026-12-17, not built**

**Opened on 2026-12-17, split from item 25, and decided after item 26 landed.** A simulation that takes several steps a
frame reads one resource and writes another on each step.

**Item 26 may already be enough.** A run of two steps, the first from A to B and the second from B to A, repeated half
as many times, ends where it started and needs no turn. What it costs is an even number of steps, a second pipeline
for each pass, and through `declaredFrame` a source that declares each resource's names twice and writes each pass
twice, since a binding there is found by its name.

**If it is built**, the repeat names the pairs it turns, since a pass outside the run may read the same pair and the
bindings cannot say which was meant. The turn is carried across frames, because an odd count leaves the newer half on
the other side. Bind groups are made for the turns a pipeline can see, so a frame with one turn makes the same calls
it makes today.

### Steps

1. **Write one real simulation both ways** and compare the length of its source, the pipelines made and what a reader
   has to keep in mind. The measurement: the first two as numbers, and the decision with its reason.
   **Landed on 2026-12-17, and the decision is not to build it.** The simulation is a Gray and Scott reaction in
   `fixtures/steps.ts`, and the pair taking one step a frame is the source a turn would need.

   | | as a pair that turns | as two passes, today |
   | --- | --- | --- |
   | lines of WGSL | 26 | 35 |
   | compute pipelines, and render | 1 and 1 | 3 and 1 |
   | bind groups | 4 | 4 |
   | dispatches for an odd count of n | n | n + 1 |

   **Two readings above were wrong.** The count need not be even: a second run, fed 0 or 1, steps once and copies
   back. And the arithmetic is not written twice, since a WGSL function may take the texture it reads. Only the
   bindings and a three-line entry point a direction are. In `node gates/surface.mjs`, 39 of 39 from 38, frames of 1,
   2, 0, 5, 16 and 3 steps each end on the same bits as that many frames of one step.

   **The reason**: what is saved is nine lines and two pipelines. What it costs is a turn that carries across frames
   in both backends, through what is bound, attached, stored, presented and read back, and a rule for a pass outside
   the run. What a reader has to keep in mind is less today: the answer is always in `a`. **What would change it** is
   a step of many passes, each of which is a pipeline twice, or a field whose copy is too dear. Neither was timed.
   The suite reads 1,398 where it read 1,395.
2. **Not taken, since it is not built.** If it were, the fixture repeats a count that is odd on one frame and even on the next, with a pass outside
   the run that reads the pair and presents it. The measurement: the total iterations read back after every frame.

### Done when

- The decision is written here with the comparison, and either the fixture reads right or the item is closed.

## Item 38 — a refused frame is silent the second time, and `0.9.0` is prepared

**Opened and landed on 2026-12-17, both steps, from what item 29 left open.** The renderer kept a program the card refused, so an equal frame
handed in later hits it, draws nothing and says nothing. An editor that undoes to a broken source is the case: the
error is told once and the second time the canvas is blank.

**Read off the source: the program is one of two caches that keep it.** `PipelineCache` is shared by every program and
keyed on structure, so it keeps the refused pipeline as well. Dropping the program alone would build an equal frame
around that pipeline, and what the card then refuses is the draw, which is the consequence and not the cause.

**Decided here.**

- **A redraw is the same frame object and a frame handed in is another one**, or the same one given to
  `Surface.setGraph` again once something else is showing. A renderer has no other way to tell a loop from a caller,
  and frames are already fresh objects per edit, which `heldFrameKey` relies on.
- **A refused program is let go when an equal frame asks for it**, and not when the refusal arrives. The frame being
  redrawn has to keep something to draw with, or every tick builds it again.

### Steps

1. **An equal frame handed in again is refused again, with its cause.** The measurement: node tests red before the
   change, two equal refused frames and two refusals heard, for a module that does not compile and for a layout that
   disagrees with its shader; and a surface that redraws one refused frame over many ticks, with its builds counted.
   **Landed on 2026-12-17.** Two equal refused frames gave one refusal and give two, each naming the cause, for both
   kinds. A surface redrawing one refused frame for 60 ticks builds it once. The second cache mattered as read: with
   its part of the change taken out, the second refusal of the layout is not its cause. **What it costs** is a caller
   handing over a fresh equal frame every tick, who builds and hears about one each time the last is refused.
2. **Prepare `0.9.0`**: the version, the lock and a changelog entry for items 28 to 30 and step 1, naming what a caller
   has to change. The measurement: `gate:browser` and `gate:pack`, once over the batch. `gate:card` is not run and the
   release commit says what it last read. Nothing is pushed, tagged or published.
   **Landed on 2026-12-17.** `gate:browser` 4 of 4 and `gate:pack` 17 of 17. In the pinned browser the misbound layout
   handed in three times, once as a copy and twice as one object, gave one sentence three times.

### Done when

- Two equal refused frames give two refusals naming the same cause, for both kinds.
- One refused frame redrawn every tick is built no more than once.
- The tree reads `0.9.0` in the manifest, the lock and the changelog, with both gates green over it.

## Item 39 — a surface does not say that the machine cannot draw its graph

**Opened on 2026-12-17 by Siva's call and landed the same day, all three steps.** What follows is the plan as written,
with the readings beside the steps. `openRenderer`
asks `refusal` before it opens anything. `createSurface` does not, and neither does `setGraph`. So a graph that lacks a
capability or goes past a limit is taken, and the build or the driver refuses it at the first draw or later, in words
that may not name what is missing. Read off `host/surface.ts` and not run.

**The reason stands on the package's own merits**: the same graph on the same machine gets a sentence from one way in
and a driver's error from the other.

**What makes it more than one line.**

- `createSurface` answers `Surface | null`, and null means the canvas gave no context. A second meaning would leave a
  caller unable to tell them apart.
- `setGraph` already answers `string | null`, so a refusal has a place there.
- A card that comes back may not have what the lost one had, and the surface makes a new renderer for it.

**Proposed, and Siva's to settle in step 1**: `createSurface` hands the sentence to `onRefused`, or to `onError` where
there is none, and still answers a surface. It draws nothing until `setGraph` gives it a graph the machine can draw.
That keeps one meaning for null, and it is how a late refusal arrives today. The other way is to answer
`{ refusal }` as `openRenderer` does, which changes the type every caller reads.

### Steps

1. **Settle what `createSurface` answers**, and measure today first. No code lands. The measurement: what a caller
   hears now, on each backend, for a graph past a limit and for one missing a capability.
   **Settled on 2026-12-17, Siva's call: the proposal above, `onRefused` or `onError` and a surface that draws nothing.**
   Read in Chromium on the software renderer, the same from `createSurface` and `setGraph` but for where the third is heard:

   | graph | `openRenderer` | a surface |
   | --- | --- | --- |
   | past a limit on WebGPU, nine storage buffers | refused by name | `onRefused` a moment later, in the driver's words |
   | past a limit on WebGL 2, a texture 1,048,576 wide | refused by name | nothing at all |
   | `requires` timestamps on a WebGPU device without them | refused by name | nothing at all |
   | a compute stage on WebGL 2 | refused by name | the backend's own sentence at the draw, naming one need of two |
2. **`setGraph` asks `refusal`** and answers with its sentence, leaving the graph that was drawing in place. What the
   device has is read off `renderer.report()`, so no second list of limits is written. The measurement: node tests on
   both backends, with the refused graph never built. **Landed on 2026-12-17.** What the machine has is read once for each
   renderer and not at each graph, since a WebGL 2 context answers one ceiling at a time.
3. **`createSurface` asks too**, as step 1 settled, and so does a surface whose card came back. The measurement: node
   tests, and a check in `node gates/surface.mjs` of a refused first graph followed by one that draws. **Landed on
   2026-12-17** in step 2's commit, since both are one question asked of one held answer. 20 tests in
   `tests/surface-refusal.test.ts`, and `surface.mjs` 46 of 46 from 44. The caller is told once the surface is in hand, so
   a handler can give it another graph. `read` and `readBuffer` reject with the sentence, because null there means a card
   that has gone. A card that comes back with less goes back to the last graph it can draw, as a late refusal does.

### Done when

- A graph past a limit gives the same sentence from `openRenderer`, `createSurface` and `setGraph`.
- A refused graph makes nothing on the card, and the one before it goes on drawing.
- What null means from `createSurface` is in its type's comment and held by a test.

**All three hold.** The first two over the four rows of step 1, in `tests/surface-refusal.test.ts`, and the four were read
again in Chromium: each gives one sentence from all three. **What is not covered**: a graph in a language the backend does
not speak is refused by the draw in the backend's words, because `refusal` is not what answers for a language.

## Item 40 — four measured defects that block the next release

**Opened on 2026-12-17 by Siva's call, to be worked after item 39 and before any tag, and landed the same day.** The first came from the site
that draws with this package, and the other three were filed here the same day. Each is a frame that is drawn wrong or
not at all, so each is a defect on this package's own account.

1. **A translator that numbers its names gets no uniforms on WebGL 2.** Slang numbers every name, so `u_time` is
   `u_time_0` in its GLSL. Item 31 step 4 stopped dropping the number, because it wrote `u_light_2` over `u_light`, and
   said a translator like that would have to say so. Nothing let it. **Measured on 2026-12-17 with the site's
   `base-slang` against `c8da5e7`**: 0 of 6 preview frames agree with WebGPU, where `0.9.0` reads 6 of 6. A frame gets a
   field that says its names are numbered, and the number is dropped only there. The measurement: a frame Slang
   compiled, holding `u_light` and `u_light_2`, in `node gates/agree.mjs`, red first. **Landed as `numberedNames`**: 0, 0, 0
   for 64, 255, 0 before and right after. The site's own `base-slang` at six times is 0 off WebGPU at worst with the
   field and 253 without. That was read off its built files here, and the site's preview gate was not run: the site
   has to set the field first.
2. **`frameOf` drops `requires`**, so a description that names `depth-clamp` is filled into a graph `refusal` takes. The
   measurement: a test that fills one and reads it back, red first. **Landed**, in `tests/frame-filling.test.ts`.
3. **An odd count of `uint16` indices throws on WebGPU**, because a write to a buffer is whole words there. The
   measurement: a frame with nine of them in `node gates/agree.mjs`, red first. **Landed**: the last word is filled with
   zeros on its way to the card, and the count is as it was.
4. **A per-draw slice both stages read draws black on WebGL 2**, because only one of the two blocks naga writes is
   bound. The measurement: a frame of it in `node gates/agree.mjs`, red first. **Landed**: the context raised 0x502 over
   black before.

### Done when

- Each of the four has a case that was red before its fix and is green after, and the last reading is of all of them.
- `u_light` and `u_light_2` are fed apart, whether or not the frame's names are numbered.
- `gate:browser` and `gate:card` are read over the batch.

**All three hold.** `agree.mjs` reads 88 of 88 over 44 frames, on the software renderer and on an RTX 5080.

## What is still to be settled, and it does not block item 1

### The bound the layer above the renderer is built to — **this is the next work, chosen by Siva on 2026-09-12**

**Siva named this as what the next session takes**, after item 20 closed and left the queue empty.
It is a planning session and no code is touched: the `Done when` below is a written bound with what
it admits and what it refuses, and a worked example of each.

**The renderer had one and it is why that work went well.** The WebGPU core specification was the
bound, every capability landed with a fixture of its own, and nothing was built because a lesson
wanted it. There is no specification for the layer above, so the same question needs a different
answer: what decides whether a scene system, an input abstraction, an asset path or an animation
model belongs in this package.

**Three candidate bounds, and the third is chosen — Siva, 2026-09-12.**

- **What a reader doing graphics in a browser cannot reasonably write themselves.** A frame graph
  qualifies. A key handler does not.
- **What the comparable packages expose**, treated as a survey rather than a target, since matching
  a feature list is not a design.
- **What the diagnostics can still say something true about.** This package's distinguishing claim
  is that a frame can be described, costed and refused before a driver sees it. A capability that
  cannot be described that way weakens the claim rather than extending it.

**Done when** the bound is written down, with what it admits and what it refuses, and with a
worked example of each.

### Chosen on 2026-09-12: the diagnostics bound, and why the other two are not bounds

**The bound is the third candidate, alone.** A capability belongs in the layer above the renderer
only where it reduces to a `FrameGraph` that `graph/cost.ts` can cost and `graph/refusal.ts` can
refuse before a driver is reached. The other two candidates are kept, demoted to tie-breakers on
*when* an admitted capability is built rather than on whether it belongs.

**The ground is checkability and not preference.** The renderer's bound worked because it was
external and a reader who did not make the change could check a capability against it: the WebGPU
core specification either names a thing or does not. Measured against that, the first candidate —
what a reader cannot reasonably write themselves — is unfalsifiable, since it varies by reader and
every argument for it and against it is an opinion. The second — what comparable packages expose —
is checkable but the section above already disowns it as a target, and a bound nobody is allowed to
meet is not deciding anything. The third is mechanical: either a capability comes out the other side
as a graph the cost and refusal functions can read, or it does not.

**It discriminates, which is the test of a bound.** Applied to the five candidates below in the
reading that chose it, it gave five different answers rather than one — `sceneView` passes because it
emits a graph, input fails because a key handler produces nothing to cost and nothing to refuse,
assets split down the middle with residency admitted and fetch refused, animation passes only as pure
functions over time and fails as a clock, and lights pass as scene data folded into uniforms. **A
bound that admits everything is a slogan.** Step 2 below is where those five are ruled properly and
the reading above is either confirmed or corrected.

**What would reverse it.** A capability that is plainly this package's work and plainly cannot be
described as a graph would say the bound is drawn too tight. Nothing in the table below is that
today, and the honest thing to do if one arrives is to widen the bound in writing rather than to
admit the capability past it.

### The reading this plan is written on, taken 2026-09-12

**One line of the section above has moved.** It asks what decides whether "a scene system" belongs
here as though the question were open, and a scene tier is already published: `scene/scene.ts`,
`scene/draw-list.ts`, `scene/material.ts` and `scene/scene-view.ts`, re-exported at `index.ts:266`
through `index.ts:310` and shipped in `v0.5.0`. **So the bound is not written on a blank page.** It
has to admit what the door already carries or it declares a published surface out of bounds, which is
why step 1 tests it against every tier on the door before anything is ruled by it.

**The candidate is not what is built.** The table below offers "a scene system" as nodes with
lifetimes above the submission path; what exists in `scene/` is a flat list of entities and pure
functions over it, holding no device resource and reaching no driver. The two are different things
and the bound separates them, which is a point in the bound's favour rather than a wrinkle in it.

### Steps

1. **The bound is written where a contributor reads it.** The rule goes into `CONTRIBUTING.md`'s
   "Design rules that are not negotiable", which already holds the four, with a worked example of
   what it admits and a worked example of what it refuses. `CLAUDE.md`'s standing refusals gain one
   line pointing at it, so every session loads the bound without `CLAUDE.md` growing by a screen.
   **In the same commit the bound is tested against every tier already on the door** — `graph/`,
   `toy/`, `declare/`, `scene/` and `host/` — because a bound that refuses a published surface is
   wrong and is rewritten here rather than after something has been ruled by it. **The commit quotes
   how many of the five tiers the bound admits and names any it does not**, and it says that
   `npm test`, `npm run type-check` and `npm run gate:pack` are all blind to a prose change, which
   they are.

2. **The five candidates are ruled.** Each row of the candidates table gains admitted or refused and
   the one sentence that decides it, and the headnote "none may be started before the bound above
   exists" is replaced by the ruling, since the bound will exist. **The commit quotes the count** —
   how many of the five the bound refuses outright, how many it admits, and how many it splits — and
   says whether that matches the five-answer reading recorded above or corrects it.

### Landed on 2026-09-12, step 1: the bound admits all five tiers, and it took a third clause to do it

**The bound is written** in `CONTRIBUTING.md` under "Design rules that are not negotiable", with the
worked admit (`sceneView`, which ends at a `FrameGraph` and so is costable and refusable for free)
and the worked refuse (a per-frame pointer, key and touch reading, which produces no graph, so `cost`
has nothing to price and `refusal` has nothing to name). `CLAUDE.md`'s standing refusals point at it
in one line, which is the whole of what that file gains.

**Five tiers were tested against it and it admits five**, which is the count this step owed. It does
not admit them for one reason, and finding that out is what the step was for: **`toy/`, `declare/`
and `scene/` are producers** — `frameOf`, `declaredFrame` and `sceneView(...).graph(world, views)`
each return a `FrameGraph` — **`graph/` and `scene/maths.ts` are the vocabulary** a graph is written
out of, and **`host/` is the edge**, which carries a graph to a device and reads what the device is.

**The bound as the plan drafted it would have refused `host/`, and that is the defect this step
found.** `createSurface` and `openRenderer` produce no graph: they are a loop, a clock, a canvas and
a resize. Read literally, a one-clause bound declares a published surface out of bounds, which is
exactly the failure step 1 existed to catch. **The fix is the three roles**, written into the rule
rather than left for a reader to infer: a new capability is admitted as a producer, the vocabulary
grows when a producer needs a word, and **the edge is occupied**. That last clause also answers an
argument that was going to be made — that an input abstraction is an edge like `createSurface` and so
is admitted by precedent. It is not, because `createSurface` carries a graph and an input reading
carries nothing. `probe` stays admitted on its own ground: the `DeviceCapabilities` it produces is
`refusal`'s other argument, so it is inside the diagnostic rather than beside it.

**What the gates could not see: all of it.** `npm test` reads 989 passed across 84 files and
`npm run type-check` is clean, before and after, and neither reads a sentence. `gate:pack` was not
run because no export surface, `package.json` or `index.ts` line is touched. There is no fixture a
prose rule can carry, and the count above — five tiers tested, five admitted, in three roles — is the
only measurement this step has.

### Done when

- `CONTRIBUTING.md` carries the bound under its non-negotiable rules, with **what it admits, what it
  refuses, and a worked example of each**, which is the original `Done when` above and is checkable
  by reading it.
- **Every tier on the door is named admitted by the bound, or the exception is named with its
  reason.** A reader can check this by taking the five folder names from
  `docs/ARCHITECTURE.md`'s layer table and finding each one answered.
- **Each of the five candidates carries a ruling and the sentence that decides it**, so the first
  candidate to be picked up is admitted by a written rule rather than by arriving first.
- `CLAUDE.md`'s standing refusals point at the bound in one line.

### Done when, verified on 2026-09-12 — the bound exists and the queue is empty again

**Line by line, with the number or the file that satisfies each.**

- *The bound is written down, with what it admits and what it refuses, and a worked example of each* —
  `CONTRIBUTING.md`, under "Design rules that are not negotiable", as the fifth rule. The worked admit
  is `sceneView`, which ends at `sceneView(arena, options).graph(world, views)`; the worked refuse is a
  per-frame pointer, key and touch reading, which produces no graph. **This is the original `Done
  when` of the section above and it is met.**
- *Every tier on the door is named admitted, or the exception is named with its reason* — **five
  tested, five admitted, in three roles**: `toy/`, `declare/` and `scene/` as producers, `graph/` and
  `scene/maths.ts` as the vocabulary, `host/` as the edge. No exception was needed, but only because
  step 1 found that a one-clause bound would have refused `host/` and added the third clause.
- *Each of the five candidates carries a ruling and the sentence that decides it* — the table under
  "Candidates" carries a `ruled` column and five paragraphs beneath it. **One refused, two split, one
  admitted on a condition, one admitted.**
- *`CLAUDE.md`'s standing refusals point at the bound in one line* — they do, in five lines of wrapped
  text carrying one sentence and the pointer.

**What this unblocks and what it does not.** The headnote that said no candidate may be started
before the bound exists is replaced by the ruling, so a candidate may now be picked up — but **being
admitted is not being planned.** Each still needs an item written the way this file's last section
says an item is written, and two of the five are admitted only in half. **The one thing that is
settled is that the first candidate to be picked up will be admitted by a written rule rather than by
arriving first**, which is what the section above said the bound was for.

**With this the queue is empty a second time.** Item 20 emptied it on 2026-09-12 and the bound was
what Siva named next; the bound is now written. **What comes next is Siva's call**, and the honest
statement of the position is that this file holds five ruled candidates, four standing ideas under
"Four candidates left on 2026-09-10", and no item.

**What no gate can say about this item.** Nothing here executes. `npm test` and `npm run type-check`
are green before and after and neither reads a sentence, `gate:pack` reads the export surface which
this does not touch, and there is no fixture a prose rule can carry. **The only measurement either
commit can honestly quote is a count** — tiers tested, candidates ruled — and the commit says that
the count is the whole of it.


**Why it blocks every candidate.** Every candidate below is new capability in that layer, and
without a bound the first one that arrives sets the precedent by accident. It does not block item 1,
which is an authoring path for the frame graph rather than a candidate, and which passes all three
of the candidate bounds as they stand.

### Does the library choose the backend, or does the caller? — **answered on 2026-09-11 by item 9**

**The answer is that the library chooses, and the caller owns the device.** It is written in
`gpu/select.ts`'s header with its reversal and its trigger, and item 9 above records how it was
reached and what fell out of it. This section is kept as the reading that raised the question.

**This stopped being a question that could wait on 2026-09-11**, when reading 2 of the campaign above
found a second consequence of the same ambiguity — a backend `selectBackend` answers for a frame the
caller does not have — and item 12 was written needing the answer before it could name its own steps.
**So it is item 9 now**, with the reasoning below kept where it was written rather than moved, because
it is what item 9 has to answer. The paragraph beginning "Two published documents" is the reading;
item 9 is the work.

**Two published documents give opposite answers and the audit of 2026-09-10 could not decide which
one the package means.** `docs/GUIDE-backends.md:3-4` opens "This package draws through **WebGPU**
where a browser returns an adapter and **WebGL 2** where it does not. You never name a backend."
`README.md:110-112` says "**A renderer uses WebGL 2 unless you give it a WebGPU device.** You call
`requestWebGPUDevice()` and pass `{ backend: 'webgpu', device }`." The README describes what
`createFrameRenderer` does. `gpu/select.ts` opens on the guide's side, saying which backend draws is
"answered inside the library rather than by the caller naming one".

**This is finding A above, seen from the documents rather than from the code**, and it is filed here
as a question because the answer decides what finding A is. If the library chooses, finding A is a
defect and the guide is right. If the caller chooses, finding A is not a defect and the guide and
`gpu/select.ts`'s header are both wrong. Correcting the guide to match the code would settle it by
default, which is why the correction is not in item 7.

**Done when** one answer is written in `gpu/select.ts` at the point of the decision, and the two
documents say the same thing as each other and as the code.

### Finding D's reading is half right, and the half that is wrong changes what it costs

**Re-taken on 2026-09-10.** Finding D says "`FrameGraph`, `PassSpec` and `DrawSpec` name neither a
scissor nor a viewport" and then that "The word appears nowhere in this tree outside this file". The
first half holds for both words at the graph level. The second holds for `scissor` — zero
occurrences anywhere outside this file — and **fails for `viewport`**, which the WebGL 2 path sets
per pass at `gates/card.mjs:201` and which `tests/renderer-webgl2.test.ts:540` and
`tests/submit-executor.test.ts:98` both assert against the frame size, with the double recording it
at `tests/support/fake-gl.ts:314`.

**Why it matters rather than being a wording nit.** A viewport exists on the draw path and is derived
from the frame's size; a scissor does not exist at all. So the 3.1.0 row's "a rectangle is a scissor"
needs one capability built and not two, and finding D's own question — whether 3.1.0 is one item or
two — is answered by that difference.

**Done when** finding D names `scissor` alone, and says a viewport is set from the frame size on the
draw path but declared nowhere in a graph. **Done on 2026-09-11 by item 16's step 1**, which rewrote
finding D's text above, corrected the 3.1.0 row in the dependants table, and re-read the consumer's
own ladder — which names item 2's counting stencil and no scissor at all.

**Two line numbers in the paragraph above had drifted and are corrected with it**: the assertions are
at `tests/renderer-webgl2.test.ts:618`, not 540, and the double records at
`tests/support/fake-gl.ts:362`, not 314. `tests/submit-executor.test.ts:98` is unchanged. The
`gates/card.mjs:201` citation was not re-checked, because that file is only read on a machine with a
card.

### Settled on 2026-09-10: `gate:pack` now reads the declared types, and the claim that prompted it was wrong

**This was a question here and it is answered, so it is recorded rather than left open.** The
question was whether `gate:pack` should read the `types` half of a declared entry, since nothing did:
it asked plain node, `tsx` and a bundler, none of which reads declarations the way a consumer's
compiler resolves them. Two checks landed, and the interesting part is what the first one taught.

**A `types` path pointing at nothing does not fail a compile, which is what this entry claimed it
would.** TypeScript falls back to the `default` condition and picks up the `.d.ts` beside the `.js`,
and `tsc` emits one beside every file — so the fallback always succeeds in this package and no
amount of compiling sees the typo. Verified by pointing the maths door's `types` at a
declaration file name that is not there, and watching the new probe stay green; it reddens only once
the sibling declaration is deleted too, as TS7016. **So the gap was narrower than this entry said**, and a wrong
`types` key here is harmless to a consumer.

What each check is therefore worth: the compile probe catches declarations that are absent or do not
compile, which is a build that stopped emitting them or a `files` list that stopped shipping them.
The path check — every condition of every declared entry asserted to be a file the install carries —
catches the manifest typo the compiler forgives, and it is the half that fails by name. Both are
generated from the installed manifest, so a door added to `exports` is read without a line being
added.

**What is left of the question.** Only `nodenext` is read, not `node16` or `bundler`. Those differ in
ways that have bitten this package before — 0.2.0's headline fix was a `dist` only a bundler could
load — and nothing yet reads a declared entry under the looser two. That is a smaller question than
the one this section opened with and it is left standing as a candidate below rather than as an open
question here.

### When item 2 grows the counting modes, does the stencil table become data or stay two tables?

**The audit found `StencilMode`'s meaning written once per backend.** `gpu/webgpu.ts:130-139` holds
`STENCIL_MODES`, a `Record<StencilMode, …>` of `GPUStencilFaceState` plus a write mask;
`gpu/webgl2.ts:294-297` holds `STENCIL_GL`, the same two modes in the card's own fields. Each
carries a comment saying the other agrees with it, and `gpu/webgl2.ts:285-286` claims to use "the
same `STENCIL_BITS` the WebGPU backend uses" while in fact writing `0xff` itself at `:293`, `:295`,
`:1340`, `:1346` and `:1369` against `STENCIL_BITS = 0xff` at `gpu/webgpu.ts:124`.

**Two tables for two APIs is defensible** — a `GPUStencilFaceState` and a `stencilOp` triple are not
the same values — **and a mask width shared by assertion is not.** Item 2 doubles the rows of both
tables, so the question is worth settling before it runs rather than after: does the mode's *meaning*
(what compares, what writes, what each face does) move into `graph/` as data that each backend
translates, or do the two tables stay and gain a gate that holds them to one another?

**Done when** item 2's step 1 names which, with the reason at the point of the decision, and the
reference width has one home.

### Answered on 2026-09-11 by item 2's step 1: the meaning is data in `graph/`

**One table, `STENCIL_STATES` in `graph/types.ts`**, carrying each mode's two face states, its
reference and its masks in the fields `GPUDepthStencilState` names. The WebGPU backend spends them as
they stand and the WebGL 2 backend translates each name to the card's own enum, which is the direction
every other name in that file already travels — `depth.compare` is a `GPUCompareFunction` and
`depth.format` a `GPUTextureFormat`, so the neutral vocabulary here *is* the specification's.

**Why not two tables and a gate.** Two tables was the defensible reading while a mode's meaning was
only a comparison and an operation. The counting pair ends it on two counts. The reference is now part
of what a mode *means* — `nonzero` compares against zero and `inside` against every bit — so a number
shared by assertion cannot hold; and the two faces differ, which doubles what each table would have to
keep in step. A gate holding two tables to one another proves only what it thought to check, and one
table cannot disagree with itself.

**The reading was worse than the question said.** It named the width; the tree had the reference
declared three times with two values and the two backends disagreeing about it unseen. The landed
entry above carries that. **To reverse it**, move each mode's row back into the backend that spends it
and give the reference a gate. **What would change the answer** is a third backend whose stencil stage
is not shaped like this pair's, at which point the neutral row is a translation layer rather than the
thing itself.

---

## Candidates, which are ideas and not items

**The bound above exists now, and every row below is ruled by it — 2026-09-12.** None of these is
planned and the ruling does not plan one: it says which of them a written rule already admits, so
that the first candidate picked up is admitted by the rule rather than by arriving first. **One is
refused outright, two are refused in one half and admitted in the other, one is admitted on a
condition, and one is admitted.** The deciding sentence for each is under the table.

| candidate | ruled | what it would be | what makes it doubtful |
| --- | --- | --- | --- |
| input | **refused** | a device-agnostic reading of pointer, key and touch state per frame | the smallest thing here and the least in need of a library |
| assets | **split** | fetching, decoding and residency for images, geometry and text | the `gltf-cube` example parses a document itself in 458 lines on purpose, and its header says a `gltf()` door would be the wrong decision |
| animation | **split** | a clock, curves, and a way to drive scene values from them | needs a scene model settled first |
| a scene system | **admitted on a condition** | nodes with lifetimes, above the submission path in `scene/` | this is where an abstraction usually starts assuming one backend, which the whole stack is built not to do |
| lights | **admitted** | a light as scene data rather than as uniforms a caller packs | a shadow pass is caller-side today and the `orbit-shadow` example is 464 lines showing it |

**Input is refused, and not for being small.** It produces no frame graph, so `cost` has nothing to
price and `refusal` has nothing to name — a page installing it would hold the one part of this
package about which the package can say nothing true. **The argument that it is an edge like
`createSurface` and so is admitted by precedent is answered in the rule itself**: `createSurface`
carries a graph to a device and an input reading carries nothing, and the edge is occupied.

**Assets split, and the admitted half is already built.** A resource a graph names is describable and
costable, and that half is `resource/`'s `Arena`, which is below this bound rather than above it.
Fetching and decoding produce bytes and not a graph, so a `gltf()` door stays refused — which is what
`examples/gltf-cube`'s header says in its own words and for its own reason, and the two agree.

**Animation splits on the clock.** Curves are pure functions over time producing values a graph's
uniforms carry, so they are admitted the way `scene/maths.ts` is admitted, as vocabulary a producer
is written in. A clock is not: it owns a `requestAnimationFrame` and a pause, which `host/surface.ts`
already owns, and the edge is occupied. **So the doubt recorded in the row is answered too** — curves
need no scene model settled first, because a curve produces a number and the producer decides what
the number is for.

**A scene system is admitted only on the condition that its nodes resolve to a graph before a device
is reached**, which is precisely what `scene/` already does and why it is on the door. **Nodes
holding device resources are refused**, and this is the sharpest edge of the bound: a node that owns
a texture means `cost` can no longer price the frame from the graph alone, so the retained model
would take the diagnostics down with it. The row's own doubt — that an abstraction here starts
assuming one backend — is the same failure seen from the other side.

**Lights are admitted.** A light that folds into a graph's uniforms is a graph at the end of it, and
a shadow pass is a `PassSpec`, which `cost` already prices and `refusal` already reads. The row's
doubt is a note about how much of `examples/orbit-shadow`'s 464 lines would move, which is a question
about when to build it and not about whether it belongs — and **that is the job the two losing
candidate bounds were kept for.**

**How this ruling compares to the reading that chose the bound.** That reading predicted five
different answers and got them, four of the five unchanged: input refused, assets split, animation
split on the clock, lights admitted. **The fifth is corrected.** The reading tested `sceneView`,
which is built and on the door, where the row is a retained node graph that is not — so the candidate
is admitted on a condition rather than admitted, and the condition is the whole of the difference
between the two things. That the entry's own reading step flagged this distinction before the bound
was written is why the correction is one word here rather than a rewrite.

**One standing obligation rather than a candidate.** Whatever the layer gains, a consumer that
draws one fullscreen shader must not download it. `chunk-split` in the consuming repository counts
that from the outside, and the two backends already load by dynamic import for the same reason.

### Four candidates left on 2026-09-10, each an idea and none an item

**A declared entry read under the looser two resolution modes.** `gate:pack` now type-checks every
declared door under `moduleResolution: nodenext`, which is the strict reading of `exports`. Nothing
reads them under `node16` or `bundler`. **What makes it doubtful** is that the looser modes forgive
what the strict one refuses, so a door passing `nodenext` almost certainly passes both — the failure
would have to be a condition only the looser resolvers consult, which this manifest does not use. It
is written down because 0.2.0's headline fix was a `dist` only a bundler could load, so this package
has been wrong about resolution before, and because the cost is one more `tsc` invocation over a
fixture that already exists.


**The layer table held to the walk that already exists.** `docs/ARCHITECTURE.md`'s "may import"
column is prose and item 7 corrects it once. `tests/import-graph.test.ts` already walks every import
edge in the tree for four other rules, so the column could be an assertion instead of a sentence:
each layer's permitted set written down once, and the walk failing on an edge outside it. **What makes
it doubtful** is that the four rules that test holds are each a design promise with a stated reason,
and a table of every edge is closer to a snapshot of the tree — it would go red for a refactor that
broke nothing, which is the kind of gate that gets deleted.

**The tree cites four documents that were deleted at 0.3.0.** Twenty-eight files under `graph/`,
`submit/`, `gpu/`, `host/`, `scene/`, `pipeline/`, `resource/`, `gates/`, `tests/` and
`examples/` name `RoadToPureEngine.md` by section, `JOURNAL.md`, or the old queue's item numbers.
`git show` recovers all four, and `CLAUDE.md` says as much, so a reader is not stranded. **One of
them is worse than stale, though**, and it is the reason this is written down: `graph/validate.ts:17`
says a rule landed "per ROADMAP.md item 19", and `docs/ROADMAP.md` exists again with items 1 to 18, so
that reference now points at a live document and a dead item number. **Read again on 2026-12-08**: the file now runs
to item 24, so item 19 exists and is about something else, and 13 citations at 24 or below now point at live work;
item 24 step 2 takes those, and this candidate keeps the ones above 24. `tests/import-graph.test.ts`
carries the same shape — it says `host/loop.ts` "arrives with submit(graph), item 68" while `submit`
has been on the door since 0.3.0. **What makes it doubtful** is that these are the *why* at the point
of the decision, which `CLAUDE.md` says is where a decision goes and which survives a file move; the
citation is a footnote on reasoning that is still readable without it, and a sweep of twenty-eight
files touching no behaviour is a large diff whose measurement is only that the tests still pass.

**`scene/`'s headers still describe a package that lives inside a website.** `scene/maths.ts` opens
saying the arithmetic is written here "so that every line an episode explains is a line a reader can
open, and it imports nothing from the site so that it can be lifted out into a library later". It
*is* the library now, and there is no site in this repository. `scene/draw-list.ts` and
`scene/material.ts` each cite "D88's rule that nothing shipping in the library reaches the site",
a decision recorded in another repository. **What makes it doubtful** is the same as above, with one
difference worth noting: `scene/maths.ts`'s header is the file item 3 would put behind a second door,
and a door of its own is the moment that paragraph is read by someone new — so this one may arrive as
step 4 of item 3 rather than as a candidate of its own.

### Six candidates left on 2026-12-17, each an idea and none an item

These came out of planning items 25 to 27 and the review that followed.

**A pass inside a repeat reads which iteration it is in.** It would reuse the byte offset a draw's own uniforms arrive
by, which compute dispatches do not take today. **What makes it doubtful** is that a buffer a pass inside the run
increments answers the same question with no new capability. That answer is WebGPU's alone, since WebGL 2 has no
buffer a shader can write, so a blur whose direction changes each time is the case that would argue for it.

**The time a whole repeated run took.** A pass inside a run reports its last iteration. The run's own time would need
the first iteration to write one end and the last to write the other. **What makes it doubtful** is that no card has
been asked whether it takes that.

**A pass that copies one resource to another.** It would serve a snapshot or a history buffer, and `cost` would price
the bytes moved. **What makes it doubtful** is that a compute pass copies a buffer today, and no caller has shown that
to be too slow.

**A density that can be changed while a surface runs.** `SurfaceOptions.dpr` is fixed when the surface is made. **What
makes it doubtful** is that `Surface.resize` takes any size, so a caller multiplies by a scale of its own and gets the
same picture.

**A live surface that builds its pipelines without stopping the page.** Every pipeline is made by the call that waits
for it, where WebGPU also offers one that does not. **What makes it doubtful** is that nobody has measured the wait on a
real card, and that `setGraph` returns its refusal from the call, which a build that finishes later cannot do.

**One call that picks a backend and runs the loop.** `openRenderer` picks and gives back a renderer with no loop, and
`createSurface` runs the loop over a backend its caller picked. A page that wants both joins them itself, as
`examples/orbit-shadow` does. **What makes it doubtful** is only its shape, since it may be an option on `createSurface`
rather than a third way in.

### One candidate left on 2026-12-17 by item 29, an idea and not an item

**A resize that throws partway leaves a program half remade.** Item 29 frees what a build made where the build throws,
and a resize is not a build: it runs inside a draw, over a program the caller keeps. Read off `gpu/webgpu.ts`, and not
measured: textures are freed and remade one at a time, and the size they were made at is written down after the last.
A throw between two of them leaves the bind groups holding a texture that was destroyed. A later draw at the new size
starts again, and one back at the old size does not, since the size still written down matches. **What makes it
doubtful** is that WebGPU reports a texture it cannot make after the fact rather than by throwing, so nobody has shown
a resize that throws on a real device. A double told to throw on the second texture would say what it costs.

### One candidate left on 2026-12-17 by item 32, an idea and not an item

**`refusal` reads `maxColorAttachmentBytesPerSample`.** A pass may name no more colours than a device allows and still
write too many bytes a pixel across them, 32 on the specification's own default. Eight `rgba16float` targets are within
the first and, by the specification's table, past the second. **What makes it doubtful** is that the table is not
`BYTES_PER_PIXEL`: a target in `rgba8unorm` counts as 8 there and not 4, and each is aligned, so it is a second table of
formats to keep right. No graph here has gone past it.

### Two candidates left on 2026-12-17 by item 40, both defects

- **`reflect` and `uniformBlockOf` read no uniform of a WGSL struct whose `{` is on the next line.** The reader in
  `wgsl-layout.ts` looks for the brace on the line of the name, and answers an empty list where it finds none. Slang breaks
  the line there. Measured on what Slang made of `fixtures/source/slang/numbered.slang`: no name, and two with the break
  taken out. Reading past the break is a small change. What it gives `uniformBlockOf` for a frame whose names are
  numbered has to be settled with it, since the positions are under the numbered names.

- **`frameOf` drops `framebufferOrigin`**, as it dropped `requires`. Read off `toy/frame.ts` and not measured. Only
  `glslFrameOf` sets the field today, and its frames do not go back through `frameOf`. A description a caller writes with it
  would be drawn the other way up.

### Two candidates left on 2026-12-17 by item 35, one of them a defect

- **The group counts of a compute pass are still in the key.** A caller that adds particles and dispatches over them
  hands over another count, and that is another program with empty buffers. It is the number of a draw by another name
  and the plan of item 35 does not list it. Feeding it is one line beside the draws in `graph/fed.ts`, and the backend
  looks it up again already.

- **WebGPU's `traffic()` leaves out a texture's first contents.** WebGL 2 counts them in `written`, and so does WebGPU for
  every buffer. `gpu/webgpu-resources.ts` uploads a texture with no call to `arena.wrote`. A texture written again is
  counted in `uploaded` on both.

### Four candidates left on 2026-12-17 by item 31, three of them ideas and one since landed

Each was read off the source while item 31 landed.

**A depth test on the frame itself, drawn on WebGL 2.** A pass that names no colour draws the frame, and WebGPU lets it
test depth. WebGL 2 refuses it by name. The backend draws into a surface of its own, so a depth renderbuffer attached to
that surface would do it. **What makes it doubtful** is that a caller gets the same picture by drawing into a texture and
presenting it, and the renderbuffer is memory held at the frame's size.

**`refusal` names a 32-bit float texture read through a smooth sampler.** Both backends need a feature before a card
blends between its pixels, `float32-filterable` on WebGPU and `OES_texture_float_linear` on WebGL 2, and a ladder made
from one needs it too. **What makes it doubtful** is that it is a new member of `Capability`, and that whether a shader
samples a texture or only loads from it is not in the graph, so a frame that binds a smooth sampler beside a float
texture and never joins the two would be refused for nothing.

**`refusal` names `rg11b10ufloat` as a target.** WebGPU draws into it only with the feature `rg11b10ufloat-renderable`,
and `refusal` counts it as something every WebGPU device does. **What makes it doubtful** is only its shape: the name
`float-target` is in the core list for WebGPU, so this is either a second name or that one leaving the list.

**`openRenderer` calls `refusal` itself. Landed on 2026-12-17 as Siva's call**, with the device's limits as well as its
capabilities. A frame WebGPU refuses is not tried on WebGL 2, as `resolve` does not, and Siva confirmed that the same day. In `node gates/surface.mjs`, 42 of
42 from 41, a frame past a limit is refused by name on each backend and the ones within reach draw. `npm test` is 1,427.
`createFrameRenderer` still does not ask, and `createSurface` is item 39.

---

## What depends on this package, and which version of it needs what

**This is a record and not a queue.** No row below is a reason to build anything here, which is the
rule at the top of `CLAUDE.md` and the rule item 2 states about itself: a consumer wanting a
capability is thrown out and replaced by a reason that stands on this package's own merits. What the
table is for is the other half of that rule. A dependency nobody wrote down is one a session
rediscovers by reading another repository's roadmap, and the direction between these two packages is
a standing refusal here, so the direction is worth stating where it binds.

**The direction.** `@altpsyche/maths` depends on this package, behind a dynamic import in a GPU
painter it has not built yet. This package never imports that one. The case that looks like it needs
the second is a shader declaring a camera, and the answer is that whatever holds both reads the
camera from here and hands it to a figure as data.

**The site is the other consumer, and until 2026-12-08 this section did not name it.** It depends on this package
directly, at `^0.7.0` in its lock file, through 30 files under `lib/`, `components/`, `app/`, `hooks/`, `scripts/`
and `tests/`. Its roadmap plans to move its one multi-pass published shader onto `declaredFrame` and then build a
second on it. **That shader's sizes change per build tier, so its declaration is a function from the tier's numbers to
a `DeclaredFrame`, written in the site.** Siva ruled on 2026-12-08 that this package offers nothing for it: a function
returning data needs nothing from here, and a declaration parameterised by named numbers would be shaped around one
caller. What would change that is a second consumer writing the same function. The one thing the plan asks of this
package is item 23, which stands on its own merits.

**Re-read on 2026-12-17: the site is on `^0.8.0`, its multi-pass shader is on `declaredFrame`, and it plans three more
shaders.** Each was read against this tree, and what it asks for is recorded here and is not a reason for an item.

| planned shader | what it needs from here |
| --- | --- |
| Deep Time, a terrain simulation over storage buffers taking many steps a frame | item 26 to run, items 25 and 37 if its source is not to be written twice, and item 27 to compare it with the page it is ported from. One of its passes binds 8 storage buffers, the default limit item 32 is about |
| Frost, a snow system | nothing. Its height field is written twice a frame, by a pass that adds snow and a pass that lets it slump, and two textures each bound under two names with `aliases` cover that with no swap. A declaration of that shape passed `declaredFrame`, `validate` and `cost` on 2026-12-17 and built on the recording double; nothing was drawn. Item 27 would give two of its steps their measurement |
| an ocean ported from a Shadertoy scene | nothing. It is one fragment pass with no texture and no state kept between frames |

**Re-read on 2026-09-11, and the rows below had gone stale by four versions.** That package is at
**2.8.0** with its GPU painter built — its paint/gpu.ts and figure/gpu-frame.ts exist, the second
builds a `FrameGraph` and calls `resolve` and `cost` — so the "2.7.0, a GPU painter" row below is
landed rather than pending, and so is "2.8.0, dashes and quadratics". **The peer-dependency question
below is answered too, and answered the way that section recommended**: its manifest declares
`@altpsyche/engine` at `^0.4.0` in `peerDependencies`, with a `devDependencies` entry at the same
range for its own gates — a peer rather than a plain dependency, which is what keeps two copies of
this package out of one page. **And what its 2.x needed from here has landed** — two of its
value modules import their spatial arithmetic from `@altpsyche/engine/maths`, which is item 3 and
0.4.0. Its ladder now runs 2.9.0, 3.0.0, 3.1.0 and 4.0.0, and **its 3.1.0 names item 2's counting
stencil and no scissor**, which is the reading item 16 turns on. The table below is left as written
with this paragraph in front of it rather than rewritten row by row, because the rows are a record of
what was expected and this is what happened; **the next session to touch this table re-reads it from
that file rather than from here.**

**That package was at 1.0.0 with its door frozen when this was written and is at 2.5.1 now**, and
this one is at 0.4.0, published on 2026-09-10 for the second declared entry, which is the version
that carries `@altpsyche/engine/maths`. A frozen door promising a consumer that a name does not change cannot be
honoured through a dependency below 1.0.0, where a minor may break anything. Its answer was to take a
clean break of its own: it went to 2.0.0 for a figure format, and until this package reaches 1.0.0
that consumer either pins an exact version or takes the churn by hand. **Nothing here is asked to
move for that**, and the choice is recorded so neither side rediscovers it.

**Its ladder moved on 2026-09-08 and again on 2026-09-10**, so the rows below are re-read from that
file rather than kept as they were written. A recorder went in front of the painter and every version
behind it shifted by one, and its 2.1.0 through 2.5.1 are cut with none of them touching this package.

| version of `@altpsyche/maths` | what it draws through this package | what it needs from here |
| --- | --- | --- |
| 1.1.0 through 1.6.0 | nothing | nothing |
| 2.0.0, the figure format | nothing | nothing. That document is [`FIGURE-FORMAT.md`](FIGURE-FORMAT.md), and what this package refactors for it is nothing |
| 2.1.0 through 2.5.1, cut and unpublished | nothing | nothing |
| 2.6.0, a recorder writing a video file | nothing. It encodes what a painter already drew, and the painter it drives today is a 2D canvas | nothing |
| 2.7.0, a GPU painter | every mark a figure draws, as filled and stroked paths | a stencil that counts, which is item 2. A filled path with a hole has its interior decided by a winding number, and the mask both `StencilMode` values give cannot count one |
| 2.8.0, dashes and quadratics | a dashed stroke and a quadratic segment | nothing beyond item 2 |
| 2.9.0, text on a GPU and a recorder with no page | glyph outlines as filled paths | nothing beyond item 2 |
| 3.0.0, depth | a figure in space that keeps its depth order | nothing beyond item 2. What gates it is a decision in that repository about whether a figure may be undrawable in SVG |
| 3.1.0, a clip that is a path | a clip region that is not a rectangle | item 2 again. **This row used to add "where a rectangle is a scissor" and that was this file talking to itself** (corrected 2026-09-11, item 16 step 1): that package's own ladder gives this row as depending on item 2's counting stencil and names no scissor at all, and a clip that is a path is a stencil either way |
| 4.0.0, a figure a reader can act on | nothing decided yet | possibly nothing. Pointer and key state is a candidate above and is doubtful on its own merits |

**One row in that ladder needs this package before any painter does, and it is not on the table
above.** That file decided on 2026-09-10 that the duplication between the two packages closes inside
its 2.x band rather than being gated inside it: the vector and matrix maths here and there are the
same arithmetic written twice, six `vec3` functions identical character for character and nine `mat4`
functions overlapping, and until its 2.5.1 the two projections wrote clip depth into different
ranges with nothing catching it. So it declares this package and imports these names at whatever
version does that refactor, which is earlier than its painter. **What it needs from here is item 3**,
and that item stands on this package's own merits or not at all.

**When that consumer's spike arrives, and why it matters here.** A throwaway painter over this
package, drawing a figure's marks as they stand, is a session in that repository scheduled after its
1.6.0 and before its format work. The reason it is early is this package's release time: a gap found
there costs an item, a commit and a release here before that painter can use it, and the roughly
fifty-five commits of its 1.x and 2.0.0 work are the only slack that lead time has. **What that means
for this file is that items may arrive from it in one batch**, each still argued on this package's
own merits or thrown out, and the first of them is already here as item 2.

**That spike has run, and its batch is below.** Read on 2026-09-09 on a `blackwell` adapter through
`gate:card`'s own launch arguments, drawing a figure's marks as filled and stroked paths. **Eight gaps
came out of it and three of them are not for this package**: a plain text mark carries a font family
and no outline, which is that package's own 2.3.0; a mark's colour is a CSS colour string, which is
that package's own format work; and the counted stencil is item 2 here already, re-measured rather
than re-found. **One more is documented behaviour of this package rather than a defect** and is
recorded under the batch instead of in it. **The four left are argued below on this package's own
merits**, and each names the reading that found it so a session can reproduce it rather than trust it.

### The spike's batch, four findings — **all four now carry items, as of 2026-09-11**

**Read this section as the record of how each was found, not as the queue.** Each finding was
re-verified against this tree on 2026-09-11 and promoted: **finding A is item 9 and item 12**, split
because the contradiction and the join are two commits; **finding B is item 10**; **finding C is item
15**; **finding D is item 16, whose step 1 corrects the finding's own wording first**. The readings
below stand as written, except where an item says the reading came back different, which two of them
do.


**Finding A: `createFrameRenderer` contradicts what `gpu/select.ts` says the library does.** That
module opens by stating which backend draws a frame is "answered inside the library rather than by the
caller naming one", and `createFrameRenderer` builds WebGL 2 for every caller that passes neither
`backend` nor `device`. Nothing on the door runs a selection for a caller and nothing gathers a
`DeviceOffer`, so the four steps a caller must take are its own: gather the offering, call
`selectBackend`, call `requestWebGPUDevice`, pass both back in. **The reading.** A WGSL frame handed
to `createSurface` on a machine whose adapter came back was refused with `WebGL 2 was handed a wgsl
frame to draw`, while `selectBackend` on that same page answered `{ backend: 'webgpu' }`. **Why it
stands here.** A stated intent that the code does not carry out is this package's own inconsistency,
and it is the shape of it rather than a missing convenience: the pure selection exists and the join to
the renderer does not.

**Finding B: `resolve` and `cost` both accept a description that cannot draw.** The two draw forms are
`{ vertices }` and `{ instances }`, and `issueDraws` reads the first through `drawsCorners`, calling
`draw` without ever reaching `setVertexBuffer`, whatever the pipeline's `geometry` names. **The
reading.** A geometry pipeline drawn with `{ vertices: count }` drew nothing, and the card is what
said so: `Vertex buffer slot 0 required by [RenderPipeline (unlabeled)] was not set`, followed by an
invalid render bundle and an invalid command buffer every frame. `resolve` answered
`{ backend: 'webgpu' }` for that frame and `cost` costed it at 1 pass and 1 draw. **Why it stands
here.** This package's own comments say a description is refused by name rather than left to fail on
the card, and both of its pure readings pass this one. A pipeline naming `geometry` drawn by a form
that binds none is a description no card can draw, which is decidable without a device.

**Finding C: `probe()` leaves a canvas on the page for every backend it trials.** `onScreenCanvas`
creates a 200 by 100 canvas at `position: fixed; left: 0; top: 0`, appends it to the document and
removes it from nothing, and the trial is why it is on-screen at all. **The reading.** After one
`probe()` on a machine offering both backends, two of those canvases stand over the top-left corner of
the document, and the first picture drawn afterwards had that corner covered by the clear colour
(0.1, 0.2, 0.3) they hold, read back as (25, 51, 76). **Why it stands here.** A door export that
changes a caller's document permanently is a defect in this package whatever the caller is. The trial
needs the canvas composited while it runs and needs nothing of it afterwards.

**Finding D: this package's own plan for 3.1.0 assumed a scissor that does not exist.** The row above
read "a path clip is a stencil where a rectangle is a scissor", and `FrameGraph`, `PassSpec` and
`DrawSpec` declare no scissor. **The reading, corrected on 2026-09-11 by item 16's step 1.** The word
`scissor` appears nowhere in this tree outside this file — re-grepped over every `.ts`, `.mjs` and
`.md`, still zero. **A viewport is a different matter and this finding used to say otherwise**: one is
set per pass on the WebGL 2 draw path and asserted against the frame size by
`tests/renderer-webgl2.test.ts:618` and `tests/submit-executor.test.ts:98`, with the double recording
it at `tests/support/fake-gl.ts:362`. It is derived from the frame's size and declared nowhere in a
graph, which is a different thing from absent. **Why it stands here.** A plan in this file resting on
a capability this file is the only mention of is this package's own inconsistency.

### What the spike found that needs nothing here

**A pass drawing the frame the reader sees keeps one sample of each pixel and can name no blend, and
both are written down already.** `PipelineSpec.samples` says a pipeline drawing that frame never
carries one because the frame's own target keeps a single sample, and `targets` says naming it is all
or nothing and the frame's attachment is not among them. **The reading.** A stroke 2.857 pixels wide
drew as exactly 2, and a pipeline naming a blend was refused by name with `the pass on pipeline 0
writes 1 colours and attaches none`. **So this is a consumer learning the rule rather than a gap**: a
painter wanting either draws into a texture of its own and names it in `present`. It is recorded so
the next session reading that batch does not file it.

**How that consumer will declare this package, and why it matters here.** As a peer dependency
rather than a plain one, which is the recommendation in its own roadmap and is a decision it takes
when it first imports a name from here, now earlier than its painter. The reason belongs in this file because the alternative puts two copies of this package in
one page. That site depends on this one directly in nineteen files, none of which draws a figure, so
it keeps the dependency after the painter lands there and then holds it twice, once directly and once
through that package. Both ranges read `^0.3.0` today (written on 2026-09-11; **on 2026-12-08 the site's lock file reads `0.7.0` and
`@altpsyche/maths` 3.4.1 declares the peer as `^0.6.0 || ^0.7.0`**) and a caret on a `0.x` tracks the last number
alone, so they are identical now and split the moment either side moves a minor.

**What two copies of this package cost, read from it rather than assumed.** Three pieces of
module-level state exist here: the `Set` in `deprecate.ts` that dedupes a warning, and the two
`WeakMap`s in `trace/trace.ts` that carry what is behind a handle and how long it lives. No module
holds a device or an adapter, since capability lives in the data, so two copies do not make two
devices and a page can hand one `GPUDevice` to both. What they do cost is this renderer twice in a
consumer's bundle, which `chunk-split` there counts from the outside, and a tracer blind to every
resource made through the other copy. **That second cost is the one to weigh here**, because being
able to describe, cost and refuse a frame is this package's distinguishing claim, and half a trace is
half that claim.

**Reaching 1.0.0 removes the problem rather than managing it.** Two caret ranges on a `1.x`
intersect across minors and a package manager dedupes them with no help, where two on a `0.x` split
at every feature release. That is a consequence worth knowing and it is not an argument to bump a
number: the version moves when the work does.

**What this changes about item 2: nothing.** It is argued there on the specification, which carries
`stencilFront` and `stencilBack` as separate members because the two differ, and a renderer claiming
the core specification either expresses per-face stencil state or does not claim it. That reason
stands whether or not anything above ever draws a filled path.

**What it changes about the candidates: nothing.** Every candidate is still blocked on the bound, and
a row above is not an argument for one.

**The baseline expires while this file waits, and it has now done so twice.** The numbers at the top
of it were measured on 2026-08-29. A pair of them read 514 tests over 34 files until they were
re-taken at 864 over 73, and the recording contract read 15 of 15 until it was re-taken at 16 of 16
on 2026-09-10. Both were the same defect: a sixteenth capability fixture landed and every count
written down beside the fifteen stayed as it was. A stretch with no session here ends with the
baseline re-taken before an item can be measured against it, which is a session of its own and is
worth expecting rather than discovering.

**A count of fixtures is the shape most likely to expire here**, because it is written in prose in
this file and in a comment in `gates/corpus.mjs`, and `loadCorpus` reads `CAPABILITY_FIXTURES`
rather than a number. So the gate reports the true count and every sentence about it has to be
edited by hand. `gates/corpus.mjs:334` still reads "fifteen presets plus the one fullscreen probe"
while the gate it comments prints 24 of 24 draws over sixteen.

---

## How an item is written here

**An item names its steps**, each one commit-sized, each naming the measurement it will quote.
**Each item carries a `Done when`** that someone who did not do the work can check.
**A step that is blocked is said to be blocked**, with what it waits on, rather than left in place
to stop everything behind it.

**Gates are run per the table in `CLAUDE.md`**, which is `npm test` and `npm run type-check` at
every step, `gate:pack` on anything touching the export surface, `gate:browser` once over a batch
and one gate at a time, and `gate:card` never in an unattended run.

**A number is quoted only if a gate produced it**, and what a gate could not see is named in the
commit.
