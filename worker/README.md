# Worker

Python 判题 Worker，负责：

- 从 Redis 队列消费提交任务
- 调用 Docker 沙箱进行编译和运行
- 将判题结果写回 PostgreSQL

## 运行方式

本地运行：

```bash
cd /home/everlasting/Online_judge_platform
source backend/.venv/bin/activate
python worker/run_worker.py
```

Docker Compose 运行时会自动启动该服务。
