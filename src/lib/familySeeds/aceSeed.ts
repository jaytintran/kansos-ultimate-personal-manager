import type { FamilySeedPack } from "./types";

export const ACE_DOMAINS = [
  "Writing, Storytelling & Persuasion",
  "Strategic Thinking & Decision Models",
  "Personal Finance, Investing & Wealth Building",
  "Design Eye, Visual Craft & Taste",
  "Sales, Negotiation & Leverage",
  "Rapid Learning, Research & Knowledge Systems",
  "Leadership, Execution & Life Operations",
] as const;

export const ACE_SEED_PACK: FamilySeedPack = {
  id: "ace-of-all-trades-v1",
  family: "Ace of All Trades",
  title: "Ace of All Trades Polymath & Leverage Pack",
  practiceHeading: "In Practice:",
  domains: ACE_DOMAINS,
  skills: [
    // 1. Writing, Storytelling & Persuasion (6)
    {
      id: "lu-ace-wrt-parent",
      name: "Clear Writing & Executive Clarity",
      domain: "Writing, Storytelling & Persuasion",
      tier: "Foundation",
      levelReason:
        "Clear writing is clear thinking made visible. It multiplies your leverage across emails, memos, pitches, documentation, and public ideas every single day.",
      what: "Executive clarity strips bloated throat-clearing down to bottom-line-up-front structure, concrete active verbs, short varied sentences, and visual scannability so busy readers grasp your point and next action within ten seconds.",
      when: "Apply it to every stakeholder message, proposal, essay, project brief, and personal journal reflection. Reserve slower lyrical prose strictly for creative pieces.",
      why: "People routinely mistake confusing writing for confused thinking. Sharp writers get approved faster, win more arguments without meetings, and scale their voice asymmetrically online.",
      practice:
        "Take your next important email or memo and cut 30% of the words after drafting—move the exact ask or recommendation straight into sentence one, and trim every 'just wanted to' or passive verb.",
    },
    {
      id: "lu-ace-wrt-bluf",
      name: "BLUF Structure & Tight Editing",
      domain: "Writing, Storytelling & Persuasion",
      tier: "Foundation",
      parentId: "lu-ace-wrt-parent",
      levelReason:
        "Putting the conclusion first and cutting filler transforms mediocre drafts into crisp high-status communication in minutes.",
      what: "Bottom-Line-Up-Front (BLUF) leads with decision, context, or key insight, followed cleanly by supporting reasons, trade-offs, and exact next steps. Editing reads aloud to catch clunky rhythm and hidden bloat.",
      when: "Use it inside async workplace updates, investment memos, client recaps, and escalations where readers scan rapidly on phones or between calls.",
      why: "Respecting a reader's time earns instant credibility. Clear decisions rarely sit buried in paragraph five waiting for someone to read them.",
      practice:
        "Write one weekly recap using strictly three labeled blocks: Outcome/Headline, Why It Matters (3 bullets max), Next Step + Owner. Read it out loud once before hitting send.",
    },
    {
      id: "lu-ace-wrt-copy",
      name: "Persuasive Copy & Audience Psychology",
      domain: "Writing, Storytelling & Persuasion",
      tier: "Intermediate",
      parentId: "lu-ace-wrt-parent",
      levelReason:
        "Once prose is crisp, understanding reader desire, friction, and proof turns plain words into offers that convert.",
      what: "Persuasive copywriting frames ideas around the reader's lived problem—sharp hooks, vivid specific outcomes, honest objection handling, proof markers, and zero-friction calls to action—using plain human language over hype.",
      when: "Deploy on landing pages, cold outreach, fundraising decks, newsletters, job pitches, or product launch notes.",
      why: "Even brilliant products and ideas die silently when explained in vague jargon. Framing value clearly unlocks distribution without spending extra dollars.",
      practice:
        "Rewrite one headline or pitch bio three ways: focus version A on the concrete pain removed, version B on the vivid after-state, and version C on quantified proof—test which pulls more replies.",
    },
    {
      id: "lu-ace-pub-parent",
      name: "Public Speaking & Narrative Arcs",
      domain: "Writing, Storytelling & Persuasion",
      tier: "Intermediate",
      levelReason:
        "Moving from clear written arguments to live room command multiplies trust during presentations, pitches, and keynotes.",
      what: "Narrative speaking organizes talks around a single thesis supported by contrast (what is vs. what could be), concrete stories, stripped-back slides, vocal pacing, and crisp closing calls to action.",
      when: "Use it in team all-hands, client pitches, podcasts, workshops, weddings, and recorded video essays.",
      why: "Audiences rarely remember bullet lists; they remember vivid tension and clear takeaway frames. Strong speakers earn disproportionate trust and authority rapidly.",
      practice:
        "Record a 3-minute talk answering one core question with zero bullet-stuffed slides—open with a surprising observation, share one specific story, and close on one memorable sentence.",
    },
    {
      id: "lu-ace-pub-rhet",
      name: "Rhetorical Devices & Framing Mastery",
      domain: "Writing, Storytelling & Persuasion",
      tier: "Mastery",
      parentId: "lu-ace-pub-parent",
      levelReason:
        "Precision language—analogy, contrast, reframing—lets you move skeptical rooms without raising volume.",
      what: "Rhetorical mastery uses clean analogies to bridge complex concepts, strategic reframing to shift perspective on objections, rule-of-three cadence, and understatement so arguments stick verbatim in listeners' minds.",
      when: "Deploy during executive debates, investor Q&As, high-stakes speeches, and thought-leadership essays.",
      why: "Whoever defines the frame and vocabulary of a problem usually owns the winning solution.",
      practice:
        "Before your next pitch or debate, craft one vivid everyday analogy that explains your hardest concept in under 15 words, and test it on someone outside your field.",
    },
    {
      id: "lu-ace-pub-crit",
      name: "Steel-Manning & Argument Clarity",
      domain: "Writing, Storytelling & Persuasion",
      tier: "Foundation",
      parentId: "lu-ace-pub-parent",
      levelReason:
        "Arguing honestly against the strongest version of a rival view builds immediate intellectual respect and catches blind spots early.",
      what: "Steel-manning reconstructs the opposing viewpoint fairly—even sharper than its owner might—before offering your counterpoint, avoiding cheap strawmen, ad-hominem tangents, and emotional reactivity.",
      when: "Apply during strategy reviews, contentious team discussions, political/philosophical debates, and self-critique memos.",
      why: "People immediately disarm when they feel deeply understood. Steel-manning either convinces skeptics gracefully or saves you from defending a flawed thesis publicly.",
      practice:
        "In your next disagreement, open with: 'Here's the strongest version of your concern as I understand it—did I miss anything?' before introducing your own counter-argument.",
    },

    // 2. Strategic Thinking & Decision Models (6)
    {
      id: "lu-ace-str-parent",
      name: "Mental Models & First-Principles Thinking",
      domain: "Strategic Thinking & Decision Models",
      tier: "Foundation",
      levelReason:
        "Borrowing proven cross-disciplinary models lets you dissect unfamiliar domains faster than narrow specialists locked in habit.",
      what: "First-principles reasoning strips problems down to indisputable facts, physical constraints, and unit incentives—bypassing inherited 'we've always done it this way' analogies—reinforced by core models like inversion, second-order effects, and Pareto leverage.",
      when: "Use it when launching new ventures, pricing offers, debugging broken systems, allocating time, or evaluating bold career bets.",
      why: "Reasoning by analogy copies everyone else's ceiling and blind spots. Decomposing cleanly reveals asymmetric paths hidden in plain sight.",
      practice:
        "Pick one stubborn bottleneck this week and apply inversion: list the five exact actions guaranteed to make this fail miserably, then systematically eliminate those failures first.",
    },
    {
      id: "lu-ace-str-pareto",
      name: "Leverage Identification & Ruthless Prioritization",
      domain: "Strategic Thinking & Decision Models",
      tier: "Foundation",
      parentId: "lu-ace-str-parent",
      levelReason:
        "Busy effort creates exhaustion; isolating the vital 20% creates disproportionate life momentum.",
      what: "Leverage prioritization distinguishes high-impact compound moves (building reusable assets, acquiring rare skills, fixing root bottlenecks) from low-yield busywork—killing, automating, or delegating the noisy tail.",
      when: "Run weekly during Sunday planning and every morning before touching reactive messages.",
      why: "Equal hours produce wildly unequal outputs. Focusing intensely on one bottleneck shift beats polishing ten minor side tasks.",
      practice:
        "At the top of Monday's list, write the single outcome that—if completed cleanly—would make the entire week a win. Protect the first 90 focused minutes each morning strictly for it.",
    },
    {
      id: "lu-ace-str-prob",
      name: "Probabilistic Thinking & Expected Value",
      domain: "Strategic Thinking & Decision Models",
      tier: "Intermediate",
      parentId: "lu-ace-str-parent",
      levelReason:
        "Real-world choices rarely guarantee certainty; sizing bets by odds and asymmetric payoff prevents both recklessness and paralysis.",
      what: "Probabilistic thinking assigns honest confidence ranges (e.g., 65% vs. 95%), distinguishes irreversible one-way doors from cheap reversible experiments, and hunts asymmetric bets where downside is capped and upside compounds.",
      when: "Apply across career switches, investments, product bets, partnerships, and health trade-offs.",
      why: "Binary right/wrong thinking punishes good bets with unlucky outcomes and rewards reckless risks that got lucky once. Process-based EV keeps judgment sharp over decades.",
      practice:
        "Keep a simple Decision Journal for big choices: write your estimate, key assumptions, worst-case downside, and reversible escape hatch. Review outcomes honestly six months later.",
    },
    {
      id: "lu-ace-sys-parent",
      name: "Systems Thinking & Feedback Loops",
      domain: "Strategic Thinking & Decision Models",
      tier: "Intermediate",
      levelReason:
        "Seeing second-order ripple effects prevents short-term fixes that trigger worse long-term headaches.",
      what: "Systems thinking maps how stocks, flows, incentives, delays, and reinforcing/balancing feedback loops interact across organizations, habits, markets, and relationships—targeting leverage points rather than surface symptoms.",
      when: "Deploy when recurring problems keep bouncing back after quick fixes, or when designing scalable team processes and personal routines.",
      why: "Linear cause-effect thinking fails inside complex adaptive systems. Understanding delays and perverse incentives reveals why hard pushes often backfire.",
      practice:
        "Sketch a rough loop diagram on paper for one recurring frustration in your life or work—mark where a short-term patch is quietly feeding the next cycle of the exact same problem.",
    },
    {
      id: "lu-ace-sys-premortem",
      name: "Pre-Mortems & Bias Mitigation",
      domain: "Strategic Thinking & Decision Models",
      tier: "Intermediate",
      parentId: "lu-ace-sys-parent",
      levelReason:
        "Smart people rationalize blind spots ruthlessly; structured disconfirmation exposes sunk-cost and confirmation traps early.",
      what: "Pre-mortems imagine a project has already failed catastrophically six months out, then brainstorm concrete root causes before committing resources—countering optimism bias, groupthink, and sunk-cost drift.",
      when: "Run for 15 minutes before major financial commitments, hires, product launches, or relocations.",
      why: "It costs almost zero time to spot a fatal flaw on paper before launch, yet months and thousands to unwind once ego and money are locked in.",
      practice:
        "Before your next major commitment, write three crisp reasons it could fail badly and define one cheap early warning tripwire that tells you to pivot or cut losses immediately.",
    },
    {
      id: "lu-ace-sys-game",
      name: "Game Theory & Incentive Architecture",
      domain: "Strategic Thinking & Decision Models",
      tier: "Mastery",
      parentId: "lu-ace-sys-parent",
      levelReason:
        "Predicting how rational players respond to rules and incentives separates naive planners from master strategists.",
      what: "Game theory analyzes strategic interdependence—repeated games vs. one-shots, commitment credibility, signaling, tit-for-tat fairness, and principal-agent alignment—designing structures where everyone's self-interest pulls toward shared wins.",
      when: "Apply in equity splits, partnership contracts, compensation design, competitive positioning, and multi-party negotiations.",
      why: "Begging people to act against their incentives fails eventually; aligning incentives cleanly scales trust with minimal policing.",
      practice:
        "Whenever evaluating a deal or team rule, ask one question first: 'What behavior does this reward quietly if nobody is watching?' Reshape terms until incentives point the right way.",
    },

    // 3. Personal Finance, Investing & Wealth Building (6)
    {
      id: "lu-ace-fin-parent",
      name: "Cash Flow Mastery & Financial Fortress",
      domain: "Personal Finance, Investing & Wealth Building",
      tier: "Foundation",
      levelReason:
        "You cannot invest or take asymmetric career risks while living one surprise expense away from panic.",
      what: "Financial foundation tracks true monthly burn, automates savings before discretionary spending, eliminates high-interest consumer debt ruthlessly, and keeps 6–12 months of liquid core expenses inside safe high-yield reserves.",
      when: "Establish immediately upon earning steady income and revisit quarterly as lifestyle, family, or business risk changes.",
      why: "A crisp runway buys peace of mind, negotiating power at work, and freedom to walk away from bad clients or toxic environments instantly.",
      practice:
        "Run a 20-minute bank/card audit: calculate exact monthly core survival burn, cancel unused recurring leaks, and automate one fixed payday transfer into reserves and investments.",
    },
    {
      id: "lu-ace-fin-budget",
      name: "Savings Rate, Burn Control & Asymmetric Spending",
      domain: "Personal Finance, Investing & Wealth Building",
      tier: "Foundation",
      parentId: "lu-ace-fin-parent",
      levelReason:
        "Spending intentionally on what genuinely upgrades life while cutting mindless drift compounds wealth rapidly.",
      what: "Conscious spending slashes status-driven clutter and recurring bloat while happily funding high-ROI categories (health, tools, learning, memorable experiences, time savings) inside a disciplined target savings rate.",
      when: "Review monthly or quarterly rather than micromanaging every coffee manually—focus on the big three levers: housing, transport, and food.",
      why: "A high savings rate creates wealth far faster early on than obsessing over tiny investment yield differences, while preserving joy and energy.",
      practice:
        "Define your 'rich-life' top two guilt-free spending categories and ruthlessly trim 25% from everything that does not actively improve health, time, joy, or income.",
    },
    {
      id: "lu-ace-inv-parent",
      name: "Long-Term Investing & Asset Allocation",
      domain: "Personal Finance, Investing & Wealth Building",
      tier: "Foundation",
      levelReason:
        "Cash loses purchasing power silently to inflation; owning productive compounding assets builds true financial independence.",
      what: "Core investing builds a diversified, low-fee portfolio centered on broad equity index funds, appropriate bonds/treasuries/cash buffers, tax-advantaged accounts, and automatic recurring contributions—ignoring short-term headline panic.",
      when: "Execute automatically every payday and rebalance calmly once or twice yearly back to target weights.",
      why: "Simple low-cost indexing outperforms the vast majority of active stock pickers over 15–30 year horizons while consuming almost zero hours or emotional cortisol.",
      practice:
        "Document a one-page Investor Policy Statement listing your exact target asset split, monthly contribution, tax-account waterfall, and rule forbidding panic selling during 30% drawdowns.",
    },
    {
      id: "lu-ace-inv-tax",
      name: "Tax Efficiency & Account Structuring",
      domain: "Personal Finance, Investing & Wealth Building",
      tier: "Intermediate",
      parentId: "lu-ace-inv-parent",
      levelReason:
        "Taxes are typically your largest lifetime expense; legal structuring keeps thousands compounding inside your net worth instead of leaking out.",
      what: "Tax structuring maximizes tax-advantaged retirement/health accounts, optimizes long-term capital gains vs. short-term ordinary income timing, tracks deductible business expenses cleanly, and pairs cleanly with a sharp CPA as income scales.",
      when: "Audit annually during Q4 tax planning and before major equity vests, asset sales, or business entity transitions.",
      why: "Saving 1% in annual tax drag quietly equals hundreds of thousands in extra retirement freedom without taking an ounce of extra market risk.",
      practice:
        "Verify your current contribution waterfall hits tax-advantaged limits cleanly and collect all business/deductible receipts inside one clean folder automatically year-round.",
    },
    {
      id: "lu-ace-inv-asym",
      name: "Income Expansion & Equity Ownership",
      domain: "Personal Finance, Investing & Wealth Building",
      tier: "Intermediate",
      parentId: "lu-ace-inv-parent",
      levelReason:
        "Defense caps downside, while offense—high-income skills and equity ownership—accelerates wealth by decades.",
      what: "Ownership strategy shifts gradually from strictly renting out hours toward earning upside tied to output, IP, business equity, digital leverage, or high-margin consulting alongside core compounding investments.",
      when: "Layer in once personal cash flow is stable and core marketable craft is sharp enough to solve expensive problems reliably.",
      why: "There is a hard floor on how much you can cut, and virtually no ceiling on what rare skill paired with ownership can generate.",
      practice:
        "Map one concrete move this year that raises your economic leverage—negotiating equity/bonus alignment, packaging a repeatable productized offer, or acquiring a higher-paid rare skill.",
    },
    {
      id: "lu-ace-inv-risk",
      name: "Risk Sizing, Concentration & Estate Basics",
      domain: "Personal Finance, Investing & Wealth Building",
      tier: "Mastery",
      parentId: "lu-ace-inv-parent",
      levelReason:
        "Protecting accumulated wealth from ruinous blowups, lawsuits, or messy estate surprises matters most once assets grow meaningful.",
      what: "Wealth preservation caps speculative bets to a strict small sleeve (e.g., 5–10%), monitors single-stock/employer concentration risk, layers core insurance (umbrella, term life if dependents, disability), and maintains clean wills/beneficiaries.",
      when: "Audit annually and immediately after marriage, kids, home purchase, or major liquidity milestones.",
      why: "Getting rich requires focus and risk; staying rich requires humility, diversification, and ironclad downside protection.",
      practice:
        "Verify beneficiaries on every brokerage/retirement account today, ensure adequate liability coverage, and cap any high-risk speculative sleeve firmly inside written percentage rules.",
    },

    // 4. Design Eye, Visual Craft & Taste (5)
    {
      id: "lu-ace-des-parent",
      name: "Visual Hierarchy, Spacing & Typography",
      domain: "Design Eye, Visual Craft & Taste",
      tier: "Foundation",
      levelReason:
        "Good taste is trainable—and immediately elevates everything you ship, from pitch decks and websites to living spaces and photography.",
      what: "Visual hierarchy directs the viewer's eye effortlessly using deliberate contrast in scale, weight, alignment, generous whitespace, and disciplined font pairing (usually 1–2 families max) so meaning reads instantly without clutter.",
      when: "Apply whenever building slides, resumes, Notion docs, product interfaces, posters, or room layouts.",
      why: "People subconsciously equate visual polish with competence and reliability. Clean restraint signals mastery far louder than loud gradients and crowded noise.",
      practice:
        "Redesign one messy slide or document page: remove 30% of visual clutter, align every element to a strict grid edge, double outer margins, and enforce one unmistakable focal point.",
    },
    {
      id: "lu-ace-des-color",
      name: "Color Restraint, Lighting & Composition",
      domain: "Design Eye, Visual Craft & Taste",
      tier: "Foundation",
      parentId: "lu-ace-des-parent",
      levelReason:
        "Restrained color palettes and clean light direction make amateur work suddenly look intentional and cinematic.",
      what: "Color and composition follow simple timeless ratios (60% neutral base, 30% secondary tone, 10% accent), readable luminance contrast, rule-of-thirds framing, and directional natural light rather than flat harsh glare.",
      when: "Use inside photography, slide decks, personal spaces, brand identity, and wardrobe pairing alike.",
      why: "Loud competing colors create visual anxiety and cheapen value. Harmonious calm palettes pull focus immediately toward content and craftsmanship.",
      practice:
        "Take five quick phone photos today turning off overhead bulbs near a single window; frame subjects cleanly off-center against uncluttered backgrounds and notice the instant upgrade.",
    },
    {
      id: "lu-ace-des-taste",
      name: "Curating Taste & Reference Libraries",
      domain: "Design Eye, Visual Craft & Taste",
      tier: "Intermediate",
      parentId: "lu-ace-des-parent",
      levelReason:
        "Taste grows faster by dissecting why great artifacts work than by passively scrolling trends.",
      what: "Active taste curation builds organized inspiration boards across architecture, product UI, print typography, film lighting, industrial objects, and interiors—writing one sentence per piece naming *why* it works proportionally.",
      when: "Spend 15 minutes weekly archiving truly timeless references and auditing your own work side-by-side against masters.",
      why: "In an era where software and AI generate average output instantaneously, discerning human taste becomes an irreplaceable competitive moat.",
      practice:
        "Start a single curated folder with three sub-collections (Interfaces, Print/Editorial, Spaces). Save five masterpieces and annotate one craft principle from each.",
    },
    {
      id: "lu-ace-des-photo",
      name: "Photography, Visual Storytelling & Media Polish",
      domain: "Design Eye, Visual Craft & Taste",
      tier: "Intermediate",
      parentId: "lu-ace-des-parent",
      levelReason:
        "Capturing clean stills and video cleanly lets you document work, travels, and ideas at editorial quality without hiring crews.",
      what: "Practical media craft masters exposure locking, focal length compression, clean foreground/background separation, subtle color grading (matching skin tones and gentle contrast), and crisp audio capture.",
      when: "Apply across personal branding, travel albums, product demos, and documented proof-of-work portfolios.",
      why: "Great documentation preserves memories richly and communicates quality visually in half a second online.",
      practice:
        "Shoot a short 3-photo mini-story of a craft or weekend moment: one wide establishing frame, one crisp mid action frame, and one tight texture detail shot—edited identically for calm cohesive tone.",
    },
    {
      id: "lu-ace-des-space",
      name: "Spatial Design & Aesthetic Environment",
      domain: "Design Eye, Visual Craft & Taste",
      tier: "Mastery",
      parentId: "lu-ace-des-parent",
      levelReason:
        "Your desk and home silently shape your mood, focus, and impression on every guest who enters.",
      what: "Spatial curation orchestrates layered warm lighting (replacing cold ceiling bulbs), natural materials (wood, linen, stone, matte metal), clear sightlines, hidden cable clutter, intentional negative space, and acoustic calm.",
      when: "Upgrade one room or zone methodically at a time—prioritizing lighting, seating comfort, and clutter removal before decorative accents.",
      why: "Environment quietly drives daily behavior: calm intentional spaces sharpen deep work, improve evening sleep cues, and elevate hospitality automatically.",
      practice:
        "Audit your primary workspace tonight: hide every loose cable, replace harsh cool bulbs with warm 2700K–3000K task lamps, and clear everything off the desk except tools used daily.",
    },

    // 5. Sales, Negotiation & Leverage (6)
    {
      id: "lu-ace-sal-parent",
      name: "Discovery, Listening & Value Framing",
      domain: "Sales, Negotiation & Leverage",
      tier: "Foundation",
      levelReason:
        "Whether pitching a client, winning a job offer, or rallying teammates, life constantly rewards uncovering real needs before pitching.",
      what: "Consultative selling leads with curious, structured diagnostic questions—uncovering cost of inaction, decision priorities, and hidden constraints—before tailoring a crisp recommendation framed directly around the buyer's outcome.",
      when: "Run inside client calls, job interviews, partnership chats, and internal resource pitches.",
      why: "Pushy monologues trigger defensiveness immediately. People buy enthusiastically when they feel accurately diagnosed rather than sold to.",
      practice:
        "During your next pitch or interview, aim to speak strictly under 40% of the first half—ask follow-ups starting with 'Walk me through...' and echo their exact priority words before proposing your solution.",
    },
    {
      id: "lu-ace-sal-obj",
      name: "Objection Isolation & Clean Closing",
      domain: "Sales, Negotiation & Leverage",
      tier: "Foundation",
      parentId: "lu-ace-sal-parent",
      levelReason:
        "Handling hesitation gracefully without desperation keeps promising conversations from drifting into endless 'let me think about it' limbo.",
      what: "Objection handling acknowledges concern calmly, isolates the true root blocker (timing, trust, budget, authority, fit), addresses it honestly with proof or smaller scope, and asks clearly for the next concrete yes/no decision.",
      when: "Use whenever momentum stalls near decision time—while remaining completely comfortable accepting an honest 'not a fit.'",
      why: "Polite dodging wastes weeks on both sides. Direct clarity earns respect and reveals real blockers fast.",
      practice:
        "When someone responds vaguely ('Interesting, let's revisit soon'), ask warmly: 'Totally fair—out of curiosity, is it timing, scope, or priority holding it back right now?'",
    },
    {
      id: "lu-ace-neg-parent",
      name: "Principled Negotiation & Anchoring",
      domain: "Sales, Negotiation & Leverage",
      tier: "Intermediate",
      levelReason:
        "A single confident 15-minute salary, contract, or vendor negotiation often pays more than an entire year of frugal budgeting.",
      what: "Principled negotiation prepares clear BATNAs (best alternative to negotiated agreement), trades low-cost concessions for high-value gains across multiple terms (scope, equity, timeline, flexibility), anchors thoughtfully, and stays calm across silence.",
      when: "Deploy on job offers, leases, consulting retainers, partnerships, major purchases, and project scope shifts.",
      why: "Negotiating strictly over one number turns deals adversarial; trading multi-variable packages grows the pie and routinely unlocks 15–40% better terms with full goodwill.",
      practice:
        "Before your next negotiation, write down three facts: your ideal package, your walk-away floor/BATNA, and two non-cash perks you can trade flexibly. Pause three full beats after stating your ask.",
    },
    {
      id: "lu-ace-neg-batna",
      name: "Walk-Away Leverage & Optionality",
      domain: "Sales, Negotiation & Leverage",
      tier: "Intermediate",
      parentId: "lu-ace-neg-parent",
      levelReason:
        "Tactics fail completely if the other side senses you desperately need the deal to survive.",
      what: "Optionality builds real parallel alternatives—cash runway, warm pipeline leads, transferable skills, and independent reputation—so your calm willingness to walk away is authentic, never a hollow bluff.",
      when: "Cultivate continuously *before* you need a job change, big contract, or rental renewal.",
      why: "Desperation leaks through micro-tone and rushes premature concessions. Genuine options let you negotiate warmly, patiently, and firmly from strength.",
      practice:
        "Keep a live 'warm option' rule: take two exploratory coffee chats per quarter and maintain at least six months liquid runway regardless of how comfortable your current role feels.",
    },
    {
      id: "lu-ace-lev-parent",
      name: "Permissionless Leverage & Asset Building",
      domain: "Sales, Negotiation & Leverage",
      tier: "Mastery",
      parentId: "lu-ace-neg-parent",
      levelReason:
        "Breaking free from linear hour-for-dollar caps unlocks compounding freedom in career, creativity, and wealth.",
      what: "Asset leverage deploys capital, code, templates, writing, media, or trained systems that work repeatedly at near-zero marginal cost—multiplying every smart insight across thousands of outcomes without linear extra hours.",
      when: "Build steadily in dedicated weekly blocks alongside primary income until assets gain independent traction.",
      why: "Linear labor scales linearly and breaks when you stop working; reusable assets compound quietly while you sleep, train, or travel.",
      practice:
        "Identify one problem you solve repeatedly for yourself or others and package the solution into one reusable asset (template, guide, tool, or essay) published publicly this month.",
    },
    {
      id: "lu-ace-lev-dist",
      name: "Distribution Channels & Audience Trust",
      domain: "Sales, Negotiation & Leverage",
      tier: "Mastery",
      parentId: "lu-ace-lev-parent",
      levelReason:
        "Great craft hidden in silence loses to average craft with owned distribution—building direct trust multiplies every future project.",
      what: "Owned distribution cultivates durable direct channels (email list, niche community, trusted industry referrals, searchable content) rooted in generous proof of work rather than chasing fragile viral algorithm spikes.",
      when: "Invest consistently across quarters—publishing honest insights and tangible artifacts weekly as you build.",
      why: "Every new venture, book, or partnership launches from warm ground instead of zero when a sharp audience already trusts your judgment.",
      practice:
        "Pick one durable channel suited to your natural medium (short essays, deep teardowns, or audio/video notes) and publish one genuinely helpful artifact every week for 12 straight weeks.",
    },

    // 6. Rapid Learning, Research & Knowledge Systems (5)
    {
      id: "lu-ace-lrn-parent",
      name: "Deconstruction & Accelerated Skill Acquisition",
      domain: "Rapid Learning, Research & Knowledge Systems",
      tier: "Foundation",
      levelReason:
        "Being able to become genuinely dangerous in any unfamiliar field within 30 days is the ultimate polymath superpower.",
      what: "Rapid skill acquisition breaks a complex discipline down to its vital 20% sub-skills, gathers top-tier feedback sources, builds daily high-repetition practice loops, and removes barriers so execution starts on day one instead of drowning in passive tutorials.",
      when: "Deploy whenever picking up a language, software stack, sport, instrument, or business function from scratch.",
      why: "Most learners hoard courses for months while delaying uncomfortable reps. Tight deconstruction plus fast feedback loops compresses years of drift into focused weeks.",
      practice:
        "For your next new skill, spend max 2 hours mapping the top 5 sub-skills and 2 core failure modes, then immediately log 20 concentrated minutes of active output every day for 20 days.",
    },
    {
      id: "lu-ace-lrn-active",
      name: "Active Recall, Spaced Repetition & Teaching",
      domain: "Rapid Learning, Research & Knowledge Systems",
      tier: "Foundation",
      parentId: "lu-ace-lrn-parent",
      levelReason:
        "Highlighting books feels productive while retaining almost nothing; active retrieval locks insight into long-term intuition.",
      what: "Retrieval practice tests memory before rereading—using flashcards/prompts for dense facts, summarizing core models cleanly on blank paper (Feynman technique), and revisiting concepts on expanding intervals.",
      when: "Use after reading non-fiction, completing courses, studying languages, or digesting complex technical briefings.",
      why: "Forceful recall strengthens neural pathways dramatically more per minute than passive rereading—exposing fuzzy illusions of understanding instantly.",
      practice:
        "Close the chapter right after reading and write a 4-sentence plain-English explanation from memory as if teaching a sharp 16-year-old. Check gaps immediately.",
    },
    {
      id: "lu-ace-res-parent",
      name: "Primary-Source Research & Fact Synthesis",
      domain: "Rapid Learning, Research & Knowledge Systems",
      tier: "Intermediate",
      parentId: undefined,
      levelReason:
        "Second-hand summaries distort nuance; going straight to primary data builds crisp independent conviction.",
      what: "Research rigor separates raw primary evidence (filings, original papers, direct interviews, live tests) from pundit commentary—cross-checking conflicting views, verifying base rates, and synthesizing trade-offs cleanly in one brief.",
      when: "Use when evaluating major purchases, health claims, investments, market opportunities, or contested technical bets.",
      why: "Independent primary verification shields you from viral myths, biased vendors, and expensive herd mistakes.",
      practice:
        "Take one claim you nearly accepted online this week and spend 15 minutes tracing it back to the original study, filing, or dataset—note the exact caveat headlines stripped out.",
    },
    {
      id: "lu-ace-res-pkm",
      name: "Personal Knowledge Management (Second Brain)",
      domain: "Rapid Learning, Research & Knowledge Systems",
      tier: "Foundation",
      parentId: "lu-ace-res-parent",
      levelReason:
        "Capturing insights only works when notes are organized for active creation rather than rotting inside chaotic digital graveyards.",
      what: "Lightweight PKM captures high-signal ideas rapidly, distills them into crisp own-word evergreen notes linked by topic/project, and surfaces them automatically when writing, deciding, or shipping real work.",
      when: "Maintain daily capture gently and run a 15-minute weekly pruning pass—resist over-engineering complex tag hierarchies.",
      why: "Turning raw reading into searchable personal assets makes every future project start 50% finished instead of from a blinking blank cursor.",
      practice:
        "Whenever reading something exceptional, save zero full-page dumps—capture strictly a 3-line summary in your own words plus one concrete project where it applies.",
    },
    {
      id: "lu-ace-res-poly",
      name: "Cross-Domain Synthesis & Original Insight",
      domain: "Rapid Learning, Research & Knowledge Systems",
      tier: "Mastery",
      parentId: "lu-ace-res-parent",
      levelReason:
        "True Ace of All Trades mastery shines where unrelated domains collide into fresh solutions specialists never spot.",
      what: "Cross-domain synthesis connects structural patterns across fields—applying combat pacing to negotiations, software architecture to life systems, or biology to market cycles—generating original mental frameworks and standout creative work.",
      when: "Cultivate deliberately during long solitary walks, writing sessions, and quarterly theme reviews.",
      why: "Competing head-on inside one hyper-narrow arena invites commodity pressure; intersecting two or three sharp competencies makes you a category of one.",
      practice:
        "Pick one concept from your strongest field and one from an unfamiliar hobby—write a single short paragraph explaining how the exact same structural principle governs both.",
    },

    // 7. Leadership, Execution & Life Operations (5)
    {
      id: "lu-ace-ops-parent",
      name: "Weekly Execution Rhythm & Deep Work",
      domain: "Leadership, Execution & Life Operations",
      tier: "Foundation",
      levelReason:
        "Ambition collapses into scattered busyness without a simple repeatable cadence connecting annual goals to today's calendar.",
      what: "Execution rhythm anchors clear quarterly outcomes, Sunday weekly resets, protected morning deep-work blocks (zero notifications), single-task focus sprints, and honest Friday shutdown reviews.",
      when: "Execute continuously across career, creative builds, training, and personal projects.",
      why: "Two uninterrupted hours of sharp creation routinely outproduce eight fragmented hours of tab-switching—returning evenings guilt-free.",
      practice:
        "Block one non-negotiable 90-minute focus window on tomorrow's calendar before bed tonight; phone in another room, single browser tab, one concrete finished output.",
    },
    {
      id: "lu-ace-ops-review",
      name: "Personal Operating System & Admin Automation",
      domain: "Leadership, Execution & Life Operations",
      tier: "Foundation",
      parentId: "lu-ace-ops-parent",
      levelReason:
        "Eliminating repetitive life admin frees astonishing cognitive bandwidth for creative and relational presence.",
      what: "Life operations automates recurring chores—bill autopay, grocery defaults, calendar templates, document vaults, travel checklists, and digital inbox triage—so logistics hum silently in the background with minimal willpower.",
      when: "Build cleanly once and refine gently during quarterly maintenance resets.",
      why: "Dropped admin creates sneaky background anxiety and expensive late fees. Frictionless personal ops gives the calm poise of having a private chief of staff.",
      practice:
        "Write one reusable 10-line Packing & Trip Reset checklist and automate two recurring monthly errands/bills this week so you never burn mental RAM remembering them again.",
    },
    {
      id: "lu-ace-ldr-parent",
      name: "Clear Delegation & Outcome Ownership",
      domain: "Leadership, Execution & Life Operations",
      tier: "Intermediate",
      levelReason:
        "Scaling past what two hands can accomplish requires delegating outcomes cleanly rather than micromanaging tasks.",
      what: "Effective delegation transfers clear context ('why'), measurable definition of done, firm deadlines, authority guardrails, and lightweight checkpoint rhythms—coaching people to own problems instead of handing monkeys back.",
      when: "Apply with direct reports, contractors, freelancers, project collaborators, and household partnerships.",
      why: "Refusing to delegate makes you the bottleneck of everything you touch; micromanaging drives away A-players fast.",
      practice:
        "On your next handoff, replace step-by-step instructions with a 4-line brief: Desired Outcome, Why It Matters, Guardrails/Budget, First Checkpoint Date—then step back cleanly.",
    },
    {
      id: "lu-ace-ldr-feedback",
      name: "High-Candor Feedback & Difficult Conversations",
      domain: "Leadership, Execution & Life Operations",
      tier: "Intermediate",
      parentId: "lu-ace-ldr-parent",
      levelReason:
        "Delaying honest feedback out of mild discomfort turns fixable friction into painful blowups or lost talent.",
      what: "Direct candor delivers observations swiftly, privately, and specifically—pairing genuine care for the person's success with unmistakable clarity on behavior, impact, and updated expectation.",
      when: "Address drifting standards within 48 hours rather than letting weeks of silent resentment stack up.",
      why: "Clear is kind. Teams and relationships led with warm honesty move dramatically faster, trust deeper, and shed drama immediately.",
      practice:
        "Draft one overdue candid message using exact facts: 'When [specific moment], the impact was [concrete result]. Going forward, let's [clear standard]. What do you think?' Deliver it calmly live.",
    },
    {
      id: "lu-ace-ldr-vision",
      name: "Cross-Functional Leadership & Cultural Stewardship",
      domain: "Leadership, Execution & Life Operations",
      tier: "Mastery",
      parentId: "lu-ace-ldr-parent",
      levelReason:
        "Sustaining excellence across diverse talents demands uniting vision, calm standards, and genuine psychological ownership.",
      what: "Steward leadership translates complex strategy into crisp priorities anyone can repeat, shields focus from chaotic noise, recruits self-starters better than yourself, and sets the emotional temperature of the room through example.",
      when: "Practice while scaling teams, leading community chapters, guiding family seasons, or steering multi-year ventures.",
      why: "Titles rent compliance temporarily; calm competence, fairness, and clear direction earn fierce discretionary effort that outperforms bigger competitors.",
      practice:
        "Before the next quarter begins, distill your group's mission onto a single page: 3 non-negotiable wins, 2 explicit non-goals we are declining, and the weekly scoreboard everyone tracks together.",
    },
  ],
};
