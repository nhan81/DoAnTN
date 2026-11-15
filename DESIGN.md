# DESIGN --- CodeArena Online Judge Platform

This document translates the product requirements into UI, domain, API,
data and execution designs.

## 1. Design principles

1.  **Problem-first UX:** statement and editor are the primary
    workspace.
2.  **Fast feedback, authoritative evaluation:** Run Code is for
    debugging; Submit is the official judge.
3.  **Transparent results:** show verdict, passed tests, runtime, memory
    and comparison cohort.
4.  **Security by isolation:** all user code is untrusted.
5.  **Traceable submissions:** every submission is immutable and
    auditable.
6.  **Simple deployment boundary:** modular NestJS API + independent
    judge workers.
7.  **Metrics with context:** no misleading cross-language or
    cross-environment comparison.

## 2. Information architecture

### Global application shell

-   `AppShell`
    -   `TopNavigation`
        -   `BrandLogo`
        -   `PrimaryNav`: Problems, Study (later), Contests (later),
            Discuss (later)
        -   `SearchCommand`
        -   `ThemeToggle`
        -   `UserMenu` / `AuthActions`
    -   `MainContent`
    -   `GlobalToastHost`
    -   `GlobalModalHost`

Authenticated navigation adds Profile, Progress, Favorites and
Submissions.

## 3. Page designs and components

### 3.1 Landing --- `/`

Purpose: explain the product and get users into practice.

Components: - `LandingHero` - `PrimaryCTA` - `FeatureGrid` -
`ProblemOfTheDayCard` - `PopularTopics` - `PlatformStats` (only real
aggregate data; do not hardcode fake counts) - `Footer`

States: loading skeleton, normal, API error. Guests can browse public
problems.

### 3.2 Login --- `/auth/login`

Components: - `AuthLayout` - `LoginForm` - `EmailField` -
`PasswordField` - `RememberSessionCheckbox` (optional) -
`SubmitButton` - `FormErrorSummary` - `OAuthButtons` (later)

Validation: - Required email/password. - Normalize email. - Generic
invalid-credentials message to avoid account enumeration. - Rate-limit
repeated failed attempts.

### 3.3 Register --- `/auth/register`

Components: - `RegisterForm` - `DisplayNameField` - `EmailField` -
`PasswordField` - `ConfirmPasswordField` - `TermsCheckbox` -
`PasswordStrengthHint` - `SubmitButton`

### 3.4 Problem catalogue --- `/problems`

Suggested desktop layout:

``` text
┌─────────────────────────────────────────────────────────────┐
│ TopNavigation                                               │
├─────────────────────────────────────────────────────────────┤
│ Problems                         Search problems...         │
│ [All] [Easy] [Medium] [Hard]     [Topic] [Status] [Sort]    │
├─────────────────────────────────────────────────────────────┤
│ ✓  Title                  Difficulty   Acceptance   Topics  │
│    Two Sum                Easy         54.2%        Array   │
│    Add Two Numbers        Medium       42.1%        Linked  │
│    Longest Substring      Medium       35.7%        String  │
│    ...                                                      │
│ [Pagination]                                                │
└─────────────────────────────────────────────────────────────┘
```

Components: - `ProblemsPageHeader` - `ProblemSearchInput` (debounced) -
`DifficultyFilter` - `TopicMultiSelect` - `StatusFilter` (Todo / Solved
/ Attempted) - `SortSelect` (title, difficulty, acceptance, newest) -
`ProblemTable` - `ProblemStatusIcon` - `ProblemTitleLink` -
`DifficultyBadge` - `AcceptanceRate` - `TopicChips` - `Pagination` -
`EmptyState` - `ProblemListSkeleton`

Business rules: - Only `PUBLISHED` problems appear in public
catalogue. - Acceptance rate = accepted authoritative submissions / all
eligible authoritative submissions, according to a documented counting
policy. Exclude Run Code attempts. - Status filter is user-specific and
requires authentication. - Server pagination is mandatory; never fetch
the entire problem bank.

### 3.5 Problem workspace --- `/problems/:slug`

This is the most important page.

