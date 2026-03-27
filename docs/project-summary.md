# Online Judge Platform 项目总结（以当前代码仓库为准）

本文档完全基于当前仓库代码、目录结构、脚本、测试与部署配置整理，不依赖单次对话记忆。目标是把这套 `Online_judge_platform` 的项目定位、功能范围、核心实现、工程难点与当前状态讲清楚，方便用于项目汇报、答辩、交接和继续迭代。

## 1. 项目概述

`Online Judge Platform` 是一套面向校内训练、周赛、管理运营和后续持续扩展的 OJ 系统。它不是只覆盖“题目列表 + 提交代码 + 返回结果”的最小闭环，而是已经发展成一个比较完整的比赛平台，包含：

- 用户系统
- 题库系统
- 在线判题系统
- 比赛系统
- 排行榜系统
- 博客与题目讨论系统
- 管理后台
- 数据迁移与批量导入导出脚本
- 部署与运维脚本

从仓库现状看，这个项目更接近“可落地的校内 OJ 平台”，而不是单纯的课程作业 Demo。

## 2. 技术栈与部署形态

### 2.1 技术栈

- 前端：React + Vite + Tailwind CSS
- 后端：FastAPI + SQLAlchemy + Alembic
- 数据库：PostgreSQL
- 队列 / 缓存：Redis
- 判题 Worker：Python 多进程
- 判题后端：Docker 沙箱 / Judge0
- 部署：Docker Compose

### 2.2 当前部署架构

当前 `deploy/docker-compose.yml` 中已经形成了一套比较完整的单机编排：

- `frontend`
- `backend`
- `worker`
- `db`
- `redis`
- `judge0-server`
- `judge0-worker`
- `judge0-db`
- `judge0-redis`
- `judge0-init`

这意味着本项目不仅支持开发态联调，也支持一台服务器上的完整生产化部署。

### 2.3 服务职责划分

- `frontend`：页面渲染、交互、路由、管理台
- `backend`：认证、业务规则、榜单计算、题目与比赛管理、判题分发
- `worker`：从 Redis 队列取任务，执行判题链路，回写结果
- `judge0-*`：提供隔离执行环境和多语言评测能力
- `db`：保存用户、题目、测试点、提交、比赛等核心数据
- `redis`：队列、心跳、轻量状态协调

## 3. 仓库结构与模块划分

### 3.1 顶层目录

当前仓库的主要目录有：

- `backend/`
- `frontend/`
- `worker/`
- `deploy/`
- `docs/`
- `problem_packages/`

其中最有价值的不是目录数量，而是目录职责已经比较清晰。

### 3.2 后端结构

后端目录主要分为：

- `app/api/endpoints/`
- `app/models/`
- `app/schemas/`
- `app/services/`
- `scripts/`
- `alembic/versions/`

这种结构说明项目采用的是比较标准的“接口层 + 领域模型 + 业务服务 + 数据迁移 + 工具脚本”模式。

#### 当前后端接口覆盖

`backend/app/api/endpoints/` 下已经有这些功能域：

- `auth.py`：注册、登录、当前用户信息、头像更新与上传
- `profile.py`：用户主页
- `problems.py`：题库与题目详情
- `submissions.py`：提交列表、我的提交、提交详情
- `contests.py`：比赛列表、比赛详情、报名、参赛信息
- `leaderboard.py`：全站排行榜
- `blogs.py`：博客相关
- `problem_discussion.py`：题目讨论区
- `avatars.py`：默认头像本地缓存接口
- `admin.py` / `admin_contests.py` / `admin_users.py` / `admin_judge.py`：管理后台
- `judge.py`：判题相关接口
- `health.py`：健康检查

#### 当前后端核心模型

`backend/app/models/` 下已经覆盖了较完整的业务域：

- 用户：`user.py`
- 题目：`problem.py`
- 题目标签：`problem_tag.py`、`problem_tag_assignment.py`
- 测试点：`test_case.py`
- 提交：`submission.py`
- 判题结果：`judge_result.py`
- 比赛：`contest.py`
- 比赛题目关系：`contest_problem.py`
- 比赛报名：`contest_participant.py`
- 比赛公告：`contest_announcement.py`
- 榜单快照：`contest_scoreboard_snapshot.py`
- 博客：`blog_post.py`、`blog_comment.py`、`blog_post_like.py`
- 题目讨论：`problem_discussion_comment.py`、`problem_discussion_comment_like.py`

