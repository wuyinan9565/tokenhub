# TokenHub v0.7.0 - Windows Alpha 测试版

注意：这是 Alpha 测试版，未做代码签名，Windows 可能提示未知发布者。建议先使用便携版测试。

## 这是什么

TokenHub 是一个本地 AI API 成本监控器，可以帮助你查看 OpenAI、OpenRouter、DeepSeek 的用量、余额和费用，并通过本地代理统计 OpenAI-compatible 请求成本。

## 适合谁

- 使用 OpenAI API 的用户
- 使用 DeepSeek API 的用户
- 使用 OpenRouter 的用户
- 使用多个模型 API 的开发者
- 担心 API 账单失控的人
- 想要本地监控、不想上传 API Key 的用户

## 当前功能

- OpenAI usage / costs 查询
- OpenRouter credits / key 查询
- DeepSeek balance 查询
- 本地代理统计 OpenAI-compatible chat completions
- SQLite 本地记录
- API Key 本地加密存储
- 预算提醒
- 自动刷新
- 托盘常驻
- 开机自启动
- Windows 安装包和便携版

## 下载

请上传以下文件到 GitHub Release：

- TokenHub Setup 0.7.0.exe
- TokenHub 0.7.0.exe

注意：不要把 release/ 目录提交到 Git 仓库。

## 安全说明

- API Key 只保存在你的电脑本机
- 不上传服务器
- 默认不保存完整 prompt
- 不记录完整 API Key
- 未做代码签名，Windows 可能提示未知发布者
- 反馈截图不要包含完整 API Key

## 已知限制

- OpenAI 用量查询通常需要 Admin API Key
- DeepSeek 当前主要显示余额
- 本地代理第一版只支持 POST /v1/chat/completions
- 未做代码签名
- 暂不支持 macOS
- 暂不支持 Claude / Gemini 原生接口

## 反馈问题

请反馈：

- Windows 版本
- 使用的是安装版还是便携版
- 是否能打开主窗口
- 是否能看到托盘图标
- 是否能正常退出
- 是否出现安全提示
- 错误截图，但不要包含 API Key
