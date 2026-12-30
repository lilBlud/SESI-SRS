# Graph Report - SESI SRS  (2026-12-30)

## Corpus Check
- 211 files · ~141,376 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 18 file(s) not represented in the graph (top: (none) 6, .bat 4, .config 2)

## Summary
- 1274 nodes · 3588 edges · 43 communities (37 shown, 6 thin omitted)
- Extraction: 95% EXTRACTED · 5% INFERRED · 0% AMBIGUOUS · INFERRED: 195 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `4c20b159`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ref_react
- system
- supabaseClient.js
- constants.js
- StaffUser
- frontend/package.json
- App.jsx
- AppModels.cs
- launch-video/package.json
- FutureGenMapModal.jsx
- Task
- QuizService
- ProfileDirectoryService
- mobile-backend.csproj
- List
- Scene6SabahFutureMap.tsx
- Scene4QuizMomentum.tsx
- QuizGeneratorService
- SecurityHelper
- Composition.tsx
- UserActivity
- easeRange
- .MapAdminEndpoints
- http
- generate.js
- GlossaryTerm
- AppDbContext
- compilerOptions
- .GetLeaderboardAsync
- manifest.json
- Scene5LeaderboardPodium.tsx
- .Initialize
- Infographic
- QuizQuestion
- SESI SRS — System Architecture & Developer Guide
- Review Focus
- Remotion video
- .oxlintrc.json
- apiConfig.js

## God Nodes (most connected - your core abstractions)
1. `AppDbContext` - 45 edges
2. `StaffUser` - 38 edges
3. `UserService` - 31 edges
4. `UserServiceAndSecurityTests` - 30 edges
5. `mobile_backend.Services` - 27 edges
6. `mobile_backend.Models` - 25 edges
7. `QuizService` - 24 edges
8. `UserAnswer` - 24 edges
9. `App()` - 24 edges
10. `mobile_backend.Data` - 23 edges

## Surprising Connections (you probably didn't know these)
- `Global Constraints` --references--> `AppDbContext`  [INFERRED]
  docs/superpowers/plans/2026-11-16-feature-module-restructure.md → backend/api/Data/AppDbContext.cs
- `AppDbContext` --references--> `GlossaryTerm`  [EXTRACTED]
  backend/api/Data/AppDbContext.cs → backend/api/Models/AppModels.cs
- `AppDbContext` --references--> `Infographic`  [EXTRACTED]
  backend/api/Data/AppDbContext.cs → backend/api/Models/AppModels.cs
- `AppDbContext` --references--> `QuizQuestion`  [EXTRACTED]
  backend/api/Data/AppDbContext.cs → backend/api/Models/AppModels.cs
- `AppDbContext` --references--> `StaffUser`  [EXTRACTED]
  backend/api/Data/AppDbContext.cs → backend/api/Models/AppModels.cs

## Import Cycles
- None detected.

## Communities (43 total, 6 thin omitted)

### Community 0 - "ref_react"
Cohesion: 0.15
Nodes (27): remotion, BoltIcon(), BookmarkIcon(), FlameIcon(), FormulaIcon(), IconProps, PrinterIcon(), SceneCaptionProps (+19 more)

### Community 1 - "system"
Cohesion: 0.07
Nodes (16): VerifyPasscodeRequest, QuizOptionCheckRequest, SubmitAnswerResponseDto, DivisionRule, SesbDivisionNormalizer, UserEndpoints, InitialCreateSqlite, AddChartData (+8 more)

### Community 2 - "supabaseClient.js"
Cohesion: 0.06
Nodes (67): EditPreferredNameModal(), DEFAULT_MEDALS, InstagramPhotoCropper(), SiGamanRobotAvatar(), AdminQuizSection(), OPTION_KEYS, CopyQuizQuestionsModal(), COUNT_PRESETS (+59 more)

### Community 3 - "constants.js"
Cohesion: 0.06
Nodes (80): FullLeaderboardModal(), ImageViewerModal(), LeaderboardAvatar(), ChartDot(), ChartTooltip(), CorporatePerformanceChart(), formatBigStat(), formatFooter() (+72 more)

### Community 4 - "StaffUser"
Cohesion: 0.08
Nodes (13): StaffUser, CreatedAt, Division, Email, FullName, Id, PasswordHash, PreferredName (+5 more)

### Community 5 - "frontend/package.json"
Cohesion: 0.06
Nodes (44): dependencies, motion@^14.14.0, react@^19.2.8, react-dom@^19.2.8, recharts@^3.10.1, @supabase/supabase-js@^2.118.0, devDependencies, autoprefixer@^10.6.1 (+36 more)

### Community 6 - "App.jsx"
Cohesion: 0.05
Nodes (50): AdminTab, App(), GlossaryTab, HomeTab, ProfileTab, QuizTab, DesktopHeader(), DesktopSidebar() (+42 more)

