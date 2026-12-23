# CQU 快捷登录

Chrome MV3 扩展，为每个安装实例维护独立的重庆大学统一认证会话。Auth 负责设备授权、额度、云端学校会话和撤销；扩展后台按版本同步限定于 `sso.cqu.edu.cn` 的 Cookie，不读取或保存学校密码。

扩展开启时，云端登录信息会覆盖统一认证域下的同名 Cookie。**如需手动登录，请先关闭插件开关。**

扩展用 `reconcile` 检查云端版本。版本变化或本地 Cookie 不一致时，扩展通过 `exports` 获取登录信息，写入并读回核对后提交 `receipts`。回执只确认本地写入，学校仍可能要求登录。主票缺失时可补写一次，学校再次拒绝就用 `retry_session` 申请新会话。

源码版本见 `package.json`，v3 消息结构由 Auth 生成到 `src/shared/protocol-v3.generated.ts`。详见[协议设计](docs/superpowers/specs/2026-09-15-quicklogin-020-protocol-design.md)和[发布记录](docs/operations/quicklogin-release.md)。

本仓库是正式扩展源码；`experiment/` 仅保留早期验证材料，不能作为 Chrome 加载目录。

## 安装与自动更新

日常使用请安装 [Chrome 商店版](https://chromewebstore.google.com/detail/ainapeknaclcpoioimonkodmoakhacjd)。Chrome 在启动及之后每隔数小时检查商店更新；新版下载完成后，扩展等待正在进行的授权、同步和 Cookie 操作结束，再自动应用更新，保留设备身份及授权。

服务端明确要求升级时，扩展会主动检查商店；弹窗的“更新插件”也会触发检查并显示结果。连续检查会合并并限频，检查失败不会变更登录状态。商店审核中的版本尚不能被客户端获取；从 0.4.x 首次升级到支持此流程的版本仍由 Chrome 原有更新机制完成。若一直停留旧版，可在 `chrome://extensions` 开启开发者模式后点击“更新”，或重启 Chrome，让已下载的更新生效。

本地加载的 Canary / 已解压版本仍需替换原安装目录并重新加载，不能通过商店自动更新。

## 本地构建

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm test
pnpm run build
pnpm run check:package
```

在 `chrome://extensions` 开启开发者模式，选择“加载已解压的扩展程序”，目录必须是本仓库生成的 `dist/`。不要选择仓库根目录或 `experiment/extension/`。

已有 0.1.x 安装时，在原加载目录替换为新包内容后重新加载，保留设备身份和授权。升级会重新核验 Cookie，不沿用旧版“已同步”标记。`build-info.json` 记录源码提交、协议版本和共享契约指纹。Auth 设置页的“重新连接此设备”通过限于 Auth 来源的一次性消息完成授权恢复，避免误占新设备名额。

## Auth 公开配置

扩展只包含公开配置，定义在 `src/shared/config.ts`：Auth origin、public OAuth `clientId` 和 API 路径。正式构建前必须让这些值与 Auth 管理模型登记的客户端一致：

- public client，`tokenEndpointAuthMethod=none`，不使用 `client_secret`；
- PKCE S256 必选，不能跳过 consent；
- 固定回调 `https://<extension-id>.chromiumapp.org/`；
- scope 为 `openid offline_access cqu:quicklogin:device`；
- CORS Origin 为精确的 `chrome-extension://<extension-id>`。

当前 canary 使用固定扩展 ID `igfidegfgfoofnoncpmbcokbffjmmook` 和 public clientId `cqu-quicklogin-chrome`。Chrome Web Store 条目 ID 为 `ainapeknaclcpoioimonkodmoakhacjd`，两个回调已登记；Origin 配套与提交状态见 [商店材料](CHROMEWEBSTORE.md)。

## 开关和所有权

网站总开关控制整个账号；插件子开关只控制当前安装实例。关闭总开关保留名额和子开关意图；退出设备会立即撤销该 grant。额度按已启用且未退出的设备计数，降低额度会停用较旧设备，不会退出它们。

关闭或撤销授权后，扩展会取消旧任务，只清理仍与扩展写入记录一致的 Cookie。

## 验证边界

自动化结果和真实浏览器验收分开记录在 [验收记录](docs/acceptance/quicklogin.md)。迁移、客户端登记、mode 切换和发布步骤见 [发布门禁](docs/operations/quicklogin-release.md)。本地测试通过不代表已部署、学校真实页面已登录或 Chrome Web Store 已批准。


## 官网与版本发布

官网源码位于 `website/`，使用 `pnpm run dev:website` 预览；生产构建为 `pnpm run build:website`，检查为 `pnpm run typecheck:website` 和 `pnpm run check:website`。输出 `website/dist/` 不进入扩展 ZIP。

发布入口及版本门禁见 [发布约定](docs/agents/release.md) 和仓库 release 工作流。Auth 每次下载校验会话和内测资格；初次配置见 [官网验收记录](docs/acceptance/quicklogin-website.md)。

官网通过 Cloudflare Workers Builds 连接 main 部署，Worker 名称为 `quick-login-website`；插件包发布以 GitHub Actions 工作流为准。

CI、官网构建门禁和 artifact 校验命令见 [CI/CD](docs/ci-cd.md)。

Chrome 商店自动上传、送审、等待队列和 Verified CRX Uploads 配置见 [商店 CD 运维](docs/operations/quicklogin-webstore-cd.md)。

Cloudflare 的根目录保持仓库根目录。根级 `wrangler.jsonc` 是官网唯一部署配置，`assets.directory` 指向 `website/dist`，`previews: {}` 支持默认 `npx wrangler preview`；扩展构建目录 `dist` 不会作为网站资源发布。

开发约定见 [AGENTS.md](AGENTS.md)。
