# Progression design

Status: **proposal, partly built.** Level 7, "Your business", is a playable prototype of the loop:
a board of contracts each quarter, money carrying over, recruiting, training, machines and a lender
(decisions 53 to 61). This doc is the shape of the long-term game and stays short. Each idea in it,
with detail and open questions, is an entry in [ideas.md](ideas.md). Reasons and evidence are in
[decisions.md](decisions.md). Mocks are rough and live in [`mocks/progression/`](mocks/progression/).

## Principles

- **You never leave the floor.** At every size, the game is giving robots instructions and seeing
  what they do with them. Mike: "When it gets too managerial, it becomes a spreadsheet simulator."
- **Arrange your own floor** (decision 85, replacing "no factory building"). During scheduling,
  before a shift, you drag the machines you own around the floor and place new ones you buy.
  Layout sets how far robots walk. Instructions are still the main thing you build; how several
  factories, or buying one, would work comes later.
- **You choose your difficulty** by which contracts you take.
- **Delegation comes from scale, not rules.** You can only talk to one robot at a time; a big
  enough factory makes foremen the obvious move.
- **It's a roguelike (probably).** Mike: "This is going to be a roguelike anyway, probably. I don't
  think I'm gonna wanna do game design for a whole career mode." A run is a string of quarters with
  contracts that keep getting harder; between them you get a few choices, not everything. Runs
  are endless: the contracts get crazier until you go under. Mike: "do the typical roguelike thing
  where you keep going and the contracts get crazier and eventually they'll die."
- **Mechanics first, story later.** Story and writing come in the polish phase, once the mechanics
  are settled.
- **Identity: cute, industrial, almost slapstick** (decision 80). The business license and its
  stamp, the newspaper headlines at the end of a run, and rubber stamps on the quarter recap set
  the tone: official paperwork and factory things, with a cute, slapstick charm. Mike: "let's lean
  more into this going forward, it'll be good for charm and personality and identity."

## The game

![The board between quarters in level 7: contracts, the lender, recruit, training, machines](mocks/progression/12-board.png)

You run your own small factory business. You start with a little money of your own. The
dollar-eyed robot from the favicon is a **lender**: borrow from him at the board for a flat 10% fee
(borrow $100, pay back $110), and each loan takes 10% of every contract you finish until it's paid back (two loans, 20%). Your money
is the quarter's budget; wages come out of it as the shifts run.

**The board opens a section at a time** (decision 94). Each section opens the quarter its first
contract needs it: Quarter 1 contracts, reputation and the floor editor; Quarter 2 Recruit; Quarter 3
Machines (the first painted contract needs a paint machine); Quarter 4 Training; Quarter 5 on, the
assembler and crate contracts. Locked sections are closed shutters with a date ("Hiring hall opens
Quarter 2"). Boards 1 and 2 have no side contract, since you can't paint yet. Quarters start short and loose
and ramp up (decision 103): quarter 1 is one shift and 3 boxes by hand, quarter 2 one shift you can
make alone but a robot makes quicker, quarter 3 two shifts, and from quarter 4 three shifts that
you barely make. The lender peeks
out beside anything in the shop that's out of reach (counting the funds left after crew pay for the
contracts you've picked), and always has a Borrow spot by Funds, so you can borrow even when you
can afford everything (decision 100). Between shifts he also leans in when you can't cover your
crew's pay, never during a shift (decision 111).

**Starting a run** (decision 95). The game opens on a menu: Continue, New run, Load, Tutorial.
The tutorial teaches walking, packing, instructing a robot and painting; the first New run plays it
(with a Skip button), and after that a run starts straight at the license with no guidance. You
start alone: quarter 1 is you on the floor by hand, and robots come once Recruit opens in quarter 2.
Each run is its own save, named from the license and saved automatically.

**The loop (built in level 7):**
1. **Pick contracts** for the quarter from the board: one color in a Small or Large size, and a side
   contract in another color. All of a quarter's contracts are due at its end and never share a
   color, so every box counts for exactly one contract. Take too much and some won't ship in time.
   Before you start, the board shows what the quarter does to your money if everything ships.
2. **Run shifts** on the floor: schedule your crew, give instructions, watch, fix. Wages tick.
3. **Get paid** at the end of the quarter for every contract that shipped in full.

**Reputation (built; decisions 78, 79, 81, 84).** Three pips. A missed contract of any size loses a
whole pip, but never below zero. A shipped Large wins back two thirds, a shipped Small or side
contract a third. Reputation sets the board: offers are 100%, 80%, 60% and 40% of size and pay at
3, 2, 1 and under 1 whole pip, which gives you room to recover and train up. At zero no client
will sign with you, and the run is over. That's the only way a run ends; going broke just means
working shifts alone and missing contracts. At one pip and below the board turns red and warns
that one more miss ends it.
4. **Shop between quarters**, three choices of each: recruit a robot (a cheap blank one to train,
   a skilled one, or a pricey expert), train skills and traits, buy machines. Borrow if you need to.

**Growth (not built).** Contracts pay for robots, then machines, then a second line that turns the
first one's output into something bigger: Line A paints and boxes, Line B builds mixed crates, Line
C ships. A mistake upstream starves the line downstream. You buy a line in
the shop, and each contract you take goes to one line (decision 112).

**Foremen (not built).** Past two lines, you can't keep up talking to every robot, so you promote
one to run a line. You brief the foreman; the foreman writes their crew's instructions, which you
can read on each robot's card. When something breaks, you trace it to what the foreman said and
correct the foreman. Same game, one more robot between your words and the work. Being designed in
[foreman-design.md](foreman-design.md) (decision 104), with a drop-in link to playtest scale.

![A foreman shift](mocks/progression/10-foreman-shift.svg)

## Biggest open questions

1. **Whether reputation's numbers feel right in play.** Built at 20% per pip (decision 81). To
   watch: whether a clean Large + side quarter (a whole pip back) makes recovery too fast.
2. **How to scale bigger.** Foremen will be a first-class concept, and there's only room for a few
   of those. Something more flexible may come later; not yet (decision 69).
3. What happens to a contract that's late? (Now: it pays nothing.)
4. What the lender does when you can't pay him back.

The rest are with each idea in [ideas.md](ideas.md).

## How we got here (2026-11-17)

One evening, several shapes: a corporate ladder of ranks under a robot boss (dropped: higher ranks
became a different, managerial game), then one boss and a growing factory with quotas (dropped for
contracts you choose, which are more tycoon), then contracts, equipment and an investor. Building
level 7 turned the investor into a lender you choose to borrow from, dropped the buy-out ending,
and settled on a roguelike. Decisions 38 to 46 and 49 to 62 have each step; the dropped ideas are
listed with reasons at the bottom of [ideas.md](ideas.md).
