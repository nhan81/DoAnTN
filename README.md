# CodeArena --- LeetCode-like Online Judge Platform

> Product and engineering blueprint for an online coding practice
> platform inspired by the public workflows of LeetCode. This is an
> independent implementation, not an attempt to reproduce LeetCode's
> proprietary internals.

## 1. Product vision

CodeArena helps developers practice data structures and algorithms,
submit solutions to programming problems, understand evaluation results,
and track improvement over time.

The product is more than a code editor. Its core value loop is:

1.  Discover a problem.
2.  Understand its statement, examples, constraints, and topics.
3.  Write code in a supported language.
4.  Run against sample/custom input for quick feedback.
5.  Submit to the authoritative judge using public and hidden test
    cases.
6.  Inspect verdict, execution time, memory, and historical submissions.
7.  Compare performance with comparable submissions.
8.  Save progress and continue learning.

LeetCode's public help material describes a similar problem workflow:
problem content, sample/custom test cases, Run Code, Submit, and
submission history. Its product also exposes problem discovery,
learning/explore content, contests, and discussion. See [LeetCode
QuickStart](https://support.leetcode.com/hc/en-us/articles/360012067053-LeetCode-QuickStart-Guide)
and [Start your Coding
Practice](https://support.leetcode.com/hc/en-us/articles/360012016874-Start-your-Coding-Practice).

## 2. Product scope

### 2.1 MVP (build this first)

-   Authentication: register, login, logout, refresh token.
-   Problem catalogue: search, filter by difficulty/topic/status,
    pagination.
-   Problem detail: statement, examples, constraints, code editor,
    language selector.
-   Run Code: execute against sample or user-provided custom test cases.
-   Submit: enqueue authoritative evaluation against hidden tests.
-   Submission result: verdict, passed test count, runtime, memory,
    error output where safe.
-   Submission history: per problem and per user.
-   User profile: solved counts, acceptance rate, recent activity.
-   Runtime and memory comparison: percentile among comparable accepted
    submissions.
-   Admin problem management: create/edit problems, language templates,
    limits, test cases.
-   Basic operational dashboard for judge jobs.

### 2.2 Later releases

-   Editorials and community solutions.
-   Discussion, comments, votes, bookmarks and personal problem lists.
-   Daily challenge and streak.
-   Study plans and progress by topic.
-   Contests, timers, ranking and rating.
-   Organization assessments.
-   Recommendations based on weak topics.

### 2.3 Explicitly out of MVP

-   Real-time collaborative editor.
-   AI-generated solutions or AI tutor.
-   Microservices for every domain.
-   Social feed and complex gamification.
-   Publicly exposing hidden test input/output.
-   Running untrusted code inside the NestJS API process.

### 2.4 VIP membership and company interviews

The current MyLeetCode implementation also includes a monthly VIP plan
(30,000 VND per month, paid and renewed manually through VNPAY) and
company interview collections. Admins can manage companies and associate
one or more companies with each problem, and mark problems as VIP.

VIP access is enforced by the API for problem details, Run Code,
submissions, discussions, and community solutions. The public catalog
may show a VIP badge, but does not return the premium statement, examples,
starter code, or image key. A VNPAY browser return never grants access;
the signed server-to-server IPN callback is verified and processed
idempotently before membership is activated.

Configure sandbox values only in `backend/.env` (see
`backend/.env.example`). Set `VNPAY_RETURN_URL` to the frontend origin,
and configure the VNPAY merchant IPN URL as
`https://<public-api-host>/api/payments/vnpay/ipn`. VNPAY cannot reach a
localhost callback, so local sandbox tests need a public HTTPS tunnel.
Never commit merchant credentials or hash secrets.

## 3. Roles and permissions

  -----------------------------------------------------------------------
  Role                                Main permissions
  ----------------------------------- -----------------------------------
  Guest                               Browse public problem list and
                                      interview metadata; VIP statements
                                      require active membership

  User                                Run, submit, view own submissions,
                                      bookmark, view own
                                      profile/statistics; view VIP
                                      statements while membership is active

  Admin                               Manage users, problems, tags,
                                      companies, VIP designation, language
                                      runtimes, test cases and judge
                                      configuration

  Content editor (optional)           Create/edit problem content without
                                      operational admin privileges

  Judge worker (service identity)     Consume judge jobs and write
                                      execution results; no interactive
                                      login
  -----------------------------------------------------------------------

Authorization must be enforced on the backend. Hiding a button in the
frontend is not access control.

## 4. Core business domains

1.  **Identity & Access** --- account, session, roles, access tokens.
2.  **Problem Catalog** --- problem, difficulty, tags, constraints,
    examples, starter templates.
3.  **Code Workspace** --- language selection, editor preferences,
    draft/autosave.
4.  **Execution & Judging** --- run request, submission, queue, worker,
    sandbox, verdict.
5.  **Submission History** --- source snapshot, status transitions,
    test-case outcomes, metrics.
6.  **Performance Analytics** --- runtime/memory distributions and
    percentiles.
7.  **Learning Progress** --- solved status, bookmarks, activity and
    topic progress.
8.  **Content Administration** --- problem lifecycle, test-case
    validation and publishing.

## 5. Key user journeys

### 5.1 Solve a problem

`Problems list → Problem detail → Select language → Write code → Run Code → inspect sample result → Submit → Queued/Judging → final verdict → performance analysis → submission history`

Run Code and Submit are deliberately different operations:

-   **Run Code** is a fast feedback loop using sample and/or custom
    input. It is not proof that the solution passes hidden tests.
-   **Submit** creates an immutable submission record and runs the
    solution against the problem's authoritative test suite, including
    hidden tests.

### 5.2 Successful submission

When all required judge cases pass:

-   Verdict becomes `ACCEPTED`.
-   The result shows passed/total test cases.
-   Show measured runtime and peak memory.
-   Show runtime percentile and memory percentile for the same problem
    and language/runtime version, with sample size and measurement
    window.
-   Update the user's solved status and progress exactly once.
-   Add the submission to history.
-   Update aggregate statistics asynchronously or transactionally
    through an idempotent event handler.

Example result (illustrative, not a promised benchmark):

  Metric                               Example
  -------------------- -----------------------
  Verdict                             Accepted
  Test cases                           82 / 82
  Runtime                                42 ms
  Runtime percentile           Faster than 76%
  Peak memory                          18.4 MB
  Memory percentile      Lower memory than 61%

### 5.3 Failed submission

The result panel must distinguish at least:

-   `WRONG_ANSWER`
-   `TIME_LIMIT_EXCEEDED`
-   `MEMORY_LIMIT_EXCEEDED`
-   `RUNTIME_ERROR`
-   `COMPILE_ERROR`
-   `OUTPUT_LIMIT_EXCEEDED`
-   `PRESENTATION_ERROR` (optional, depending on judge rules)
-   `INTERNAL_ERROR`
-   `QUEUED`, `COMPILING`, `RUNNING`, `JUDGING`

Show the first failing test index and a safe diagnostic where policy
permits. Never return hidden test input/output or internal filesystem
paths.

### 5.4 Admin creates a problem

`Admin → Problems → Create/Edit → Add statement/examples/constraints → configure supported languages and limits → upload test cases → validate test suite → preview → publish`

A problem cannot be published unless required fields and test-case
validation pass.

## 6. Pages and navigation

  ------------------------------------------------------------------------
  Route                   Page                    Purpose
  ----------------------- ----------------------- ------------------------
  `/`                     Landing                 Product overview and
                                                  entry points

  `/auth/login`           Login                   Authenticate

  `/auth/register`        Register                Create account

  `/problems`             Problem catalogue       Search/filter/paginate
                                                  problems

  `/problems/:slug`       Problem workspace       Statement, editor,
                                                  run/submit, result

  `/submissions`          My submissions          All user's submissions

  `/submissions/:id`      Submission detail       Source snapshot,
                                                  verdict, metrics, cases

  `/profile/:username`    Public profile          Solved statistics and
                                                  activity

  `/progress`             Progress dashboard      Topic and difficulty
                                                  progress

  `/favorites`            Saved problems          Bookmarked problems

  `/discuss/:problemId`   Discussion (later)      Community posts

  `/contests`             Contest list (later)    Browse contests

  `/contests/:slug`       Contest workspace       Timed problem solving
                          (later)                 

  `/admin/problems`       Admin problem list      Manage problem content

  `/admin/problems/new`   Problem editor          Create a problem

  `/admin/problems/:id`   Problem editor          Update and publish

  `/admin/judge`          Judge operations        Queue, worker health and
                                                  failures
  ------------------------------------------------------------------------

## 7. Recommended architecture

Start with a **modular monolith for the product API** plus a separately
deployed, isolated **Judge Worker**. This keeps domain boundaries clear
without paying the operational cost of many microservices too early.

``` text
Browser (Next.js / React)
  ├── Problem catalogue
  ├── Problem workspace (Monaco Editor)
  └── Profile / progress / admin
          │ HTTPS REST + SSE (or WebSocket)
          ▼
NestJS API (modular monolith)
  ├── AuthModule
  ├── UsersModule
  ├── ProblemsModule
  ├── TagsModule
  ├── SubmissionsModule
  ├── JudgeJobsModule
  ├── AnalyticsModule
  ├── ProgressModule
  └── AdminModule
       │
       ├── PostgreSQL (source of truth)
       ├── Redis + BullMQ (job queue/cache/rate limits)
       └── Object storage (large test data/artifacts, optional)
                 │
                 ▼
          Judge Worker fleet
                 │
          Isolated execution sandbox
          (one ephemeral container per run)
                 │
          compile → execute → compare → metrics
                 │
                 ▼
          Persist result → notify API/client
```

### Why this split matters

-   NestJS handles authentication, validation, persistence,
    orchestration and query APIs.
-   Judge workers handle compilation and execution of untrusted source
    code.
-   The queue absorbs bursts and lets workers scale independently.
-   PostgreSQL stores durable business records.
-   Redis/BullMQ coordinates asynchronous work; it is not the source of
    truth for submissions.
-   The sandbox is a security boundary, not merely a performance
    optimization.

## 8. Suggested technology stack

  -----------------------------------------------------------------------
  Layer                   Suggested technology    Responsibility
  ----------------------- ----------------------- -----------------------
  Frontend                Next.js + React +       Pages, routing,
                          TypeScript              server/client UI

  UI                      Tailwind CSS +          Layout and reusable
                          component library       controls

  Code editor             Monaco Editor           Syntax highlighting,
                                                  completion, editor
                                                  actions

  API                     NestJS + TypeScript     REST API, auth, domain
                                                  use cases

  Validation              class-validator /       DTO validation
                          class-transformer or    
                          Zod                     

  Database                PostgreSQL + Prisma     Durable relational data

  Queue                   Redis + BullMQ          Asynchronous judge jobs

  Judge                   Separate worker         Compile/run/test
                          (Node.js/TypeScript     orchestration
                          orchestration)          

  Sandbox                 Docker with strict      Execute untrusted code
                          isolation; evaluate     
                          gVisor/Firecracker for  
                          stronger isolation      

  Realtime                Server-Sent Events      Push submission status
                          (SSE) initially         

  Object storage          S3-compatible storage   Large test files and
                          (optional)              artifacts

  Observability           Structured logs +       Debugging and
                          metrics + error         operations
                          tracking                

  Deployment              Docker Compose for      Reproducible
                          local development       environment
  -----------------------------------------------------------------------

The first implementation can support JavaScript/TypeScript and Python,
then add Java, C++, C# and other runtimes through versioned language
adapters.

## 9. Performance comparison: runtime and memory

A successful result should not claim a universal "average runtime"
without defining the comparison cohort.

Recommended cohort key:

`problem_id + language_id + language_runtime_version + judge_environment_version`

For each cohort, retain accepted measurements and calculate:

-   Runtime median and p90/p95.
-   Memory median and p90/p95.
-   Runtime percentile for the current submission.
-   Memory percentile for the current submission.
-   Number of comparable accepted submissions (`sample_size`).
-   Measurement window and judge environment version.

Example interpretation:

> Runtime percentile 76 means this submission was faster than 76% of
> comparable accepted submissions in the selected cohort.

For memory, use a clearly named direction:

> Memory percentile 61 means this submission used less memory than 61%
> of comparable accepted submissions.

Do not compare Python runtime directly with C++ runtime. Do not compare
different problem versions or materially different judge environments.
Runtime can vary because of machine load, runtime startup, compiler
version, caching and measurement methodology. Show "insufficient data"
below a minimum cohort size (for example, 30 samples), and consider
showing the cohort size beside every percentile.

Use percentile/rank rather than a single average as the primary
comparison because execution measurements are often skewed. The average
can still be shown as supplementary context.

## 10. Data model overview

Core tables:

-   `users`
-   `roles`, `user_roles` (or a simpler role field for a small MVP)
-   `problems`
-   `problem_tags`, `tags`
-   `problem_examples`
-   `problem_test_cases` (metadata; hidden test payload should be
    protected)
-   `problem_code_templates`
-   `languages`
-   `submissions`
-   `submission_test_results`
-   `judge_jobs` (optional if queue state is tracked separately)
-   `user_problem_progress`
-   `user_favorites`
-   `runtime_metrics` / `submission_metrics`
-   `discussions`, `comments`, `votes` (later)
-   `contests`, `contest_problems`, `contest_participants` (later)

Important invariants:

-   A submission stores a source-code snapshot; it must not change when
    the user's editor draft changes.
-   A submission references a specific problem version and language
    runtime version.
-   A submission has one authoritative final verdict.
-   A successful problem progress record is idempotent; repeated
    accepted submissions do not double-count solved problems.
-   Hidden test payloads are never exposed through public problem APIs.
-   Queue delivery may be at-least-once; result persistence and progress
    updates must be idempotent.

See `DESIGN.md` for the detailed schema, page components, API contracts,
state machine, judge flow and security rules.

## 11. API overview

  -----------------------------------------------------------------------------------
  Method                  Endpoint                            Purpose
  ----------------------- ----------------------------------- -----------------------
  POST                    `/api/v1/auth/register`             Register

  POST                    `/api/v1/auth/login`                Login

  POST                    `/api/v1/auth/refresh`              Refresh session

  POST                    `/api/v1/auth/logout`               Logout

  GET                     `/api/v1/problems`                  Search/filter problems

  GET                     `/api/v1/problems/:slug`            Problem details (no
                                                              hidden tests)

  POST                    `/api/v1/problems/:id/run`          Run sample/custom test

  POST                    `/api/v1/submissions`               Create authoritative
                                                              submission

  GET                     `/api/v1/submissions/:id`           Read submission
                                                              status/result

  GET                     `/api/v1/submissions/:id/events`    SSE status stream

  GET                     `/api/v1/submissions`               User submission history

  GET                     `/api/v1/problems/:id/metrics`      Comparable performance
                                                              distribution

  GET                     `/api/v1/users/me/progress`         Current user's progress

  GET                     `/api/v1/users/:username/profile`   Public profile

  POST                    `/api/v1/problems/:id/favorite`     Bookmark problem

  DELETE                  `/api/v1/problems/:id/favorite`     Remove bookmark
  -----------------------------------------------------------------------------------

Admin endpoints should live under `/api/v1/admin/*` and require admin
authorization.

## 12. Non-functional requirements

### Security

-   Never execute submitted code in the API process.
-   Run each submission in a fresh, disposable sandbox.
-   Run as non-root; disable network; use read-only filesystem where
    possible.
-   Apply CPU, wall-clock, memory, process-count, file-size and
    output-size limits.
-   Drop Linux capabilities; use seccomp/AppArmor or stronger isolation.
-   Do not mount Docker socket or host secrets into a sandbox.
-   Keep hidden tests outside user-readable paths and only expose safe
    verdict information.
-   Rate-limit run and submit endpoints; enforce per-user quotas.
-   Validate language IDs, problem IDs, code size and custom input size.
-   Avoid logging raw source code and secrets by default.

### Reliability

-   Persist submission before enqueueing.
-   Use an outbox pattern or equivalent reliable enqueue strategy to
    avoid database/queue dual-write loss.
-   Retry transient infrastructure errors, not deterministic wrong
    answers or compile errors.
-   Use idempotency keys / unique job identifiers.
-   Make final result transitions conditional so a late retry cannot
    overwrite a completed result.
-   Track queue age, worker heartbeat and dead-letter jobs.

### Performance

-   Paginate catalogue and history.
-   Index problem filters and submission history.
-   Cache public problem metadata and tag lists.
-   Push status changes using SSE; client can fall back to polling.
-   Keep large test payloads out of normal API responses.
-   Calculate aggregate analytics asynchronously.

## 13. Delivery roadmap

1.  **Foundation:** repository, Docker Compose, PostgreSQL, NestJS
    modules, auth.
2.  **Problem catalogue:** CRUD, tags, filters, admin content workflow.
3.  **Workspace:** problem detail, Monaco, language templates, draft
    persistence.
4.  **Judge MVP:** queue, worker, one language, sandbox, sample run and
    hidden-test submit.
5.  **Submission UX:** status updates, verdict panel, history and detail
    page.
6.  **Analytics:** runtime/memory cohort metrics, percentiles, progress
    dashboard.
7.  **Hardening:** security tests, load tests, observability, worker
    scaling.
8.  **Expansion:** more languages, editorials, discussions, contests and
    study plans.

## 14. MVP acceptance criteria

-   A guest can browse published problems but cannot submit.
-   A user can register/login and browse/filter problems.
-   A user can run code on sample/custom input and see stdout/stderr or
    a safe error.
-   A user can submit code and receive an asynchronous final verdict.
-   The judge evaluates hidden tests without disclosing their
    input/output.
-   Accepted submissions show runtime and memory.
-   Percentiles are only shown for a matching cohort and include sample
    size.
-   Submission history is durable and correctly ordered.
-   Repeated job delivery does not duplicate solved counts.
-   An admin can create, validate and publish a problem.
-   Untrusted code cannot access the API host filesystem, secrets or
    network.

## 15. Reference material

-   [LeetCode QuickStart
    Guide](https://support.leetcode.com/hc/en-us/articles/360012067053-LeetCode-QuickStart-Guide)
-   [LeetCode: Start your Coding
    Practice](https://support.leetcode.com/hc/en-us/articles/360012016874-Start-your-Coding-Practice)
-   [LeetCode Help Center](https://support.leetcode.com/hc/en-us)
-   [Online Judge system design case
    study](https://hld.handbook.academy/curriculum/case-studies/online-judge/)

------------------------------------------------------------------------

**Status:** Proposed product specification. Validate language support,
sandbox choice, limits and operational targets with a working proof of
concept before production deployment.