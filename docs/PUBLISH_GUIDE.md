# TokenHub v0.7.0 Alpha 发布指南

本指南用于手动创建 GitHub 仓库和 Release。不要在没有确认的情况下自动上传、自动发布或自动推送。

## 1. 创建 GitHub 仓库

建议仓库名：

```text
tokenhub
```

仓库描述：

```text
TokenHub 是一个本地 AI API 成本监控器，支持 OpenAI、OpenRouter、DeepSeek 与 OpenAI-compatible 本地代理记账。
```

建议先创建私有仓库或测试仓库，确认 README、截图和 Release 文案无敏感信息后再公开。

## 2. 推送代码

命令示例：

```powershell
git remote add origin 仓库地址
git branch -M main
git push -u origin main
```

注意：

- 不要推送 `release/` 目录。
- 不要推送 `node_modules/`。
- 不要推送 `.env`、数据库、日志或用户配置。
- 推送前执行 `git status`，确认只有源码和 docs 被跟踪。

## 3. 创建 Release

Tag：

```text
v0.7.0
```

Title：

```text
TokenHub v0.7.0 - Windows Alpha 测试版
```

Release 正文使用：

```text
docs/GITHUB_RELEASE_v0.7.0.md
```

Release 正文顶部必须保留：

```text
注意：这是 Alpha 测试版，未做代码签名，Windows 可能提示未知发布者。建议先使用便携版测试。
```

## 4. 上传附件

上传：

- `TokenHub Setup 0.7.0.exe`
- `TokenHub 0.7.0.exe`

不要上传：

- 数据库
- `.env`
- 日志
- 用户配置
- `node_modules`
- `release/win-unpacked`

## 5. 发布前确认

- [ ] preflight 通过
- [ ] release 文件能打开
- [ ] README 没有真实 API Key
- [ ] RELEASE_NOTES 没有真实 API Key
- [ ] 截图不包含敏感信息
- [ ] Windows 未知发布者提示已在文档中说明
- [ ] `release/` 没有进入 Git 提交
- [ ] `docs/TESTING_CHECKLIST.md` 中安装包、便携版、目录版测试已完成或已标注待人工测试

## 6. 安装包人工测试步骤

如果当前环境不能点击安装包，请在 Windows 桌面上手动执行：

1. 双击 `release/TokenHub Setup 0.7.0.exe`。
2. 记录是否出现“未知发布者”或 SmartScreen 提示。
3. 继续安装流程，选择一个测试安装目录。
4. 安装完成后启动 TokenHub。
5. 打开 Settings，确认版本为 `0.7.0`，数据库路径正常显示。
6. 关闭窗口，确认进入托盘。
7. 右键托盘菜单，测试“打开 TokenHub”和“退出”。
8. 卸载 TokenHub，确认卸载入口正常。
9. 不要在测试截图中显示完整 API Key 或真实账单数据。
