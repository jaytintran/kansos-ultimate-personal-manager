import type { SeedSkillSpec } from "./types";

export const DOMAINS_CORE_SPECS: SeedSkillSpec[] = [
  // ==========================================================================
  // 1. Computer Science & Fundamentals (10)
  // ==========================================================================
  {
    id: "lu-v3-cs-dsa-parent",
    name: "Data Structures, Algorithms & Complexity",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    levelReason:
      "Every early-career engineer writes loops, collections, and lookups daily. Building intuition for how data layout shapes speed prevents costly mistakes long before you design distributed systems.",
    what: "This foundation covers how computers store, search, sort, and connect information in memory, along with Big-O reasoning to estimate how performance changes as input size grows. It bridges abstract textbook theory with practical code choices such as picking a Map over repeated array scanning or knowing when sorting beats nested comparisons. For a Lean AI Engineer, it also sharpens how you reason about token windows, batching, deduplication, and graph-based workflows.",
    when: "Use this whenever you process lists larger than a few hundred items, combine records from multiple API responses, build search/filter logic, or profile a sluggish endpoint. It is equally valuable during code reviews when someone unknowingly introduces quadratic work inside a request handler. Apply it lightly: do not micro-optimize small static arrays before measuring actual runtime bottlenecks.",
    why: "Choosing the right structure often turns a 10-second task into a 10-millisecond one with zero extra servers or cloud bills. It keeps systems responsive as customer data scales from prototype size to production volume. Strong fundamentals also make it much easier to understand how databases, vector indexes, caches, and compilers behave under the hood.",
    onTheJob:
      "You inherit a dashboard endpoint that matches 25,000 billing items against 4,000 customer records using nested array finds and takes 8 seconds to load. By indexing customers into a hash map keyed by ID, you reduce the join to linear time and drop response latency under 60 milliseconds. Practical tip: keep a quick mental cheat sheet of O(1), O(log n), O(n), and O(n^2) and always benchmark with realistic data sizes.",
  },
  {
    id: "lu-v3-cs-bigo",
    name: "Time & Space Complexity Analysis",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    parentId: "lu-v3-cs-dsa-parent",
    levelReason:
      "Juniors must learn to recognize slow loops and accidental memory growth during everyday feature work. Without this lens, even tiny helpers can freeze a production API once real users arrive.",
    what: "Complexity analysis is a lightweight way to predict how an algorithm's runtime and memory usage grow as the number of records increases. Rather than obsessing over exact CPU cycles, you evaluate growth curves such as constant O(1), linear O(n), linearithmic O(n log n), and quadratic O(n^2). This gives engineers a shared vocabulary to compare implementations quickly before writing benchmarks.",
    when: "Apply it before shipping loops over user-generated datasets, database result hydration, bulk CSV imports, or prompt-assembly pipelines that grow with conversation length. Also revisit it when memory spikes during batch processing or serverless executions hit RAM limits. For small fixed configs, clarity and readability should always win over premature optimization.",
    why: "A solution that feels instant on 50 seed records can silently time out on 50,000 production rows. Early complexity awareness prevents surprise outages, excessive serverless billing, and emergency rewrites right after launch. In Lean AI delivery, it helps you avoid quadratic prompt-history growth or unnecessary repeated embedding calls.",
    onTheJob:
      "While reviewing a pull request that deduplicates retrieved document chunks before calling an LLM, you notice an array.includes check inside a loop. Replacing that inner scan with a Set cuts runtime from quadratic to linear and stabilizes latency on large document collections. Tip: watch out for hidden loops inside convenience helpers like filter, find, sort, and spread copies.",
  },
  {
    id: "lu-v3-cs-collections",
    name: "Arrays, Hash Maps, Sets & Queues",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    parentId: "lu-v3-cs-dsa-parent",
    levelReason:
      "These four building blocks appear in virtually every pull request across TypeScript and Python. Mastering their trade-offs is the fastest win for writing clean, bug-free day-to-day code.",
    what: "Arrays store ordered sequences, hash maps link keys to values for instant lookup, sets track unique membership, and queues process work in first-in-first-out order. Understanding insert, delete, lookup, and memory trade-offs between them lets you model real problems cleanly without unnecessary helper code. Almost every higher-level tool—from Redis caches to job runners—builds directly on these primitives.",
    when: "Use arrays when order and indexing matter, maps when joining or grouping records by ID, sets when enforcing uniqueness, and queues when buffering incoming events or rate-limited API calls. Reach for them immediately when transforming API payloads for UI tables or batching outbound AI requests. Avoid over-abstracting into custom classes when native language structures do the job cleanly.",
    why: "Picking the natural structure shrinks code length, eliminates manual flag variables, and prevents duplicate-entry bugs. Native maps and sets are heavily optimized inside V8 and CPython, delivering speed and reliability for free. Clean data modeling also makes your intent obvious to every teammate reading your function six months later.",
    onTheJob:
      "You write a concurrency limiter in Node.js that processes uploaded PDFs in batches of five using a FIFO queue and tracks already-ingested file hashes in a Set. Duplicates are skipped instantly and memory stays flat even when someone uploads 300 files at once. Tip: in JavaScript, prefer Map/Set over plain objects when keys come from untrusted user input to avoid prototype collisions.",
  },
  {
    id: "lu-v3-cs-graphs",
    name: "Trees, Graphs & Dependency Ordering",
    domain: "Computer Science & Fundamentals",
    tier: "Senior",
    parentId: "lu-v3-cs-dsa-parent",
    levelReason:
      "While juniors occasionally walk a simple nested menu, seniors design cycle detection, permission hierarchies, DAG task runners, and multi-step AI agent graphs where subtle traversal bugs break entire systems.",
    what: "Trees model strict parent-child hierarchies such as folders, org charts, and DOM elements, while graphs allow arbitrary connections including cycles, weights, and multiple paths. Core algorithms like BFS, DFS, shortest path, and topological sorting let you traverse, validate, and schedule connected data safely. Modern AI orchestrators, build tools, and RBAC permission engines rely directly on these concepts.",
    when: "Use tree and graph thinking when implementing drag-and-drop nesting, task dependency pipelines, document section hierarchies, knowledge graphs, or stateful agent workflows. Apply topological sort whenever steps must run in valid dependency order, such as schema migrations or parallel DAG execution. Skip complex graph databases unless multi-hop queries become the core bottleneck of your product.",
    why: "Improper graph handling creates infinite loops, stack overflows, orphaned child records, and deadlocked workflows. Mastering traversal and cycle checks keeps hierarchical UIs and orchestration pipelines mathematically safe. It also lets you visualize execution order clearly when coordinating multiple parallel LLM tool calls or microservices.",
    onTheJob:
      "You build a drag-and-drop Skill Tree where users can nest any skill inside another, and add a descendant-walk cycle guard so dragging a parent into its own grandchild is cleanly blocked with a clear UI warning. In parallel, your workflow runner topologically sorts independent extraction steps to run concurrently. Tip: always track a visited Set on graph walks, and prefer iterative stacks over deep recursion for untrusted depth.",
  },
  {
    id: "lu-v3-cs-formats",
    name: "Data Serialization (JSON, CSV, Protobuf)",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    parentId: "lu-v3-cs-dsa-parent",
    levelReason:
      "Moving data between browsers, APIs, files, databases, and AI models is day-one work. Knowing how each format handles types, size, and errors prevents brittle parsing failures early.",
    what: "Serialization converts in-memory objects into text or binary bytes so they can travel over networks or be saved to disk, then parses them back reliably. JSON is the web's readable default, CSV handles tabular exports, YAML powers configs, and binary formats like Protobuf or Parquet trade readability for speed and compact size. Schema evolution—adding or renaming fields without breaking older clients—sits right alongside format choice.",
    when: "Use JSON for REST APIs, webhooks, and structured LLM responses; CSV/Excel for user exports; YAML for CI/CD and Compose files; and Protobuf/Avro/Parquet when internal services or analytics pipelines move high volumes. Be cautious when moving dates, 64-bit integers, decimals, or nulls across JSON boundaries, because precision and type info can silently disappear. Always validate parsed payloads at your system boundary.",
    why: "Almost every cross-service outage starts with an unexpected type, missing field, or breaking schema change. Understanding serialization costs also cuts network bandwidth, memory spikes, and cold parsing overhead. In AI apps, strict JSON schemas prevent unpredictable text replies from breaking downstream database inserts.",
    onTheJob:
      "A webhook from a payment provider sends timestamps as Unix seconds and amounts as integer cents, while your analytics export emits floats that introduce rounding errors. You normalize incoming payloads at the boundary into explicit integer cents and ISO-8601 UTC strings before persistence. Tip: always treat serialized external data as untrusted unknown input until validated by Zod or Pydantic.",
  },
  {
    id: "lu-v3-cs-os-net-parent",
    name: "Operating Systems, Networking & Concurrency",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    levelReason:
      "Every web engineer interacts with HTTP requests, terminals, timeouts, and environment processes from week one. Understanding the machine beneath your framework replaces guesswork with systematic debugging.",
    what: "This domain explains how programs run inside operating system processes, allocate memory, talk over sockets, resolve domain names, and serve many users simultaneously. It ties together CPU, RAM, file descriptors, TCP/TLS handshakes, HTTP semantics, and async I/O event loops. You do not need to write a kernel, but you must accurately diagnose why a server ran out of memory, leaked connections, or stalled under load.",
    when: "Lean on these fundamentals whenever an app works locally but fails in Docker, a request hangs indefinitely, CORS blocks a browser call, SSL certificates misbehave, or latency spikes under concurrent traffic. They are equally crucial when sizing container RAM/CPU limits or choosing between worker threads and separate background processes. Skip low-level tuning until telemetry points to a real OS or network constraint.",
    why: "Frameworks hide infrastructure until something breaks in production—then fundamentals are the only flashlight that works. Knowing where DNS ends and TLS or database contention begins cuts incident debugging from hours to minutes. It also prevents classic cloud overspending caused by blindly doubling instance sizes to hide a leaky socket pool.",
    onTheJob:
      "Your staging API randomly drops requests with 502 errors during bulk imports, and container logs show silent restarts from out-of-memory kills. By reading Linux memory metrics and Node heap profiles, you find the importer buffered entire files in RAM instead of streaming chunks through backpressure. Tip: learn to trace a request end-to-end—browser, DNS, TLS, proxy, app loop, DB socket—every time you debug.",
  },
  {
    id: "lu-v3-cs-http-dns",
    name: "HTTP, DNS, TLS & Networking Basics",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    parentId: "lu-v3-cs-os-net-parent",
    levelReason:
      "Calling APIs, reading status codes, fixing CORS, and debugging HTTPS domains happen almost daily for junior full-stack engineers. Fluency here dramatically boosts autonomy during feature shipping.",
    what: "DNS translates human domain names into IP addresses, TCP establishes reliable connections, TLS encrypts traffic with HTTPS, and HTTP structures requests using methods, headers, status codes, and bodies. Understanding HTTP/1.1 vs. HTTP/2 multiplexing, keep-alive connection reuse, cookies, CORS preflights, and caching headers turns web plumbing into clear cause-and-effect. It also demystifies why streaming responses like SSE behave differently from regular JSON calls.",
    when: "Use this whenever building API integrations, configuring reverse proxies or custom domains, fixing browser CORS errors, setting auth cookies across subdomains, or implementing cache headers. Revisit connection pooling and timeouts when calling external AI APIs that may hang during peak outages. Never disable TLS verification to work around certificate issues outside temporary local diagnostics.",
    why: "A large share of 'weird frontend/backend bugs' are actually HTTP header, cookie attribute, or DNS caching misunderstandings. Knowing exact status codes (400 vs. 401 vs. 403 vs. 429 vs. 503) makes APIs predictable and enables smart automatic retries. Proper keep-alive reuse also shaves tens of milliseconds off every outbound API and LLM request.",
    onTheJob:
      "An AI streaming chat works locally but appears frozen until completion in production. You inspect the HTTP headers and reverse proxy logs, discover response buffering and missing text/event-stream headers, and fix instant word-by-word delivery in ten minutes. Tip: master curl -i and browser DevTools Network tab to inspect raw headers before blaming application code.",
  },
  {
    id: "lu-v3-cs-linux",
    name: "Linux, Shell & Process Operations",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    parentId: "lu-v3-cs-os-net-parent",
    levelReason:
      "Almost every CI runner, Docker container, and cloud server runs Linux. Comfortable terminal navigation lets juniors run builds, inspect logs, and fix broken dev environments without waiting on seniors.",
    what: "Linux administration for application engineers covers filesystem permissions, environment variables, process signals (SIGTERM/SIGKILL), pipes, grep/awk/jq text processing, SSH, and basic resource checks (ps, top, df, lsof). It removes fear of the command line and helps you write reliable setup and automation scripts. Knowing how POSIX signals work also ensures your servers shut down cleanly during deploys without dropping active user requests.",
    when: "Use it daily in local development, Dockerfiles, GitHub Actions scripts, and live container debugging. It is indispensable when a port is already occupied, a disk fills up with cached images, a script fails due to file permissions, or you need to filter thousands of JSON log lines quickly. Avoid fragile one-liners inside critical production pipelines—graduate repeatable scripts into tested code.",
    why: "Production servers do not come with desktop GUIs; terminal fluency makes you self-sufficient across local machines, CI, and every cloud provider. Clean graceful-shutdown handling prevents 502 blips and corrupted background jobs every time you deploy a new version. In Lean AI setups, lightweight shell automation saves hours of repetitive manual testing and environment setup.",
    onTheJob:
      "During a Kubernetes rolling deploy, users see occasional failed checkout requests. You realize your Node/FastAPI app ignored SIGTERM and killed in-flight sockets immediately, so you wire a graceful shutdown hook that drains active requests before exit. Tip: learn pipes with jq for reading structured JSON logs in seconds.",
  },
  {
    id: "lu-v3-cs-concurrency",
    name: "Processes, Threads & Async Concurrency",
    domain: "Computer Science & Fundamentals",
    tier: "Senior",
    parentId: "lu-v3-cs-os-net-parent",
    levelReason:
      "Concurrency bugs—race conditions, double charges, deadlocks, and starved event loops—rarely appear on a developer's laptop and require senior-level mental models to spot, reproduce, and design away.",
    what: "This covers how programs execute multiple tasks concurrently via OS processes, threads, locks, and non-blocking async event loops (like Node's libuv and Python's asyncio). Crucially, it separates I/O-bound work (waiting on databases or LLM APIs) from CPU-bound work (image resizing, PDF parsing, hashing). Understanding the GIL in Python, single-threaded JS execution, mutexes, race conditions, and backpressure prevents catastrophic scaling surprises.",
    when: "Think carefully about concurrency whenever building batch AI pipelines, webhook consumers, high-traffic API servers, shared mutable caches, or financial balance updates. Use async I/O to fan out dozens of independent API calls concurrently with bounded limits, and offload CPU-heavy work to worker pools or separate processes. Avoid shared mutable global state across concurrent requests wherever possible.",
    why: "One accidental blocking call on the main event loop freezes every concurrent user on that server instance. Meanwhile, unbounded Promise.all or asyncio.gather calls trigger 429 rate limits and out-of-memory crashes against external LLM APIs. Mastering controlled concurrency multiplies throughput while keeping servers calm, predictable, and cheap to host.",
    onTheJob:
      "A Python FastAPI service slows to a crawl whenever one user runs a heavy PDF OCR step. You trace it to synchronous CPU-bound code blocking the asyncio worker loop, move OCR into a dedicated background queue worker, and add semaphore limits around concurrent LLM calls so p95 latency stays flat. Tip: default to bounded concurrency pools (for example p-limit or asyncio.Semaphore) instead of raw unbounded parallelism.",
  },
  {
    id: "lu-v3-cs-git",
    name: "Git Version Control & Trunk Workflows",
    domain: "Computer Science & Fundamentals",
    tier: "Junior",
    parentId: "lu-v3-cs-os-net-parent",
    levelReason:
      "Version control is the foundation of professional software collaboration from day one. Clean commits, safe rebasing, and crisp pull requests let teams ship quickly without overwriting each other's work.",
    what: "Beyond basic add/commit/push, effective Git mastery includes branching strategies (especially trunk-based development with short-lived PRs), resolving merge conflicts calmly, stashing, cherry-picking hotfixes, bisecting regressions, and recovering lost commits via reflog. Paired with GitHub pull requests, it acts as your team's living engineering history and safety net. Good commit hygiene links every line of code back to the business problem it solved.",
    when: "Use it continuously on every task, from solo experiments to multi-team releases. Apply trunk-based short PRs paired with feature flags when practicing Lean delivery so work integrates daily without painful week-long merge conflicts. Avoid force-pushing shared main branches or piling unrelated refactors into one giant pull request.",
    why: "Small, atomic commits make code reviews 3x faster and turn emergency rollbacks into a single safe command instead of late-night surgery. Clear commit history also helps future teammates—and AI coding assistants—understand why constraints exist. Git fluency removes fear of experimentation because you can always step back cleanly.",
    onTheJob:
      "A subtle regression slipped into production sometime over the last 40 commits. Instead of guessing, you run git bisect with a quick failing test script and pinpoint the exact offending commit in under three minutes, then revert safely and ship a targeted fix. Tip: aim to keep pull requests under ~300 changed lines with a concise 'Why / How tested' summary.",
  },

  // ==========================================================================
  // 2. Programming Languages & Paradigms (9)
  // ==========================================================================
  {
    id: "lu-v3-lang-main-parent",
    name: "Core Full-Stack & AI Languages",
    domain: "Programming Languages & Paradigms",
    tier: "Junior",
    levelReason:
      "Shipping products starts with fluency in at least one web language and Python for AI/automation. As engineers grow, knowing when to introduce specialized languages like Go or Rust becomes a senior superpower.",
    what: "This skill area spans the practical language toolkit of a Full Stack Back-End Lean AI Engineer: JavaScript and TypeScript for end-to-end web and Node.js products, Python for AI/ML/data and FastAPI backends, plus Go and Rust for high-efficiency cloud and compute services. Rather than memorizing obscure syntax trivia, focus on ecosystem strengths, runtime behavior, package management, and debugging ergonomics. Choosing fewer languages intentionally reduces operational friction on lean teams.",
    when: "Default to TypeScript across web and general SaaS backends to maximize velocity and code sharing, and add Python whenever AI SDKs, data processing, or evaluation libraries give a clear edge. Consider Go or Rust only when profiling proves memory, cold-start speed, or raw throughput genuinely justifies maintaining another language stack. Never add a new language solely for novelty.",
    why: "Language choice dictates hiring pool, library velocity, runtime cost, and long-term maintenance overhead. Being pragmatically polyglot prevents hammer-and-nail traps while staying fiercely disciplined about lean simplicity. Understanding memory models, typing, and async patterns across languages also makes you drastically faster at picking up any unfamiliar codebase.",
    onTheJob:
      "For an AI document SaaS, you keep the web app, billing API, and shared schemas in one TypeScript monorepo, and isolate PDF parsing, hybrid RAG, and evals in a focused Python FastAPI service. That two-language split gives maximum shipping speed without dragging Python tooling into the frontend or weak AI libraries into Node. Tip: master deep idioms in TS and Python first before dabbling widely.",
  },
  {
    id: "lu-v3-lang-js",
    name: "JavaScript (ESNext & Async Runtime)",
    domain: "Programming Languages & Paradigms",
    tier: "Junior",
    parentId: "lu-v3-lang-main-parent",
    levelReason:
      "JavaScript is the native runtime language of every browser and Node.js server. Even when you write TypeScript daily, runtime bugs always manifest as JavaScript behavior.",
    what: "Modern JavaScript (ESNext) covers closures, lexical scope, prototypes, modules (ESM vs. CommonJS), immutability helpers, destructuring, Promises, async/await, event loop microtasks vs. macrotasks, and memory/garbage collection basics. Knowing what actually executes at runtime separates engineers who fight weird bugs from those who predict them instantly. It is the bedrock beneath React, Next.js, Vite, Express, and serverless edge runtimes.",
    when: "Use it mentally every time you debug unexpected undefined values, stale React closures, mutated objects inside state, or out-of-order async calls. Apply careful error handling around Promise rejections, AbortController cancellation, and module compatibility across browser and server builds. Never skip learning JS fundamentals just because TypeScript compiles your code.",
    why: "TypeScript erases all types before execution, so subtle runtime surprises—like truthy/falsy coercion, reference mutation, or floating-point math—always come down to pure JavaScript rules. Deep JS fluency prevents hours of StackOverflow debugging and helps you write lean, fast code with fewer dependencies. It also transfers immediately across frontend, backend, and automation scripts.",
    onTheJob:
      "A React search box shows stale results from an earlier keystroke because a slow API request resolved after a faster new one. You wire an AbortController signal and understand the async closure behavior so outdated responses are cancelled cleanly before updating state. Tip: memorize event-loop ordering (sync -> microtasks -> macrotasks) and always prefer ESM modules for new projects.",
  },
  {
    id: "lu-v3-lang-ts",
    name: "TypeScript (Strict Type Engineering)",
    domain: "Programming Languages & Paradigms",
    tier: "Junior",
    parentId: "lu-v3-lang-main-parent",
    levelReason:
      "TypeScript is the default language for serious full-stack web engineering today. Learning strict narrowing, unions, and generics early eliminates entire categories of production crashes.",
    what: "TypeScript layers a powerful structural type system over JavaScript so your editor and compiler catch mismatched fields, missing null checks, and invalid state combinations before code ships. Beyond basic annotations, strong usage relies on discriminated unions, generics, type inference, utility types (Pick/Omit/Record), narrowing, and strict compiler flags (no any). Paired with runtime validators like Zod, it builds end-to-end contracts from database row to UI button.",
    when: "Default to strict TypeScript for virtually all production frontend apps, Node/Bun/Deno APIs, shared contract packages, and SDK integrations. Use discriminated unions to model explicit UI or job states (idle | loading | error | ready) instead of tangled boolean flags. Keep type gymnastics readable—if a nested conditional type takes five minutes to decipher, simplify it.",
    why: "It turns large refactors from terrifying guesswork into calm compiler-guided checklists and doubles as always-accurate living documentation. Type safety dramatically speeds up both human collaboration and AI-assisted code generation because mistakes surface instantly in feedback loops. On lean teams, strict TypeScript catches bugs cheaper than writing hundreds of brittle field-existence tests.",
    onTheJob:
      "When migrating an order status field to support 'refund_pending', enabling exhaustive switch checking with never immediately highlights all 11 backend handlers and React components that must handle the new state before a single customer sees a blank badge. Tip: ban casual 'any' in strict mode—use 'unknown' and narrow safely with type guards or Zod.",
  },
  {
    id: "lu-v3-lang-python",
    name: "Python (Modern Typed & Async Ecosystem)",
    domain: "Programming Languages & Paradigms",
    tier: "Junior",
    parentId: "lu-v3-lang-main-parent",
    levelReason:
      "For a Lean AI Engineer, Python is non-negotiable from early career onward because nearly every AI SDK, data pipeline, evaluation framework, and ML tool launches in Python first.",
    what: "Modern production Python goes well beyond loose scripts: it combines type hints, dataclasses, Pydantic models, async/await (asyncio), generators, context managers, virtual environments, and blazing-fast package tools like uv and Ruff. Knowing CPython specifics—mutable default arguments, memory references, and the GIL—keeps backend services fast and bug-free. Paired with FastAPI and Pytest, Python delivers remarkable clarity and delivery speed.",
    when: "Reach for Python for LLM orchestration, RAG ingestion, document parsing, vector pipelines, data exploration, model evals, fine-tuning, and standalone AI microservices. Use type hints and Ruff linting from day one so code stays maintainable as scripts evolve into production services. Avoid shipping unpinned global pip environments into production containers.",
    why: "Python cuts glue-code volume significantly and puts you right in the center of the entire AI and data ecosystem. Typed, clean Python bridges quick notebook prototypes directly into reliable FastAPI backends without rewriting business logic from scratch. Modern tooling like uv slashes Docker build and CI install times from minutes to seconds.",
    onTheJob:
      "You turn a messy Jupyter notebook that tested document chunking into a clean typed Python package managed by uv, checked by Ruff/mypy, tested with Pytest, and exposed behind an async FastAPI endpoint. Tip: always pin dependencies via lockfiles (uv.lock) and never skip type hints on public service functions.",
  },
  {
    id: "lu-v3-lang-go",
    name: "Go (High-Efficiency Cloud Services)",
    domain: "Programming Languages & Paradigms",
    tier: "Senior",
    parentId: "lu-v3-lang-main-parent",
    levelReason:
      "Go shines when you already understand backend architecture and need to build lean, ultra-fast infrastructure services, CLIs, or proxies. It is a strategic second backend language rather than a day-one requirement.",
    what: "Go is a statically typed, compiled language intentionally designed for simplicity, fast builds, tiny container images, and effortless concurrency using goroutines and channels. Its standard library handles HTTP servers, JSON, TLS, and context cancellation out of the box with minimal third-party bloat. Many modern infrastructure pillars—Docker, Kubernetes, Prometheus, Terraform, and NATS—are written in Go.",
    when: "Pick Go when building high-concurrency API gateways, webhook fan-out relays, real-time streaming proxies, lightweight CLI tools, or cloud workers where Node/Python memory bills become meaningful. It is also ideal for teams prioritizing explicit error handling and uniform, low-magic code style. Skip Go for quick AI prototyping or document-ML pipelines where Python's ecosystem dominates.",
    why: "A single Go binary often replaces a cluster of heavier Node or JVM containers, slashing cloud compute bills and startup latency dramatically. Context propagation and explicit error returns produce boring, resilient production services that teams can operate confidently for years. Its small language surface also means senior engineers become productive in days.",
    onTheJob:
      "Your Python ingestion worker struggles to sustain thousands of idle SSE connections simultaneously without eating gigabytes of RAM. You place a compact 15MB Go gateway in front to manage streaming fan-out, rate limiting, and auth verification while delegating heavy AI logic downstream. Tip: always pass context.Context through every I/O call so cancelled clients stop upstream work immediately.",
  },
  {
    id: "lu-v3-lang-rust",
    name: "Rust (Systems Performance & Safety)",
    domain: "Programming Languages & Paradigms",
    tier: "Senior",
    parentId: "lu-v3-lang-main-parent",
    levelReason:
      "Rust carries a steeper learning curve (ownership, borrowing, lifetimes) and pays off primarily on targeted performance-critical layers or when reading modern AI/infra tooling built in Rust.",
    what: "Rust is a compiled systems language delivering C/C++ execution speed while guaranteeing memory safety and preventing data races at compile time without a garbage collector. Its ownership and borrow-checker model forces explicit thinking about who owns data and how long it lives. In the modern AI and web world, Rust increasingly powers fast Python extensions (PyO3), tokenizers, vector databases (Qdrant), linters (Ruff), and bundlers.",
    when: "Reach for Rust when you have profiled a genuine CPU or memory bottleneck—such as custom text chunking, WASM browser compute, high-frequency proxies, or native Python accelerators—or when contributing to Rust-based infrastructure. Do not use Rust to build standard CRUD SaaS backends or fast-moving Lean AI experiments where iteration speed matters most. Even reading basic Rust adds huge value when troubleshooting modern tools.",
    why: "Zero garbage-collection pauses and tiny predictable footprints give extreme performance per dollar on heavy compute tasks. Compile-time safety catches entire classes of crashes and security vulnerabilities before deployment. Meanwhile, understanding its ecosystem lets you adopt blazing-fast Rust-backed tools in Python and JS without rewriting your whole app.",
    onTheJob:
      "A Python service spends 4 seconds per batch applying custom regex redaction and token counting across large transcripts. You inspect existing Rust-backed crates (or wrap a small PyO3 function) to drop processing under 150 milliseconds on the same single container. Tip: start by adopting Rust-powered dev tools (uv, Ruff, Oxc) before committing a production service to Rust.",
  },
  {
    id: "lu-v3-lang-paradigms-parent",
    name: "Programming Paradigms & Type Design",
    domain: "Programming Languages & Paradigms",
    tier: "Junior",
    levelReason:
      "Learning how to structure logic cleanly—pure functions, clear interfaces, and explicit state—matters from early career onward and scales directly into senior architecture decisions.",
    what: "Paradigms are mental styles for organizing code: Functional Programming (pure functions, immutability, composition), Object-Oriented Programming (encapsulation, interfaces, polymorphism), and Declarative/Data-Oriented styles (SQL, React UI). Senior engineers blend them pragmatically instead of acting dogmatic about one camp. Together with strong type design, paradigms keep business rules predictable, testable, and safe to evolve.",
    when: "Use pure functional pipelines for data transforms, billing calculations, prompt formatting, and React rendering; use lightweight classes/interfaces when encapsulating stateful clients, adapters, or external provider SDKs. Use declarative rules whenever expressing what outcome you want (SQL queries, Zod schemas, IaC) rather than step-by-step mutations. Avoid deep inheritance hierarchies that hide where behavior actually lives.",
    why: "Pure, side-effect-free logic is trivial to unit test, reason about, and parallelize safely without hidden bugs. Well-chosen interfaces let you swap Stripe, OpenAI, or Postgres adapters cleanly without touching core business rules. Balancing paradigms keeps codebases lean, boring, and welcoming to engineers of every background.",
    onTheJob:
      "You refactor a tangled 600-line AI billing handler by extracting pure token-cost calculation helpers (easy to test with zero mocks) and wrapping LLM vendors behind a small typed interface. Switching providers later becomes a single adapter file instead of a risky multi-week rewrite. Tip: prefer composition over inheritance, and push I/O side effects to the outer edges of each module.",
  },
  {
    id: "lu-v3-lang-fp",
    name: "Functional Style & Immutability",
    domain: "Programming Languages & Paradigms",
    tier: "Junior",
    parentId: "lu-v3-lang-paradigms-parent",
    levelReason:
      "Immutability and pure functions immediately reduce hard-to-trace state bugs in React, APIs, and data pipelines, making juniors much faster at writing reliable code.",
    what: "Functional style centers on writing pure functions (same input always returns same output with zero surprise side effects) and treating data as immutable rather than mutating shared objects in place. Combined with map/filter/reduce pipelines and explicit Result/Option-style error handling, it clarifies exact data transformations step by step. It is the core mental model behind React state updates, Redux, and modern data processing.",
    when: "Apply it by default in business-rule calculations, API response mappers, React state updates, prompt builders, and ETL transformation steps. It shines whenever multiple steps read shared objects and you need absolute confidence that step B did not secretly alter data needed by step C. Avoid sacrificing clarity with deeply nested clever one-liners—name intermediate steps clearly.",
    why: "Bugs caused by hidden object mutations are some of the hardest to reproduce in both UI and backend systems. Pure functions require zero database or network mocking to test, keeping test suites lightning fast and rock solid. They also compose cleanly into reusable building blocks as product complexity grows.",
    onTheJob:
      "A React table intermittently fails to re-render after sorting rows because Array.sort mutated state in place. Switching to immutable copies ([...rows].sort(...)) and extracting pure filter/sort helpers fixes the bug permanently and lets you cover all edge cases with five tiny Vitest tests. Tip: keep functions focused on transforming inputs to outputs, not mutating arguments.",
  },
  {
    id: "lu-v3-lang-oop",
    name: "Interfaces, Composition & Clean OOP",
    domain: "Programming Languages & Paradigms",
    tier: "Senior",
    parentId: "lu-v3-lang-paradigms-parent",
    levelReason:
      "Knowing how to define crisp module boundaries, provider contracts, and dependency injection without over-engineering into giant class hierarchies takes real production experience.",
    what: "Practical OOP focuses on encapsulation, clear public interfaces, polymorphism, and dependency injection rather than deep inheritance trees. By programming to small contracts (such as PaymentProvider, VectorStore, or LlmClient), core product logic stays decoupled from vendor quirks. Combined with SOLID pragmatism—especially Single Responsibility and Dependency Inversion—it keeps growing backends adaptable.",
    when: "Use interfaces and adapter classes when wrapping volatile external vendors (LLMs, email, storage, payments), managing shared connection pools, or structuring larger NestJS/FastAPI/Go domains. Favor simple functions and plain objects for small stateless helpers instead of wrapping everything in unnecessary classes. Wait until you have at least two real variations before inventing elaborate abstract base classes.",
    why: "Vendors change pricing, deprecate models, and experience outages constantly—clean contracts make switching or adding fallbacks painless. Dependency injection makes integration testing fast and deterministic by letting tests plug in fake providers effortlessly. Keeping interfaces minimal avoids enterprise boilerplate that slows lean teams down.",
    onTheJob:
      "When your primary LLM provider suffers a regional outage, your clean LlmGateway interface lets you route requests seamlessly to a fallback model in 20 lines of config with zero edits to product workflows. Tip: follow the 'Rule of Three'—tolerate a little duplication early before introducing heavy abstraction layers.",
  },

  // ==========================================================================
  // 3. Software Engineering & Architecture (10)
  // ==========================================================================
  {
    id: "lu-v3-arch-design-parent",
    name: "Clean Code & Software Design Principles",
    domain: "Software Engineering & Architecture",
    tier: "Junior",
    levelReason:
      "Software is read far more often than it is written. Building habits around clear naming, small focused modules, and disciplined refactoring pays dividends from a developer's very first team project.",
    what: "Clean engineering covers readable naming, cohesive functions, explicit error handling, consistent project conventions, and pragmatic application of KISS (Keep It Simple), YAGNI (You Aren't Gonna Need It), and DRY (Don't Repeat Yourself). It focuses on lowering cognitive load so any teammate can locate, understand, and safely modify a behavior without chasing hidden side effects across ten files. For Lean AI Engineers, it also means keeping experimental prototypes tidy enough to promote cleanly into production.",
    when: "Practice it on every pull request, especially when naming variables/routes, splitting giant files, handling edge-case failures, and cleaning up dead code or stale feature flags. Balance cleanliness with delivery speed: leave touched code slightly cleaner than you found it without turning a small bugfix into a week-long rewrite. Never abstract speculative future requirements that do not exist yet.",
    why: "Messy code quietly taxes every single future feature with slow onboarding, fearful edits, and regression bugs. Simple, cohesive modules speed up human reviewers and let AI coding assistants make dramatically more accurate edits with smaller context. Clean boundaries keep a lean team moving as fast in year two as in week two.",
    onTheJob:
      "You inherit a 900-line checkout route mixing validation, Stripe API calls, email templates, and raw SQL in one function. You split it into focused validation, service, and repository modules so future engineers can update discount rules safely without risking payment regressions. Tip: optimize for ease of deletion—good code is easy to swap out when product needs pivot.",
  },
  {
    id: "lu-v3-arch-patterns-parent",
    name: "Backend & Application Architecture Patterns",
    domain: "Software Engineering & Architecture",
    tier: "Senior",
    levelReason:
      "Choosing how to layer services, separate read/write models, and prevent dual-write bugs demands firsthand experience with the pain of badly coupled systems at scale.",
    what: "Application architecture defines how business rules, API controllers, databases, queues, and external integrations connect inside and across services. Key patterns include Layered/Hexagonal (Ports & Adapters), Domain-Driven Design (DDD) bounded contexts, CQRS, Event-Driven flows, and the Transactional Outbox pattern. Great architects treat patterns as trade-off tools—choosing the simplest architecture that safely satisfies today's constraints.",
    when: "Apply explicit architectural boundaries when a codebase grows beyond a handful of endpoints, multiple teams edit the same repo, or business rules span payments, permissions, and async AI pipelines. Start with a well-structured Modular Monolith before splitting into microservices, and extract separate services only when scaling, deployment autonomy, or runtime needs (like Python AI vs. TS web) genuinely diverge. Avoid cargo-culting enterprise complexity onto early products.",
    why: "Strong boundaries keep complex domains understandable and prevent database or vendor changes from rippling across the entire codebase. Patterns like Outbox eliminate sneaky distributed bugs where a database saves successfully but the notification event vanishes. On Lean AI teams, modular monoliths deliver microservices clarity with a fraction of the ops overhead.",
    onTheJob:
      "Instead of launching six microservices for a new B2B product, you design one modular monolith with strict internal module boundaries (Auth, Billing, Docs, AI) and one companion Python AI worker. Each domain stays clean and deployable while keeping local dev and debugging effortless. Tip: always document the trade-off of NOT choosing a heavier pattern inside your ADR.",
  },
  {
    id: "lu-v3-arch-modular",
    name: "Modular Monolith & Ports/Adapters",
    domain: "Software Engineering & Architecture",
    tier: "Senior",
    parentId: "lu-v3-arch-patterns-parent",
    levelReason:
      "Resisting premature microservices while still keeping strict internal seams requires seasoned judgment and discipline during code reviews.",
    what: "A Modular Monolith deploys as one clean application unit while internally organizing code into isolated feature modules with explicit public APIs and zero sneaky cross-table imports. Ports & Adapters (Hexagonal Architecture) puts core business logic in the center and pushes HTTP, databases, queues, and LLM SDKs behind replaceable adapters. Together, they deliver nearly all the maintainability benefits of microservices with zero distributed network pain.",
    when: "Use this as the default architecture for almost all startups, Lean AI SaaS apps, and mid-size engineering orgs (roughly 1–30 engineers). Extract a dedicated service only for clear drivers such as GPU/Python runtimes, extreme traffic skew, or hard compliance isolation. Enforce module boundaries automatically with lint rules so teams do not accidentally bypass them under deadline pressure.",
    why: "Cross-module calls stay fast, strongly typed, and wrapped inside normal database transactions instead of flaky HTTP retries. Local debugging, deployments, observability, and end-to-end refactors stay radically simpler—saving months of DevOps toil. If you ever do need to split a module into its own service later, clean seams make extraction straightforward.",
    onTheJob:
      "You structure a growing SaaS repo into packages/domains for billing, identity, workspace, and retrieval, disallowing direct cross-domain table queries via ESLint rules. Team velocity climbs while CI stays under four minutes. Tip: expose one crisp service interface per module—treat internal tables and helpers as private.",
  },
  {
    id: "lu-v3-arch-ddd",
    name: "Domain-Driven Design (DDD) Essentials",
    domain: "Software Engineering & Architecture",
    tier: "Senior",
    parentId: "lu-v3-arch-patterns-parent",
    levelReason:
      "Aligning code boundaries directly with nuanced business rules requires collaborating closely with product stakeholders and spotting where meanings diverge across departments.",
    what: "Pragmatic DDD focuses on three high-value ideas: Ubiquitous Language (naming code using the exact terms business experts use), Bounded Contexts (recognizing that 'Customer' means something slightly different in Billing vs. Support), and Aggregates (grouping related records that must change together atomically to stay valid). You do not need heavy enterprise ceremony to benefit immensely from DDD clarity.",
    when: "Use DDD whenever business terminology gets ambiguous, multiple teams step on each other's database tables, or state invariants become risky (like subscriptions, inventory, or multi-tenant permissions). Keep lightweight models for simple CRUD features—apply rich domain modeling specifically to the core area that differentiates your business. Always co-create terms with product managers and domain experts.",
    why: "Misaligned terminology causes subtle bugs and endless translation mistakes between product specs, APIs, and database columns. Clear bounded contexts show naturally where one module ends and another begins, making team ownership crystal clear. Explicit invariants stop impossible states from sneaking into production databases.",
    onTheJob:
      "After weeks of confusion over 'active account' meaning paid in Billing, verified in Auth, and logged-in recently in Analytics, you define separate clear terms and module boundaries so each system owns its exact source of truth. Tip: start with lightweight event storming on a whiteboard for one hour before naming tables or services.",
  },
  {
    id: "lu-v3-arch-cqrs-outbox",
    name: "Event-Driven, CQRS & Outbox Pattern",
    domain: "Software Engineering & Architecture",
    tier: "Leader",
    parentId: "lu-v3-arch-patterns-parent",
    levelReason:
      "Asynchronous consistency, event replay, and dual-write safety carry sharp operational trade-offs. Leaders must know both how to implement them reliably and when to reject them as overkill.",
    what: "Event-driven systems broadcast meaningful facts (OrderPaid, DocumentUploaded) so downstream listeners update search, analytics, or AI embeddings independently. CQRS separates optimized read projections from transactional write logic, while the Transactional Outbox writes both data and an outbound event row inside one SQL transaction before a relay publishes it. Together, they prevent lost messages and decouple slow side effects cleanly.",
    when: "Use event-driven hooks and Outbox whenever a database write must reliably trigger downstream work (emails, search indexing, vector syncing, billing webhooks) without risking dual-write inconsistency. Adopt lightweight CQRS only when read queries differ dramatically from write shapes (for example dashboard rollups or OpenSearch views). Skip full event sourcing unless complete temporal audit/replay is a true business requirement.",
    why: "Writing to Postgres and then calling Kafka/Redis/OpenAI directly risks losing events if the process crashes right in between—Outbox guarantees at-least-once delivery atomically. Decoupled consumers keep write APIs fast while syncing vector indexes or emails safely behind the scenes. Careful restraint prevents turning a simple app into an undebuggable maze of async events.",
    onTheJob:
      "When users rename or delete a document, vector embeddings in Qdrant used to fall silently out of sync during partial network blips. You add an outbox_events table written in the same Postgres transaction and processed by an idempotent worker so search stays faithfully consistent. Tip: always design every event consumer to be idempotent—assume every event can arrive twice.",
  },
  {
    id: "lu-v3-arch-doc-parent",
    name: "Architecture Communication & Governance",
    domain: "Software Engineering & Architecture",
    tier: "Senior",
    levelReason:
      "Beyond writing good code, senior engineers and architects multiply team effectiveness by turning ambiguous trade-offs into crisp decisions everyone understands and rallies behind.",
    what: "This covers structured technical communication tools—Architecture Decision Records (ADRs), RFC design docs, C4/Mermaid diagrams, and lean technical governance checklists. Good architecture writing focuses on context, concrete alternatives, chosen trade-offs, operational risks, and rollback paths rather than bloated 30-page PDFs nobody finishes. It creates institutional memory that survives team growth and turnover.",
    when: "Write a short 1-page ADR or RFC before irreversible or cross-team decisions: picking a primary DB, introducing a new language or AI vendor, changing tenant isolation, or splitting a service. Skip heavy docs for routine internal refactors—keep documentation proportional to decision risk. Update or mark ADRs as superseded whenever assumptions shift.",
    why: "Aligning stakeholders on paper takes an hour and routinely saves weeks of rework, bruised egos, and accidental tech debt. Recorded decisions stop teams from re-litigating the exact same framework debate every six months. Clear diagrams also accelerate onboarding and expose security or bottleneck blind spots before a single line of code is written.",
    onTheJob:
      "Before adding a dedicated vector database, you write a concise 1-page ADR comparing pgvector vs. Qdrant vs. Pinecone across cost, ops burden, latency, and ACL filtering, aligning founders and engineers on starting Lean with pgvector and setting clear scale triggers to migrate later. Tip: include a 'What would make us revisit this?' section in every ADR.",
  },
  {
    id: "lu-v3-arch-adr",
    name: "Architecture Decision Records (ADRs) & RFCs",
    domain: "Software Engineering & Architecture",
    tier: "Senior",
    parentId: "lu-v3-arch-doc-parent",
    levelReason:
      "Drafting balanced trade-offs that invite constructive critique—rather than dictating one-sided choices—is a hallmark of senior engineering maturity.",
    what: "An ADR is a concise markdown record checked right into Git capturing one significant decision: Status, Context, Options Considered, Decision, Consequences, and Revisit Triggers. An RFC (Request for Comments) precedes bigger designs so teammates can flag edge cases, cost risks, or simpler alternatives before implementation starts. Storing them beside code keeps technical history searchable and tied directly to pull requests.",
    when: "Create one whenever adding major infrastructure, adopting a new framework, changing authentication/data models, or introducing expensive AI pipelines. Time-box RFC feedback to 24–72 hours so Lean delivery never stalls in committee paralysis. Keep each doc scannable enough to read in five minutes.",
    why: "Written trade-offs turn opinion clashes into calm engineering analysis grounded in real constraints. New hires ramp dramatically faster because they see why quirks exist instead of assuming predecessors made mistakes. Leaders gain clear visibility into technical risk and cost drivers without micromanaging every pull request.",
    onTheJob:
      "Your RFC proposing hybrid RAG with Postgres full-text + pgvector uncovers an overlooked multi-tenant permission leak during team review before coding begins, saving an expensive security refactor later. Tip: explicitly list the downsides of your recommended option—honesty builds instant credibility in reviews.",
  },
  {
    id: "lu-v3-arch-c4",
    name: "C4 Model & Mermaid System Diagramming",
    domain: "Software Engineering & Architecture",
    tier: "Senior",
    parentId: "lu-v3-arch-doc-parent",
    levelReason:
      "Translating complex distributed systems into clear diagrams tailored to executives, product managers, and engineers requires deep system understanding and strong visual clarity.",
    what: "The C4 model breaks architecture visuals into zoomed levels—System Context (users and external systems), Containers (apps, APIs, DBs, queues), Components (internal modules), and Sequence flows (step-by-step request timelines). Using text-based tools like Mermaid keeps diagrams version-controlled right inside Git markdown so they never drift stale inside locked slide decks. Crisp diagrams separate data flows, trust boundaries, and failure points effortlessly.",
    when: "Draw a Context + Container diagram on every new product or major feature RFC, and add Sequence diagrams for tricky multi-step flows like OAuth login, webhook billing, or AI agent tool loops. Use Level 1 visuals for founders/sales/compliance and Level 2–3 visuals for engineers. Avoid cramming every single helper function onto one unreadable poster diagram.",
    why: "Pictures reveal missing retries, circular dependencies, unencrypted edges, and single points of failure in seconds. Versioned Mermaid diagrams stay updated directly inside pull requests as architecture evolves. Strong diagramming dramatically speeds up customer security reviews and enterprise architecture discussions.",
    onTheJob:
      "An enterprise prospect asks how customer documents flow to external AI models. You share a clean C4 Context + Sequence diagram showing encryption, PII scrubbing, ACL filtering, and zero-retention API settings—closing the technical review in one call. Tip: label every arrow with protocol + purpose (for example 'HTTPS / SSE tokens').",
  },
  {
    id: "lu-v3-arch-refactoring",
    name: "Technical Debt & Incremental Modernization",
    domain: "Software Engineering & Architecture",
    tier: "Leader",
    parentId: "lu-v3-arch-doc-parent",
    levelReason:
      "Deciding which shortcuts are healthy Lean speed vs. dangerous drag—and carving safe space to pay down debt without halting product delivery—is a core leadership skill.",
    what: "Technical debt management treats shortcuts deliberately like financial debt: you take it intentionally to validate a product hypothesis fast, log the interest it costs, and repay the highest-interest hotspots continuously. Incremental modernization uses safe tactics like the Strangler Fig pattern, characterization tests, and dual-read verification to upgrade legacy systems without risky full rewrites. It balances business momentum with long-term engineering health.",
    when: "Pay down debt directly around areas slowing active feature delivery, causing repeated incidents, or blocking security/scaling goals. Resist big-bang rewrites unless the existing runtime is fundamentally unviable and the business accepts a freeze. Pair every major cleanup with measurable signals such as build time, error rate, or deployment frequency.",
    why: "Unchecked debt quietly paralyzes teams until simple changes take weeks and top engineers leave in frustration. Conversely, perfectionist refactoring on unvalidated features wastes precious startup runway. Balanced debt leadership delivers sustained Lean velocity year after year.",
    onTheJob:
      "Instead of pitching a 4-month rewrite of a messy legacy billing module, you propose wrapping it behind one clean interface, adding safety tests, and migrating one subscription tier at a time behind a feature flag with zero customer downtime. Tip: track 3–5 concrete 'interest metrics' (incident count, PR cycle time, flaky tests) to justify refactoring to non-technical stakeholders.",
  },
  {
    id: "lu-v3-arch-ai-assisted-eng",
    name: "AI-Assisted Lean Software Delivery",
    domain: "Software Engineering & Architecture",
    tier: "Junior",
    parentId: "lu-v3-arch-design-parent",
    levelReason:
      "Modern engineers at every level use AI coding tools daily—yet juniors especially must pair speed with critical verification, clean specs, and strong fundamentals so bugs do not multiply silently.",
    what: "AI-assisted Lean delivery combines crisp problem framing, small modular tasks, automated type/test guardrails, and disciplined human review to ship high-quality software faster with smaller teams. It treats AI coding assistants as tireless accelerators for boilerplate, tests, docs, exploration, and refactors—while keeping architecture, security, and final correctness firmly under human engineering ownership. Small verifiable steps beat huge blind code dumps every time.",
    when: "Use AI helpers to scaffold test suites, write tedious type mappers, summarize unfamiliar legacy code, draft RFC outlines, explore error traces, and accelerate repetitive UI or SQL boilerplate. Slow down and scrutinize carefully around auth/permissions, SQL migrations, concurrency, cryptographic logic, and external billing/security paths. Never merge code you cannot explain line by line.",
    why: "Teams using Lean AI workflows with strong guardrails (strict TypeScript, automated tests, CI linting) ship 2–4x faster while maintaining high quality. Conversely, unreviewed AI code bloats repos with subtle bugs, duplicated helpers, and security holes that wipe out any initial time savings. Fundamentals make you dramatically better at steering AI output.",
    onTheJob:
      "Before implementing a new multi-tenant API endpoint, you write a concise spec with types and edge cases, let your assistant draft the handler and Vitest tests, verify authorization boundaries line by line, and run strict lint + integration tests before opening a small PR. Tip: fast automated feedback (tsc + tests) is the superpower that makes AI-assisted coding safe.",
  },

  // ==========================================================================
  // 4. Front-End Engineering (12)
  // ==========================================================================
  {
    id: "lu-v3-fe-foundation-parent",
    name: "Modern Web UI Foundations & Design Systems",
    domain: "Front-End Engineering",
    tier: "Junior",
    levelReason:
      "Every full-stack engineer ships forms, tables, settings, and dashboards. Solid HTML, CSS, responsive layout, and accessibility basics ensure features look trustworthy and work cleanly across devices.",
    what: "This covers the foundational layer of browser interfaces: semantic HTML structure, responsive CSS layout (Flexbox, Grid, overflow containment), design tokens (colors, spacing, typography), Tailwind CSS utility styling, and keyboard/screen-reader accessibility. Strong foundations remove layout fragility and let engineers assemble consistent screens quickly without bespoke hacks. For Lean AI Engineers, clean UI primitives let you ship polished internal tools and customer AI products without waiting on dedicated frontend specialists.",
    when: "Apply these fundamentals on every user-facing screen, email template, admin panel, and AI copilot interface. Use consistent semantic CSS tokens instead of hardcoded hex values so dark mode and theming work effortlessly. Avoid giant ad-hoc stylesheets or skipping mobile and narrow-viewport sanity checks.",
    why: "Users judge software reliability within seconds by visual polish, responsiveness, and keyboard flow—even when the backend and AI are brilliant. Shared design tokens slash duplicate CSS and speed up feature assembly across teams. Accessible semantic HTML also boosts SEO, automated Playwright testability, and everyday keyboard speed.",
    onTheJob:
      "You build a responsive side-by-side AI document review panel using CSS Grid with proper min-w-0 truncation, theme CSS variables for light/dark contrast, and accessible keyboard focus handling on dialogs. Nothing breaks or clips on laptops or tablets. Tip: learn Flexbox/Grid alignment and overflow rules deeply—they solve 90% of CSS headaches permanently.",
  },
  {
    id: "lu-v3-fe-html-css",
    name: "Semantic HTML5 & Responsive CSS Layout",
    domain: "Front-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-fe-foundation-parent",
    levelReason:
      "Browser layout and document semantics are day-one essentials regardless of which JavaScript framework a company uses.",
    what: "Semantic HTML uses meaningful elements (main, nav, button, header, dialog, table, label) to convey document structure, while modern CSS masters box model sizing, Flexbox, CSS Grid, sticky positioning, container queries, min-w-0 overflow control, and custom properties (CSS variables). Together they produce resilient layouts that adapt smoothly from phone screens to ultrawide monitors.",
    when: "Use it whenever structuring pages, fixing clipped text/scrolling panels, building split-pane layouts, or theming light/dark interfaces with variables. Always use native <button> and <a> elements instead of clickable <div>s so keyboard navigation and screen readers work automatically. Avoid fighting layout bugs with fragile absolute positioning.",
    why: "Frameworks come and go, but CSS layout and HTML semantics remain permanent web skills. Clean layouts reduce JavaScript resize hacks and eliminate jarring mobile overflow bugs. Proper CSS variables also let entire apps re-theme cleanly without touching component logic.",
    onTheJob:
      "A two-pane documentation view pushes its right sidebar off-screen whenever a long code snippet renders. Adding min-w-0 on the flex child and overflow-x-auto on the code container eliminates horizontal page scrolling cleanly. Tip: test every new view at 375px mobile, 1024px tablet, and 1440px desktop.",
  },
  {
    id: "lu-v3-fe-tailwind",
    name: "Tailwind CSS & Semantic Design Tokens",
    domain: "Front-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-fe-foundation-parent",
    levelReason:
      "Tailwind is the dominant styling workflow in modern React and Next.js teams. Learning utility composition paired with CSS theme tokens makes full-stack shipping dramatically faster.",
    what: "Tailwind CSS provides composable utility classes for layout, spacing, typography, borders, and responsive states right inside component markup. Pairing Tailwind with semantic CSS custom properties (like --bg-surface, --text-primary, --accent) enforces cohesive palettes, dark-mode fidelity, and predictable spacing without sprawling stylesheet naming wars. It shines alongside accessible primitive libraries like Radix or headless components.",
    when: "Use Tailwind on modern React, Next.js, Vite, and Vue apps where rapid component iteration and design consistency matter. Extract repeated multi-class patterns into clean React components rather than abusing @apply everywhere. Never scatter raw one-off hex colors directly inside components when semantic theme tokens exist.",
    why: "You spend far less time jumping between JSX and CSS files, and deleting a component deletes 100% of its styling automatically with zero dead CSS buildup. Production builds tree-shake unused styles down to tiny fast payloads. On Lean teams, it empowers backend engineers to ship crisp, cohesive UIs quickly.",
    onTheJob:
      "You create reusable Card, Badge, and Button primitives styled purely with Tailwind utilities pointing at semantic CSS variables, so toggling the app between light paper mode and dark mode works seamlessly everywhere with zero duplicated styles. Tip: pair Tailwind with a small cn() helper for conditional classes.",
  },
  {
    id: "lu-v3-fe-a11y",
    name: "Web Accessibility (WCAG & Keyboard UX)",
    domain: "Front-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-fe-foundation-parent",
    levelReason:
      "Accessible defaults—labels, contrast, focus states, and Escape/Enter keyboard support—are basic craftsmanship expected on every professional UI pull request.",
    what: "Web accessibility ensures apps work reliably for keyboard-only users, screen readers, and people with visual or motor differences (following practical WCAG AA standards). Core habits include associating labels with inputs, maintaining strong text contrast, preserving visible focus rings, announcing dynamic loading/error states (aria-live), managing modal focus traps, and honoring reduced-motion preferences.",
    when: "Apply it while building forms, dialogs, dropdown menus, tabs, drag-and-drop alternatives, and streaming AI chat updates. Test core flows quickly using only Tab, Shift+Tab, Enter, Space, and Escape. Never hide outline focus rings without providing an equally clear visible replacement.",
    why: "Accessible apps are simply better for everyone—power users fly through workflows via keyboard, and mobile users benefit from generous touch targets and crisp contrast. Strong accessibility also reduces legal compliance risk for B2B and enterprise SaaS customers. Bonus: semantic labels and roles make Playwright E2E tests remarkably resilient.",
    onTheJob:
      "Before shipping a quick-add modal, you wire label htmlFor associations, aria-label on icon buttons, Escape-to-close handling, and automatic focus return to the trigger button. Power users love the effortless keyboard flow. Tip: prefer accessible headless primitives (Radix UI / React Aria) for tricky menus, dialogs, and popovers.",
  },
  {
    id: "lu-v3-fe-react-parent",
    name: "Component Frameworks & Full-Stack Web Apps",
    domain: "Front-End Engineering",
    tier: "Junior",
    levelReason:
      "React, Next.js, and Vite form the dominant frontend toolchain for modern SaaS and AI products. Building real mastery here lets engineers ship complete end-to-end features independently.",
    what: "Modern UI engineering treats interfaces as declarative component trees driven by predictable state. React powers interactive UI composition; Next.js adds routing, SSR/streaming, and server endpoints for full-stack TypeScript products; and Vite delivers ultra-fast SPA development and bundling. Mastering component boundaries, state placement, effects hygiene, and server/client rendering trade-offs keeps growing apps snappy and maintainable.",
    when: "Choose React + Vite for rich client-heavy apps, dashboards, canvases, and standalone SPAs behind an API server; choose Next.js when SEO, fast first-paint SSR, marketing + app unification, or server actions speed up delivery. Keep components small and colocate state as close as possible to where it is used. Avoid reaching for heavy global state stores until local props and server-cache libraries truly fall short.",
    why: "The React ecosystem offers unmatched hiring liquidity, mature component libraries, AI streaming SDKs, and shared TypeScript contracts with Node backends. Picking the right rendering strategy (SPA vs. SSR vs. SSG) balances hosting simplicity, latency, and SEO without over-engineering. Lean teams can take a feature from Postgres column to shipped pixel in a single pull request.",
    onTheJob:
      "You keep an internal AI workspace app on React + Vite with instant client navigation and clean API separation, while using Next.js for the public SEO docs and marketing site. Each surface gets the simplest architecture suited to its job. Tip: always derive values during render instead of syncing duplicate state inside useEffect.",
  },
  {
    id: "lu-v3-fe-react",
    name: "React (Hooks, Composition & State Design)",
    domain: "Front-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-fe-react-parent",
    levelReason:
      "React is the baseline frontend framework across most AI startups and SaaS teams. Understanding render cycles, keys, hooks, and clean state separation prevents subtle UI bugs early.",
    what: "Deep React proficiency covers declarative rendering, component composition, lists & stable keys, hooks (useState, useMemo, useCallback, useRef, useEffect sparingly), Context for low-churn global prefs, and separating UI state from cached server state. It also means understanding why re-renders happen and avoiding stale-closure bugs inside async callbacks and event listeners.",
    when: "Use React on interactive web apps, admin panels, data explorers, and AI chat/canvas experiences. Reach for useEffect ONLY to synchronize with outside systems (subscriptions, timers, DOM APIs, fetches when not using a query library)—not to transform props into state. Profile before wrapping every single variable in useMemo or useCallback.",
    why: "Clean React composition lets teams rebuild screens safely like Lego blocks while isolating bugs to small components. Understanding keys and rendering discipline eliminates sluggish typing, flashing inputs, and mysterious reset bugs. Knowing React well also dramatically improves frontend code reviews across the whole team.",
    onTheJob:
      "A complex Skill Tree editor lags whenever the user types in a search box because typing re-renders all 200 cards inside one monolithic component. You colocate search state cleanly, stabilize list keys, and split memoized row cards—dropping typing latency to instant 60fps. Tip: read the official React guide 'You Might Not Need an Effect' once a year.",
  },
  {
    id: "lu-v3-fe-nextjs",
    name: "Next.js (App Router, SSR & Full-Stack TS)",
    domain: "Front-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-fe-react-parent",
    levelReason:
      "Many full-stack TypeScript products start directly on Next.js. Knowing routing, server/client component boundaries, and caching behavior keeps apps fast and prevents subtle hydration bugs.",
    what: "Next.js extends React with file-based routing, Server Components, streaming Suspense, Server-Side Rendering (SSR), Static Site Generation (SSG), route handlers, middleware, and built-in image/font optimization. Its biggest mental shift is understanding what executes strictly on the server (DB queries, secrets, heavy parsing) versus what ships to the browser (hooks, click handlers, live animations).",
    when: "Use Next.js for customer-facing SaaS products needing SEO, fast initial load, combined marketing + dashboard apps, or rapid full-stack MVPs. Use Server Components to fetch initial data close to your database and Client Components strictly for interactive islands. Keep heavy long-running AI workers outside serverless route timeouts.",
    why: "Server rendering shrinks JavaScript shipped to user phones and keeps API keys safely off the browser automatically. Unified routing, API routes, and build optimization let a lean founder or small team move remarkably fast. At the same time, recognizing Next.js caching quirks prevents stale-data surprises in production.",
    onTheJob:
      "You build a public product catalog with server-rendered pages and dynamic metadata for SEO, embedding interactive filter and cart islands strictly as Client Components. First-contentful paint drops below 1 second while secrets stay 100% server-side. Tip: always double-check cache headers and revalidation behavior on authenticated user pages so data never leaks between users.",
  },
  {
    id: "lu-v3-fe-vite",
    name: "Vite (Fast Tooling, Bundling & Proxies)",
    domain: "Front-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-fe-react-parent",
    levelReason:
      "Vite powers most modern non-Next React apps, component libraries, and developer dashboards. Knowing env vars, dev proxies, and chunk builds prevents deployment headaches.",
    what: "Vite is a modern frontend dev server and production bundler leveraging native ES modules for near-instant startup and fast optimized Rollup builds. Understanding Vite concepts—VITE_ public env prefixing (and never putting secrets there!), /api dev server proxies, base paths, code splitting, and bundle inspection—keeps SPAs clean, fast, and secure.",
    when: "Choose Vite for authenticated dashboards, local-first apps, real-time canvases, embeddable widgets, and full-stack Express/FastAPI + React apps. Configure dev proxies cleanly so browser requests hit your local backend on the same origin without CORS hacks. Analyze production bundles when initial load size creeps up.",
    why: "Fast dev loops keep developer focus razor sharp, and clean static dist/ outputs deploy anywhere cheaply (Cloudflare Pages, S3/CDN, Nginx, or Express). Understanding client vs. server env handling prevents accidentally leaking private API keys into public JavaScript bundles. Simple config keeps maintenance tiny for lean teams.",
    onTheJob:
      "Before deploying a dashboard app, you inspect the Vite bundle report, lazy-load heavy charting and rich-text editor libraries with React.lazy, and shrink the initial login JS bundle by 60%. Tip: treat every VITE_ variable as completely public to anyone viewing page source.",
  },
  {
    id: "lu-v3-fe-state-parent",
    name: "Client State, Streaming & Front-End Performance",
    domain: "Front-End Engineering",
    tier: "Senior",
    levelReason:
      "While basic fetches are junior work, resilient server-state caching, optimistic rollbacks, live LLM streaming, virtualization, and monorepo architecture separate senior frontend execution from fragile demos.",
    what: "This layer covers everything connecting polished UIs reliably to backend APIs and live AI streams: TanStack Query caching, Zod runtime validation, WebSockets/SSE streaming with reconnection, optimistic updates, Core Web Vitals optimization (LCP/INP/CLS), and shared monorepo tooling (pnpm/Turborepo). It ensures products stay responsive on slow hotel Wi-Fi, large datasets, and flaky mobile networks.",
    when: "Apply these practices whenever an app makes heavy API calls, streams long AI responses, handles optimistic drag-and-drop or edits, displays thousands of rows, or shares packages across multiple TypeScript apps. Measure real Core Web Vitals and user interactions before investing deeply in manual micro-optimizations. Prefer mature battle-tested libraries over hand-rolling cache invalidation.",
    why: "Poor state sync causes ghost edits, flashing spinners, duplicate mutations, and frustrated users clicking Save twice. Smooth SSE token streaming makes a 6-second AI call feel instantaneous and trustworthy. Clean monorepo contracts keep frontend and backend evolving in lockstep with far fewer integration bugs.",
    onTheJob:
      "You upgrade a sluggish AI research app with TanStack Query caching, optimistic rename mutations that roll back cleanly on errors, resilient SSE streaming with a Stop Generating button, and lazy-loaded route chunks—transforming perceived speed without touching the backend model. Tip: always design explicit loading, empty, error, and partial-streaming states for every screen.",
  },
  {
    id: "lu-v3-fe-tanstack-zod",
    name: "TanStack Query & Zod Contract Validation",
    domain: "Front-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-fe-state-parent",
    levelReason:
      "Eliminating brittle manual fetch effects and runtime payload crashes is an immediate productivity boost that juniors can adopt right away across every TypeScript project.",
    what: "TanStack Query manages server state cleanly—caching responses, deduplicating simultaneous fetches, refetching on focus, retrying transient failures, and handling optimistic updates and invalidations. Zod defines concise TypeScript schemas that validate real runtime data from forms, API responses, query params, and localStorage. Together they replace hundreds of lines of fragile boilerplate.",
    when: "Use TanStack Query on any React/Next SPA interacting heavily with REST or tRPC APIs, and use Zod at every external boundary (forms, env vars, API bodies, AI structured outputs, persisted localStorage JSON). Skip TanStack Query only on tiny single-request widgets or fully server-rendered static pages. Reuse shared Zod schemas between backend and frontend whenever possible.",
    why: "Manual useEffect fetching frequently creates race conditions, stale screens, and forgotten error/loading flags. Zod stops corrupted backend payloads or old browser cache shapes from throwing white-screen crashes in production. Their combined developer ergonomics make full-stack TypeScript feel remarkably calm and reliable.",
    onTheJob:
      "After replacing hand-rolled useEffect fetches on a Projects screen with TanStack Query and validating updates with shared Zod schemas, duplicate network calls disappear, navigating back shows cached data instantaneously, and invalid edits show crisp inline messages. Tip: configure sensible staleTime values instead of refetching immutable data on every single click.",
  },
  {
    id: "lu-v3-fe-streaming",
    name: "Real-Time UI (SSE, WebSockets & Optimistic UX)",
    domain: "Front-End Engineering",
    tier: "Senior",
    parentId: "lu-v3-fe-state-parent",
    levelReason:
      "Live connections introduce tricky edge cases—dropped mobile networks, partial chunks, duplicate events, abort signals, and out-of-order updates—that take senior rigor to get right.",
    what: "Server-Sent Events (SSE) push one-way real-time updates (perfect for streaming AI tokens, progress logs, and notifications) over normal HTTP, while WebSockets support low-latency two-way channels (chats, collaborative cursors, multiplayer apps). Paired with optimistic UI updates and AbortController cancellation, they deliver fluid live experiences that feel immediate even over slow networks.",
    when: "Default to SSE for LLM streaming, live task progress, and status feeds because it works cleanly through standard HTTP proxies and supports simple reconnection. Choose WebSockets strictly when clients send frequent low-latency messages back to the server. Always keep a crisp fallback or retry path when corporate firewalls or mobile handoffs drop open streams.",
    why: "Users perceive a 5-second AI answer as fast if the first words appear in 400ms via SSE, versus painfully slow behind a blank spinner. Optimistic UI makes everyday clicks feel native-app snappy while safely reverting on server failures. Building clean abort handling also saves real LLM token money when users stop unwanted generations early.",
    onTheJob:
      "You wire an AI assistant UI using fetch-based SSE streaming that handles multi-line JSON chunks, renders markdown smoothly without layout jitter, supports instant cancellation via AbortController, and shows inline tool-call progress pills (Searching docs -> Drafting reply). Tip: remember to throttle ultra-fast token state updates if heavy markdown re-rendering lags older phones.",
  },
  {
    id: "lu-v3-fe-perf-mono",
    name: "Core Web Vitals & Monorepos (pnpm / Turborepo)",
    domain: "Front-End Engineering",
    tier: "Leader",
    parentId: "lu-v3-fe-state-parent",
    levelReason:
      "Architecting shared workspace build pipelines and governing performance budgets across multiple web apps directly multiplies velocity for growing engineering teams.",
    what: "Core Web Vitals measure real-user experience: LCP (load speed), INP (responsiveness to clicks/typing), and CLS (unexpected layout shifts). Monorepo tooling like pnpm workspaces and Turborepo organizes web apps, backend services, shared UI kits, and Zod/API contracts in one repository with smart remote build caching so unchanged packages never rebuild needlessly.",
    when: "Adopt a monorepo when two or more apps share significant TypeScript types, API contracts, or design-system primitives (for example web app + admin + API + worker). Measure Core Web Vitals continuously once real users arrive, fixing actual field bottlenecks like unoptimized hero images, giant third-party scripts, or unvirtualized lists. Avoid heavy multi-repo overhead on lean teams sharing contracts constantly.",
    why: "A monorepo lets one atomic pull request rename a shared field across database types, API handlers, and React screens without version-bump juggling. Fast incremental CI caching keeps pull request feedback quick even as repos scale to dozens of packages. Strong Core Web Vitals directly improve SEO rankings, conversion rates, and user satisfaction.",
    onTheJob:
      "As a tech lead, you unify a scattered Next.js app, Node API, and shared UI library into a pnpm + Turborepo workspace. Atomic PRs eliminate cross-repo API mismatches, cached CI drops from 14 minutes to 3, and lazy-loading heavy views pushes mobile LCP under 1.8s. Tip: keep monorepo task graphs simple and avoid creating dozens of tiny pointless micro-packages.",
  },
];