Desktop layout: - Header row: problem number/title, difficulty,
acceptance rate, bookmark, previous/next. - Main split panel: - Left:
problem statement and learning tabs. - Right: editor and execution
controls. - Bottom/right result console: - Testcase, Run Result,
Submission Result, Submissions.

Components:

**Page shell** - `ProblemWorkspacePage` - `ProblemHeader` -
`ProblemNavigation` - `SplitPane` - `ProblemPanel` - `EditorPanel` -
`ConsolePanel`

**Problem panel** - `ProblemTabs`: Description, Editorial (later),
Solutions (later), Submissions, Discuss (later) - `ProblemStatement` -
`ProblemMetadata`: difficulty, topics, acceptance rate -
`ProblemExamples` - `ConstraintsList` - `CompanyTags` (later /
optional) - `BookmarkButton` - `LikeDislikeControls` (later)

**Editor panel** - `LanguageSelector` - `MonacoCodeEditor` -
`EditorToolbar` - `RunCodeButton` - `SubmitButton` - `ResetCodeButton` -
`FormatCodeButton` - `FullscreenButton` - `EditorSettingsMenu` -
`UnsavedDraftIndicator` - `KeyboardShortcutHelp`

**Console panel** - `ConsoleTabs`: Testcase, Run Result, Submit Result,
History - `CustomTestcaseEditor` - `AddTestcaseButton` -
`RunResultPanel` - `SubmissionResultPanel` - `SubmissionHistoryList`

Important interaction: - Changing language loads that language's starter
template or the user's saved draft for that language. - Reset asks for
confirmation if unsaved code would be lost. - Run and Submit are
separate buttons and separate API commands. - Disable duplicate clicks
while the same action is in progress. - If the user navigates away
during a submission, the submission continues on the server.

### 3.6 Run Code result

Run Code uses sample/custom input and should be visually distinct from
an accepted submission.

`RunResultPanel` fields: - Status: Running / Finished / Compile Error /
Runtime Error / Time Limit - Input (only user-provided or public sample
input) - Expected output (public sample only) - Actual output - Standard
error (truncated and sanitized) - Execution time (optional) - Memory
(optional) - Retry / Run again

Run Code does not update solved progress, acceptance rate or public
runtime percentile.

### 3.7 Successful submission result

The most important success state:

``` text
┌────────────────────────────────────────────────────────────┐
│ ✓ Accepted                                                  │
│ All 82 test cases passed                                    │
├──────────────────────┬─────────────────────────────────────┤
│ Runtime              │ Memory                              │
│ 42 ms                │ 18.4 MB                             │
│ Faster than 76%      │ Lower memory than 61%               │
├──────────────────────┴─────────────────────────────────────┤
│ Runtime distribution (same problem + language cohort)      │
│ [histogram / percentile marker]                              │
│ Compared with 4,820 accepted submissions                    │
│ Measurement window: last 90 days                             │
├────────────────────────────────────────────────────────────┤
│ Complexity (optional, user-entered or separately analyzed)  │
│ Time: O(n)        Space: O(n)                                │
├────────────────────────────────────────────────────────────┤
│ [View code] [Submit another] [Next problem]                 │
└────────────────────────────────────────────────────────────┘
```

Components: - `VerdictBanner` - `PassedTestCount` -
`RuntimeMetricCard` - `MemoryMetricCard` - `RuntimePercentileBadge` -
`MemoryPercentileBadge` - `PerformanceDistributionChart` -
`ComparisonCohortCaption` - `ComplexitySummary` (only if actually
derived/entered; never fabricate) - `SubmissionSourceAccordion` -
`NextProblemCTA`

Metric semantics: - Runtime percentile = percentage of comparable
accepted submissions with a runtime greater than the current runtime.
Higher is better. - Memory percentile = percentage of comparable
accepted submissions using more memory than the current submission.
Higher is better. - Comparison cohort must match `problem_id`,
`language_id`, `runtime_version`, `judge_environment_version`, and
ideally problem version. - Include sample size and date window. - If
cohort size is below configured threshold (e.g. 30), show "Not enough
comparable submissions yet" instead of a percentile. - Runtime/memory
measurements are noisy. Show a distribution, not a claim that one
submission is universally faster. - Averages may be supplementary;
median and percentiles are more robust to outliers. - Never compare
different programming languages as if they were equivalent.

