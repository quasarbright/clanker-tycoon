# Decision log

One entry per real decision, in the order they were made. Each says what we were deciding, what we
considered, what we picked and why, and where the evidence is. Entries aren't rewritten when a later
decision overrides them; the later entry says what it replaces. The story around these is in
[history.md](history.md); the current design is in [worker-agent-design.md](worker-agent-design.md).

---

### 1. Haiku, not Apple's on-device model or a decision model (2026-11-14)

**Question:** what powers the workers? Candidates: Claude Haiku 5.5, Apple's on-device model
(free, local), or JEV (a fast model that only picks from a fixed list of actions).

**Evidence:** two experiments on the same 8-task intelligence suite (a toy factory with scripted
scoring). Apple's model scored 26/60, Haiku 59/60. Apple's was faster to first token (about 0.8 s)
but ran one request at a time for the whole machine, had an 8K context, and its guardrails blocked
about half of the workplace-comedy prompts. Haiku took about 5 s per call, mostly thinking time.
JEV can't read or write language, and the game is all language.

**Decision:** Haiku. Apple's model is good at dialogue but can't plan; JEV can't talk.

**Evidence:** [the Apple experiment](experiments/2026-11-14-apple-on-device-model.md),
[the Haiku experiment](experiments/2026-11-14-haiku.md), and
[the shared test suite](experiments/2026-11-14-intelligence-suite.md). (Copied from their own
folders, `~/GitHub/clanker-tycoon-fm-experiment` and `…-haiku-experiment`, which hold the code.)

### 2. A local prototype on the Claude plan, built to port to the web (2026-11-14)

**Question:** how to run it while developing, without paying per call?

**Decision:** a tiny local Node server that runs headless Claude Code (`claude -p`), which bills to
Mike's Claude plan. The game itself is a static page; every model call goes through one function
(`src/llm.js`) with a second backend (OpenRouter) for a future web build. The server holds no game
logic, so porting means deleting it.

