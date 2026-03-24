# Judge Regression Checklist

用于每次修改 `worker`、`runner`、Docker 沙箱或资源限制后的固定回归测试清单。

目标：

- 确认提交能正常入队
- 确认 worker 能正常消费任务
- 确认 `AC / WA / CE / TLE / RE` 五种基础结果都能稳定复现

## 准备条件

1. backend 已启动
2. Redis 已启动
3. worker 已启动
4. 前端已登录
5. 数据库中已有 demo 题目：
   - `A + B Problem`
   - `Maximum of Three`

## AC

题目：`A + B Problem`

```cpp
#include <bits/stdc++.h>
using namespace std;

int main() {
  int a, b;
  cin >> a >> b;
  cout << a + b << "\n";
  return 0;
}
```

预期：

- 最终状态 `AC`
- 每个测试点为 `AC`

## WA

题目：`A + B Problem`

```cpp
#include <bits/stdc++.h>
using namespace std;

int main() {
  int a, b;
  cin >> a >> b;
  cout << b << "\n";
  return 0;
}
```

预期：

- 最终状态 `WA`
- 至少一个测试点为 `WA`

说明：

- 不要使用未定义行为代码测试 `WA`
- 例如数组越界、空指针解引用等，不保证稳定表现为 `WA`

## CE

题目：`A + B Problem`

```cpp
#include <bits/stdc++.h>
using namespace std;

int main() {
  int a, b;
  cin >> a >> b;
  cout << a + << "\n";
  return 0;
}
```

预期：

- 最终状态 `CE`
- `stderr` 中应出现编译器报错

## TLE

题目：`A + B Problem`

```cpp
#include <bits/stdc++.h>
using namespace std;

int main() {
  while (true) {
  }
}
```

预期：

- 最终状态 `TLE`

## RE

题目：`A + B Problem`

```cpp
#include <bits/stdc++.h>
using namespace std;

int main() {
  int x = 0;
  cout << 1 / x << "\n";
  return 0;
}
```

预期：

- 最终状态 `RE`

## Python 快速回归

### Python AC

```python
a, b = map(int, input().split())
print(a + b)
```

### Python WA

```python
a, b = map(int, input().split())
print(b)
```

### Python RE

```python
a, b = map(int, input().split())
print(a / 0)
```

### Python TLE

```python
while True:
    pass
```

## 排查顺序

如果结果异常，按这个顺序检查：

1. frontend 是否连接了正确的 backend 端口
2. backend 是否成功把任务压入 Redis
3. worker 是否收到任务
4. worker 终端日志中的 `compile stderr`
5. 提交详情页里的 `stderr`
6. Docker 权限是否正常：

```bash
docker ps
```
