# Frontend

教学版 OJ 的前端，当前已经覆盖题库、比赛、提交、排行榜、个人主页和管理员管理台。

## 当前已完成

- React + Vite 工程骨架
- Tailwind CSS 配置
- `react-router-dom` 路由结构
- 顶部导航栏
- 登录页
- 注册页
- 题目列表页
- 题目详情页
- 比赛列表页
- 比赛详情页
- 比赛排行榜页
- 比赛报名
- 比赛内我的提交列表
- 报名名单
- 封榜榜单展示
- 报名名单导出
- 历史榜单快照导出
- 提交记录页
- 提交筛选
- 提交详情页
- 排行榜页
- 个人主页
- `axios` API 接入
- `VITE_API_BASE_URL` 环境变量配置
- Vite `/api` 代理
- token 本地持久化
- 提交详情轮询状态更新
- 管理员题目管理页面
- 管理员题目批量导入 / 导出
- 管理员比赛管理页面

## 当前路由

- `/login`
- `/register`
- `/problems`
- `/problems/:id`
- `/contests`
- `/contests/:id`
- `/contests/:id/leaderboard`
- `/leaderboard`
- `/profile`
- `/submissions`
- `/submissions/:id`
- `/admin/problems`
- `/admin/problems/new`
- `/admin/problems/:id`
- `/admin/contests`
- `/admin/contests/new`
- `/admin/contests/:id`

## 目录结构

```text
frontend/
├── .env.example
├── README.md
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── vite.config.js
└── src/
    ├── main.jsx
    ├── index.css
    ├── router/
    ├── components/
    │   ├── layout/
    │   ├── problem/
    │   ├── submission/
    │   └── ui/
    ├── pages/
    └── services/
```

## 本地运行

1. 进入目录：

```bash
cd frontend
```

2. 安装依赖：

```bash
npm install
```

3. 配置环境变量：

```bash
cp .env.example .env
```

推荐默认配置：

```env
VITE_API_BASE_URL=/api
VITE_DEV_PROXY_TARGET=http://127.0.0.1:8003
```

这样前端会通过 Vite 代理把 `/api` 请求转发到 backend。
好处是无论你用 `localhost`、`127.0.0.1` 还是局域网 IP 访问前端，浏览器都不会把 API 请求错误地发到访问者自己的 `127.0.0.1`。

4. 启动开发服务器：

```bash
npm run dev
```

默认访问地址通常为：

- `http://127.0.0.1:5173`

## 当前阶段说明

这一版已经接入：

- 登录 / 注册
- 题目列表
- 题目详情
- 比赛列表
- 比赛详情
- 比赛报名
- 比赛内我的提交
- 比赛排行榜
- 排行榜
- 个人主页
- 提交代码
- 全站提交 / 我的提交
- 提交筛选
- 提交详情状态轮询
- 管理员题目与测试点维护
- 管理员题目批量导入 / 导出
- 管理员比赛维护
- 管理员比赛报名名单导出与揭榜快照导出

说明：

- 推荐把 `VITE_API_BASE_URL` 保持为 `/api`
- 开发环境通过 `VITE_DEV_PROXY_TARGET` 指向 backend，例如 `http://127.0.0.1:8003`
- 如果你确实要直连 backend，也可以把 `VITE_API_BASE_URL` 改成完整后端地址