### 3.8 Failed submission result

Components: - `VerdictBanner` with exact verdict - `FailedTestSummary`
(test number only for hidden tests) - `SafeErrorDetails` -
`CompileOutput` (bounded and sanitized) - `SubmissionMetrics` where
available - `RetrySubmissionButton` - `OpenPreviousAcceptedSubmission`
(if exists)

Hidden tests: - Do not return hidden input, expected output, internal
paths, environment variables or judge secrets. - For hidden Wrong
Answer, show "Wrong Answer on a hidden test" and optionally a safe test
index. - For public sample failures, show input/expected/actual output.

### 3.9 Submission history --- `/submissions`

Components: - `SubmissionHistoryFilters`: problem, verdict, language,
date - `SubmissionTable`: time, problem, language, verdict, runtime,
memory - `SubmissionPagination` - `SubmissionStatusBadge` - `EmptyState`

### 3.10 Submission detail --- `/submissions/:id`

Components: - `SubmissionHeader` - `VerdictBanner` -
`SubmissionMetadata` - `SourceCodeViewer` - `TestCaseSummary` -
`SafeFailureDetails` - `RuntimeMetricCard` - `MemoryMetricCard` -
`CohortComparison` - `BackToProblemButton`

Authorization: - A user may view their own source code. - Public
visibility of source code must be an explicit user setting or separate
share action. - Admin access should be audited.

### 3.11 Profile --- `/profile/:username`

Components: - `ProfileHeader` - `SolvedStats`: total, easy, medium,
hard - `AcceptanceRateCard` - `ActivityHeatmap` - `RecentSubmissions` -
`TopicProgressChart` - `PublicBadges` (later)

Do not expose email, private source code, private lists or sensitive
account metadata.

### 3.12 Progress --- `/progress`

Components: - `ProgressSummary` - `DifficultyBreakdown` -
`TopicMasteryGrid` - `ActivityCalendar` - `WeeklyGoalCard` -
`RecentActivity` - `RecommendedProblems` (later)

Topic mastery should be based on a transparent rule (e.g. accepted count
/ attempted count) and should not be presented as a scientifically
validated skill score.

### 3.13 Favorites --- `/favorites`

Components: - `FavoriteProblemList` - `RemoveFavoriteButton` -
`ProblemFilters` - `EmptyState`

### 3.14 Admin problem management

`/admin/problems` - `AdminLayout` - `AdminSidebar` -
`AdminProblemTable` - `ProblemStatusFilter` - `CreateProblemButton`

`/admin/problems/new` and `/admin/problems/:id` - `ProblemEditorForm` -
`MarkdownStatementEditor` - `ExamplesEditor` - `ConstraintsEditor` -
`DifficultySelect` - `TagSelector` - `LanguageTemplateEditor` -
`TimeMemoryLimitFields` - `TestCaseManager` - `HiddenTestToggle` -
`TestSuiteValidationPanel` - `PreviewProblem` - `PublishButton`

Publishing validations: - Statement and constraints exist. - At least
one supported language template exists. - At least one sample test
exists. - Hidden tests are valid and not duplicated incorrectly. -
Reference solution passes the test suite (recommended). - Time/memory
limits are within platform policy.

### 3.15 Judge operations --- `/admin/judge`

Components: - `QueueDepthCard` - `OldestJobAgeCard` -
`WorkerHealthTable` - `FailureRateChart` - `DeadLetterQueueTable` -
`RequeueJobAction` (permission + audit required)

Never display secrets, sandbox host paths or raw hidden test contents.

## 4. Submission state machine

``` text
CREATED
  └── QUEUED
       └── COMPILING
            ├── COMPILE_ERROR
            └── RUNNING
                 ├── WRONG_ANSWER
                 ├── TIME_LIMIT_EXCEEDED
                 ├── MEMORY_LIMIT_EXCEEDED
                 ├── RUNTIME_ERROR
                 ├── OUTPUT_LIMIT_EXCEEDED
                 └── ACCEPTED

Infrastructure-only transitions:
QUEUED/RUNNING → INTERNAL_ERROR or RETRY_PENDING
```