从模型层可以看出，这个项目已经不是单纯围绕“做题”，而是包括内容运营、互动和比赛治理。

### 3.3 前端结构

前端采用 React 单页应用结构，目录分为：

- `pages/`
- `components/`
- `services/`
- `router/`
- `utils/`
- `hooks/`

#### 当前前端页面覆盖

`frontend/src/pages/` 中已实现的页面非常完整，包含：

- 首页：`HomePage.jsx`
- 登录 / 注册：`LoginPage.jsx`、`RegisterPage.jsx`
- 题库 / 题目详情：`ProblemsPage.jsx`、`ProblemDetailPage.jsx`
- 题目讨论：`ProblemDiscussionIndexPage.jsx`、`ProblemDiscussionPage.jsx`
- 提交记录 / 提交详情：`SubmissionsPage.jsx`、`SubmissionDetailPage.jsx`
- 比赛：`ContestsPage.jsx`、`ContestDetailPage.jsx`
- 比赛参与者 / 提交 / 榜单：`ContestParticipantsPage.jsx`、`ContestSubmissionsPage.jsx`、`ContestLeaderboardPage.jsx`
- 全站排行榜：`LeaderboardPage.jsx`
- 博客：`BlogsPage.jsx`、`BlogDetailPage.jsx`、`BlogEditorPage.jsx`
- 个人主页 / 设置：`ProfilePage.jsx`、`SettingsPage.jsx`
- 管理后台：
  - 题目管理：`AdminProblemsPage.jsx`、`AdminProblemEditorPage.jsx`、`AdminProblemBatchPage.jsx`
  - 比赛管理：`AdminContestsPage.jsx`、`AdminContestEditorPage.jsx`、`AdminContestProblemsPage.jsx`、`AdminContestSnapshotPage.jsx`、`AdminContestBatchPage.jsx`
  - 用户管理：`AdminUsersPage.jsx`、`AdminUserBatchPage.jsx`、`AdminUserImportPage.jsx`、`AdminUserGeneratePage.jsx`
  - 判题监控：`AdminJudgePage.jsx`

这说明前端已经不只是用户做题界面，而是完整覆盖了“用户端 + 管理端 + 运营端”。

## 4. 已落地的核心业务功能

## 4.1 用户系统

用户系统目前支持：

- 用户注册
- 用户登录
- JWT 鉴权
- 当前用户信息
- 个人主页
- 设置页
- 默认头像
- 自定义头像上传

其中头像系统已经做到了两条链路：

- 用户上传本地头像
- 默认头像使用 Minecraft 风格用户名头像，并做本地缓存

这比“只放一个默认图”更完整，也更有产品感。

## 4.2 题库系统

题库系统支持：

- 题目分页
- 题目搜索
- 标签筛选
- 难度筛选
- 已通过 / 未通过筛选
- 题目详情
- 样例展示
- 代码编辑与提交

最近一轮改动中，题目标签已经从简单字符串存储升级成结构化存储：

- `problem_tags`
- `problem_tag_assignments`

同时保留 `tags_raw` 做兼容镜像。这个改动的价值在于：

- 题库标签筛选不再依赖全表扫和 Python 解析 JSON
- 标签下拉数据源更稳定
- “管理页能看到标签、题库筛不出来”的脏数据问题被系统性解决

## 4.3 提交系统

提交系统支持：

- 创建提交
- 全站提交列表
- 我的提交列表
- 提交详情
- 测试点级结果展示
- 最大时间 / 最大内存统计
- 题目与作者跳转

这个模块里有两个比较实用的细节：

1. 提交详情页代码框采用默认固定高度，避免大段代码把页面拉得很难看。
2. 提交详情页轮询已经改成退避轮询，而不是固定每 2 秒刷一次。

退避轮询当前是：

- 首次立即请求
- 后续 `2s -> 4s -> 6s ...`
- 上限 `10s`
- 出结果立即停止

这类优化虽然不显眼，但对高并发时的前后端压力都很重要。

## 4.4 比赛系统

比赛系统是本项目功能最完整的业务域之一。

当前支持：

