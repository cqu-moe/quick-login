# QuickLogin 架构与并行开发入口

扩展让每个安装实例独立维持学校登录。一次用户操作可能跨过三个各有生命周期的系统。Auth 管理设备授权和云端会话，浏览器保存实际学校 Cookie，后台将两端事实对账。Auth 网页退出与设备撤销是不同事件。协议状态和并发条件详见[协议设计](../superpowers/specs/2026-09-15-quicklogin-020-protocol-design.md)。

## 运行路径

图中的箭头表示调用、消息或构建输入。官网是独立构建的静态多页面应用，Cloudflare Worker 提供静态资源。

```mermaid
flowchart LR
  Popup[popup/main] -->|消息| BG[background/index 与 messages]
  CAS[content/index 与 status-banner] -->|消息与表单观察| BG
  Settings[Auth 设置页] -->|外部消息| Ext[background/external]
  Ext --> Connect[connection 与 auth]
  BG --> Connect
  BG --> Sync[sync]
  Connect --> Sync
  Sync --> API[api-v3]
  API --> Auth[独立 Auth 服务]
  Connect --> Auth
  Sync --> Cookies[cookie-store 与 cookie-journal]
  Cookies --> Chrome[Chrome Cookies]
  BG --> Recovery[school-recovery]
  Recovery --> ChromeTabs[Chrome Tabs]
  Sync --> Storage[background/storage]
  BG --> View[shared/popup-view]
  Popup --> View
  View --> Protocol[Auth 生成的 v3 契约]
  API --> Protocol
  Site[website/src/download] -->|资格与版本下载| Auth
  Notes[docs/releases] --> SiteBuild[website/releases 与 Vite]
  SiteBuild --> Assets[Cloudflare 静态资源]
  Notes --> Release[scripts/release.py]
  Release --> Canary[不可变 Canary 与频道指针]
  Canary --> Store[prepare_webstore → sign_webstore → webstore]
```

## 状态所有权

| 事实 | 权威来源与写入点 | 消费与核验 |
| --- | --- | --- |
| 账号、额度、设备启用状态、云端会话版本 | Auth。客户端 `api-v3` 解析响应，`sync` 采纳快照并核对版本 | `shared/protocol-v3.generated.ts` 由 Auth 生成，包检查核对摘要。离线快照保留观测时间 |
| 本机连接意图与设备凭据 | `connection` 协调一次连接，`auth` 管理授权过程、换发和撤销，`storage` 串行提交本地状态 | `authGeneration` 隔离授权代次。`storage.test.ts` 覆盖旧安装迁移与未来 schema 拒绝 |
| 本机启用意图、手动模式、待提交命令 | `sync` 的命令入口更新 `LocalState`，`storage` 持久化。用户操作可使在途任务失效 | 弹窗发送消息，后台检查意图和 `localGeneration`。worker 重启后从存储恢复 |
| 学校登录与已接管 Cookie | Chrome 的实际 Cookie 由 `cookie-store` 检查。托管清单记录摘要，`cookie-journal` 保存写入进度与会话级恢复材料 | 常规同步、一次切换与页面恢复对证据有不同要求。比对摘要、有效期和本人确认的约束见相应测试 |
| 应用回执、报告序号、服务器确认 | `api-v3` 发送本机报告、解析响应。`sync` 将当前导出与回执关联并提交结果 | 页面导航还要求 `school-recovery` 检查同一文档、恢复轮次与最新读回。确认回执不能单独证明学校页面登录成功 |
| UI 状态 | `shared/popup-view` 根据协议视图和本机事实投影。弹窗拥有焦点、进行中操作等临时 UI 状态；内容脚本拥有页面观察及输入生命周期 | 两端经过消息契约获得状态。敏感操作的授权和 sender 校验留在后台 |
| 更新与遥测 | `updates` 负责更新检查节流、进行中任务及重新加载。`background/posthog` 管理扩展遥测客户端，`website/src/telemetry` 管理官网客户端 | 两端共用 `shared/posthog-options` 的采集默认值和 `shared/posthog-privacy` 的事件清理。身份、持久化和录制按产品表面区分 |
| 官网资格、下载与发布记录 | Auth 判定每次下载资格。官网读取资格与公开版本信息，页面生命周期控制取消和刷新。发布说明维护在 `docs/releases` | `release.py` 校验包、不可变记录和频道指针。商店转包、签名、送审各有独立输入输出 |

## 修改位置与验证入口

| 改动范围 | 首先定位 | 回归入口 |
| --- | --- | --- |
| UI、设计系统、输入事件 | `.design/README.md` 指向上游主题与品牌。弹窗和官网各自组织布局。演示页复用弹窗 CSS，学校提示适配宿主页面 | popup/content 测试、独立 Chromium 弹窗冒烟和内容事件检查 |
| 协议、配置、错误与重试 | `shared/config.ts` 维护公共端点，生成契约维护 v3 定义。HTTP 问题由 `api-v3` 解释；`sync` 根据故障和恢复状态安排 alarm；UI 等待超时由 `ui-message` 处理 | `api-v3.test.ts`、`auth.test.ts`、`sync-v3.test.ts`、`check:package` |
| 存储与恢复 | 本机数据类型在 `shared/contracts.ts`，持久化和迁移入口在 `background/storage.ts`。Cookie 写入序列与本地状态提交各自串行 | storage、cookie-journal、cookie-store、school-recovery 测试 |
| 权限与身份 | Manifest 声明安装权限。后台按内部弹窗、学校页面与外部设置页分别接收消息；`auth` 拥有设备授权 | index、external、auth-recovery 测试及产物 permissions/CSP 检查 |
| 官网、品牌、版本展示 | `website/vite.config.ts` 组装多页、局部模板与 RSS，`website/src/main.ts` 安装行为，`download.ts` 管理资格和下载链接 | 官网单测、类型检查、实际构建后的 `check:website` |
| 发布、观察与验收 | 两个 Vite 构建各有输出。Python 发布工具复用归档和读回实现。E2E 的 `run.mjs` 分组，`run-single.mjs` 管理单轮资源、证据和清理 | [CI/CD](../ci-cd.md)、[E2E 说明](../../e2e/README.md)、[发布约定](release.md) |

`src/test` 提供合成 Chrome 环境和协议夹具。`experiment` 与日期化的 `docs/research` 保存历史依据。改活动实现时，也要核对研究目录里仍可执行的独立测试入口。运行时边界见 [ADR 0001](../adr/0001-runtime-ownership.md)，本机投影与回执见 [ADR 0002](../adr/0002-local-report-and-receipts.md)，已验证批次与后续候选见[治理进度](architecture-progress.md)。