Rules: - Persist `CREATED`/`QUEUED` before returning HTTP 202. - Status
transitions are monotonic; a completed verdict cannot be overwritten by
a delayed worker retry. - Distinguish a deterministic code failure from
judge infrastructure failure. - Retry only transient infrastructure
failures. - Record timestamps for queue, compile, execution and
completion to measure queue delay separately from code runtime.

## 5. Run Code vs Submit

  -----------------------------------------------------------------------
  Concern                 Run Code                Submit
  ----------------------- ----------------------- -----------------------
  Goal                    Debug quickly           Official evaluation

  Input                   Public sample/custom    Full authoritative test
                          user input              suite

  Hidden tests            Never                   Yes, inside sandbox

  Persistent submission   Usually no; optional    Yes
                          run history             

  Solved progress         No                      Yes, only if accepted

  Acceptance rate         No                      Yes

  Runtime percentile      No                      Yes, for accepted
                                                  comparable cohort

  API response            Short-lived result or   202 + submission ID
                          job ID                  

  Rate limit              Strict                  Strict
  -----------------------------------------------------------------------

## 6. Backend module design (NestJS)

Suggested structure:

``` text
src/
  main.ts
  app.module.ts
  common/
    auth/
    decorators/
    dto/
    filters/
    guards/
    interceptors/
    pipes/
    enums/
  infrastructure/
    database/
    queue/
    cache/
    storage/
    observability/
  modules/
    auth/
      auth.module.ts
      auth.controller.ts
      auth.service.ts
      strategies/
      dto/
    users/
      users.module.ts
      users.controller.ts
      users.service.ts
      users.repository.ts
      dto/
    problems/
      problems.module.ts
      problems.controller.ts
      problems.service.ts
      problems.repository.ts
      dto/
    tags/
    languages/
    submissions/
      submissions.module.ts
      submissions.controller.ts
      submissions.service.ts
      submissions.repository.ts
      dto/
    judge-jobs/
      judge-jobs.module.ts
      judge-jobs.service.ts
      judge-jobs.processor.ts
      events/
    analytics/
      analytics.module.ts
      analytics.controller.ts
      analytics.service.ts
    progress/
    favorites/
    admin/
  prisma/
    schema.prisma

judge-worker/
  src/
    worker.ts
    processors/
      submission.processor.ts
    runtimes/
      runtime.interface.ts
      javascript.runtime.ts
      python.runtime.ts
    sandbox/
      sandbox.interface.ts
      docker.sandbox.ts
    judging/
      compile.ts
      execute.ts
      compare-output.ts
      aggregate-verdict.ts
```

Layer responsibilities: - Controller: HTTP concerns, authentication
context, DTO in/out. - Service/use case: business rules and transaction
boundaries. - Repository: database access and query composition. - Queue
adapter: enqueue/dequeue and retry policy. - Runtime adapter:
language-specific compile/execute command and file layout. - Sandbox
adapter: secure process/container lifecycle. - Judge domain: compare
output and decide verdict.

Avoid putting business logic in controllers or Prisma calls throughout
every module. Keep interfaces where they protect a real boundary; do not
create needless abstraction for every trivial method.

## 7. Judge execution pipeline

### 7.1 Submission creation

1.  API authenticates user.
2.  Validate published problem, language enabled for that problem,
    source-code size and rate limit.
3.  Create immutable submission row with `QUEUED` status and source
    snapshot.
4.  Persist an outbox event in the same database transaction
    (recommended).
5.  Outbox publisher enqueues job in BullMQ.
6.  Return `202 Accepted` with `submissionId`.

### 7.2 Worker execution

1.  Worker claims job using a unique job/submission ID.
2.  Load submission metadata and protected test-case references.
3.  Create a fresh temporary sandbox.
4.  Prepare source and language runtime.
5.  Compile if required; capture bounded compiler output.
6.  Execute each test case with CPU/wall-clock/memory/output limits.
7.  Compare normalized output according to the problem's checker policy.
8.  Stop early on deterministic failure if the product policy allows.
9.  Aggregate final verdict and metrics.
10. Persist per-case safe metadata and final result transactionally.
11. Publish a result event for SSE notification.
12. Destroy sandbox and temporary files in `finally`, including failure
    paths.

