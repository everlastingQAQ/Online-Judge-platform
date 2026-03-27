# Online Judge Platform

面向大学生设计大赛和后续持续迭代的 OJ（Online Judge）系统。

## 项目目标

本项目当前优先追求三件事：

1. 能快速跑起来。
2. 核心链路完整。
3. 结构清晰，便于继续迭代。

计划覆盖的核心能力：

- 用户注册 / 登录
- 题目列表与题目详情
- 在线代码提交
- 判题结果查看
- 全站排行榜与比赛排行榜
- 管理员管理题目和测试点
- 管理员管理比赛与题目编排
- 支持 C++20 与 Python 3.11
- 支持 AC / WA / TLE / RE / CE 五种基础判题结果

## 固定技术栈

- Frontend: React + Vite + Tailwind CSS
- Backend: FastAPI + SQLAlchemy
- Database: PostgreSQL
- Cache / Queue: Redis
- Worker: Python
- Execution Sandbox: Docker
- Deployment: Docker Compose

## 当前阶段

当前仓库已完成：

- 用户注册 / 登录 / JWT 鉴权
- 题目列表、题目详情、在线提交
- Redis 队列 + Worker + Docker 沙箱真实判题
- `AC / WA / TLE / RE / CE` 五种基础判题结果
- 提交记录、提交详情、个人主页、全站排行榜
- 比赛列表、比赛详情、比赛报名、报名名单、比赛排行榜、比赛内提交
- 比赛内题目完成状态、基础封榜逻辑与揭榜/解封
- 报名名单导出与历史榜单快照导出
- 管理员题目管理、测试点管理、批量导题/导出
- 管理员比赛管理、题目编排、封榜时间设置
- DOMjudge 作为外部判题引擎的接入骨架

详细内容见：

- [架构设计文档](/home/everlasting/Online_judge_platform/docs/architecture.md)
- [判题回归清单](/home/everlasting/Online_judge_platform/docs/judge-regression.md)
- [starter seccomp profile](/home/everlasting/Online_judge_platform/deploy/seccomp/oj-runner-seccomp.json)
- [Ubuntu 部署说明](/home/everlasting/Online_judge_platform/deploy/DEPLOY_UBUNTU.md)
- [后端说明](/home/everlasting/Online_judge_platform/backend/README.md)
- [前端说明](/home/everlasting/Online_judge_platform/frontend/README.md)

## 一键启动

当前仓库已经提供本地联调用的 compose 编排，包含：

- `frontend`
- `backend`
- `postgres`
- `redis`
- `worker`

启动命令：

```bash
cd deploy
cp -n ../backend/.env.compose.example ../backend/.env.compose
mkdir -p /tmp/oj_runner
docker compose up --build
```

默认访问地址：

- Frontend: `http://127.0.0.1:5173`
- Backend: `http://127.0.0.1:8003`
- API Docs: `http://127.0.0.1:8003/docs`
- PostgreSQL: `127.0.0.1:5433`
- Redis: compose 内部网络使用 `redis:6379`，默认不对宿主机暴露端口

说明：

- backend 容器启动时会自动执行迁移
- backend 容器启动时会自动创建默认管理员账号
- backend 容器启动时会自动导入演示题目和比赛数据
- worker 会消费 Redis 判题队列，并通过 Docker socket 启动沙箱容器执行代码
- compose 版本当前主要面向本地开发和联调

默认管理员账号：

- 用户名：`admin`
- 密码：`admin123456`

## 推到 GitHub 前

这个仓库已经加了 `.gitignore`，默认不会把本地数据、备份包、测试点压缩包、图片备份和真实环境变量一起上传。

当前默认会忽略：

- `backend/.env`
- `frontend/.env`
- `deploy/.env`
- `deploy/data/*`
- 本地 SQL / `tar.gz` / `zip` 备份
- `oj_backup/`
- `oj_problem.sql`
- `test_case.tar.gz`

仓库里保留了占位目录：

- [deploy/data/.gitkeep](/home/everlasting/Online_judge_platform/deploy/data/.gitkeep)

