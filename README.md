# TraceFlow · 看见代码怎么运行

A local visual debugger for Python, Java and C++. Step through Python, replay threaded programs, and follow changes to variables and files. The interface and error explanations are in Chinese.

**第 3 行报错，原因却在第 7 行？** 打开「工具 → 示例库 → 排序后为什么取不到第一名？」。沿着控制台里的传参和赋值记录往回走，你会发现 `scores.sort()` 改变了原列表，却把 `None` 交给了下一次调用。

![TraceFlow 全览模式下逐行修改 JSON](TraceFlow-live-all.gif)

[切换到聚焦模式演示](TraceFlow-live-focus.gif) · [使用手册](GUIDE.md) · [14 个示例](examples.js) · [反馈问题](https://github.com/wpyyz/TraceFlow/issues)

## 在本机运行

准备 Node.js 24 和想调试的语言环境。Windows 用户也可在下载并解压源码后双击「启动 TraceFlow.cmd」。

```sh
git clone https://github.com/wpyyz/TraceFlow.git
cd TraceFlow
npm ci --ignore-scripts
node server.js --portable
```

打开终端打印的完整本地链接。直接按播放键就能看预录的循环示例。点击「运行」才会执行编辑器里的代码。

> **只运行可信代码。** TraceFlow 使用当前账户权限执行程序，没有系统沙箱。代码可以访问本机文件和网络。不要把服务或带密钥的启动链接分享给他人。回看步骤不会撤销真实操作。

| 环境 | 支持范围 |
| --- | --- |
| Python 3.12 | 单线程逐行调试，支持暂停、回看和部分错误溯源。多线程程序先执行后回放 |
| JDK 21 | 通过 JDI 记录执行过程，需能调用 java 和 javac |
| C++17 | 通过 G++ 和 GDB 记录执行过程。Windows x64 可使用 npm 安装的可选 MinGW 工具链 |

目前主要在 Windows x64 上测试。只体验 Python 可用 `npm ci --ignore-scripts --omit=optional` 跳过 MinGW 下载。可设置 `TRACE_PYTHON` 指定解释器。

## 三个值得试的地方

- **聚焦与全览**　用「循环求和」在第 6 行设断点。聚焦观察当前作用域，全览点 total 查看每次赋值，点历史记录回到对应步骤。
- **多线程**　运行「订单结算」，观察主线程和工作线程的高亮框如何分开。回放顺序来自本次执行记录。
- **文件变化**　运行「逐行修改 JSON」，打开文件时看左栏，写入、截断时看悬浮窗。点击正文展开嵌套结构。Python 会刷新可写流，可能影响缓冲时机。Java 和 C++ 的文件变化以调试停点的磁盘快照为准。

## 开发与反馈

运行 `npm test` 检查三个语言环境、示例、文件读写与错误处理。浏览器测试另需 Playwright 和 Chrome。Windows 下可用 `build.ps1` 在本机构建便携目录和 VS Code 扩展，需 Python、Node.js 和 .NET Framework 编译器。扩展只把选区或当前文件发送到本机页面，运行由用户触发。

欢迎提交最小复现代码、预期结果、实际表现和语言版本。请先移除私密信息。尤其欢迎 Java 和 C++ 用户反馈复杂对象、线程与文件缓冲相关的问题。

[MIT License](LICENSE) · 第三方依赖沿用各自的许可证。
