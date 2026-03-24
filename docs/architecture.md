# 教学演示版 OJ 架构设计

## 1. 项目目标

本项目是一个适合大学生设计大赛展示的教学演示版 Online Judge（OJ）系统，目标是优先保证：

1. 项目可以快速跑起来。
2. 关键演示链路完整可用。
3. 代码结构清晰，便于后续扩展。
4. 支持基础在线判题能力与后台题目管理。

固定技术栈：

- Frontend: React + Vite + Tailwind CSS
- Backend API: FastAPI + SQLAlchemy
- Database: PostgreSQL
- Cache / Queue: Redis
- Worker: Python
- Execution Sandbox: Docker
- Deployment: Docker Compose

首期支持语言：

- C++20
- Python 3.11

首期判题状态：

- AC
- WA
- TLE
- RE
- CE

## 2. 总体架构

系统拆分为 6 个核心部分：

1. `web`：React 前端，负责用户界面、题目浏览、提交代码、查看结果、排行榜、后台管理页面。
2. `api`：FastAPI 后端，负责认证、题目、提交、排行榜、管理后台接口。
3. `db`：PostgreSQL，存储用户、题目、测试点、提交记录、判题结果等业务数据。
4. `redis`：用于任务队列、任务状态缓存、热点排行榜缓存。
5. `worker`：异步判题进程，从 Redis 拉取提交任务，调用沙箱执行并回写结果。
6. `sandbox`：基于 Docker 的代码执行环境，隔离运行用户代码并限制资源。

核心链路：

1. 用户在前端提交代码。
2. 后端保存 `submission` 记录，状态设为 `queued`。
3. 后端把提交任务推入 Redis 队列。
4. Worker 拉取任务，查询题目测试点。
5. Worker 启动 Docker 沙箱，完成编译和运行。
6. Worker 汇总每个测试点结果，写回数据库。
7. 前端轮询或刷新结果页，展示最终判题状态。

## 3. 项目目录设计

建议采用 monorepo 结构，前后端、部署、文档、示例数据统一管理。

```text
online_judge_platform/
├── README.md
├── .env.example
├── .gitignore
├── docs/
│   ├── architecture.md
│   ├── api-spec.md
│   ├── demo-script.md
│   └── screenshots/
├── deploy/
│   ├── docker-compose.yml
│   ├── docker-compose.dev.yml
│   ├── api.Dockerfile
│   ├── web.Dockerfile
│   ├── worker.Dockerfile
│   └── sandbox/
│       ├── cpp.Dockerfile
│       ├── python.Dockerfile
│       └── runner/
│           ├── run_cpp.sh
│           ├── run_python.sh
│           └── judge_runner.py
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── assets/
│       ├── components/
│       │   ├── layout/
│       │   ├── ui/
│       │   ├── problem/
│       │   ├── submission/
│       │   └── leaderboard/
│       ├── pages/
│       │   ├── auth/
│       │   ├── problems/
│       │   ├── submissions/
│       │   ├── leaderboard/
│       │   └── admin/
│       ├── router/
│       ├── services/
│       │   ├── api.ts
│       │   ├── auth.ts
│       │   ├── problems.ts
│       │   ├── submissions.ts
│       │   └── admin.ts
│       ├── store/
│       ├── hooks/
│       ├── types/
│       └── utils/
├── backend/
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   └── app/
│       ├── main.py
│       ├── core/
│       │   ├── config.py
│       │   ├── security.py
│       │   ├── database.py
│       │   ├── redis_client.py
│       │   └── exceptions.py
│       ├── models/
│       │   ├── user.py
│       │   ├── problem.py
│       │   ├── test_case.py
│       │   ├── submission.py
│       │   ├── submission_result.py
│       │   └── leaderboard.py
│       ├── schemas/
│       │   ├── auth.py
│       │   ├── user.py
│       │   ├── problem.py
│       │   ├── submission.py
│       │   ├── leaderboard.py
│       │   └── common.py
│       ├── api/
│       │   ├── deps.py
│       │   ├── router.py
│       │   └── v1/
│       │       ├── auth.py
│       │       ├── users.py
│       │       ├── problems.py
│       │       ├── submissions.py
│       │       ├── leaderboard.py
│       │       └── admin.py
│       ├── services/
│       │   ├── auth_service.py
│       │   ├── problem_service.py
│       │   ├── submission_service.py
│       │   ├── leaderboard_service.py
│       │   └── judge_queue_service.py
│       ├── repositories/
│       ├── tasks/
│       └── constants/
├── worker/
│   ├── pyproject.toml
│   └── app/
│       ├── worker.py
│       ├── config.py
│       ├── queue.py
│       ├── judge/
│       │   ├── dispatcher.py
│       │   ├── sandbox_client.py
│       │   ├── compilers.py
│       │   ├── executors.py
│       │   └── result_mapper.py
│       ├── adapters/
│       │   ├── db.py
│       │   └── redis.py
│       └── models/
├── scripts/
│   ├── init_db.sh
│   ├── seed_demo_data.py
│   ├── create_admin.py
│   └── reset_demo_env.sh
└── samples/
    ├── problems/
    │   ├── a-plus-b/
    │   └── max-of-three/
    └── submissions/
```