### 7.3 Output comparison

Default checker: - Normalize line endings (`CRLF` vs `LF`). - Define
whether trailing whitespace is ignored. - Define whether final newline
matters. - Compare exact output after the documented normalization. -
For floating-point problems, use a problem-specific tolerance checker. -
For special problems, allow a custom checker that itself runs in a
sandbox.

Do not silently use broad trimming that could make invalid answers pass.

### 7.4 Sandbox security baseline

Minimum baseline for a learning project: - One disposable container per
execution. - Non-root user. - No network namespace access. - CPU quota
and wall-clock timeout. - Memory and process-count limit. - Read-only
root filesystem where possible. - Small writable temporary directory
with quota. - Drop Linux capabilities. - Seccomp/AppArmor profile. -
Bounded stdout/stderr and file output. - No host Docker socket, cloud
credentials, database credentials or mounted secrets. - Kill the entire
process group on timeout. - Cleanup even if the worker crashes
(reaper/TTL cleanup).

Docker containers alone are not a perfect hostile-code boundary. For a
public production judge, evaluate stronger isolation such as gVisor or
Firecracker, patch runtimes frequently, and run workers on dedicated
hosts with restricted IAM/network access.

## 8. Database design

Use PostgreSQL as source of truth. UUID primary keys are suitable for
this application.

### 8.1 Main entities

**users** - `id` - `username` (unique) - `email` (unique) -
`password_hash` - `display_name` - `role` - `created_at`, `updated_at`

**problems** - `id` - `slug` (unique) - `title` - `difficulty` (`EASY`,
`MEDIUM`, `HARD`) - `statement_markdown` - `constraints_markdown` -
`status` (`DRAFT`, `PUBLISHED`, `ARCHIVED`) - `time_limit_ms` -
`memory_limit_mb` - `problem_version` - `created_by` - timestamps

**tags** - `id`, `name`, `slug`

**problem_tags** - `problem_id`, `tag_id` (composite unique)

**problem_examples** - `id`, `problem_id`, `position`, `input_text`,
`expected_output`, `explanation`

**languages** - `id`, `key`, `display_name`, `runtime_version`,
`enabled`

**problem_language_templates** - `problem_id`, `language_id`,
`starter_code`, `function_signature`, `is_enabled`

**problem_test_cases** - `id`, `problem_id`, `problem_version`,
`position`, `visibility` (`SAMPLE`, `HIDDEN`), `input_storage_key`,
`expected_storage_key`, `weight` - Keep test payloads in protected
storage or a protected database schema. Never include them in public
DTOs.

**submissions** - `id` - `user_id` - `problem_id` - `problem_version` -
`language_id` - `runtime_version` - `judge_environment_version` -
`source_code` - `status` - `verdict` - `passed_test_count` -
`total_test_count` - `runtime_ms` - `peak_memory_bytes` -
`queue_wait_ms` - `compile_duration_ms` - `execution_duration_ms` -
`created_at`, `started_at`, `completed_at`

**submission_test_results** - `id` - `submission_id` - `test_case_id`
(internal) - `position` - `verdict` - `runtime_ms` - `memory_bytes` -
`safe_message` - Do not store/return hidden input and expected output in
user-readable fields.

**user_problem_progress** - `user_id` - `problem_id` -
`first_accepted_submission_id` - `solved_at` - `last_attempted_at` -
unique (`user_id`, `problem_id`)

**user_favorites** - `user_id`, `problem_id`, `created_at` - unique
(`user_id`, `problem_id`)

**submission_metric_cohorts** (optional materialized aggregate) -
`problem_id` - `problem_version` - `language_id` - `runtime_version` -
`judge_environment_version` - `sample_count` - `runtime_median_ms` -
`runtime_p90_ms` - `memory_median_bytes` - `memory_p90_bytes` -
`window_start`, `window_end` - `computed_at`

### 8.1.1 VIP membership and interview collections (implemented extension)

