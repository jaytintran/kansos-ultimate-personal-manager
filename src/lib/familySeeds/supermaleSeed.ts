import type { FamilySeedPack } from "./types";

export const SUPERMALE_DOMAINS = [
  "Voice, Presence & Non-Verbal Command",
  "Personal Style, Silhouette & Grooming",
  "Conversation, Wit & Social Calibration",
  "Dating, Polarity & Relationship Leadership",
  "Frame Control, Boundaries & Emotional Resilience",
  "Social Circle, Status & Network Building",
  "Masculine Purpose, Standards & Self-Discipline",
] as const;

export const SUPERMALE_SEED_PACK: FamilySeedPack = {
  id: "supermale-complete-v1",
  family: "Supermale",
  title: "Supermale Presence, Social & Charisma Pack",
  practiceHeading: "In The Field:",
  domains: SUPERMALE_DOMAINS,
  skills: [
    // 1. Voice, Presence & Non-Verbal Command (6)
    {
      id: "lu-sm-voice-parent",
      name: "Vocal Command & Resonance",
      domain: "Voice, Presence & Non-Verbal Command",
      tier: "Foundation",
      levelReason:
        "Before anyone registers your words, they read your vocal weight, breath support, and pacing. Every interaction gives you immediate reps to sound grounded instead of rushed.",
      what: "Vocal command is the habit of speaking from diaphragmatic breath with clear resonance, deliberate tempo, and downward inflection on key statements. It removes nervous upward questioning, filler clutter, and shallow throat projection so your voice carries effortlessly in loud or high-stakes rooms.",
      when: "Use it in every introduction, toast, difficult conversation, interview, and first date. Dial back volume—never resonance—in intimate one-on-one settings so calmness stays intact.",
      why: "A resonant, unhurried voice signals nervous-system safety, competence, and certainty. People listen longer, interrupt less, and naturally orient toward the speaker who does not rush to fill silence.",
      practice:
        "Before walking into a room, take two slow nasal breaths into your lower ribs and drop your shoulders. Deliver your opening line 15% slower than your default pace and let your pitch land at the end of the sentence.",
    },
    {
      id: "lu-sm-voice-breath",
      name: "Diaphragmatic Projection & Downward Inflection",
      domain: "Voice, Presence & Non-Verbal Command",
      tier: "Foundation",
      parentId: "lu-sm-voice-parent",
      levelReason:
        "Breath support and sentence endings are the highest-leverage mechanics to master first because they instantly erase timid or apologetic vocal habits.",
      what: "Diaphragmatic projection uses abdominal airflow instead of strained vocal cords to create warm volume. Downward inflection lowers pitch slightly on the final syllable of declarative statements so facts sound settled rather than seeking permission.",
      when: "Apply it when stating opinions, setting boundaries, ordering at a busy bar, or answering tough questions. Avoid forcing a fake low pitch—aim for relaxed chest resonance at your natural register.",
      why: "Upward inflection quietly turns statements into questions and undermines credibility even when your point is correct. Proper breath keeps your voice steady under adrenaline and prevents vocal fatigue.",
      practice:
        "Record a 45-second voice memo explaining what you are building this quarter. Listen once with your eyes closed and re-record any sentence that rises at the end or drops off in mumbling volume.",
    },
    {
      id: "lu-sm-voice-silence",
      name: "Strategic Pauses & Conversational Tempo",
      domain: "Voice, Presence & Non-Verbal Command",
      tier: "Intermediate",
      parentId: "lu-sm-voice-parent",
      levelReason:
        "Holding silence comfortably requires resisting the urge to rescue awkward tension—a composure skill built after basic vocal clarity is solid.",
      what: "Strategic pausing places intentional 1–2 second beats before important answers and right after punchlines, questions, or boundaries. Paired with varied tempo, it turns ordinary speech into memorable cadence.",
      when: "Pause after someone finishes speaking to show you actually processed their thought, after someone tests your frame, or right before delivering a decisive answer. Avoid dragging pauses in urgent logistical exchanges.",
      why: "Pauses telegraph high self-trust: you are not afraid of losing the floor. They let tension build in storytelling, remove filler words like 'um' and 'like,' and draw other people's attention forward.",
      practice:
        "When asked a personal or probing question tonight, inhale gently for one full beat, hold relaxed eye contact, and only then reply. Watch how much sharper and calmer your answer feels.",
    },
    {
      id: "lu-sm-body-parent",
      name: "Posture, Space & Eye Contact",
      domain: "Voice, Presence & Non-Verbal Command",
      tier: "Foundation",
      levelReason:
        "Your body broadcasts status and comfort within two seconds of entering a doorway. Fixing alignment and gaze pays dividends in every single domain of social life.",
      what: "Non-verbal command combines neutral spinal alignment, open shoulders, unhurried gait, relaxed hands, and warm steady eye contact. Together they express ease in your own skin without stiffness or theatrical posturing.",
      when: "Maintain it continuously when entering venues, walking streets, standing in group circles, and seated across from dates or executives. Match energy softly so confidence reads as approachable rather than hostile.",
      why: "People calibrate how to treat you from your micro-signals long before assessing your resume. Upright, calm posture elevates both external perception and internal testosterone-to-cortisol balance.",
      practice:
        "Run the doorway trigger: every time you cross a threshold, stack ribcage over pelvis, soften your jaw, unclasp your hands from your pockets, and scan the room with an unhurried gaze.",
    },
    {
      id: "lu-sm-body-eye",
      name: "Warm Eye Contact & Micro-Expressions",
      domain: "Voice, Presence & Non-Verbal Command",
      tier: "Foundation",
      parentId: "lu-sm-body-parent",
      levelReason:
        "Reliable, non-creepy eye contact is a day-one social skill that anchors trust, attraction, and attentiveness immediately.",
      what: "Warm eye contact balances holding someone's gaze during key moments (greeting, listening, laughing, parting) with relaxed breaks when thinking aloud—paired with subtle brow release and a faint authentic smile at the eyes.",
      when: "Use it while greeting new people, landing a compliment, or holding playful tension across a table. Break gaze horizontally rather than downward if you want to look reflective rather than submissive.",
      why: "Darting eyes read as distraction or anxiety; locked staring reads as robotic or aggressive. Warm calibrated eye contact creates immediate human connection and magnetic presence.",
      practice:
        "In your next five conversations with strangers (barista, coworker, neighbor), notice the color of their eyes before looking away and pair it with a relaxed, genuine half-smile.",
    },
    {
      id: "lu-sm-body-stillness",
      name: "Kinetic Stillness & Spatial Ease",
      domain: "Voice, Presence & Non-Verbal Command",
      tier: "Mastery",
      parentId: "lu-sm-body-parent",
      levelReason:
        "Eliminating subtle fidgeting under scrutiny separates charming charisma from truly commanding room presence.",
      what: "Kinetic stillness is moving with economy and intention—no hair-touching, foot-tapping, compulsive phone-checking, or over-nodding. It pairs calm torso anchoring with deliberate, chest-open gestures only when emphasizing a point.",
      when: "Deploy it during tense negotiations, group disagreements, first impressions in high-status rooms, and moments of unexpected silence. Release stillness naturally when laughing, dancing, or animating a great story.",
      why: "Excess micro-movement leaks nervous energy and fragments attention. Grounded stillness creates contrast so every gesture, turn of the head, and lean-in carries unmistakable weight.",
      practice:
        "During a demanding meeting or dinner, park your phone face-down out of reach and keep your feet flat and torso steady while others react. Notice how quickly people look to you when a decision stalls.",
    },

    // 2. Personal Style, Silhouette & Grooming (6)
    {
      id: "lu-sm-style-parent",
      name: "Wardrobe Architecture & Fit",
      domain: "Personal Style, Silhouette & Grooming",
      tier: "Foundation",
      levelReason:
        "Visual presentation compounds passively every day you leave the house. Learning fit before chasing trends stops wasted money and upgrades your silhouette overnight.",
      what: "Wardrobe architecture builds a cohesive capsule of versatile, natural-fabric essentials tailored precisely to your frame—structured shoulders, tapered waists, proper sleeve/hem breaks, and interchangeable neutral palettes.",
      when: "Reference it whenever buying clothing, packing for travel, auditing your closet, or dressing for a specific venue tier. Always spend tailoring dollars on fit before spending brand dollars on logos.",
      why: "A $60 tailored shirt outperforms an ill-fitting $400 designer piece every single time. Cohesive dressing eliminates morning decision fatigue and ensures you never look under-dressed or trying too hard.",
      practice:
        "Pull your five most-worn tops and trousers and check three points in the mirror: shoulder seam sits on the bone, shirt ends mid-fly, trouser break touches shoe cleanly without pooling. Tailor or donate what misses.",
    },
    {
      id: "lu-sm-style-fit",
      name: "Proportion, Tailoring & Fabric Quality",
      domain: "Personal Style, Silhouette & Grooming",
      tier: "Foundation",
      parentId: "lu-sm-style-parent",
      levelReason:
        "Understanding shoulder structure, drape, and natural fibers is the fastest, cheapest aesthetic upgrade available.",
      what: "Proportion balances upper-body V-taper with clean lower-body lines using heavyweight cotton, merino wool, linen, suede, and full-grain leather. Tailoring fine-tunes sleeve length, waist suppression, chest pull, and pant taper to your exact build.",
      when: "Apply it to every jacket, dress shirt, knit, chino, and denim purchase. Choose breathable textured fabrics like oxford, twill, and linen over shiny cheap synthetics that ruin silhouettes under warm lighting.",
      why: "Well-proportioned drape visually adds shoulder width, trims waist clutter, and signals quiet self-respect. Quality natural fabrics age with character instead of pilling or losing shape after five washes.",
      practice:
        "Find one reliable local tailor and bring in two jackets or pairs of trousers this week. Learn the exact measurements for your sleeve, waist, and inseam so future purchases hit effortlessly.",
    },
    {
      id: "lu-sm-style-signature",
      name: "Venue Calibration & Signature Aesthetic",
      domain: "Personal Style, Silhouette & Grooming",
      tier: "Intermediate",
      parentId: "lu-sm-style-parent",
      levelReason:
        "Once clean fit is automatic, refining a recognizable personal aesthetic turns neatness into memorable taste.",
      what: "Signature aesthetic blends 2–3 recurring style anchors (such as tailored minimal monochrome, rugged smart-casual, or heritage European tailoring) calibrated precisely one half-step above each venue's baseline dress code.",
      when: "Use it when building outfits for gallery openings, lounge dates, creative offices, weddings, or international travel. Avoid costume-like extremes that disconnect from your personality or daily environment.",
      why: "Being sharply calibrated signals social intelligence and aesthetic discernment without screaming for validation. People remember a man with an unmistakable, effortless visual signature.",
      practice:
        "Curate a 12-photo reference folder of silhouettes that match your physique, climate, and lifestyle. Define a three-color core palette plus one accent texture and build your next three outfits around it.",
    },
    {
      id: "lu-sm-groom-parent",
      name: "Grooming, Skin & Signature Scent",
      domain: "Personal Style, Silhouette & Grooming",
      tier: "Foundation",
      levelReason:
        "Fresh skin, sharp hairlines, clean nails, and disciplined hygiene form the non-negotiable baseline of physical attractiveness.",
      what: "Personal grooming is a repeatable system covering haircut cadence, facial hair sculpting, daily AM/PM skincare, dental brightness, nail/brow maintenance, and tasteful fragrance layering aligned with weather and setting.",
      when: "Run core skin and oral care every morning and evening; schedule trims on fixed calendar intervals before growth gets sloppy. Reserve heavier fragrances for cool nights and lighter fresh profiles for daytime.",
      why: "Great clothes cannot compensate for dry skin, overgrown necklines, or harsh breath. Effortless grooming reads as vitality, discipline, and attention to detail at close conversational distance.",
      practice:
        "Lock in a recurring haircut calendar invite (every 2–4 weeks depending on style) and keep a minimal three-step skincare routine—gentle cleanser, moisturizer, daily SPF—within arm's reach of the sink.",
    },
    {
      id: "lu-sm-groom-skin",
      name: "Hair Architecture & Skin Clarity Protocol",
      domain: "Personal Style, Silhouette & Grooming",
      tier: "Foundation",
      parentId: "lu-sm-groom-parent",
      levelReason:
        "Your face is the primary focal point of every interaction; optimizing hair framing and skin texture pays immediate compound returns.",
      what: "Hair architecture matches cut proportions and beard line placement to your face shape, jawline, and hair density. Skin clarity combines hydration, daily UV protection, gentle exfoliation, and clean pillowcase/towel habits.",
      when: "Reassess your cut whenever your physique or style evolves; maintain beard cheek and necklines twice weekly. Avoid harsh multi-product stacks that irritate the skin barrier instead of calming redness.",
      why: "Balanced hair framing sharpens jaw definition and eyes instantly, while clear hydrated skin signals biological health and slows visible aging dramatically over decades.",
      practice:
        "Photograph your face in neutral daylight from front and profile, bring two realistic reference cuts suited to your hair texture to a skilled barber, and note the exact guard lengths that look sharpest.",
    },
    {
      id: "lu-sm-groom-scent",
      name: "Fragrance Wardrobing & Close-Range Details",
      domain: "Personal Style, Silhouette & Grooming",
      tier: "Intermediate",
      parentId: "lu-sm-groom-parent",
      levelReason:
        "Fine details—scent restraint, watches, hands, posture—differentiate polished presence from generic neatness.",
      what: "Fragrance wardrobing rotates 2–3 distinct profiles (crisp daytime, warm evening, signature versatile) applied conservatively to pulse points so scent is discovered up close rather than announced across the room.",
      when: "Apply 2–3 sprays 20 minutes before leaving home for dinners, dates, and events. Pair with quiet micro-details: trimmed fingernails, clean leather footwear, fresh lip balm, and subtle fitted accessories.",
      why: "Olfaction links directly to memory and emotional recall. A subtle, distinctive scent anchored to warm composure creates lasting impression without triggering sensory overload.",
      practice:
        "Audit your fragrances on bare skin across four hours—note how each dry-down behaves—and test wearing strictly half the sprays you normally use. Ask a trusted friend whether it registers only within arm's reach.",
    },

    // 3. Conversation, Wit & Social Calibration (6)
    {
      id: "lu-sm-conv-parent",
      name: "Conversational Flow & Active Curiosity",
      domain: "Conversation, Wit & Social Calibration",
      tier: "Foundation",
      levelReason:
        "Being genuinely engaging beats memorizing rehearsed lines. Every daily interaction becomes effortless once you know how to pull threads and share emotional color.",
      what: "Conversational flow combines open observational openers, thread-hooking (listening for emotional keywords rather than facts), balanced self-disclosure, and playful curiosity so exchanges feel alive instead of like job interviews.",
      when: "Use it when meeting new acquaintances, warming up a quiet table, networking beyond small talk, or turning a coffee date into a three-hour connection. Keep early tone light before diving into heavy topics.",
      why: "Most people talk past each other or rattle off rehearsed bios. Men who listen deeply, respond to subtext, and inject vivid observations stand out immediately as rare, energizing company.",
      practice:
        "In tonight's conversations, ban 'What do you do?' for the first ten minutes. Replace it with a warm observation about the environment or follow up on the emotion behind their very first anecdote.",
    },
    {
      id: "lu-sm-conv-threads",
      name: "Thread-Hooking & Assumption Play",
      domain: "Conversation, Wit & Social Calibration",
      tier: "Foundation",
      parentId: "lu-sm-conv-parent",
      levelReason:
        "Escaping dry Q&A interviews is the #1 skill separating awkward small talk from natural chemistry.",
      what: "Thread-hooking listens for evocative side details in a sentence and branches smoothly into stories, feelings, or imagery. Assumption play trades interrogation questions for playful educated guesses ('You look like someone who...').",
      when: "Use it during the first 15 minutes of any social encounter or when conversation energy starts flattening into polite facts. Pivot off any playful miss with a grin rather than apologizing.",
      why: "Questions demand effort from the other person; playful statements and rich follow-ups spark emotional momentum and make the other person feel genuinely seen and entertained.",
      practice:
        "Convert your next three questions into warm statements: instead of 'Where are you from?', try 'You have a relaxed coastal energy—I'm guessing somewhere near the water.' Notice how fast the energy lifts.",
    },
    {
      id: "lu-sm-conv-story",
      name: "High-Retention Storytelling & Vivid Imagery",
      domain: "Conversation, Wit & Social Calibration",
      tier: "Intermediate",
      parentId: "lu-sm-conv-parent",
      levelReason:
        "Once basic flow feels smooth, compact storytelling lets you hold a dinner table effortlessly and reveal character without bragging.",
      what: "High-retention storytelling strips bloated timelines down to a sharp hook, sensory setting, concrete conflict or absurdity, emotional pivot, and clean payoff—delivered in 45–90 seconds with vocal variation.",
      when: "Share stories to illustrate a point, inject energy into a lull, reveal your values indirectly, or bridge into shared laughs. Know when to cut a story short if the room's focus shifts.",
      why: "Facts inform; stories create emotional state transfer. Great storytellers communicate status, humor, resilience, and taste indirectly—so people lean in instead of suspecting self-promotion.",
      practice:
        "Take one memorable travel mishap or career turning point and write it as a 5-bullet arc (hook, scene, friction, twist, punchline). Tell it out loud twice while cutting every unnecessary date or side character.",
    },
    {
      id: "lu-sm-wit-parent",
      name: "Social Calibration & Playful Wit",
      domain: "Conversation, Wit & Social Calibration",
      tier: "Intermediate",
      levelReason:
        "Reading rooms accurately ensures humor lands as charming confidence rather than clumsy insensitivity.",
      what: "Social calibration is sensing mood, energy, hierarchy, and receptivity in real time—adjusting boldness, teasing, and warmth to match what creates comfort and spark. Playful wit uses light misinterpretation, understatement, and callbacks.",
      when: "Apply it continuously in group banter, mixed-energy venues, workplace politics, and playful flirting. Pull warmth forward immediately whenever someone looks uneasy or defensive.",
      why: "Unfiltered boldness creates cringe; overly polite caution creates invisibility. Sharp calibration hits the exact edge where people feel both relaxed and slightly intrigued.",
      practice:
        "Practice the callback: remember one quirky phrase or image someone used earlier in the evening and weave it back lightly 30 minutes later. Watch how effortlessly it sparks an inside joke.",
    },
    {
      id: "lu-sm-wit-tease",
      name: "Calibrated Teasing & Callback Humor",
      domain: "Conversation, Wit & Social Calibration",
      tier: "Intermediate",
      parentId: "lu-sm-wit-parent",
      levelReason:
        "Light teasing builds tension without meanness only after you have built basic social awareness and warmth.",
      what: "Calibrated teasing pokes fun at charming habits, playful contradictions, or harmless over-confidence—never deep insecurities—paired with relaxed eyes and a grin that confirms you are on their side.",
      when: "Use it once basic comfort is established and smile/eye-contact reciprocity is present. Never tease when someone is venting genuinely, feeling vulnerable, or sharing real loss.",
      why: "Pure agreeableness flattens romantic and social tension into polite boredom. Gentle teasing communicates playfulness, fearlessness, and genuine observation.",
      practice:
        "Keep teasing anchored to the moment (e.g., playfully exaggerating their meticulous coffee order) at a 2:1 warmth-to-edge ratio. Notice how quickly banter becomes two-sided.",
    },
    {
      id: "lu-sm-wit-room",
      name: "Reading Room Dynamics & Subtext",
      domain: "Conversation, Wit & Social Calibration",
      tier: "Mastery",
      parentId: "lu-sm-wit-parent",
      levelReason:
        "Decoding unspoken tension, group alliances, and exit cues takes broad social reps across many environments.",
      what: "Subtext mastery interprets body orientation, response latency, laughter timing, interruptions, and vocal shifts beneath literal words—knowing who holds informal authority, who feels left out, and when to shift gears.",
      when: "Use it at high-stakes dinners, multi-person negotiations, dating venues, and family gatherings where surface politeness hides real feelings.",
      why: "Acting on literal words while missing emotional subtext leads to misread signals and burned goodwill. Reading the unspoken layer lets you navigate rooms with surgical grace.",
      practice:
        "Spend the first five minutes at your next gathering observing without rushing to dominate: note whose jokes earn eye contact from the group, who looks tired, and which quiet person has the sharpest vantage point.",
    },

    // 4. Dating, Polarity & Relationship Leadership (6)
    {
      id: "lu-sm-date-parent",
      name: "Attraction, Polarity & Bold Intent",
      domain: "Dating, Polarity & Relationship Leadership",
      tier: "Foundation",
      levelReason:
        "Romantic connection stalls quickly when men hide intent behind endless platonic friendliness. Learning honest, warm polarity transforms dating early.",
      what: "Attraction and polarity pair decisive masculine leadership (planning, initiating, holding eye contact, stating genuine interest) with warmth, curiosity, and emotional receptivity so tension builds cleanly instead of fading into the friend zone.",
      when: "Express it from the first genuine spark onward—in how you invite someone out, greet them on a date, compliment specific character traits, and maintain romantic momentum without desperation.",
      why: "Ambiguous intent feels evasive and forces the other person to carry the emotional risk. Clear, unattached desire creates electric honesty and lets compatible matches lean in quickly.",
      practice:
        "Replace vague 'let's hang out sometime' invites with a concrete suggestion: place, vibe, and two day options. State clearly why you want to see them without over-explaining.",
    },
    {
      id: "lu-sm-date-approach",
      name: "Direct Openers & Unattached Invitation",
      domain: "Dating, Polarity & Relationship Leadership",
      tier: "Foundation",
      parentId: "lu-sm-date-parent",
      levelReason:
        "Initiating politely and accepting any outcome with grace removes approach anxiety faster than waiting for perfect signals.",
      what: "Direct opening delivers a calm, context-aware compliment or honest introduction without hovering or apology. Unattached invitation leaves zero pressure if she is busy or uninterested, preserving mutual dignity.",
      when: "Use it in everyday daylight settings, social events, hobby groups, and evening venues when genuine curiosity strikes. Always read stop cues cleanly and exit with a smile if energy is closed.",
      why: "Outcome independence makes boldness attractive instead of pushy. One minute of honest courage beats weeks of replaying missed opportunities in your head.",
      practice:
        "Aim for brief, zero-agenda greetings first—give one genuine observation or compliment to someone you find intriguing, hold a warm smile, and be completely happy whether the chat lasts 10 seconds or 20 minutes.",
    },
    {
      id: "lu-sm-date-curate",
      name: "Date Logistics, Pacing & Leading Experiences",
      domain: "Dating, Polarity & Relationship Leadership",
      tier: "Intermediate",
      parentId: "lu-sm-date-parent",
      levelReason:
        "Seamless date curation separates thoughtful leadership from improvised 'where do you want to eat?' friction.",
      what: "Date curation designs multi-chapter experiences with easy flow—walking, seating angle (side-by-side or corner rather than stiff interrogation), ambient lighting, and effortless transitions to a secondary spot when chemistry clicks.",
      when: "Apply it on first through fifth dates and ongoing relationship nights. Keep early dates flexible (60–90 minute anchor spot) so both people relax while leaving room to extend organically.",
      why: "Removing logistical stress lets your date relax fully into her feminine energy and enjoy the moment. Multi-stop pacing creates the psychological feel of several shared memories in one evening.",
      practice:
        "Build a personal shortlist of four go-to date anchors near you: a lively cafe, a dimly lit cocktail corner, an interactive walk/market, and a quiet late-night dessert spot—know seating, noise level, and backup options for each.",
    },
    {
      id: "lu-sm-rel-parent",
      name: "Relationship Leadership & Deep Connection",
      domain: "Dating, Polarity & Relationship Leadership",
      tier: "Intermediate",
      levelReason:
        "Winning initial attraction is easy compared to building a respectful, polarized, long-term partnership grounded in trust and clear direction.",
      what: "Relationship leadership holds steady emotional direction—planning shared horizons, naming issues before resentment builds, repairing conflict calmly, and nurturing intimacy so admiration deepens over years instead of decaying into roommate routine.",
      when: "Practice it weekly in committed partnerships through intentional check-ins, shared adventures, clear domestic standards, and affectionate presence without losing your independent mission.",
      why: "Unchecked drift and unspoken compromises silently erode respect and desire. Steady leadership keeps both partners energized, safe to be vulnerable, and proud of the life being built together.",
      practice:
        "Establish one unhurried weekly check-in over a walk: share one genuine appreciation, one small friction point stated calmly without blame, and one adventure on the calendar for next week.",
    },
    {
      id: "lu-sm-rel-standards",
      name: "Standards, Vetting & Walking Away Cleanly",
      domain: "Dating, Polarity & Relationship Leadership",
      tier: "Intermediate",
      parentId: "lu-sm-rel-parent",
      levelReason:
        "Healthy selectivity protects years of emotional energy and ensures commitment goes only to aligned partners.",
      what: "Vetting evaluates character over chemistry—consistency, conflict style, kindness toward strangers, accountability, and shared life direction. Walking away cleanly ends misaligned dynamics kindly and decisively without drama or orbiting.",
      when: "Apply it quietly during early months of dating and whenever a core value or respect boundary is repeatedly crossed. Give real grace on minor quirks while holding firm on integrity.",
      why: "Chemistry masks incompatibility for months; character reveals itself over time. Knowing you will walk away calmly if standards are violated keeps you grounded and free of resentment.",
      practice:
        "Write down your five non-negotiable partner traits (character/values, not surface preferences) and your three dealbreakers. Review actions over words before deepening commitment.",
    },
    {
      id: "lu-sm-rel-repair",
      name: "Emotional Holding & Conflict Repair",
      domain: "Dating, Polarity & Relationship Leadership",
      tier: "Mastery",
      parentId: "lu-sm-rel-parent",
      levelReason:
        "Staying steady without shutting down or escalating when emotions run hot is one of the rarest mature masculine strengths.",
      what: "Emotional holding lets a partner express intense emotion without absorbing it as personal attack, panicking into placation, or snapping back in defensiveness. Repair follows up clearly with accountability, empathy, and updated agreements.",
      when: "Use it during heated misunderstandings, high-stress life seasons, and moments of unexpected grief or frustration. Step away briefly for a timed cool-down if voices escalate past constructive tone.",
      why: "How a couple repairs fights predicts longevity more reliably than how rarely they argue. Calm emotional containment deepens trust and keeps desire alive after storms.",
      practice:
        "During your next disagreement, slow your speech down, mirror back her core concern in one accurate sentence before defending yourself, and propose one concrete repair action you both agree on.",
    },

    // 5. Frame Control, Boundaries & Emotional Resilience (5)
    {
      id: "lu-sm-frame-parent",
      name: "Self-Possession & Frame Stability",
      domain: "Frame Control, Boundaries & Emotional Resilience",
      tier: "Foundation",
      levelReason:
        "Every other social skill collapses the moment you become reactive under pressure, judgment, or rejection.",
      what: "Frame stability is staying anchored in your own reality, values, and calm standards when others challenge, tease, rush, or criticize you. It does not mean overpowering people—it means refusing to abandon your center to win approval.",
      when: "Use it when dealing with disrespectful behavior, awkward banter, high-stakes skepticism, social peer pressure, or sudden setbacks. Maintain playfulness whenever possible rather than rigid defensiveness.",
      why: "People subconsciously align with the calmest, most unshakeable frame in the room. Self-possession earns respect automatically and frees you from chronic over-explaining.",
      practice:
        "Notice the next time you feel an urge to immediately justify or over-explain a simple preference. Deliver one concise, respectful sentence, smile gently, and let the room sit with it.",
    },
    {
      id: "lu-sm-frame-boundaries",
      name: "Clean Boundaries & Saying No Without Guilt",
      domain: "Frame Control, Boundaries & Emotional Resilience",
      tier: "Foundation",
      parentId: "lu-sm-frame-parent",
      levelReason:
        "Guilt-free boundary setting is essential self-respect hygiene you practice weekly across work, friends, and dating.",
      what: "Clean boundaries state clearly what you will and will not accept—paired with calm follow-through rather than empty threats or angry lectures. Saying no without guilt keeps explanations brief, warm, and un-manipulable.",
      when: "Apply it when time, energy, respect, or personal priorities are stretched—late-night favors, chronic flakiness, rude teasing, or scope creep at work.",
      why: "Unspoken boundaries turn into simmering resentment and passive-aggressive blowups. Firm, polite boundaries actually improve relationships because people always know where they stand with you.",
      practice:
        "This week, decline one low-value commitment using a single clean line: 'Thanks for thinking of me—I'm going to pass on this one.' Do not pad it with fictional excuses.",
    },
    {
      id: "lu-sm-frame-pressure",
      name: "De-Escalation & Handling Social Tests",
      domain: "Frame Control, Boundaries & Emotional Resilience",
      tier: "Intermediate",
      parentId: "lu-sm-frame-parent",
      levelReason:
        "Deflecting provocative remarks with wit instead of ego requires solid baseline frame control first.",
      what: "Social test mastery recognizes playful challenges, status jabs, and skeptical probes as invitations to stay unbothered—responding with calm amusement, light exaggeration, or direct steady honesty instead of snapping or shrinking.",
      when: "Use it in group banter, competitive workplaces, dating tests, and tense public confrontations where reacting visibly escalates conflict or lowers standing.",
      why: "Defensive anger proves the jab hit a nerve; meek apology invites more testing. Calm humor or direct stillness defuses friction instantly and elevates your composure in front of everyone watching.",
      practice:
        "When someone drops a mild sarcastic jab, exhale, smirk faintly, and agree-and-amplify lightly ('Only on Tuesdays—I try to stay predictable') or ask calmly, 'What made you say that?'",
    },
    {
      id: "lu-sm-res-parent",
      name: "Ego Mastery & Rejection Immunity",
      domain: "Frame Control, Boundaries & Emotional Resilience",
      tier: "Intermediate",
      levelReason:
        "Long-term boldness demands disconnecting your self-worth from short-term outcomes, criticism, or public missteps.",
      what: "Rejection immunity separates action quality from external verdict. It treats awkward moments, cold responses, and failed bids as cheap market data rather than indictments of your identity.",
      when: "Practice it after social embarrassment, dating rejection, pitched ideas getting turned down, or honest constructive feedback. Avoid hiding behind cynicism to dodge vulnerability.",
      why: "Fear of looking foolish keeps capable men small for decades. Once embarrassment loses its sting, your execution speed, charisma, and ambition multiply.",
      practice:
        "After any sting of rejection or awkwardness, write a 2-line debrief: 'What worked? What single tweak next time?'—then take one small confident action within 24 hours so momentum never stalls.",
    },
    {
      id: "lu-sm-res-composure",
      name: "Crisis Composure & Emotional Regulation",
      domain: "Frame Control, Boundaries & Emotional Resilience",
      tier: "Mastery",
      parentId: "lu-sm-res-parent",
      levelReason:
        "Anchoring yourself and others during genuine chaos represents the pinnacle of masculine steadiness.",
      what: "Crisis composure slows breathing, narrows focus to the next solvable decision, and projects steady authority when plans collapse, tempers flare, or real loss hits. It processes grief and fear privately without leaking panic into leadership.",
      when: "Deploy it during financial shocks, travel disasters, medical scares, family crises, or major business setbacks.",
      why: "Anyone can look confident on a sunny day; true trust is forged when conditions break down. Being the steady voice in a storm makes people rely on you for life.",
      practice:
        "During the next high-friction curveball, pause for four slow physiological sighs, list the exact facts you control in the next two hours, and communicate a calm, step-by-step plan out loud.",
    },

    // 6. Social Circle, Status & Network Building (5)
    {
      id: "lu-sm-net-parent",
      name: "Hosting, Gathering & Value-First Connection",
      domain: "Social Circle, Status & Network Building",
      tier: "Intermediate",
      levelReason:
        "Stop waiting to be invited to great rooms—creating small recurring gatherings builds higher leverage and warmer bonds faster.",
      what: "Hosting and value-first networking position you as a connector who curates interesting people, sets relaxed atmospheres, and gives introductions or insights freely before expecting anything in return.",
      when: "Apply it by hosting intimate dinners (6–8 guests), coffee pairings, workout meetups, or hobby sessions once a month. Focus on chemistry between guests rather than crowd size.",
      why: "Connectors sit naturally at the center of opportunity—career breaks, trusted friendships, mentors, and romantic introductions flow effortlessly toward people who gather quality humans.",
      practice:
        "Pick a date two weeks out and invite six interesting people from two different circles for a simple dinner or rooftop drink. Introduce each guest with one specific detail that sparks immediate conversation.",
    },
    {
      id: "lu-sm-net-followup",
      name: "Follow-Through & Relationship Maintenance",
      domain: "Social Circle, Status & Network Building",
      tier: "Foundation",
      parentId: "lu-sm-net-parent",
      levelReason:
        "Warm impressions evaporate within days without simple, genuine follow-through—a habit anyone can start immediately.",
      what: "Follow-through sends specific, zero-pressure follow-up notes after meeting people, remembers key life events (launches, moves, races), and surfaces useful articles, intros, or recommendations casually over time.",
      when: "Send follow-ups within 24 hours of a great conversation and do a light quarterly pass across your top 20–30 relationships. Never turn genuine friendship into robotic CRM spam.",
      why: "Most people drop 90% of promising connections out of mild laziness. Consistent thoughtful follow-through compounds into an unusually loyal, high-trust network over 5–10 years.",
      practice:
        "After meeting someone energizing, jot one line in your notes (context + one personal detail) and send a crisp message referencing the exact joke or topic you shared.",
    },
    {
      id: "lu-sm-net-brotherhood",
      name: "Curating High-Standard Brotherhood",
      domain: "Social Circle, Status & Network Building",
      tier: "Intermediate",
      parentId: "lu-sm-net-parent",
      levelReason:
        "Your closest peers quietly set your ceiling on integrity, fitness, ambition, and emotional honesty.",
      what: "Brotherhood curation builds a tight circle of driven, honest men who call out blind spots directly, celebrate wins without envy, and show up during hard seasons—while letting cynical, drifting ties taper gracefully.",
      when: "Invest intentionally in friendships centered on shared standards (training, building, honest conversation) rather than default habits (complaining, heavy drinking).",
      why: "Isolation breeds blind spots and stagnation; loyal high-standard peers accelerate growth in every area and keep you grounded when success or hardship arrives.",
      practice:
        "Identify the three peers whose habits elevate you most and propose a recurring rhythm—a weekly training session, monthly dinner, or quarterly review walk—then protect that time on your calendar.",
    },
    {
      id: "lu-sm-status-parent",
      name: "Quiet Authority & Reputation Craft",
      domain: "Social Circle, Status & Network Building",
      tier: "Mastery",
      levelReason:
        "Durable social status comes from consistent delivery, discretion, and generosity over years—not loud signaling.",
      what: "Quiet authority builds an unassailable reputation: delivering on promises without fanfare, speaking well of others behind closed doors, keeping confidences ironclad, and owning tangible competence visible through results.",
      when: "Apply it across professional ecosystems, local communities, and tight friend groups. Never chase quick clout by exaggerating wins or name-dropping.",
      why: "Flashy status attracts opportunists and fades fast; quiet competence earns deep respect from high-caliber peers and opens doors long before you enter the room.",
      practice:
        "Audit one habit this month: under-promise slightly on timelines, deliver cleanly ahead of schedule, and keep every private detail entrusted to you strictly locked down.",
    },
    {
      id: "lu-sm-status-public",
      name: "Strategic Visibility & Public Poise",
      domain: "Social Circle, Status & Network Building",
      tier: "Mastery",
      parentId: "lu-sm-status-parent",
      levelReason:
        "Combining real competence with visible poise amplifies leverage across dating, career, and creative endeavors.",
      what: "Strategic visibility shares your craft, taste, and point of view cleanly in public forums—speaking, panels, curated writing, or thoughtful social presence—without thirst, gimmicks, or over-exposure.",
      when: "Build it once you have genuine substance and life momentum worth sharing. Let real work and lived curiosity speak louder than posed lifestyle flexes.",
      why: "Great men nobody knows lose opportunities to noisier amateurs. Dignified visibility lets aligned collaborators, mentors, and romantic partners recognize you immediately.",
      practice:
        "Accept one small speaking opportunity, panel, or public essay this quarter where you share a hard-won lesson concisely and calmly without chasing applause.",
    },

    // 7. Masculine Purpose, Standards & Self-Discipline (5)
    {
      id: "lu-sm-purp-parent",
      name: "Personal Code & Non-Negotiable Standards",
      domain: "Masculine Purpose, Standards & Self-Discipline",
      tier: "Foundation",
      levelReason:
        "Confidence without integrity collapses into hollow posturing. Clear personal standards are the bedrock of genuine self-respect.",
      what: "A personal code codifies how you treat your word, body, money, relationships, and time—making daily decisions faster because core standards are already settled before temptation shows up.",
      when: "Review it weekly during Sunday planning and invoke it directly whenever rationalizing shortcuts, broken promises, or reactive impulses.",
      why: "Self-esteem is literally the reputation you keep with yourself. Every kept private promise deposits quiet conviction that leaks unmistakably into your eyes, voice, and posture.",
      practice:
        "Write five concise 'I am the kind of man who...' behavioral rules covering honesty, training, punctuality, finances, and respect. Pick one promise to execute flawlessly for 30 straight days.",
    },
    {
      id: "lu-sm-purp-promises",
      name: "Micro-Integrity & Self-Trust Reps",
      domain: "Masculine Purpose, Standards & Self-Discipline",
      tier: "Foundation",
      parentId: "lu-sm-purp-parent",
      levelReason:
        "Keeping small private commitments is the fastest way to rebuild unshakable confidence from ground zero.",
      what: "Micro-integrity shrinks willpower battles to clear daily promises—waking on the first alarm, finishing planned training, keeping living space ordered, and ending work when planned—tracked simply and honestly.",
      when: "Execute first thing each morning before checking notifications or reactive feeds. Scale commitments down slightly rather than constantly breaking inflated goals.",
      why: "Chronically breaking promises to yourself erodes internal authority faster than any outside failure. Small streaks of spotless follow-through compound into fierce inner belief.",
      practice:
        "Select three non-negotiable daily minimums you can execute even on your worst travel day. Complete all three cleanly for 14 consecutive days before adding anything new.",
    },
    {
      id: "lu-sm-purp-mission",
      name: "Mission Clarity & Long-Horizon Direction",
      domain: "Masculine Purpose, Standards & Self-Discipline",
      tier: "Intermediate",
      parentId: "lu-sm-purp-parent",
      levelReason:
        "Knowing what you are building over 3–5 years gives every social, romantic, and financial choice unmistakable spine.",
      what: "Mission clarity aligns your core craft, financial independence goals, creative ambitions, and personal legacy into one clear primary chapter—saying no ruthlessly to shiny distractions that dilute momentum.",
      when: "Revisit quarterly during deep reflection walks or annual resets, especially during career pivots or major relationship transitions.",
      why: "A man genuinely absorbed in a worthy mission stops acting needy for attention or validation. Purpose supplies natural focus, resilience, and unmistakable magnetism.",
      practice:
        "Write a single one-page brief defining your primary 12-month mission, why it matters, three measurable milestones, and the top two distractions you are cutting starting Monday.",
    },
    {
      id: "lu-sm-disc-parent",
      name: "Impulse Control & Attention Mastery",
      domain: "Masculine Purpose, Standards & Self-Discipline",
      tier: "Intermediate",
      parentId: "lu-sm-purp-parent",
      levelReason:
        "Modern distractions fragment focus and cheapen dopamine daily; mastering attention reclaims hours of edge.",
      what: "Attention mastery designs environments that remove cheap compulsive triggers—mindless scrolling, reactive checking, late-night indulgence, and complaining—channeling energy into deep creation, training, and real-world connection.",
      when: "Run daily friction rules around morning wake-up, deep work blocks, meals, and the final hour before bed.",
      why: "Whoever owns your attention owns your trajectory. Disciplined focus makes you noticeably calmer, more observant in person, and dramatically more productive than scattered peers.",
      practice:
        "Keep your phone charging outside the bedroom for seven straight nights and replace the first 30 minutes awake with water, light movement, and your single highest-leverage task.",
    },
    {
      id: "lu-sm-disc-legacy",
      name: "Integrated Mastery & Service Beyond Ego",
      domain: "Masculine Purpose, Standards & Self-Discipline",
      tier: "Mastery",
      parentId: "lu-sm-purp-parent",
      levelReason:
        "The highest stage balances fierce personal capability with generosity, mentorship, and stewardship toward the people you lead.",
      what: "Integrated mastery unites strength, taste, social grace, financial stability, and emotional depth—turning self-improvement outward toward mentoring younger men, protecting family, and building enduring value for your community.",
      when: "Cultivate deliberately once your personal base of discipline, finances, and relationships is solid and sustainable.",
      why: "Pure self-optimization eventually feels hollow and narcissistic. Putting strength in service of others creates deep peace, durable respect, and a life worth remembering.",
      practice:
        "Commit to mentoring one younger peer or contributing regularly to one local cause with your real time and judgment—zero social media posting required.",
    },
  ],
};