- 比赛创建与编辑
- 题目编排
- 比赛详情
- 比赛报名 / 取消报名
- 比赛内提交
- 参赛名单
- 比赛排行榜
- 冻榜 / 揭榜
- 历史榜单快照
- 比赛公告

比赛功能不是简单给提交加个 `contest_id`，而是形成了独立的比赛业务流程。

例如：

- 报名状态与比赛开放状态分离
- 榜单要处理封榜逻辑
- 揭榜后需要保留历史快照
- 管理后台支持单独查看历史快照页面

## 4.5 排行榜系统

系统有两类榜单：

- 全站排行榜
- 比赛排行榜

### 全站排行榜

当前全站榜支持按以下维度展示：

- 用户名
- 头像
- 过题数
- 提交数
- 通过率
- 近 30 日提交数

排序规则也已经改成：

1. 过题数
2. 通过率
3. 近 30 日提交数

### 比赛排行榜

比赛榜比全站榜复杂得多，支持：

- 过题数
- 罚时
- 题目明细
- 冻榜后的隐藏结果
- 揭榜后的真实展示
- 历史快照查看

并且比赛榜已经加了短时快照缓存，用来减少频繁重算。

## 4.6 博客与讨论系统

这部分是很多教学版 OJ 没有的，但当前仓库里已经存在：

- 博客列表
- 博客详情
- 博客编辑
- 博客评论
- 博客点赞
- 顶置博客

题目讨论系统也已经实现：

- 讨论广场
- 题目讨论页
- 回复
- 点赞
- 热门排序
- 管理员隐藏 / 恢复 / 删除
- 置顶评论

这说明项目已经从单纯“做题平台”扩展成了“题目 + 比赛 + 内容互动平台”。

## 4.7 管理后台

管理后台目前已经覆盖：

- 题目管理
- 测试点维护
- 批量导题 / 导出
- 比赛管理
- 比赛题目编排
- 用户管理
- 失败提交监控

其中用户管理不只是查看列表，还支持：

- 批量生成用户
- 批量导入用户
- 编辑账户
- 删除用户
- 区分普通管理员与超级管理员权限

这块业务边界做得相对完整，不是只有一个最浅层的管理列表。

## 5. 判题系统设计与实现

判题模块是这套项目最核心、也最有技术含量的部分。

## 5.1 判题链路概览

判题链路是：

```text
前端提交代码
-> backend 创建 submission
-> submission 入 Redis 队列
-> worker 从 Redis 取任务
-> 调用 Judge0 或 Docker 沙箱判题
-> 写回 judge_results / submission 状态
-> 前端轮询展示结果
```

相关核心文件包括：

- `backend/app/services/submission_service.py`
- `backend/app/services/judge_queue_service.py`
- `worker/run_worker.py`
- `backend/app/services/judge0_service.py`
- `backend/app/services/docker_judge_service.py`

## 5.2 队列与心跳

队列层由 Redis 驱动，当前支持：

- 提交入队
- 阻塞式出队
- 队列长度查看
- Worker 心跳
- Judge0 活跃 submission 计数

其中 `judge_queue_service.py` 还维护了：

- `judge_worker_heartbeat_key`
- `judge0_active_submission_key`

这意味着项目不仅做了“能跑”，还做了运行状态可观察性。

## 5.3 Worker 设计

`worker/run_worker.py` 里已经不是单纯的 while 循环，而是做了几层稳定性保护：

- 启动时自动恢复未完成提交
- 独立后台线程持续写心跳
- 可配置多进程 worker 并发
- 每个 submission 用独立子进程执行
- 子进程超时后强杀
- 失败可重试
- 重试耗尽后把 submission 标记为 RE

这个设计的核心价值是：

- 单个坏提交不会把整个 worker 卡死
- 前端不会因为长任务而误判 worker 离线
- 平台能够从“能判题”进化到“能比赛”

## 5.4 Docker 与 Judge0 双后端

后端现在支持三类判题分发：

- `fake`
- `docker`
- `judge0`

其中：

- `fake` 用于演示链路和调试
- `docker` 是本地沙箱保底方案
- `judge0` 是当前主力判题后端

这种设计让平台在演示、开发、生产环境下都更灵活。

## 5.5 Judge0 的关键优化

Judge0 接入是整个项目里最难的一块工程内容之一。

### 旧问题

