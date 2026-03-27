# Judge0 多机部署

这个目录提供的是“主站一台、Judge0 worker 可横向扩到多台”的部署思路。适合单机已经接近瓶颈、但又不想立刻拆整套 OJ 的场景。

## 推荐拓扑

- 主服务器：
  - `frontend`
  - `backend`
  - `worker`
  - `db`
  - `redis`
  - `judge0-server`
  - `judge0-db`
  - `judge0-redis`
- 远程判题服务器：
  - 只跑 `judge0-worker`

核心原则：

- 只有一套 `judge0-server`
- 远程节点不要各自再起自己的 `judge0-server`
- 所有远程 `judge0-worker` 都连回主服务器的 `judge0-db` 和 `judge0-redis`

## 主服务器配置

### 1. Judge0 配置

把 [primary.judge0.conf.example](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/primary.judge0.conf.example) 的内容整理到：

```bash
/home/everlasting/Online_judge_platform/deploy/judge0.conf
```

### 2. 业务后端切到 Judge0

确认 [backend/.env.compose](/home/everlasting/Online_judge_platform/backend/.env.compose) 至少包含：

```env
JUDGE_BACKEND=judge0
JUDGE0_BASE_URL=http://judge0-server:2358
```

### 3. 暴露 Judge0 数据服务给远程 worker

如果需要远程判题节点，把 [primary.compose.override.yml](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/primary.compose.override.yml) 复制为：

```bash
/home/everlasting/Online_judge_platform/deploy/docker-compose.override.yml
```

它会把：

- Judge0 PostgreSQL 暴露到 `15432`
- Judge0 Redis 暴露到 `16379`

### 4. 启动主服务器服务

```bash
cd /home/everlasting/Online_judge_platform/deploy
docker compose up -d judge0-db judge0-redis judge0-init judge0-server
docker compose up -d db redis backend frontend worker
```

## 远程判题服务器配置

### 1. 准备独立目录

```bash
mkdir -p ~/judge0-worker
cd ~/judge0-worker
```

### 2. 准备 `judge0.conf`

把 [remote-worker.judge0.conf.example](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/remote-worker.judge0.conf.example) 复制成：

```bash
judge0.conf
```

并把：

- 主服务器内网 IP
- PostgreSQL 密码
- Redis 密码

改成与主服务器一致。

### 3. 准备 Compose 文件

把 [remote-worker.compose.yml](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/remote-worker.compose.yml) 复制成：

```bash
docker-compose.yml
```

### 4. 启动远程 worker

```bash
docker compose up -d
```

## 防火墙建议

主服务器只对远程 Judge0 worker 开放：

- `15432/tcp`
- `16379/tcp`

最好只允许：

- 内网 IP
- VPN 网段
- 指定安全组

## 检查方式

主服务器：

```bash
cd /home/everlasting/Online_judge_platform/deploy
docker compose ps
docker compose logs judge0-server --tail=100
docker compose logs judge0-worker --tail=100
docker compose logs worker --tail=100
```

远程 worker 节点：

```bash
docker compose ps
docker compose logs --tail=100
```

## 什么时候适合用这套

如果你已经出现下面这些情况，就可以考虑多机 Judge0：

- 单机 `judge0-worker` 已经扩到 4~6 个，吞吐提升开始变缓
- `judge0-server` CPU 明显升高
- 比赛规模进一步扩大
- 不想让 OJ 主站和实际判题争抢同一台机器资源

这套方案的目标不是“把所有服务都分布式化”，而是优先把最重的判题执行从主机上拆出去。
