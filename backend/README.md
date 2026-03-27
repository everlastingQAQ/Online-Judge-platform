# Backend

后端负责 API、认证、业务逻辑、数据库持久化、题目导入导出、判题调度和部分缓存逻辑。技术栈是 `FastAPI + SQLAlchemy + Alembic + PostgreSQL + Redis`。

## 后端现在负责什么

### 业务接口

当前接口按模块划分在 [backend/app/api/endpoints](/home/everlasting/Online_judge_platform/backend/app/api/endpoints)：

- `auth.py`：注册、登录、当前用户
- `problems.py`：题库列表、题目详情
- `submissions.py`：提交创建、提交列表、提交详情
- `contests.py`：比赛列表、比赛详情、报名、榜单、比赛内提交
- `leaderboard.py`：总排行榜
- `profile.py`：个人主页与设置
- `blogs.py`：博客列表、详情、编辑
- `problem_discussion.py`：题目讨论
- `avatars.py`：默认头像本地缓存接口
- `admin*.py`：后台管理接口
- `judge.py` / `admin_judge.py`：判题相关管理和状态接口

### 业务服务

主要服务在 [backend/app/services](/home/everlasting/Online_judge_platform/backend/app/services)：

- `submission_service.py`：提交生命周期管理
- `judge_queue_service.py`：Redis 队列与心跳
- `judge0_service.py`：Judge0 multi-file 判题
- `docker_judge_service.py`：本地 Docker 判题保留路径
- `contest_service.py`：比赛详情、榜单、快照缓存
- `leaderboard_service.py`：总排行榜计算
- `problem_service.py`：题库列表、标签筛选、状态计算
- `admin_problem_service.py`：后台题目管理
- `avatar_service.py`：用户名头像本地缓存
- `problem_package_service.py`：题包导入导出

### 数据模型

主要模型在 [backend/app/models](/home/everlasting/Online_judge_platform/backend/app/models)：

- 用户、角色、资料
- 题目、测试点、样例、讨论、博客
- 提交、判题结果
- 比赛、报名、榜单快照
- 结构化题目标签：
  - `problem_tag.py`
  - `problem_tag_assignment.py`

## 当前实现里的重点

### 1. Judge0 multi-file 判题

当前默认判题后端是 Judge0。相比“每个测试点单独提交”的做法，现在采用的是：

- 一次提交打包源码、脚本和全部测试数据
- 一次编译，整题测试
- 后端再解析每个测试点结果并写入数据库

这样可以明显降低编译重复开销。

### 2. 结构化题目标签

题目标签不再主要依赖 `tags_raw` 直接查 JSON。当前主路径已经切到关系表：

- [problem_tag.py](/home/everlasting/Online_judge_platform/backend/app/models/problem_tag.py)
- [problem_tag_assignment.py](/home/everlasting/Online_judge_platform/backend/app/models/problem_tag_assignment.py)

这样题库筛选、标签下拉和后台编辑都更稳定。

### 3. 榜单快照缓存

比赛榜单在 [contest_service.py](/home/everlasting/Online_judge_platform/backend/app/services/contest_service.py) 中做了短期快照缓存，公开榜单优先读缓存，过期后才重新计算。

### 4. 头像本地缓存

默认头像仍然按用户名从 `minecraftpfp.com` 生成，但后端会把头像抓到本地缓存目录，避免排行榜页面每次都等待外网。

## 目录结构

```text
backend/
├── alembic/                数据库迁移
├── app/
│   ├── api/                接口与路由
│   ├── core/               配置、鉴权、通用工具
│   ├── db/                 Session 与基础数据库对象
│   ├── middleware/         限流等中间件
│   ├── models/             ORM 模型
│   ├── schemas/            Pydantic 模型
│   └── services/           业务服务
├── scripts/                导入导出、压测、清理脚本
├── Dockerfile
├── alembic.ini
└── .env.compose.example
```

## 本地开发

### 安装依赖

```bash
cd /home/everlasting/Online_judge_platform/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 环境变量

```bash
cp .env.compose.example .env.compose
```

关键配置见 [backend/.env.compose.example](/home/everlasting/Online_judge_platform/backend/.env.compose.example)，其中比较重要的有：

- `APP_SERVER_WORKERS`
- `POSTGRES_*`
- `JWT_SECRET_KEY`
- `REDIS_*`
- `JUDGE_BACKEND`
- `JUDGE0_*`
- `CONTEST_LEADERBOARD_CACHE_SECONDS`
- `PUBLIC_UPLOAD_DIR`

### 初始化演示环境

```bash
bash scripts/reset_demo_postgres.sh
alembic upgrade head
python scripts/create_admin.py
python scripts/seed_demo_data.py
```

### 启动 API

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

在 Compose 环境中，后端默认以多 worker 方式启动：

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers ${APP_SERVER_WORKERS}
```

## 常用脚本

### 数据与题目

- `create_admin.py`
- `create_super_admin.py`
- `seed_demo_data.py`
- `import_problem_packages.py`
- `export_problem_packages.py`
- `convert_qduoj_dump.py`
- `dedupe_problems.py`
- `cleanup_problem_tags.py`

### 资源清理与修复

- `replace_missing_problem_images.py`
- `rewrite_problem_image_urls.py`

### 压测

[benchmark_judge_speed.py](/home/everlasting/Online_judge_platform/backend/scripts/benchmark_judge_speed.py) 支持：

- 登录并获取 token
- 通过 `problem-id` 或 `problem-ref` 定位题目
- 并发发起真实提交
- 轮询直到评测结束
- 输出吞吐、平均耗时、P95/P99、verdict 分布
- 对 `429/503` 做退避重试

## 测试与检查

常用检查方式：

```bash
python3 -m py_compile app/main.py
pytest
```

如果只是改了局部功能，也建议最少跑对应测试文件。