早期常见问题包括：

- 每个测试点单独提交 Judge0，导致重复编译
- 单容器内部并发太高，Judge0 worker 容器容易被打爆
- 单个提交可能把应用层 worker 卡死
- 某些 Judge0 编译环境与本地不一致，例如 `-std=c++20` 不支持

### 当前方案

现在项目已经切到更合理的 Judge0 架构：

1. Judge0 使用 `Multi-file program` 能力。
2. 一道题的所有测试点一次性打包进 `additional_files`。
3. 只编译一次，再在同一个 submission 内完成整题评测。
4. 横向扩容 `judge0-worker`，而不是盲目提高单容器内部并发。

### 多文件评测的实际内容

在 `judge0_service.py` 中，一次 multi-file submission 会打包：

- 用户源码
- `compile` 脚本
- `run` 脚本
- `judge_runner.py`
- 全部测试数据

这解决了“compile N 次”的低效问题。

### 进一步处理过的细节

这一块已经补过很多工程化细节：

- `c++20` 不支持时回退到兼容参数
- 422 请求体过大时压缩测试数据组织方式
- 输出比较规则对齐旧判题逻辑
- 采集并回写测试点内存
- 处理 Judge0 基础设施级错误提示

这说明项目已经不只是“调通 Judge0 接口”，而是做了较深的适配与修正。

## 6. 项目中的重点与难点

## 6.1 难点一：让评测真正可比赛

很多 OJ Demo 的问题不在“写不出 AC/WA”，而在于一上比赛就崩。

本项目在这方面已经做了几轮关键工程化：

- worker 心跳持续上报
- 判题子进程硬超时
- Judge0 multi-file 单次整题评测
- Judge0 横向扩容策略
- 压测脚本辅助调参

这些工作决定了它能不能从“展示系统”变成“比赛系统”。

## 6.2 难点二：榜单不是普通列表

全站榜和比赛榜都不是简单 SQL 列表。

比赛榜尤其复杂，因为涉及：

- 过题数
- 罚时
- 冻榜
- 揭榜
- 快照
- 高频刷新

当前代码已经通过“历史快照 + 短期缓存快照”的方式把这块做得比较稳。

## 6.3 难点三：题包导入与历史数据迁移

这个项目对“题目怎么导进来”投入了不少工程工作，而不是手动在后台一点点录入。

现在支持：

- 从本地题包目录导入
- 批量导出题包
- 导出 zip
- QingdaoU OJ 数据转换
- 题面图片 URL 重写
- 缺失题面图片替换
- 题目去重脚本

这意味着项目已经考虑过“从旧系统迁移到新系统”的现实需求。

## 6.4 难点四：内容型功能与 OJ 业务共存

博客、讨论、点赞、置顶、隐藏、热度排序这些功能，并不是 OJ 必需品，但仓库里都已经有了。

这类功能的难点在于：

- 数据结构要和判题 / 比赛域共存
- 页面要兼顾管理和普通用户
- 排序与权限逻辑会明显复杂化

从代码结构看，这些模块已经被完整纳入到当前业务体系里。

## 7. 具体实现细节举例

这一节重点讲几个“不是只看页面就能理解”的实现细节。

## 7.1 压测脚本 `benchmark_judge_speed.py`

这个脚本是项目里非常有代表性的工程化工具。

它不是简单循环发几个请求，而是一个真正的端到端压测脚本，支持：

- 登录拿 token
- 支持 `problem_id` 和 `problem_ref`
- 并发创建提交
- 轮询每个 submission 到结束
- 统计平均延迟、中位数、P95、P99、吞吐
- 输出每条 submission 的 verdict、时间、内存
- 支持从文件或标准输入读取源码
- 支持把全量结果导出为 JSON
- 遇到 `429/503` 会自动退避重试

这个脚本的价值在于，它衡量的是：

> 用户提交代码到结果返回的真实端到端延迟

而不是只看程序运行本身的几毫秒。

这也是 Judge0 调优能落地的前提。

## 7.2 题包导入导出 `problem_package_service.py`

这个服务把“文件系统题包”和“数据库题目”之间做了完整映射。

当前支持：

- 自动发现题包目录
- 解析 `problem.json`
- 读取 `testcase/*.in/*.out`
- 自动识别样例
- 自动构造 slug
- 导出标准题包目录
- 批量导出 zip
- 兼容旧字段格式