The current Prisma schema adds `Problem.isVip`, `Company`,
`ProblemCompany`, `VipMembership`, and `VipPayment`. Problems can be
associated with multiple companies. `VipMembership.expiresAt` is the
entitlement source of truth; each VNPAY attempt is recorded with its
unique transaction reference, VND amount, processing status, and gateway
transaction number. Payment status is changed and membership expiry
extended in one transaction. Repeated IPN callbacks cannot grant the
same month twice. Monthly renewal is manual; recurring billing is not
configured.

The VIP problem API checks membership before returning the statement,
samples, starter code, or image URL. Run, Submit, discussions, and
community solution APIs also enforce the entitlement. The frontend may
show metadata and the VIP badge to guests, but not premium problem
content. Company names and interview question associations are
admin-managed; the initial migration seeds Facebook, Amazon, and
Microsoft.

VNPAY merchant configuration is server-only. Browser return values are
used only to display payment status; only a valid signed IPN callback
can activate membership. Local sandbox use requires a publicly reachable
HTTPS IPN URL configured in the VNPAY merchant portal.

### 8.2 Indexes

-   `problems(status, difficulty, created_at)`
-   `problems(slug)` unique
-   `problem_tags(tag_id, problem_id)`
-   `submissions(user_id, created_at DESC)`
-   `submissions(problem_id, verdict, language_id, created_at DESC)`
-   `submissions(status, created_at)` for operational queues/recovery
-   `submission_test_results(submission_id, position)`
-   `user_problem_progress(user_id, solved_at)`
-   `user_favorites(user_id, created_at DESC)`

For high-volume metrics, use a materialized aggregate or analytical
store later rather than running expensive percentile queries on every
result request.

## 9. API contracts

All endpoints are versioned under `/api/v1`. Use DTO validation,
consistent error shape, and explicit authorization.

### 9.1 Browse problems

`GET /api/v1/problems?q=tree&difficulty=MEDIUM&tag=dfs&status=SOLVED&page=1&limit=20`

Response:

``` json
{
  "items": [
    {
      "id": "uuid",
      "slug": "binary-tree-level-order",
      "title": "Binary Tree Level Order Traversal",
      "difficulty": "MEDIUM",
      "acceptanceRate": 0.612,
      "tags": ["Tree", "BFS"],
      "userStatus": "SOLVED"
    }
  ],
  "page": 1,
  "limit": 20,
  "total": 120
}
```

`userStatus` is omitted or null for guests. Acceptance-rate denominator
must be documented.

### 9.2 Problem detail

`GET /api/v1/problems/:slug`

Returns statement, examples, constraints, tags, public metadata and
language templates. It must not return hidden tests, hidden expected
output, judge paths or secrets.

### 9.3 Run Code

`POST /api/v1/problems/:id/run`

Request:

``` json
{
  "languageId": "typescript",
  "sourceCode": "function twoSum(nums, target) { ... }",
  "testCases": [
    { "input": "[2,7,11,15]\\n9", "expectedOutput": "[0,1]" }
  ]
}
```

Response may be synchronous for a tiny local/dev judge or asynchronous
in the scalable design:

``` json
{
  "runId": "uuid",
  "status": "QUEUED"
}
```

Run Code test cases are user-provided or public samples. Enforce small
limits and strict rate limits.

### 9.4 Submit solution

`POST /api/v1/submissions`

Request:

``` json
{
  "problemId": "uuid",
  "languageId": "typescript",
  "sourceCode": "function twoSum(nums, target) { ... }",
  "idempotencyKey": "client-generated-uuid"
}
```

Response: HTTP `202 Accepted`

``` json
{
  "submissionId": "uuid",
  "status": "QUEUED",
  "createdAt": "2026-11-15T10:00:00.000Z"
}
```

### 9.5 Get submission

`GET /api/v1/submissions/:id`

Response:

