# Frontend

前端是基于 `React + Vite + Tailwind CSS` 的单页应用，负责用户端页面、管理后台页面和提交交互体验。编辑器使用 `CodeMirror`，数学公式渲染使用 `KaTeX`。

## 当前页面覆盖

页面都在 [frontend/src/pages](/home/everlasting/Online_judge_platform/frontend/src/pages)：

- `HomePage.jsx`：首页
- `ProblemsPage.jsx` / `ProblemDetailPage.jsx`：题库与题目详情
- `ProblemDiscussion*.jsx`：题目讨论
- `SubmissionsPage.jsx` / `SubmissionDetailPage.jsx`：提交记录与提交详情
- `ContestsPage.jsx` / `ContestDetailPage.jsx` / `ContestLeaderboardPage.jsx`：比赛相关页面
- `LeaderboardPage.jsx`：总排行榜
- `ProfilePage.jsx` / `SettingsPage.jsx`：个人中心与设置
- `BlogsPage.jsx` / `BlogDetailPage.jsx` / `BlogEditorPage.jsx`：博客模块
- `Admin*.jsx`：后台题目、比赛、用户、判题管理

## 当前前端能力

- 登录、注册、鉴权状态持久化
- 题库筛选、标签筛选、搜索、分页
- 题目详情、样例、提交代码、语言切换
- CodeMirror 在线编辑器
- 提交详情页状态更新
- 比赛报名、比赛榜单、比赛内提交
- 总排行榜与用户主页
- 博客与题目讨论
- 后台题目、比赛、用户、判题管理
- 默认头像本地缓存地址接入

## 体验优化点

当前前端已经落地的几个优化：

- 提交详情页使用退避轮询，不再固定每 2 秒请求一次
- 默认头像仍然保持 Minecraft 风格，但优先走本地缓存地址
- 题库分页在单页时不会渲染空白分页框
- 代码编辑区默认固定高度，减少页面跳动

## 目录结构

```text
frontend/
├── src/
│   ├── components/         可复用组件
│   ├── pages/              页面组件
│   ├── router/             路由配置
│   ├── services/           API 调用封装
│   ├── utils/              工具函数与显示格式化
│   ├── main.jsx
│   └── index.css
├── package.json
├── vite.config.js
└── .env.example
```

## 本地运行

```bash
cd /home/everlasting/Online_judge_platform/frontend
npm install
cp .env.example .env
npm run dev
```

推荐 `.env`：

```env
VITE_API_BASE_URL=/api
VITE_DEV_PROXY_TARGET=http://127.0.0.1:8003
```

这样前端会通过 Vite 代理访问后端，避免开发环境下 `127.0.0.1` 误指向客户端本机的问题。

## 常用命令

```bash
npm run dev
npm run build
npm run preview
```

## 主要依赖

见 [package.json](/home/everlasting/Online_judge_platform/frontend/package.json)：

- `react`
- `react-router-dom`
- `axios`
- `@uiw/react-codemirror`
- `@codemirror/lang-*`
- `katex`

## 与后端的约定

- API 前缀默认是 `/api`
- 提交详情页会在 `PENDING / RUNNING` 状态下自动轮询
- 头像地址通过统一工具函数生成，上传头像与默认头像都在同一套组件里渲染

如果你在改前端交互，建议同时看：

- [backend/README.md](/home/everlasting/Online_judge_platform/backend/README.md)
- [docs/architecture.md](/home/everlasting/Online_judge_platform/docs/architecture.md)
