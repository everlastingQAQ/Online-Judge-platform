# Backend

教学版 OJ 的后端与判题分发层，当前已经支持 Redis 队列、独立 worker 和 Docker 沙箱最小真实判题闭环。

## 已实现内容

- FastAPI 应用入口
- PostgreSQL 连接配置
- Redis 判题队列配置
- SQLAlchemy 会话管理
- Alembic 迁移配置
- `User` 模型
- `Problem` / `TestCase` / `Submission` / `JudgeResult` 模型
- 健康检查接口 `GET /api/health`
- 用户注册接口 `POST /api/auth/register`
- 用户登录接口 `POST /api/auth/login`
- JWT 鉴权基础能力
- `GET /api/auth/me` 示例受保护接口
- 题目列表与详情接口
- 比赛列表、比赛详情、比赛报名、报名名单、比赛内我的提交、比赛排行榜接口
- 提交创建、全站提交、我的提交、提交详情接口
- 比赛内提交校验、报名校验、封榜基础逻辑与揭榜/解封
- 报名名单导出与历史榜单快照导出
- Docker 沙箱最小真实判题链路
- DOMjudge 真实判题集成骨架
- 管理员批量导题 / 导出题目与测试点

## 目录结构

```text
backend/
├── .env.example
├── Dockerfile
├── README.md
├── requirements.txt
├── alembic.ini
├── alembic/
│   ├── env.py
│   ├── script.py.mako
│   └── versions/
└── app/
    ├── main.py
    ├── core/
    ├── db/
    ├── models/
    ├── schemas/
    ├── api/
    └── services/
```

## 本地运行

1. 进入目录：

```bash
cd backend
```

2. 创建虚拟环境并安装依赖：

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

3. 准备环境变量：

```bash
cp .env.example .env
```

4. 使用固定演示数据库配置重建 PostgreSQL：

```bash
bash scripts/reset_demo_postgres.sh
```

固定演示库账号：

- `POSTGRES_DB=oj_demo`
- `POSTGRES_USER=oj_demo_user`
- `POSTGRES_PASSWORD=oj_demo_pass_2026`
- `CORS_ORIGINS_RAW=http://127.0.0.1:5173,http://localhost:5173`
- `CORS_ORIGIN_REGEX=https?://(localhost|127\.0\.0\.1)(:\d+)?$`

5. 执行迁移：

```bash
alembic upgrade head
```

6. 创建管理员账号并导入演示题目：

```bash
python scripts/create_admin.py
python scripts/seed_demo_data.py
```

也可以从目录题包批量导入：

```bash
python scripts/import_problem_packages.py /path/to/problem-packages --upsert
```

默认管理员账号：

- 用户名：`admin`
- 密码：`admin123456`
- 身份：`管理员（super 管理员）`

7. 启动 API：

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

8. 启动 Redis：

```bash
docker run -d --name oj-redis -p 6379:6379 redis:7
```

9. 启动 Worker：

```bash
cd /home/everlasting/Online_judge_platform
source backend/.venv/bin/activate
python worker/run_worker.py
```

## 目录题包格式

项目现在支持并默认使用这种题目目录格式：

```text
some-root/
└── one-problem/
    ├── problem.json
    └── testcase/
        ├── 1.in
        ├── 1.out
        ├── 2.in
        └── 2.out
```

其中 `problem.json` 至少包含这些字段：

- `title`
- `description`
- `input_description`
- `output_description`
- `test_case_score`
- `time_limit`
- `memory_limit`

兼容字段：

- `display_id`
- `slug`
- `domjudge_problem_id`
- `difficulty`
- `tags`
- `samples`
- `hint`

相关脚本：

- `python scripts/import_problem_packages.py /path/to/root --upsert`
- `python scripts/export_problem_packages.py /path/to/output --clean`
- `python scripts/convert_qduoj_dump.py /path/to/oj_problem.sql /path/to/test_case /path/to/output --clean`

内置示例题也已经迁到 [problem_packages](/home/everlasting/Online_judge_platform/backend/problem_packages)。

## 关键环境变量

数据库与鉴权：

- `POSTGRES_HOST`
- `POSTGRES_PORT`
- `POSTGRES_DB`
- `POSTGRES_USER`
- `POSTGRES_PASSWORD`
- `JWT_SECRET_KEY`
- `ACCESS_TOKEN_EXPIRE_MINUTES`

判题队列：

- `REDIS_HOST`
- `REDIS_PORT`
- `REDIS_DB`
- `JUDGE_QUEUE_NAME`

判题链路：