这样你把仓库传到 GitHub 后，部署目录结构还在，但真实数据不会被提交。

### 建议你现在这样操作

先检查哪些文件会被提交：

```bash
git status
```

只要确认里面没有这些内容，就可以继续：

- 真实数据库备份
- `oj_backup/`
- `test_case/` 或测试点压缩包
- 真实 `.env`
- 本地构建产物

然后提交：

```bash
git add .
git commit -m "chore: prepare deployment repository"
git push origin <你的分支名>
```

如果 `git status` 里还有不该上传的大文件，先停一下，不要直接 push。

## 上传服务器并直接导题

如果你现在的目标只是：

1. 上传项目到服务器
2. 直接导入项目里的题目
3. 切到 Judge0

建议把题目目录直接放在仓库里：

```text
Online_judge_platform/
├── problem_packages/
│   ├── your-problem-a/
│   │   ├── problem.json
│   │   └── testcase/
│   └── your-problem-b/
└── ...
```

脚本会按这个顺序自动找题目包：

1. [problem_packages](/home/everlasting/Online_judge_platform/problem_packages)
2. [backend/problem_packages](/home/everlasting/Online_judge_platform/backend/problem_packages)

也就是说，你只要把题目和项目一起放在 `Online_judge_platform` 里，上传后就能直接导入，不需要再额外准备单独的迁移目录。

最短用法：

```bash
cp deploy/transfer.env.example deploy/transfer.env
```

至少把这些值改掉：

- `REMOTE`
- `REMOTE_PROJECT_DIR`
- `JUDGE_BACKEND="judge0"`
- `IMPORT_PROJECT_PACKAGES=1`

然后直接执行：

```bash
bash deploy/transfer_and_full_deploy.sh
```

如果你不想写配置文件，也可以直接这样：

```bash
bash deploy/transfer_and_full_deploy.sh \
  --remote jianges@服务器IP \
  --judge-backend judge0 \
  --import-project-packages
```

如果你要显式指定服务器上仓库里的题目目录：

```bash
bash deploy/transfer_and_full_deploy.sh \
  --remote jianges@服务器IP \
  --judge-backend judge0 \
  --import-project-packages \
  --remote-project-package-dir /home/jianges/Online_judge_platform/problem_packages
```

## 迁移到 Ubuntu 服务器

如果你后续要把项目迁到学校 Ubuntu 服务器，想要“内容和现在基本一致”，不能只迁代码，必须把数据也一起迁走。

### 必须迁移的内容

1. 代码仓库
2. PostgreSQL 数据库备份
3. 题面图片目录

如果你还保留了旧 OJ 原始备份，建议也一起带走：

4. QingdaoU 导出的 `oj_problem.sql`
5. QingdaoU 的 `test_case/` 目录

说明：

- 当前这套项目的正式题目、比赛、用户、提交、公告等主体数据都在 PostgreSQL 里
- 题面图片通常在 `/public/upload/...` 对应的宿主机目录里
- 如果你以后还要重新导题、补题或重做迁移，保留 `oj_problem.sql + test_case/` 会更稳

### 推荐迁移顺序

1. 在 Ubuntu 服务器上部署项目
2. 恢复数据库
3. 恢复图片目录
4. 如果是从旧 QingdaoU OJ 原始备份迁入，再执行转换导入
5. 批量修复题面图片链接

### 部署前你需要准备好的文件

建议你在本机先准备这几类文件，然后再传到学校 Ubuntu 服务器：

1. 代码仓库
2. 数据库备份，例如 `oj_demo.sql`
3. 图片目录，或者图片目录压缩包
4. 如果你还保留旧 OJ 原始数据：
   - `oj_problem.sql`
   - `test_case/`

最稳的做法是先在源机器执行一键备份：

```bash
bash deploy/backup_data.sh /path/to/backup-root --upload-dir /path/to/upload
```

执行后，把 `backup-root/` 整个目录传到 Ubuntu 服务器。

### 服务器上具体怎么做