### 3.1 目录职责说明

- `frontend/`：所有展示层代码，面向评委演示。
- `backend/`：提供 REST API、认证、业务逻辑、数据库访问。
- `worker/`：独立判题进程，保证 API 服务不被耗时任务阻塞。
- `deploy/`：统一放 Dockerfile 与 Compose 文件，降低部署门槛。
- `scripts/`：初始化数据库、导入样例题、创建管理员等演示辅助脚本。
- `docs/`：沉淀架构说明、API 约定、演示脚本。
- `samples/`：用于快速导入演示题目和示例提交。

## 4. 数据库表设计

以下设计以“演示链路完整、实现成本可控”为优先。

### 4.1 `users`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | bigint | PK | 用户 ID |
| username | varchar(50) | unique, not null | 用户名 |
| email | varchar(100) | unique, not null | 邮箱 |
| password_hash | varchar(255) | not null | 密码哈希 |
| role | varchar(20) | not null, default `user` | `user` / `admin` |
| is_active | boolean | not null, default true | 是否可用 |
| created_at | timestamptz | not null | 创建时间 |
| updated_at | timestamptz | not null | 更新时间 |

说明：

- 演示版用 JWT 登录即可，不做复杂权限系统。
- 管理员通过 `role=admin` 区分。

### 4.2 `problems`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | bigint | PK | 题目 ID |
| slug | varchar(100) | unique, not null | URL 标识 |
| title | varchar(200) | not null | 题目标题 |
| difficulty | varchar(20) | not null | `easy` / `medium` / `hard` |
| description | text | not null | 题面描述 |
| input_description | text | null | 输入描述 |
| output_description | text | null | 输出描述 |
| samples | jsonb | not null | 样例输入输出 |
| hint | text | null | 提示 |
| source | varchar(200) | null | 来源 |
| time_limit_ms | integer | not null | 时间限制 |
| memory_limit_mb | integer | not null | 内存限制 |
| is_visible | boolean | not null, default true | 是否对普通用户可见 |
| created_by | bigint | FK -> users.id | 创建人 |
| created_at | timestamptz | not null | 创建时间 |
| updated_at | timestamptz | not null | 更新时间 |

说明：

- `samples` 用 `jsonb`，可以减少样例表复杂度。
- 题面富文本首期可先用 Markdown 字符串。

### 4.3 `problem_test_cases`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | bigint | PK | 测试点 ID |
| problem_id | bigint | FK -> problems.id | 所属题目 |
| order_index | integer | not null | 测试点顺序 |
| input_data | text | not null | 输入数据 |
| expected_output | text | not null | 标准输出 |
| is_sample | boolean | not null, default false | 是否样例点 |
| score | integer | not null, default 0 | 预留分值 |
| created_at | timestamptz | not null | 创建时间 |