- `JUDGE_BACKEND`
- `JUDGE_DOCKER_BINARY`
- `JUDGE_WORKDIR_ROOT`
- `JUDGE_DOCKER_CPP_IMAGE`
- `JUDGE_DOCKER_PYTHON_IMAGE`
- `JUDGE_COMPILE_TIMEOUT_SECONDS`
- `JUDGE_RUN_EXTRA_TIMEOUT_SECONDS`
- `JUDGE_RUNS_PER_TESTCASE`
- `JUDGE_MAX_RETRY_ATTEMPTS`
- `JUDGE_MEMORY_LIMIT_MB_DEFAULT`
- `JUDGE_RUNNER_CPUS`
- `JUDGE_RUNNER_PIDS_LIMIT`
- `JUDGE_RUNNER_NOFILE_LIMIT`
- `JUDGE_RUNNER_UID`
- `JUDGE_RUNNER_GID`
- `JUDGE_RUNNER_TMPFS_SIZE_MB`
- `JUDGE_SECCOMP_PROFILE_PATH`

默认情况下，`JUDGE_RUNS_PER_TESTCASE=3`，也就是每个测试点会重复运行 3 次，并取其中最慢的一次作为该测试点耗时。

## 如何通过 /docs 验证真实判题

1. 调用 `POST /api/auth/register` 注册账号。
2. 调用 `POST /api/auth/login` 获取 `access_token`。
3. 点击 Swagger 页面右上角 `Authorize`，填入 `Bearer <token>`。
4. 调用 `GET /api/problems`，确认已经有题目数据。
5. 确认 Redis 和 worker 已启动。
6. 调用 `POST /api/submissions` 创建提交。
7. 立即调用 `GET /api/submissions/{id}`，状态应为 `PENDING` 或 `RUNNING`。
8. 等待 worker 完成编译和执行后，状态应变为 `AC / WA / TLE / RE / CE`，同时可以看到真实 `judge_results`。

## Docker 运行

在 `backend/` 下可以直接构建镜像：

```bash
docker build -t oj-backend .
```

然后用环境变量运行容器，或在后续通过 `docker compose` 与 PostgreSQL 一起编排。

## 默认接口

