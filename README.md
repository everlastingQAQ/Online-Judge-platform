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
  - 当前用户没有 Docker 权限。将用户加入 `docker` 组并重新登录，或确认 compose worker 已正确挂载 Docker socket。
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
