# TokenHub v0.7.0 测试清单

## 1. 安装版测试

测试文件：

```text
release/TokenHub Setup 0.7.0.exe
```

检查项：

- [ ] 安装包可以启动
- [ ] 可以选择安装路径
- [ ] 安装完成后可以打开 TokenHub
- [ ] 开始菜单中能找到 TokenHub，如果安装器支持
- [ ] 卸载入口正常，如果安装器支持
- [ ] 第一次打开不报错
- [ ] Settings 页面显示版本 0.7.0
- [ ] 数据库目录显示正常
- [ ] 关闭窗口后进入托盘
- [ ] 托盘可以打开主窗口
- [ ] 托盘可以退出程序

如果 Codex 或自动化环境不能点击安装向导，请由人工执行安装流程，并记录 Windows 未知发布者、SmartScreen 或杀毒软件提示。

## 2. 便携版测试

测试文件：

```text
release/TokenHub 0.7.0.exe
```

检查项：

- [ ] 双击可以直接运行
- [ ] 不需要安装
- [ ] 可以打开主窗口
- [ ] 可以创建托盘
- [ ] 可以启动/停止本地代理
- [ ] 可以关闭到托盘
- [ ] 可以彻底退出

## 3. 目录版测试

测试文件：

```text
release/win-unpacked/TokenHub.exe
```

检查项：

- [ ] 双击可以运行
- [ ] 缺少资源时不报错
- [ ] 图标显示正常
- [ ] 托盘图标正常

## 4. 功能测试

检查项：

- [ ] 添加 OpenAI 平台
- [ ] 添加 OpenRouter 平台
- [ ] 添加 DeepSeek 平台
- [ ] API Key 显示脱敏
- [ ] 重启后配置仍存在
- [ ] 删除平台后同步删除
- [ ] 设置预算规则
- [ ] Mock 预算提醒可触发
- [ ] UsageLogs 可以显示记录
- [ ] ProxyMode 可以启动本地代理
- [ ] ProxyMode 可以停止本地代理
- [ ] 默认代理地址为 http://127.0.0.1:8787/v1
- [ ] Dashboard 可以看到本地代理统计

## 5. 安全测试

检查项：

- [ ] 控制台不输出完整 API Key
- [ ] 日志不保存完整 API Key
- [ ] raw_usage_json 不保存完整 prompt
- [ ] 截图不包含真实 API Key
- [ ] README 不包含真实 API Key
- [ ] RELEASE_NOTES 不包含真实 API Key
- [ ] Git 提交中不包含 .env / 数据库 / 日志 / release 文件

## 6. Windows 安全提示

记录：

- 是否出现“未知发布者”：
- 是否出现 SmartScreen 提示：
- 是否被杀毒软件拦截：
- 如果出现，记录提示文字和截图位置：

说明：

当前版本未做代码签名，如果 Windows 提示未知发布者，这是测试版正常情况。
