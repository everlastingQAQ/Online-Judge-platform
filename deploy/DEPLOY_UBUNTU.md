# Ubuntu 部署说明

这份文档面向学校 Ubuntu 服务器，包含：

- 一键安装 Docker 环境
- 一键拉起 OJ
- 可选切换到 Judge0
- 迁移旧数据后的恢复路径

## 1. 适用环境

- Ubuntu 22.04 或 24.04
- 具有 `sudo` 权限的账号
- 可访问 Docker 官方镜像仓库

推荐先用 `docker` 判题部署，等业务和数据稳定后，再切到 `judge0`。

## 2. 一键安装并部署

在仓库根目录执行：

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh
```

如果你希望“安装环境 + 拉起服务 + 恢复数据”一次完成，可以直接用总脚本：

```bash
sudo bash deploy/full_deploy_with_data.sh --sql-backup /path/to/oj_demo.sql
```

默认行为：

- 安装 Docker Engine / Docker Compose Plugin
- 启动 PostgreSQL / Redis / backend / worker / frontend
- 默认使用 `docker` 判题
- 默认把上传资源目录挂载到 `/srv/oj/public_upload`
- 创建或更新管理员账号

默认管理员账号：

- 用户名：`admin`
- 密码：`admin123456`

部署完成后默认访问：

- 前端：`http://服务器IP:5173`
- 后端文档：`http://服务器IP:8003/docs`

## 3. 从本机直接传到服务器并自动部署

如果你不想手工 `scp/rsync + ssh`，可以直接在本机执行：

先复制配置文件：

```bash
cp deploy/transfer.env.example deploy/transfer.env
```

如果你现在只想：

- 上传项目到服务器
- 直接导入仓库里的题目目录
- 切换到 Judge0

那就先把题目放到仓库里的这两个目录之一：

1. [problem_packages](/home/everlasting/Online_judge_platform/problem_packages)
2. [backend/problem_packages](/home/everlasting/Online_judge_platform/backend/problem_packages)

然后把 `deploy/transfer.env` 至少改成：

- `REMOTE`
- `REMOTE_PROJECT_DIR`
- `JUDGE_BACKEND="judge0"`
- `IMPORT_PROJECT_PACKAGES=1`

接着直接执行：

```bash
bash deploy/transfer_and_full_deploy.sh
```

这会自动：

- 上传整个仓库
- 在服务器上安装并拉起服务
- 切换到 Judge0
- 自动导入仓库里的题目目录

如果你不想写配置文件，也可以直接这样临时传参：

```bash
bash deploy/transfer_and_full_deploy.sh \
  --remote user@example-host \
  --judge-backend judge0 \
  --import-project-packages
```

如果你要显式指定服务器上的仓库题目目录：

```bash
bash deploy/transfer_and_full_deploy.sh \
  --remote user@example-host \
  --judge-backend judge0 \
  --import-project-packages \
  --remote-project-package-dir /home/user/Online_judge_platform/problem_packages
```

如果你还要迁移旧 QingdaoU 的 SQL、`test_case/`、`upload/`，再继续补这些参数：

```bash
bash deploy/transfer_and_full_deploy.sh \
  --remote user@example-host \
  --qduoj-sql "/home/user/downloads/oj_problem.sql" \
  --qduoj-testcase "/home/user/downloads/test_case" \
  --upload-dir "/home/user/downloads/upload" \
  --rewrite-images \
  --replace-missing-images \
  --dedupe-problems
```

这个脚本会自动：

- 上传项目仓库
- 可选导入仓库里的题目目录
- 上传 `oj_problem.sql`
- 上传 `test_case/`
- 上传 `upload/`
- 在服务器上自动执行 `deploy/full_deploy_with_data.sh`

默认远程目录：

- 项目：`/home/<user>/Online_judge_platform`
- 数据：`/home/<user>/oj_migration`

如果你想改远程路径，可以补：

```bash
--remote-project-dir /home/user/Online_judge_platform
--remote-data-dir /home/user/oj_migration
```

## 4. 常用参数

### 指定管理员账号

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh \
  --admin-username schooladmin \
  --admin-email admin@school.edu.cn \
  --admin-password 'change-this-password'
```

### 指定上传资源宿主机目录

如果你已经有旧图片目录，例如 `/home/user/oj_backup/public/upload`：

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh \
  --public-upload-dir /home/user/oj_backup/public/upload
```