### Community 7 - "AppModels.cs"
Cohesion: 0.06
Nodes (38): IVisitorService, DivisionBreakdownDto, RecentVisitDto, RecordVisitorResultDto, VisitorStatsDto, VisitorService, AuthRequest, Division (+30 more)

### Community 8 - "launch-video/package.json"
Cohesion: 0.06
Nodes (42): eslint, prettier, @remotion/captions, @remotion/cli, @remotion/eslint-config-flat, @remotion/google-fonts, @remotion/media, @types/web (+34 more)

### Community 9 - "FutureGenMapModal.jsx"
Cohesion: 0.09
Nodes (35): BADGE_STYLES, BridgingCapacityView(), PipelineStagesView(), WATCH_BADGE_STYLES, WATCH_TONE_STYLES, ProjectBreakdownCard(), projectToDraft(), WATCH_TONE_CLASSES (+27 more)

### Community 10 - "Task"
Cohesion: 0.18
Nodes (4): IUserService, AuthResponseDto, UserProfileDto, UserService

### Community 11 - "QuizService"
Cohesion: 0.09
Nodes (20): IQuizService, QuizOptionCheckDto, QuizQuestionDto, QuizEndpoints, QuizService, UserAnswer, DateAnswered, Division (+12 more)

### Community 12 - "ProfileDirectoryService"
Cohesion: 0.16
Nodes (6): EmployeeHrProfile, IProfileDirectoryService, ProfileDirectoryEntry, ProfileDirectoryService, DirectoryStaffDto, FakeProfileDirectoryService

### Community 13 - "mobile-backend.csproj"
Cohesion: 0.12
Nodes (15): net10.0, net10.0, coverlet.collector (6.0.4), Microsoft.AspNetCore.OpenApi (10.0.12), Microsoft.EntityFrameworkCore.Design (10.0.12), Microsoft.EntityFrameworkCore.Sqlite (10.0.12), Microsoft.EntityFrameworkCore.SqlServer (10.0.12), Microsoft.EntityFrameworkCore.Tools (10.0.12) (+7 more)

### Community 15 - "Scene6SabahFutureMap.tsx"
Cohesion: 0.09
Nodes (31): PointerCursorShape(), BRIDGING_CAPACITY, FUEL_DISPLAY_META, FUEL_TYPE_CONFIG, FUTURE_GEN_PROJECTS, FUTURE_GEN_STATS, PIPELINE_STAGES, WATCH_ITEMS (+23 more)

### Community 16 - "Scene4QuizMomentum.tsx"
Cohesion: 0.11
Nodes (30): POINTER_CURSOR_PATH, PointerCursor(), PointerCursorProps, PointerCursorShapeProps, GLOSSARY_CARDS, ambientSine(), CursorClickEvent, CursorMoveSegment (+22 more)

### Community 17 - "QuizGeneratorService"
Cohesion: 0.12
Nodes (8): SecretProtector, GeneratedQuizDraft, GenerateQuizFilePayload, GenerateQuizRequest, GenerateQuizResult, IQuizGeneratorService, QuizGeneratorService, StubHttpMessageHandler

### Community 18 - "SecurityHelper"
Cohesion: 0.15
Nodes (4): AuthEndpoints, SecurityHelper, TokenPayload, VisitorEndpoints

### Community 19 - "Composition.tsx"
Cohesion: 0.19
Nodes (19): renderCueTrack(), SesiLaunchVideo(), SesiLaunchVideoProps, RemotionRoot(), Scene1WorldHook, Scene2MatchCutEntrance, Scene3GlossaryFlashcards, Scene4QuizMomentum (+11 more)

### Community 20 - "UserActivity"
Cohesion: 0.15
Nodes (9): StreakService, ReadActivityDto, StreakDto, UserActivity, ActivityDate, Id, StaffId, Username (+1 more)

### Community 21 - "easeRange"
Cohesion: 0.20
Nodes (16): SceneCaption(), TopographicWorld(), TopographicWorldProps, CONTOUR_PATHS, easeRange(), Eases, MaskedWord(), MaskedWordProps (+8 more)

### Community 22 - ".MapAdminEndpoints"
Cohesion: 0.18
Nodes (5): AdminEndpoints, InfographicDto, GlossaryService, IGlossaryService, GlossaryServiceTests

### Community 23 - "http"
Cohesion: 0.13
Nodes (15): ASPNETCORE_ENVIRONMENT, applicationUrl, commandName, dotnetRunMessages, environmentVariables, launchBrowser, applicationUrl, commandName (+7 more)

### Community 24 - "generate.js"
Cohesion: 0.19
Nodes (15): ALLOWED_MIMES, authorizeAdminRequest(), base64UrlToUint8Array(), buildModelCandidates(), buildUserRequestPrompt(), checkRateLimit(), DEFAULT_FALLBACK_MODELS, ipRateBuckets (+7 more)

