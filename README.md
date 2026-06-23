# TokenHub

本地 AI API 成本监控器 / AI API 油表

TokenHub 是一个 Windows 桌面工具，帮助你监控 OpenAI、OpenRouter、DeepSeek 以及 OpenAI-compatible 请求的用量、余额和费用，防止 API 账单失控。

当前版本：v0.7.0 Alpha / Windows 测试版。

注意：当前是测试版，未做代码签名，Windows 可能提示未知发布者。建议先使用便携版测试。API Key 只保存在本机，不上传服务器；反馈截图时不要包含完整 API Key。

## 核心卖点

- 本地运行，不上传 API Key
- 支持 OpenAI / OpenRouter / DeepSeek
- 支持本地代理统计
- 支持预算提醒
- 支持托盘常驻
- 支持 Windows 安装包和便携版

## 适合谁用

- 经常调用多个 AI API 平台的个人开发者。
- 需要查看 token 用量、费用和余额的小团队。
- 想给 OpenAI-compatible 项目加一个本地“油表”的用户。
- 不希望 API Key 上传到第三方服务器的用户。

## 核心功能

- 平台账号管理：OpenAI、OpenRouter、DeepSeek、OpenAI-compatible。
- API Key 本机加密保存。
- OpenAI 官方 usage / costs 查询。
- OpenRouter credits / key 查询。
- DeepSeek balance 查询。
- 本地代理统计 OpenAI-compatible `POST /v1/chat/completions`。
- SQLite 本地用量记录。
- 全局或单个平台每日 / 每月预算提醒。
- 自动刷新和提醒中心。
- Windows 托盘常驻。
- 开机自启动。
- 启动后最小化到托盘。
- Windows 安装包和便携版打包配置。

## 支持平台

- OpenAI
- OpenRouter
- DeepSeek
- OpenAI-compatible 本地代理
- 通义千问、豆包等兼容 OpenAI API 的平台可通过 OpenAI-compatible 方式接入

## 截图

截图待补充，截图说明见 [docs/screenshots](docs/screenshots)：

- Dashboard
- Providers
- ProxyMode
- Budget
- Settings

## 安装方法

从 GitHub Releases 下载 Windows 安装包或便携版：

- 安装包示例：`TokenHub Setup 0.7.0.exe`
- 便携版示例：`TokenHub 0.7.0.exe`

安装包适合长期使用，便携版适合临时测试。首次启动后，数据库和本地配置会保存在 Electron 的 userData 目录中，具体路径可在“设置”页面查看。

当前 v0.7.0 未做代码签名，如果 Windows 提示未知发布者，这是 Alpha 测试版的正常情况。

## 开发运行方法

```powershell
npm install
npm run dev
```

如果当前环境没有 npm，可使用 pnpm：

```powershell
pnpm install
pnpm run dev
```

开发命令会同时启动 Vite 页面服务和 Electron 桌面窗口。

## Windows 打包方法

发布前检查：

```powershell
npm run check:preflight
```

构建前端：

```powershell
npm run build
```

生成 Windows 安装包和便携版：

```powershell
npm run dist:win
```

仅生成未安装目录包：

```powershell
npm run pack
```

打包产物输出到 `release/`，该目录不会提交到 Git。

## 如何添加 OpenAI

1. 打开“平台管理”。
2. 新建平台，选择 OpenAI。
3. 填写显示名称和 API Key。
4. 监控模式选择“官方接口”。
5. 保存后到 Dashboard 点击“刷新全部平台”。

OpenAI 的组织用量和费用接口通常需要 Admin API Key；普通项目 Key 可能只能调用模型，无法读取组织级 usage / costs。

## 如何添加 OpenRouter

1. 打开“平台管理”。
2. 新建平台，选择 OpenRouter。
3. 填写 API Key。
4. 保存后刷新。

OpenRouter 不同 Key 或账号状态下返回字段可能不同，某些额度字段为空属于正常情况。

## 如何添加 DeepSeek

1. 打开“平台管理”。
2. 新建平台，选择 DeepSeek。
3. 填写 API Key。
4. 保存后刷新。