说明：

- 演示版先将测试点明文保存在数据库，便于开发和演示。
- 生产版可迁移到对象存储或挂载文件。

### 4.4 `submissions`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | bigint | PK | 提交 ID |
| user_id | bigint | FK -> users.id | 提交用户 |
| problem_id | bigint | FK -> problems.id | 提交题目 |
| language | varchar(20) | not null | `cpp20` / `python311` |
| source_code | text | not null | 用户源码 |
| status | varchar(20) | not null | `queued` / `running` / `finished` |
| verdict | varchar(20) | null | `AC` / `WA` / `TLE` / `RE` / `CE` |
| total_time_ms | integer | null | 最大或累计耗时 |
| total_memory_kb | integer | null | 最大内存 |
| passed_count | integer | not null, default 0 | 通过测试点数 |
| test_case_count | integer | not null, default 0 | 测试点总数 |
| compiler_message | text | null | 编译错误信息 |
| error_message | text | null | 运行错误摘要 |
| submitted_at | timestamptz | not null | 提交时间 |
| judged_at | timestamptz | null | 判题完成时间 |

说明：

- `status` 表示流程状态，`verdict` 表示最终判题结论。
- 编译错误使用 `verdict=CE`，同时保留 `compiler_message`。

### 4.5 `submission_testcase_results`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | bigint | PK | 结果明细 ID |
| submission_id | bigint | FK -> submissions.id | 所属提交 |
| test_case_id | bigint | FK -> problem_test_cases.id | 所属测试点 |
| status | varchar(20) | not null | `AC` / `WA` / `TLE` / `RE` / `CE` |
| time_ms | integer | null | 当前测试点耗时 |
| memory_kb | integer | null | 当前测试点内存 |
| output_excerpt | text | null | 输出摘要 |
| error_message | text | null | 错误信息 |
| created_at | timestamptz | not null | 创建时间 |

说明：

- 结果页可以直接展示测试点明细。
- 若编译失败，可只生成一条伪测试点结果，或不生成明细，前端兼容两种情况。

### 4.6 `problem_statistics`

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | bigint | PK | 统计 ID |
| problem_id | bigint | FK -> problems.id, unique | 题目 |
| submission_count | integer | not null, default 0 | 总提交数 |
| accepted_count | integer | not null, default 0 | AC 数 |
| updated_at | timestamptz | not null | 更新时间 |

说明：

- 演示版排行榜和题目列表可以依赖预聚合统计，减轻查询压力。

### 4.7 `leaderboard_snapshots`（可选）

| 字段 | 类型 | 约束 | 说明 |
|---|---|---|---|
| id | bigint | PK | 快照 ID |
| board_type | varchar(20) | not null | 例如 `ac_count` |
| payload | jsonb | not null | 排行榜内容 |
| generated_at | timestamptz | not null | 生成时间 |

说明：

- 演示版可以先不建此表，直接实时聚合或缓存 Redis。
- 如果评审现场需要更稳的展示效果，可以保留快照方案。

## 5. 关键业务规则

### 5.1 用户与权限

- 普通用户可以注册、登录、查看公开题目、提交代码、查看自己的提交结果。
- 管理员可以新增、编辑、隐藏题目，维护测试点。

### 5.2 判题规则

- C++20：编译命令使用 `g++ -std=c++20 -O2`。
- Python 3.11：直接解释执行。
- 每个测试点独立判定。
- 首个非 AC 测试点可直接提前终止，以降低演示复杂度。
- 最终结论优先级建议：
  - `CE` 优先于全部运行结果。
  - 运行阶段按首个失败类型返回：`WA` / `TLE` / `RE`。
  - 全部通过则 `AC`。

### 5.3 排行榜规则

演示版建议采用简单规则：

