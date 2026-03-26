# Judge0 多机部署

这套项目如果要多台服务器一起跑 Judge0，推荐结构是：

- 主服务器：网站 + `judge0-server` + `judge0-db` + `judge0-redis`
- 远程判题服务器：只跑 `judge0-worker`

不要让每台机器都跑自己的 `judge0-server`。

## 主服务器

1. 把 [primary.judge0.conf.example](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/primary.judge0.conf.example) 的内容写到：

```bash
deploy/judge0.conf
```

2. 让业务后端切到 Judge0：

```bash
backend/.env.compose
```

至少保证：

```env
JUDGE_BACKEND=judge0
JUDGE0_BASE_URL=http://judge0-server:2358
```

3. 如果远程 worker 要连回主服务器，把 [primary.compose.override.yml](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/primary.compose.override.yml) 复制到主服务器上的：

```bash
deploy/docker-compose.override.yml
```

它会把：

- Judge0 PostgreSQL 暴露到 `15432`
- Judge0 Redis 暴露到 `16379`

4. 主服务器启动：

```bash
cd deploy
docker compose up -d judge0-db judge0-redis judge0-init judge0-server db redis backend worker frontend
```

## 远程判题服务器

1. 新建目录，例如：

```bash
mkdir -p ~/judge0-worker
cd ~/judge0-worker
```

2. 把 [remote-worker.judge0.conf.example](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/remote-worker.judge0.conf.example) 复制成：

```bash
judge0.conf
```

把里面的 `10.0.0.10` 改成主服务器内网 IP，把密码改成和主服务器一致。

3. 把 [remote-worker.compose.yml](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/remote-worker.compose.yml) 复制成：

```bash
docker-compose.yml
```

4. 启动远程 worker：

```bash
docker compose up -d
```

## 防火墙

主服务器只允许判题机访问：

- `15432/tcp`
- `16379/tcp`

最好只开放给内网 IP 或 VPN。

## 检查

主服务器：

```bash
cd deploy
docker compose logs judge0-server --tail=100
docker compose logs judge0-worker --tail=100
docker compose logs worker --tail=100
```

远程 worker：

```bash
docker compose logs --tail=100
```