``` json
{
  "id": "uuid",
  "status": "COMPLETED",
  "verdict": "ACCEPTED",
  "passedTestCount": 82,
  "totalTestCount": 82,
  "runtimeMs": 42,
  "peakMemoryBytes": 19293798,
  "performance": {
    "runtimePercentile": 76,
    "memoryPercentile": 61,
    "sampleSize": 4820,
    "cohort": {
      "problemVersion": 3,
      "language": "typescript",
      "runtimeVersion": "node-22",
      "judgeEnvironmentVersion": "judge-v1",
      "windowDays": 90
    }
  }
}
```

Percentiles are null when sample size is insufficient. Define rounding
and tie handling centrally.

### 9.6 Stream status

`GET /api/v1/submissions/:id/events` (SSE)

Events:

``` text
event: submission.status
data: {"submissionId":"uuid","status":"RUNNING"}

event: submission.completed
data: {"submissionId":"uuid","status":"COMPLETED","verdict":"ACCEPTED"}
```

SSE is sufficient for one-way judge status updates. WebSockets are not
required unless later features need bidirectional realtime
collaboration.

### 9.7 Metrics endpoint

`GET /api/v1/problems/:id/metrics?languageId=typescript&windowDays=90`

Response:

``` json
{
  "sampleSize": 4820,
  "runtime": {
    "medianMs": 51,
    "p90Ms": 110,
    "histogram": [
      { "bucket": "0-20", "count": 420 },
      { "bucket": "21-50", "count": 1900 },
      { "bucket": "51-100", "count": 1800 },
      { "bucket": "101+", "count": 700 }
    ]
  },
  "memory": {
    "medianBytes": 22000000,
    "p90Bytes": 38000000
  },
  "cohort": {
    "languageId": "typescript",
    "runtimeVersion": "node-22",
    "judgeEnvironmentVersion": "judge-v1",
    "windowDays": 90
  }
}
```

Only expose aggregate data. Suppress small cohorts to reduce misleading
statistics and possible information leakage.

## 10. Percentile calculation

For runtime, lower is better. A straightforward definition:

`runtimePercentile = 100 × count(comparable_runtime > current_runtime) / N`

For memory:

`memoryPercentile = 100 × count(comparable_memory > current_memory) / N`

Tie handling must be defined (e.g. use mid-rank). The cohort should
contain accepted submissions only and match the exact comparability
dimensions. Decide whether to use one submission per
user/problem/language or all accepted submissions; document that policy
because it changes the distribution.

Recommended initial policy: - Use accepted submissions only. - Use the
latest accepted submission per user in the cohort to reduce spam/user
weighting. - Exclude invalid/infrastructure-error runs. - Use a rolling
90-day window. - Require at least 30 distinct users or comparable
samples before showing a percentile. - Recompute aggregates periodically
and after accepted submissions, not synchronously in the judge hot
path. - Keep raw measurements so aggregates can be recalculated when the
policy changes.

Do not label the median as "average". If displaying average, call it
arithmetic mean and show median too.

## 11. Error model

Standard API error:

``` json
{
  "code": "PROBLEM_NOT_PUBLISHED",
  "message": "This problem is not available.",
  "requestId": "trace-id"
}
```

Common errors: - `VALIDATION_ERROR` - `UNAUTHORIZED` - `FORBIDDEN` -
`PROBLEM_NOT_FOUND` - `PROBLEM_NOT_PUBLISHED` -
`LANGUAGE_NOT_SUPPORTED` - `RATE_LIMITED` - `SOURCE_CODE_TOO_LARGE` -
`SUBMISSION_NOT_FOUND` - `JUDGE_UNAVAILABLE` - `INTERNAL_ERROR`

Never send stack traces, sandbox command lines, environment variables or
internal filesystem paths to clients.

## 12. Authentication and authorization

-   Prefer short-lived access tokens and refresh-token rotation.
-   Store refresh tokens hashed if persisted.
-   Use secure, HttpOnly, SameSite cookies for browser sessions where
    appropriate.
-   Protect state-changing cookie-authenticated requests against CSRF.
-   Apply role guards to admin routes.
-   Check ownership for private submissions.
-   Audit sensitive admin actions.
-   Do not rely on frontend route guards for security.

## 13. Background jobs and consistency

Recommended job types: - `submission.evaluate` -
`submission.recalculate_metrics` - `problem.validate_test_suite` -
`profile.recalculate_progress`