DeepSeek 当前主要读取 balance 接口，因此页面重点显示余额信息。

## 如何启动本地代理

1. 打开“本地代理”页面，或使用托盘菜单。
2. 选择默认代理平台。
3. 默认代理地址是 `http://127.0.0.1:8787/v1`。
4. 点击“启动代理”。
5. 把原项目里的 `base_url` 改成 TokenHub 的代理地址。

第一版本地代理支持：

```text
POST /v1/chat/completions
```

如果平台没有返回 `usage` 字段，TokenHub 会记录请求次数，但 token 和费用可能为 0。

## 如何设置预算提醒

1. 打开“预算提醒”。
2. 新建全局预算或单个平台预算。
3. 选择每日或每月。
4. 设置币种 USD / CNY 和预算金额。
5. 默认在达到 80% 和 100% 时提醒。

自动刷新或手动检查预算时，TokenHub 会写入提醒中心，并尝试发送系统通知。同一规则在同一天或同一个月的同一提醒等级不会重复提醒。

## 如何使用托盘常驻

点击窗口关闭按钮时，TokenHub 不会直接退出，而是隐藏到 Windows 系统托盘。这样自动刷新、本地代理和预算检查可以继续运行。

从托盘菜单可以：

- 打开 TokenHub
- 立即刷新全部平台
- 启动或停止本地代理
- 查看今日花费
- 开启或关闭开机自启动
- 彻底退出程序

如果想真正退出，请在托盘菜单点击“退出”。

## 如何开启开机自启动

1. 打开“设置”。
2. 找到“开机自启动”。
3. 打开开关。

开启后，TokenHub 会在 Windows 登录后自动启动，并默认进入托盘。

如果还希望手动启动时也不弹出主窗口，可以打开“启动后最小化到托盘”。该设置默认关闭，避免用户找不到软件。

## 安全说明

- API Key 只保存在用户本机。
- Windows 环境优先使用 Electron safeStorage 加密 API Key。
- TokenHub 不上传 API Key 到服务器。
- TokenHub 默认不保存完整 prompt。
- TokenHub 不记录完整 API Key。
- 本地代理默认只监听 `127.0.0.1`。
- 数据库、日志、用户配置、打包产物和 `.env` 已加入 `.gitignore`。
- 发布前检查脚本会扫描明显的敏感文件和疑似真实 API Key 字符串。

## 常见问题

### 为什么 OpenAI 需要 Admin Key

OpenAI 的 usage / costs 查询通常是组织级接口，普通项目 Key 可能没有权限读取。模型调用能成功，不代表 usage / costs 查询一定能成功。

### 为什么 DeepSeek 只显示余额

当前版本只接入 DeepSeek 官方 balance 接口，重点显示账户余额。更细的用量统计可通过本地代理记录。

### 为什么 OpenRouter 有些字段为空

OpenRouter 的 credits 和 key 接口返回内容会受账号、Key 和额度配置影响。接口没有返回的字段会显示为空或暂无数据。

### 为什么模型显示价格未知

TokenHub 内置价格表只覆盖常见模型。未知模型会记录 token，但不会估算费用。后续版本会扩展价格表和自定义价格。

### 为什么关闭窗口后软件还在运行

这是托盘常驻设计。关闭窗口只是隐藏到托盘，方便继续自动刷新、预算提醒和本地代理。

### 如何彻底退出软件

右键系统托盘里的 TokenHub 图标，点击“退出”。

## 当前限制

- 本地代理第一版只支持 `POST /v1/chat/completions`。
- 暂不支持 `/v1/responses`、`/v1/embeddings`、图片、音频接口。
- 暂不支持 Claude 原生接口或 Gemini 原生接口。
- 暂不支持多设备同步、云端备份、登录系统或支付系统。
- 预算提醒基于已记录到本机 SQLite 的费用数据。
- 模型价格表仍是内置初版，可能需要手动扩展。

## 后续计划

- 扩展本地代理支持的接口类型。
- 增加自定义模型价格表。
- 增加更多图表和导出能力。
- 增强预算策略。
- 完善 GitHub Release 截图和安装说明。