假设你已经把仓库和备份都传到了 Ubuntu 服务器：

1. 克隆仓库

```bash
git clone <你的仓库地址>
cd Online_judge_platform
```

2. 一键安装并拉起基础服务

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh
```

3. 恢复数据库

```bash
bash deploy/restore_data.sh --sql-backup /path/to/oj_demo.sql
```

4. 如果你有旧图片目录，再补图片恢复

```bash
bash deploy/restore_data.sh \
  --upload-dir /path/to/upload \
  --rewrite-images \
  --replace-missing-images
```

5. 检查服务状态

```bash
cd deploy
docker compose ps
docker compose logs backend --tail=100
docker compose logs worker --tail=100
```

6. 浏览器访问

- 前端：`http://服务器IP:5173`
- 后端文档：`http://服务器IP:8003/docs`

### 如果你想一次装完并恢复

如果你手里是当前项目的 SQL 备份，最直接的是：

```bash
sudo bash deploy/full_deploy_with_data.sh --sql-backup /path/to/oj_demo.sql
```

如果你手里还是旧 QingdaoU OJ 备份：

```bash
sudo bash deploy/full_deploy_with_data.sh \
  --qduoj-sql /path/to/oj_problem.sql \
  --qduoj-testcase /path/to/test_case \
  --public-upload-dir /path/to/upload \
  --rewrite-images \
  --replace-missing-images \
  --dedupe-problems
```

### 如果你想本机一条命令传到服务器并自动部署

仓库里已经提供了总脚本：

- [deploy/transfer_and_full_deploy.sh](/home/everlasting/Online_judge_platform/deploy/transfer_and_full_deploy.sh)
- [deploy/transfer.env.example](/home/everlasting/Online_judge_platform/deploy/transfer.env.example)

它会自动完成：

1. 把当前项目代码传到 Ubuntu 服务器
2. 把 `oj_problem.sql` 传到服务器
3. 把 `test_case/` 传到服务器
4. 把 `upload/` 传到服务器
5. 在服务器上自动执行 `deploy/full_deploy_with_data.sh`

最省事的用法是先复制一份本地配置：

```bash
cp deploy/transfer.env.example deploy/transfer.env
```

如果你只是“上传项目 + 直接导入仓库题目 + 切换 Judge0”，只要保证：

- 题目已经放在 [problem_packages](/home/everlasting/Online_judge_platform/problem_packages) 或 [backend/problem_packages](/home/everlasting/Online_judge_platform/backend/problem_packages)
- `JUDGE_BACKEND="judge0"`
- `IMPORT_PROJECT_PACKAGES=1`

把里面这些值改成你自己的：

- `REMOTE`
- `REMOTE_PROJECT_DIR`
- `REMOTE_DATA_DIR`
- `QDUOJ_SQL`
- `QDUOJ_TESTCASE`
- `UPLOAD_DIR`

然后以后只需要执行：

```bash
bash deploy/transfer_and_full_deploy.sh
```

如果你不想写配置文件，也可以直接临时传参：

```bash
bash deploy/transfer_and_full_deploy.sh \
  --remote jianges@服务器IP \
  --judge-backend judge0 \
  --import-project-packages
```

如果你还需要迁移旧 QingdaoU 数据，再继续加：

```bash
bash deploy/transfer_and_full_deploy.sh \
  --remote jianges@服务器IP \
  --qduoj-sql "/home/jianges/下载/oj_problem.sql" \
  --qduoj-testcase "/home/jianges/下载/test_case" \
  --upload-dir "/home/jianges/下载/upload" \
  --judge-backend judge0 \
  --import-project-packages \
  --rewrite-images \
  --replace-missing-images \
  --dedupe-problems
```

如果远程项目目录不是默认的 `/home/<user>/Online_judge_platform`，可以再加：

```bash
--remote-project-dir /home/jianges/Online_judge_platform
```

如果远程数据目录想单独放，也可以再加：

```bash
--remote-data-dir /home/jianges/oj_migration
```