Consistency strategy: - Save submission and outbox event in one database
transaction. - Publish outbox event to BullMQ. - Use submission ID as
stable job ID. - Worker claims/locks work and checks whether submission
is already final. - Persist final verdict and metrics in a
transaction. - Emit a domain event. - Update `user_problem_progress`
with an upsert/unique constraint. - Aggregate analytics
asynchronously. - Failed transient infrastructure jobs go to
retry/dead-letter handling.

## 14. Observability

Track: - Submission queue depth and oldest queued age. - Queue wait
time, compile time, execution time and total judge latency. - Accepted /
wrong answer / TLE / MLE / runtime error rates. - Worker heartbeat,
crash rate and sandbox cleanup failures. - Per-language failure rates. -
API latency/error rate and DB connection pool. - Redis queue latency and
dead-letter count.

Every submission and job should carry a correlation ID. Avoid logging
source code and hidden test content.

## 15. Testing strategy

### Unit tests

-   Problem publishing validation.
-   Submission authorization and rate limits.
-   State transition rules.
-   Output normalization/comparison.
-   Percentile and tie calculations.
-   Idempotent progress update.

### Integration tests

-   API + PostgreSQL repositories.
-   Outbox publisher + queue.
-   Worker + sandbox adapter.
-   Submission completion persistence.
-   SSE event authorization.

### End-to-end tests

-   Register → browse → open problem → run sample → submit accepted
    solution.
-   Submit wrong answer / compile error / TLE.
-   User cannot read another user's private submission.
-   Guest cannot submit.
-   Hidden test data never appears in API responses.
-   Duplicate job delivery does not double-count progress.

### Security tests

-   Infinite loop.
-   Memory bomb.
-   Fork/process bomb.
-   Excessive stdout.
-   Path traversal attempts.
-   Network access attempt.
-   Read host files attempt.
-   Malformed source and compiler arguments.
-   Sandbox cleanup after timeout and worker crash.

## 16. Suggested implementation milestones

  -----------------------------------------------------------------------
  Milestone               Deliverable             Done when
  ----------------------- ----------------------- -----------------------
  M1                      Auth + problem          User can sign in and
                          catalogue               browse/filter

  M2                      Problem admin           Admin can create and
                                                  publish a validated
                                                  problem

  M3                      Workspace UI            User can edit code and
                                                  run public samples

  M4                      Judge worker            Code runs in isolated
                                                  sandbox with resource
                                                  limits

  M5                      Submission flow         Async submit and
                                                  verdict are reliable

  M6                      Result UX               History,
                                                  accepted/failed details
                                                  and metrics render

  M7                      Analytics               Percentile cohort,
                                                  sample size and
                                                  progress work

  M8                      Hardening               Security, load and
                                                  recovery tests pass
  -----------------------------------------------------------------------

## 17. Decisions to record as ADRs

-   ADR-001: Modular monolith API + separate judge workers.
-   ADR-002: BullMQ/Redis for asynchronous evaluation.
-   ADR-003: Docker sandbox baseline and stronger isolation roadmap.
-   ADR-004: PostgreSQL as source of truth.
-   ADR-005: SSE for submission status.
-   ADR-006: Percentile cohort and tie-handling policy.
-   ADR-007: Output comparison rules.
-   ADR-008: Hidden test storage and access boundary.

## 18. Open product decisions

Resolve before implementation: 1. Which languages are in the first
release? Recommended: JavaScript/TypeScript and Python. 2. Does Run Code
execute synchronously for development or always through the queue?
Recommended: queue in all environments to keep behavior consistent. 3.
Are submissions public by default? Recommended: private by default. 4.
Should performance comparison use all accepted submissions or latest
accepted per user? Recommended: latest per user for less user-weight
bias. 5. What is the minimum cohort size? Recommended starting point:
30, configurable. 6. Are contests in MVP? Recommended: no. 7. Is the
first judge public internet-facing? If yes, invest in stronger sandbox
isolation before launch.

------------------------------------------------------------------------

**Design status:** Proposed. Treat example values and JSON as
illustrative contracts; finalize them alongside the implementation and
OpenAPI specification.
