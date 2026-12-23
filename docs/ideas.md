# Ideas

Every idea for the game, one short entry each, in four piles. Keep this current whenever the
direction changes: move entries between piles, and give every dropped idea a one-line reason. The
shape of the long-term game is in [progression-design.md](progression-design.md); reasons and
evidence are in [decisions.md](decisions.md). GitHub issues are only for concrete work that's ready
to build, and bugs. (Older idea issues 1 to 13 aren't kept up to date; this file is.)

---

## Now

What's being built.

- **Making your words matter.** A shift's result should trace back to what you told the crew: only
  you change instructions, thinking can't widen them (decision 36), dry run before the shift (decision 37).
- **The quarter sandbox.** A quota, a few shifts and a budget on one floor, to prove the
  money-against-crew tension (decision 35). Built as level 6.

- **A pause button.** Shifts feel too short to fix mistakes, partly because typing a message takes
  a person a while. A plain pause you can use as often as you like. Built; Mike: "works well". Not doing:
  speed-up controls (thinking can't speed up, so the same shift would play out differently), a
  limited number of pauses (one more thing to keep in mind), slower shifts (boring).

- **A first contract loop.** Level 7, "Your business", on level 6's floor. Each quarter you pick
  several contracts from a board, one per color, all due at the end of the quarter's shifts (1 early on, 3 later; decision 103).
  Money carries over, a shop sells machines, and you can borrow from the lender, who takes 10% of
  every finished contract until you've paid him back (decisions 53, 54, 58, 61). A forecast before
  each quarter shows what it does to your money. Prototype, to see if choosing contracts and buying
  machines is fun before building more.

- **Training and a growing crew.** Built in level 7 (decisions 56, 58): three robots to recruit
  each quarter, and training skills or traits for $20. Your business starts with just you
  (decision 95); between quarters you take on more robots for a one-time fee and train skills for $50
  each. Every skill adds $5 a shift, and a robot's third skill adds $20 more, so one robot who can do
  everything costs more than a crew (the "Bolt does everything" problem). Later: experience making
  training cheaper (issue #4), a hiring pool that changes between quarters.

- **The floor editor** (decision 85). During scheduling, drag the machines you own around the
  floor, and place new purchases yourself. Supply moves like a machine (it can't go into storage);
  the Dock and your desk stay put (decision 88). Layout decides how
  far robots walk, so it's a real choice about throughput. The floor is a fixed grid of slots, and
  you can own two of the same machine ("Paint 1", "Paint 2"; decision 86). A machine you've bought waits
  **In storage** until you place it. Flow approved as mocked (Mike, 2026-11-18); no assembler art
  yet.
- **The assembler** (decision 85). A new machine and skill: one box each of red, blue and green
  goes in, and one crate (a bigger package holding the three) comes out and ships at the Dock.
  Every crate is that same mix (decision 86). Contracts can ask for crates. It's the first
  step toward lines feeding lines.
- **A main menu and saves** (decisions 95, 102). Continue, New Run, Load and Tutorial replace level
  select. The tutorial is levels 1 to 4 (walk, pack, instruct a robot, paint and service); the first
  New Run plays it with Skip Tutorial. A run starts with just you, no crew. Each run is a save named
  by its business and your name from the license ("Clank & Sons · Mike"; Mike, 2026-11-18: "the
  company name and your name is the name of the save"), saved by itself, in localStorage for now.
  Load is a filing cabinet; Delete shreds the file. Built 2026-12-04.
- **Sound** (decision 97). Footsteps, wheels for Fast robots, pickups and put-downs, each machine,
  a bell for a delivery and a honk for "not ordered", the shift whistle. Made from code
  (`tools/sounds.mjs`), judged on the soundboard (https://claude.ai/artifact/HCwACg6yNcWPWWdFb8rtGH). Waiting
  on Mike's ear. Later, if wanted: sounds for the paperwork (the license stamp, the quarter recap's
  stamps, the newspaper landing), a volume slider, music.

## Next

Agreed direction, not built yet. Roughly in roadmap order.

- **The board opens a section at a time** (decision 94). Q1 contracts, reputation and the floor
  editor; Q2 Recruit; Q3 Machines; Q4 Training; Q5 on, the assembler and crates. Locked sections
  are dated shutters, boards 1 and 2 have no side contract, and the lender peeks out beside
  anything out of reach, with a permanent Borrow spot by Funds (decision 100). Approved as mocked (Mike, 2026-11-21).

- **Teach the pause.** Players need to learn they can pause and fix things. For example, a
  tutorial moment where something goes wrong and the coach says to pause and sort it out.
- **Something better than widgets (open).** Mike: "widgets are stupid. Boxes of widgets are stupid."
  The mechanics stay (a raw item, a machine that turns it into a variant, assembling three into
  one); the thing changes. Candidates: robots building toy robots (heads, bodies, paint jobs); a
  donut shop (plain rings, glaze flavors, boxes of three); sneakers (blanks, dyed colorways, pairs
  boxed); skateboards (decks, printed graphics, complete boards); coffee (beans, roasts, gift sets);
  potted plants (pots, glazes, planters). Not decided.
  Mike's favorite so far: you start out making small odd gadgets that don't obviously look robotic,
  and as the factory grows the parts become recognizable, until it's clear you're building the same
  robots that work in your factory. "it's just one big pyramid scheme or something."
- **Crew variety through mechanics.** Robots differ by skills and attributes, not personality.
- **Contracts.** A board of offers: what, how many, deadline in shifts, pay, machines needed. You
  pick which to take; some can't be done in time with what you have. You choose your difficulty.
  First version built (decision 53). Later: several at once, late pay, how often the board refreshes.
- **Money comes in.** Contracts pay. Wages, recruiting, training, machines and loan repayments go
  out. You can't start a shift you can't pay for.
- **The lender.** The dollar-eyed robot lends you money at the board for a flat 10% fee (borrow
  $100, pay back $110; decision 89); each loan takes 10% of every contract you finish until it's
  paid, so two loans take 20%. Built (decisions 61, 64). Open: what happens when you can't pay him
  back, and whether loans get pricier the more you owe.
- **How a run ends.** Endless (decision 69): you keep going, the contracts get crazier, and
  eventually you go under. Open: how the game scales bigger without piling up new concepts.
  Foremen will be one first-class concept; something more flexible may come later.
- **Reputation** (decisions 78, 79; built, decision 81). Three pips; a missed contract of any size loses a whole pip, a
  shipped Large wins back two thirds and a shipped Small or side contract a third. Lower reputation means the board offers smaller quotas for
  less pay (80% at 2 pips, 60% at 1, 40% under 1), so you can recover. At zero, no client will sign
  with you and the run ends; at one pip and below the board warns you in red (decision 84). Mike:
  "Fast to lose, slow to regain."
- **Buying equipment.** Machines are things you buy, one at a time, each tried by hand first.
- **Equipment attributes.** Wear (a pricier machine that wears half as fast saves repair labor;
  built as the Sturdy paint machine, decision 53), speed, capacity. A trade-off between up-front cost and labor every shift.
- **Upgrading machines.** Started: a bigger pack table and bigger bins are on sale (decision 58). Mike: "we should be able to upgrade machines ... the durability and the
  capacity, like the inventory space of it." Improve a machine you own (wears slower, holds more)
  instead of only buying a different one.
- **Escalating contracts.** Past the last hand-written board only pay grows, so an endless run
  never forces you to grow. Generate boards with bigger quotas, two painted colors at once and
  sometimes fewer shifts. Queued after the floor editor and the assembler, which give the factory
  room to grow (decision 85).
- **Buying more floor.** More slots on the grid, so the floor grows with the business (Mike: "buying
  slots later is a good idea. I like that"; decision 86).
- **Buying a whole line or another factory.** Later (Mike: "Might get tricky later when we have
  multiple factories and also have to think about how we buy another factory and all that, but
  we'll think about that later").
- **Lines feed lines.** Stages of one product: Line A paints and boxes, Line B builds mixed crates,
  Line C ships. A mistake upstream starves the line downstream.
- **Routing by talking.** Anything flexible about routing (shared supplies, overflow, which source a
  line pulls from) is told to a foreman in words, never drawn.
- **Foremen** (being designed: `docs/foreman-design.md`, decisions 104, 105; they run their line themselves). A robot you promote to run a line writes its crew's instructions from your briefing.
  You debug by opening a robot, reading what its foreman told it, and correcting the foreman. Scale
  forces it (you can only talk to one robot at a time), not a rule.
- **Foremen's standing instructions.** How a foreman manages ("tell me early when a deadline's at
  risk"). Your corrections can become new lines, so a mistake doesn't come back.
- **A drop-in link** (decision 104). `?dropin=<name>` starts a run at a later quarter with money,
  crew, machines and instructions in place, so Mike can playtest scale. Built with foremen.
- **Experience.** Shifts worked, shown on the card (issue #4).

- **Loose ends from the facelift playtest** (2026-12-23, not built; rules, not looks). Mark's
  recommendation on each; only the lender one needs Mike.
  - A painter told to paint while the machine is in storage says they lack the skill, and placing it
    doesn't clear the error. Fix: they say the machine isn't on the floor yet, and placing it makes
    them read their instructions again.
  - A robot stuck at a worn-out machine still says "Working". Fix: "Waiting for service", on the crew
    chip and the tag over the robot.
  - Taking a robot off for a shift loses their instructions. Fix: they keep their instructions and chat
    for the run, and get the usual check against the new contracts when they come back.
  - Between shifts you can be a few dollars short of Start with no lender in reach. Mark's pick: the
    lender leans in beside the "you're short" line before Start, same loans and same limit. This
    loosens "loans stay a board thing" (decision 100), so it waits for Mike.
  - Leaving mid-shift restarts the shift without saying so. Fix: keep the rule and say it by the Main
    Menu button ("This shift starts over when you come back").

## Maybe

Ideas worth keeping that aren't planned yet.

- **A retired mentor.** An old robot, retired from the floor, who gives you advice. He could replace
  the generic tutorial coach and deliver lessons like "pause and fix it". A counterweight to the
  dollar-eyed lender.
- **Symmetry.** Where it isn't silly, what you do to robots under you was done to you first.
- **Moving robots between lines.** Transfers between your own lines once you have several.
- **Supplies that run out.** The supply never runs out for now (decision 57). Later it could be
  something a line runs out of, with refills to plan for.
- **Titles as flavor.** "Line lead", "Plant manager" handed out at milestones, changing nothing.
- **Disruptions.** Supply delays, rush contracts, a robot out sick. Later and not core; they land
  where you can plan around them, never mid-decision.
- **Hiring by interview.** Talk to candidates; what they say hints at what they're like (issue #7).
- **Morale and quitting.** Underpaid or passed over robots complain, then give notice (issue #5).
- **Long-term memory.** Robots remember past shifts and how you treated them (issue #2).
- **Veterans know how you work; onboarding and policies.** A robot keeps its chat history, so a
  veteran knows roughly how you like things done and a new recruit needs it explained. Onboarding
  could be a late skill, or a foreman ability: the robot reviews its own chat history and passes on
  what's particular to how you run things. Policies are standing rules for the whole factory or a
  line, which every worker gets. They'd die at the end of a run, so keep a **policy bank** that
  persists between runs and lets you pick policies instead of typing them again. Mike: "Maybe we
  could allow people to have like a bank of policies so they could easily just select from them
  rather than having to type their own every time."
  Pam's UX take: policies are short lines in your own words on a notice board that sits on the
  floor (a factory board, and one per line later), never a settings screen. Any line you've typed,
  in a chat or on the board, gets a one-click "Save to bank"; at the start of a run, or any time,
  the bank opens as a plain checklist of saved lines, and ticking one pins it. Keep it a flat list
  you edit in place (no folders, categories or forms), and when a robot acts on a policy its chat
  says so, so you can see a policy working.
- **Long-term storage for meta progression.** A single run can live in the browser's
  localStorage, but anything kept across runs (unlockable skins, challenges, trophies, the policy
  bank) needs storage that lasts, and localStorage doesn't last forever. Options: localStorage for
  now, then cloud saves, or a standalone app, maybe on Steam. Long-term; Mike: "We don't have to
  worry about that right now."
- **Temperaments.** Independence and confidence decide whether a robot asks before changing its own
  instructions (issue #1).
- **The Strong attribute.** Carries two at once. Agreed, not built.
- **Worker personalities.** Late polish only; mechanics first.
- **Story and writing.** Not yet. Mike: "Story comes during the polish phase once mechanics are
  ironed out."
- **Looks that hint at personality.** Instead of a bio, a robot's appearance shows its quirks. A
  library of parts and accessories (little articles of clothing and the like); the model generates
  a personality and picks parts to match. Mike: "Ooh, I like the idea of hats": personality on
  the head (hats), skills on the body (tools). Open: whether that still gets crowded.
- **Bring Smart back once thinking matters.** Smart (a bigger thinking budget) was cut because
  robots rarely run out of thoughts (decision 93). It returns if shifts get enough surprises (rush
  orders, contracts that change mid-quarter, a crowded floor) or for foremen.
- **A fast decision model for acting, Haiku for talking** (issue #13). A model like JEV picks
  each robot's next actions from the floor state; Haiku only talks. Not now: the compiled program
  already picks actions instantly and for free, and it's what makes a shift traceable to your words
  and testable in the dry run (decisions 36, 37). A decision model can't read your instructions, so
  it would act on something other than what you said. Thinking is rare because little surprising
  happens, not because it's slow, so a faster brain wouldn't make a thinking trait matter. Worth revisiting if
  robots end up needing to react in real time to lots of surprises; first cheap step then is the
  API backend with thinking off (about 2 s a call instead of 4 to 5).
- **Recovering from problems.** Time controls, clear alerts, buffers, one-click cleanup (issue #10).
- **Challenge mode.** Write the robots' programs yourself, no model during the shift (issue #11).
- **Difficulty settings or challenges.** In the default game, quota and pay both drop with
  reputation, which is forgiving. A challenge keeps quotas rising as usual while pay still drops,
  so a miss really hurts. Mike: "that's for later though" (decision 78). Another challenge,
  **Credit score**: with low reputation the lender takes a bigger share per loan. Mike: "should we
  also have the lender take more of a percent at once for low reputation? maybe a challenge mode
  thing called 'credit score'". Kept out of the default game, which is meant to be forgiving.
- **The business side.** Competitors, stock (issue #8). Probably post-game at most.
- **Talk to robots by voice.** Push-to-talk dictation instead of typing, so you can manage on the
  fly (typing is slow, which is half of why a shift feels short). Options: the browser's speech
  recognition, a local Whisper, or a cloud speech-to-text.
- **A free mode or a fallback model.** Nemotron 3.5 Super (free on OpenRouter) nearly matched Haiku,
  but free models allow 50 requests a day without credits; DeepSeek V4.1 Flash matched it and costs
  a third less (decision 66).
- **A cheaper simulation for far-away lines,** if a big floor gets slow.

## Dropped

Each with the reason.

- **A live "on pace / 2 short" label during the shift:** the ticket's fraction already shows
  progress, and a pace assumes orders get filled evenly and in parallel, which often isn't true
  (Mike, 2026-11-17).
- **An investor who takes a cut of everything:** a lender you choose to borrow from instead; you
  start with your own money (decision 61).
- **The ending: buy out the investor, and a post-game as owner:** "We could just drop the buyout
  the investor ending. This is going to be a roguelike anyway, probably." (decision 62). Issue #14
  is left open but no longer matches.
- **A long career mode:** "I don't think I'm gonna wanna do game design for a whole career mode"
  (decision 62).
- **The belt for raw widgets:** "I don't want the belt anymore right now, for raw materials at
  least." A supply that never runs out replaces it (decision 57).
- **Deliberately dumb workers** (mishearing, fumbling, seeing only their station): frustrating, not
  funny; workers follow clear instructions (decision 3).
- **Random jams:** randomness after you've decided can only be reacted to; replaced by predictable
  wear (decision 18).
- **Stars:** replaced by shift clocks, then quotas, then contracts (decision 25).
- **A corporate ladder of ranks** (Floor hand, Line lead, Supervisor, Plant manager, Director):
  higher ranks turned into a different, managerial game (decisions 42, 44).
- **The Shift supervisor rank:** "feels like it shouldn't exist" (decision 40).
- **Grades and promotion credits:** the money already said how well you did (decision 39).
- **Buying your promotion:** no ranks anymore (decision 44).
- **A "capital" fund, and spending savings on your own little house:** replaced by buying
  promotions, then by buying equipment (decisions 38, 39).
- **A boss who sets your quota and budget:** replaced by contracts you choose and an investor (decision 49).
- **Budget only goes down, no revenue:** right for a line lead under a boss, wrong for an owner
  (decision 49).
- **A plant dashboard of lines and bars:** a spreadsheet simulator (decision 42).
- **Shared resources between lines with conflicts at your desk:** managerial, and repairs belong to
  the line (decision 41).
- **Repairs as a plant-level concern:** "a line manager should manage repairs" (decision 41).
- **Meeting foremen between shifts only:** too far from the floor (decision 42).
- **Factory building and wiring:** Mike didn't want a factory-builder; pre-wired bays instead
  (decision 46). Reversed by decision 85: you now arrange the machines you own.
- **Grinding money in the tutorial levels:** the tutorial teaches mechanics; money is long-term (decision 7).
- **JSON rules, or a Lisp, as the worker language:** JavaScript subset was more correct (decision 16).
- **Apple's on-device model or a decision model:** couldn't plan, or couldn't talk (decision 1).
  The hybrid (decision model acts, Haiku talks) is under Maybe.
- **Freezing game time while a robot thinks:** "really awkward, and really bad for the pacing";
  a plain pause instead.
- **A dock per contract, with robots told which dock to use** (and the fallback, earliest deadline
  first): several contracts are now picked per quarter with one deadline and no overlap, so a box
  only ever counts for one contract. Mike: "The fewer decisions that workers have to make ... the
  better right now" (decision 54).
- **One idea per GitHub issue:** issues went stale as the design moved; this file replaces them.