**Also learned:** there's no "Sign in with Claude" that lets a web app use a player's subscription
(Anthropic blocked that in 2026), so a web build would use OpenRouter keys
(quasarbright.github.io#271 for OpenRouter's own login).

### 3. Workers follow instructions; this is a management game (2026-11-15)

**Replaces:** the original pitch (quasarbright.github.io#212), "manage a team of deliberately dumb
AIs", where dumbness came from handicaps: one worker misheard 35% of orders, saw only their own
station, and dropped things 15% of the time.

**Why:** Mike: "blip is just completely useless. way too dumb. i want the workers to actually follow
instructions." Stacked handicaps made workers fail at basic things, which isn't funny, just
frustrating. And reliability is what makes managing them a game.

**Decision:** clear instructions get done, every time. Comedy lives in their voices and in genuinely
vague orders. The challenge moves to the management side.

### 4. "Instructions", not "job" (2026-11-15)

What you write for a worker is their **instructions**. "Job" is saved for a long-term role a worker
holds, which doesn't exist yet.

### 5. Long-term ideas go in GitHub issues, one topic each (2026-11-15)

Skills, morale, career mode, managers, hiring, the business side and so on are filed as separate
single-purpose issues on this repo and not built until asked. The repo was created for this.

### 6. Fixed orders scored by time; you're on the floor yourself (2026-11-15)

**Replaces:** an open-ended shift where you made as much money as you could in four minutes.

**Decision:** each level is a set order ("3 green boxes and 2 red"), scored by how fast you fill it.
You're a character who walks the floor and does the work by hand. Every new machine shows up first
in a level where you use it yourself.

**Why (Mike):** "the first thing that should happen is the player should be able to walk around and
like do the factory themselves as if they were an employee."

### 7. Money is parked; the levels are a tutorial (2026-11-15)

**Tried and reverted:** start broke, earn by hand, hire with what you earn, carry money and crew
between levels, hire only between shifts.

**Why reverted (Mike):** "that whole 'grind for money' thing is for when we do long term." It
belongs to the long-term game (issue #9), not to levels that teach mechanics.

**Kept:** hiring happens only before the shift starts (Start closes it). Workers still cost wages
while the shift runs. Tutorials stay minimal: one idea each, just enough to get it across.

### 8. Nothing waits without moving (2026-11-15)

Anything that takes time shows its progress (packing fills a box in, servicing, waiting). Simple
actions like picking up are instant. A still screen reads as broken.

### 9. Workers do their part and nothing more (2026-11-15)

**What happened:** told "pack boxes and ship them", a worker also fetched widgets from the belt,
Pack filled up, and the line deadlocked. Haiku's habit is to help.

**Decision:** workers see their coworkers' instructions, the prompt says to do only your own part
(with that exact example), and a routine that visits a station the instructions never mention is
sent back once. Chat and yelling only change a routine when they're real new instructions.

### 10. Compile once, run deterministically, wake the model to think (2026-11-15)

**Question:** workers can't really think with a fixed loop, but Haiku is too slow to call every
moment. How do they get smarter?

**Options:** a richer language compiled once; calling the model on events; testing programs in the
sim; letting workers message each other; the model writing real code.

**Decision:** workers are agents that mostly run a deterministic program and are woken to think on
unexpected events, messages, or an explicit `think`. This matches how current robots are built (a
fast controller plus a slow planner: Figure's Helix, NVIDIA's GR00T, Physical Intelligence's
Hi Robot; Code as Policies; Inner Monologue). Mike: "employees should basically be AI agents that
mostly act deterministically and sometimes the model is 'woken up' to think."

**Not chosen:** the Claude Agent SDK. It still spawns Claude Code per call, can't turn Haiku's
thinking off, and its docs point SDK-built apps to API keys rather than a subscription login.

### 11. One-off steps by default; instruction changes are visible (2026-11-15)

**Problem:** a direct message silently either replaced the routine or didn't. Mike: "I wouldn't
expect this to permanently alter the routine always."

**Decision:** a message or a thought returns one-time steps by default, then the worker goes back to
their program. When it does change their work, it rewrites the instructions on their card, so the
card and the robot never disagree. Auto-approved for now; temperaments may change that later.

### 12. The program is never shown to the player (2026-11-15)

Mike: showing it "will make it harder to make programs more complex." The card shows instructions
and what the worker is doing, not code.

### 13. Thinking: on unexpected events, with a slowly refilling budget, shown with ? and ! (2026-11-15)

Workers think when something unexpected happens (a **?** over them) or when you message or yell
(a **!**). They keep working while they think. A budget that refills slowly keeps model calls in
check. They come to your desk when a thought says it needs you, or when the same problem comes back
after thinking.

### 14. Skills are actions; attributes are traits (2026-11-15)

**Replaces:** Fast, Careful and Patient as "skills".

**Decision:** skills are things a worker can do (Packing, Painting, Repair, …). Primary work without
the skill is a compile error before the shift; side tasks (servicing) just do nothing. Attributes:
Fast, Strong, Nimble, Steady, Smart. Everyone is careful, patient and has a long memory. No cheap
downside traits ("annoying in a non fun way"), nothing we can't really control (thinking speed) or
define cleanly ("notices problems").

### 15. The LLM backend stays swappable (2026-11-15)

Nothing in the design, prompts or worker language may depend on Claude or Haiku. Everything goes
through `src/llm.js`, text in and JSON out.

### 16. Worker programs are a JavaScript subset (2026-11-15)

**Options:** JSON rules (my first proposal; Mike found it too restrictive), a small Lisp, or a
JavaScript subset, interpreted by us either way.

**Evidence:** 48 compiles on Haiku, same tasks and tools. Both languages were always valid with no
repairs and equally fast, but JavaScript programs did what the instructions asked 24/24 against
19/24. A follow-up of 40 more compiles showed the "overreach" gap was mostly noise (both do it), but
Lisp's "never packs" bug was real: 7 of 13 Lisp programs on one task against 0 of 13 in JS.
Haiku never wrote JS outside the subset.

**Decision:** a JavaScript subset, parsed with acorn, interpreted by us as a coroutine.

**Evidence:** `tools/lang-experiment/REPORT.md`.

### 17. Writing rules in the compile prompt (2026-11-15)

**Evidence:** five rules (do your part only, choices in variables, numbers from the questions, no
extra steps, trace one pass) took clean JS programs from 29/40 to 38/40 at no cost in time.
Overreach went to zero. One "never makes progress" program in 10 remains, for the runtime to catch.

**Evidence:** `tools/lang-experiment/REPORT.md`, "Prompting".

### 18. Predictable wear, not random jams (2026-11-15)

**Problem:** every program on the paint task added jam-fixing unasked, which raised whether random
jams were good design at all. Randomness that lands after you've decided can only be reacted to,
and the game's challenge is planning.

**Decision:** machines wear predictably (a visible meter, serviced by someone with Repair). Steady
means slower wear. Introduced in a manual level where you service the machine yourself. Issue #12.

### 19. Worker-to-worker messages wait for managers (2026-11-15)

A message from one worker to another would wake the recipient to think, so it's for decisions, not
routine coordination. The repair case is covered without it (full vision plus wear meters). It
belongs with bots managing bots (issue #6).

### 20. Talking is free; only a worker's own thinking spends the budget (2026-11-16)

**Question:** should your messages and yells draw on a worker's thinking budget?
**Picked:** no. You should always get an answer when you talk to someone. The budget (3 thoughts,
one back every 20 s; Smart holds 5, one back every 12 s) only limits thinking a worker starts on
their own: something unexpected, or think() in their program. Out of budget, they come to your desk
instead. A problem that returns within 45 s of thinking about it also sends them to your desk.

### 21. A stalled floor is "unexpected" for everyone (2026-11-16)

**Problem:** in the first real full-floor shift, Doris's program packed only while the order needed
3 or more green boxes (`needs("green") >= 3`), so after one box she waited forever, Pack filled up
and Vex could never put anything down. Nobody failed an action, so the "stuck" rule never fired.
This was the leftover bug from the writing-rules experiment.
**Picked:** if nothing on the floor is picked up, put down, packed, painted or serviced for 15 s, every
worker gets an unexpected "stalled" to think about. Cheaper than a dry run and catches jams between
workers that no single program can see. The prompt also now says needs() counts boxes on a boxes
order. After both changes the same instructions finished the order in 64 s.

### 22. Workers are told about skills they don't have (2026-11-16)

**Problem:** Blip (no skills), told "pack the red widgets into boxes and ship them", came back with a
program that quietly skipped packing. The prompt only listed the tools Blip had, so the model never
wrote pack(), and the skill check had nothing to catch.
**Picked:** the prompt lists the floor's primary work the worker can't do, marked with the missing
skill, and says to write it in anyway when the instructions ask for it. The checker then turns it
into a compile error on the card: "they ask for packing, and Blip doesn't have the Packing skill."


### 23. The worker card is a conversation (2026-11-16)

**Problem:** Mike's first playtest: "the visual feedback and UX on giving instructions and waiting
for them to be ready is unclear and awkward ... in general all the communication UX is very
awkward." Instructions lived in a textarea whose Give button looked the same before and after
giving them, "reading instructions…" was small gray text, the reply was a floor bubble that faded,
talk went in a separate box, desk visits in a panel under the floor, and everything else in a
"floor radio" log.
**Options (mocked side by side):** A, keep the instructions box and pin the worker's answer under
it; B, make each card a short chat with that worker, one text box sent either as instructions or
as plain talk, with the current instructions pinned at the top.
**Picked:** B, because it gives every kind of exchange one place: instructions, replies, problems,
one-offs, changed instructions, desk visits and yells all land in that worker's card. A chip in
the header says where they stand (Needs instructions, Reading, Ready, Can't do this, Working,
Thinking, At your desk), the pinned instructions' edge has the same color, and Start waits while
anyone is still reading, with each worker's state listed next to it. The floor radio and the desk
panel are gone.

### 24. Workers say what's wrong in their own words (2026-11-16)

**Problem:** "Bolt can't do these instructions: I couldn't make sense of them. Try saying it
another way." didn't say what was wrong.
**Picked:** the compile answer has a "problem" field: when the instructions ask for work they lack
the skill for, or are really unclear, the worker says so in their own voice, naming the part and
asking the question that would clear it up. When no working program comes back after a repair, one
more small call asks the worker to explain the failure out loud. Replaces the canned error and the
"they ask for packing…" text from #22 (the prompt no longer tells the model to write the missing
work in; it says so in "problem" instead, and the checker stays as a backstop).

### 25. Shifts instead of stars; no one robot can do everything early (2026-11-16)

**Problem:** "the best strat is just to have bolt do the whole job." Bolt (and Doris) had every
skill. And "get rid of stars and stuff. that'll be subsumed by quotas and promotions."
**Picked:** stars are gone. Crew levels have a shift length instead, and the order must ship before
it ends: Crew is 45 s, which a hauler and a packer make (35 s with hand-written programs) and one
packer alone can't (48 s); Full floor is 2 minutes. Doris and Bolt are out of the early hiring
pools, so every early hire has at most one skill and Full floor needs a painter, a packer and
someone who can service the machine (or you). By-hand levels have no clock limit. The end card says
"Order filled" with your time, or "Shift over" with what shipped. Quotas and promotions are the
long-term version of this.

### 26. Paint wears out after the first job (2026-11-16)

**Problem:** "on the manual paint level, we should have it break down after the first paint to
teach about repair."
**Picked:** the Paint level wears 100% per job, so the machine stops after the first widget and the
coach explains servicing. The separate Upkeep level was the same lesson and is folded in; the game
is five levels now.

### 27. Try again keeps your crew (2026-11-16)

**Problem:** "try again should basically bring you back to shift start with all your staff and
instructions ready to edit."
**Picked:** Try again (and Restart shift in the pause menu) starts a fresh shift with the same
hires, their current instructions and the routines they already worked out, so you can press Start
right away or edit first. Opening a level from the level list still starts empty.

### 28. One conversation, no instructions-versus-message split (2026-11-17)

**Problem:** Mike, on the chat card from #23: "I don't like the concept of initially writing
instructions versus messages. I think the whole thing should just be a conversation, and the first
message is instructions, and then subsequent messages, the agent decides whether to update their
instructions or not." Then: "before a shift, we still have to make sure that there is an indication
if the worker is not going to be able to perform that task. So like they should turn green once
everything is good, but be red until then."
**Picked:** the card has one text box and one Send. Until a worker has working instructions, what
you say is read as instructions (with the earlier conversation, so an answer to their question
counts); after that every message goes to the same respond call as before, and the worker decides
whether it's talk, a one-off or a change to their instructions. The worker writes the instructions
down as one short sentence in your words, pinned under the conversation. Before the shift each card
is outlined red until the worker has instructions they can do, yellow while reading, green when
ready. Replaces the two buttons and the Edit link from #23.

### 29. A crew list and one open chat, like a messages app (2026-11-17)

**Problem:** Mike: "having all of these chats one above the other" is awkward; make it "more like
iMessage ... where you see their icon, their name, and their status ... And clicking an agent in
the game can expand their chat window."
**Options (mocked):** A, the list on top of the sidebar with the open chat under it; B, the list or
one chat with a Back button, like iMessage on a phone.
**Picked:** A ("I like A"), with B's behavior on phones where there isn't room for both. Each row
has the face, name, status chip, the last line said, an unread dot, and before the shift the red
or green edge. Hiring moved into the list as its last row. Replaces the stacked cards from #23.

### 30. No meter for a worker's own pauses (2026-11-17)

**Problem:** a repairman told to service the machine when it needed it stood still with a bar
filling over and over. His routine was "check, wait a second, check again", and the bar was the
countdown on each wait(). Mike: not a bug, but "I don't think that's the best way to indicate
waiting".
**Picked:** wait() shows no meter. Waiting on something (a widget at the belt, room at Pack) still
has its meter until Mike picks a replacement from the three mocked (a bubble showing the wanted
item, a dashed outline in their hands, or the robot watching the station).

### 31. A play log of every shift (2026-11-17)

**Question:** Mike: "I want you to be able to know what I'm referring to and deep dive the play log
when I talk about something that happened." Only model calls were logged, with no way to tell
which shift they came from.
**Picked:** the game posts a line for everything that happens in a shift to the local server,
which appends it to `logs/play/<date>.jsonl`: the level and crew, every line of every
conversation, instructions as workers wrote them, your moves, every sim event, a snapshot every
5 s, and the result. Lines and model calls share a shift id. Automated test browsers don't log
unless asked, and their lines are marked `test`. The repo's CLAUDE.md says to check the play log
first when Mike mentions something from a playthrough.

### 32. No side stripes (2026-11-17)

**Problem:** Mike: "i don't like this left border thing, idk why you use that so much", about the
red/green stripe on crew rows (and the stripes on the instructions and one-off boxes).
**Picked:** all left stripes are gone. The open conversation's whole row is lit; readiness before
the shift is the status chip's red or green. Also added to the workspace UX-CHECKLIST.md.

### 33. Waiting is said in words (2026-11-17)

**Problem:** the meter that filled while a worker held on at a station (for a widget, a box, room,
3 to pack). Mike rejected a speech-like bubble ("makes it seem like he's about to talk") and two
quieter signs ("none of those are obvious").
**Picked:** "say it with words": a small tag under the worker's name, an hourglass, "waiting for"
and the item (a colored dot, "a box", "room", "3" and a dot). Work that takes time (packing,
painting, servicing) keeps its bar. Replaces the waiting half of #30.

### 34. Hiring lives in the crew list (2026-11-17)

**Problem:** Mike: the empty Crew box with only a "+ Hire" row "shouldn't show until we have at
least one employee. the whole hiring vs messaging flow is kind of awkward", and the Hire row "is
useless when the crew window is open".
**Picked:** one list. Before anyone is hired it shows only the people you can hire, each with a
Hire button on their row. Hiring moves them up into Crew and opens their chat; the rest stay
under Hire until the shift starts, then that part goes away. Replaces the Hire row and panel from
#29.

### 35. The quarter: a quota, a few shifts and a budget (2026-11-17)

**Question:** before building progression, prove the money-against-crew tension in one sandbox.
Mike: "a 'cycle' has a quota, and you have some amount shifts in a cycle to accomplish the quota,
and a budget/starting amount of money ... maybe deadline or quarter or something?" Keep shifts as
they are; no personalities or disruptions yet.
**Name:** a **quarter**. It fits the corporate satire and the dollar-eyed boss.
**Picked:** level 6, "First quarter", on the full floor:
- **Quota:** 24 red boxes and 9 blue over **3 shifts of 2 minutes**. The belt brings only red, so
  every blue box is three paint jobs and the paint machine wears (10% a job).
- **Budget: $120.** Wages come out by the second while a shift runs. Hiring costs **one minute of
  the wage** up front; letting someone go before they've worked a shift gives it back, so a
  misclick is free. You, on the floor, are free labor.
- **Start waits until the budget covers the whole shift's payroll.** Options were letting money go
  negative, stopping the robots when it runs out, or this. Running dry mid-shift would be bad luck
  after your decisions; this keeps it a planning problem (the same reason as predictable wear).
- **No revenue per box.** The budget is a labor budget, and money left when the quota's met is the
  score. Income from shipping is the obvious next step once progression needs money to flow (#9).
- **Between shifts** the crew and their instructions stay, what's shipped carries over, and the
  floor starts fresh. You can hire, let people go and change instructions. The quarter ends as soon
  as the quota ships. End cards: "Shift N done" (Next shift / Replay this shift), "Quota met" or
  "Quota missed" (Try again starts the quarter over with the same crew, fees charged again).
- **Belt twice as fast here (1.6 s).** At the normal 3.2 s two workers already empty the belt, so a
  third hire ships nothing more (measured: 13 boxes a shift for every crew of two or more). At
  1.6 s a hauler and a packer ship 14 a shift and two haulers and a packer ship 25.
- **Dot,** a second cheap hauler ($3), so crew size is a real choice.
**Evidence** (`tools/balance.mjs`, hand-written programs): small crews miss (two haulers and a
packer ship all the red and no blue), big crews run out of money by shift 2 (everyone at once is
$37/min), and the middle makes it: painter + hauler + packer meets it in 3 shifts with $25 left;
haulers for a shift then painter + repair in 2 with $36; servicing the machine yourself with
painter + hauler + packer in 2 with $46. In a browser with real model-written instructions, Blip,
Pip and Vex (no one servicing) shipped 19, then 11, then missed by 3.

### 36. Thinking can't widen a worker's instructions (2026-11-17)

**Question:** in play, Pip (told "pack red boxes and ship them") got the "nothing has moved for 15
seconds" nudge, and his thought answered with *new instructions* that added fetching from the belt.
Thoughts were allowed to change instructions (auto-approved), and the stray-station check compared
the new program against the instructions Pip had just written for himself, so it passed. Mike's
goal for this step: "success or failure should clearly trace back to the player's instructions."
**Options:** keep auto-approving thought changes but check them against the old instructions; let
thoughts only do one-offs; or one-offs only inside the instructions, everything else to the desk.
**Picked:** the last. A thought of the worker's own can talk, do a one-off inside the instructions,
or come to your desk; "change" isn't one of its choices. Only a message or yell from you changes
instructions. Every program (compile, one-off, change) is checked against what you actually said
(`scope`: the instructions as you gave them, plus messages that changed them), not the worker's
rewording on the card. A one-off from thinking that strays gets one repair ("choose boss instead"),
and if it still strays the worker comes to the desk.
**Evidence** (`tools/thinking-check.mjs`, real model, 4 runs): Pip stalled with nobody hauling came
to the desk 4/4 ("fetching from the belt isn't in my instructions, so should I start doing
that?"), never changed his instructions or walked to the belt. Told "fetch them from the belt
yourself", he changed them 4/4.

### 37. A dry run before a worker takes a program (2026-11-17)

**Question:** about 1 compiled program in 10 never makes progress (the language experiment's "only
ships boxes nobody packs"). Catch it before the shift, in the worker's own words, chip red.
**Options:** run the whole crew together (a packer with no hauler hired yet would fail, which is
the crew's fault, not their program's); run the worker alone (same problem); or run the worker
alone with a **stage hand** that keeps their inputs in reach.
**Picked:** alone with a stage hand: widgets of the wanted color on the belt and at Pack, room left
at Pack, and a finished box at Pack unless the instructions ask this worker to pack (so "pack and
ship" that only ships still fails). Progress means putting something down, packing, painting or
servicing; picking up alone isn't enough. 40 game seconds, plus a second try with the paint machine
worn for repair-only workers. Failure gets the same one repair as other model mistakes; the repair
may say the boss really asked for no work ("run around in circles"), which is then done, since
clear instructions get done. Otherwise the worker explains in their own words. Mid-shift changes
from you get the same check.
**Evidence:** `tools/dryrun-test.mjs` (hand-written programs: haulers, packers, a shipper, a
painter, a repair worker pass; only-ships, ends-early and a tight loop fail). Of 102 programs in
`logs/llm.jsonl`, it flagged one: "run around in circles", which the repair now accepts. In the
game, "pack, but only while Gary-7 is at the dock" with no Gary hired came back red: "I keep
waiting at PACK and never get to packing because Gary-7 isn't standing at the dock."

### 38. A line lead's budget only goes down; leftovers are parked (2026-11-17)

**Question:** in the progression mocks, the between-shifts card showed money spent against a pace.
Mike: a "line manager shouldn't worry about how much money is earned by selling, that doesn't
really make sense. I think just a dwindling budget for the quarter makes more sense, and quota is
the thing that should go up."
**Picked:** the quarter shows quota going up and budget left going down, with no revenue in view.
Grades no longer count "over budget" as a miss, since Start already waits for payroll (#35).
What happens to money left at the end is undecided; Mike's lead is that it goes to you, for your
own little house you see between shifts. Replaces the "capital" fund in the first draft of
`docs/progression-design.md`.

### 39. You buy your promotion with the budget you didn't spend (2026-11-17)

**Question:** what leftover budget is for (parked in #38, with "your own little house" as the lead).
Mike, looking at the review mock: "oh wait you use your money to buy a promotion, screw house lol".
**Picked:** a quarter that meets quota puts its unspent budget into your savings; a missed quarter's
leftover goes back to the company. Each rank's promotion has a price, and you buy it from the boss
once savings cover it. This replaces the beat/met/missed grades and promotion credits in the first
draft of `docs/progression-design.md`: the money already says how well you did, and finishing a
shift early saves that shift's payroll. The house idea is dropped.

### 40. No Shift supervisor rank: Line lead goes straight to Plant manager (2026-11-17)

**Question:** the first progression draft had five ranks, with Shift supervisor (two lines on one
floor, training and foremen) between Line lead and Plant manager. Mike: "this kind of feels like it
shouldn't exist. maybe straight from line to plant?"
**Picked:** four ranks: Floor hand, Line lead, Plant manager, Director. Training and foremen move
to late in Line lead, so you practice delegating while you're still on the floor. Plant manager
starts with two lines (your old one under the foreman you left, plus a new one) and grows to 3 to 5.

### 41. Plant manager: between shifts, splitting orders and budgets, no repairs (2026-11-17)

**Question:** what a Plant manager controls. The draft proposed shared resources between lines (one
supply belt, a floating repair robot) so foremen would bring conflicts to your desk mid-shift.
**Mike:** likes headcount, moving people around, and allocating the plant's budget and corporate's
big order into per-line budgets and quotas. Repairs stay a line's problem ("I don't think we should
think about repairs when we're a factory manager"). Foremen talk to you between shifts only, and
lines can be a deterministic simulation instead of the whole tree. Moving people should exist at
Line lead too: "somebody that you've hired gets sent away and then maybe sometimes people get sent
to you."
**His worry:** "you're not really talking to anybody or giving instructions that much, you're kind
of just setting quotas, which is like not that fun. It's kind of just a generic business game."
**Picked:** the above, with transfers between quarters at Line lead. How to put talking and
instructing back at the center of Plant manager is open; six ideas are in
`docs/progression-design.md`. Replaces the shared-resources version.

### 42. Never leave the floor: promotion grows the floor (2026-11-17)

**Question:** every version of Plant manager so far (a dashboard of lines, shared resources with
desk conflicts, between-shift meetings) drifted into managing numbers. Mike: "gameplay at a higher
level doesn't feel like gameplay at a lower level, and gameplay at a lower level is what really
makes us special, like the whole give people instructions type of thing. When it gets too
managerial, it becomes a spreadsheet simulator, which isn't really that fun." He also suggested
lines that feed each other: "one line is building boxes and then another line is combining boxes
into other shit."
**Picked:** Plant manager stays on the floor. The floor grows into stages joined by belts, each line
run by a foreman robot who writes its crew's instructions, visible on their cards. You brief
foremen, watch the result travel down the chain, and debug by tracing it back. Splitting the
budget and moving robots is a short step between shifts. Replaces the Plant manager design in #41
(its calls on budgets, transfers and repairs still stand). Added to CLAUDE.md as a principle.

### 43. Symmetry between ranks (2026-11-17)

Mike: "it would be cleaner if anything that you do to your subordinates at some level is something
that your superior did to you when you were at that level ... in some cases that symmetry is nice
unless it is a stupid idea." **Picked:** quotas, budgets, transfers and briefings in words all reach
you from the boss at Line lead before you hand them out as Plant manager. Standing rules are the
exception: the boss doesn't give the player robot-style rules. In `docs/progression-design.md` and
the repo CLAUDE.md.

### 44. One boss and a growing factory, not a rank ladder (2026-11-17)

**Question:** Mike: "Do you think that maybe this whole climb the corporate ladder thing is not
really going to produce the type of shit we want? ... the factory just kind of grows, would that
lend itself more to this kind of same type of gameplay just at a higher level". And: "since it's a
tycoon game, the concept of budgets and quotas is nice. Maybe you just have one boss that stays
your boss the whole game and you just keep doing bigger stuff."
**Picked:** no ranks to play through. The dollar-eyed boss sets every quarter's quota and budget
for the whole game. Unspent budget from a met quota becomes savings, and savings buy growth (a new
line feeding the others, a machine, a robot slot, a foreman's badge, training) instead of a
promotion. Growth raises the next quotas. Titles survive only as flavor the boss hands out.
Foremen arrive when the floor is too big to run yourself (#42). Missing twice shrinks the factory
(proposed). Replaces the ladder in #39 and #40.

### 45. The ending: you buy the company (2026-11-17)

The tycoon fantasy is the story's ending, not the gameplay: your savings eventually buy the company
out from under the boss, and the last scene is you as the dollar-eyed robot saying "Numbers must go
up." Mike: "I really love that final scene." Post-game, you keep running the company as owner.
Issue #14.

### 46. No factory building: pre-wired bays, routing by talking (2026-11-17)

**Question:** with lines feeding lines, you need supply bins, belts between lines and output belts.
Mike: "once you're a factory manager, you're going to want to be like creating multiple lines and
wiring things up and then we're gonna get kind of factory gamey there. I don't really love the idea
of that though."
**Picked:** the plant has a fixed layout of bays; a bought line arrives in the next bay already
wired. Flexible routing (shared supplies, overflow, which source a line pulls from) is told to a
foreman in words, never drawn. The only thing the player builds is instructions. Added to CLAUDE.md.

### 47. A flat rate per shift, not wages per minute (2026-11-17)

**Problem:** Mike, after playing the quarter: "Having charge per minute doesn't really make sense
when a shift is a fixed time limit, so we should just have a flat rate to hire someone for this
shift." He also confirmed the quarter ends when the quota's met ("yeah end on quota met"), with
what's left of the budget kept as savings, as #39 assumes.
**Picked:** each robot has a price per shift: $5, plus $5 for every skill and attribute (Blip and
Dot $5, Pip $10, Gary and Rusty $15, Vex $20). The crew's pay comes out of the budget when you press
Start, and Start waits until the budget covers it. No hiring fee, so there's nothing to refund.
Hire buttons turn off when adding that robot would put the shift over budget. The budget readout
no longer ticks down; it changes at Start. On the other levels "labor" shows the crew's cost for
the shift. Replaces the per-minute wage and the hiring fee from #35.
**Rebalanced** (`tools/balance.mjs`) to **$110**: hauler + packer and two haulers + packer still
miss the blue; painter + hauler + packer makes it with $5 saved; haulers for a shift and then a
painter with Rusty saves $45; servicing the machine yourself saves $40; everyone at once can't pay
for shift 3.
**Also from that playtest:** the conversation with each robot carries across shifts with a
"Shift 2" divider; the shift-end card shows what's still to ship as tickets; the belt says what it
brings ("brings ● red only", tooltip with its rate). Mike asked whether raw inputs should come from
fixed sources instead (and that belts will still link lines later). Not yet: the quarter's balance
leans on the belt's rate (it's the limit that makes a fourth hire useless), so sources wait until
lines feed each other and the supply question comes up for real.

### 48. Robots wear their skills; the page never scrolls (2026-11-17)

**Problem:** Mike: "let's make it so skills have visual indications that change the character's
appearance. like a paint brush or a box, and for smart we'll give glasses and for fast maybe a
lightning bolt. repairman can have a wrench." And "I should never have to scroll the whole page. rn
i have to scroll down to pick actions when i'm doing manual control ... the main page shouldn't
scroll at all." And "the stuff on the top right is actually the most important stuff. replace the
big quota indicator with that stuff, since the quota shows as orders."
**Picked:**
- Skills are tools carried at the robot's side (cardboard box, paintbrush dipped blue, wrench);
  Smart wears round glasses, Fast has a yellow bolt on its head. The same looks on the small faces
  in the crew list and chat (`src/looks.js`). Nimble and Steady have no look yet.
- The page is exactly the window's height and never scrolls. The floor shrinks to fit the height
  it's given; only the crew list and the chat scroll, inside their panels. The bar under the floor
  keeps the same height before and after Start so the floor doesn't jump. On phones the floor sits
  on top and the list or chat takes the rest. Checked at 1920×1080, 1440×900, 1280×720, 375×812
  and 390×664, in the menu, planning, running, by hand and at shift end.
- The top bar's center is the shift ("Shift 1 of 3"), its clock in big type, and the budget. The
  big shipped/quota count is gone; the tickets above the floor already show it.

### 49. Contracts and equipment; the boss becomes your investor (2026-11-17)

**Question:** Mike: "rather than you having a boss that sends you quotas, you're taking on
contracts and you're gradually growing your business. By buying new equipment and new factories and
stuff like that? That's pretty tycoon." And: "Equipment can also have its own attributes, like you
could pay more for something that's not going to break down as often, and then you have to weigh
the cost of labor breaking down with the cost of the better equipment."
**Picked:** you own a small factory business. You choose contracts from a board (what, how many,
deadline, pay, machines needed), so you choose your difficulty. Contracts pay, so money comes in
again. You buy machines with attributes (wear, speed, capacity), then whole lines into pre-wired
bays (#46). Foremen come from scale: with several lines and only one robot you can talk to at a
time, delegating is the obvious move rather than a rule. The dollar-eyed robot becomes your
investor, who fronted your starting money and wants a growing cut every quarter; buying him out is
still the ending (#45). Replaces the boss's quotas and budgets in #44, and "no revenue" from #38.
Symmetry (#43) is now a loose aim rather than a rule.

### 50. Two living docs instead of one idea per issue (2026-11-17)

**Question:** Mike: "My concern about issues is that some of them become out of date pretty
quickly. Like they're entire concepts that we're just kind of not doing anymore, and I don't want to
have to keep going around and cleaning the issues, but if there's just like a couple of docs, it's
easier to keep those up to date." Also: "the progression doc shouldn't get overloaded."
**Picked:** `docs/progression-design.md` stays short (the shape of the game);
`docs/ideas.md` holds every idea as a short entry in Now / Next / Maybe / Dropped, each dropped
one with its reason. Both are also artifacts. GitHub issues are only for ready-to-build work and
bugs; old idea issues are left as they are. Replaces #5.

### 51. Pack by color; Fast robots roll on wheels (2026-11-17)

**Problem:** Mike: "at packing, we should have an option to pack red or pack blue etc. just one
color type per box for now. bc right now if packing has a RBR you're fucked. shouldn't depend on
drop off order." Your Pack 3 button took the first three widgets in drop-off order, so red, blue,
red made a mixed box that counted for nothing, and picking widgets by clicking them wasn't obvious.
And on Fast: the lightning bolt "look[s] like Harry Potter", wings looked like "Albert Einstein
hair".
**Options for Fast (mocked on real robots at game size):** A wheels, B racing stripes, C speed
lines while moving, D sneakers.
**Picked:**
- At Pack you get one button per color there are 3 of ("Pack red", "Pack blue"), the colors the
  order still needs first. It takes 3 of that color from wherever they sit. A box is always one
  color: a robot's `pack()` with no color packs a color there are 3 of (the one the order needs
  first), never a mix. Clicking widgets at Pack to pick 3 is gone. Replaces the pick-3 control.
- Fast is A, wheels under the head ("I like wheels. have them turn when he moves"). They turn while
  the robot moves, backwards when it heads left. Replaces the bolt from #48.

### 52. A plain pause you can talk through (2026-11-17)

**Question:** how do you get time to fix a mistake mid-shift? One idea was freezing the floor
while a worker thinks. Mike: "Thinking freezing the floor is really awkward, and really bad for the
pacing of the game. I think plain pause is the way to go for now."
**Picked:** the pause button (or Escape) stops the floor for as long as you like, with no limit or
cost. The Paused card sits on the floor only, so the crew list and chats stay usable: you can talk
to robots and change their instructions while nothing moves. Resume, Restart shift and Levels are
on the card. Thinking never freezes the floor, and there are no speed controls.

### 53. A first prototype of the contract loop, on level 6's floor (2026-11-17)

**Question:** level 6's single quarter "works decently" (Mike). What's the smallest playable version
of the loop in #49: contracts, money that carries over, equipment with trade-offs, the investor?
**Picked:** a new level 7, "Your business", that opens on a contract board. No new lines, no
foremen, same floor and robots as level 6.
- **The board** offers three contracts at a time: an easy one, one that needs a machine, and a
  stretch. Each has an order (boxes of 3), a deadline in shifts and a pay. A contract needing a
  machine you don't own can't be taken; one that asks for more boxes than the belt can bring says so
  ("the belt only brings enough widgets for about 25 boxes a shift"), and you can still take it.
  Boards are written by hand, one per contract finished; past the last, the last one repeats at 15%
  more pay per win.
- **A contract plays as a quarter** (#35, #47): its order is the quota, its deadline the number of
  shifts, all your money the budget. Crew pay still comes out at Start.
- **Money carries over.** The investor fronted $100. When a contract ships, the client pays and the
  investor takes 10% (a flat cut for now; growing it is for later). A missed deadline pays nothing,
  and you see the same board again. You're free labor, so you're never stuck without money.
- **The shop:** you start with no paint machine (the floor has no Paint station until you buy one).
  Paint machine, $80, wears 10% a job; Sturdy paint machine, $170, wears 5% a job and replaces it.
- **The crew carries over** from one contract to the next, with their instructions.
**Evidence (`tools/balance.mjs`, hand-written programs):** board 1's red contract makes $78 to $88
after wages and the cut; its blue one $111 to $141 but first needs the $80 machine, which leaves
$20 for wages at the start, so you paint yourself or do the red one first. The 45-in-one-shift
stretch tops out at 25. On board 3, 12 blue in 2 shifts works with the sturdy machine and just a
painter and a packer, and needs servicing (you or Rusty at $15 a shift) with the cheap one; the
same for the 20 red + 15 blue contract. With you servicing for free, the sturdy machine only buys
you attention, which is the trade-off we want.
**Open:** late contracts (nothing, or partial pay?), whether the board should change after a miss,
and what happens when you can't pay the investor (he only takes a cut of pay for now, so you
always can).

### 54. Several contracts per quarter, one deadline, no overlap (2026-11-17)

**Question:** Mike: "what if you take multiple contracts with different deadlines? Or multiple
contracts with overlapping orders? Which contract should an output go to?" Options: a dock per
contract with robots told which dock to deliver to (routing by talking); a shipped box filling the
earliest deadline first; or Mike's: "just have a quarter and then you pick what contracts you want
to take this quarter and they all have the same deadline and no overlap in what they are asking
for."
**Picked:** Mike's. "It simplifies everything so much. The fewer decisions that workers have to
make and the fewer options they have, I think the better right now." Replaces the
one-contract-at-a-time board from #53.
- Each quarter (3 shifts) opens on a board of four contracts, each boxes of one color with a pay.
  You pick any number, one per color: picking a red one rules out the other red one. Blue and green
  need a paint machine (the belt only brings red).
- The picked contracts' orders together are the quarter's quota; all your money is its budget.
- At the end of the quarter, each contract whose boxes all shipped pays (minus the investor's
  10%); the rest pay nothing. A contract doesn't pay early.
- The next quarter always gets the next board, whatever you shipped. The note under Start warns
  when your picks ask for more boxes than the belt brings in a quarter (75).
**Evidence (`tools/balance.mjs`, every pick on every board, hand-written programs):** on board 1
everything fits in 3 shifts, so the limit is money: $100 buys the cheap paint machine with $20 left
for wages. On board 2, 55 red plus anything else misses with one hauler; picking all three colors
pays $720 if someone services the cheap machine, and only $495 with the sturdy one and nobody
servicing (green comes up short). On board 3, blue 18 plus green 20 is 38 painted boxes, more than
one painter makes in a quarter, so one of them misses whatever the machine.

### 55. The shift count and each contract's pay stay in view (2026-11-17)

**Problem:** Mike, on level 7: "you should see how many shifts are in the [quarter] somewhere more
prominent. For each contract in the top left, when you're on the factory floor, also show how much
money that's going to give you."
**Picked:** the top bar's "Shift 2 of 3" is now full-size text with a dot per shift (done, now,
still to come), on level 6 too. The board says under its title how many shifts the quarter has and
that every contract is due at the end of the last one. Each contract's ticket on the floor shows
its pay after the shipped count; once all its boxes have shipped the pay turns green with a check,
because that money is now coming at the end of the quarter.

### 56. Train your crew and take on more robots between quarters (2026-11-17)

**Question:** Mike: "the roguelike element of getting more people on the crew and also upgrading
their skills and stuff. Like training. But if you train too many things or somebody has too many
skills, they start costing more ... Maybe just after some threshold, not like a continuous thing."
Then: "Let's just do it now."
**Picked:** in level 7, the board has a Your crew section.
- You start with two robots, Blip (no skills, $5 a shift) and Pip (packing, $10). Only your crew
  can be hired on the floor.
- Take on more for a one-time fee: Dot $20, Gary-7 $40, Rusty $40, Vex $60.
- Train any of your robots in packing, painting or repair for $50 a skill. Trained skills work like
  their own (tools in hand, compile checks), and carry over to the next quarter, already-hired robots
  included.
- Wages: $5, plus $5 per skill and attribute, as before, and a robot's third skill adds $20 more.
  So Pip with packing, painting and repair costs $40 a shift, where Pip, a trained Blip and Rusty
  cost $45 together and work three times as fast. The rule lives in `src/wages.js` and applies
  everywhere; only Doris and Bolt already had three skills, and no level hires them.
**Why a jump, not a creep:** Mike asked for a threshold, and a jump keeps the first two skills an
easy call while making a do-everything robot a real decision.

### 57. A supply that never runs out instead of the belt (2026-11-17)

**Question:** Mike: "let's implement sources now so we don't have the belt. I don't want the belt
anymore right now, for raw materials at least."
**Picked:** on every level the belt is gone. In its place is a **Supply** station that gives out
raw widgets and never runs out: take one and another takes its place. It gives out the level's
colors, red unless a level says otherwise, so blue and green always mean painting. Nothing can be put
down at the supply. Programs say `move("SUPPLY")`; old programs that say "BELT" still work, and
"belt" in your instructions still counts as naming the supply. The conveyor drawn in from the left
wall is gone.
- Level 5 (Full floor) used to bring all three colors with green rare; now its supply is red only,
  so its green boxes need the painter. Its opening line says so.
- Level 6's faster belt (1.6 s, decision 35) and the board's "the belt only brings enough for 25
  boxes a shift" warning are gone with the belt.
**Evidence (`tools/balance.mjs`, `tools/player-check.mjs`, one live model run):** throughput is now
set by walking. Level 3 (4 boxes in 45 s): two haulers and a packer take 18 s, one hauler and a
packer 35 s, a packer alone runs out of time, as before. Level 6 barely moved, since the 1.6 s belt
was close to what two haulers carry anyway (24 red a shift either way); the one change is that
hiring everyone now finishes the quota in one shift with $55 left. In the browser, Blip and Pip,
told in plain words to "carry red widgets from the supply to Pack" and to pack and ship, compiled
and filled level 3 in 34 s.

### 58. The board as a roguelike shop: three of each, wide, no scrolling (2026-11-17)

**Feedback:** Mike: "Training is too expensive right now. Call it recruit instead of take on. And in
the staffing, don't say hire ... Also have a clearer division in the shop between training and new
hires and machines ... This is going to be a PC only game ... Ideally we shouldn't have to scroll in
the post-quarter view." And: "for a classic roguelike, only give choices between three employees to
recruit and three machine things. Let's also just have three contracts. A small contract, a bigger
version of that contract, and then a side contract that doesn't overlap ... some other visual
indication that makes it more obvious that one is a bigger version of the other." Then: "You should
also be able to buy attributes like fast and smart, similar pricing model, and wage model."
**Picked:**
- **Three contracts a quarter.** One card holds a contract in two sizes, Small and Large, of the
  same color; picking one size drops the other, so you can't try to take both. A second card is the
  side contract, in another color. Replaces the four-contract board from #54.
- **Three columns under the contracts: Recruit, Training, Machines.** Recruit and Machines each show
  three choices per visit (seeded per quarter, so they don't reshuffle when you buy one; a paint
  machine is always offered until you own one). Doris and Bolt are now recruitable, at $80 and $120:
  tempting, and expensive every shift.
- **Training is $20** (was $50), for a skill or a trait: Fast, Nimble, Steady or Smart. Each adds $5
  a shift, and a third skill or a third trait adds $20 more (the threshold from #56, now for traits
  too).
- **Two new machines** so there are three to choose from: a bigger pack table (Pack holds 9, $50)
  and bigger bins (10 each, $30). These are the first capacity upgrades.
- **Wording:** "Recruit" instead of "take on". In level 7 the floor's list says **Schedule** and
  **Off shift** instead of Hire and Let go, since they're already your crew. Other levels still hire.
- **Layout:** the board fills a wide window (up to 1380 px) and fits without scrolling at 1440x900
  and 1920x1080. At 1280x720 the three columns scroll inside themselves. Mobile isn't a target
  anymore ("PC only").
**Evidence (`tools/balance.mjs`, now four boards):** on board 1 both sizes pay with the starting
crew; from board 2 the large size or the large plus the side contract can lose money with a thin
crew (55 red with one hauler: $-45), and pays most with a full one.

### 59. Recruits come in three tiers, and you can train them right away (2026-11-17)

**Feedback:** Mike: "buying or recruiting cheap people that don't have skills and then building up
exactly the skills that you want them to have. So in the shop we should have at least one low-skill
worker and one high skill expensive worker and then maybe something in between ... It should also be
possible to train someone right after recruiting them."
**Picked:** the three recruits each visit are always one of each tier: a blank robot with no skills
or traits for $10 (Dot, or three new ones: Nib, Cog and Tock), one with a skill or two (Gary-7,
Rusty, Vex, $40 to $60), and one who can do everything (Doris $80, Bolt $120, and pricey every
shift). A tier with nobody left is skipped. A robot you recruit joins the Training column at once,
so you can recruit Cog and teach painting and repair in the same visit ($10 + $40, then $15 a
shift). Replaces the random three from #58.

### 60. A cheap recruit may come with one skill and one trait (2026-11-17)

**Feedback:** Mike: "The cheap employee should have a random chance of either being zero skills or
... one skill and maybe an attribute ... but not two skills and not two attributes."
**Picked:** each visit, each cheap robot on offer rolls its kit: a 60% chance of one skill and a
50% chance of one trait, so sometimes nothing, never two of either. The roll is fixed for the visit
(seeded by the quarter and the robot) and kept for good once you recruit them. The fee is $10 plus
$5 for each thing they come with, and their wage counts the kit like any skill or trait. Amends #59.

### 61. A lender instead of an investor, and a forecast before every quarter (2026-11-17)

**Question:** Mike: "I think the investor would make more sense as you can take a loan at the shop.
And then when you take a loan, you have to pay back 10% of every contract you finish until the loan
is paid back plus some interest ... And we should have a clear indication what is actually going to
happen that quarter before it starts ... And we would just start out with like some amount of money
for free or whatever, no investor. But the robot with dollar signs could be the person you talk to
for a loan."
**Picked:**
- You start with $100 of your own. No investor, no cut on everything. Replaces the investor in #49
  and #53.
- The dollar-eyed robot is **the lender**, in the board's header. Borrow $100 (you owe $120) or $250
  (you owe $310), as often as you like; debts add up. Until it's paid, 10% of every contract you
  finish goes to him (never more than you owe). Contract cards say what you keep while you owe.
- **The forecast**, above Start: your money now, what the picked contracts pay if they all ship,
  what goes to the lender, wages if your whole crew works every shift, and where that leaves you at
  the end of the quarter. Wages are the whole crew because you choose who to schedule later, on the
  floor; the tooltip says fewer robots cost less.
- The end-of-quarter card shows what went to the lender instead of the investor's cut.

### 62. A roguelike, without the buy-out ending (2026-11-17)

**Question:** career mode or roguelike runs (open question 4 in the progression doc), and the
buy-out-the-investor ending (#45).
**Picked:** Mike: "We could just drop the buyout the investor ending. This is going to be a
roguelike anyway, probably. I don't think I'm gonna wanna do game design for a whole career mode."
The ending and the post-game move to Dropped. How a run ends (a way to lose, maybe a goal) is now
the first open question. Replaces #45. Issue #14 (the ending) stays open; I haven't commented on it.

### 63. No more freezing at a full Pack (2026-11-17)

**Problem:** Mike saw workers freeze, then drop what they held. A worker putting something down at
a full station waits up to 8 seconds for room; the drop is the put-down going through when a slot
opens. At Pack it jams: in his quarter, Gary-7 (the packer) and Blip both stood at a full Pack
holding reds, because Gary's routine was fetch, put down, then pack, so he never got to packing and
nobody else could make room. Waiting it out counts as one failure, and only six in a row made a
worker think, so Dot and Vex froze at a full Pack for about 70 seconds before Dot came to ask.
**Picked (Mike: "Sure, let's do one and two"):**
1. Routines pack before putting down. A sixth writing rule in the compile prompt says so, and the
   dry run gives anyone who packs one more try that starts with Pack full of the wanted color: a
   routine that walks up holding something and waits for room fails it, and the model gets told why
   and repairs it. In a live run, Gary told to "fetch red widgets, put them at Pack, pack red boxes
   and ship them" failed this check once and was repaired.
2. A worker who gives up waiting for room at a full station thinks about it right away (a new
   "full" unexpected), instead of after six failures. If they're out of thoughts, they come to your
   desk and say the station is full.
**Evidence:** `tools/dryrun-test.mjs` has the jamming routine (caught) and a pack-first one (passes);
all other cases still pass.

### 64. Loans without interest, stacking shares, and a budget instead of a wage guess (2026-11-17)

**Feedback:** Mike: "Don't include wages, whole crew, three shifts in the money calculation ...
you're not going to know how much you're going to spend on workers until you actually run all of
the shifts. Maybe we call the remaining amount a budget? ... Also, let's get rid of interest on the
loan for now. And if you take two loans at once, it should take 20%. And then the lender's thing
should say that."
**Picked:**
- No interest: borrow $100 or $250 and you owe exactly that.
- Each loan takes 10% of every contract you finish until that loan is paid off, so two loans take
  20%. The lender says what you owe, on how many loans, and the share he's taking now.
- The forecast drops wages. It shows what the picked contracts pay if they all ship, the lender's
  share, and what you get at the end of the quarter, with a note that wages come out of your
  budget as the shifts run. The money in the board's corner is labeled **Budget**.
- At most three loans at once (Mike: "you can only have three outstanding loans at once"). With
  three, the Borrow buttons grey out and the lender says "I'm not lending you any more money until
  you pay up, deadbeat!"
Amends #61. The "Numbers must go up" line is gone too ("getting a little cheesy").

### 65. The web build: an OpenRouter key from sign-in, a pasted key, or ?api-key= (2026-11-17)

**Ask:** Mike: "set up the open router thing ... a query string parameter or just OAuth, open router
OAuth, or you could just paste your key and it stores it in local storage. My other websites have a
specific local store key ... so that if you put your ... open router key in one of my websites, it
works for all of them ... if you load from query string parameter, it saves it to local storage as
well. ... this is going to be the first time we're doing that [OAuth]."
**Picked:**
- Off localhost (or with `?llm=openrouter`), the robots call Claude Haiku 5.5
  (`anthropic/claude-haiku-5.5`) through OpenRouter straight from the browser, with structured JSON
  output. On localhost the `claude -p` server stays the default for development.
- The key lives in `localStorage["quasarbright:openrouter-key"]`, the same key the shared
  `cohesion.js` uses, so one key works on every quasarbright.github.io project. `?api-key=` is
  saved and removed from the address bar by cohesion.js, as on his other sites; pasting uses the
  shared `<openrouter-key>` field.
- **Sign in with OpenRouter** (`src/openrouter-auth.js`) is OAuth with PKCE, the first on any of his
  sites: a random verifier kept in sessionStorage, its SHA-256 challenge sent to
  openrouter.ai/auth, and the returned `?code` traded at /api/v1/auth/keys for a key, which is saved
  under the same shared key. It lives in this repo for now; it could move into cohesion.js so every
  site gets it.
- The menu is now two columns (intro and model access on the left, levels on the right) so it fits
  without scrolling.
**Evidence:** unit tests (the RFC 7636 challenge vector), Playwright tests with OpenRouter faked
(sign-in round trip, a failed sign-in, ?api-key=, paste and remove, a compile sent to Haiku with the
key), and a live run with Mike's key from a gitignored .env (`tools/openrouter-check.mjs`): two
workers compiled through OpenRouter in 4.3 s, 3 calls, $0.001. Live on GitHub Pages
(quasarbright.github.io/clanker-tycoon): Mike signed in with OpenRouter there, "Sign-in worked,
everything was very nice."

### 66. Stay on Claude Haiku 5.5 (2026-11-17)

**Question:** Mike: "test models other than haiku that are similar price and intelligence to see if
maybe some of them are faster ... there are also some free models on OpenRouter ... can we just
like auto dispatch to one that's free but also similar intelligence and speed."
**Picked:** keep Haiku 5.5. Ten models on the game's real compile path (six instructions, twice
each): none was clearly faster, only DeepSeek V4.1 Flash and Muse Ember matched Haiku's 12/12, and
free models are capped at 50 requests a day without credits. OpenRouter exposes prices and
capabilities but not measured speed; it can sort providers by speed, and `openrouter/auto` can pick
among an allow-list by cost tier, but there's no "free and fast" setting. Details:
`tools/model-experiment/REPORT.md`. A free mode on Nemotron, or DeepSeek as a fallback, are
options for later.

### 67. Overnight: playtests, a dry-run gap, a UX pass (2026-11-17)

**Playtests** (`tools/business-playtest.mjs`): three scripted players (careful, greedy, middle) played
up to six quarters of level 7 with real instructions compiled by Haiku through OpenRouter (about
$0.09 in all). Robots don't think mid-shift there, so it's a little harsher than real play.
- Red Large contracts shipped 3 times in 4 with two or three haulers: a gamble, not a trap.
  Painted Large ones shipped about half every time with one painter, so they got a little smaller
  (green 20 to 18 for $510, blue 25 to 22 for $620). They still want a second painter.
- The careful player bought a machine and recruited, then couldn't pay its four-robot crew and sat
  at $40 for the rest of the run. In the game you could schedule fewer robots or borrow, but it
  shows how easily spending strands you.
- **A real gap:** a packer's routine packed and walked to the dock empty-handed, never shipping,
  and passed the dry run (packing counted as work). It jammed whole quarters. Instructions that say
  to ship now have to ship something in the dry run (`src/dryrun.js`, `tools/dryrun-test.mjs`).
**UX review** (a fresh reviewer on every screen): fixed the clear ones. Shift cards say whether the
quarter is on pace ("about 18 of 20: 2 short"); end-of-quarter crew pay covers all three shifts and
per-shift numbers say "this shift"; robots line up by the dock instead of stacking; the board keeps
its height and sits centered; "Take off shift"; Schedule buttons are secondary; chips say "Shift
over" after a shift; level 7's shift card has Levels; "Finished in" on level 3's card; the lender no
longer points at a pay-off button that doesn't exist; "No skills" only when a robot has no traits
either. Left for Mike: showing crew cost against the budget on the board, blocking Start when a
scheduled robot has no instructions, a more compact training layout, and the coach line repeating
the status bar.


### 68. Fixes from Pam's real playtest (2026-11-17)

Pam played a full level 7 quarter with the real model and found three plain bugs. The coordinator
asked for them fixed without waiting on Mike.

- **Robots spawned on top of you.** New robots lined up leftward from the dock, and the second one
  landed about 3.6 units from you at the desk, every shift. Now each new robot takes the first spot
  along the dock row that's at least a robot-width (7) from you and every robot already there
  (`spawnSpot` in `src/sim.js`). A unit test checks every level with six robots, plus one taken off
  and replaced.
- **Start was lit inconsistently.** It was grey only while a robot read its instructions or the
  budget was short; it stayed lit with nobody scheduled, with robots who had no instructions or
  couldn't do theirs, and with a robot still thinking over a message. Now there's one rule
  (`startBlocker` in `src/main.js`): on a crew level someone has to be scheduled, everyone scheduled
  has to be Ready, and the budget has to cover them. The tooltip on Start says who isn't ready. This
  settles the open call "block Start when a scheduled robot has no instructions" (yes). The other
  "needs instructions" repeats (chip, status bar, coach) are still Mike's call.
- **An early quarter didn't say it ended early.** When everything ships before the last shift, the
  card is titled "Quarter over early" and says which shifts are skipped, and the header budget
  shows the same total as the card (it showed the budget before the clients paid). The card's
  numbers now stay in one row with values lined up, however many there are (one `setEndStats`
  renderer for all three cards).

### 69. Endless runs; foremen as one of few first-class concepts; story waits (2026-11-17)

**Question:** how a roguelike run ends (open since #62). Mark proposed a fixed run of 8 quarters
scored by money, with bankruptcy as the way to lose.
**Picked:** Mike: "well do the typical roguelike thing where you keep going and the contracts get
crazier and eventually they'll die." A run is endless; contracts escalate until you go under.
Replaces the fixed-length proposal. What exactly ends a run (likely: out of money, with a debt you
can't pay) is still open.
**Scaling:** Mike: "We need to think about how we'll scale higher though. Right now a foreman is
going to be a first class concept. We can only have so many first class concepts to get bigger.
We may want to do something more flexible later somehow but we don't need to think about it yet."
So escalation has to come mostly from combining what exists, not from a new concept per tier.
**Story:** "not yet, maybe later. Story comes during the polish phase once mechanics are ironed
out."

### 70. A marker on every reply; one thinking indicator (2026-11-17)

Pam's real playtest: Blip answered "I'll help Pip and keep things tidy!" and kept his old routine,
and nothing said the message was just talk. A change showed only as a small grey
"(changed their instructions)". And thinking showed five ways, two of them speech bubbles ("…"
over the robot and in the chat), plus dots in the crew chip and status bar, and thinking-budget
pips drawn as three dots that read as "typing". Mike: "yeah fix that somehow" and "yeah good".

- Every reply to you ends in exactly one marker under the text, the same shape for every kind:
  "New instructions" (the first set), "Changed instructions", "One-off: <what>" or
  "No change to instructions". One table (`EFFECTS`) and one renderer (`effectHTML`).
- Reading and thinking are one indicator: the word, pulsing (`busyHTML`), in the crew chip, the
  status bar, the chat ("Pip is thinking", not a bubble) and a tag over the robot on the floor.
  The "?" and "!" marks stay. The thinking budget is short segments labeled "thoughts".
- Tests: `e2e/business.spec.mjs` checks every reply has one marker of the right kind, and that a
  thinking robot shows no dots and no speech bubble anywhere.

Mocks only, waiting on Mike: compact Training (one Train picker per robot), the coach dropping
"needs instructions", and Pam's crew-cost plan (whole crew's cost a shift on the board, this
shift's cost and what's left by Start).

### 71. Crew cost by the schedule, compact Training, one place for "needs instructions" (2026-11-17)

Mike approved three mocks. On crew cost he said Pam's plan "is the standard now, I loved that",
after pointing out that "you don't know what your crew costs until you choose who to put on the
floor in a shift", so a quarter total on the board would be a guess.

- **Crew cost (the standard):** the board shows "Whole crew $N a shift" under the budget, the most
  a shift can cost (`crewCost` in `src/business.js`). The forecast shows only what contracts pay
  (plus the lender's cut and "You keep" when there's a loan); "You get" and the wages note are
  gone. By Start, while you schedule: "This shift $N · budget after $M · covers the rest of the
  quarter", or "short for shift K" in red, updating as robots go on or off (`shiftCost` in
  `src/quarter.js`).
- **Compact Training:** one row per robot, with one Train picker listing what's left to learn and
  what each adds to the wage (a third skill or trait shows +$25). The menu floats over the board so
  the column's scroll box can't cut it off; Escape or a click outside closes it.
- **"Needs instructions" said once:** before a shift the coach no longer repeats it; the crew chip
  and the status bar by Start say it.
- Tests: `shiftCost` and `crewCost` in `test/business.test.mjs`; the picker (prices, nothing
  hidden under it, Escape), the cost line (both wordings, page still fits) and the coach in
  `e2e/business.spec.mjs`.

### 72. A quarter recap before the board; plain counts on the shift card (2026-11-17)

Mike approved Pam's recap: "like a post-round summary in balatro before the shop". He also said
yes to dropping the shift card's projection ("At this pace you'll ship about 18 of 20: 2 short"),
for the same reason the live pace label was dropped: a pace assumes the work goes evenly.

- **The quarter card is the recap** (Pam's spec). The title and the skipped-shifts line stay,
  and the lender's face leaves the header. The contract rows stay. Then comes a receipt with labels
  on the left and mono numbers on the right: Started with, Contracts paid, Lender's cut (only with
  a loan out, with his face beside it), Crew pay for all shifts, a rule, Budget now. $0 lines are
  left out. Under it is "This quarter +$N" in green or "−$N" in red. Lines tally in 150 ms apart,
  and a click shows them all at once. The buttons are "To the board" (gold) and "Levels"; there's
  no replaying the last shift (`recapHTML` in `src/main.js`).
- **The board** shows "Last quarter: 1 of 2 contracts shipped, +$90" under the title: muted, with
  only the amount colored, and hidden in quarter 1 (`biz.last`, set by `settle`).
- **Shift card:** "6 of 20 shipped, 2 shifts left." The projection and its advice are gone
  (`countsLine`; `pace` became `shippedOf` in `src/quarter.js`).
- Strings are in `src/words.js`. Tests: two recap tests in `e2e/business.spec.mjs` (a winning
  quarter with a loan, a losing one with no $0 lines and no lender line), the shift-card text, and
  `shippedOf` in `test/mechanics.test.mjs`.

### 73. "Funds", not "budget" (2026-11-18)

Mike, on the shift card's "Budget" (after asking for "remaining budget"): "should we even call it
budget anymore? let's just say funds". Your money is now "Funds" everywhere the player sees it:
the board, the top bar, the shift and quarter cards ("Funds", "Funds now"), the cost line by Start
("funds after"), level 6's text, and the thinking budget became "Thoughts". "budget" joined the
banned words, so `test/words.test.mjs` and `e2e/wording.spec.mjs` fail if it comes back (the unit
test caught one leftover, "You saved $X of your $110 budget").

### 74. The business license, your name, and the front page (2026-11-18)

Mike approved Pam's mocks: "this is so fucking funny, this exactly the type of humor I want ...
this is the gold standard." He picked the business license and "the paper lands on your floor".

- **The license.** A new business starts on a cream certificate (Widget District, Form 7-B): you
  name the business (a dice button offers names) and sign your own name as owner. Open for
  business waits for both and says which is missing. Pressing it lands the lender's APPROVED
  stamp, then the board opens with the business's name above the quarter. The wording is Pam's,
  kept as Mike loved it.
- **Your name, not "boss".** Robots are told your name and the business's (`ownerLine` in
  `src/brains.js`) and never to call you "boss" out loud; their own canned lines use it ("Mike?"
  in the bubble at your desk). Before a license (the tutorial levels) they use no title. "boss"
  is now a banned word in the player-facing text tests.
- **Out of business.** A tilted front page of The Daily Widget lands on the dimmed floor, with your
  shocked black-and-white photo and one of Mike's three headlines (`src/headlines.js`), next to an
  "Out of business" panel with the run's numbers (quarters, contracts shipped, best quarter, owed
  to the lender) and New run / Levels. Nothing ended a run before, so it triggers when the run is
  truly stuck: the lender won't lend more (3 loans) and the funds can't pay even the cheapest
  robot for a shift (`outOfBusiness` in `src/business.js`). Reputation, once Mike picks a model,
  will call the same screen with its own reason ("reputation", which also unlocks the Bin 2
  headline).
- **Humor guideline** in `docs/humor.md`: the punchline is a game mechanic, never a generic
  business joke, with Mike's three headlines and the license as the examples.
- Next (ideas.md): multiple saves, named by company and owner.
- Tests: the license (fields, dice, why Open waits, the stamp, the board's name), the model being
  told your name, the canned line using it, `outOfBusiness`, the headlines, and the front page
  (headline, numbers, fits the window, New run starts a fresh license).

### 75. Two more headlines, each tied to the run (2026-11-18)

Mike kept two from Pam's second round of headlines (decision 74 has the first three): "Paint
Machine Outlasts" ("ok") and the lender taking 10% of nothing ("good, but doesn't make sense for
a headline. Close enough"), written as a real headline. Each fits only runs where it's true:

- "<Business> Paint Machine Outlasts <Business>": only if the business owns a paint machine, on
  either ending.
- "Lender Collects His 10% of <Business>: $0": only on going broke, and only if the business ever
  borrowed (`biz.borrowed`, set by `borrow`, stays true after the loan's paid off).

`headlinesFor(reason, facts)` in `src/headlines.js` filters by ending and by the run's facts; the
humor rule (a real headline, and clever) is in `docs/humor.md`. Also: the license and the front
page fit their text again once the fonts load (two e2e tests were flaky when they measured first).

### 76. Going under is about reputation (2026-11-18)

Mike, on the "Out of business" panel ("can't pay a single robot for a shift, and the lender won't
lend you another dollar"): "make this about reputation, not about no more money." The panel now
says "The name <Business> is mud. No client in the Widget District will sign another contract with
it." for every ending. What triggers it is unchanged (broke with the lender done lending) until a
reputation model is picked; the screen already takes a reason.

### 77. Paint-machine headline always in the rotation; no quarter on the license (2026-11-18)

Mike: "paint machine can just blindly be in the rotation", so "<Business> Paint Machine Outlasts
<Business>" no longer checks for a paint machine (replaces that part of decision 75). And on the
license: "leave quarter out that makes no sense", so it reads "Widget District · Form 7-B", and an
e2e test checks the license never says "quarter".

Then, for the lender's headline: "same with lender". "Lender Collects His 10% of <Business>: $0"
is in the rotation on every ending too, borrowed or not; the run-facts check is gone.

### 78. Reputation: three pips, and it shapes the board (2026-11-18)

**Problem:** Mike: "right now, there is kind of no reason not to take on extra contracts. i feel
like we need to punish missing a contract more." A miss paid $0 and cost nothing else, so an extra
contract was a free bet.
**Options (Mark):** a deposit when you take a contract, a penalty after a miss, strikes that end
the run, or the missed boxes carried into next quarter unpaid. Mike: "I like strikes. that's how a
run ends, very roguelike. But let's make it more like reputation. Fast to lose, slow to regain."
Mark then laid out four reputation shapes (a life bar, pips that set the board, a pay multiplier,
strikes that heal); Mike liked reputation controlling contract quality.
**Picked:** Mike: "3 pips, lose a whole one on a lost contract, gain a third for a completed
contract. No difference between big and small."
- Reputation caps at 3. A missed contract loses 1 pip; a shipped one wins back ⅓.
- Lower reputation lowers both the quota and the pay of what the board offers: "lowering quota
  requirement would be more forgiving and make it easier to recover and train your workforce ...
  only lowering payout would be a positive feedback loop making failure really screw you."
- At zero no client will sign with you and the run ends. This replaces "broke with the lender done
  lending" as the trigger behind decision 76's ending.
- Later, maybe: a challenge setting where quotas keep rising while pay drops ("that's for later
  though"). In ideas.md under Maybe.
**Open:** how much quota and pay drop per pip. Mark's and Pam's working number: 20% per missing
pip, stepping by whole pips. Pam is mocking how it's shown.

### 79. Large contracts win back more reputation (2026-11-18)

Replaces the "whatever its size" part of 78. Mike, on Pam's reputation mock: "big contracts can
give 2/3 reputation back but still -1 on miss." A shipped Small or side contract is +1/3, a
shipped Large one +2/3, and any miss is -1. It also answers Mark's watch item (at 3 pips a Large
contract was all risk and no extra reward). UI: since the gain now differs by size, it goes on each
size button ("Ship it: +2/3 reputation"); the miss cost is the same for all, so it's said once above
the contracts.
The Large becomes the faster way back as well as the bigger risk: a clean quarter with the Large and
the side contract now wins back a whole pip (it was ⅔). Mark's watch: if recovery turns out too
fast, cap the gain at 1 pip a quarter.

### 80. The game's identity: cute, industrial, almost slapstick; stamps on the recap (2026-11-18)

Mike, commenting on Pam's quarter-recap mock with rubber stamps: "I like this. I like the direction
we're going with the license sand stamp and the newspaper, giving it a charming, cute, industrial
and almost slapstick feel. let's lean more into this going forward, it'll be good for charm and
personality and identity."
**Picked:** the stamps version of the quarter recap, and this feel as the game's identity: the
business license and its stamp, the end-of-run newspaper and the recap's stamps are the reference.
New screens borrow from that world of official paperwork and factory things. It sits with the
humor rule (a dry, official voice whose punchline is a mechanic), and with "don't over-theme":
the charm comes from real game objects (the license, the newspaper, the stamps), not invented chrome.


### 81. Reputation, built (2026-11-18)

Mike picked layout 9 ("this variant is best"): reputation under Funds. Built to decisions 78 to 80
and Pam's spec:

- **Rules** (`src/reputation.js`, kept in thirds of a pip): start at 3; a miss of any size −1; a
  shipped Small or side +⅓, a Large +⅔; capped at 3. Offers are 100%, 80%, 60% of size and pay at
  3, 2, 1 whole pips, rounded to whole boxes and dollars (Pam's mock: 16 of 20, $256 of $320).
- **The run ends below one whole pip.** There clients would offer 0%, so ⅓ or ⅔ left is already
  out of business; the danger warning at one pip ("One more missed contract and the name … is
  mud.") is exact. Going broke is no longer its own ending (Mark: "money needs no separate
  ending"): when you can't pay even your cheapest robot, Start lets you work the shift alone, and
  misses cost reputation.
- **Board:** REPUTATION, three pie pips and "2⅓ of 3 · offers at 80%" under "Whole crew $N a
  shift"; red with the warning at one pip (Pam's suggestion, for Mike to see). Each card shows the
  struck-through full count and pay with Mike's hover lines ("Clients pay 80% while Clank & Sons'
  reputation is questionable. Restore reputation for the full $320.") and "Ship it: +⅓ / +⅔
  reputation"; "Miss any contract: −1 reputation" once by the heading.
- **Recap:** SHIPPED +⅓ / +⅔ and MISSED −1 stamps on the contracts, and a reputation row with the
  pips before → after and "Next quarter: offers at N% of size and pay" (or "No client will sign
  with … again.").
- Tests: the rules, the board's scaling, settling and the ending in `test/business.test.mjs`; the
  board readout, struck numbers and hover text, the danger state, the recap stamps, reaching the
  front page, and working a shift alone when broke in `e2e/business.spec.mjs`.

### 82. Money is green, losses red (2026-11-18)

Mike: "Let's make funds show as green for money. Money amounts should generally be green ... Or
red for losses." Two tokens (`--money`, `--money-loss`) and two classes (`ct-gain`, `ct-loss`;
`GAIN`/`LOSS` in `src/main.js`). Green: Funds on the board and the floor, contract pay (dark green
on the cream tickets), the recap's started-with and funds-now, funds after by Start, shift-card
funds, and the newspaper's revenue, funds left and best quarter. Red: the whole crew's cost a shift,
this shift's cost by Start, crew pay on the cards, the lender's cut, total costs and what's owed.
Prices on buttons (Recruit, Buy, Train) and per-shift wages are left as they are. Full reputation is
green too; it sits under its own label as pips, so the two read apart.

### 83. Comprehensive play logs, on the web build too (2026-11-18)

Mike: "I want our logs to be pretty comprehensive, so if I do a playtest and then I report that
something was weird or wrong or unexpected or whatever, you will be able to look at logs to have a
full comprehensive report of what happened." The floor was already logged (chat, instructions,
moves, every sim event, 5-second snapshots, shift ends; every model call in `logs/llm.jsonl`).
Added:
- The business layer: the license, every board visit (offers, funds, reputation, loans, crew),
  picks, recruits, training, machines, loans, quarter start and settle (each contract, crew pay,
  funds and reputation before and after), game over and new run. A page session starts at
  "<session>/0", so the board is logged before any shift.
- UI events: pause and resume, restart shift, end-card buttons, back to the levels, chats opened,
  Start pressed while blocked (with the reason).
- Errors: uncaught errors, rejected promises, console.error, and failed model calls.
- The web build has no server, so the log stays in the browser (memory, and the newest 2.5 MB in
  localStorage so a reload keeps it); its OpenRouter calls go in it in full (prompt and answer,
  never the key). A small dotted "Download log" link at the bottom left saves it as a .jsonl.
- `tools/playlog.mjs`: lists sessions and prints a run's or a shift's timeline as sentences, with
  that shift's model calls; reads the local logs or a downloaded file.
Tests: `test/playlog.test.mjs` (the tool), `e2e/logging.spec.mjs` (a whole run's events reach the
log, an error is caught, the web build's link downloads the log and is hidden locally).

### 84. The run ends at zero reputation, not below one pip (2026-11-18)

**Correction:** Mike: "You should die at zero reputation. When you have less than one but more
than zero, you should still be able to get contracts. They should just be worse than more than one
pip. The whole one more miss on your mud thing is fine. Even if you're at one third and you
technically go negative, it doesn't matter. You just go to zero."
**Picked:** replaces the "run ends below one whole pip" part of #81.
- The run ends only at 0. A miss below 1 pip clamps to 0, which ends it.
- With ⅓ or ⅔ of a pip left, the board still offers contracts, at 40% of size and pay, continuing
  the 20% steps: 100% / 80% / 60% / 40% at 3 / 2 / 1 / under 1 whole pip.
- The red warning ("One more missed contract and the name … is mud.") stays, and applies at 1 pip
  and below, since any miss from there reaches 0.
  Built as `onTheEdge` in `src/reputation.js`: from 1 pip down to just above 0. At 1⅓ it doesn't
  show, since a miss there leaves ⅓.

### 85. A floor editor and an assembler, replacing "no factory building" (2026-11-18)

**Question:** what to build next. Mark suggested escalating contracts, then an assembler, then a
second line. Mike: "For 1 we also need a way for factories to get bigger. Maybe we should have a
factory builder/editor where you can drag the stuff you own around. And when you buy something new
you can place it down. Might get tricky later when we have multiple factories and also have to
think about how we buy another factory and all that, but we'll think about that later. Let's just
do factory editor and assembler for now. You can edit before a shift, I guess during the
scheduling phase would be natural."
**Picked:** a floor editor and an assembler, next. This replaces "no factory building" (#46): you
now arrange what you own. Pre-wired bays and buying whole lines or factories are set aside until
later. Escalating contracts stay queued, with these two as their prerequisite.
- **Editor:** during scheduling, drag your machines around and place new purchases. Not
  mid-shift.
- **Assembler:** a new machine and skill that turns three boxes of different colors into a mixed
  crate.
Details, and the calls still open for Mike, are in Mark's spec (`docs/personas/mark.md`).
Later the same day Mike approved Pam's editor mocks: "sure looks good but let's not do assembler
art yet. I also don't love 'to place'. let's call it 'in storage'". A bought machine waits
**In storage**, and the editor comes first, without an assembler drawing.

### 86. Two of the same machine; a fixed grid now, buy slots later (2026-11-18)

Mike, on Mark's open calls for the editor: "yes, you should be able to own two of the same
machine. Yes, we could do fixed floor size with a grid. And buying slots later is a good idea. I
like that."
- You can own several of a machine, numbered like the bins ("Paint 1", "Paint 2").
- The floor is a fixed grid of slots for now. Buying more slots is how a floor grows later.
- The crate recipe: once it was explained (a crate is a bigger package holding three boxes), Mike
  picked on the review page that a crate is always one box of each color: red, blue and green.
  Contracts don't set their own mix.

### 87. The floor editor and assembler, as built (2026-11-18)

Built to Mark's spec (#85) with Mike's calls (#86). What the build had to decide on its own:
- **The grid:** 8 slots, 3 × 3 with your desk in the bottom right (`src/floor.js`). Supply moved to
  the left wall (x 14) so every slot fits a machine plus the ring robots stand in. A new business
  starts with Pack and both bins where level 6 had them.
- **Two of a kind replaces "a paint machine replaces the one you have":** buying a second paint
  machine (either kind) or a second assembler adds a station named "Paint 2" / "Assembler 2"; each
  machine keeps its own wear meter and wear rate. Bigger pack table and bigger bins stay upgrades.
- **In storage and the pulse (Mike, 2026-11-18):** a bought machine waits in storage; Edit floor
  pulses with a count and the plan bar says what's new. "Keep in storage" stops the pulse. Start
  places only what's new and not set aside, in the free slot nearest the middle of the floor.
- **Swap:** dropping on a taken slot swaps the two; from storage, the other machine goes to storage.
  Dragging a machine onto "In storage" takes it off the floor.
- **Done** lays the same shift out again on the new floor: same crew, same instructions (programs
  name stations, so nothing recompiles). Edit floor waits while anyone is still reading.
- **The assembler:** $120, holds 6 (boxes only), `assemble()` with the new Assembly skill (trainable
  once you own one), `pickUpCrate()`, `crates(station)`, and `pickUpBox(color)` now takes a color.
  Assembling takes 3 s and wears 10% a crate. A crates contract appears once you own one: 3 crates
  for $330 on the first board (+1 crate and +$90 a quarter after), needing paint as well.
- **Balance:** Supply on the wall makes the default floor a little slower: `tools/balance.mjs` has
  the cheapest crew (hauler + packer) ship 12 red boxes a shift instead of 14, so it misses the
  first Large red (36 of 40). Moving Pack one slot toward Supply ships 24 a shift. Mark to weigh
  whether to retune the boards or the default floor. The crates contract's numbers are placeholders.

### 88. Supply moves; the starting floor makes the packer walk too far (2026-11-18)

**Question (Mark, on the review page):** should the starting floor already be laid out well, or
should fixing it be the first thing the floor editor teaches? Mike chose to teach: "We should
start out with supply near dock and pack to the left, and then the teaching moment will be to swap
their positions or something so that there is a minimal backtracking when going from supply to
pack to dock."
**Picked (Mark):**
- **Supply moves** like a machine, in a slot. It can't go into storage, since every floor needs
  one. The Dock stays bolted to the right wall and your desk stays in the bottom right.
- **Starting floor:** Supply in slot 5, next to the Dock. Pack in slot 3 on the left, and the bins
  out of the way in slots 0 and 6. Robots walk Supply → Pack → Dock and back across the floor.
**Evidence** (Mark's scratch run on the sim, hauler + packer, boxes shipped a quarter; the same for
every seed):
- Starting floor: 66 (22 a shift). The packer's Pack → Dock walk is the bottleneck, so a second
  hauler adds nothing.
- One swap (Supply to slot 3, Pack to slot 5): 84 (28 a shift). With two haulers, 120.
- Tidy (Supply slot 4, Pack slot 5, side by side by the Dock): 126 (42 a shift).
- The old floor (Supply on the wall, Pack slot 2): 36 (12 a shift).
Every slot layout is faster than the old wall Supply, so red throughput roughly doubles. Red
counts should double with it, and pay stays the same, so the money side doesn't change. Board 1's
Large red goes to 75 boxes, between 66 and 84, so the cheapest crew misses it on the starting floor
and makes it after one swap, which is Mike's teaching moment. Board 1's Small red goes to 36. The
red contracts on boards 2 to 4 need re-running on the new starting floor before they're set.

### 89. Loans cost a flat 10% fee (2026-11-19)

**Problem:** Mike: "strategically, you should always take loans right? ... the net money is the
same, you're basically just paying for stuff more slowly which is always better. maybe we need a
concept of interest after all to penalize loans ... maybe just have 'Borrow $100, pay back $110'".
With no interest (#64), borrowing the most you could, as early as you could, always won.
**Options (Mark):** a flat fee or interest that grows over time; 10% or 20%.
**Picked (Mike, on the review page):** "Yes, a flat 10% fee." Replaces the no-interest part of #64.
- Borrow $100, pay back $110; borrow $250, pay back $275. The owed amount never grows over time.
- Repayment stays 10% of every finished contract per loan, until the full amount, fee included,
  is paid.
- The lender's buttons read "Borrow $100 · pay back $110"; while you owe, "You owe $N · 10% of
  every contract until it's paid".
- Why 10% is enough: borrowed money you don't spend now costs you something, so "always borrow"
  stops being right, while a loan for something that earns (a paint machine that opens a $240
  contract) still pays easily. If playtests show players still borrowing everything, go to 20%.

### 90. Lessons from Mike's verdicts live by topic, in the plugin (2026-11-19)

**Question:** where do the lessons in Mike's approvals and rejections go, so the next screen, drawing
or mechanic doesn't repeat a miss? They were scattered across Pam's, Mark's and Rosa's logs, where
only this project (and only that persona) would see them.
**Picked (Mike: "Yes sounds good re persona learning"):** lessons belong to a topic, not a persona.
The quasarbright plugin keeps one doc per area: `TASTE.md` and `UX-CHECKLIST.md` (UI/UX), `ART.md`,
`GAME-DESIGN.md` and `WRITING.md` (copy and humor). Whoever handles a verdict records any general
lesson there in the same turn. Here, Pam owns the UI/UX and writing docs, Rosa art and Mark game
design, and each cleans its docs up now and then. Clanker-only choices stay in this repo.
A catch-up pass seeded the docs from this log, the persona briefs and the review page (plugin 0.10.0).

### 91. Cloud playtests reach Haiku through a file bridge (2026-11-19)

**Problem:** blind playtests and other automated play need real worker replies, but a cloud Claude
session has neither of the game's model paths: `claude -p` isn't signed in there
("Authentication error") and there's no OpenRouter key. Its network also blocks the CDN the page
loads acorn from.
**Options:** put an OpenRouter key in the cloud environment; fake the model (no real replies);
Mike's idea, a file bridge: "the talking to a worker, just write something to a file, and then we
have a sub-agent watching for the file that is running Haiku".
**Picked:** the file bridge, opt-in with `LLM_BRIDGE=<dir>` on the server. Each call becomes a
request file; a Haiku subagent of the session claims it with `tools/llm-bridge.mjs next`, answers in
the same JSON contract, and `answer` checks it against the schema before the server takes it. The
browser side doesn't change, so the game's own prompts, dry run and logs all run as normal, and
nothing provider-specific enters the game. `tools/playtest-browser.mjs` serves acorn from
`node_modules` so the page loads offline. One long-running answerer rather than a fresh subagent
per call: spawning per call needs the session itself to stay awake as a dispatcher, and a single
loop was fast enough.
**Evidence:** level 3 played in a cloud session with Blip hauling and Pip packing; both
instructions compiled through the bridge in 3.5 s and 7 s (claude -p takes 2 to 7 s). How to run
it and its limits: `docs/cloud-playtest.md`.

### 92. The browser tests run in the cloud too (2026-11-19)

**Problem:** Mike: "Browser tests can't run in cloud? Why not?" The cloud network blocks
cdn.jsdelivr.net (acorn), quasarbright.github.io (the shared cohesion.js and .css) and the Google
font files, so the page never loaded and 52 of 53 e2e tests timed out.
**Picked:** the e2e suite uses the same stand-ins as the playtest browser (decision 91). Every
spec imports `test` from `e2e/fixtures.mjs`, which routes each outside file: the real one when it
can be fetched, a local copy when it can't (acorn from node_modules, cohesion from a snapshot in
`tools/vendor`, system fonts). On the Mac the tests still load the real files; the live page is
unchanged. `e2e/offline.spec.mjs` cuts the network off and checks the stand-ins load the whole game.
**Evidence:** all 54 e2e tests pass in a cloud session (23.7 s).

### 93. Smart is cut from the game (2026-11-21)

**Problem:** Smart gave a robot 5 thoughts refilling every 12 s instead of 3 every 20 s. Robots only
think when something unexpected happens, and with clear instructions on a floor with no random
breakdowns they never ran out. Training Smart cost $20 and a higher wage for nothing the player
could see, so it was a trap in the shop.
**Options:** (a) keep it; (b) take it out of Training but leave it on robots who have it (Vex);
(c) remove it from the game.
**Picked:** (c). Mark proposed (b); Mike went further: "let's just get rid of smart for now". Smart
is gone from Training, from recruits (Vex loses it) and from the robots' look (the glasses). The
think budget is 3 thoughts, one back every 20 s, for everyone. It can come back once shifts have
enough surprises that robots run out of thoughts (ideas.md, Maybe). This replaces Smart in the list
of attributes in `CLAUDE.md`.
**Lesson (plugin GAME-DESIGN.md):** a trait or option with no visible effect is cut outright, not
hidden from the shop.

### 94. The quarter board opens one section at a time (2026-11-21)

**Problem:** Mike found the quarter board overwhelming: from the first quarter it showed contracts,
Recruit, Training, Machines and the lender all at once. His idea: start with contracts only and
open the shop a section at a time, with on-theme locked placeholders.
**Picked:** Mark's schedule, each section opening the quarter its first contract needs it, as
mocked by Pam (`/mnt/project-files/mocks-quarter-board-2/`, pictures 1 to 5). Mike approved all
five pictures with no notes (2026-11-21).
- Quarter 1: contracts, reputation and the floor editor. The starting floor can't make the Large
  red; swapping Supply and Pack does (decision 88), so the editor is the lesson.
- Quarter 2: Recruit. Board 2's Large (99 red) needs a second hauler even on a swapped floor.
- Quarter 3: Machines. The first painted contract needs the $80 paint machine.
- Quarter 4: Training. A crew worth shaping; teaching a skill costs less than a third wage.
- Quarter 5 on: the assembler in Machines, and crate contracts.
Locked sections show as closed shutters with a date, in the game's official voice ("Hiring hall
opens Quarter 2"). Boards 1 and 2 lose their side contracts (blue and green), since you can't
paint before Quarter 3.
**The lender** appears on no fixed quarter: the first time something in the shop is out of reach
(Mike, 2026-11-19: "maybe we only introduce the loan guy the first time something in the shop can't
be afforded"). "Out of reach" counts the funds left after crew pay for the picked contracts, not
only the sticker price. Once he's shown up he stays on the board.
**Why:** each unlock arrives with the contract that teaches it, one idea at a time, matching the
tutorial rule and GAME-DESIGN.md's "introduce a system when the player first needs it".

### 95. A main menu replaces level select; the tutorial is separate from the run (2026-11-21)

**Problem:** Mike: "I'm getting a little tired of this whole level select thing. I think we should
move to what will end up in the actual game, which is a main menu". The game opened on a list of
seven levels: five tutorial levels, the quarter sandbox (6) and the business (7). He wants the
tutorial to teach moving and using machines, and a real run to have no guidance at all: "the first
quarter or the first couple quarters are contracts where you don't have any employees and it's just
you." He left the details to Mark and Pam: whether the first New run plays the tutorial or offers
it, and how saves and continuing work.
**Picked (Mark):**
- **The menu:** Continue (only when a run is saved; resumes the most recent one), New run, Load
  (only when there's more than one saved run), Tutorial. Nothing else for now. Level select goes;
  tests keep a URL parameter to open a level directly.
- **The tutorial** is today's levels 1, 2, 3 and 4, in that order: walk and carry (By hand), pack
  (Boxes), give a robot instructions (Crew), paint and service (Paint). Crew is Mark's addition to
  Mike's "moving and machines": instructing robots is the game's main verb, and a run has no
  guidance when Recruit opens in quarter 2, so it gets taught once here. Levels 5 (Full floor) and
  6 (First quarter) go: the run's early quarters cover what they taught.
- **The first New run plays the tutorial without asking**, with a "Skip tutorial" button visible the
  whole time. Finishing or skipping it goes straight to the license and quarter 1. Mark's reasons:
  a prompt is one more question before anything happens, and a new player can't judge whether they
  need it; the skip button serves the ones who don't. After that, New run goes straight to the
  license, and the menu's Tutorial button replays it any time (it never touches a saved run).
  "Seen the tutorial" is remembered in the browser.
- **The run starts with just you.** No starting crew (Blip and Pip go). Quarter 1 is solo by
  construction: Recruit opens in quarter 2 (decision 94). So you play quarter 1 by hand, the floor
  editor's Supply/Pack swap now shortens your own walk, and the first robots you take on are ones
  you chose. Board 1's contracts are retuned for one person by hand.
- **Saves:** one save per run, named from the license ("Clank & Sons · Mike"), as in ideas.md's
  multiple saves. The game saves itself at the board and at the end of every shift; there's no save
  button. Continuing mid-quarter puts you at the start of the next shift; a shift you left halfway
  replays from its Start, with funds as they were then (like Try again). Load lists each run with
  its quarter, funds and reputation, and a run can be deleted there (with a confirm). A run that
  ends (reputation hits zero) leaves the list after its newspaper. Saves live in the browser's
  localStorage for now (cloud saves or a Steam app later, ideas.md).
**Replaces:** the level select, START_CREW (Blip and Pip), and levels 5 and 6.
**Open:** the exact solo numbers for board 1 (measure a person playing by hand, like
`tools/player-check.mjs`), and whether a second solo quarter is ever needed (Mike said "the first
quarter or the first couple"; decision 94 already makes quarter 1 solo, and a player can choose not
to recruit in quarter 2).

### 96. Board 1 is sized for one person by hand (2026-11-21)

**Problem:** a run now starts with just you (decision 95), so quarter 1 is played by hand. Board 1
asked for 36 red (Small, $150) or 75 (Large, $290), sized for Blip and Pip.
**Evidence:** `tools/solo-throughput.mjs` (build thread), a perfect headless player, red boxes in
120 s shifts: 15 a shift on the starting floor (45 a quarter), 16 on the swapped floor (48). A
real person with the mouse and keyboard is slower; Mark assumes 65 to 75% of that.
**Picked:** Small 24 red for $90, Large 33 red for $150.
- Small is 8 boxes a shift, about half of perfect play, so a newcomer makes it with room for
  mistakes. Large is 11 a shift, about 70% of perfect: steady play makes it, and it can be missed,
  which is the point of choosing it (a miss costs a pip).
- Pay: quarter 1 has no wages, so all of it is profit. $100 + $90 is $190 going into quarter 2,
  enough for two cheap recruits ($10 each) and three shifts of their wages with room to spare;
  Large leaves $250. Large pays 1.67x for 1.38x the boxes, so the risk is worth taking.
- The Supply/Pack swap is worth only 1 box a shift to a person carrying by hand, so it stops being
  quarter 1's lesson (decision 88). It bites in quarter 2, when a hauler and a packer walk it all
  shift. The editor stays open from quarter 1.
**Replaces:** board 1's numbers in `TIERS` (decision 88's retune). **To check:** board 2
(54 / 99 red) was tuned for Blip, Pip and a recruit; now it's you plus whoever you recruit in
quarter 2. Run it with you plus two cheap recruits (hauler and packer) before changing it.


### 97. The game has sound, made from code, with a soundboard to judge it by (2026-11-22)

**Problem:** the game was silent. Mike: "let's add sound! machines could make a sound, picking up
and putting down, moving, moving with fast (wheels), nice satisfying ding on a delivery but a less
nice sound for 'not ordered'". He also wanted a soundboard artifact with a replay "based on actual
gameplay events from a full-steam factory running", rendered very simply ("we don't want this
artifact to have a bunch of code in it re-implementing everything"), that stays in sync when the
sounds change, maybe by loading them from GitHub Pages, "but don't try too hard".
**Options for the sounds:** recorded samples from a free library (better texture, but each one picked
blind and harder to change), synthesis in the browser at play time (no files, but nothing to listen
to outside the game), or synthesis offline into files.
**Picked:** offline synthesis. `tools/sounds.mjs` has one short recipe per sound (tones, noise,
filters, envelopes) and writes `sounds/<name>.mp3` (14 files, 172 KB). Changing a sound is editing
its recipe and rerunning the script. The tone is decision 80's: small honest machines and slapstick,
a desk bell for a delivery and two deflating honks for "not ordered", nothing harsh or sci-fi.
- The sounds: step, roll (Fast robots' wheels), pickup, putdown, pack, paint, assemble, service,
  ding, nope (not ordered), worn, fail, huh (something unexpected starts a robot thinking), whistle
  (the shift whistle, at Start and at the end).
- `src/sound.js` holds the catalog (name, what it's for, volume), which sim event makes which sound,
  and footsteps: a step every 7 floor units walked, a wheel clack every 5 for a Fast robot, so speed
  is heard in the cadence. Sounds pan left and right by where they happen on the floor. The same
  sound twice within 25 ms plays once (a whole crew stalling says "huh" once).
- The sim now emits `pickUp`, `putDown` and `work` (pack, paint, assemble, service as they start)
  events. They go into the play log too, which had no pickups before.
- A speaker button at the top right turns sound off; the choice is remembered (localStorage
  `clanker-tycoon:sound`). Sound is on by default and starts on your first click or key, as browsers
  require.
**The soundboard:** `tools/soundboard.mjs` plays 75 seconds of a busy floor headless (seven robots
and you, both paint machines and the assembler, hand-written programs, no model calls), records
where everyone is and what each station holds 10 times a second, and turns the sim's events into
sounds with `src/sound.js`'s own rules. The page only draws dots and boxes and plays the sound names
it's given at the times it's given; its player is `createSoundPlayer` copied in from `src/sound.js`.
**Loading from Pages:** not possible. An artifact page can't fetch from any other site (its rules
block every host but a few script CDNs), so the soundboard carries its own copy: the mp3s and the
replay are published as the artifact's files. Keeping it in sync is manual: after changing a sound,
run `node tools/sounds.mjs`, `node tools/soundboard.mjs`, and republish the folder to the same
artifact (https://claude.ai/artifact/HCwACg6yNcWPWWdFb8rtGH).
**Evidence:** `test/sound.test.mjs` (every asked-for sound happens in the real sim: pickup, putdown,
footsteps, wheels only for Fast, ding, not ordered, paint, worn, service; the soundboard builds with
all of them in its replay) and `e2e/sound.spec.mjs` (Start whistles, events play, the files serve as
audio, the speaker button sticks). **To check:** Mike listening; the recipes were tuned by looking at
spectrograms, not by ear.

### 98. Six sounds remade from Mike's soundboard comments; the sound button sits by Pause (2026-11-22)

**Problem:** Mike listened on the soundboard and commented on six sounds, and asked for the speaker
button "next to the pause button" (it was alone at the top right, and its tooltip ran into the
Schedule panel).
**Picked (each is Mike's comment, then what changed):**
- worn, "a little too busy ... make it sound like something grinding to a halt": one motor whose
  pitch and rattle both slow to a stop, replacing chug, clank and steam.
- whistle, "more like a steam whistle to give an old factory vibe": three pipes of breathy noise in
  a low chord, the pitch climbing as the pressure builds and sagging at the end.
- service, "get rid of the ding": just the two wrench ratchets.
- assemble, "makes absolutely no sense ... sounds like the paint sound, the last bit of it": one
  heavy press, ka-CHUNK, with no air release.
- pack, the tape "sounds too similar to the paint sound": the tape is now a stick-slip crackle that
  speeds up as it's pulled. The flaps and the pat stay.
- putdown, "the opposite of the pickup": a falling plop, the pickup's rising plip turned around.
- The speaker button sits right of Pause at the top left (e2e "next to the pause button").
**The general rule (Mike):** "Most of these sounds should pretty much just have one component".
Only the sounds he named changed; the rule is for new sounds and the next pass. Recorded in the
plugin's ART.md (Sound) and in CLAUDE.md.
**Replaces:** those six recipes from decision 97, and its "top right" for the button.

### 99. One solo quarter is enough (2026-11-25)

**Question:** Mike's direction for decision 95 said "the first quarter or the first couple quarters"
are solo. Should a run force a second solo quarter by keeping Recruit closed in quarter 2?
**Options:** (a) no, one solo quarter; Recruit opens in quarter 2 as in decision 94, and a player
who wants to stay solo simply doesn't recruit; (b) yes, Recruit opens in quarter 3 and boards 1 and 2
are both sized for one person.
**Picked:** (a), Mark's recommendation. Mike picked "No, one solo quarter is enough" on the review
page (2026-11-25, comment "this"). Decision 94's schedule and board 2's numbers stay as they are.
**Closes:** decision 95's open question about a second solo quarter.

### 100. The lender peeks beside what you can't afford, and always sits by Funds (2026-12-04)

**Question:** where the lender lives on the quarter board once the board opens a section at a time
(decision 94).
**Options (review page):** A, Mark's recommendation: a lender's card on the board from the first
time something is out of reach, staying after that. B: no card; he only peeks out beside a
grayed-out button you can't afford, and clicking him opens his loan slip.
**Picked:** B, with a change (Mike, 2026-12-04): "think of some other place he can always be for if
you want a loan when you can afford everything." So borrowing always keeps a way in, even when
nothing is out of reach.
**The permanent spot (Mark):** beside Funds on the board. A loan changes your funds, and the
"Owe the lender $N · 10% of every contract" line already sits there. A small lender's face with
"Borrow" next to the Funds figure opens the same loan slip as the peek. It's there from quarter 1:
the peek beside an unaffordable button is still how he introduces himself, loud and at the moment
a loan means something, and the Funds spot is the quiet way back to him. Loans stay a board thing:
nothing on the floor during a shift. Look and wording are Pam's.
**Replaces:** decision 94's "once he's shown up, he stays on the board" (no card now), and the
code comment "the lender has no spot on the board".


### 101. The lender leans on the Funds card (2026-12-04)

**Question:** how decision 100's permanent spot beside Funds looks (Pam's mocks on the review canvas).
**Picked:** B (Mike, 2026-12-04): the lender's face and a "Borrow" bubble lean on the Funds card,
and clicking either opens the same loan slip as the peek. Mike's change: the "Owe the lender $N ·
10% of every contract" line moves from under the Funds figure to beneath the lender, so what you
owe sits with the one you owe it to.
**Builds on:** decision 100 (where he sits); this settles how he looks there.

### 102. The main menu, saves and Load, built; Delete shreds (2026-12-04)

**Question:** how decision 95's main menu and saves get built from the mocks Mike approved on the
review canvas ("good"), and his comments on them.
**Picked:**
- **As mocked:** paper cards for Continue (newest run), New Run, Load a Run (more than one run on
  file) and Tutorial; a filing cabinet for Load, newest first; a lesson count and Skip Tutorial at
  the top right of the tutorial. The first New Run plays the tutorial; after that it goes straight
  to the license. Saves live in localStorage (`src/saves.js`), one per run.
- **Delete and Keep** (Mike: "have it be delete and keep, but delete shreds"). The buttons are the
  standard words, and Delete plays the file going down through a shredder and out in strips. The
  question above them says "Delete this run?" to match the button (it was "Shred this file?").
- **When it saves:** at the board, when a shift is laid out, at Start, at every shift card, and when
  the tab is hidden or closed. Continue puts you at the start of the next shift to play; a shift left
  halfway replays from its Start with the funds as they were then; a quarter left on its last card
  settles on Continue. The crew's instructions and the last 60 lines of each chat come back with it.
- **Levels becomes Main Menu** everywhere (the pause card, the board, the shift cards, the front
  page). Pam's reading of Mike's "we don't need this anymore with the new design" on the lender-slip
  picture: it pointed at the Levels button, which the menu replaces.
- **No tape on the lender's slip** (Mike: "Tape doesn't make sense on a speech bubble"). The
  speech-bubble tail stays.
- Levels 5 and 6 stay in the code, reachable only by `?level=n` and `ct.goLevel(n)` for tests;
  nothing in the game leads to them.
**Replaces:** the level select.

### 103. Start with short, loose quarters and ramp to tight ones (2026-12-04)

**Problem:** Mike, after his first real run: "the solo levels feel SOOOO slow and boring". Play log
20261204T042047-9k57: he took Small (24 red, $90), shipped 10 boxes in the first 2-minute shift
(about 11 s a box by hand) and quit. Quarter 1 was 3 shifts of the same walk with nothing to decide.
**Options (Mark):** A, Mark's pick: quarter 1 is one shift, Small 7 / Large 10 red. B: two solo
shifts. C: keep 3 shifts but you carry 3 widgets at once.
**Picked:** A, reshaped by Mike (2026-12-04): "manual should literally just be 3 boxes, and give
you enough money to hire someone for next round. we should start out with short rounds and way more
time than you need, and you theoretically don't have to hire but you'll want to for speed, and ramp
up to the point where you'll barely be able to meet your quotas in a whole quarter."
**The ramp (Mark's numbers):** quarters get a shift count of their own, and a quarter still ends the
moment its quota ships, so a faster crew means less waiting (that's the speed hiring buys).

| Board | Opens | Shifts | Contracts | Pressure |
|---|---|---|---|---|
| 1 | contracts, floor editor | 1 | one contract: 3 red, $50 (no Large) | about 35 s of 120 by hand |
| 2 | Recruit | 1 | Small 5 red $60, Large 8 red $100 | both doable alone (55 s, 90 s); a robot makes it quick |
| 3 | Machines | 2 | Small 6 green $180, Large 9 green $270, side 30 red $130 | loose for you, a painter and a hauler |
| 4 | Training | 3 | old board 3: green 12/$330, 18/$510, side red 75/$310 | the old tuning |
| 5 | assembler | 3 | old board 4: blue 15/$420, 22/$620, side red 78/$360 | barely makes it |

After board 5 the last board repeats at +15% pay a quarter, as now. Start funds stay $100. Quarter 1's
$50 pays for a cheap robot ($10 to $20) and their quarter-2 shift ($5 to $15) by itself.
Money check: $150 into quarter 2, about $180 to $220 into quarter 3. That covers the $80 paint
machine, a painter and two shifts of a crew of three.
**Replaces:** decision 96's board 1 (24/$90, 33/$150), and the old board 2 (red 54/$230, 99/$450),
which drops out. Decision 99 (one solo quarter) and decision 94's unlock schedule stay.

### 104. Foremen are next, with a drop-in link to playtest scale (2026-12-04)

**Context:** Mike playtested quarters 1 to 5 after the ramp (decision 103): "Wow, the core game loop
is really fun ... you spend a whole shift just, like, fixing bad instructions ... that's actually
part of the fun because then you, like, barely make a contract ... I think maybe it's just a matter
of balance and scale now." He hasn't been able to playtest scale: "I don't really have the patience
to get to that point."
**Picked (Mike):** "let's start designing Foreman, and when we eventually build it, I want that
drop-in link." Foremen get designed next, in `docs/foreman-design.md` (Mark's proposal; three
questions open). A `?dropin=<name>` link that starts a run at a later quarter with money, crew,
machines and instructions in place is built together with foremen.

### 105. Foremen run their line themselves; two lines side by side (2026-12-04)

**Question:** decision 104's three foreman questions (review canvas, Pam's mocks).
**Picked (Mike, 2026-12-04):**
1. **What a foreman does mid-shift: B, not Mark's A.** The foreman watches the line and fixes
   problems themselves, including ones that aren't stalls, like a worker running in circles. A
   plain "go fill orders" has to work every time. Mike suggested Sonnet for foremen, or baking the
   fill-orders strategy into foremen only. We'll try Haiku with a foreman-only prompt first, and a
   stronger model tier through `src/llm.js` if that isn't enough.
2. **No custody.** Pam's "Hand back to Doris" is out: "There's no custody thing." You and the foreman
   can both talk to any robot, and whoever spoke last sets its instructions.
3. **The second line: B**, both lines side by side with scroll zoom (Pam's pick, which Mark switched
   to because Mike has turned down tabs twice). Still open: how you move between lines, and
   whether you're stationed at one.
4. **Where a foreman comes from: A**, a trained skill. The Foreman skill has to look special (a
   pulsing color and a hover description). Line 2 opening needs an introduction.
5. **New: contracts per line.** Contracts get assigned to a line, and only that line can fill them,
   so more lines means more contracts (maybe a column per line in the contract picker). Mike:
   without that, "lines are basically just one big factory." Design is open.
6. Hints: the station-move hint (swap Supply and Pack) shows only in the very first quarter, with
   no hints after it.
**Correction (Mike):** "I did not say that switching instructions mid-shift is the fun. I said it was
fun... It could get annoying." The design doc's "Why now" said otherwise and has been fixed.
**Replaces:** Mark's A on question 1 (the foreman only answers inside your briefing), and the
"Hand back" custody idea from Pam's mocks. Design: `docs/foreman-design.md`.

### 106. Boards 1 and 2 keep the usual contract card; stations move straight on the floor (2026-12-04)

**Context:** After the ramp (decision 103), board 1's single contract stretched across the whole
row, and moving a station meant finding Edit floor first. Pam mocked both (`mocks-board-contracts`,
`mocks-floor-move`) and put them on the review canvas.
**Picked (Mike, on the canvas):** for the board, "This one.": the contract card keeps its usual
column on every board, and until side contracts start (quarter 3) their column is a closed shutter
like the shop's ("Side contracts / Opens quarter 3 / The other clients are still checking your
reputation."), the same height as the contract card. For the floor, "Nice, I love this.": before
Start, pointing at a movable station gives it a gold outline, the editor's move handle and "Drag to
move", and dragging it works like the editor (slots, swap, tags) with no Edit floor first; Edit floor
gets a move icon; nothing of this mid-shift. Mike added: "only on the very first quarter, hint to swap
Supply with Pack; no hints after that." The outline and "Drag to move" stay every quarter: they're the
control, not a hint (Pam). The hint also goes once Supply is already the one farther from the Dock.
**Built:** `sideShutterHTML` and `SIDE_FROM` (business.js); `markMovable`, `swapHint` and `quickDrag`
in main.js (the drag opens the editor's blueprint for that one drag and drops you back on the floor,
crew and instructions kept, like Done). Tests in `e2e/business.spec.mjs` and `e2e/floor-editor.spec.mjs`.

### 107. The floor is a 3D toy factory (2026-12-23)

**Question:** Mike asked for "a complete opus 5.6 facelift", shown first as an interactive mock with a
tour of every screen.
**Picked:** the mock's direction, after one round of his corrections: "looks good. build" (Mike,
2026-12-23). The floor is a three.js scene, and the screens sit in or over it.
**How:** the sim is unchanged. The page still has an ordinary element for every station and robot,
now placed over its 3D model, so clicking, dragging, tags and tests work as before.
**Replaces:** the flat floor of cards and SVG faces. The corrections that still hold (charcoal night,
hard hats mean a boss, brick walls, and the rest) are in CLAUDE.md, "The factory is a toy-like 3D
place"; the story is in `docs/history.md`.
**Evidence:** Mike approved the mock. He hasn't given a verdict on the built game yet.

### 108. Every second shift of a quarter is a night shift, in looks only (2026-12-23)

**Question:** the approved mock had a night look, but nothing said when the game uses it.
**Picked (the build thread's choice, not Mike's):** shift 2 of any quarter is at night. Mike approved
the night look in the mock and hasn't spoken about the schedule.
**What it means:** nothing about the sim, pay or robots changes. Quarters 1 and 2 are one shift long
(decision 103), so the first night is in quarter 3. From quarter 4 on it goes day, night, day.
**Open:** Mike's word on the schedule.

### 109. A gallery of every model and state (2026-12-23)

**Asked for (Mike, 2026-12-23):** "also build a gym/gallery where i can see all the visual cases of
things. 3D models, and ui states and actions".
**Built:** `gallery.html`. Model pages draw the game's own models. Screens, states and actions are the
real game opened on a staged case from `src/cases.js` (`?case=<id>`), which never touches saves, logs
or a model, so the gallery can't drift from the game.
**Rule:** a new model, screen or state gets its page or case in the same change.
`e2e/gallery.spec.mjs` opens every case.

### 110. Four rule fixes from the facelift playtest (2026-12-23)

**Problem:** the blind playtest of the facelift turned up five rules that read as bugs. Mark's fixes
for four of them are built (48e2ac5); the fifth is Mike's to decide.
**Picked (Mark):**
1. **A robot knows what's in storage.** Told to paint while the machine is in storage, they say it
   isn't on the floor yet instead of blaming their skills. When a machine they use is placed or put
   back in storage, they read their instructions again.
2. **Waiting at a worn-out machine.** The robot holds on and shows "Waiting for service". If it's
   serviced while they wait, they start the job. After 8 seconds, the same limit as at a full station
   (decision 63), it counts as unexpected: they think about it or come to your desk. Before, they
   retried and failed while their chip said "Working".
3. **A robot taken off a shift remembers.** Instructions and chat last the whole run, saves included.
   Coming back in a later quarter, they get the usual check against its contracts. If they were taken
   off, or the game was closed, while still reading, they read again when they return.
4. **Leaving mid-shift still starts the shift over, and now says so.** During a run's shift the pause
   card reads "Main Menu starts this shift over when you come back". The rule stays because a shift is
   two minutes at most and Restart shift is already free.
**Open:** whether you can borrow between shifts when you can't cover your crew's pay. It would loosen
decision 100's "loans stay a board thing", so it's on the review canvas for Mike.

### 111. You can borrow between shifts when you can't cover your crew's pay (2026-12-23)

**Question:** crew pay comes out of your funds at each Start, but contracts pay at the end of the
quarter, so by shift 2 or 3 you can be a few dollars short with the lender out of reach until the
board.
**Options (review canvas, row 6):** A, Mark's pick: the lender leans in beside the "you're short" line
before Start, with the same loans, 10% fee and 3-loan limit, never during a shift. B: no borrowing;
running short is the price of planning badly, and you finish with a smaller crew.
**Picked:** A, with some doubt that it will come up much (Mike, 2026-12-23): "I don't know about the
loan question ... People usually don't hire their whole crew, I imagine. Although I guess, yeah,
let's do it." So it should stay small: the same lender and the same slip, nothing new to learn.
**Replaces:** decision 100's "loans stay a board thing". Its other half holds: no loans while a shift
is running.
**Status:** built (7e6c276, d988aac), in Pam's placement by Start. The quarter recap gained a
"Borrowed +$100" line for a loan taken between shifts, and the loan isn't counted in "This quarter",
because a loan isn't earnings.

### 112. Line 2 is bought in the shop; you click a contract, then its line (2026-12-24)

**Questions (review canvas):** where you buy a second line, and how a contract gets its line
(decision 105 made contracts per line).
**Options, buying a line:** A, Mark's pick: a Lines section in the shop. B: a For Sale lot beside
your floor.
**Options, contracts:** A, Pam's and Mark's pick: drag a contract onto a line's slot. B: a row of
offers per line.
**Picked** (Mike, 2026-12-24): the shop for the line. For contracts, neither as drawn: "drag is ok but
that's different from the ui ux we had before where it's just a click. maybe you buy a contract and
then you have to click which line to go to. everything else dimmed until you do." So you click a
contract to take it, as today, then click the line it goes to, and everything else is dimmed until
you do.
**Why:** one line already taught you that a click takes a contract. Growing to two lines adds a step
after that click and leaves the click alone.
**Mark's calls on the details (not Mike's words):** with one line there's no second step. Clicking the
contract again, or Esc, backs out. Clicking a taken contract lets it go, as today, and that's also how
you move it to the other line. "A quarter's contracts never share a color" becomes a rule per line.
**Still open:** moving between lines, how a foreman is made on screen, and the foreman chat. The price
of line 2 ("about two machines") is Mark's number and gets tuned when it's built.
**Status:** designed, not built. Pam is mocking the click flow.

### 113. You walk between lines (2026-12-24)

**Question (review canvas):** with two lines, how do you get from one to the other?
**Options:** A, Mark's pick: you're one more body on the floor, and you walk through an aisle that takes
a few seconds to cross. B: you're stationed at one line for the shift, chosen in scheduling.
**Picked:** A (Mike, 2026-12-24): "walk between lines."
**Why:** the player never leaves the floor, and being in one place at a time is what makes a foreman
worth having.
**What goes with it (Mark's proposal):** zooming into a line only changes the view and never moves you.
Talking doesn't depend on where you stand.
**Still open:** how a foreman is made on screen, the foreman chat, and Mike's word on Pam's mocks of the
click flow and the Lines section.
**Status:** designed, not built.
