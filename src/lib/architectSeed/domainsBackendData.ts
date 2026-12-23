import type { SeedSkillSpec } from "./types";

export const DOMAINS_BACKEND_DATA_SPECS: SeedSkillSpec[] = [
  // ==========================================================================
  // 5. Back-End Engineering (16)
  // ==========================================================================
  {
    id: "lu-v3-be-api-parent",
    name: "API Design, Protocols & Integration Contracts",
    domain: "Back-End Engineering",
    tier: "Junior",
    levelReason:
      "Every backend engineer exposes data and actions over HTTP APIs from week one. Learning crisp contracts, pagination, error shapes, and idempotency builds reliable products that frontends and AI tools trust.",
    what: "API engineering defines how browsers, mobile apps, partner webhooks, and AI tool calls communicate safely with your backend services. It covers RESTful resource design, cursor pagination, consistent error formats, contract-first OpenAPI schemas, end-to-end typed RPC (tRPC), federated reads (GraphQL), high-speed internal RPC (gRPC), and idempotent write handling. Good APIs stay backward-compatible and unsurprising as products evolve.",
    when: "Apply it on every endpoint you create, change, or expose to third parties and LLM agents. Default to simple REST + OpenAPI for public or multi-language APIs, tRPC inside tight TypeScript monorepos, and gRPC only for busy internal service-to-service traffic. Never break existing field names or types without versioning or a clean deprecation window.",
    why: "Clean API contracts decouple frontend, mobile, and backend work so teams ship in parallel without constant Slack check-ins. Proper idempotency keys and status codes prevent duplicate charges, ghost records, and retry storms when networks hiccup. Clear OpenAPI schemas also double as instant, reliable tool definitions for AI agents.",
    onTheJob:
      "You standardize a messy set of backend routes around predictable JSON envelopes, cursor-based pagination, clear 4xx/5xx error codes, and an Idempotency-Key header on POST /orders so mobile retries on spotty LTE never double-bill a customer. Tip: design APIs around client workflows and safety first, not raw database table dumps.",
  },
  {
    id: "lu-v3-be-rest-openapi",
    name: "REST APIs, OpenAPI & Contract-First Design",
    domain: "Back-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-be-api-parent",
    levelReason:
      "REST and OpenAPI form the universal language of web backends and third-party integrations. Juniors use them every day when connecting screens, external vendors, and backend endpoints.",
    what: "REST maps business resources cleanly onto HTTP URLs and methods (GET, POST, PATCH, DELETE) with meaningful status codes (200, 201, 204, 400, 401, 403, 404, 409, 429). OpenAPI (Swagger) describes every route, parameter, auth requirement, and JSON schema in a machine-readable spec that automatically generates interactive docs, validators, and typed SDK clients across TypeScript and Python.",
    when: "Use REST + OpenAPI as your default choice for public APIs, mobile backends, multi-language stacks (such as Next.js calling FastAPI), and partner webhooks. Generate TypeScript client types straight from FastAPI's or NestJS's OpenAPI spec in CI so mismatches fail builds immediately. Skip complex custom query languages until real client patterns demand them.",
    why: "HTTP caching, proxies, CDNs, debugging tools, and every developer on earth understand REST natively with zero extra runtime overhead. Auto-generated OpenAPI docs never drift stale compared to hand-written wiki pages. In Lean AI teams, one single schema drives validation, docs, frontend types, and LLM tool definitions simultaneously.",
    onTheJob:
      "When your Python FastAPI RAG service adds a citation confidence field, your GitHub Action regenerates the TypeScript SDK automatically from OpenAPI, letting the frontend integrate with full autocomplete in two minutes. Tip: always enforce cursor pagination and upper page-size limits (for example max 100) on list endpoints.",
  },
  {
    id: "lu-v3-be-trpc",
    name: "tRPC (End-to-End Type-Safe RPC)",
    domain: "Back-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-be-api-parent",
    levelReason:
      "tRPC is remarkably beginner-friendly inside full-stack TypeScript projects and removes huge amounts of boilerplate fetch code during early product delivery.",
    what: "tRPC lets a TypeScript frontend call backend procedures with full static type inference and runtime Zod input validation—without writing code generators, GraphQL schemas, or REST URL glue. Under the hood it still sends plain HTTP requests cleanly integrated with TanStack Query, cookies, headers, and middleware.",
    when: "Use tRPC when both your web frontend and backend live together in one TypeScript monorepo or Next.js app and you prioritize extreme iteration speed. Avoid tRPC as your sole contract for public third-party APIs or polyglot services where Python/Go/mobile clients need standard OpenAPI specs. You can easily expose REST alongside tRPC for webhooks or external callers.",
    why: "Renaming an argument or changing a return field immediately flags every impacted UI screen inside your editor in under a second—eliminating whole classes of integration typos. Lean teams move noticeably faster with less glue code to maintain or debug. It pairs seamlessly with Zod so validation stays exact on both sides.",
    onTheJob:
      "While iterating rapidly on a B2B AI dashboard in Next.js, you replace 20 hand-typed fetch wrappers with tRPC procedures backed by Zod schemas, cutting client/server mismatch bugs to zero during weekly feature launches. Tip: keep procedure handlers thin and delegate real business logic into reusable service modules.",
  },
  {
    id: "lu-v3-be-graphql-grpc",
    name: "GraphQL & gRPC Protocol Trade-offs",
    domain: "Back-End Engineering",
    tier: "Senior",
    parentId: "lu-v3-be-api-parent",
    levelReason:
      "Deciding when REST is enough versus paying the extra tooling and operational complexity of GraphQL or gRPC requires senior judgment across multiple client and service needs.",
    what: "GraphQL exposes a typed graph schema so clients request exactly the nested fields they need in a single HTTP query, preventing over-fetching across rich mobile/web feeds. gRPC uses compact binary Protobuf contracts over HTTP/2 for ultra-fast, strongly typed service-to-service communication and bi-directional streaming. Both solve real problems—and both introduce extra complexity around caching, auth, and debugging compared to plain REST.",
    when: "Reach for GraphQL when multiple complex UIs or mobile apps pull deeply varied nested shapes from several backend domains, and only if you invest in N+1 DataLoader protection and query depth limits. Reach for gRPC when internal microservices exchange heavy high-QPS RPC traffic or streaming frames across languages (Go <-> Python <-> Node). Keep plain REST for simple CRUD or public APIs.",
    why: "GraphQL slashes mobile round-trips and eliminates endless custom endpoint variants, while gRPC cuts internal network CPU/latency and enforces strict Protobuf backward-compatibility rules automatically. Knowing their drawbacks (harder HTTP caching, N+1 traps, steeper onboarding) stops teams from adopting them purely out of hype. Lean architects pick the simplest protocol that meets measured constraints.",
    onTheJob:
      "Your API gateway calls a Python reranker service 40 times per second; moving that internal hop from JSON REST to gRPC trims p95 serialization overhead and enforces strict Protobuf versioning across repos while keeping the public browser API clean REST/SSE. Tip: in GraphQL, always enforce query-cost limits and persisted queries before opening publicly.",
  },
  {
    id: "lu-v3-be-webhooks",
    name: "Webhooks, Retries & Idempotency",
    domain: "Back-End Engineering",
    tier: "Senior",
    parentId: "lu-v3-be-api-parent",
    levelReason:
      "External integrations fail constantly in real life—delivering duplicates, out-of-order events, and slow timeouts—so designing bulletproof webhook ingestion requires senior production discipline.",
    what: "Webhooks push real-time HTTP callbacks when external events occur (Stripe payments, GitHub PR merges, Slack messages, async AI jobs). Production-safe handling requires cryptographic HMAC signature verification against raw request bodies, fast 2xx acknowledgments (offloading heavy work to a queue), event-ID deduplication for idempotency, and timestamp checks against replay attacks. Outbound webhooks mirror those patterns with exponential backoff retries and delivery logs.",
    when: "Implement full webhook hardening whenever billing, user access, file sync, or automated workflows depend on third-party events. Never run slow database migrations or external LLM calls synchronously inside an inbound webhook route before returning 200. Also provide manual replay tools so operations can recover cleanly if a downstream service was offline.",
    why: "Without signature checks, attackers can spoof 'payment succeeded' events and steal paid plans. Without idempotency, network retries silently charge customers twice or create duplicate Slack messages. Fast queue handoffs stop providers from timing out and disabling your webhook endpoint during brief traffic bursts.",
    onTheJob:
      "You build a Stripe webhook endpoint that validates the raw-body HMAC signature, inserts the event ID into a unique processed_events table inside Postgres, drops processing onto a BullMQ queue, and responds 200 in 25ms. Duplicate deliveries become safe no-ops automatically. Tip: always log failed outbound webhook attempts with HTTP status so customers can self-debug.",
  },
  {
    id: "lu-v3-be-frameworks-parent",
    name: "Back-End Runtimes & Server Frameworks",
    domain: "Back-End Engineering",
    tier: "Junior",
    levelReason:
      "Building REST endpoints, middleware, validation, and database access inside a primary server framework is the core day-to-day craft of every backend and full-stack engineer.",
    what: "Backend frameworks organize routing, request validation, authentication middleware, dependency wiring, structured logging, and error handling so you ship business value safely. The Lean AI stack centers on Node.js (Express/NestJS) for unified TypeScript web services and Python (FastAPI/Django) for AI, RAG, and data APIs. Optional enterprise frameworks—Java Spring Boot and C# .NET—appear frequently in large corporate integration environments.",
    when: "Pick Express or Fastify/Hono for lean lightweight Node APIs, NestJS for large multi-team TypeScript backends, FastAPI for modern async AI/RAG services, and Django when built-in admin panels and batteries-included CRUD speed up delivery. Learn Spring Boot or .NET primarily when targeting or integrating with established enterprises. Always keep core business logic decoupled from framework decorators.",
    why: "Mature frameworks bake in security defaults, clean middleware pipelines, and predictable folder layouts so teams ramp rapidly. Pairing Node/TS with Python FastAPI gives lean teams full coverage of both web ergonomics and cutting-edge AI tooling. Understanding enterprise equivalents expands your architectural range when consulting or integrating with corporate clients.",
    onTheJob:
      "You run the customer dashboard API on Node/TypeScript for shared validation and low-friction shipping, while running the RAG ingestion and eval API on Python FastAPI with Pydantic. Both expose clean OpenAPI contracts and share identical structured JSON logging. Tip: master middleware ordering (trace ID -> auth -> rate limit -> route -> error handler) in every framework you touch.",
  },
  {
    id: "lu-v3-be-node-express",
    name: "Node.js & Express Services",
    domain: "Back-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-be-frameworks-parent",
    levelReason:
      "Node.js + Express remains the single most approachable entry point into full-stack TypeScript backend development and powers countless production APIs and BFFs.",
    what: "Node.js runs JavaScript/TypeScript on the server with non-blocking asynchronous I/O ideal for API gateways, streaming proxies, and web backends. Express provides minimal, unopinionated routing and middleware composition for handling requests, auth checks, CORS, JSON parsing, and centralized error responses. Production readiness adds graceful SIGTERM shutdown, strict timeouts, structured logging (Pino), and async error forwarding.",
    when: "Use Node.js + Express (or leaner siblings like Fastify/Hono) for small-to-medium REST APIs, BFF (Backend-for-Frontend) layers, Vite full-stack servers, and streaming LLM proxies. Avoid CPU-heavy image, video, or ML computation directly on the Node main thread—delegate to workers or Python services. Always attach a centralized error handler so stack traces never leak to clients.",
    why: "One language across frontend and backend dramatically boosts Lean velocity and lets small teams reuse Zod schemas and helpers everywhere. Minimal overhead makes startup fast and debugging transparent without hidden framework magic. Huge ecosystem maturity means reliable drivers exist for virtually every database, queue, and AI SDK.",
    onTheJob:
      "You harden an Express API serving a React app by adding Pino structured request logs, strict Zod body validation middleware, Helmet security headers, request timeouts, and clean server.close() graceful shutdown hooks. Tip: remember in Express 4 to wrap async route handlers (or migrate to Express 5) so rejected promises never crash or hang requests.",
  },
  {
    id: "lu-v3-be-nestjs",
    name: "NestJS (Structured Enterprise TypeScript)",
    domain: "Back-End Engineering",
    tier: "Senior",
    parentId: "lu-v3-be-frameworks-parent",
    levelReason:
      "NestJS shines when larger TypeScript codebases require strong modular discipline, dependency injection, and standardized architecture across multiple engineers.",
    what: "NestJS brings opinionated architecture—Modules, Controllers, Providers/Services, Guards, Interceptors, and Dependency Injection—to Node.js and TypeScript. Rather than every developer inventing a different folder layout, Nest enforces clean separation between transport layers (HTTP/GraphQL/queues) and injectable domain services. It integrates smoothly with OpenAPI/Swagger, WebSockets, microservices, and Jest/Vitest testing.",
    when: "Choose NestJS for medium-to-large TypeScript backends worked on by multiple developers that need consistent patterns, clear module seams, and enterprise maintainability. Skip NestJS for tiny 3-endpoint prototypes or serverless edge functions where minimal Express/Hono/Next routes stay much leaner. Keep modules aligned to business domains rather than dumping every service into one global module.",
    why: "Dependency injection makes swapping real LLM, Stripe, or database adapters for test fakes effortless and enforces strict separation of concerns. Uniform conventions slash onboarding time because engineers immediately know where guards, DTOs, and domain services live. Combined with strict TypeScript, large codebases stay remarkably refactor-safe.",
    onTheJob:
      "You structure a growing B2B SaaS backend into NestJS feature modules (Identity, Workspaces, Billing, Knowledge, Agents), using global auth Guards, Zod/class-validator DTOs, and injected provider interfaces for multi-cloud storage. Tip: avoid circular module dependencies early by keeping shared domain events or thin contracts cleanly isolated.",
  },
  {
    id: "lu-v3-be-fastapi",
    name: "FastAPI & Pydantic v2 (Python AI Backends)",
    domain: "Back-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-be-frameworks-parent",
    levelReason:
      "FastAPI is the undisputed starter and production standard for modern Python AI APIs—clean enough for juniors to ship endpoints quickly, yet fast enough for demanding production workloads.",
    what: "FastAPI is an async-first Python web framework built on Starlette and Pydantic v2 that validates incoming requests and outgoing responses automatically from Python type hints. It generates interactive OpenAPI/Swagger documentation out of the box, supports streaming SSE responses smoothly, and offers clean dependency injection (Depends) for auth, DB sessions, and config. In production, it runs behind ASGI servers like Uvicorn or Gunicorn workers.",
    when: "Choose FastAPI whenever exposing LLMs, RAG retrieval pipelines, document parsers, embeddings, agent endpoints, or Python ML models as HTTP APIs. Use async def ONLY for truly non-blocking async I/O calls—use regular def endpoints for blocking sync libraries so FastAPI runs them cleanly in its threadpool without freezing the loop. Always set explicit request timeouts on outbound model SDK calls.",
    why: "Pydantic v2 catches malformed inputs and broken LLM JSON shapes at blazing Rust-accelerated speeds before bad data touches your database. Auto-generated OpenAPI specs bridge seamlessly with TypeScript frontends. Clean, minimal syntax lets Lean AI Engineers move from notebook prototype to typed production API in a single afternoon.",
    onTheJob:
      "You wrap a hybrid RAG pipeline in FastAPI with Pydantic v2 request/response schemas, dependency-injected tenant auth, and a StreamingResponse SSE endpoint delivering citations followed by tokens. Your frontend consumes the generated OpenAPI types immediately. Tip: never block an async def endpoint with synchronous requests.get() or heavy pandas loops.",
  },
  {
    id: "lu-v3-be-django",
    name: "Django (Batteries-Included Python Web)",
    domain: "Back-End Engineering",
    tier: "Junior",
    parentId: "lu-v3-be-frameworks-parent",
    levelReason:
      "Django gives engineers a fast, safe, batteries-included toolkit—ORM, migrations, auth, admin dashboard, and security protections—ideal for learning complete web architecture fast.",
    what: "Django is a mature, full-featured Python web framework bundling an ORM, schema migration engine, user authentication, session/CSRF security, templating, and an auto-generated Admin panel right out of the box. Paired with Django REST Framework (DRF) or Django Ninja, it powers typed JSON APIs while giving operations teams an instant internal back-office interface.",
    when: "Pick Django when building data-rich SaaS products, marketplaces, or internal workflow tools in Python where built-in Admin dashboards, robust auth, and rapid schema evolution save weeks. Prefer FastAPI when building lightweight AI/model-serving microservices or pure async streaming APIs. Avoid bypassing Django's safe defaults (ORM parameterization, CSRF, password hashing) casually.",
    why: "In Lean delivery, Django's built-in Admin alone can save months of building bespoke internal CRUD screens for ops, support, and content review teams (such as reviewing flagged AI outputs). Nearly two decades of production hardening means rock-solid security defaults and abundant battle-tested packages. Its strict conventions keep solo and growing teams productive fast.",
    onTheJob:
      "For an AI compliance startup, you build the customer records, review queues, and prompt-template manager in Django so non-technical reviewers audit flagged outputs immediately inside Django Admin without waiting for custom React screens. Tip: watch out for N+1 queries in Django templates/serializers—use select_related and prefetch_related proactively.",
  },
  {
    id: "lu-v3-be-spring",
    name: "Java Spring Boot [Optional]",
    domain: "Back-End Engineering",
    tier: "Senior",
    optional: true,
    parentId: "lu-v3-be-frameworks-parent",
    levelReason:
      "Marked optional because Lean AI startups usually choose TypeScript and Python first. Familiarity becomes high-leverage at Senior/Architect levels when integrating with banks, insurers, and global enterprises.",
    what: "Spring Boot is Java's dominant enterprise backend framework, providing mature dependency injection, Spring Security, JPA/Hibernate ORM, observability (Micrometer/Actuator), and rock-solid multi-threaded JVM performance. Modern Spring Boot 3+ also offers native observability, virtual threads, and Spring AI connectors for integrating LLMs directly inside corporate Java ecosystems.",
    when: "Learn or adopt Spring Boot when joining a large enterprise Java organization, architecting integrations with core banking/ERP platforms, or building strict high-throughput JVM platforms. Skip it for rapid Lean AI MVPs or tiny teams unless the org already runs deeply on Java talent. Even basic reading fluency helps you collaborate effortlessly with enterprise backend teams.",
    why: "Global Fortune 500 backends overwhelmingly run on the JVM, making Spring Boot literacy a major career and consulting multiplier for Solution Architects. Its ecosystem maturity around distributed tracing, transaction management, security audits, and long-term backward compatibility is unmatched. Understanding its patterns also clarifies how NestJS and enterprise DI frameworks evolved.",
    onTheJob:
      "As a Solution Architect integrating a Python AI assistant into a bank's core account system, you read their Spring Boot OpenAPI endpoints, align JWT/OIDC claims with Spring Security, and collaborate smoothly with Java leads on circuit breakers and SLA timeouts. Tip: focus first on DI beans, REST controllers, Security filters, and Actuator health checks—no need to memorize decades of XML history.",
  },
  {
    id: "lu-v3-be-dotnet",
    name: "C# .NET (ASP.NET Core) [Optional]",
    domain: "Back-End Engineering",
    tier: "Senior",
    optional: true,
    parentId: "lu-v3-be-frameworks-parent",
    levelReason:
      "Marked optional for Lean TS/Python teams, yet hugely valuable for Solution Architects collaborating with Microsoft-centric enterprises, healthcare, finance, and Azure ecosystems.",
    what: "ASP.NET Core is Microsoft's modern, cross-platform, remarkably fast backend framework built on C#. It delivers strong static typing, async/await concurrency, Entity Framework Core ORM, clean middleware pipelines, Minimal APIs, and first-class integration with Microsoft Entra ID (SSO) and Azure AI services. Modern .NET runs efficiently inside slim Linux Docker containers just like Go or Node.",
    when: "Adopt or study .NET when building inside Microsoft/Azure enterprises, integrating with corporate ERP/SharePoint/Active Directory environments, or targeting high-performance typed enterprise APIs. Skip it if your lean team already ships comfortably in TypeScript and Python with zero Microsoft ecosystem requirements. Knowing its conceptual equivalents (LINQ, EF Core, DI) lets you bridge teams smoothly.",
    why: ".NET consistently ranks near the top of web performance benchmarks while offering outstanding developer ergonomics and visual debugging. Huge corporate adoption across healthcare, logistics, and finance opens strong senior architect roles and enterprise contracts. Understanding its clean async and DI patterns sharpens architecture instincts across every language.",
    onTheJob:
      "You architect a secure internal RAG copilot for a healthcare enterprise whose identity and records sit in ASP.NET Core + Azure SQL. By understanding Entra ID tokens and Minimal API contracts, you integrate the Python retrieval service cleanly in one sprint. Tip: focus on Minimal APIs, async/await, dependency injection, and EF Core basics when ramping quickly.",
  },
  {
    id: "lu-v3-be-queues-parent",
    name: "Queues, Async Workers & Durable Workflows",
    domain: "Back-End Engineering",
    tier: "Senior",
    levelReason:
      "Async processing introduces failure modes—duplicate runs, poisoned dead-letter messages, stuck retries, and ordering bugs—that demand senior engineering rigor and observability.",
    what: "Background processing decouples slow, flaky, or bursty tasks (sending emails, parsing PDFs, generating embeddings, payment webhooks, multi-step AI runs) from fast user-facing HTTP requests. Tools range from lightweight Redis job queues (BullMQ, Celery) to dedicated message brokers (RabbitMQ), enterprise event logs (Kafka), and durable workflow engines (Temporal). Choosing the lightest tool that guarantees safe retries keeps ops lean.",
    when: "Move work to a background worker whenever it takes longer than ~500ms, calls flaky external APIs/LLMs, spikes in large bursts (like uploading 200 documents), or must succeed reliably despite server restarts. Keep simple immediate reads and fast DB writes synchronous—do not turn every API call into a queue message unnecessarily. Always build dead-letter queues (DLQs) and replay alerts.",
    why: "Users get snappy instant responses instead of staring at frozen spinners or hitting 30-second gateway timeouts. Queues smooth out traffic spikes so downstream databases and rate-limited LLM APIs stay healthy and cheap. Guaranteed retries prevent silently dropped invoices, broken search indexes, or half-finished AI jobs during deployments.",
    onTheJob:
      "When a customer uploads a 400-page manual, your API saves the file, returns 202 Accepted with a job ID in 40ms, and pushes chunking + embedding work onto a background queue with exponential retries, progress updates, and a dead-letter alert. Tip: make every background job strictly idempotent so retrying after a crash never creates duplicate rows or double emails.",
  },
  {
    id: "lu-v3-be-bullmq-celery",
    name: "BullMQ (Node.js) & Celery (Python) Queues",
    domain: "Back-End Engineering",
    tier: "Senior",
    parentId: "lu-v3-be-queues-parent",
    levelReason:
      "Configuring safe concurrency, visibility timeouts, backoff policies, and dead-letter monitoring on Redis-backed queues requires real production debugging experience.",
    what: "BullMQ (TypeScript/Node.js) and Celery (Python) are the go-to background job libraries for lean full-stack and AI teams, typically backed by Redis. They support delayed jobs, cron schedules, rate-limited workers, priority lanes, job progress tracking, automatic exponential retries, and clean web dashboards for inspecting stuck or failed tasks. They reuse infrastructure you likely already run.",
    when: "Use BullMQ/Celery as your FIRST async queue choice on startups and mid-size products for emails, PDF ingestion, batch embeddings, report exports, and webhook processing. Keep job payloads small (pass record IDs, not giant blobs or base64 PDFs). Graduate to RabbitMQ, Kafka, or Temporal only when cross-service routing, massive replayable streams, or multi-day durable state exceed Redis queues.",
    why: "Reusing Redis saves weeks of learning and operating separate complex brokers while handling thousands of jobs cleanly. Rich retry policies and concurrency caps protect rate-limited LLM vendors from sudden 429 storms. Clear job dashboards make troubleshooting customer complaints fast and transparent.",
    onTheJob:
      "You set up Celery workers with separate queues ('fast-chat-title' vs. 'heavy-pdf-ingest') and rate limits matched to your OpenAI tier, preventing one huge customer upload from delaying snappy UI tasks for everyone else. Tip: always pass a short entity ID into jobs and fetch fresh state inside the worker instead of serializing stale full objects.",
  },
  {
    id: "lu-v3-be-rabbitmq",
    name: "RabbitMQ (Cross-Service Message Broker)",
    domain: "Back-End Engineering",
    tier: "Senior",
    parentId: "lu-v3-be-queues-parent",
    levelReason:
      "Operating exchanges, routing keys, acknowledgments, prefetch counts, and dead-letter exchanges reliably across polyglot services takes solid distributed-messaging maturity.",
    what: "RabbitMQ is a mature, lightweight message broker that reliably routes messages between services written in different languages (Node.js, Python, Go, Java, .NET). Using exchanges, routing keys, work queues, explicit ACKs, and dead-letter queues, it decouples producers from consumers flexibly while keeping per-message latency extremely low. Unlike Redis-only queues, it is purpose-built for durable cross-service messaging.",
    when: "Choose RabbitMQ when multiple services in different languages need flexible task routing, fan-out notifications, guaranteed disk persistence, or strict per-consumer prefetch backpressure. Skip it if one Node or Python app already uses Redis cleanly with BullMQ/Celery. Choose Kafka only when durable long-term event replay by many independent teams is genuinely required.",
    why: "Polyglot teams (for example TypeScript API handing tasks to Python AI and Go media workers) integrate cleanly without coupling to one language's queue library. Explicit acknowledgments ensure messages are never silently lost if a worker crashes mid-processing. Simple visual management UI makes queue depth and stuck consumers easy to monitor.",
    onTheJob:
      "Your TypeScript SaaS publishes 'document.uploaded' events to a RabbitMQ topic exchange, fanning out cleanly to a Python OCR worker, a search-indexing worker, and an audit logger—each scaling and retrying independently. Tip: keep prefetch counts tuned low on slow AI workers so one worker does not hoard dozens of queued jobs while peers sit idle.",
  },
  {
    id: "lu-v3-be-kafka",
    name: "Apache Kafka [Optional]",
    domain: "Back-End Engineering",
    tier: "Leader",
    optional: true,
    parentId: "lu-v3-be-queues-parent",
    levelReason:
      "Marked optional because self-hosting or adopting Kafka early burdens Lean teams heavily. Leaders need Kafka mastery for massive-scale event streaming, enterprise platforms, and knowing when NOT to adopt it.",
    what: "Apache Kafka is a distributed append-only event streaming log built to ingest, store, and replay millions of events per second across many independent consumer groups. Unlike traditional queues that delete messages once consumed, Kafka retains ordered partitions on disk for days or months so billing, analytics, search, fraud detection, and ML feature pipelines can all consume and replay history independently.",
    when: "Adopt Kafka (preferably managed, like Confluent/MSK/Redpanda) when high event volume, multi-team decoupling, strict partition ordering, or historical replay justify significant operational complexity. Do NOT use Kafka as a simple background email or PDF job queue—Redis/BullMQ, SQS, or RabbitMQ stay 10x simpler and cheaper. Treat Kafka as a heavyweight strategic backbone.",
    why: "It serves as the central nervous system for huge enterprises—decoupling real-time product data from analytics lakes, audit logs, and live ML pipelines. Replayability lets new teams rebuild projections or retrain AI models from past events without bothering upstream services. Knowing both its immense strength and its steep ops cost defines mature Leader judgment.",
    onTheJob:
      "While architecting an enterprise logistics platform, you route all shipment telemetry into partitioned Kafka topics keyed by shipment_id so tracking UIs, SLA alert engines, and BigQuery warehouse syncs consume ordered streams at massive scale. Tip: design partition keys carefully up front—hot partitions create stubborn throughput bottlenecks.",
  },
  {
    id: "lu-v3-be-temporal",
    name: "Temporal (Durable Workflow Orchestration)",
    domain: "Back-End Engineering",
    tier: "Leader",
    parentId: "lu-v3-be-queues-parent",
    levelReason:
      "Orchestrating fault-tolerant long-running workflows across crashes, deployments, and human approvals requires leader-level systems thinking around determinism and failure recovery.",
    what: "Temporal is a durable execution engine that lets you write complex multi-step workflows (onboarding, subscriptions, multi-day drips, human-in-the-loop AI agents) as ordinary TypeScript, Python, or Go code. It records every completed step in durable history so if a server crashes mid-step or sleeps for three days waiting on a manager's approval click, execution resumes at the exact line without losing state or re-running side effects.",
    when: "Use Temporal whenever business or AI processes span multiple external services, run for minutes to months, require human approvals, or cannot afford fragile ad-hoc status columns + cron retries. Keep simple single-step background tasks inside lightweight queues (BullMQ/SQS/Celery). Always consider managed Temporal Cloud on lean teams to skip operating Cassandra/Postgres clusters yourself.",
    why: "Traditional state-machine DB tables plus cron jobs rot fast into brittle spaghetti when failures happen between step 4 and step 5. Temporal replaces all that glue with readable, testable code, automatic retry policies, visibility timelines, and fearless deploys mid-execution. It has quickly become a superpower for reliable production AI agents.",
    onTheJob:
      "You orchestrate an automated customer-onboarding and AI research pipeline in Temporal: fetch CRM data -> run parallel web research -> wait up to 48h for human review -> send personalized proposal. Even if workers redeploy twice mid-run, zero work is lost or duplicated. Tip: keep workflow code strictly deterministic and push all HTTP/LLM/DB calls inside Activities.",
  },

  // ==========================================================================
  // 6. Databases & Data Engineering (15)
  // ==========================================================================
  {
    id: "lu-v3-db-sql-parent",
    name: "Relational Databases & SQL Mastery",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    levelReason:
      "Virtually every real product stores its source-of-truth business data in a relational database. Solid SQL, modeling, and indexing fundamentals pay off every single day from junior through leader.",
    what: "Relational databases organize data into strongly typed tables linked by keys and protected by ACID transactions so partial crashes never leave corrupted records. Mastery spans clean schema modeling (normalization, constraints, foreign keys), fluent SQL (JOINs, CTEs, window functions, aggregates), B-tree/GIN/partial indexing, reading EXPLAIN ANALYZE plans, and safe zero-downtime schema migrations. PostgreSQL is the undisputed Lean AI default.",
    when: "Default to a relational SQL database (PostgreSQL) as the primary backbone for users, workspaces, billing, tasks, permissions, audit logs, and even starter vector search via pgvector. Reach for specialized NoSQL, Redis, or dedicated search engines only after SQL shows a concrete, measured limitation. Always enforce integrity invariants (NOT NULL, UNIQUE, FK) inside the DB—not solely inside app code.",
    why: "One well-modeled Postgres database can comfortably carry most SaaS and AI products past millions of rows and hundreds of paying customers before adding a single extra storage engine. Strict transactions stop race-condition bugs that wreck customer trust in billing and permissions. Deep SQL mastery also exposes slow ORM queries immediately during reviews.",
    onTheJob:
      "An admin usage report times out after 12 seconds under growing customer volume. You run EXPLAIN ANALYZE, discover a sequential scan across 3 million event rows, add a composite (workspace_id, created_at DESC) index, and drop query time to 9 milliseconds. Tip: learn window functions and CTEs—they replace dozens of slow JavaScript/Python aggregation loops.",
  },
  {
    id: "lu-v3-db-postgres",
    name: "PostgreSQL (Core Engine, Indexing & Plans)",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    parentId: "lu-v3-db-sql-parent",
    levelReason:
      "PostgreSQL is the industry's default backbone across startups, scale-ups, and AI platforms—learning tables, indexes, constraints, and query plans unlocks immediate production impact.",
    what: "PostgreSQL is a rock-solid open-source relational database combining strict SQL transactions with rich modern features: JSONB flexible documents, full-text search (tsvector/GIN), partial and expression indexes, Row Level Security (RLS) for multi-tenant isolation, window functions, and extensions like pgvector and PostGIS. Production hygiene adds connection pooling (PgBouncer), expand-and-contract migrations, autovacuum awareness, and automated PITR backups.",
    when: "Pick PostgreSQL as your default primary database for nearly every new SaaS, backend API, and AI application. Use JSONB sparingly for truly dynamic metadata while keeping frequently filtered/joined attributes as proper typed columns. Rehearse restore-from-backup drills before launch so backups are proven, not merely hoped for.",
    why: "Using one versatile, battle-tested database dramatically shrinks Lean infrastructure cost and cognitive load compared to juggling four separate databases on day one. Postgres's MVCC concurrency and rich extension ecosystem let products evolve cleanly from MVP to enterprise scale. Every major cloud provider and serverless platform supports it natively.",
    onTheJob:
      "You model a multi-tenant AI workspace inside Postgres with strict foreign keys, composite tenant indexes, JSONB for flexible tool metadata, and pgvector for chunk embeddings—keeping SQL ACL filtering and vector search in one transactional query. Tip: always test migrations against production-sized row counts so you avoid locking live tables during alters.",
  },
  {
    id: "lu-v3-db-mysql-sqlite",
    name: "MySQL & SQLite (Operational Alternatives)",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    parentId: "lu-v3-db-sql-parent",
    levelReason:
      "Working across real teams quickly exposes engineers to existing MySQL estates and lightweight embedded SQLite files used in tests, CLIs, and local-first tools.",
    what: "MySQL is a widely deployed open-source relational database famous for read speed and huge adoption across legacy SaaS, e-commerce, and PHP/Rails/Node stacks. SQLite is a tiny serverless embedded SQL database contained in a single file with zero network hop—amazing for automated tests, developer CLIs, desktop/mobile apps, caching, and small single-node production apps running WAL mode.",
    when: "Work with MySQL whenever inheriting existing stacks or serverless MySQL platforms (PlanetScale, RDS MySQL), paying close attention to InnoDB clustered indexes and UTF8MB4 charset defaults. Use SQLite for local-first apps, CLI tools, fast ephemeral integration tests, and lightweight prototypes where spinning up a Postgres server feels needlessly heavy. Avoid SQLite for high-write multi-server clusters unless using specialized replication.",
    why: "Being fluent beyond Postgres prevents blind spots when consulting, migrating older systems, or picking ultra-lean deployment footprints. SQLite eliminates container overhead in local scripts and tests, making developer feedback lightning fast. Recognizing subtle SQL dialect differences stops painful migration bugs.",
    onTheJob:
      "To speed up local CLI analytics caching without requiring Docker, you store parsed documents in a local SQLite file using WAL mode, while migrating a client's legacy MySQL e-commerce catalog smoothly into Postgres using clean UTF8MB4 exports. Tip: enable PRAGMA foreign_keys = ON and journal_mode = WAL on every SQLite database you create.",
  },
  {
    id: "lu-v3-db-supabase",
    name: "Supabase (Managed Postgres Platform)",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    parentId: "lu-v3-db-sql-parent",
    levelReason:
      "Supabase dramatically accelerates Lean MVP shipping while still teaching real PostgreSQL tables, SQL, Row Level Security, and migrations instead of locking you into proprietary toy databases.",
    what: "Supabase is an open-source backend platform centered directly on standard PostgreSQL, bundling hosted Auth, object Storage, Realtime subscriptions, Edge Functions, pgvector, and instant REST APIs. Unlike closed NoSQL BaaS tools, you always have direct Postgres SQL access and can self-host or migrate cleanly to any cloud provider as you grow.",
    when: "Use Supabase for Lean AI MVPs, solo-founder SaaS launches, internal tools, and small teams that want auth + Postgres + storage + vectors working cleanly on day one without running DevOps. Treat Row Level Security (RLS) policies seriously if exposing tables directly to browser clients, or route sensitive writes through your own typed backend API. Monitor connection pooling settings on serverless deployments.",
    why: "Saves weeks of repetitive auth, file-upload, and database provisioning boilerplate while preserving clean escape hatches via standard SQL and Docker. Built-in pgvector support lets AI startups ship prototype RAG apps in a single weekend. Easy dashboards let juniors inspect schemas, queries, and RLS rules visually.",
    onTheJob:
      "You launch an internal knowledge assistant in three days using Supabase Auth, Postgres + pgvector, and Storage buckets for PDFs, writing strict SQL Row Level Security policies so users only retrieve chunks from teams they belong to. Tip: always check RLS policies with an automated test using two separate tenant accounts before launching.",
  },
  {
    id: "lu-v3-db-orm-parent",
    name: "ORMs, Type-Safe Queries & Migrations",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    levelReason:
      "Connecting application code safely to SQL tables and evolving schemas cleanly across local, staging, and production happens on virtually every backend sprint.",
    what: "ORMs and query builders (Prisma, Drizzle, SQLAlchemy) translate typed code into parameterized SQL queries—blocking SQL injection automatically and giving crisp editor autocomplete. Paired with migration tools (Prisma Migrate, Drizzle Kit, Alembic), they version every table, column, and index change right inside Git so every environment stays identical and auditable.",
    when: "Use an ORM or query builder for 90% of everyday CRUD, filters, and transactional writes, while dropping gracefully down to parameterized raw SQL for tricky CTEs, bulk upserts, window functions, or pgvector distance queries. Never run destructive schema drops or table rewrites automatically without reviewing the generated SQL first. Use expand-and-contract steps for live zero-downtime renames.",
    why: "Compile-time safety eliminates misspelled column names and stale queries right inside your editor while preventing SQL injection by default. Versioned migrations eliminate 'forgot to run that SQL snippet on prod' disasters forever. Balanced use keeps code ergonomic without hiding slow N+1 query traps.",
    onTheJob:
      "Before renaming a live customer_tier column, you follow expand-and-contract: add the new column nullable, dual-write in code, backfill old rows in batches, switch reads, and drop the old column only after the next safe deploy. Tip: ALWAYS turn on SQL query logging in local dev so you catch accidental N+1 loops immediately.",
  },
  {
    id: "lu-v3-db-prisma",
    name: "Prisma ORM (Schema-First TypeScript)",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    parentId: "lu-v3-db-orm-parent",
    levelReason:
      "Prisma offers one of the friendliest developer experiences in full-stack TypeScript, making relational modeling, migrations, and row inspection approachable early on.",
    what: "Prisma uses a readable schema.prisma file as the single source of truth for models, relations, indexes, and enums, generating a fully typed TypeScript client and SQL migrations automatically. It also ships Prisma Studio, a clean local GUI for browsing and editing rows safely during development without memorizing psql flags.",
    when: "Use Prisma in Next.js, NestJS, and Node.js apps where developer ergonomics, quick onboarding, and readable relational modeling are top priorities. Watch out for large nested includes triggering heavy queries, and verify serverless pooling adapters on short-lived edge/Lambda deployments. Drop cleanly to $queryRaw tagged templates for advanced Postgres/pgvector SQL.",
    why: "New engineers understand the entire database schema in two minutes just by scanning schema.prisma. Generated types stay strictly faithful to actual columns and nullability, slashing runtime mapping bugs. Fast visual inspection speeds up daily debugging and seed-data testing.",
    onTheJob:
      "You model Workspaces, Users, Documents, and DocumentChunks inside schema.prisma, commit clean SQL migrations reviewed in PRs, and use parameterized $queryRaw for pgvector cosine similarity search while keeping normal CRUD effortless. Tip: always inspect the actual SQL files generated by prisma migrate dev before merging.",
  },
  {
    id: "lu-v3-db-drizzle",
    name: "Drizzle ORM (SQL-First Lightweight TS)",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    parentId: "lu-v3-db-orm-parent",
    levelReason:
      "Drizzle reads almost identically to SQL, reinforcing real relational instincts early while delivering crisp TypeScript safety with zero heavy runtime engine.",
    what: "Drizzle is a thin, SQL-first TypeScript ORM and query builder with native support for Postgres, MySQL, SQLite, pgvector columns, JSONB, and serverless HTTP drivers. Because it ships no heavyweight binary query engine, cold starts stay ultra-fast and queries look transparently like the exact SQL sent over the wire—with zero mysterious hidden joins.",
    when: "Choose Drizzle on serverless/edge deployments, Lean TypeScript backends, or teams who know SQL well and want transparent, predictable query performance. Pair it with drizzle-kit for declarative migrations and drizzle-zod to derive validation schemas straight from your tables. Use it cleanly alongside raw sql`` fragments for custom operators.",
    why: "Transparent query generation prevents accidental N+1 or bloated SELECT * surprises because you literally write the JOINs, columns, and WHERE clauses you intend. Tiny bundle size slashes serverless cold-start latency and memory cost. One schema file can drive DB types, API validation, and OpenAPI contracts.",
    onTheJob:
      "You migrate a slow serverless endpoint from a heavy ORM to Drizzle, pairing explicit column projections with a composite index and cutting cold-start time by ~400ms plus eliminating unused JSON payload fields. Tip: combine drizzle-zod to avoid manually duplicating validation shapes across models and routes.",
  },
  {
    id: "lu-v3-db-sqlalchemy",
    name: "SQLAlchemy 2.0 & Alembic (Python)",
    domain: "Databases & Data Engineering",
    tier: "Senior",
    parentId: "lu-v3-db-orm-parent",
    levelReason:
      "Async SQLAlchemy session lifecycles, connection pools, lazy-loading traps, and Alembic autogenerate review require solid production experience inside Python backends.",
    what: "SQLAlchemy is Python's flagship database toolkit providing both high-level ORM mapping and explicit SQL Expression composition, with full modern async support (asyncpg) in version 2.0. Alembic is its companion migration engine that diffs SQLAlchemy models against Postgres to produce editable, version-controlled migration scripts.",
    when: "Use SQLAlchemy 2.0 + Alembic on production FastAPI backends, Python data platforms, and AI services storing chat history, eval runs, tenant permissions, or pgvector chunks directly in Postgres. Always use explicit eager loading (selectinload / joinedload) in async mode to prevent MissingGreenlet lazy-load errors. Review every Alembic autogenerated migration manually for indexes, server defaults, and constraints.",
    why: "Battle-tested across two decades of high-scale Python production systems, SQLAlchemy handles complex enterprise queries cleanly without forcing ugly string concatenation. Async session hygiene keeps FastAPI endpoints fast under high concurrency. Combined with Alembic and pgvector, Python AI services stay self-contained and rock solid.",
    onTheJob:
      "You refactor a FastAPI service to SQLAlchemy 2.0 async sessions using per-request dependency injection, fix an accidental lazy-load crash with selectinload, and wire Alembic migrations cleanly into your CI deploy check. Tip: always configure pool_pre_ping=True and sensible pool_size/max_overflow limits for cloud Postgres.",
  },
  {
    id: "lu-v3-db-nosql-parent",
    name: "NoSQL, Caching, Search & Vector Engines",
    domain: "Databases & Data Engineering",
    tier: "Senior",
    levelReason:
      "Adding a second storage engine multiplies sync bugs, backups, and cloud bills—knowing precisely when Redis, document stores, full-text search, or dedicated vector DBs justify themselves is core senior judgment.",
    what: "Specialized engines excel where row-by-row SQL hits natural limits: Redis for sub-millisecond caching/locks/rate limits, MongoDB/DynamoDB for flexible schema-less documents, Elasticsearch/OpenSearch for typo-tolerant faceted full-text search, and pgvector/Qdrant/Pinecone for dense AI semantic similarity search. Mastering trade-offs stops both slow apps and premature polyglot sprawl.",
    when: "Introduce Redis early for caching, rate limiting, and queues; add search or dedicated vector databases ONLY when SQL full-text/pgvector benchmarks prove inadequate for latency, recall, or scale. Keep Postgres as your single source of truth and treat caches, search indexes, and vectors as rebuildable derived copies whenever possible.",
    why: "Using the right specialized read index cuts latency from hundreds of milliseconds to single digits and slashes expensive database or LLM recomputation costs. Treating derived indexes as rebuildable removes panic if a search cluster needs reindexing after an embedding upgrade. Lean discipline avoids paying for three idle clusters on day one.",
    onTheJob:
      "Instead of blindly spinning up Redis, MongoDB, Pinecone, and Elasticsearch at launch, you ship v1 on Postgres (with pgvector + tsvector) and Redis, keeping clean adapter interfaces so switching search to Qdrant later takes a single weekend when real chunk volume crosses millions. Tip: always know how to rebuild every cache or vector index from scratch from source data.",
  },
  {
    id: "lu-v3-db-redis",
    name: "Redis (Caching, Rate Limits & Pub/Sub)",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    parentId: "lu-v3-db-nosql-parent",
    levelReason:
      "Redis shows up in almost every modern web stack—basic GET/SET caching, TTL expiration, and backing queues are approachable and hugely rewarding early wins.",
    what: "Redis is an ultra-fast in-memory key-value data store supporting strings, hashes, sets, sorted sets, lists, streams, and pub/sub. Common roles include cache-aside query caching, session storage, sliding-window API rate limiters, distributed locks, BullMQ/Celery job queues, and short-lived semantic or LLM response caches.",
    when: "Use Redis whenever repeated read queries burden Postgres, you need atomic distributed counters (rate limits/quotas), you back job queues, or multiple server instances share ephemeral state (pub/sub streams). Always set explicit TTLs on cached keys to avoid silent RAM exhaustion and add jitter to prevent synchronized cache-stampede spikes. Never store irreplaceable source-of-truth financial records solely in Redis.",
    why: "Sub-millisecond lookups protect primary databases from traffic bursts and make dashboards feel instantaneous. Atomic operations (INCR, Lua scripts) make rate limiting and token-budget enforcement rock solid across horizontally scaled containers. Reusing one small managed Redis handles caching, queues, and throttling simultaneously.",
    onTheJob:
      "You add Redis caching with a 60-second jittered TTL for heavy analytics cards and a per-tenant sliding-window rate limiter on /api/ai/chat, cutting Postgres CPU in half and blocking runaway script loops immediately. Tip: adopt a clean namespace key convention like app:env:tenantId:resource:id so debugging stays painless.",
  },
  {
    id: "lu-v3-db-mongodb",
    name: "MongoDB (Flexible Document Stores)",
    domain: "Databases & Data Engineering",
    tier: "Junior",
    parentId: "lu-v3-db-nosql-parent",
    levelReason:
      "Understanding document modeling alongside SQL broadens early architectural literacy and prepares engineers for legacy and catalog-heavy production stacks.",
    what: "MongoDB stores data as flexible JSON-like BSON documents grouped into collections rather than rigid normalized tables. When records are naturally self-contained and vary in structure (product specs, CMS blocks, survey templates, logs), embedding sub-documents keeps reads single-trip without complex multi-table joins. Modern MongoDB also supports ACID transactions and Atlas Vector Search.",
    when: "Consider MongoDB (or Postgres JSONB!) when access patterns revolve around self-contained hierarchical documents whose shapes vary heavily across types, and cross-document joins are rare. Avoid MongoDB for heavily relational domains like accounting, permissions graphs, or complex multi-entity reporting where SQL constraints shine. Always design indexes explicitly around real query filters.",
    why: "Rapid schema evolution lets content and product teams add custom document fields without heavyweight migration locks. Embedded reads eliminate JOIN overhead for well-modeled document aggregates. Knowing both document embedding and SQL normalization prevents misusing either database as the other.",
    onTheJob:
      "When evaluating a client's dynamic form-builder backend, you store each form's variable nested question tree as a versioned document while keeping billing, users, and permissions strictly normalized in SQL. Tip: model MongoDB collections around how your app READS data—unbounded growing arrays inside one document can hit the 16MB limit and slow updates.",
  },
  {
    id: "lu-v3-db-search",
    name: "Elasticsearch & OpenSearch (Full-Text Search)",
    domain: "Databases & Data Engineering",
    tier: "Senior",
    parentId: "lu-v3-db-nosql-parent",
    levelReason:
      "Managing inverted-index analyzers, relevance tuning, zero-downtime reindex aliases, and cluster RAM/shard sizing demands solid senior backend experience.",
    what: "Elasticsearch and its open-source sibling OpenSearch are distributed inverted-index search engines built for ultra-fast full-text keyword search, BM25 relevance scoring, typo fuzziness, highlighting, autocomplete, and faceted filter aggregations. They also power log analytics at massive scale and now include built-in vector fields for hybrid keyword + semantic search.",
    when: "Adopt Elasticsearch/OpenSearch when users demand rich multi-facet search, typo tolerance, synonym rules, or sub-100ms relevance ranking across millions of products, docs, or tickets that outgrow Postgres tsvector. Treat it strictly as a derived search projection synced from Postgres via Outbox/CDC. Keep index aliases ready so analyzer tweaks reindex smoothly with zero downtime.",
    why: "SQL LIKE '%term%' collapses under load and misses spelling errors, stemming, and exact phrase boosting—search engines transform product discoverability immediately. BM25 keyword precision also forms the critical lexical half of modern Hybrid RAG pipelines, rescuing exact part numbers and acronyms that pure vectors miss. Proper shard sizing keeps cluster costs reasonable.",
    onTheJob:
      "Users complain your RAG assistant misses exact error codes like ERR_4091. You pair BM25 lexical scoring (via OpenSearch or Postgres tsvector) with dense embeddings using Reciprocal Rank Fusion so exact codes and natural questions both surface in the top 5 hits. Tip: resist over-sharding small datasets—one or two shards beat 50 tiny idle shards on RAM and latency.",
  },
  {
    id: "lu-v3-db-vectors",
    name: "Vector DBs (pgvector, Qdrant & Pinecone)",
    domain: "Databases & Data Engineering",
    tier: "Senior",
    parentId: "lu-v3-db-nosql-parent",
    levelReason:
      "Tuning HNSW/IVF approximate nearest-neighbor indexes, recall vs. latency, quantization, metadata pre-filtering, and embedding migrations is specialized senior AI engineering territory.",
    what: "Vector databases store high-dimensional numeric embeddings representing text, images, or audio meaning and find nearest neighbors rapidly using algorithms like HNSW or IVF. pgvector lives directly inside PostgreSQL for unified SQL + ACL simplicity; Qdrant offers a blazing Rust-based open-source engine with rich filtering and hybrid sparse/dense vectors; Pinecone provides a zero-ops serverless managed cloud option.",
    when: "Start Lean with pgvector on PostgreSQL when you already run Postgres and store under a few million chunks—keeping permissions joins transactional and infra bills tiny. Move to Qdrant (self-hosted or cloud) when you need extreme filtering speed, sparse+dense hybrid vectors, or lower cost at tens of millions of vectors. Choose Pinecone when zero infrastructure management outweighs higher managed unit cost and vendor coupling.",
    why: "Understanding recall vs. latency vs. RAM trade-offs prevents silent RAG quality degradation or surprise cloud RAM bills as document counts explode. Pre-filtering by tenant_id BEFORE vector distance scoring eliminates dangerous cross-customer data leaks and missed top-k hits. Storing embedding model versions beside every vector makes future upgrades painless.",
    onTheJob:
      "You launch customer RAG on Postgres + pgvector with HNSW indexing and strict tenant_id pre-filters, benchmarking recall@10 against a 100-question eval set. When one enterprise adds 8 million chunks, your clean VectorStore interface lets you offload heavy search cleanly to Qdrant in a weekend. Tip: always track embedding_model + chunk_version columns so you can re-embed incrementally.",
  },
  {
    id: "lu-v3-db-pipelines-parent",
    name: "Data Pipelines, ETL & Analytics Platforms",
    domain: "Databases & Data Engineering",
    tier: "Leader",
    levelReason:
      "Designing reliable batch/streaming ingestion pipelines, separating OLTP product databases from OLAP analytics, and avoiding runaway warehouse costs shapes data strategy across entire organizations.",
    what: "Data engineering moves operational data reliably into clean analytical stores (warehouses/lakehouses) and fresh AI knowledge indexes without dragging down live customer apps. It encompasses idempotent ETL/ELT batch pipelines, Change Data Capture (CDC), columnar formats (Parquet/Arrow), OLTP vs. OLAP separation, star schemas, and modern open table formats (Iceberg/Delta) used across BigQuery, Snowflake, or DuckDB.",
    when: "Introduce dedicated analytics storage once heavy dashboard aggregations, product telemetry, or AI evaluation history start competing with customer transactions inside Postgres. Keep early startups Lean with DuckDB or read replicas before purchasing expensive enterprise warehouses. Ensure every ingestion step supports safe idempotent backfills when schemas or business definitions change.",
    why: "Clean, trustworthy data pipelines unlock accurate revenue metrics, churn signals, and golden AI evaluation datasets derived from real user feedback. Separating OLAP from OLTP protects live app responsiveness during giant finance or leadership queries. Standardized columnar formats keep storage cheap and portable across clouds.",
    onTheJob:
      "You stop heavy monthly usage queries from locking production Postgres by shipping nightly incremental Parquet exports to object storage queried cheaply via DuckDB/BigQuery, feeding both leadership KPI dashboards and AI cost-per-tenant reports. Tip: build every pipeline backfill to be safe to re-run for any past date range without duplicating rows.",
  },
  {
    id: "lu-v3-db-etl-lake",
    name: "Idempotent ETL, CDC & Columnar Lakehouses",
    domain: "Databases & Data Engineering",
    tier: "Leader",
    parentId: "lu-v3-db-pipelines-parent",
    levelReason:
      "Handling schema drift, late-arriving data, incremental CDC syncing, and cloud warehouse economics requires broad architectural foresight across backend and analytics teams.",
    what: "ETL/ELT extracts records from apps, SaaS tools, or databases, transforms them into clean analytical tables, and loads them incrementally. CDC (Change Data Capture) streams real-time row changes directly from database write-ahead logs with minimal app impact. Storing analytical tables in columnar Parquet files (often wrapped in Apache Iceberg or Delta Lake) lets DuckDB, Spark, Snowflake, and BigQuery scan terabytes fast and cheaply.",
    when: "Use CDC or scheduled incremental syncs whenever AI knowledge bases, search indexes, or analytics dashboards must stay fresh without hammering live APIs with giant full-table dumps. Enforce explicit data contracts and schema-drift alerts between upstream backend tables and downstream pipelines. Favor simple SQL transforms (dbt) over tangled fragile scripts.",
    why: "Eliminating brittle ad-hoc CSV cron scripts saves countless hours debugging mismatched KPI numbers between engineering and finance. Columnar compression cuts cloud storage and query scan costs by 5–10x compared to row-oriented dumps. Open formats like Parquet + Iceberg prevent painful multi-year warehouse vendor lock-in.",
    onTheJob:
      "You replace five fragile nightly Python dump scripts with an incremental Postgres-to-Parquet pipeline paired with dbt models and automated freshness checks—guaranteeing executive metrics and AI token-margin reports match billing to the penny every morning. Tip: always partition analytical files by event date and validate row counts automatically on every run.",
  },

  // ==========================================================================
  // 7. DevOps, Cloud & Infrastructure (14)
  // ==========================================================================
  {
    id: "lu-v3-ops-containers-parent",
    name: "Containerization & Compute Orchestration",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Junior",
    levelReason:
      "Shipping apps cleanly inside Docker containers is baseline hygiene expected of modern full-stack and AI engineers; scaling up into Kubernetes orchestration layers becomes senior territory.",
    what: "Containers package your code, runtime version, system libraries (like PDF/OCR tools), and dependencies into one reproducible image that runs identically across laptops, CI runners, and clouds. Docker handles single containers, Docker Compose wires local multi-service stacks (API + DB + Redis + Qdrant), serverless containers (Cloud Run/Fargate) scale cleanly to zero, and Kubernetes orchestrates massive multi-service clusters.",
    when: "Containerize virtually every backend API, Python AI worker, and scraper right from project start—especially when mixing native C/Python libraries. Use managed scale-to-zero containers (Cloud Run, ECS Fargate, Fly.io) for Lean teams before touching self-managed Kubernetes. Always run containers as non-root users with minimal base images.",
    why: "Eliminates 'works on my machine' drift across macOS, Linux, and cloud deploys permanently. Portable images prevent cloud lock-in so moving from GCP to AWS or a bare GPU box stays straightforward. Clean slim images also deploy faster, scale quicker on cold starts, and dramatically reduce exposed OS vulnerability surface.",
    onTheJob:
      "You package a React + Express app and a Python FastAPI AI worker into slim multi-stage Docker images wired together locally via Docker Compose—cutting new engineer onboarding from two days of broken installs to a single 3-minute command. Tip: always check .dockerignore so node_modules, .env, and .git never accidentally bake into images.",
  },
  {
    id: "lu-v3-ops-docker",
    name: "Docker & Multi-Stage Hardened Builds",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Junior",
    parentId: "lu-v3-ops-containers-parent",
    levelReason:
      "Writing clean Dockerfiles and diagnosing local container logs/ports is essential day-to-day skill for shipping reliable TypeScript and Python services.",
    what: "Docker builds immutable container images from layered Dockerfile recipes. Production best practices include multi-stage builds (compiling TypeScript or wheels in a builder stage, copying only runtime artifacts into a slim/alpine/distroless final stage), smart layer caching (copy lockfiles before app code), pinned base digests, non-root USER directives, and explicit HEALTHCHECK probes.",
    when: "Use Docker for every deployable backend, worker, CI environment, and reproducible AI inference service. Order Dockerfile instructions from least-frequently-changed (OS packages, lockfiles) to most-frequently-changed (src/) so rebuilds take seconds. Never hardcode secrets inside Dockerfile ENV or ARG instructions—pass them strictly at runtime.",
    why: "Well-cached multi-stage images cut CI build times in half and shrink bloated 2GB images down to ~200MB—speeding up autoscaling and reducing cloud registry bills. Running non-root minimizes blast radius if a dependency ever gets exploited. Identical containers mean staging bugs reproduce faithfully on your laptop.",
    onTheJob:
      "You optimize a slow Python AI Dockerfile using uv inside a multi-stage build and copy only the virtual env + app source into python:3.12-slim running as non-root appuser. Image size drops from 2.4GB to 410MB and CI deploys run 3x faster. Tip: inspect bloated layers quickly with docker history or dive.",
  },
  {
    id: "lu-v3-ops-compose",
    name: "Docker Compose (Local Multi-Service Stacks)",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Junior",
    parentId: "lu-v3-ops-containers-parent",
    levelReason:
      "Compose lets juniors spin up real Postgres, Redis, Qdrant, and APIs locally with zero manual installs, making integration testing faithful to production from day one.",
    what: "Docker Compose defines multi-container environments inside one readable compose.yaml file: services, shared internal networks, persistent named volumes, port mappings, healthcheck dependencies (depends_on: service_healthy), and env files. It bridges single-script local coding cleanly with real multi-service backend architectures.",
    when: "Use Compose on every full-stack or AI project needing Postgres, Redis, RabbitMQ, or a vector database locally, and inside CI integration tests. It also works cleanly for ultra-lean single-VPS deployments of small internal tools or self-hosted observability stacks (like Langfuse or Uptime Kuma). Remember to add explicit healthchecks so APIs wait until Postgres is genuinely ready before booting.",
    why: "Every developer runs identical database and Redis versions instead of debugging subtle local version mismatches. Persistent volumes preserve local seed data smoothly between restarts, and tearing everything down cleanly takes one command. Lean startups save hours every week during onboarding and QA.",
    onTheJob:
      "You maintain a compose.yaml containing api, ai-worker, postgres (pgvector image), redis, and qdrant with named volumes and healthchecks. Running docker compose up gives every developer a realistic full-stack AI lab with zero host pollution. Tip: isolate test compose stacks with dedicated ports/project names so local dev data never gets wiped.",
  },
  {
    id: "lu-v3-ops-k8s",
    name: "Kubernetes (Workloads, Scaling & Reliability)",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    parentId: "lu-v3-ops-containers-parent",
    levelReason:
      "Kubernetes carries significant operational surface area—networking, RBAC, autoscaling, resource tuning, and upgrades—making it a senior infrastructure capability best adopted once simpler platforms stop fitting.",
    what: "Kubernetes (K8s) schedules and heals containers across clusters of servers using declarative YAML manifests (or Helm/Kustomize): Pods, Deployments, Services, Ingress, ConfigMaps/Secrets, Horizontal Pod Autoscalers (HPA), resource requests/limits, and readiness/liveness probes. It also manages GPU node pools cleanly for self-hosted LLM/vLLM inference at serious scale.",
    when: "Adopt managed Kubernetes (EKS, GKE, AKS) when an org runs dozens of services across multiple teams, needs custom GPU autoscaling, or requires strict cloud-portable networking/compliance. Do NOT adopt Kubernetes for a 2-person MVP—managed containers (Cloud Run/Fargate/Render) deliver far better Lean velocity. Focus first on reading manifests, debugging crashing pods, and right-sizing resources.",
    why: "Self-healing deployments, zero-downtime rolling updates, fine-grained network policies, and multi-cloud portability make K8s the standard substrate for larger engineering orgs. Proper CPU/RAM requests prevent noisy neighbors from starving critical APIs. Knowing K8s internals also sharpens container design even on simpler clouds.",
    onTheJob:
      "An AI worker pod restarts repeatedly with OOMKilled during large document batches. You inspect kubectl describe pod and Prometheus memory curves, raise memory limits conservatively while switching ingestion to streaming chunks, and tune readiness probes so traffic never hits warming containers. Tip: never deploy pods without explicit readiness probes and resource requests/limits.",
  },
  {
    id: "lu-v3-ops-cloud-parent",
    name: "Cloud Platforms, Networking & Reverse Proxies",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    levelReason:
      "Selecting the right managed cloud primitives, designing private VPC networking, minimizing egress/idle bills, and maintaining cloud-agnostic portability demands seasoned architectural judgment.",
    what: "Modern cloud platforms supply building blocks—managed compute, object storage (S3/GCS), relational DBs, message queues, IAM federation, private VPC networks, CDNs, and GPU instances—across AWS, GCP, and optional enterprise Azure. Paired with reverse proxies like Nginx or Caddy, they route encrypted internet traffic safely while keeping databases and internal workers tucked cleanly off the public web.",
    when: "Pick one primary cloud aligned to your team's existing skills and managed strengths (AWS for breadth, GCP for Cloud Run/BigQuery/AI simplicity, Azure for Microsoft enterprises). Stay pragmatically portable using standard containers, Postgres, S3-compatible APIs, and OpenTelemetry rather than chasing ultra-proprietary black boxes needlessly. Always set billing budget alerts on day one.",
    why: "Managed services trade a small fee to save lean teams months of patching Linux servers, rotating Postgres replicas, and recovering disks. Strong VPC/IAM hygiene prevents devastating public-bucket data leaks and surprise crypto-mining cloud bills. Understanding equivalents across clouds lets architects design resilient, cost-sensible solutions anywhere.",
    onTheJob:
      "You architect a lean cloud-agnostic production layout: Cloudflare CDN/WAF in front, stateless Dockerized API + Python worker on managed containers (Cloud Run / ECS), private-subnet managed Postgres + Redis, S3-compatible object storage, and hard monthly budget alerts at 50%/80%/100%. Tip: keep databases off public IPs unless strictly gated behind private VPC/cloud proxies.",
  },
  {
    id: "lu-v3-ops-aws",
    name: "AWS (Core Compute, Storage, Queues & IAM)",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    parentId: "lu-v3-ops-cloud-parent",
    levelReason:
      "AWS's vast service surface and intricate IAM permission policies require real hands-on discipline to architect securely and cost-effectively without accidental sprawl.",
    what: "Amazon Web Services is the largest global cloud provider. Rather than memorizing 200 services, high-leverage architects master the reliable 80/20 core: IAM least-privilege roles, VPC private/public subnets, S3 object storage, RDS/Aurora Postgres, ECS Fargate (containers), Lambda (event glue), SQS/SNS queues, Secrets Manager, CloudWatch, and Bedrock for private enterprise LLM access.",
    when: "Use AWS when targeting the broadest cloud ecosystem, integrating with enterprise VPCs/PrivateLink, or scaling teams needing fine-grained infrastructure primitives. Prefer ECS Fargate or App Runner over raw EC2 patching or premature EKS clusters on lean teams. Always grant scoped IAM roles instead of long-lived root/user access keys.",
    why: "AWS mastery remains the single strongest cloud credential across startups, scale-ups, and Fortune 500 enterprises. Its managed building blocks (S3 + SQS + RDS + ECS) compose effortlessly into ultra-reliable, affordable architectures. Mastering IAM + VPC basics stops costly misconfigurations and security audit failures.",
    onTheJob:
      "You migrate a single overgrown EC2 box running everything into a clean AWS ECS Fargate service behind an Application Load Balancer, with PDFs in encrypted S3, async jobs in SQS with DLQs, and private RDS Postgres—dropping ops babysitting to near zero. Tip: enable S3 Block Public Access account-wide and never embed AWS_ACCESS_KEY_ID inside containers when task IAM roles work.",
  },
  {
    id: "lu-v3-ops-gcp",
    name: "GCP (Cloud Run, BigQuery & Vertex AI)",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    parentId: "lu-v3-ops-cloud-parent",
    levelReason:
      "While Cloud Run deploys easily, wiring IAM workload identity, VPC serverless connectors, BigQuery cost controls, and Vertex AI quotas cleanly takes seasoned cloud operations judgment.",
    what: "Google Cloud Platform excels at developer-friendly container hosting, analytics, and AI infrastructure. Its core high-leverage toolkit covers Cloud Run (scale-to-zero Docker containers with automatic HTTPS and SSE streaming), Cloud SQL (managed Postgres), Cloud Storage, Pub/Sub, Secret Manager, BigQuery (serverless petabyte analytics), GKE, and Vertex AI.",
    when: "Pick GCP for Lean AI startups and teams wanting minimal-ops Docker deploys, effortless scale-to-zero staging/preview apps, world-class BigQuery analytics, or tight Gemini/Vertex AI integration. Set explicit max-instances limits on Cloud Run so sudden traffic or bugs cannot generate runaway autoscaling bills. Configure BigQuery dry-run scan guards to keep analytics cheap.",
    why: "Cloud Run gives you true zero-server-maintenance container portability—you ship a standard Dockerfile and pay literally zero while idle. BigQuery turns analytical SQL across billions of event rows into a simple serverless query. Clean project/IAM hierarchy makes separating dev, staging, and prod boundaries tidy.",
    onTheJob:
      "You deploy a Dockerized FastAPI RAG backend to Cloud Run with minimum-instances=1 for snappy cold starts, secrets mounted from Secret Manager, private Cloud SQL Postgres access, and event logs streamed cheaply into BigQuery for cost-per-customer reporting. Tip: double-check Cloud Run request timeouts (up to 60m) for long SSE streams or async batch endpoints.",
  },
  {
    id: "lu-v3-ops-azure",
    name: "Microsoft Azure [Optional]",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    optional: true,
    parentId: "lu-v3-ops-cloud-parent",
    levelReason:
      "Marked optional because lean startups rarely default to Azure unless serving Microsoft-aligned enterprises, corporate IT departments, or private Azure OpenAI compliance mandates.",
    what: "Microsoft Azure is the leading enterprise cloud for organizations deeply invested in Microsoft 365, Entra ID (Azure AD), SharePoint, and .NET stacks. Key equivalents for architects include Azure Container Apps (like Cloud Run), Azure Database for PostgreSQL, Blob Storage, Service Bus, Key Vault, AKS, and Azure OpenAI Service offering private VPC/regional enterprise model deployments with SOC2/HIPAA guarantees.",
    when: "Learn or adopt Azure when selling B2B AI products to regulated enterprises requiring private OpenAI endpoints, Entra ID SSO, or existing Microsoft spend commitments. Skip it on indie or startup builds lacking corporate Microsoft requirements. Map concepts straight across from AWS/GCP (Blob ~ S3, Key Vault ~ Secrets Manager, Entra ~ IAM/SSO).",
    why: "Enterprise procurement cycles frequently unlock 10x faster when you can deploy inside a buyer's existing Azure tenant and Entra ID boundary. Azure OpenAI solves strict data-residency and zero-training-retention checklists out of the box. Understanding its core primitives rounds out Solution Architect versatility.",
    onTheJob:
      "To close a Fortune 500 pilot, you deploy your existing Dockerized RAG API onto Azure Container Apps connected via private endpoints to Azure OpenAI and Entra ID SSO—with zero code rewrites thanks to clean provider adapters. Tip: lean heavily on Managed Identities instead of rotating connection strings in Key Vault manually.",
  },
  {
    id: "lu-v3-ops-nginx",
    name: "Reverse Proxies, Load Balancers & CDNs (Nginx / Caddy)",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    parentId: "lu-v3-ops-cloud-parent",
    levelReason:
      "Misconfigured proxy buffering, header forwarding, timeouts, and TLS policies routinely break streaming AI, cookies, and real client IP tracking in production.",
    what: "Reverse proxies (Nginx, Caddy, Cloudflare, cloud ALBs) sit right in front of your app servers to terminate HTTPS/TLS, route URL paths (/api vs /), compress assets, enforce body-size and timeout limits, forward real client IP headers, balance load across healthy replicas, and cache static assets at global CDN edges. They act as your application's hardened front door.",
    when: "Use managed cloud load balancers + Cloudflare CDN/WAF on modern cloud setups, and use Nginx or Caddy when self-hosting Docker stacks on VPS/bare-metal servers. Always disable proxy buffering specifically on SSE streaming routes so LLM tokens flow immediately without stalling. Verify X-Forwarded-For / X-Forwarded-Proto trust boundaries carefully so rate limiters cannot be spoofed.",
    why: "Offloading TLS, compression, slow-client buffering, and static files keeps Node and Python app workers focused strictly on fast business logic. Edge CDNs dramatically lower global page latency while cutting origin bandwidth bills. Solid WAF/DDoS defaults absorb noisy bot scans cheaply before they ever reach your API.",
    onTheJob:
      "Users notice AI chat responses freeze for 5 seconds then appear all at once in staging. You add proxy_buffering off and extended proxy_read_timeout headers on /api/stream inside Nginx and restore crisp real-time token streaming immediately. Tip: for self-hosted apps, Caddy automates Let's Encrypt HTTPS certificates in three lines of config.",
  },
  {
    id: "lu-v3-ops-cicd-parent",
    name: "CI/CD Pipelines, IaC & Progressive Delivery",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Junior",
    levelReason:
      "Automated checks on every pull request are foundational hygiene juniors rely on daily; Infrastructure as Code and progressive rollout architecture grow into senior ownership.",
    what: "Delivery engineering automates the path from Git commit to safe production release: CI (lint, typecheck, unit/integration tests, security scan, container build), CD (automated staging + prod deploys), Infrastructure as Code (Terraform/OpenTofu declarative cloud blueprints), and Progressive Delivery (feature flags, canary traffic splits, blue/green swaps). The goal is boring, frequent, low-risk releases.",
    when: "Wire CI checks (lint, tsc, tests, Docker build) on day one of every repo—before the first manual bug slips out. Add Terraform once staging + prod cloud resources grow past a handful of clicks, and add feature flags before launching high-risk features or new LLM model swaps. Never deploy straight from a developer laptop by hand in team production environments.",
    why: "Small, automated deploys shrink bug blast radius and let teams recover in minutes instead of sweating Friday night rollbacks. Declarative IaC turns fragile click-ops snow-flakes into reviewable Git history that rebuilds environments reliably after disasters. Fast CI multiplies Lean AI speed because automated gates catch broken edits immediately.",
    onTheJob:
      "Every pull request automatically triggers parallel lint, strict TypeScript, Pytest, security audit, and preview-deploy checks in under four minutes—giving engineers full confidence to merge and ship ten times a day. Tip: keep CI fast with lockfile/Docker layer caching; developers start skipping slow 20-minute pipelines.",
  },
  {
    id: "lu-v3-ops-gha",
    name: "GitHub Actions (Automated CI/CD)",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Junior",
    parentId: "lu-v3-ops-cicd-parent",
    levelReason:
      "GitHub Actions workflows sit right beside your repo code in readable YAML—making them the easiest and most practical CI/CD system for juniors to maintain.",
    what: "GitHub Actions automates test, build, security, eval, and deploy jobs triggered by pushes, pull requests, schedules, or manual dispatches. Modern production workflows use OIDC keyless cloud authentication (no static AWS/GCP secret keys!), parallel job matrices, dependency/Docker caching, environment approval gates, and least-privilege permissions blocks.",
    when: "Use GitHub Actions as the default CI/CD engine for any repository hosted on GitHub. Pin third-party actions carefully and grant minimal permissions (contents: read) by default to protect your supply chain. Run lightweight checks on every PR and heavier E2E/AI eval suites nightly or before release tags so feedback stays crisp.",
    why: "Living directly inside GitHub eliminates separate Jenkins/CircleCI maintenance servers and links green/red checks directly to PR merge protection rules. Keyless OIDC deploys remove risky long-lived cloud keys from repo secrets. Fast reusable workflow templates keep every new microservice consistent.",
    onTheJob:
      "You create a single clean workflow running pnpm typecheck/lint/test, uv Pytest, Trivy container vulnerability scan, and keyless OIDC deploy to Cloud Run on main merges—automatically posting preview URLs directly onto each pull request. Tip: add concurrency groups to cancel outdated CI runs whenever someone pushes a quick follow-up commit.",
  },
  {
    id: "lu-v3-ops-terraform",
    name: "Terraform / OpenTofu (Infrastructure as Code)",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    parentId: "lu-v3-ops-cicd-parent",
    levelReason:
      "Managing remote state locks, drift detection, blast-radius isolation, and reusable cloud modules requires disciplined senior operations rigor—one careless apply can destroy live resources.",
    what: "Terraform (and its open-source fork OpenTofu) declares cloud infrastructure—VPCs, Postgres instances, S3 buckets, IAM roles, queues, alerts—in version-controlled HCL code. By storing state remotely with locking and running 'plan' previews inside pull requests, teams review exact infrastructure additions/deletions before applying changes consistently across dev, staging, and production.",
    when: "Adopt Terraform/OpenTofu once you manage more than one environment (staging + prod) or need auditable, repeatable cloud provisioning for SOC2/enterprise customers. Separate stateful foundational layers (DBs, VPC, KMS) from fast-changing app deploys to minimize blast radius. Avoid writing giant unmaintainable custom modules before repeating a pattern twice.",
    why: "Prevents the classic 'staging works, prod explodes because someone toggled a console checkbox six months ago' drift nightmare. Lets teams spin up clean customer-isolated enterprise tenants or disaster-recovery regions reliably in minutes. Gives full Git audit trail showing who changed every firewall rule or IAM policy and why.",
    onTheJob:
      "You put your AWS RDS, S3 buckets, SQS queues, IAM roles, and billing alarms under Terraform with remote S3 state locking and automatic 'terraform plan' comments on PRs—turning cloud edits into calm peer-reviewed changes. Tip: always enable deletion_protection = true on production databases and S3 versioning on state buckets.",
  },
  {
    id: "lu-v3-ops-obs-parent",
    name: "Observability, Telemetry & Incident Diagnostics",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    levelReason:
      "Instrumenting systems so you diagnose unknown-unknown failures in minutes—rather than grepping giant raw text files while users churn—is a defining senior capability.",
    what: "Observability rests on three connected pillars: structured JSON Logs (searchable contextual events), Metrics (numeric trends over time like error rate, p95 latency, queue depth, CPU, token spend), and Distributed Traces (end-to-end timelines following one request across browser -> API -> AI worker -> DB). Paired with crash tracking (Sentry) and OpenTelemetry, it makes production transparent.",
    when: "Install crash tracking (Sentry) and structured JSON request logging on day one of launch; add OpenTelemetry traces and Prometheus/Grafana dashboards as soon as async workers, external AI APIs, or multiple services connect. Alert strictly on user-facing pain (SLO burn rates, high error rates, backed-up queues)—never spam Slack with noisy CPU blips nobody acts on.",
    why: "Slashes incident detection and resolution time from panicked hours to calm minutes. Gives exact data to optimize the right bottleneck (for example discovering 80% of latency lives inside a slow embedding call, not Postgres). Tracks real unit economics like cost per active customer or LLM latency per endpoint.",
    onTheJob:
      "When a customer reports a 7-second lag saving documents, you paste their request trace ID into Grafana Tempo/Langfuse and pinpoint immediately that one uncached third-party enrichment call retried twice before timing out—fixing it in one small PR. Tip: attach user_id (hashed/ID only, zero PII), tenant_id, and trace_id to every structured log line.",
  },
  {
    id: "lu-v3-ops-otel-prom-sentry",
    name: "Sentry, OpenTelemetry & Prometheus / Grafana",
    domain: "DevOps, Cloud & Infrastructure",
    tier: "Senior",
    parentId: "lu-v3-ops-obs-parent",
    levelReason:
      "While plugging in Sentry is straightforward for juniors, propagating OpenTelemetry context cleanly across async queues and designing low-noise Grafana dashboards takes senior engineering maturity.",
    what: "Sentry captures frontend and backend exceptions immediately with exact source-mapped stack traces, breadcrumbs, and release tags. OpenTelemetry (OTel) is the vendor-neutral standard SDK for exporting logs, metrics, and distributed traces anywhere. Prometheus scrapes and stores time-series metrics (RED: Rate, Errors, Duration) while Grafana visualizes live dashboards and routes actionable alerts.",
    when: "Ship Sentry on every production web app on day one (generous free tier, 10-minute setup). Add OpenTelemetry SDKs early so you can switch backends (Grafana Cloud, Datadog, Honeycomb, Langfuse) cleanly without rewriting instrumentation. Build compact Grafana dashboards tracking API latency/errors, Postgres connections, queue depth, and LLM cost/TTFT.",
    why: "Sentry notifies Slack the moment a new release triggers crashes affecting even 3 users—before support tickets arrive. Vendor-neutral OTel protects teams from punitive observability renewal spikes by keeping switching costs tiny. Visual RED/USE dashboards surface slow memory leaks and queue backlogs days before outages.",
    onTheJob:
      "You wire Sentry release tracking on the React + Node apps and export OTel traces across Express -> FastAPI -> Postgres into Grafana Cloud, immediately catching a sneaky background retry loop that burned 40% of daily worker capacity. Tip: follow one golden rule for alerts—every alert that wakes someone up must be actionable and link straight to a runbook.",
  },

  // ==========================================================================
  // 8. Software Quality, Testing & Security (12)
  // ==========================================================================
  {
    id: "lu-v3-sec-test-parent",
    name: "Automated Testing Strategy & Quality Gates",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    levelReason:
      "Writing focused unit, integration, and browser tests gives juniors immediate confidence to change code safely—and forms the bedrock that makes Lean AI-assisted coding safe at speed.",
    what: "Pragmatic testing follows the Testing Trophy/Pyramid: fast unit tests for pure business rules, thorough integration tests hitting real ephemeral databases and API contracts, and a lean handful of Playwright E2E browser tests guarding revenue-critical flows (signup, login, core workflow, checkout). Goal: maximize confidence per minute of CI runtime rather than chasing vanity 100% line coverage.",
    when: "Write unit tests immediately for tricky math, permissions, parsers, date logic, and state reducers; write integration tests for API auth, DB queries, and webhooks; keep E2E tests strictly focused on the 5–10 journeys that would break the business. Always add a focused regression test whenever fixing a real customer bug.",
    why: "Strong automated tests turn scary refactors, framework upgrades, and AI-generated PRs into calm, verifiable merges. They protect Lean teams from hiring giant manual QA departments while letting deploys happen multiple times daily. Fast local suites shrink debugging loops dramatically.",
    onTheJob:
      "Instead of writing 50 fragile mocked UI tests, you cover billing math with fast Vitest unit tests, tenant authorization with real Postgres integration tests, and login-to-export with 6 rock-solid Playwright flows—keeping total CI under 3.5 minutes with zero flaky failures. Tip: test observable user/API behavior, not private internal helper calls.",
  },
  {
    id: "lu-v3-sec-vitest",
    name: "TypeScript Testing (Vitest / Jest)",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    parentId: "lu-v3-sec-test-parent",
    levelReason:
      "Vitest and Jest are everyday tools for verifying TypeScript helpers, API validators, and React components right inside the developer's editor.",
    what: "Vitest (Vite-native, blazing fast) and Jest are the leading JavaScript/TypeScript test runners supporting ESM, TypeScript out of the box, snapshot/assertion APIs, mocking/fake timers, and React Testing Library integration. Using realistic user-event assertions keeps UI tests resilient to markup tweaks.",
    when: "Use Vitest for all new Vite/React/Node/TS projects (and Jest in established NestJS/legacy repos). Focus tests on pure business calculations, Zod validators, error paths, edge cases (empty arrays, nulls, DST dates, rounding), and key interactive components. Avoid over-mocking your own database or core logic to the point that tests pass while production fails.",
    why: "Watch mode runs affected tests in milliseconds on every file save, catching off-by-one bugs before you even switch windows. Clean regression tests preserve tricky business edge cases as living documentation forever. Vitest's native TypeScript speed keeps Lean CI snappy.",
    onTheJob:
      "You write a suite of focused Vitest tests covering cycle detection, manual sort ordering, and multi-timezone billing proration—catching two subtle DST boundary bugs before shipping. Tip: lean on fake timers whenever testing debounce, retry backoff, or session-expiry behavior so tests stay instant and deterministic.",
  },
  {
    id: "lu-v3-sec-pytest",
    name: "Python Testing (Pytest & Async Fixtures)",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    parentId: "lu-v3-sec-test-parent",
    levelReason:
      "Every Python backend and AI engineer writes Pytest suites to test FastAPI endpoints, document parsers, tool schemas, and RAG helpers reliably without burning real LLM API money.",
    what: "Pytest is Python's beloved testing framework featuring clean plain assert statements, composable fixtures (setup/teardown DB sessions, fake clients, sample PDFs), parametrization for testing many inputs cleanly, async support (pytest-asyncio), and FastAPI TestClient/httpx integration. Separating fast mocked unit tests from real-API AI eval runs keeps pipelines cheap and trustworthy.",
    when: "Use Pytest across all FastAPI services, Celery workers, ingestion pipelines, and data transforms. Stub external LLM/Stripe HTTP calls cleanly with fixtures during CI so tests stay fast, deterministic, and $0—and reserve real LLM calls for explicit eval runs. Use parametrize to verify edge inputs cleanly in one compact test.",
    why: "Fixtures keep setup DRY and readable while isolating every test cleanly against rolled-back DB transactions. Fast deterministic Python tests prevent broken prompt templates, schema mismatches, or bad chunking rules from hitting production silently. Seamless CI integration guards refactors effortlessly.",
    onTheJob:
      "You test a FastAPI document-upload endpoint with Pytest using a transactional Postgres test fixture and a stubbed embedding client, verifying tenant isolation, malformed PDF rejection, and exact chunk counts in under 2 seconds. Tip: mark slow or paid tests with @pytest.mark.integration so developers run fast unit suites constantly.",
  },
  {
    id: "lu-v3-sec-playwright",
    name: "End-to-End Browser Testing (Playwright)",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    parentId: "lu-v3-sec-test-parent",
    levelReason:
      "Playwright lets engineers verify complete real-user flows across browser, API, and database automatically—eliminating tedious manual click-through checklists before every deploy.",
    what: "Playwright automates real Chromium, Firefox, and WebKit browsers using auto-waiting resilient locators (getByRole, getByLabel) that eliminate classic Selenium sleep-flakiness. It captures crisp trace viewers, screenshots, and video diffs on failures so debugging broken CI runs takes seconds. It also supports API request seeding and mobile viewport emulation natively.",
    when: "Use Playwright strictly for your highest-value user journeys—auth login, onboarding, creating/editing core objects, search, billing checkout, and streaming AI chat smoke checks—plus critical regression flows. Seed test state directly via API/DB helpers rather than clicking through setup forms repeatedly. Keep total E2E runtime crisp and parallelized.",
    why: "Unit tests alone cannot prove that CORS headers, auth cookies, CSS layouts, buttons, and API contracts actually cooperate in a real browser. Rich trace replay lets you step through failing DOM snapshots like a DVR. One reliable smoke suite lets lean teams deploy Friday confidence without manual QA bottlenecks.",
    onTheJob:
      "You add 7 parallel Playwright tests verifying signup, multi-tenant data separation, drag-and-drop reordering, and AI streaming response rendering against a fresh seeded preview app on every release PR. Tip: always select elements by accessible role/label—never brittle CSS classes like .div-wrapper-3.",
  },
  {
    id: "lu-v3-sec-iam-parent",
    name: "Identity, Authentication & Authorization",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    levelReason:
      "Every multi-user product protects accounts and customer data from day one—getting sessions, password hashing, and server-side ownership checks wrong is the fastest way to suffer a serious breach.",
    what: "Authentication (AuthN) proves WHO is making a request via passwords, passkeys, session cookies, JWTs, or OAuth/OIDC SSO. Authorization (AuthZ) strictly enforces WHAT that identity is permitted to read or mutate (RBAC roles, ABAC attributes, tenant scoping, ReBAC relationship graphs). Security rule zero: ALWAYS enforce both on the backend—never rely on hidden frontend buttons.",
    when: "Design auth and tenant boundaries on day one of every application, and strongly prefer proven managed auth providers (Clerk, Auth0, Supabase Auth, Firebase Auth, Entra ID) over rolling custom crypto unless regulatory rules demand it. Re-audit every new endpoint, webhook, file download URL, and RAG retrieval query for tenant/object ownership checks.",
    why: "Broken Object Level Authorization (BOLA/IDOR) is the #1 real-world API vulnerability—allowing a malicious user to view someone else's invoices simply by changing an ID in the URL. Clean centralized auth middleware stops entire classes of breach bugs automatically. Enterprise buyers also demand SSO/RBAC clarity before signing contracts.",
    onTheJob:
      "During a security check on a document Q&A endpoint, you ensure every single SQL row, signed S3 download URL, and pgvector similarity query filters strictly by the authenticated user's verified workspace_id—blocking cross-tenant leakage even if a user guesses another document UUID. Tip: follow 'default deny'—every new route requires explicit auth unless deliberately tagged public.",
  },
  {
    id: "lu-v3-sec-sessions-jwt",
    name: "Sessions, JWTs & Password Security",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    parentId: "lu-v3-sec-iam-parent",
    levelReason:
      "Handling login tokens, cookies, and password hashes safely is non-negotiable baseline knowledge for every full-stack and backend engineer.",
    what: "Server-side sessions store an opaque random ID in an HttpOnly, Secure, SameSite cookie pointing to revocable session state in Postgres or Redis. JWTs are signed self-contained tokens carrying short-lived claims (user ID, org ID, exp) verified cryptographically without a DB lookup—best paired with short lifetimes (5–15 min) and rotating refresh tokens. Passwords must ALWAYS use slow adaptive hashes (Argon2id or bcrypt)—never MD5/SHA256.",
    when: "Default to HttpOnly opaque sessions for traditional web apps where instant logout/revocation is simple and safe. Use short-lived JWTs + rotating refresh tokens when serving stateless microservices, mobile apps, or cross-service API gateways. NEVER store sensitive session tokens or refresh keys inside browser localStorage where XSS scripts can steal them.",
    why: "Understanding cookie flags (HttpOnly, Secure, SameSite) stops session hijacking and CSRF attacks automatically. Instant session revocation locks out stolen laptops or departed employees in seconds. Adaptive Argon2id hashing protects user passwords even if a database dump were ever exposed.",
    onTheJob:
      "You audit a web app storing long-lived 30-day JWTs in localStorage and migrate it to HttpOnly Secure SameSite=Lax session cookies backed by Redis with automatic sliding expiry and one-click 'Log out all devices'. Tip: never trust unverified JWT payloads—always verify signature, issuer, audience, and expiration explicitly.",
  },
  {
    id: "lu-v3-sec-oauth",
    name: "OAuth 2.0, OIDC & Enterprise SSO",
    domain: "Software Quality, Testing & Security",
    tier: "Senior",
    parentId: "lu-v3-sec-iam-parent",
    levelReason:
      "OAuth flows contain subtle security traps—open redirects, CSRF state spoofing, token refresh races, and overly broad scopes—that demand seasoned backend care.",
    what: "OAuth 2.0 grants scoped delegated access to third-party APIs (like Google Drive, GitHub, Slack, or Gmail) without sharing passwords, while OpenID Connect (OIDC) layers standardized user identity login and Enterprise SSO (Okta, Entra ID, Google Workspace) right on top. Modern secure flows ALWAYS use Authorization Code + PKCE, exact registered redirect URIs, and browser-bound CSRF state tokens.",
    when: "Use OIDC for 'Sign in with Google/Microsoft/Okta' and OAuth 2.0 when your product or AI agent connects to a user's external workspace apps. Always request the narrowest scopes possible (read-only if you only need indexing!), encrypt stored refresh tokens at rest with KMS, and handle token expiry gracefully inside background workers. Never invent custom redirect-based auth shortcuts.",
    why: "Clean OAuth lets enterprise users sign in securely with company MFA and instant offboarding when someone leaves the company. Scoped tokens protect your product's reputation if a single connector token were ever compromised. PKCE + state checks stop interception and account-linking CSRF attacks cold.",
    onTheJob:
      "You build a Google Drive connector for an enterprise RAG app using OAuth 2.0 Code + PKCE, read-only drive.readonly scope, CSRF state verification in cookies, encrypted refresh tokens in DB, and clean disconnect/revoke buttons. Tip: in iframe or multi-origin preview environments, double-check SameSite=None + Secure cookie rules and exact redirect URI allowlists.",
  },
  {
    id: "lu-v3-sec-rbac",
    name: "Authorization Models (RBAC, ABAC & ReBAC)",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    parentId: "lu-v3-sec-iam-parent",
    levelReason:
      "Multi-user workspaces need Owner/Admin/Member/Viewer permissions early—and scaling those rules cleanly without scattering fragile if-statements across controllers prevents costly leaks.",
    what: "RBAC assigns clear roles (Owner, Admin, Member, Viewer) mapped to explicit permissions; ABAC evaluates context attributes (department, plan tier, IP, region); and ReBAC checks relationship graphs (who owns which shared folder or team doc, Google Zanzibar style). Centralizing checks inside one clean policy helper (or engines like OPA/Cedar/Postgres RLS) keeps rules consistent across APIs, UI, and AI retrieval.",
    when: "Start Lean with simple workspace-scoped RBAC (Owner/Admin/Member/Viewer) enforced centrally on every backend route. Layer lightweight ABAC or ReBAC/RLS only once real customer sharing needs (per-folder guests, enterprise document ACLs) exceed simple roles. Never trust a role field passed inside a client request body or URL parameter.",
    why: "Scattered copy-pasted 'if user.role === ...' checks inevitably miss one delete endpoint or export job—creating silent privilege escalation bugs. Centralized policy checks make enterprise security audits fast and provably accurate. In RAG apps, applying exact document ACLs at retrieval time stops interns from asking the AI about executive salaries.",
    onTheJob:
      "You replace scattered role checks with a single typed authorize(user, action, resource) policy module tested across every role matrix (Owner/Admin/Member/Viewer/Other-Tenant) in Vitest—guaranteeing zero unauthorized access paths. Tip: remember UI button hiding is purely UX polish; real security always lives on the backend.",
  },
  {
    id: "lu-v3-sec-app-parent",
    name: "Application Security, Privacy & Compliance",
    domain: "Software Quality, Testing & Security",
    tier: "Senior",
    levelReason:
      "While juniors learn core OWASP coding defaults, designing secrets architecture, rate limits, PII scrubbing pipelines, threat models, and SOC2/GDPR compliance controls requires senior and leader breadth.",
    what: "Defense-in-depth combines everyday secure coding (OWASP Top 10), encrypted secrets/KMS management, supply-chain dependency scanning, abusive-traffic rate limiting, personal-data privacy minimization (GDPR/PII scrubbing), and structured threat modeling. Rather than treating security as a final pre-launch blocker, Lean AI engineers bake lightweight safe defaults directly into every design and pull request.",
    when: "Apply OWASP + secrets hygiene on every single project from commit one; add Redis rate limits, payload caps, and audit logs before opening public access; add PII scrubbing and formal threat modeling before sending sensitive customer text to external LLMs or signing enterprise security questionnaires. Never commit secrets, disable TLS, or silence critical CVEs without documented review.",
    why: "Preventing a single data leak, SSRF exploit, or leaked OpenAI key saves exponentially more money and brand trust than any rushed feature launch. Early clean security hygiene unlocks enterprise deals months faster during vendor security reviews. Lean guardrails protect runaway AI cloud bills from bots and malicious scripts automatically.",
    onTheJob:
      "Before launching a public AI endpoint, you add strict Zod validation, per-user Redis rate limits, max prompt-length caps, SSRF URL allowlists on link scrapers, secrets in Secret Manager, and PII redaction before telemetry logging—passing an enterprise customer's security questionnaire on the first pass. Tip: use a 15-minute STRIDE sanity check on every risky RFC.",
  },
  {
    id: "lu-v3-sec-owasp",
    name: "OWASP Top 10 & Secure Coding Defaults",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    parentId: "lu-v3-sec-app-parent",
    levelReason:
      "Knowing the most common web flaws—injection, XSS, CSRF, SSRF, broken access—is essential defensive craft expected from every developer writing web or API code.",
    what: "OWASP Top 10 catalogs the most common real-world web vulnerabilities: Broken Access Control (IDOR), Cryptographic Failures, SQL/Command Injection, Cross-Site Scripting (XSS), Security Misconfiguration, Vulnerable Dependencies, Auth Failures, SSRF (tricking your server into fetching internal cloud metadata URLs), and unsafe deserialization. Safe frameworks neutralize many by default—as long as engineers do not bypass them casually.",
    when: "Stay alert whenever building raw SQL strings, shell commands, dangerouslySetInnerHTML/rich-text rendering, URL fetchers/webhooks (SSRF!), file uploads, or multi-tenant CRUD routes. Use parameterized queries, strict HTML sanitizers (DOMPurify), safe framework escaping, and explicit URL scheme/private-IP blocking on user-supplied links. Run npm audit / pip-audit / Dependabot continuously.",
    why: "Automated bots scan public web apps continuously for classic OWASP flaws within hours of DNS going live. Turning secure patterns into muscle memory takes almost zero extra coding time while eliminating 90% of common breach vectors. Safe defaults also speed up every future code review and penetration test.",
    onTheJob:
      "When adding an AI 'Summarize this URL' feature, you block file://, localhost, and private RFC1918 / 169.254.169.254 cloud metadata IP ranges (preventing SSRF), cap download size/timeout, and sanitize extracted HTML strictly before rendering snippets. Tip: treat EVERY user input, URL, file upload, and LLM output rendered as HTML as untrusted.",
  },
  {
    id: "lu-v3-sec-secrets-rate",
    name: "Secrets Management, KMS & Rate Limiting",
    domain: "Software Quality, Testing & Security",
    tier: "Junior",
    parentId: "lu-v3-sec-app-parent",
    levelReason:
      "Managing API keys cleanly outside Git and protecting expensive endpoints from abuse are vital day-one habits for anyone deploying apps connected to paid cloud or AI APIs.",
    what: "Secrets management keeps database passwords, OAuth secrets, and LLM API keys strictly out of source control using local gitignored .env files (with clean .env.example templates) and encrypted cloud vaults (AWS Secrets Manager, GCP Secret Manager, Doppler) with regular rotation. Rate limiting caps request frequency per user, tenant, or IP (token-bucket/sliding-window in Redis) alongside strict timeouts and max body sizes.",
    when: "Enforce secret hygiene on day one using secret-scanning pre-commit hooks or GitHub push protection. Add layered rate limits on login/signup (brute-force protection), webhooks, file uploads, and EVERY paid LLM endpoint before sharing a public URL. Envelope-encrypt sensitive customer credentials (like stored third-party OAuth tokens) at rest via KMS.",
    why: "Committed API keys are scraped from public GitHub repos by automated bots within seconds—leading to five-figure surprise bills or breaches overnight. Tight rate limits and hard per-tenant AI budgets keep one buggy client script or attacker from taking down your app or draining your runway. Key rotation lets you recover cleanly if a secret ever leaks.",
    onTheJob:
      "You wire GitHub secret scanning, move all prod keys into Secret Manager, expose zero secrets via client VITE_ vars, and add Redis token-bucket limits (30 req/min/user + daily token cap) across every /api/ai/* route. Tip: if a secret ever touches Git—even briefly before reverting—rotate it immediately and assume it is compromised.",
  },
  {
    id: "lu-v3-sec-privacy-threat",
    name: "Data Privacy, PII Scrubbing & Threat Modeling",
    domain: "Software Quality, Testing & Security",
    tier: "Leader",
    parentId: "lu-v3-sec-app-parent",
    levelReason:
      "Balancing product velocity with GDPR/SOC2 compliance, zero-retention AI vendor contracts, audit trails, and architectural threat modeling is core technical leadership responsibility.",
    what: "Data privacy engineering minimizes sensitive personal data (PII) collected, logged, or transmitted to third-party AI vendors—using data retention schedules, self-serve deletion cascades, immutable audit logs, and automated PII redaction. Threat modeling (such as lightweight STRIDE workshops) systematically maps trust boundaries, abuse cases, and blast-radius controls before shipping high-impact systems or autonomous AI agents.",
    when: "Run a concise threat model before launching new B2B integrations, payment flows, multi-tenant stores, or AI agents holding write permissions. Scrub emails, tokens, phone numbers, and health/financial strings from debug logs, Sentry traces, and LLM prompts wherever unnecessary. Verify vendor DPAs and zero-data-retention (ZDR) training flags before piping customer records to any AI API.",
    why: "Strong privacy engineering builds lasting customer trust and unlocks regulated enterprise revenue (finance, healthcare, legal, EU markets) that shuts out sloppy competitors. Designing data deletion and audit logs cleanly up front is 10x cheaper than retrofitting them during a frantic SOC2 audit. Threat modeling exposes sneaky AI abuse paths before hackers do.",
    onTheJob:
      "Before rolling out an enterprise AI support agent, you lead a 45-minute STRIDE review uncovering prompt-injection exfiltration and over-scoped CRM write tokens. You lock down read-only default tools, add human approvals for writes, enable zero-retention LLM endpoints, and wire tenant export/deletion jobs. Tip: never log raw user prompts or DB rows into standard stdout debug logs by default.",
  },
];