- 按用户 `AC` 题目数降序排序。
- 若相同，则按首次 AC 时间升序排序。
- 只统计每个用户每题第一次 AC。

这样实现简单，展示效果明确。

## 6. REST API 设计

统一前缀：`/api/v1`

认证方式：

- 登录后返回 JWT access token
- 前端通过 `Authorization: Bearer <token>` 访问受保护接口

### 6.1 认证模块

#### `POST /api/v1/auth/register`

功能：用户注册

请求体：

```json
{
  "username": "alice",
  "email": "alice@example.com",
  "password": "12345678"
}
```

响应：

```json
{
  "id": 1,
  "username": "alice",
  "email": "alice@example.com"
}
```

#### `POST /api/v1/auth/login`

功能：用户登录

请求体：

```json
{
  "username": "alice",
  "password": "12345678"
}
```

响应：

```json
{
  "access_token": "jwt-token",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "username": "alice",
    "role": "user"
  }
}
```

#### `GET /api/v1/auth/me`

功能：获取当前登录用户信息

### 6.2 题目模块

#### `GET /api/v1/problems`

功能：分页获取题目列表

查询参数：

- `page`
- `page_size`
- `keyword`
- `difficulty`

响应示例：

```json
{
  "items": [
    {
      "id": 1,
      "slug": "a-plus-b",
      "title": "A + B Problem",
      "difficulty": "easy",
      "time_limit_ms": 1000,
      "memory_limit_mb": 128,
      "accepted_count": 20,
      "submission_count": 36
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 10
}
```

#### `GET /api/v1/problems/{problem_id}`

功能：获取题目详情

返回字段包含：

- 题面
- 输入输出说明
- 样例
- 时空限制

### 6.3 提交与判题模块

#### `POST /api/v1/submissions`

功能：提交代码

请求体：

```json
{
  "problem_id": 1,
  "language": "cpp20",
  "source_code": "#include <bits/stdc++.h>\nusing namespace std;\nint main() { int a,b; cin>>a>>b; cout<<a+b; }"
}
```

响应：

```json
{
  "submission_id": 1001,
  "status": "queued"
}
```

#### `GET /api/v1/submissions`

功能：获取当前用户提交列表

查询参数：

- `page`
- `page_size`
- `problem_id`
- `verdict`

#### `GET /api/v1/submissions/{submission_id}`

功能：获取提交详情和最终结果

响应字段建议包括：

- 提交基础信息
- 题目标题
- 语言
- 当前状态
- 最终 verdict
- 编译信息
- 每个测试点结果

#### `GET /api/v1/submissions/{submission_id}/status`

功能：轻量轮询接口，用于结果页轮询判题状态

响应示例：

```json
{
  "submission_id": 1001,
  "status": "running",
  "verdict": null
}
```

### 6.4 排行榜模块

#### `GET /api/v1/leaderboard`

功能：获取排行榜

查询参数：

- `limit`

响应示例：

```json
{
  "items": [
    {
      "rank": 1,
      "user_id": 2,
      "username": "alice",
      "accepted_problem_count": 12,
      "total_submission_count": 25
    }
  ],
  "generated_at": "2026-03-23T18:00:00+08:00"
}
```

### 6.5 管理后台模块

#### `POST /api/v1/admin/problems`

功能：创建题目

#### `PUT /api/v1/admin/problems/{problem_id}`

功能：更新题目

#### `GET /api/v1/admin/problems/{problem_id}`

功能：获取题目管理详情

#### `POST /api/v1/admin/problems/{problem_id}/test-cases`

功能：新增测试点

#### `PUT /api/v1/admin/test-cases/{test_case_id}`

功能：更新测试点

#### `DELETE /api/v1/admin/test-cases/{test_case_id}`

功能：删除测试点

#### `GET /api/v1/admin/submissions`

功能：管理员查看全站提交记录

## 7. 前端页面设计

首期页面建议控制在演示需要的最小闭环：