### 一键部署

Ubuntu 服务器上直接执行：

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh
```

如果你想把“安装环境 + 拉起服务 + 恢复数据”合成一步：

```bash
sudo bash deploy/full_deploy_with_data.sh --sql-backup /path/to/oj_demo.sql
```

如果你已经有旧图片目录：

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh \
  --public-upload-dir /path/to/upload
```

### 一键恢复数据

直接恢复 SQL：

```bash
bash deploy/restore_data.sh --sql-backup /path/to/backup.sql
```

### 部署完成后建议立刻做的事

1. 登录后台，确认管理员账号可用
2. 修改管理员默认密码
3. 抽查几道题目的题面、样例、图片和提交
4. 检查比赛页、榜单页、讨论区是否正常
5. 备份一次新服务器上的数据库

### 一键备份当前内容

源机器上可直接执行：

```bash
bash deploy/backup_data.sh /path/to/backup-root --upload-dir /path/to/upload
```

这个脚本会导出：

- 当前 PostgreSQL 数据库
- 当前图片目录归档
- 可选的 `oj_problem.sql`
- 可选的 `test_case/` 归档

从 QingdaoU 原始备份转换并导入：

```bash
bash deploy/restore_data.sh \
  --qduoj-sql /path/to/oj_problem.sql \
  --qduoj-testcase /path/to/test_case
```

这两个路径直接写宿主机路径即可，脚本会自动把文件复制进 backend 容器后再转换和导入。

批量修复旧图片链接和缺图：

```bash
bash deploy/restore_data.sh \
  --upload-dir /path/to/upload \
  --rewrite-images \
  --replace-missing-images
```

### 关于 Judge0

当前仓库已经接好了 Judge0 接口和部署编排，但是否能真正判题，取决于 Ubuntu 服务器的内核 / cgroup 环境。

所以建议：

- 本地开发：继续用 `docker` 判题
- 迁到学校 Ubuntu 服务器后：再尝试切换 `judge0`

