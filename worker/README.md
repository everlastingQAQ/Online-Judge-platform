# Worker

`worker/` 目录提供独立的判题消费进程。它从 Redis 队列中取出提交任务，调用对应判题后端完成评测，再把结果写回数据库。

## 当前职责

对应实现见 [run_worker.py](/home/everlasting/Online_judge_platform/worker/run_worker.py)：

- 从 Redis 队列消费提交
- 启动时恢复未完成提交
- 写入 worker 心跳
- 为每个提交创建独立子进程
- 支持 Judge0 与 Docker 两种判题后端
- 对卡住的提交施加硬超时
- 对可重试失败自动重新入队

## 当前稳定性设计

### 心跳

worker 内部有独立心跳线程，即使正在跑长任务，也会持续写心跳，避免前端误显示离线。

### 超时保护

每个提交都在单独子进程里执行：

- 正常完成则回收结果
- 超过硬超时则终止子进程
- 如果属于可重试错误，会重新入队

### 并发

worker 支持通过环境变量 `WORKER_CONCURRENCY` 启动多个消费进程。

## 本地运行

```bash
cd /home/everlasting/Online_judge_platform
source backend/.venv/bin/activate
python worker/run_worker.py
```

如果要显式指定并发：

```bash
WORKER_CONCURRENCY=2 python worker/run_worker.py
```

## Compose 运行

在 [deploy/docker-compose.yml](/home/everlasting/Online_judge_platform/deploy/docker-compose.yml) 中，worker 容器会：

- 读取 `backend/.env.compose`
- 挂载 Docker socket
- 通过 `WORKER_CONCURRENCY` 控制应用侧并发

Judge0 方案下，推荐把扩容思路放在：

- 多个 `judge0-worker`
- 多个应用 `worker`

而不是单个 Judge0 容器内部开太高并发。