这让题目数据可以脱离后台页面编辑器，直接走文件化管理。

## 7.3 头像缓存 `avatar_service.py`

头像系统目前支持三类来源：

- 用户上传头像
- 生成默认 SVG 头像
- Minecraft 风格用户名头像本地缓存

其中 Minecraft 风格头像不是直接外链，而是：

1. 第一次访问时抓取外部头像
2. 落盘到本地 `public_upload/avatars/minecraft`
3. 后续全部走本地文件

这解决了排行榜首屏外链慢的问题，也保留了原本的头像风格。

## 7.4 比赛榜单短缓存

比赛榜单不是直接丢进 Redis 一个临时键，而是走 `contest_scoreboard_snapshots` 模型做双语义快照：

- `cache`
- `released`

这样既可以：

- 在比赛中减少频繁重算

又可以：

- 在揭榜后保留正式历史快照

这是非常贴合比赛业务的实现方式。

## 7.5 提交详情退避轮询

前端提交详情页已经从固定轮询改成退避轮询。这个改动虽小，但非常典型：

- 简单实现：一直每 2 秒请求
- 工程化实现：按状态退避、完成即停

这类小优化在比赛高峰期会明显减少无效请求。

## 8. 当前工程化配套

除了主业务代码，这个仓库还有比较完整的工程化配套。

### 8.1 脚本

`backend/scripts/` 已经包含：

- `create_admin.py`
- `create_super_admin.py`
- `seed_demo_data.py`
- `import_problem_packages.py`
- `export_problem_packages.py`
- `convert_qduoj_dump.py`
- `rewrite_problem_image_urls.py`
- `replace_missing_problem_images.py`
- `cleanup_problem_tags.py`
- `dedupe_problems.py`
- `benchmark_judge_speed.py`
- `reset_demo_postgres.sh`

这说明项目不只是页面和接口，还有比较完善的运维、迁移和数据修复工具。

### 8.2 测试

当前仓库中已经有多组测试，例如：

- `test_problem_service.py`
- `test_api_endpoints.py`
- `test_contest_service.py`
- `test_judge0_service.py`
- `test_leaderboard_service.py`

这代表项目对核心服务逻辑已经开始有回归测试意识，而不是纯手工点点点验证。

### 8.3 部署与迁移文档

当前仓库内已有：

- `README.md`
- `docs/architecture.md`
- `deploy/DEPLOY_UBUNTU.md`
- 一系列 `deploy/*.sh`

这些内容配合 compose、数据备份恢复脚本、上传目录约定，已经构成较完整的部署路径。

## 9. 当前阶段的性能与稳定性判断

结合当前仓库中的评测链路和最近压测能力，可以对项目做一个代码层面的判断：

- 平台已经具备完整的在线评测闭环
- 后端已经具备多 worker 启动能力
- Worker 层已经具备心跳、恢复、超时与重试机制
- Judge0 已经从“最初能跑”升级到“经过压测调优后可用于周赛”的状态
- 比赛榜、标签、头像这类高频访问场景也已经做了针对性优化

换句话说，这个项目已经不是“半成品原型”，而是具备继续支撑校内使用和继续扩展的基础。

## 10. 后续最值得继续优化的方向

以当前仓库为准，后续最值得继续做的优化包括：

1. 全站排行榜短缓存
2. 提交相关复合索引补齐
3. Judge0 多机化而不是继续单机硬堆
4. 更多接口层回归测试
5. 进一步梳理导题包和迁移脚本的文档化体验

这些都不是“从零补功能”，而是在现有完整平台上继续提升规模承载能力和维护性。

## 11. 总结

如果只看页面数量，这个项目已经很完整；但真正更有价值的是，它已经积累了不少真实工程能力：

- 不是只有用户端，也有完整管理后台
- 不是只有题目和提交，也有比赛、榜单、博客、讨论
- 不是只有接口，也有迁移脚本、导题脚本、压测脚本、数据清理脚本
- 不是只把 Judge0 接上去，而是做了多轮稳定性与性能优化
- 不是只写功能，还开始补测试、缓存、目录治理、部署说明

因此，按当前代码仓库来评价，这是一套“可用于校内训练和比赛运营的平台”的项目。
