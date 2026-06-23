# Screenshots

GitHub Release 前可在这里放置截图。建议补充：

| 截图 | 建议文件名 | 拍摄重点 |
| --- | --- | --- |
| Dashboard 首页 | `dashboard.png` | 总览、预算概览、自动刷新状态 |
| Providers 平台管理 | `providers.png` | 平台列表、API Key 脱敏显示 |
| ProxyMode 本地代理 | `proxy-mode.png` | 代理地址 `http://127.0.0.1:8787/v1`、启动/停止按钮 |
| Budget 预算提醒 | `budget.png` | 预算规则、提醒中心 |
| UsageLogs 用量日志 | `usage-logs.png` | 日志表格、空状态或 Mock 数据 |
| Settings 设置 | `settings.png` | 版本号、数据库路径、开机自启动、启动到托盘 |
| 托盘菜单 | `tray-menu.png` | 打开、刷新、代理、今日花费、开机自启动、退出 |
| Windows 安装界面 | `installer.png` | 安装路径选择或安装完成页面 |

## 拍摄步骤

1. 使用 Mock 数据或测试账号，不使用真实生产 API Key。
2. 打开对应页面，确认页面没有完整 API Key、真实账单和隐私 prompt。
3. 如果 Settings 页面显示完整用户路径，请遮挡用户名或敏感目录。
4. 截图保存为上表建议文件名。
5. 放入 `docs/screenshots/`。
6. 上传 GitHub Release 或 README 前再次检查截图。

截图前请清空或遮挡所有 API Key。

不要上传包含完整 API Key、隐私 prompt、真实账单敏感信息或用户数据库路径的截图。
