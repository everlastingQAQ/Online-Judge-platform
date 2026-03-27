# Online Judge Platform

一个面向校内训练、周赛和持续运营场景的在线评测系统。当前仓库已经具备从题库管理、比赛管理、提交判题到榜单展示的完整闭环，并且默认以 `Docker Compose + Judge0` 的方式部署。

## 项目概览

- 前端：React + Vite + Tailwind CSS + CodeMirror
- 后端：FastAPI + SQLAlchemy + Alembic
- 数据库：PostgreSQL
- 队列与缓存：Redis
- 判题执行：
  - 主路径：Judge0 multi-file submission
  - 保留能力：本地 Docker 沙箱判题
- 部署：Docker Compose

项目当前已经覆盖的主要功能：

- 用户注册、登录、JWT 鉴权、个人资料与设置
- 题库列表、题目详情、代码提交、提交记录、提交详情
- 结构化题目标签、难度筛选、状态筛选、题目讨论
- 比赛列表、比赛详情、报名、参赛名单、比赛内提交、比赛榜单
- 全站排行榜、比赛排行榜、榜单快照缓存
- 博客列表、博客详情、博客编辑
- 管理后台：
  - 题目管理、测试点维护、批量导题导出
  - 比赛管理、题目编排、榜单快照
  - 用户管理、批量导入、批量生成、删除用户
  - 判题配置管理

## 仓库结构

```text
Online_judge_platform/
├── backend/                 FastAPI 后端、数据库模型、业务服务、脚本
├── frontend/                React 前端
├── worker/                  Redis 判题 worker
├── deploy/                  Compose 部署、Judge0 配置、迁移脚本
├── docs/                    架构、回归、项目总结等文档
└── problem_packages/        题目导入导出目录（默认忽略生成内容）
```

更细的说明见：

- [后端说明](/home/everlasting/Online_judge_platform/backend/README.md)
- [前端说明](/home/everlasting/Online_judge_platform/frontend/README.md)
- [Worker 说明](/home/everlasting/Online_judge_platform/worker/README.md)
- [Judge0 多机说明](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/README.md)
- [架构文档](/home/everlasting/Online_judge_platform/docs/architecture.md)
- [项目总结](/home/everlasting/Online_judge_platform/docs/project-summary.md)

## 当前实现里的几个关键点

### 1. Judge0 multi-file 判题链路

项目当前的主判题路径不是“每个测试点一次 Judge0 提交”，而是：

- 后端把源码、编译脚本、运行脚本、测试数据和 `judge_runner.py` 一起打包
- 使用 Judge0 的 multi-file 模式完成一次整题提交
- 在一次编译后完成整题测试，减少重复编译开销

对应实现主要在：

- [judge0_service.py](/home/everlasting/Online_judge_platform/backend/app/services/judge0_service.py)
- [worker/run_worker.py](/home/everlasting/Online_judge_platform/worker/run_worker.py)

### 2. Worker 稳定性处理

当前 worker 具备这些防护：

- 启动时恢复未完成提交
- 持续写入心跳，避免长任务时前端误判离线
- 每个提交在独立子进程里执行
- 子进程超时后自动终止并按配置重试

### 3. 比赛与榜单性能优化

当前已经做了：

- 比赛榜单快照缓存
- 提交详情退避轮询，而不是固定 2 秒轮询
- 结构化题目标签，避免题库筛选时全表扫 JSON
- 默认头像本地缓存，保留与 `minecraftpfp.com` 一致的用户名头像语义

## 推荐启动方式

### 1. 准备环境变量

```bash
cd /home/everlasting/Online_judge_platform
cp -n backend/.env.compose.example backend/.env.compose
```

### 2. 准备公开上传目录

```bash
mkdir -p /srv/oj/public_upload
mkdir -p /tmp/oj_runner
```

### 3. 启动整套服务

```bash
cd /home/everlasting/Online_judge_platform/deploy
docker compose up -d --build
```

默认服务：

- Frontend: `http://127.0.0.1:5173`
- Backend API: `http://127.0.0.1:8003/api`
- Swagger: `http://127.0.0.1:8003/docs`
- Judge0: `http://127.0.0.1:2358`
- PostgreSQL: `127.0.0.1:5433`

## 常用脚本

后端脚本在 [backend/scripts](/home/everlasting/Online_judge_platform/backend/scripts)：

- `seed_demo_data.py`：导入演示题目、比赛和管理员
- `import_problem_packages.py`：从目录题包批量导题
- `export_problem_packages.py`：导出题目为目录题包
- `convert_qduoj_dump.py`：把旧数据转换为当前题包格式
- `benchmark_judge_speed.py`：通过公开 API 压测评测速度
- `cleanup_problem_tags.py`：清洗旧的题目标签数据

## 压测说明

项目自带压测脚本 [benchmark_judge_speed.py](/home/everlasting/Online_judge_platform/backend/scripts/benchmark_judge_speed.py)，用于从公开提交接口做端到端压测。它支持：

- 用账号登录后自动拿 token
- 通过 `problem_id` 或 `problem_ref` 定位题目
- 并发发起多次真实提交
- 轮询直到出结果
- 输出平均耗时、P95、P99、吞吐、verdict 分布
- 遇到 `429/503` 自动退避重试

推荐在 backend 容器内运行。

## Git 与运行时目录

仓库已经处理好了运行时生成内容：

- `problem_packages/` 保留 `.gitkeep`，生成内容默认忽略
- `deploy/data/upload/avatars/` 和 `deploy/data/upload/avatars/minecraft/` 保留目录占位
- 题包、上传文件、头像缓存、SQL 数据不会默认进仓库

如果你准备提交代码，先看：

```bash
git status
```

## 当前更适合的使用场景

基于仓库当前实现，更推荐这样使用：

- 校内训练平台
- 50~100 人规模的周赛或训练赛
- 支持持续加题、持续运营和后台维护

如果目标再往上走，例如更大规模正式比赛，下一步最值得投入的是：

- Judge0 多机集群
- 更多数据库索引与缓存
- 更细的后台限流与静态资源缓存