### 直接部署 Judge0

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh --judge-backend judge0
```

说明：

- Judge0 对宿主机内核和 cgroup 环境更敏感
- 建议先在 Ubuntu 上验证一条简单提交，再决定是否长期使用

## 5. 服务管理

进入部署目录：

```bash
cd deploy
```

启动：

```bash
docker compose up -d
```

重建：

```bash
docker compose up --build -d
```

停止：

```bash
docker compose down
```

查看状态：

```bash
docker compose ps
```

查看日志：

```bash
docker compose logs backend --tail=100
docker compose logs worker --tail=100
docker compose logs frontend --tail=100
```

如果使用 Judge0，再看：

```bash
docker compose logs judge0-server --tail=100
docker compose logs judge0-worker --tail=100
```

## 6. 恢复旧数据

### 恢复数据库

如果你已经有旧库 SQL，例如 `oj_problem.sql` 或完整备份：

```bash
docker compose exec -T db psql -U oj_demo_user -d oj_demo < /path/to/backup.sql
```

也可以直接用恢复脚本：

```bash
bash deploy/restore_data.sh --sql-backup /path/to/backup.sql
```

### 先备份再迁移

源机器上可以直接执行：

```bash
bash deploy/backup_data.sh /path/to/backup-root --upload-dir /path/to/upload
```

它会导出：

- 当前 PostgreSQL 数据库
- 题面图片目录归档
- 可选的 `oj_problem.sql`
- 可选的 `test_case/` 归档

### 恢复测试点

如果你有 `test_case.tar.gz`，先解压到目标目录，再导入或转换。

当前项目正式题目数据在数据库，不是直接从宿主机测试点目录读取。  
如果你是从 QingdaoU OJ 迁移，请先用已有脚本转换：

```bash
cd backend
python scripts/convert_qduoj_dump.py /path/to/oj_problem.sql /path/to/test_case /tmp/qduoj-converted --clean
python scripts/import_problem_packages.py /tmp/qduoj-converted --upsert
```

等价的一键脚本写法：

```bash
bash deploy/restore_data.sh \
  --qduoj-sql /path/to/oj_problem.sql \
  --qduoj-testcase /path/to/test_case
```

说明：

- 这里传入的是宿主机文件路径，不需要手动复制到容器里
- `restore_data.sh` 会自动把 `oj_problem.sql` 和 `test_case/` 复制进 backend 容器再执行转换和导入

### 恢复题面图片

如果旧图片目录已经在宿主机：

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh --public-upload-dir /path/to/upload
```

然后如果数据库题面里还是旧地址，再执行：

```bash
cd backend
python scripts/rewrite_problem_image_urls.py
python scripts/replace_missing_problem_images.py
```

等价的一键脚本写法：

```bash
bash deploy/restore_data.sh \
  --upload-dir /path/to/upload \
  --rewrite-images \
  --replace-missing-images
```

## 7. 切换判题后端

### 切回 Docker 判题

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh --judge-backend docker
```

### 切换到 Judge0

```bash
sudo bash deploy/install_and_deploy_ubuntu.sh --judge-backend judge0
```

如果切到 Judge0 后简单提交仍然报 sandbox 初始化失败，优先检查宿主机内核 / cgroup 兼容性，而不是业务代码。

## 8. 多台服务器一起跑 Judge0

如果你要：

- 一台服务器跑网站
- 多台服务器跑判题

正确结构是：

- 主服务器：`frontend + backend + worker + judge0-server + judge0-db + judge0-redis`
- 远程判题服务器：只跑 `judge0-worker`

仓库里已经提供了现成文件：

- [deploy/judge0-cluster/README.md](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/README.md)
- [deploy/judge0-cluster/primary.judge0.conf.example](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/primary.judge0.conf.example)
- [deploy/judge0-cluster/primary.compose.override.yml](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/primary.compose.override.yml)
- [deploy/judge0-cluster/remote-worker.judge0.conf.example](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/remote-worker.judge0.conf.example)
- [deploy/judge0-cluster/remote-worker.compose.yml](/home/everlasting/Online_judge_platform/deploy/judge0-cluster/remote-worker.compose.yml)

最短流程：

1. 主服务器：
   - 把 `primary.judge0.conf.example` 写成 `deploy/judge0.conf`
   - 把 `primary.compose.override.yml` 复制成 `deploy/docker-compose.override.yml`
   - 把 `backend/.env.compose` 里的 `JUDGE_BACKEND` 改成 `judge0`
   - 启动主服务器上的 Judge0 和网站服务

2. 每台远程判题服务器：
   - 单独建目录
   - 写 `judge0.conf`
   - 放 `docker-compose.yml`
   - 只启动 `judge0-worker`

不要在每台机器上都跑自己的 `judge0-server/db/redis`。

## 9. 建议上线前补做

- 修改管理员默认密码
- 修改运行时配置 `backend/.env.compose` 里的 JWT secret
- 准备数据库和题目数据定期备份
- 配置反向代理，把 5173/8003 收到域名后面