- `GET /api/health`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/problems`
- `GET /api/problems/{id}`
- `GET /api/contests`
- `GET /api/contests/{id}`
- `POST /api/contests/{id}/register`
- `GET /api/contests/{id}/my-submissions`
- `GET /api/contests/{id}/leaderboard`
- `GET /api/leaderboard`
- `POST /api/submissions`
- `GET /api/submissions/{id}`
- `GET /api/submissions/my`
- `GET /api/profile/me`
- `GET /api/admin/problems`
- `GET /api/admin/problems/export`
- `POST /api/admin/problems/import`
- `POST /api/admin/problems`
- `GET /api/admin/problems/{id}/export`
- `GET /api/admin/problems/{id}`
- `PUT /api/admin/problems/{id}`
- `DELETE /api/admin/problems/{id}`
- `POST /api/admin/problems/{id}/test-cases`
- `PUT /api/admin/test-cases/{id}`
- `DELETE /api/admin/test-cases/{id}`
- `GET /api/admin/contests`
- `POST /api/admin/contests`
- `GET /api/admin/contests/{id}`
- `PUT /api/admin/contests/{id}`
- `POST /api/admin/contests/{id}/release-scoreboard`
- `POST /api/admin/contests/{id}/relock-scoreboard`
- `GET /api/admin/contests/{id}/participants/export`
- `GET /api/admin/contests/{id}/scoreboard-snapshots/{snapshot_id}/export`
- `DELETE /api/admin/contests/{id}`

## Docker Runner 说明

当前版本已经改为本地 worker + Docker 沙箱判题。

当前行为如下：

- 创建提交后，backend 将任务压入 Redis
- worker 消费任务后将 `Submission.status` 更新为 `RUNNING`
- Python 先做语法检查，C++20 先做编译
- 编译失败返回 `CE`
- 逐测试点在 Docker 容器中执行，超时返回 `TLE`
- 非零退出返回 `RE`
- 输出不一致返回 `WA`
- 全部通过返回 `AC`
- 每个测试点默认执行 `3` 次，时间和内存取平均值
- worker 对可重试的基础设施错误会自动重试，默认 `2` 次

当前是“最小真实判题闭环”，还没有实现更严格的 seccomp、cgroup 精细统计和多机调度。

当前已经启用的基础沙箱安全边界：

- 容器内以非 root 用户运行，默认 `uid/gid=65534`
- `--network none` 禁网
- `--cap-drop ALL` 清空 Linux capabilities
- `--security-opt no-new-privileges:true` 禁止提权
- 根文件系统只读
- `/tmp` 和 `/run` 使用独立 `tmpfs`
- 限制 `memory`、`memory-swap`、`cpus`、`pids-limit`
- 限制文件句柄数 `nofile`
- 支持自定义 `seccomp` profile

相关配置项：

- `JUDGE_DOCKER_BINARY`
- `JUDGE_RUNNER_UID`
- `JUDGE_RUNNER_GID`
- `JUDGE_RUNNER_PIDS_LIMIT`
- `JUDGE_RUNNER_NOFILE_LIMIT`
- `JUDGE_RUNNER_TMPFS_SIZE_MB`
- `JUDGE_SECCOMP_PROFILE_PATH`

仓库已提供一份 starter `seccomp` profile：

- [deploy/seccomp/oj-runner-seccomp.json](/home/everlasting/Online_judge_platform/deploy/seccomp/oj-runner-seccomp.json)

这是一份保守的 deny-list 版本，先拦截一批明显不该暴露给判题代码的高风险 syscall，同时尽量不破坏当前 C++20 / Python 3.11 的基础通过率。它不是最终的严格白名单版。

默认情况下，当前项目不会强制启用这份 profile，避免因为宿主机 Docker daemon 的路径可见性差异导致正常提交被误判成环境型 `RE`。需要时再手动开启。

本地 worker 启用方式：

```env
JUDGE_SECCOMP_PROFILE_PATH=/home/everlasting/Online_judge_platform/deploy/seccomp/oj-runner-seccomp.json
```

说明：

- 本地 worker 默认读取 `docker`，也支持通过 `JUDGE_DOCKER_BINARY` 指定 Docker CLI 的绝对路径
- 必须填写宿主机上的绝对路径，因为真正读取 seccomp 文件的是宿主机 Docker daemon
- 如果你确认当前宿主机 Docker daemon 能直接访问该路径，再手动设置 `JUDGE_SECCOMP_PROFILE_PATH`
- 如果仓库不在 `/home/everlasting/Online_judge_platform`，请改成你自己的实际绝对路径

判题回归样例见：

- [docs/judge-regression.md](/home/everlasting/Online_judge_platform/docs/judge-regression.md)

## DOMjudge 集成说明

当前后端仍保留一版 DOMjudge 集成骨架，但默认关闭。

接入方式：

- 保持 `DOMJUDGE_ENABLED=false` 时，仍然使用当前的本地假判题链路
- 将 `DOMJUDGE_ENABLED=true` 后，提交会改为通过 DOMjudge Contest API 提交并轮询判题结果

当前配置项：

- `DOMJUDGE_BASE_URL`
- `DOMJUDGE_USERNAME`
- `DOMJUDGE_PASSWORD`
- `DOMJUDGE_CONTEST_ID`
- `DOMJUDGE_LANGUAGE_CPP20`
- `DOMJUDGE_LANGUAGE_PYTHON311`

当前约定：

- 本地 `Problem.domjudge_problem_id` 若为空，则回退使用 `Problem.slug` 作为 DOMjudge 的 `problem_id`
- 本地 `Submission.external_submission_id` 保存 DOMjudge 返回的提交 ID
- DOMjudge 的逐测试点 `runs` 会被同步到本地 `JudgeResult`

说明：

- 这一步是“开始接入”，不是最终完成版
- 真实联调前，需要你先准备好可用的 DOMjudge 实例、contest、problem、language 和 API 账号

## 当前 OJ 核心模型

- `Problem`：题目基础信息、题面、时空限制、样例
- `TestCase`：题目测试点
- `Contest`：比赛元数据、起止时间、发布状态
- `ContestProblem`：比赛与题目的有序关联
- `Submission`：用户提交记录
- `JudgeResult`：每个测试点的判题结果

## 管理后台现状

当前已经补齐最小管理员后端闭环：

- 管理员身份校验
- 题目批量导入
- 题目批量导出
- 单题导出
- 题目创建
- 题目更新
- 题目删除
- 测试点创建
- 测试点更新
- 测试点删除
- 比赛创建
- 比赛更新
- 比赛删除
- 比赛题目编排

## 排行榜现状

当前已经提供两类排行榜：

- `GET /api/leaderboard`
- `GET /api/contests/{id}/leaderboard`

全站榜规则：

- 按用户 AC 题目数降序
- 若 AC 题目数相同，则按总提交数升序

比赛榜规则：

- 仅统计 `Submission.contest_id` 属于该比赛的提交
- 比赛提交前要求用户先报名
- 按解题数降序
- 解题数相同时按罚时升序排序
- 罚时由每题首次 AC 时间分钟数与错误提交罚时组成
- 封榜后按照封榜前可见提交计算排名
- 封榜后的未知状态会显示为冻结状态，直到管理员揭榜

## 常见故障排查

- `Judge queue is currently unavailable`
  - 优先检查 Redis 是否启动，以及 backend 到 Redis 的连接是否正常。
- `Docker CLI not found in worker environment`
  - 检查 `JUDGE_DOCKER_BINARY` 或 worker 容器内 Docker CLI 挂载。
- `permission denied while trying to connect to the docker API`
  - 检查本地用户 Docker 权限或 compose worker 的 socket 挂载。
- `invalid mount config for type "bind"`
  - 检查 `JUDGE_WORKDIR_ROOT` 对宿主机 Docker daemon 是否真实存在，例如 `/tmp/oj_runner`。

状态枚举当前支持：

- `PENDING`
- `RUNNING`
- `AC`
- `WA`
- `TLE`
- `RE`
- `CE`

## 后续建议

下一步建议继续补：

- 判题 Worker 和 Redis 队列
- 管理员题目与测试点维护接口
- 排行榜接口
- 示例题目种子数据