切换时可直接执行：

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh --judge-backend judge0
```

如果 Ubuntu 上 Judge0 仍有宿主机兼容性问题，可以继续保留 `docker` 判题，不影响系统主体功能。

## 推荐项目结构

项目将采用 monorepo 结构，统一管理前端、后端、Worker、部署与文档。

核心目录：

- `frontend/`：React + Vite + Tailwind 前端
- `backend/`：FastAPI + SQLAlchemy 后端 API
- `worker/`：异步判题 Worker
- `deploy/`：Docker Compose 与各服务 Dockerfile
- `docs/`：架构文档、API 文档、演示脚本
- `scripts/`：初始化、导入种子数据、创建管理员等脚本

## 当前模块

- 个人主页：账号信息、统计摘要、年度提交活跃图、提交入口
- 题库：公共题目列表与详情
- 比赛：公共比赛列表、详情、报名、报名名单、比赛题目、比赛内我的提交、比赛排行榜
- 提交：全站提交、我的提交、状态/语言/题目/比赛筛选、提交详情
- 管理台：题目管理、测试点管理、批量导入导出、比赛管理、题目编排、封榜时间

## 判题链路

当前真实判题路径：

1. 前端调用 `POST /api/submissions`
2. backend 创建 `Submission`，状态写为 `PENDING`
3. backend 将任务压入 Redis 队列
4. worker 消费任务，将提交状态改为 `RUNNING`
5. worker 在 Docker 沙箱内完成编译和逐测试点执行
6. worker 将 `JudgeResult` 与最终状态写回数据库
7. 前端轮询提交详情，展示最终结果

比赛相关规则：

- 比赛进行中，用户需要先报名才能参加比赛提交
- 比赛进行中，未报名用户不能查看比赛内“我的提交”
- 若配置了 `freeze_time`，封榜后榜单会按封榜前可见提交展示
- 管理员可以在比赛管理页执行“立即揭榜”或“重新封榜”
- 每次揭榜都会自动固化一份历史榜单快照，便于后续归档和导出

当前判题工程化能力：

- 每个测试点默认重复执行 `3` 次，时间与内存取平均值
- 任一次超时立即判 `TLE`
- 任一次运行异常立即判 `RE`
- 输出错误判 `WA`
- worker 支持基础重试，默认最大重试次数 `2`
- 判题日志会输出 submission、attempt、testcase 和失败原因

## 环境变量速查

常用后端变量：

- `POSTGRES_HOST` / `POSTGRES_PORT` / `POSTGRES_DB` / `POSTGRES_USER` / `POSTGRES_PASSWORD`
- `REDIS_HOST` / `REDIS_PORT` / `REDIS_DB`
- `JUDGE_BACKEND`
- `JUDGE_DOCKER_BINARY`
- `JUDGE_WORKDIR_ROOT`
- `JUDGE_RUNS_PER_TESTCASE`
- `JUDGE_MAX_RETRY_ATTEMPTS`
- `JUDGE_MEMORY_LIMIT_MB_DEFAULT`
- `JUDGE_RUNNER_CPUS`
- `JUDGE_SECCOMP_PROFILE_PATH`

前端开发变量：

- `VITE_API_BASE_URL`
- `VITE_DEV_PROXY_TARGET`

完整说明见：

- [backend/README.md](/home/everlasting/Online_judge_platform/backend/README.md)
- [frontend/README.md](/home/everlasting/Online_judge_platform/frontend/README.md)

## 常见故障排查

- `permission denied while trying to connect to the docker API`
  - 当前用户没有 Docker 权限。先执行：
  ```bash
  sudo usermod -aG docker $USER
  newgrp docker
  ```
  - 然后验证：
  ```bash
  docker ps
  ```
  - 如果还是不行，退出当前 SSH 会话重新登录一次，再执行：
  ```bash
  docker ps
  ```
  - 如果是 worker 容器里报这个错，再检查 compose 是否正确挂载了：
    - `/var/run/docker.sock:/var/run/docker.sock`
    - `/usr/bin/docker:/usr/bin/docker:ro`
- `Docker CLI not found in worker environment`
  - 检查 `JUDGE_DOCKER_BINARY`，确认 worker 容器或本地环境里可执行 `docker`。
- `invalid mount config for type "bind"`
  - 检查 `JUDGE_WORKDIR_ROOT` 是否存在。compose 模式下确保宿主机存在 `/tmp/oj_runner`。
- 登录后接口返回 `401`
  - 清除浏览器本地 token 并重新登录；前端已对 `401` 做自动清 token 处理。
- 提交一直停在 `PENDING`
  - 检查 Redis、worker 和 backend 是否都在运行，查看 worker 日志是否消费到 submission。

## 开发计划

### Phase 1：骨架与基础环境

- 初始化前后端目录
- 创建 Docker Compose
- 拉起 PostgreSQL、Redis、API、Web、Worker
- 补充环境变量与基础脚本

### Phase 2：认证系统

- 实现注册、登录、JWT 鉴权
- 完成登录页、注册页、基础导航

### Phase 3：题目与管理后台

- 实现题目列表、题目详情
- 实现管理员创建题目、维护测试点
- 导入演示题目

### Phase 4：提交与判题

- 实现代码提交接口
- Redis 队列分发判题任务
- Worker 调用 Docker 沙箱完成 C++20 / Python 3.11 判题

### Phase 5：结果页、比赛与排行榜

- 完成判题结果详情页
- 完成全站排行榜接口与展示页
- 完成比赛详情与比赛排行榜

### Phase 6：演示打磨

- 增加种子数据
- 完善文档与演示脚本
- 优化页面展示效果

## 开发原则

- 优先保证完整演示链路可跑通
- 优先做最小可用功能，不提前做复杂抽象
- 每一阶段都要可独立验证
- 文档与代码同步更新

## 下一步建议

下一步建议继续推进：

1. 继续收紧 Docker 沙箱安全边界
2. 增加题目批量导入模板和题面导出格式
3. 增加 worker 监控、审计和更细的判题指标
