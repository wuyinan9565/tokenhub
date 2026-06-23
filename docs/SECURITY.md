# TokenHub 安全说明

TokenHub 是本地桌面工具。

## API Key

- API Key 只保存在用户本机
- 使用本地加密存储
- 不上传服务器
- 不写入日志
- 前端只显示脱敏 Key

## Prompt

- 默认不保存完整 prompt
- 本地代理默认只记录 token、模型、平台、时间、费用
- raw_usage_json 不包含完整 messages

## 数据

- 数据保存在本地 SQLite
- 不做云端同步
- 不做远程遥测
- 不上传用户数据

## 截图提醒

提交 issue 或反馈时，不要上传包含完整 API Key 的截图。
