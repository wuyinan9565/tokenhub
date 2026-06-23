# TokenHub v0.7.0 测试版使用说明

这是 TokenHub 的第一个 Windows 测试版。请先用测试账号或少量平台配置试用。

## 下载哪个文件

如果你想安装到电脑：

```text
TokenHub Setup 0.7.0.exe
```

如果你只想临时试用：

```text
TokenHub 0.7.0.exe
```

## 第一次打开可能出现什么

Windows 可能提示未知发布者，这是因为当前测试版还没有代码签名。

如果出现 SmartScreen 提示，可以选择“更多信息”后继续运行。请只从可信发布链接下载 TokenHub。

## 如何退出软件

关闭窗口不会退出，只会进入右下角托盘。

如需彻底退出：

```text
右键托盘图标 → 退出
```

## 如何添加平台

进入“平台管理”页面，添加 OpenAI、OpenRouter 或 DeepSeek。

保存后，API Key 只会脱敏显示。不要把完整 API Key 截图发给别人。

## 如何启动本地代理

进入“本地代理”页面，确认默认代理地址：

```text
http://127.0.0.1:8787/v1
```

点击“启动代理”后，可以把支持 OpenAI-compatible 的项目 `base_url` 改成该地址。

## 安全提醒

- 不要把完整 API Key 截图发给别人。
- TokenHub 默认只在本机保存 Key，不上传服务器。
- 默认不保存完整 prompt。
- 不要把本地数据库文件发给别人。

## 如何反馈问题

请使用 `docs/FEEDBACK_TEMPLATE.md` 中的模板。

反馈时可以提供截图，但必须遮挡：

- 完整 API Key
- 真实账单金额
- 隐私 prompt
- 本机敏感路径
