# TokenHub v0.7.0 Release Notes

TokenHub v0.7.0 是第一个面向 Windows 用户的可安装测试版本。

## 当前支持

- OpenAI 官方 usage / costs 查询
- OpenRouter credits / key 查询
- DeepSeek balance 查询
- OpenAI-compatible 本地代理记账
- 本地 SQLite 用量记录
- API Key 本机加密保存
- 预算提醒和提醒中心
- 自动刷新
- Windows 托盘常驻
- 开机自启动
- 启动后最小化到托盘

## 安装前注意事项

- 这是测试版本，建议先用少量平台账号验证。
- Windows 可能提示未知发布者，这是因为当前版本尚未进行代码签名。
- 如需便携测试，可使用便携版 exe。
- 如需长期使用，建议使用安装包。

## API Key 安全说明

- API Key 只保存在你的电脑上。
- TokenHub 不会上传 API Key 到服务器。
- TokenHub 不会把完整 API Key 写入日志。
- 默认不保存完整 prompt。
- 反馈问题时不要上传包含完整 API Key 的截图。

## 已知限制

- 本地代理暂只支持 `POST /v1/chat/completions`。
- 暂不支持图片、音频、embeddings、responses 等接口统计。
- DeepSeek 当前主要显示余额。
- OpenRouter 某些额度字段可能因账号或 Key 状态为空。
- 模型价格表仍是初版，未知模型可能无法估算费用。
- 当前没有云同步、登录系统或团队权限。

## 反馈问题时请提供

- TokenHub 版本号：v0.7.0。
- Windows 版本。
- 使用的是安装包还是便携版。
- 出问题的页面名称。
- 操作步骤。
- 错误提示截图。
- 是否使用本地代理。

请不要提供完整 API Key、完整请求头、包含隐私内容的 prompt 截图或数据库文件。
