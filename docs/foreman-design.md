# Foremen and a second line: design

Status: **proposal (Mark, 2026-12-04), three questions waiting on Mike.** Nothing here is built.
Decision 104 started it. The rest of the long-term shape is in [progression-design.md](progression-design.md).

## Why now

Mike, after playtesting quarters 1 to 5 (2026-12-04): "You end up telling your guy to do something,
but then you get a new type of contract, so you need to just tell him just a little bit to change
his instructions ... you spend a whole shift just, like, fixing bad instructions ... that's actually
part of the fun because then you, like, barely make a contract." That loop is the game. Foremen have
to keep it, one level up: you still fix instructions, but now some of them are a foreman's.

## What doesn't change

- **Your words are the job.** A line's result traces back to your briefing, through what the
  foreman wrote. The foreman can change his crew's instructions, never his own briefing. That's the
  same rule that already applies between you and a worker, moved down one level (decision 43,
  symmetry).
- **Everything shows.** The foreman's briefing is on his card, and each crew robot's card says
  "From Doris:" above the instructions she wrote for it. The compiled program is still never shown.
- **You never leave the floor.** There's no dashboard. You watch a line, open robots and talk.
- **Scale forces it, not a rule.** You can talk to one robot at a time. Two lines' worth of robots
  is more than you can keep up with by hand, so a foreman is the obvious move but never a required one.

## The shape (Mark's recommendation)

**A second line.** At the board you buy Line 2, a second floor the same size as the first, with its
own Supply, Pack and Dock. Both lines are on screen side by side, smaller, and you scroll-zoom into
the one you're working (Pam's B; Mike has turned down tabs twice, so Mark switched from tabs). Both lines ship
to the same contracts. Lines feeding lines (one paints and boxes, the next makes crates) comes after
this works.

**A foreman.** Foreman is a skill you train ($50) on a robot you already have, so a veteran gets
promoted. The skill costs more than the others because a foreman's mistakes cost a whole line.
You assign a foreman to a line in scheduling. A foreman doesn't carry anything. They stand at the
line's own desk (each line has one, like yours).

**Before a shift.** You talk to the foreman exactly as you'd talk to a worker. What you say becomes
their **briefing**: "Doris, run line 2 on the green contract. Nib hauls, Gary packs." From that,
the foreman writes each crew robot's instructions in plain English (one model call). Each robot
compiles them and dry-runs as it does now. When a robot's chip stays red, the foreman revises once.
If it's still red, the foreman asks you in their chat ("Nib can't paint. Who should?").

**During a shift.** A crew robot's desk visit goes to their foreman's desk, not yours. When the
answer is inside your briefing, the foreman gives it, which can be a one-off or a change to that
robot's instructions, shown on its card. When it isn't, the foreman brings it to you: an unread dot
on their row and on the line's tab. You can still open any robot and talk to it directly. Your
words then replace the foreman's on that robot (its card says "From you:"), and the foreman leaves
it alone until you say "back to Doris".

**Debugging** works as it does now, one level up. When line 2 is slow, open a robot, read what Doris
told it, and either fix Doris's briefing ("Gary packs green only") or fix the robot yourself.

**Standing instructions** are the briefing. It carries over between quarters like any worker's
instructions, so your corrections pile up into how that foreman runs things.

**Money.** A foreman's wage is their usual wage plus $15 a shift. Line 2 costs about the price of
two machines. Numbers come after the build.

**When it opens.** Lines and the Foreman skill open in quarter 6, the quarter after the assembler,
with the first board whose contracts are too big for one line. Escalating contracts (ideas.md,
Next) make two lines necessary from there on.

## The three questions for Mike

1. **What a foreman does during a shift.**
   - **A (recommended):** writes the crew's instructions before the shift, answers desk visits
     within your briefing, and brings anything else to you. Success traces to your briefing.
   - B: A, plus they watch the line and rewrite instructions on their own judgment when it stalls.
     It's livelier, but the foreman's judgment becomes the job instead of your words, and every
     stall costs model calls.
   - C: they only write instructions before the shift. Desk visits still come to you, which on two
     lines is more than you can keep up with.
2. **How the second line looks.**
   - A: a second floor of the same size with a tab per line. You watch one line at a time, and the
     tabs show the other line's progress and any question waiting.
   - **B (recommended, Pam and Mark):** both lines side by side on one screen, smaller, with scroll
     zoom into one. Mike has turned down tabs twice ("No tabs. All at once in columns").
   - C: lines feed lines from the start (line 1's boxes go to line 2 to become crates).
3. **Where a foreman comes from.**
   - **A (recommended):** train the Foreman skill on a robot you have. Your best robot gets promoted,
     and the line loses a worker.
   - B: recruit foremen only, as a fourth kind of recruit.
   - C: any robot can be made foreman for free, and their wage jumps.

## The drop-in link (for playtesting scale)

Mike: "I have not been able to play test scale yet ... I don't really have the patience to get to
that point." Built together with foremen.

- `?dropin=<name>` starts a new run from a saved-up business state, skipping the menu and the
  license. It works on localhost and on Pages. The run is saved like any other, named "Drop-in:
  <name>", so Continue and Load work on it.
- Every drop-in is defined in one file, `src/dropins.js`: quarter, funds, reputation, crew (with
  skills and traits), machines and their places on the floor, lines, and each robot's instructions.
  Starting crews come with working instructions, so you can press Start straight away.
- The first ones:
  - `foreman`: quarter 6, $600, full reputation, two lines with paint and an assembler, six robots,
    one of them with the Foreman skill.
  - `q4`: quarter 4, $300, a crew of three with paint (the first 3-shift quarter).
  - `late`: quarter 10 with a big crew and escalated contracts.
- A drop-in run is logged like any run, with `run_start` noting the drop-in name, so playtests from
  it are readable with `tools/playlog.mjs`.
- Mike gets the link list in the project chat each time one is added.

## Open, after the three answers

- What a foreman says when your briefing is vague. That's where the comedy is: they take it
  literally, the same way workers do.
- Whether a line's desk visits should pause anything. Proposed: no, they queue like messages.
- Lines feeding lines, and routing by talking (ideas.md).
- More floor (buying slots) versus a new line: proposed that a new line comes first.