### Community 25 - "GlossaryTerm"
Cohesion: 0.15
Nodes (11): GlossaryTerm, Category, ChartData, CreatedAt, Description, Formula, FormulaNotations, FormulaTermMeanings (+3 more)

### Community 27 - "AppDbContext"
Cohesion: 0.14
Nodes (9): AppDbContext, GlossaryTerms, Infographics, QuizQuestions, StaffUsers, UserActivities, UserAnswers, VisitorLogs (+1 more)

### Community 28 - "compilerOptions"
Cohesion: 0.14
Nodes (13): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, jsx, lib, module, moduleResolution, noEmit (+5 more)

### Community 29 - ".GetLeaderboardAsync"
Cohesion: 0.23
Nodes (3): LeaderboardEntryDto, StaffIndexRow, AccountExclusionPolicy

### Community 30 - "manifest.json"
Cohesion: 0.20
Nodes (9): background_color, description, display, icons, name, orientation, short_name, start_url (+1 more)

### Community 31 - "Scene5LeaderboardPodium.tsx"
Cohesion: 0.33
Nodes (8): CrownIcon(), LEADERBOARD_ENTRIES, PODIUM_TIER_STYLES, PodiumColumn(), PodiumColumnProps, PodiumTierStyle, Scene5Inner(), Scene5Props

### Community 33 - "Infographic"
Cohesion: 0.22
Nodes (9): Infographic, AdditionalImages, Category, Description, Division, Id, ImageUrl, PostedAt (+1 more)

### Community 34 - "QuizQuestion"
Cohesion: 0.22
Nodes (9): QuizQuestion, CorrectOption, Id, Month, OptionA, OptionB, OptionC, OptionD (+1 more)

### Community 35 - "SESI SRS — System Architecture & Developer Guide"
Cohesion: 0.25
Nodes (7): 1. System Topology & Dual-Target Isolation, 2. Directory Structure, 3. Essential Commands, Backend, Frontend, Invariant Rules for Developers & Agents:, SESI SRS — System Architecture & Developer Guide

### Community 36 - "Review Focus"
Cohesion: 0.29
Nodes (6): Feature-Module Workspace Restructure Implementation Plan, Global Constraints, Review Focus, Task 1: Organize Root Documentation into `docs/`, Task 2: Group `mobile-backend` by Feature Module (`Features/<Module>/`), Task 3: Group `mobile-frontend/src` by Feature Module (`features/<domain>/` + `shared/`)

### Community 37 - "Remotion video"
Cohesion: 0.29
Nodes (6): Commands, Docs, Help, Issues, License, Remotion video

### Community 38 - ".oxlintrc.json"
Cohesion: 0.33
Nodes (5): plugins, rules, react/only-export-components, react/rules-of-hooks, $schema

### Community 56 - "apiConfig.js"
Cohesion: 0.06
Nodes (62): AuthContext, AuthProvider(), BackendContext, useBackend(), AdminRoleModal(), AdminUserCard(), AdminUsersSection(), API_BASE (+54 more)

## Knowledge Gaps
- **98 isolated node(s):** `UserAnswers`, `QuizQuestions`, `UserActivities`, `GlossaryTerms`, `Infographics` (+93 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 324 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `AppDbContext` connect `AppDbContext` to `.Initialize`, `system`, `QuizQuestion`, `Infographic`, `StaffUser`, `Review Focus`, `AppModels.cs`, `Task`, `QuizService`, `SecurityHelper`, `UserActivity`, `.MapAdminEndpoints`, `GlossaryTerm`?**
  _High betweenness centrality (0.029) - this node is a cross-community bridge._
- **Are the 16 inferred relationships involving `StaffUser` (e.g. with `.MapAuthEndpoints()` and `.UpsertDirectoryUserAsync()`) actually correct?**
  _`StaffUser` has 16 INFERRED edges - model-reasoned connections that need verification._
- **What connects `UserAnswers`, `QuizQuestions`, `UserActivities` to the rest of the system?**
  _98 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ref_react` be split into smaller, more focused modules?**
  _Cohesion score 0.14512195121951219 - nodes in this community are weakly interconnected._
- **Why does `motion` connect `App.jsx` to `FutureGenMapModal.jsx`, `supabaseClient.js`, `constants.js`, `frontend/package.json`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `system` be split into smaller, more focused modules?**
  _Cohesion score 0.06973684210526315 - nodes in this community are weakly interconnected._
- **Why does `remotion` connect `ref_react` to `launch-video/package.json`, `Scene6SabahFutureMap.tsx`, `Scene4QuizMomentum.tsx`, `Composition.tsx`, `easeRange`, `Scene5LeaderboardPodium.tsx`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._