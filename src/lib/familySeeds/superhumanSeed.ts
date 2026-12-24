import type { FamilySeedPack } from "./types";

export const SUPERHUMAN_DOMAINS = [
  "Strength, Hypertrophy & Functional Power",
  "Striking & Stand-Up Combat",
  "Grappling, Clinch & Ground Control",
  "Energy Systems & Combat Conditioning",
  "Mobility, Prehab & Joint Resilience",
  "Sleep, Recovery & Nervous System Regulation",
  "Nutrition, Body Composition & Longevity",
] as const;

export const SUPERHUMAN_SEED_PACK: FamilySeedPack = {
  id: "superhuman-combatbuilding-v1",
  family: "Superhuman & Combatbuilding",
  title: "Superhuman & Combatbuilding Athletic Pack",
  practiceHeading: "In Training:",
  domains: SUPERHUMAN_DOMAINS,
  skills: [
    // 1. Strength, Hypertrophy & Functional Power (6)
    {
      id: "lu-sh-str-parent",
      name: "Compound Strength & Progressive Overload",
      domain: "Strength, Hypertrophy & Functional Power",
      tier: "Foundation",
      levelReason:
        "Raw strength is the multiplier behind every athletic quality—power, striking force, grappling leverage, and injury armor all sit on top of it.",
      what: "Compound strength training develops full-body force through fundamental movement patterns—squat, hinge, horizontal/vertical push, horizontal/vertical pull, and loaded carries—progressed systematically via load, reps, tempo, or crisp execution.",
      when: "Anchor 3–4 strength sessions weekly across every training block, reducing volume slightly during high-sparring combat peaks so recovery stays ahead of fatigue.",
      why: "Progressive multi-joint lifting increases lean muscle mass, tendon density, bone strength, and hormonal resilience far faster than random high-fatigue circuits.",
      practice:
        "Log every working set for four core patterns (e.g., squat, RDL, press, weighted pull-up). When all target sets hit the top of your rep range with crisp bar speed, add 2.5–5 lb next session.",
    },
    {
      id: "lu-sh-str-bracing",
      name: "Bracing, Hinges & Movement Mechanics",
      domain: "Strength, Hypertrophy & Functional Power",
      tier: "Foundation",
      parentId: "lu-sh-str-parent",
      levelReason:
        "Learning to lock the spine with 360-degree breath and hinge through the hips protects your lower back for decades of heavy lifting and combat.",
      what: "Intra-abdominal bracing expands the ribcage and abdominal wall evenly around the spine before initiating force, paired with true hip-hinge mechanics, neutral cervical alignment, and full-foot tripod stability.",
      when: "Execute consciously on every rep of squats, deadlifts, overhead presses, loaded carries, and explosive throws until bracing becomes automatic under load.",
      why: "Energy leaks through a soft trunk cost force output and shift shear stress directly into lumbar discs. Tight bracing makes heavy weights feel lighter and doubles grappling base stability.",
      practice:
        "Before your next hinge set, place thumbs on your obliques, inhale wide into your belt line (not upward into your shoulders), lock down the ribs, and keep lats packed as the bar grazes your legs.",
    },
    {
      id: "lu-sh-str-hypertrophy",
      name: "Combatbuilding Hypertrophy & Aesthetic Balance",
      domain: "Strength, Hypertrophy & Functional Power",
      tier: "Intermediate",
      parentId: "lu-sh-str-parent",
      levelReason:
        "After mastering compound form, targeted hypertrophy fills out athletic armor—upper back, shoulders, neck, forearms, and posterior chain—without slowing movement.",
      what: "Combatbuilding hypertrophy uses controlled eccentrics, full stretched ranges of motion, and moderate-to-high reps (8–15) close to technical failure to add dense, functional muscle across shoulders, upper back, arms, core, and legs.",
      when: "Place 2–3 targeted accessory movements after your main compound lifts so size work complements force production without wrecking joints before sparring.",
      why: "Strategic muscle across the traps, neck, shoulders, and core absorbs impact, improves joint leverage, and creates an unmistakably athletic combat physique.",
      practice:
        "Pick one weak link per 8-week block (rear delts, neck, forearms, or hamstrings) and add 6–8 crisp weekly sets stopped 1–2 reps shy of form breakdown using a controlled 3-second lowering tempo.",
    },
    {
      id: "lu-sh-pow-parent",
      name: "Explosive Power & Rate of Force Development",
      domain: "Strength, Hypertrophy & Functional Power",
      tier: "Intermediate",
      parentId: undefined,
      levelReason:
        "Max strength moves slowly; combat and athleticism require producing huge force in fractions of a second.",
      what: "Power training bridges gym strength to fast movement using low-rep, maximal-intent lifts—box jumps, medicine-ball rotational slams, kettlebell swings, trap-bar jumps, and contrast pairings—performed fully fresh.",
      when: "Program 10–15 minutes at the very start of strength sessions right after warm-up, stopping each set the moment bar or jump speed visibly drops.",
      why: "Peak force matters less in a real exchange than how fast you can access it. Training rate of force sharpens knockout snap, takedown entry speed, and sprint acceleration.",
      practice:
        "Pair 3 crisp trap-bar jumps or rotational med-ball slams with 90 seconds full rest before your main compound work. Focus on maximum speed per rep—never chase burning lungs during power blocks.",
    },
    {
      id: "lu-sh-pow-carries",
      name: "Loaded Carries, Grip & Rotational Core",
      domain: "Strength, Hypertrophy & Functional Power",
      tier: "Foundation",
      parentId: "lu-sh-pow-parent",
      levelReason:
        "Grip, bracing under motion, and anti-rotation torque deliver immediate crossover to lifting, grappling, and real-world durability.",
      what: "Functional stability trains moving under asymmetric and heavy loads—farmer walks, suitcase carries, sandbag holds, Pallof presses, and landmine rotations—cementing crushing grip and bulletproof trunk transfer.",
      when: "Drop 2–3 short bouts at the end of strength sessions 2–3 times weekly, rotating bilateral heavy carries with unilateral offset holds.",
      why: "Your hands and trunk are the narrowest bottleneck connecting strong hips to an opponent or barbell. Heavy carries fix shoulder stability and build real-world conditioning without joint pounding.",
      practice:
        "Finish your next lower-body day with 3 × 30-meter suitcase carries per side holding a heavy dumbbell strictly vertical without leaning toward or away from the load.",
    },
    {
      id: "lu-sh-pow-plyo",
      name: "Reactive Plyometrics & Elastic Stiffness",
      domain: "Strength, Hypertrophy & Functional Power",
      tier: "Mastery",
      parentId: "lu-sh-pow-parent",
      levelReason:
        "True reactive speed demands healthy tendons, solid squat strength, and low body-fat control before chasing intense drop contacts.",
      what: "Reactive plyometrics trains the stretch-shortening cycle—pogo hops, hurdle bounds, depth drops, and split-stance switches—teaching tendons and calves to store and rebound elastic energy with razor-short ground contact.",
      when: "Layer in low-volume blocks (40–60 total crisp contacts per session) twice weekly only when Achilles, knees, and hips are pain-free.",
      why: "Springy footwork lets fighters dart in and out of range effortlessly while sprinting and cutting feel nearly weightless.",
      practice:
        "Start sessions with 2 × 15 rhythmic pogo hops focusing on quiet, stiff ankles and minimal ground contact time—stop immediately if landings become loud or heavy.",
    },

    // 2. Striking & Stand-Up Combat (6)
    {
      id: "lu-sh-stk-parent",
      name: "Stance, Footwork & Range Management",
      domain: "Striking & Stand-Up Combat",
      tier: "Foundation",
      levelReason:
        "Power punches thrown off-balance miss and get countered. Footwork and balanced stance govern every exchange before a single strike lands.",
      what: "Stand-up movement establishes an athletic fighting stance—soft knees, staggered base, chin tucked, hands framed—paired with crisp step-drag footwork, pivots, and constant control of kicking, boxing, and clinch distance.",
      when: "Drill consciously during every shadowboxing round, bag session, and warm-up until crossing feet or dropping hands stops happening under pressure.",
      why: "Whoever controls distance dictates who hits and who gets hit. Clean footwork turns offense and defense into seamless single motions.",
      practice:
        "Shadowbox one full 3-minute round without throwing a single strike—purely glide forward, back, left, right, and pivot off a taped center line while maintaining identical foot width and relaxed guard.",
    },
    {
      id: "lu-sh-stk-jab",
      name: "The Jab, Straight Line Punches & Hip Snap",
      domain: "Striking & Stand-Up Combat",
      tier: "Foundation",
      parentId: "lu-sh-stk-parent",
      levelReason:
        "A crisp, non-telegraphed jab and rear cross form the spine of every striking art from boxing to MMA.",
      what: "Linear punching generates snap from ground reaction force up through hip rotation, shoulder turnover, and straight-line hand return—keeping the chin protected behind the lead shoulder and the rear hand glued to the cheek.",
      when: "Build high-volume reps on the mirror, heavy bag, and focus mitts daily, pairing single jabs with rhythmic feints and immediate exit steps.",
      why: "The jab measures range, blinds opponents, disrupts rhythm, and sets up every knockout combination and takedown entry while exposing almost no target.",
      practice:
        "Throw 100 disciplined jabs on the heavy bag focusing solely on zero elbow flare, straight return directly to your brow, and stepping slightly offline after every third jab.",
    },
    {
      id: "lu-sh-stk-kicks",
      name: "Low Kicks, Body Kicks & Teep Control",
      domain: "Striking & Stand-Up Combat",
      tier: "Intermediate",
      parentId: "lu-sh-stk-parent",
      levelReason:
        "Integrating lower-body weapons opens eight-limb range while requiring balanced pivoting and hip rotation.",
      what: "Effective kicking pairs the snapping push kick (teep) for linear distance control with full hip-turnover round kicks attacking calves, thighs, ribs, and guard—landing hard with the lower shin while keeping the opposite hand guarding.",
      when: "Blend behind straight punches or feints so kicks land mid-step instead of getting caught or checked. Use the teep proactively against forward pressure.",
      why: "Sharp low kicks dismantle stance and mobility within rounds, while a snappy teep stops aggressive rushers cold at almost zero energy cost.",
      practice:
        "Drill the basic 3-beat combo on the bag: jab → step-in cross → pivot on lead ball-of-foot into rear shin kick, returning cleanly back into stance every single rep.",
    },
    {
      id: "lu-sh-def-parent",
      name: "Striking Defense, Guards & Countering",
      domain: "Striking & Stand-Up Combat",
      tier: "Intermediate",
      levelReason:
        "Anyone can learn to hit bags hard; calm defensive layering under live fire separates hobbyists from sharp fighters.",
      what: "Striking defense combines layered tools by range—footwork exits, high/long guard frames, parries, slips, rolls, and shin checks—transitioned straight into sharp counter-strikes while the opponent is momentarily extended.",
      when: "Train live inside controlled technical sparring, partner touch-drills, and reflex work where speed stays crisp and power stays respectful.",
      why: "Taking less damage preserves brain health, keeps vision clear during chaotic rounds, and drains opponent confidence rapidly when clean shots vanish.",
      practice:
        "Run 3 technical 'defense-only' partner rounds per week where your partner throws controlled 1-2s and you answer strictly with parry, slight slip, or half-step back—eyes wide open, never flinching.",
    },
    {
      id: "lu-sh-def-head",
      name: "Head Movement, Parries & Vision Under Fire",
      domain: "Striking & Stand-Up Combat",
      tier: "Foundation",
      parentId: "lu-sh-def-parent",
      levelReason:
        "Killing the instinct to close your eyes and pull straight backward is one of the earliest breakthroughs in combat training.",
      what: "Vision-first defense trains reading the chest and lead shoulder triangle while deflecting punches subtly with micro-slips, compact parries, and level changes—staying inside pocket range without losing balance.",
      when: "Drill in slow rhythmic partner work from week one before scaling speed in live sparring rounds.",
      why: "One-inch slips waste almost no energy compared to wild retreats and leave both hands primed for devastating counter shots.",
      practice:
        "Have a partner flick light jab taps toward your forehead for two minutes while you keep eyes locked on their sternum, slipping just two inches outside the punch line.",
    },
    {
      id: "lu-sh-def-feints",
      name: "Feints, Rhythm Breaks & Ring Craft",
      domain: "Striking & Stand-Up Combat",
      tier: "Mastery",
      parentId: "lu-sh-def-parent",
      levelReason:
        "Manipulating opponent reactions through timing and spatial traps represents advanced fight IQ built over hundreds of rounds.",
      what: "Ring craft layers subtle shoulder/hip feints, tempo changes, angle traps, and corner cutting to draw predictable defensive reactions—then punishes the opening half a beat later.",
      when: "Apply across full live sparring and competitive rounds once fundamental strikes and defenses fire on reflex without conscious narration.",
      why: "Physical speed equalizes against sharp opponents; winning the timing and geometry battle lets you dictate exchanges with calm efficiency.",
      practice:
        "In light sparring, spend the first minute cataloguing the exact reaction triggered by your lead-shoulder feint, then script a single two-beat trap exploiting that habit.",
    },

    // 3. Grappling, Clinch & Ground Control (6)
    {
      id: "lu-sh-grp-parent",
      name: "Breakfalls, Base & Clinch Framing",
      domain: "Grappling, Clinch & Ground Control",
      tier: "Foundation",
      levelReason:
        "Every grappler must first learn to fall safely without snapping wrists and keep balanced base when pushed, pulled, or tied up.",
      what: "Foundational grappling covers chin-tucked breakfalls, staggered wrestling stance, pummeling for underhooks, inside head position, and structural bone-on-bone frames that prevent bigger opponents from collapsing your posture.",
      when: "Practice breakfalls every mat warm-up; drill underhook pummeling and collar-tie frames at the start of every clinch or wrestling round.",
      why: "Safe falling prevents collarbone and wrist injuries immediately, while proper skeletal framing saves massive arm strength during close-quarters stalemates.",
      practice:
        "Execute 10 clean back/side breakfalls with chin pinned to sternum and flat forearm slap, followed by 2 minutes of alternating pummeling battles keeping your forehead tucked into the opponent's temple.",
    },
    {
      id: "lu-sh-grp-takedowns",
      name: "Level Changes, Entries & Takedown Defense",
      domain: "Grappling, Clinch & Ground Control",
      tier: "Intermediate",
      parentId: "lu-sh-grp-parent",
      levelReason:
        "Deciding whether a confrontation stays standing or hits the ground gives complete tactical freedom.",
      what: "Takedown mechanics unite crisp knee-bending level changes, head-in-chest penetration steps, double/single-leg finishes, body-lock trips, and immediate sprawling with cross-face hip pressure to shut down opponent shots.",
      when: "Drill shots cleanly off feints or high-guard reactions; trigger sprawls instantaneously whenever an opponent's head drops below yours.",
      why: "A reliable sprawl neutralizes dedicated wrestlers while clean entries let you neutralize sharp strikers and claim dominant top position at will.",
      practice:
        "Run 20 explosive shot-to-sprawl flow reps: drop hips vertically keeping chest upright, fire penetration step, then immediately pop back, kick hips down hard, and finish with heavy shoelaces on the mat.",
    },
    {
      id: "lu-sh-grp-clinch",
      name: "Muay Thai Clinch & Off-Balancing",
      domain: "Grappling, Clinch & Ground Control",
      tier: "Intermediate",
      parentId: "lu-sh-grp-parent",
      levelReason:
        "Close-range tie-ups happen constantly in real encounters; dominating the clinch removes panic and neutralizes wild brawlers.",
      what: "Clinch control manages posture through inside bicep ties, elbow wedges, plum grips, hip switches, and rotational kazushi (off-balancing) so opponents constantly catch their weight while you land knees, elbows, or sweeps.",
      when: "Engage deliberately when closing through punches, backing someone toward walls/ropes, or shutting down heavy hook throwers inside pocket range.",
      why: "In untrained hands, the clinch burns gas fast and causes claustrophobia; with clean frames, you control breathing, angles, and strikes effortlessly.",
      practice:
        "Partner drill 3 × 2-minute light clinch flow rounds focusing purely on winning inside hand control and forcing your partner's feet to move with lateral hip turns before throwing light knee touches.",
    },
    {
      id: "lu-sh-grd-parent",
      name: "Positional Hierarchy, Escapes & Pins",
      domain: "Grappling, Clinch & Ground Control",
      tier: "Foundation",
      levelReason:
        "Before hunting flashy submissions, staying calm and surviving cleanly underneath a heavy opponent keeps you un-panicked and dangerous.",
      what: "Ground control follows the positional ladder—back control, mount, knee-on-belly, side control, guard—anchored by hip escapes (shrimping), bridging, wedge frames, and systematic weight distribution when pinning from on top.",
      when: "Drill escapes daily from worst-case bottom positions before expanding attacking chains. Always prioritize frames and hip angle before pushing blindly with arms.",
      why: "Survival removes claustrophobic panic and slashes energy burn in half. Once you know you can escape bad pins, your entire grappling game turns fearless.",
      practice:
        "Start 3 live positional rounds inside bad side-control or mount: tuck elbows tight, build forearm frame at hip/neck, bridge sharply to make millimeters of space, and shrimp hips straight to guard.",
    },
    {
      id: "lu-sh-grd-escapes",
      name: "Hip Escapes, Framing & Guard Retention",
      domain: "Grappling, Clinch & Ground Control",
      tier: "Foundation",
      parentId: "lu-sh-grd-parent",
      levelReason:
        "Hip mobility paired with knee-elbow connection is the single most valuable early skill in ground fighting.",
      what: "Guard retention keeps your knees between your chest and the opponent using active hip movement, inside hooks, and forearm wedges—preventing flat-backed chest compression even against heavier passing pressure.",
      when: "Engage immediately the moment someone tries to step past your feet or drop hips into side control.",
      why: "Flat on your back with elbows flared equals zero leverage and rapid gas-out. Keeping knees tucked and shoulders angled preserves recovery and creates effortless sweeps.",
      practice:
        "Warm up every mat session with 2 lengths of technical hip escapes (shoulders stay compact, hips fire backward fast) and 2 minutes of feet-and-knees retention sparring with no hands allowed.",
    },
    {
      id: "lu-sh-grd-subs",
      name: "High-Percentage Submissions & Control Chains",
      domain: "Grappling, Clinch & Ground Control",
      tier: "Mastery",
      parentId: "lu-sh-grd-parent",
      levelReason:
        "Effective finishing systems chain 2–3 complementary threats seamlessly while staying pinned to dominant control.",
      what: "High-percentage submission systems master timeless, battle-tested mechanics—rear-naked choke, arm-triangle, guillotine, kimura trap, and straight armbar—linked in action-reaction pairs so defending one opens the next.",
      when: "Launch attacks only after securing chest-to-chest pressure, inside control, or isolation so missed finishes never surrender top position.",
      why: "Relying on lucky one-shot tricks fails under real adrenaline. Chaining classic strangles and joint locks finishes tough opponents smoothly with minimal brute force.",
      practice:
        "Pick one dominant position (e.g., back control) and map two linked finishes: choke threat forces chin/hand defense, which immediately feeds grip stripping or transition to the opposite side.",
    },

    // 4. Energy Systems & Combat Conditioning (6)
    {
      id: "lu-sh-end-parent",
      name: "Aerobic Base & Cardiac Output",
      domain: "Energy Systems & Combat Conditioning",
      tier: "Foundation",
      levelReason:
        "Every explosive round runs on the aerobic tank that refills ATP between bursts—without it, strength vanishes in 90 seconds.",
      what: "Zone 2 aerobic training keeps heart rate steady in a nasal-breathable conversational pace (roughly 60–70% max HR) for 35–60 minutes, expanding stroke volume, capillary density, and mitochondrial efficiency.",
      when: "Complete 2–3 steady sessions weekly via incline walking, easy jogging, cycling, rowing, or low-intensity shadow/bag flow on non-heavy days.",
      why: "A deep aerobic base speeds recovery between sparring rounds and gym sets, lowers resting heart rate, clears stress hormones, and dramatically extends healthspan.",
      practice:
        "Run 40 minutes of steady incline walking or easy bike strictly nasal-breathing from start to finish; if your mouth needs to open, drop intensity 5% immediately.",
    },
    {
      id: "lu-sh-end-nasal",
      name: "Nasal Breathing & Between-Round Recovery",
      domain: "Energy Systems & Combat Conditioning",
      tier: "Foundation",
      parentId: "lu-sh-end-parent",
      levelReason:
        "Controlling breath pacing stops early panic breathing and buys extra rounds of composure quickly.",
      what: "Breath discipline keeps breathing rhythmic and nasal during moderate output, shifting to sharp exhales on strikes and rapid recovery down-regulation (long exhales) the second the bell rings.",
      when: "Use it throughout steady cardio, lifting rest intervals, and the 60-second stool break between combat rounds.",
      why: "Uncontrolled mouth gasping spikes heart rate unnecessarily and tightens shoulders. Faster heart-rate recovery between rounds directly translates to fresher legs in late exchanges.",
      practice:
        "Measure your 60-second heart-rate drop after a hard bag or interval round while sitting upright with slow 4-second nasal inhales and 6-second exhales; aim to widen that drop over eight weeks.",
    },
    {
      id: "lu-sh-end-vo2",
      name: "VO2 Max & Threshold Capacity",
      domain: "Energy Systems & Combat Conditioning",
      tier: "Intermediate",
      parentId: "lu-sh-end-parent",
      levelReason:
        "Once your base aerobic engine is steady, high-ceiling intervals push the absolute pace you can sustain without hitting the wall.",
      what: "VO2 max intervals sustain demanding 3–4 minute aerobic peaks near 85–92% max HR separated by active easy recoveries (Norwegian 4×4 protocol or hard round pacing), raising maximum oxygen uptake and lactate clearance.",
      when: "Slot 1 focused session weekly during building or fight-camp phases, separated at least 48 hours from heavy lower-body strength work.",
      why: "High VO2 max is one of the strongest predictors of both athletic dominance under pressure and all-cause mortality reduction across decades.",
      practice:
        "Complete 4 × 3–4 minute hard-but-repeatable bouts on an assault bike, track, or rowing erg with 3 minutes easy spin between; keep every round within 5% of the same output.",
    },
    {
      id: "lu-sh-met-parent",
      name: "Anaerobic Power & Repeatability",
      domain: "Energy Systems & Combat Conditioning",
      tier: "Intermediate",
      levelReason:
        "Real combat alternates idle stalking with brutal 10-second scrambles—repeat sprint ability wins late rounds.",
      what: "Alactic and lactic repeatability alternates brief all-out bursts (6–15 seconds) with active incomplete or full recoveries, training muscles to buffer acid and keep snapping explosively when fatigued.",
      when: "Layer in selectively 1–2 times weekly for 4–8 weeks ahead of sparring peaks or athletic benchmarks; taper off afterward to avoid frying the CNS.",
      why: "Pure slow cardio leaves you flat in violent scrambles; pure all-out grinders burn you out. Targeted repeat-burst work sharpens explosive recovery on demand.",
      practice:
        "Perform 8 rounds of 10-second maximal assault-bike sprints or relentless heavy-bag flurries followed by 50 seconds crisp movement and controlled nasal breathing.",
    },
    {
      id: "lu-sh-met-pace",
      name: "Pacing Intelligence & Adrenaline Dump Control",
      domain: "Energy Systems & Combat Conditioning",
      tier: "Mastery",
      parentId: "lu-sh-met-parent",
      levelReason:
        "Relaxed efficiency under real stakes beats wild exertion—most beginners gas out mentally before muscles fail.",
      what: "Adrenaline management recognizes tension traps (clenched jaw, elevated shoulders, white-knuckle grip) during intense pressure and consciously sheds wasted effort so 100% power stays reserved for clean impact moments.",
      when: "Practice during hard live sparring, competitive rolls, and high-pressure testing workouts.",
      why: "Staying loose drops oxygen cost dramatically. Fighters who relax inside chaos stay lucid, sharp, and devastating long after tense opponents drown in lactic acid.",
      practice:
        "Mid-round during your next intense roll or bag round, run a 1-second scan: unclench jaw, drop shoulders half an inch, loosen idle hands between shots, and release a crisp sigh exhale.",
    },
    {
      id: "lu-sh-met-work",
      name: "Rucking & Outdoor Grit Conditioning",
      domain: "Energy Systems & Combat Conditioning",
      tier: "Foundation",
      parentId: "lu-sh-end-parent",
      levelReason:
        "Low-impact loaded hiking builds postural toughness, legs, and quiet mental stamina accessible to any schedule.",
      what: "Rucking walks briskly across hills or city routes carrying a snug 15–35 lb backpack with upright posture, blending aerobic output, upper-back endurance, foot conditioning, and outdoor sunlight.",
      when: "Substitute once a week for traditional indoor Zone 2 cardio—ideal for weekend resets with friends or solitary clearing walks.",
      why: "Unlike high-mileage pounding on pavement, rucking strengthens tendons, posture, and calorie burn while leaving combat joints fresh and stress sharply lower.",
      practice:
        "Start with a 35-minute brisk walk wearing 15–20 lb high and tight against your upper back—step lightly on hills and keep shoulders proud without leaning backward.",
    },

    // 5. Mobility, Prehab & Joint Resilience (6)
    {
      id: "lu-sh-mob-parent",
      name: "End-Range Joint Mobility & CARs",
      domain: "Mobility, Prehab & Joint Resilience",
      tier: "Foundation",
      levelReason:
        "Flexibility you cannot control invites tears in high-speed combat; active end-range control armor-plates every major joint.",
      what: "Controlled Articular Rotations (CARs) and active mobility drills move ankles, knees, hips, thoracic spine, shoulders, and neck slowly through their largest pain-free circles under light muscular tension every single day.",
      when: "Run a crisp 8-minute morning routine and brief pre-training joint prep before lifting, striking, or grappling.",
      why: "Daily active rotation lubricates cartilage, feeds nervous-system joint maps, flags tight spots early before they become strains, and unlocks cleaner squat depth and higher kicks.",
      practice:
        "Every morning right after drinking water, trace 3 slow, deliberate full-range circles per major joint—neck, shoulders, T-spine, hips, ankles—irradiating slight core tension so only the target joint moves.",
    },
    {
      id: "lu-sh-mob-hips",
      name: "Hip Capsule, Adductor & Kick-Height Mobility",
      domain: "Mobility, Prehab & Joint Resilience",
      tier: "Foundation",
      parentId: "lu-sh-mob-parent",
      levelReason:
        "Stiff hips silently rob squat depth, force lower-back rounding during hinges, and cap grappling guard flexibility.",
      what: "Hip mobility builds active internal/external rotation, hip-flexor extension, and adductor length through 90/90 transitions, Cossack squats, couch stretches, and loaded end-range holds.",
      when: "Stack 10 minutes after lower-body lifts or mat classes when tissues are warm and receptive.",
      why: "Mobile, strong hips unlock pain-free high kicks, deeper athletic stances, safer takedown sprawls, and far less lower-back wear over decades.",
      practice:
        "Perform 3 × 8 slow 90/90 hip switches keeping torso tall without pushing hands down for assistance, followed by 60 seconds per side of glute-squeezed couch stretch.",
    },
    {
      id: "lu-sh-mob-tspine",
      name: "Thoracic Rotation & Shoulder Armor",
      domain: "Mobility, Prehab & Joint Resilience",
      tier: "Intermediate",
      parentId: "lu-sh-mob-parent",
      levelReason:
        "Punching snap, clean overhead pressing, and healthy shoulders during grappling frames all require a supple mid-back.",
      what: "Upper-quarter resilience pairs thoracic extension/rotation drills (open-books, quadruped thread-the-needle) with scapular upward rotation, external rotator endurance, and dead-hang shoulder decompression.",
      when: "Run daily before upper-body lifting or striking sessions, especially if desk posture pulls your shoulders forward.",
      why: "A locked mid-back forces rotator cuffs and the lower neck to over-rotate during punches and presses. Restoring T-spine glide prevents chronic impingement.",
      practice:
        "Accumulate 2 minutes of relaxed passive or slightly active bar dead-hangs plus 2 × 12 banded face pulls with a crisp 2-second external rotation squeeze at the top.",
    },
    {
      id: "lu-sh-pre-parent",
      name: "Tendon Durability & Injury Prehab",
      domain: "Mobility, Prehab & Joint Resilience",
      tier: "Intermediate",
      parentId: undefined,
      levelReason:
        "Consistent years of unbroken training crush sporadic intense peaks interrupted by preventable tears.",
      what: "Prehab fortifies historically fragile zones—knees, Achilles, hamstrings, wrists, elbows, and neck—using slow eccentrics, long-hold isometrics, and controlled range loading before acute pain appears.",
      when: "Weave 2 micro-doses (5–8 minutes) into warm-ups or cool-downs weekly instead of waiting until an injury forces shutdown.",
      why: "Tendons remodel much slower than muscle bellies. Intentional low-stress loading builds steel-cable connective tissue able to absorb heavy sprints, checks, and armbar pressure.",
      practice:
        "Add 2 × 30-second bent-knee split-squat holds (knees past toes with heel grounded) and light Nordic/hamstring bridge eccentrics twice weekly after conditioning.",
    },
    {
      id: "lu-sh-pre-neck",
      name: "Neck, Wrist & Shin Conditioning",
      domain: "Mobility, Prehab & Joint Resilience",
      tier: "Intermediate",
      parentId: "lu-sh-pre-parent",
      levelReason:
        "Combat-specific armor protects the exact joints and impact zones exposed first in contact training.",
      what: "Combat armor builds graded neck strength (4-way isometric/harness work), wrist extensor/flexor balance for heavy bag punching, and progressive shin adaptation through disciplined heavy-bag striking.",
      when: "Build slowly across months—never smash bruising drills with reckless intensity; steady micro-stress remodels bone and tendon cleanly.",
      why: "A resilient neck stabilizes the skull against unexpected force and resists clinch manipulation; braced wrists let you throw full-power hooks without sprains.",
      practice:
        "Complete 2 × 20 slow controlled neck nods and side tilts off a bench edge (bodyweight or very light plate) plus wrist roller/reverse curls once or twice per week.",
    },
    {
      id: "lu-sh-pre-deload",
      name: "Auto-Regulation & Joint Deloading",
      domain: "Mobility, Prehab & Joint Resilience",
      tier: "Mastery",
      parentId: "lu-sh-pre-parent",
      levelReason:
        "Knowing when to pull back 30% for one strategic week separates lifelong beasts from burned-out former athletes.",
      what: "Auto-regulation tracks objective readiness signals (grip strength, bar speed, resting heart rate, nagging joint aches, sleep debt) and runs scheduled or reactive deload weeks—cutting volume 40–50% while maintaining light crisp movement.",
      when: "Run planned deloads every 6–8 hard weeks or immediately when performance dips two consecutive sessions alongside heavy joint ache.",
      why: "Adaptation happens during recovery, not during breakdown. Smart deloading sheds hidden fatigue so strength, explosiveness, and motivation rebound sharper.",
      practice:
        "When feeling ground down, keep your exact training schedule but slash working sets in half, leave 3–4 reps in reserve, and double down on 8+ hours of sleep and walking.",
    },

    // 6. Sleep, Recovery & Nervous System Regulation (5)
    {
      id: "lu-sh-rec-parent",
      name: "Sleep Architecture & Circadian Anchoring",
      domain: "Sleep, Recovery & Nervous System Regulation",
      tier: "Foundation",
      levelReason:
        "No supplement, ice bath, or program rescues chronic 5-hour sleep—sleep is the #1 legal performance enhancer on earth.",
      what: "Sleep architecture locks consistent wake/bed times, morning outdoor sunlight viewing, cool dark bedroom acoustics (65–68°F), caffeine cutoffs 8–10 hours before bed, and calm digital wind-downs for deep slow-wave and REM recovery.",
      when: "Protect 7.5–9 hours nightly with zero heroic glorification of chronic sleep debt.",
      why: "Deep sleep drives growth hormone release, tissue repair, immune defense, and testosterone; REM consolidates complex motor skills (every striking and grappling pattern you drilled).",
      practice:
        "Get 10 minutes of unfiltered outdoor morning light within 30 minutes of waking, stop caffeine strictly by early afternoon, and drop screens 45 minutes before lights out for seven nights.",
    },
    {
      id: "lu-sh-rec-wind",
      name: "Evening Down-Regulation Protocol",
      domain: "Sleep, Recovery & Nervous System Regulation",
      tier: "Foundation",
      parentId: "lu-sh-rec-parent",
      levelReason:
        "Late-night training and bright screens leave sympathetic adrenaline humming hours past bedtime unless you signal safety actively.",
      what: "Evening down-regulation shifts the autonomic nervous system smoothly from fight-or-flight into rest-and-digest using warm showers, dim overhead lighting, light stretching, reading on paper, and slow exhale breathing.",
      when: "Run the 45-minute landing sequence every night—especially after evening sparring classes or high-stress workdays.",
      why: "Falling asleep fast and minimizing 3 a.m. cortisol awakenings doubles the recovery quality of every hour spent in bed.",
      practice:
        "Keep lamps low and warm after sunset, take a hot shower 60 minutes pre-bed (body-core cooling triggers sleep onset), and breathe 4-in / 8-out for five quiet minutes once in bed.",
    },
    {
      id: "lu-sh-ns-parent",
      name: "Autonomic Regulation & NSDR",
      domain: "Sleep, Recovery & Nervous System Regulation",
      tier: "Intermediate",
      levelReason:
        "High output across work, lifting, and combat requires an equally sharp brake pedal to reset the nervous system mid-day.",
      what: "Nervous system tools—physiological sighs (double inhale, long exhale), Non-Sleep Deep Rest (NSDR / yoga nidra), and breath holds—drop heart rate rapidly, flush cognitive fatigue, and restore calm focus between intense blocks.",
      when: "Run a 10–15 minute NSDR lie-down after brutal midday sessions or poor sleep nights; use physiological sighs anywhere in real time.",
      why: "Chronic low-grade fight-or-flight burns calories, shrinks HRV, disrupts digestion, and flattens explosiveness. Fast down-shifting preserves peak drive all week.",
      practice:
        "Next time you sleep under 6.5 hours or feel wired after a brutal afternoon, lie flat eyes closed with a guided 10-minute body-scan NSDR track instead of slamming extra caffeine.",
    },
    {
      id: "lu-sh-ns-thermal",
      name: "Heat, Cold & Contrast Exposure",
      domain: "Sleep, Recovery & Nervous System Regulation",
      tier: "Intermediate",
      parentId: "lu-sh-ns-parent",
      levelReason:
        "Deliberate thermal stress works best as a precision amplifier once sleep, nutrition, and consistent training are already nailed.",
      what: "Thermal hormesis pairs dry/steam sauna sessions (15–20 min post-training for cardiovascular and heat-shock adaptation) with deliberate cold exposure (1–3 min calm nasal control for alertness and stress inoculation)—separated from hypertrophy windows.",
      when: "Schedule sauna 2–4× weekly post-cardio or evening; place cold exposure mornings or post-skill work (avoid cold immediately after lifting if chasing max muscle growth).",
      why: "Controlled discomfort trains steady breathing against shock reflexes while sauna exposure mimics light cardiovascular strain and boosts heat-tolerance longevity markers.",
      practice:
        "During cold shower or plunge entry, override the gasp reflex within 10 seconds using steady nasal exhales. Hold quiet composure for 90 seconds before stepping out calmly.",
    },
    {
      id: "lu-sh-ns-hrv",
      name: "Readiness Tracking & Fatigue Management",
      domain: "Sleep, Recovery & Nervous System Regulation",
      tier: "Mastery",
      parentId: "lu-sh-ns-parent",
      levelReason:
        "Blending objective metrics with honest body awareness lets high-volume athletes push right to the productive edge without overtraining.",
      what: "Readiness tracking monitors rolling 7-day averages of resting heart rate, HRV, grip squeeze, morning energy, and mood—adjusting intensity dynamically rather than reacting neurotically to a single noisy reading.",
      when: "Check trends every morning for 30 seconds as input to session volume and sparring intensity choices.",
      why: "Ego-driven grinding while sick, inflamed, or deeply suppressed leads to torn ligaments and multi-week layoffs. Intelligent pacing compounds uninterrupted years of elite progression.",
      practice:
        "Establish a simple 3-metric morning check (sleep hours, resting pulse/HRV, 1–5 subjective freshness). Whenever two metrics sit red simultaneously, swap hard sparring for Zone 2 and mobility.",
    },

    // 7. Nutrition, Body Composition & Longevity (5)
    {
      id: "lu-sh-nut-parent",
      name: "Protein Anchor & Performance Fueling",
      domain: "Nutrition, Body Composition & Longevity",
      tier: "Foundation",
      levelReason:
        "Training breaks tissue down; quality food rebuilds it denser and fuels razor-sharp output on mats and barbells.",
      what: "Performance fueling anchors daily meals on whole-food protein (roughly 0.8–1.0 g per lb of target bodyweight), timed easily digested carbohydrates around intense training, healthy fats for hormones, and micronutrient-dense plants.",
      when: "Execute simply across 3–4 repeatable daily meals without turning eating into fragile perfectionism.",
      why: "Adequate protein protects lean muscle during fat loss and speeds repair after bruising sessions, while peri-workout carbs prevent flat late-round crashes and cortisol spikes.",
      practice:
        "Hit 35–45g of whole-food protein in your first meal of the day and include a clean carb source (rice, fruit, potatoes, oats) 60–90 minutes before intense combat or leg sessions.",
    },
    {
      id: "lu-sh-nut-hydra",
      name: "Hydration, Electrolytes & Cramp Prevention",
      domain: "Nutrition, Body Composition & Longevity",
      tier: "Foundation",
      parentId: "lu-sh-nut-parent",
      levelReason:
        "Even mild 2% dehydration drops reaction speed, strength output, and mental focus noticeably.",
      what: "Electrolyte hydration matches clean water intake with adequate sodium, potassium, and magnesium—scaled upward heavily around heavy sweat sparring, saunas, and humid summer blocks.",
      when: "Front-load 500–750 ml water plus light sodium upon waking, sip smoothly during long sessions, and replenish sweat losses immediately afterward.",
      why: "Sweat-heavy athletes drinking only plain water dilute serum sodium, causing sluggishness, headaches, and painful mid-roll cramps.",
      practice:
        "Keep a measured 1L bottle nearby with a pinch of sea salt or balanced electrolyte mix during every combat or sauna session—aim for pale-straw urine by midday.",
    },
    {
      id: "lu-sh-nut-comp",
      name: "Phased Cuts, Leanness & Lean Mass Gains",
      domain: "Nutrition, Body Composition & Longevity",
      tier: "Intermediate",
      parentId: "lu-sh-nut-parent",
      levelReason:
        "Managing structured slight surpluses and controlled cuts beats spinning wheels at maintenance for years.",
      what: "Phased body composition alternates sustainable 8–16 week moderate deficits (0.5–0.75% bodyweight/week while lifting heavy) with slow lean-gain phases and restorative maintenance blocks to protect hormones and metabolism.",
      when: "Adjust calories in small 200–300 kcal steps only after two flat weeks of rolling average scale weight and waist measurements.",
      why: "Crash dieting shreds hard-earned muscle, kills libido, and ruins training output; disciplined phased cycles lock in razor-sharp athletic leanness cleanly.",
      practice:
        "Track morning weigh-ins plus weekly navel waist measurement, using 7-day rolling averages rather than obsessing over single-day water fluctuations from salt or hard workouts.",
    },
    {
      id: "lu-sh-lon-parent",
      name: "Biomarker Audits & Metabolic Health",
      domain: "Nutrition, Body Composition & Longevity",
      tier: "Mastery",
      parentId: "lu-sh-nut-parent",
      levelReason:
        "Looking elite on the outside while ignoring lipids, inflammation, or insulin sensitivity leaves massive blind spots.",
      what: "Preventive biomarker tracking checks comprehensive annual/semi-annual blood panels—ApoB, fasting insulin, HbA1c, hs-CRP, thyroid, ferritin, Vitamin D, and hormonal balance—guiding targeted lifestyle or physician-reviewed fixes.",
      when: "Run a baseline panel once per year and retest 12 weeks after modifying nutrition, sleep, or body composition meaningfully.",
      why: "Catching quiet metabolic or vascular drift at age 28 or 35 buys decades of high-output health when peers begin declining abruptly.",
      practice:
        "Schedule a fasting morning blood panel this quarter and save results cleanly in one longitudinal folder so you track your own trend lines over years instead of relying on loose lab ranges.",
    },
    {
      id: "lu-sh-lon-gut",
      name: "Whole-Food Resilience & Evidence-Based Supps",
      domain: "Nutrition, Body Composition & Longevity",
      tier: "Intermediate",
      parentId: "lu-sh-nut-parent",
      levelReason:
        "Focusing 95% on food quality and only 5% on proven staples saves hundreds monthly and keeps digestion bulletproof.",
      what: "Evidence-based supplementation pairs minimally processed, fiber-diverse whole foods with a razor-short stack of strongly validated staples (e.g., creatine monohydrate, omega-3s, Vitamin D3/K2, magnesium glycinate as labs warrant).",
      when: "Add compounds strictly one at a time after baseline diet, hydration, and sleep are rock-solid—tracking measurable benefit rather than chasing hype.",
      why: "Marketing sells 20-pill morning stacks to compensate for junk sleep and poor food; boring proven basics deliver 95% of real-world results safely for pennies.",
      practice:
        "Audit your cabinet tonight: cut anything lacking strong evidence or clear personal benefit, and standardize 5g daily creatine monohydrate alongside 30g+ whole-food fiber.",
    },
  ],
};