1. 登录页
2. 注册页
3. 首页 / 题目列表页
4. 题目详情页
5. 提交记录页
6. 判题结果详情页
7. 排行榜页
8. 管理后台题目列表页
9. 管理后台题目编辑页
10. 管理后台测试点管理页

## 8. Docker Compose 服务设计

建议在 `docker-compose.yml` 中定义以下服务：

1. `web`
2. `api`
3. `worker`
4. `db`
5. `redis`

运行关系：

- `web` 调用 `api`
- `api` 连接 `db` 和 `redis`
- `worker` 连接 `db` 和 `redis`
- `worker` 使用 Docker socket 或 Docker SDK 启动沙箱容器

注意：

- 演示版需要优先跑通，因此判题沙箱可以先由 `worker` 调起一次性容器。
- 后续如需增强安全性，再补 seccomp、cgroups、更严格的只读挂载。

## 9. 开发步骤清单

建议按下面顺序推进，确保每一步都能独立验证。

### Phase 1：项目骨架与基础环境

1. 初始化 monorepo 目录。
2. 创建 React + Vite + Tailwind 前端骨架。
3. 创建 FastAPI 后端骨架。
4. 创建 Worker 骨架。
5. 编写 Docker Compose，拉起 PostgreSQL、Redis、API、Web、Worker。
6. 准备 `.env.example` 与基础 README。

验收标准：

- `docker compose up --build` 可以启动核心服务。
- 前端和后端健康检查通过。

### Phase 2：用户认证与基础页面

1. 完成用户注册、登录、JWT 认证。
2. 前端接入登录态存储。
3. 完成导航栏、登录页、注册页。

验收标准：

- 用户可以注册并登录。
- 前端能识别当前用户角色。

### Phase 3：题目与后台管理

1. 完成题目列表与题目详情接口。
2. 完成管理员创建题目、维护测试点接口。
3. 完成后台管理页面。
4. 导入 2 到 3 道演示题。

验收标准：

- 普通用户可以浏览题目。
- 管理员可以新增题目和测试点。

### Phase 4：提交与异步判题

1. 完成提交接口与提交记录表。
2. Redis 接入任务队列。
3. Worker 拉取任务并调用 Docker 沙箱。
4. 完成 C++20 / Python 3.11 判题。
5. 回写 AC / WA / TLE / RE / CE 结果。

验收标准：

- 用户提交代码后可看到状态从 `queued` 到 `running` 到 `finished`。
- 可展示至少 5 种判题结果。

### Phase 5：结果页与排行榜

1. 完成提交详情页与轮询状态接口。
2. 展示测试点级别判题结果。
3. 完成排行榜接口与前端页面。

验收标准：

- 可以完整演示“提交代码 -> 查看结果 -> 查看排行榜”。

### Phase 6：打磨演示体验

1. 补充样例数据与种子脚本。
2. 补充 demo script。
3. 优化 README、架构图、演示截图。
4. 优化页面视觉表现和加载状态。

验收标准：

- 评委可以按 README 在较短时间内完成本地运行。
- 演示流程顺滑，页面信息完整。

## 10. 演示优先的实现策略

为保证项目先跑通，建议采取以下策略：

1. 首期只做 JWT access token，不引入 refresh token。
2. 首期只支持公开题目，不做比赛模式。
3. 首期只支持标准输入输出，不做特殊判题和交互题。
4. 首期测试点保存在数据库，避免额外文件管理复杂度。
5. 首期结果页使用轮询，不引入 WebSocket。
6. 首期排行榜用简单 AC 数规则，避免复杂赛制逻辑。
7. 首期后台管理只覆盖题目和测试点，不做用户管理。

## 11. 后续扩展方向

在演示版完成后，可继续扩展：

1. 比赛模式与榜单冻结。
2. 代码查重。
3. 多语言扩展，如 Java、Go。
4. 题目标签、题单、收藏。
5. WebSocket 实时判题推送。
6. 更严格的沙箱隔离与资源限制。
