# Foremen and a second line: design

Status: **agreed in shape (Mike's verdicts, decisions 105, 112 and 113); open questions below; nothing
built.** Started by decision 104. The rest of the long-term shape is in
[progression-design.md](progression-design.md).

## Why now

Mike playtested quarters 1 to 5 after the ramp (decision 103) and said the core loop is fun:
"You end up telling your guy to do something, but then you get a new type of contract, so you need
to just tell him just a little bit to change his instructions. And over time, you get better at
giving good instructions." He asked about scale next. Fixing confused instructions for a whole
shift was fun that time, but it isn't the point and could get annoying (Mike: "I did not say that
switching instructions mid-shift is the fun. I said it was fun... It could get annoying"). A
foreman is how you stop doing that for every robot.

## What a foreman is (agreed)

**A foreman runs a line for you.** You brief them in words, and they write each crew robot's
instructions, watch the line, and fix problems themselves. That includes problems that aren't
stalls, like a worker running in circles without getting anything done. When something is outside
your briefing (you didn't say who paints, a contract needs a skill nobody has), they bring it to you.

**"Go fill orders" works every time.** Mike's bar is that the plainest briefing gives a working
line. Foremen have the fill-the-orders know-how built in: read the line's contracts, the crew's
skills and the floor, then give everyone a role that ships. Your briefing adds what you care about
("Gary packs", "keep Paint serviced", "green first"). First try Haiku with a foreman-only prompt that
carries that strategy. If it still misses, give foremen a stronger model tier through `src/llm.js`
(Mike suggested Sonnet). The backend stays swappable either way.

**When a foreman wakes up.** They think (a model call) before the shift, to write the crew's
instructions. During the shift they think when:
- a crew robot comes to the desk;
- the line stops moving (the existing nothing-moved check);
- a robot moves but gets nothing done for a while (no pickups, put-downs or ships);
- the line falls behind the pace its contracts need.
Any of these can end in a one-off or new instructions for a crew robot. Those show on the robot's
card as "From Doris:", and in Doris's chat as a line you can read. Thinking draws on the foreman's
think budget like anyone's. A "?" over the foreman means they're working on a problem.

**Whoever spoke last sets the instructions.** There's no custody and no hand-back. You and the
foreman can both talk to any robot on the line, and the latest words are its instructions. The card
says who they're from ("From you:" or "From Doris:"). Mike: "There's no custody thing."

**Your words still set the line.** Only you change a foreman's briefing. The foreman can rewrite
their crew's instructions, but never their own briefing (decision 43, symmetry). When a line goes
wrong you open the foreman, read the briefing and what they told each robot, and fix the briefing.

**Where a foreman comes from.** Train the Foreman skill ($50) on a robot you have, so a veteran gets
promoted and the line loses a worker. The Foreman skill has to look special in the shop and on
the robot: its own color that pulses, and a hover description that says what it does. A foreman
doesn't carry anything and stands at their line's desk. Wage: their usual wage plus $15 a shift.

**Two lines, side by side.** Line 2 is a second floor the same size as the first, with its own
Supply, Pack, Dock and desk. Both lines are on screen at once, smaller, and you scroll to zoom into
one. No tabs. Mike has turned them down twice.

**You walk between lines** (decision 113). You're one more body on the floor: an aisle joins the lines
and takes a few seconds to cross. The zoom is only a view and never moves you. Talking never depends
on where you stand (one robot at a time, wherever you are).
The way across is a crosswalk over the road, a short path and a doorway in Line 2's left wall, level with
the desks (Pam's mock, picture 9 in `/mnt/project-files/review/two-line-floor/`, waiting on Mike). A
truck waits at its stop line while anyone is on the crosswalk and never blocks it. Trucks are only for
looks: a box counts as shipped at the Dock, so standing on the crosswalk can't slow a line down.

**Contracts per line** (decision 112). Every contract is taken for one line, and only boxes shipped at
that line's Dock count. (Mike: without that, "lines are basically just one big factory".) You click a
contract to take it, as with one line, then click the line it goes to; everything else is dimmed until
you do. With one line there's no second step. Clicking the contract again, or Esc, backs out.
Clicking a taken contract lets it go, which is also how you move it. Contracts on the same line never
share a color; two lines can each have a red one. A board offers more contracts the more lines you
own, so a second line roughly doubles what you can take on. The forecast and the recap show each line
on its own. (Skipping the step with one line, backing out and the color rule are Mark's calls.)

*Pending Mike's approval of Pam's mock* (2026-12-24, `/mnt/project-files/review/contract-onto-a-line/`;
Mark agrees with both):
- Switching a contract between Small and Large keeps the line it's on, so you aren't asked again.
- With two lines, the line slots take the space of the forecast under Start the quarter. The total
  stays ("+$890 if they all ship", and with a loan, what you keep). The loan breakdown and the "15
  boxes in 3 shifts" note go: the counts are on the contracts and the slots, the shifts are in the
  header, and what you owe is under the lender. While nothing is picked, "Pick a contract first" sits
  where the total goes, so a grayed-out Start still says why. With one line, today's forecast stays.

**Buying a line** (decision 112). A Lines section in the shop, with "Line 2" at $400
(a placeholder to tune; the first idea, two machines or about $200, is too cheap next to what a line
brings in). It arrives with a Supply, Pack, bins and Dock in place and empty
slots, ready to rearrange with Edit floor before the shift.
The extra contracts arrive at once, on the board you bought it from, the way buying an assembler
brings its crates contract. Two lines is the most for now, so the board never holds more than eight
offers: each line's worth is a Small and a Large of one color, a red side contract, and crates. There's
one crates offer per line that has an assembler. A line that has no machine for a contract can't
take it, and its slot says so ("Needs paint", "Needs an assembler") like "Already has red". (All Mark's
calls. Pam's mocks: `/mnt/project-files/review/lines-section/`, waiting on Mike.)

**Machines and the floor editor with two lines** (Mark's rules, Pam's mocks in
`/mnt/project-files/review/two-line-floor/`, 2026-12-24; waiting on Mike). Buying doesn't change: a machine goes to storage, and where you place it decides its line, so
there's no line to pick in the shop.
- **One storage for the business.** Edit floor shows both lines side by side with one "In storage" list.
  You drag a machine onto a free slot on either line, or from one line to the other, and dropping it on
  another machine swaps them, as today.
- **What came with a line stays with it.** Supply, Pack and the bins move around their own line only.
  Machines you bought can go anywhere. The Dock and desk are bolted down. Picking up Supply, Pack or a
  bin dims the other line; held over it, a red tag says "Supply stays on Line 2", and letting go puts
  it back.
- **Two of each per line.** That's exactly a line's eight slots: Supply, Pack, two bins, two paint
  machines, two assemblers. Names count within a line, so each line has its own Paint and Paint 2. A
  machine keeps its wear when it moves. A third of a kind gets the red tag "Line 1 already has two",
  unless the drop is a swap that leaves the line with two.
- **Upgrades cover every line.** Bigger bins and the bigger pack table are bought once.
- **A stored machine counts at the board.** A line can take a painted contract if it has a paint machine
  or there's a spare one in storage, and one spare covers one line. New machines you didn't place go to
  the line whose contracts need them at Start.
- **Shop text.** "Machines wait in storage until you place them with Edit floor. Up to two of each per
  line." and "Owned so far: Paint (Line 1), Assembler (in storage)." With one line, today's text stays.

**Which line a robot works on** (same status). Press Schedule, then click the robot's line, with
everything else dimmed. You're only asked the first time: after that, Schedule puts them back on their
line. "Change line" in their chat opens the same pick; Cancel, Esc or a click outside the lines backs
out. Only before Start, like scheduling and Edit floor. A robot who changes line keeps their
instructions and reads them again, since the machines and contracts there are different. The crew list
is grouped under Line 1 and Line 2, each with its pay per shift, and each line's contract tickets sit
above that line. With one line, none of this shows.

**Opening.** Lines and the Foreman skill open in quarter 6, the quarter after the assembler. Line 2
gets an introduction the first time it opens (Pam to design how, within "no guidance in a run":
probably the shop item itself, like the dated shutters, rather than a coach).

## Open questions

1. **Making a foreman, on screen.** That it's a trained skill is agreed; how it looks is Pam's row.
2. **The foreman chat.** How the briefing and what they told the crew read in the conversation; also
   Pam's row.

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

## Later

- What a foreman says when your briefing is vague. That's where the comedy is: they take it
  literally, the same way workers do.
- Lines feeding lines, and routing by talking (ideas.md).
- More floor (buying slots) versus a new line: a new line comes first.
