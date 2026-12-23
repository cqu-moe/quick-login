# 2026-12-23 · 0.5.12 本地候选，未发布

- 配套 Auth 已更新至 `8dbe6621f4b499da18d15f4516bc7495e3323fd3`。普通账号与设备共用 6 至 7 小时重登计划和登录前清票。返回原票时不刷新登录时间。Auth 两套类型检查、模块边界、1189 项应用测试和 628 项 DO 测试通过。
- 新联测使用扩展 `3ad6324` 和 Auth `8dbe662`，在 `.e2e/renew-v2-pair` 验证同名覆盖、双标签恢复、撤票后重新登录，3/3 通过且完成清理。与下列 ZIP 比较，14 个文件中只有 `build-info.json` 和 `background.js` 内的构建提交号变化，原包保持不变。定时测试使用模拟时钟，未在生产环境验证。
- 首轮扩展 `c1c8b7e2d509ada40267760d90583a5fc91384d9`，配套 Auth `feb11faf30556efc67571b3c2757fe404a9e9ca8`。本地版本沿用协议 v3。见[恢复诊断](../research/2026-12-23-session-recovery.md)。
- `cqu-quicklogin-0.5.12-canary.zip` 共 153105 字节，SHA-256 `c5c0bb7916a6bf558aab5ef630c50ad6470f9797f7bce9dbd154f10c1f208198`。CRC、14 个文件逐字节比对、版本和来源检查通过。全新 Chromium 配置从解压目录加载，后台及弹窗正常，未连接真实账号。
- 扩展 303 项 Vitest、36 项发布测试、类型检查、构建、包与官网检查、弹窗和内容事件检查通过。首轮 Auth 应用测试 1188 项、DO 测试 624 项通过。联测前一次模拟学校控制接口返回 400，清理超时后终止了测试 workerd，已核对容器、代理和临时镜像移除。单独重跑通过。首轮两仓干净提交在 `.e2e/final-pair` 验证同名覆盖及撤票恢复，2/2 通过且清理完成，后台文件摘要与 ZIP 一致。
- 未推送、打标签、部署 Worker 或更新商店。真实学校会话、线上升级和长时间使用情况待验证。

---

# 2026-11-18 0.5.10 Canary 与官网已发布，商店等待前版审核

- 按用户指定顺序，pnpm 0.5.9 先合并发布，登录恢复修复随后进入 [PR #53](https://github.com/cqu-moe/quick-login/pull/53)。head `1582439ab0d9e6a632fbe3978925550155708f05` 的 16 项检查全部通过，包含 [Checks](https://github.com/cqu-moe/quick-login/actions/runs/44141779960)、[完整桌面/手机 MV3 E2E](https://github.com/cqu-moe/quick-login/actions/runs/44141779873) 与官网预览；独立规范和需求审查无遗留问题，GitHub 无未解决审查线程。
- 正式源码及不可变标签 `v0.5.10`：`48908236be934783a4ddca9541ad1f463504b697`。[主线 Checks](https://github.com/cqu-moe/quick-login/actions/runs/44145042271)和 [Canary 发布](https://github.com/cqu-moe/quick-login/actions/runs/44145042009)成功。283 项应用测试、35 项发布工具测试、pnpm 冻结安装和扩展/官网/E2E 类型、构建及包检查通过；复现和修复边界见[排障记录](../research/2026-11-18-qr-login-recovery.md)。
- 同一合并提交的[完整主线 E2E](https://github.com/cqu-moe/quick-login/actions/runs/44145041950)通过全部 12 个桌面/手机分片和最终汇总，未重跑、未豁免失败；与 PR E2E 分开核验。
- 正式 `cqu-quicklogin-0.5.10-canary.zip`：155805 bytes，SHA-256 `9335b39c8912990bba7ec714903fd24e50a1a41806d7d423983bef5ca0ba6161`。R2 包、元数据和频道晋级读回通过；与实际下载的主线 CI artifact 摘要相同，CRC、manifest 和 build-info 来源核验通过。将该 ZIP 解压到全新消费者目录后，真实 Chromium 的后台与原生弹窗检查一次启动通过，清理后无剩余进程。
- 官网[生产构建](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/135e9620-9fbc-480b-9215-8d0ecb7a2545)在该提交上回读 version `6f10c6c7-9f19-4508-b450-bb0f07030b4b`。控制平面确认 deployment `51500466-422c-4fd7-a74b-6083cc25b8ae` 将 100% 流量交给该 version。
- [商店 CD](https://github.com/cqu-moe/quick-login/actions/runs/44145280579)成功完成可信源码重建、包比对及签名校验，2026-11-18 02:12:59（Asia/Shanghai）回读 `WAITING_REVIEW`，活动审核版本为 0.5.9，因此没有上传或提交 0.5.10。既有串行流程在前版审核结束后重新选择最新 Canary；没有撤销前版审核或进行并行人工上传。0.5.10 商店 ZIP：155436 bytes，SHA-256 `a3daa085c49997af3b53f10a9cc3fdebd189db99d6360ce374d7409fd80fbd62`；准备的 CRX：157802 bytes，SHA-256 `8a178b2a22a78dc43ab7ad4cc88f0b03a40e6528b74f7af79b99301ef00fc024`。
- 公开 HTTP 请求仍遇到 Cloudflare challenge，Chrome 因另一个扩展界面打开而阻止自动化。认证下载、匿名 401、线上资产字节和修复版真实学校扫码账号未验收，用户当前商店安装尚未升级到 0.5.10。最初学校票据失效原因仍未知。Auth 源码和 Worker 未在本次登录修复中修改。

---

# 2026-11-18 0.5.9 pnpm Canary 与官网已发布，商店待审核

- [PR #52](https://github.com/cqu-moe/quick-login/pull/52) 在 head `3c79bd3d867f1db4227b088fa900d4ed9c60323b` 的 16 项检查全部通过后合并，包含 [Checks](https://github.com/cqu-moe/quick-login/actions/runs/44137923428)、[完整 MV3 E2E](https://github.com/cqu-moe/quick-login/actions/runs/44137923466) 和官网预览。正式源码及不可变标签 `v0.5.9` 为 `b47e0feecd151960bf1bad26dffd6ce605de3419`。
- [Canary 发布](https://github.com/cqu-moe/quick-login/actions/runs/44141572681)成功，R2 不可变包、版本记录和频道指针读回通过。`cqu-quicklogin-0.5.9-canary.zip` 为 155735 bytes，SHA-256 `9a92d3fb4ad11aec43afec38fd8631a7fa943690dbfecee585ff80a99194298a`；与下载的[主线 Checks](https://github.com/cqu-moe/quick-login/actions/runs/44141572701) artifact 摘要相同，ZIP CRC、manifest 与 build-info 来源核验通过。它与本次排障最初未发布的 npm 0.5.9 候选不是同一个包。
- 官网[生产构建](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/48497074-1c20-4dcf-aa80-b6555b76be6d)在该合并提交上回报成功及 version `74715db8-39a4-4ce8-8fb5-92715dc062b2`；控制平面回读 deployment `ea23b4ca-62ed-4f57-ab8f-3cb7d5fc2105`，该 version 承接 100% 流量。
- 首次[主线 E2E](https://github.com/cqu-moe/quick-login/actions/runs/44141572685)的 core/mobile/3/4 第一轮在 OAuth token POST 报 `net::ERR_NETWORK_CHANGED`，尚未取得 deviceId 或进入学校恢复断言；第二轮与其余 11 个分片通过。失败的脱敏 trace 已保存。为避免同次重跑的同名 artifact 混淆，在同一提交启动[新运行](https://github.com/cqu-moe/quick-login/actions/runs/44143559455)，12 个分片及最终汇总全部通过；没有修改源码、放宽断言或删除原失败。
- [商店 CD](https://github.com/cqu-moe/quick-login/actions/runs/44141816693)完成可信源码重建比对、签名、上传和送审，2026-11-18 01:57:22（Asia/Shanghai）回读 `PENDING_REVIEW`，保持 Unlisted。商店 ZIP：155366 bytes，SHA-256 `449ff923d9e07e51e723238072bed1b8e613f65a57695b0733b89b1bbe55d78e`；CRX：157730 bytes，SHA-256 `0ef14637a9a1cc706aeac29d85d013b385bffb366153bf1c846221fefec6d96d`。摘要属于上传前校验值；送审不等于已上架。
- 公开元数据、匿名下载和官网 HTTP 请求均遇到 Cloudflare challenge 403；Chrome 自动化因另一个扩展界面打开而受阻，未关闭未知界面。认证下载、匿名 401、线上资产字节与真实学校账号未验收；控制平面部署成功不替代这些验收。

---

# 2026-11-10 0.5.8 正常 Cookie 轮换修复候选

- 分支 `codex/fix-issue-50-cookie-continuity`，基线 `b6e00a9fe15cf8e99d3a01a33f81370cf1d1c1ba`；修复 issue #50 的辅助 Cookie 正常轮换误判，保持完整 TGC 集合和 Cookie 删除/回滚所有权保护。没有修改 Auth、协议字段或扩展权限。
- 本地验证：279 项应用测试，扩展/E2E/官网类型检查，扩展构建/包检查及官网 7 页检查通过。修复前 3 个轮换用例为红，修复后通过；五个定向真实 Chromium 场景覆盖轮换、外来登录、手动取消、双标签恢复和撤销票据恢复。首轮容器启动异常及夹具 SameSite 断言失败均保留，相关重跑通过并完成清理。详见[诊断及修复记录](../research/2026-11-10-issue-50.md)。
- 提交前本地候选 `releases/cqu-quicklogin-0.5.8-canary.zip`：154956 bytes，SHA-256 `354b8d8231bff7bf631462a9e4a86d901725a3f1bffe0720343e48bb2cc38a88`；14 个文件、CRC、manifest 版本及逐字节构建比对通过。该包来自未提交工作区，build-info 的 sourceCommit 仍为基线，不能作为正式发布来源；正式包由合并后的可信流水线重建并另行记录。
- 用户已授权 PR、CI 全绿后合并及新版本发布。此条为提交前快照，不表示已推送、合并、部署或商店发布；真实学校账号尚未使用修复版验收。

---

# 2026-11-10 0.5.7 Canary 与官网已发布，商店待审核

- [PR #48](https://github.com/cqu-moe/quick-login/pull/48) 在 head `aee2cd7b610f06933d8ede890b0db8933f8ce0bc` 的 [Checks](https://github.com/cqu-moe/quick-login/actions/runs/42735403973)、[12 个 MV3 E2E 分片及汇总](https://github.com/cqu-moe/quick-login/actions/runs/42735403969) 和官网预览构建全部通过后 squash 合并。独立代码规范审查无阻断项，独立需求审查无发现；GitHub 无未解决审查线程。这两项是本地代理审查，不是 GitHub 的 APPROVED 记录。
- 发布源码及 `v0.5.7` 标签：`3ebd9d7479c3af201295c9eef838650ef4099471`。[主线 Checks](https://github.com/cqu-moe/quick-login/actions/runs/42736957546)、[Canary](https://github.com/cqu-moe/quick-login/actions/runs/42736957666) 与[同提交的完整 E2E 新运行](https://github.com/cqu-moe/quick-login/actions/runs/42739249106) 均成功；后者完整验证 12 个分片、各自两轮业务和最终证据汇总，等待进程在结束后再次核对了发布提交。
- [首次主线 E2E](https://github.com/cqu-moe/quick-login/actions/runs/42736957488) 的 devices/mobile 2/2 分片在 Docker 构建阶段报 `Unavailable: error reading from server: EOF`，两轮业务测试均未开始，汇总按规则失败。第二次尝试中该业务分片通过，但汇总取到同名旧产物：失败 artifact `13728130761`（01:38:59 UTC、14207 bytes）与通过 artifact `13727494521`（01:53:08 UTC、204914 bytes）共用 `quicklogin-e2e-3ebd9d7479c3af201295c9eef838650ef4099471-devices-mobile-11` 名称；旧报告缺失 viewport，汇总再次失败。因此以全新 workflow_dispatch 运行隔离产物，保留原日志和失败产物，源码、测试断言及准入规则均未修改。
- 正式 `cqu-quicklogin-0.5.7-canary.zip`：155834 bytes，SHA-256 `b19bddffb94d07586014a0cee90fb6de4d0cdd86d63b1dfb5ae176682ad75882`。R2 不可变包、版本记录与 Canary 指针读回通过。官网在现有 Auth 会话下实际下载的 ZIP 与主线 artifact `quicklogin-main-3ebd9d7479c3af201295c9eef838650ef4099471` 中的扩展 ZIP 逐字节一致；CRC、14 个运行文件、manifest 0.5.7 和 build-info 来源、协议及契约核验通过。
- 官网[生产自动构建](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/6e4cf020-810b-44c0-a6d2-49e950152983) 对应上述合并提交；09:37:10（Asia/Shanghai）创建 version `6ff04282-8a60-4188-91e9-5402437bcd17`、deployment `4f006c46-094b-414b-9d12-e20d7195c6db`，回读为 100% 流量。浏览器下载页显示正式版本、文件名及摘要，更新记录包含 0.5.7 的四项修复；实际加载的 `main-CQwjChgz.js` 文件名与主线网站产物一致。
- [商店 CD](https://github.com/cqu-moe/quick-login/actions/runs/42737116928) 完成可信标签/祖先检查、Canary 重建字节比对、CRX 签名验证、OIDC 上传和送审，09:38:34（Asia/Shanghai）API 回读 0.5.7 `PENDING_REVIEW`，保持 Unlisted，获批后按既有流程自动发布。准备 ZIP：155465 bytes、SHA-256 `b6b7246fbadb436b3fa330c09940eb3e023b0b157ad7af0fc367c54e676ffa3f`；上传 CRX：157837 bytes、SHA-256 `73e577825910aefc87e3d74c9ff1e39c32f6aa42ff3583b87f769eccfaf4f407`。摘要是上传前的校验值，Google 不提供远端包摘要，送审不等于上架。
- 验收边界：CI 和本地 CLI 的公开 HTTP 请求均遇到 Cloudflare challenge 403；浏览器已补齐元数据显示和认证下载，但本次匿名 401 及线上脚本字节读回未完成，不能用 403 代替。未升级用户当前扩展，未执行 0.5.7 真实学校账号验收；学校撤销 TGC 的原因和 `casLogout` 400 仍待研究，Issue #47 保持开放。Auth 无修改。

---

# 2026-11-10 0.5.7 PR 提交前历史快照（当时未发布）

- [Issue #47](https://github.com/cqu-moe/quick-login/issues/47) 与 [Jam](https://jam.dev/c/4e8c271c-3d77-4a65-b3db-65c0d3b765de)：已修复隐藏的学校页面提示、切换进度及误导说明，并补上缓存 TGC 再次被拒绝后的新会话恢复；先前 TGC 消失的具体原因仍未确认，不能称 Issue 已完整根治。证据见 [排障记录](../research/2026-11-09-issue-47.md)。
- QuickLogin 分支 `codex/fix-issue-47-school-login`，修复源码提交 `da1095e2a6d4803b2061be8242e3abb6b1d65f0d`，用户授权先开 PR；09:20 的应用测试复跑为 28 个文件、276 项通过。Auth 调查工作树位于 `.worktrees/auth-issue47`，强制重新登录的候选已撤回，当前无 Auth 改动。
- 0.5.7 为待发布版本；目标包 `cqu-quicklogin-0.5.7-canary.zip` 尚未生成。正式发布提交及 ZIP SHA-256 待合并发布时记录；本地 E2E 构建仍是提交前同一代码，不能复用为正式发行物。当前仅提交 PR，未合并、部署、升级浏览器或操作商店。
- 最终本地 276 项应用测试、扩展/E2E 类型检查、构建及包/契约检查通过；此前界面候选的隔离 Chromium 服务进程与浅深主题原生弹窗检查通过。11 月 10 日使用干净的 CI 固定 Auth `41147c9` 后，定向完整恢复 E2E 1/1 通过且清理通过（`.e2e/issue47-revoked-ticket-3`）；旧版与最新 Auth 的失败尝试均保留，不混作通过。接手真实现场后重新请求同一 `casLogout` 地址返回 400、页面空白，直接访问 SSO 落地登录表单且 0.5.6 失败提示被隐藏；未取得学校 TGC 撤销原因，未执行新版本真实账号验收，未运行本次全套 25 项 E2E。

---

# 2026-11-06 0.5.6 单次切换授权绑定修复正式发布

- [PR #44](https://github.com/cqu-moe/quick-login/pull/44) 在最新 main 基线上的 head `3750a8c4a6f78538898084507f9da8ca5cfcec23` 全部 16 项检查通过后 squash 合并。发布源码及标签 `v0.5.6`：`db69d5e8327d57ebab3d0a74e7956e8d432f965a`。授权绑定确认时完整 TGC 身份和摘要，并在首次写入尝试前消耗；等待期间会话变化需重新确认。
- PR [Checks 42200311212](https://github.com/cqu-moe/quick-login/actions/runs/42200311212) 与 [12 个分片及汇总 E2E 42200311144](https://github.com/cqu-moe/quick-login/actions/runs/42200311144) 全部通过。首轮 E2E 的旧调试定位规则要求 `completed=true` 后紧接日志写入；修正为定位同一唯一赋值，保留真实 Cookie、worker 终止、回滚和原生 alarm 断言。失败运行 `42197515553` 保留，未放宽业务或准入断言。
- [主线 Checks 42201355432](https://github.com/cqu-moe/quick-login/actions/runs/42201355432) 与 [Canary 42201355397](https://github.com/cqu-moe/quick-login/actions/runs/42201355397) 成功；[主线 E2E 42201355569](https://github.com/cqu-moe/quick-login/actions/runs/42201355569) 亦于 18:34:08（Asia/Shanghai）完成，12 个分片、两轮业务和最终证据汇总全部成功。最后两个分片耗时来自 Chromium 与系统依赖安装，未重跑或放宽检查。
- 正式 `cqu-quicklogin-0.5.6-canary.zip`：155550 bytes，SHA-256 `8d91cd15342a47dce64e18bfb0f36d085d0d0eeffe4a3a500d8fdd8eb1031149`。R2 包、不可变元数据与渠道读回通过；主线 artifact `13493174729` 的扩展包与正式发布摘要、大小及内容一致。
- 浏览器真实下载：公开元数据 200、现有 Auth 会话下载 200、匿名下载 401。实际 ZIP 与主线 CI 逐字节相同；CRC、14 个运行文件、manifest 0.5.6、build-info 来源/协议/契约及公开元数据均核验通过。CI runner 遇到 Cloudflare challenge 的公开 HTTP 验收已由这层浏览器证据补齐。
- 官网[自动构建 28d98b14-5478-4597-93d1-d211a67476f6](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/28d98b14-5478-4597-93d1-d211a67476f6)成功；18:16:52（Asia/Shanghai）生产 version `b1aee096-c52c-4844-94ef-ca822765910a`、deployment `57a2905c-c79c-4174-8d33-a5ffc761dd2c` 回读为 100% 流量。浏览器已加载的 `main-DpAJ1NwP.js` 与 `telemetry-DhwRrrhq.js` 均与 CI 逐字节一致，后者含 `0.5.6+db69d5e8327d57ebab3d0a74e7956e8d432f965a`；下载页显示正式版本与摘要。
- [商店 CD 42201531886](https://github.com/cqu-moe/quick-login/actions/runs/42201531886) 成功，18:18:13（Asia/Shanghai）API 回读 0.5.6 `PENDING_REVIEW`，保持 Unlisted、获批后自动发布。准备 ZIP：155184 bytes、SHA-256 `b200f0e66823f569e1a5f97cb9507131850406229903616d1e208808933e15ac`；上传 CRX：157616 bytes、SHA-256 `49f59016e3dc3b9727df8601bafc97042e5cf0e3c33229ed540bfed19948f658`。摘要是上传前校验值；送审不等于商店已上架。
- 2026-11-07 18:02:45（Asia/Shanghai）[定时商店回读 42362211494](https://github.com/cqu-moe/quick-login/actions/runs/42362211494) 返回 0.5.6 `PUBLISHED`，已审核并上架；该轮识别既有版本，不再次上传。后续本地重签 CRX 摘要不代表商店包被替换。
- Auth 未修改；真实学校 SSO、已安装商店版升级未验收。Chrome Cookie API 不支持条件写入，最后读回与写入之间的同身份变更仍有平台竞态边界；存活的新增域/路径冲突会被检测并回滚。

---

# 2026-11-06 0.5.5 正式 Canary、官网部署与商店送审

- [PR #43](https://github.com/cqu-moe/quick-login/pull/43) 在同一 head `246b617768b16ce017cfacc67996bf6eb8e60d4d` 的 16 项检查与 [Codex 审查](https://github.com/cqu-moe/quick-login/pull/43#issuecomment-6681593951)通过后 squash 合并。发布源码及标签 `v0.5.5`：`56eb18e6e73d4a414ab537b0036e07e86670d365`；页面只能显示打开工具栏弹窗的指引，切换托管会话需在扩展弹窗明确确认。
- [主线 Checks 42195213418](https://github.com/cqu-moe/quick-login/actions/runs/42195213418)、[完整 MV3 E2E 42195213477](https://github.com/cqu-moe/quick-login/actions/runs/42195213477)及 [Canary 发布 42195213433](https://github.com/cqu-moe/quick-login/actions/runs/42195213433)均成功。正式 `cqu-quicklogin-0.5.5-canary.zip`：155331 bytes，SHA-256 `6f834f58d1c502e0db6483e8e737ead82e437bccda8ab6afe65e1ecdf1e0af24`；R2 包、不可变元数据和渠道晋级读回通过。下方本地候选摘要不适用于正式包。
- 主线 artifact `13491522550` 的扩展 ZIP 与正式发布摘要、大小相同；CRC、14 个运行文件、manifest 0.5.5 和 build-info 来源核验通过。使用这些正式字节运行 Chromium 隔离世界事件回归通过。干净 profile 的原生扩展检查两次均加载正确来源的服务进程，并通过浅深主题 390×468 弹窗检查，但清理阶段发现子进程仍存活，完整检查记为失败；保留 `launcher-smoke-1793957779949` 与 `launcher-smoke-1793957891538` 报告。脚本收尾后对应 PID 已退出、profile 已删除，未放宽断言。
- 官网自动构建未出现对应主线提交的检查记录，生产部署仍为本次合并前的版本。经 SHA-256、32 个文件逐字节比对、`check:website` 和 Wrangler dry-run 后，通过现有 `npm run deploy:website` 部署主线 CI 官网 ZIP（267650 bytes，SHA-256 `cdbe81d7b9ce0a4480ed936554bb2f0c836e20f501f72ab08993daf5622b9676`）。2026-11-06 17:46:35（Asia/Shanghai）生产 Worker `6d503f3e-e775-437a-afba-2ae5441fdfb5`、deployment `d52cb61f-12f6-4d61-ae1d-4f49b41b8d87` 回读为 100% 流量，版本注记指向上述源码和 CI。未修改自动构建配置；本次未确认其缺失触发的原因。
- 浏览器实际下载页已显示 0.5.5、正式文件名、大小与摘要；下载事件超时，随后任务空间消失，认证及匿名下载验收未完成，未宣称 200/401。保存的交付 ZIP 来自主线 CI，不冒充网站实际下载。部署后普通匿名 HTTP 的更新记录与脚本请求仍返回 Cloudflare challenge 403，未完成线上脚本逐字节读回。
- [商店 CD 42195388371](https://github.com/cqu-moe/quick-login/actions/runs/42195388371)成功上传并以 `DEFAULT_PUBLISH` 送审；2026-11-06 17:30:14（Asia/Shanghai）API 回读 0.5.5 `PENDING_REVIEW`，保持 Unlisted，获批后自动发布。准备 ZIP：154961 bytes，SHA-256 `a9508537bf7241ec04cdeb1713911343274a86a270af388390792f0216cdfb16`；上传 CRX：157427 bytes，SHA-256 `9f4f3f18b4921e29ce534f2c0318a7e062e1909a1cecf3eac441f5e2d624b059`。摘要是上传前验证值；送审不等于商店已上架。
- Auth 未修改。真实学校 SSO、已安装商店版升级尚未验收；原有隐藏按钮焦点丢失未纳入本次安全补丁。

---

# 2026-11-06 0.5.5 学校页面操作授权修复候选（历史）

- 可执行源码 `876769b4ada8a076262fd672875ac7fce0f08869`；学校页面不再提供或转发托管会话切换，需在扩展弹窗明确确认。横幅动作保存在隔离脚本内，模拟点击与输入不会触发操作；无外来会话时不签发覆盖授权。
- 本地候选 `cqu-quicklogin-0.5.5-canary.zip`：154557 bytes，SHA-256 `7e7868261bbd333c7177190fdc2348d18445c2f5178afa4844256cca5371ebb5`。ZIP 内容、CRC、manifest 0.5.5 和 build-info 来源与本地 dist 一致；正式 Canary 将按合并提交重新构建，不能复用此摘要。
- 本地 258 项应用测试、35 项发布脚本测试、扩展/官网/E2E 类型检查、构建、包/契约/官网检查及分片准入通过。Chromium 独立世界复现先失败后通过，真实鼠标、键盘、输入和弹窗确认回归通过；浏览器事件检查已接入 CI。
- 用户已授权提交 PR、等待 CI 与审查、合并及发布。远端 CI、正式 Canary、官网部署和商店自动 CD 待核验，尚不据此宣称已发布。Auth 未修改；不新增权限或依赖。
- 真实学校账号、已安装商店版升级未验收；原有隐藏按钮焦点丢失未纳入本次安全补丁。

---

# 2026-10-22 0.5.3 UX 配套发布候选

- 本次修复首次登录状态、有效开关、异步恢复、学校页面动作、异常提示，以及 Auth 渠道重连和授权指引。完整修复前后证据见 [UX 验收](../research/2026-10-22-ux-audit/FIX-VERIFICATION.md)。
- 已移植到 QuickLogin `1e60dfb` 与 Auth `12d5abe` 主分支；保留 0.5.2 的原生弹窗尺寸修复及 Auth friends scope。Auth 固定测试提交为 `41147c934c577f6a10f5bf3d9cb71597c362a07f`。
- 目标包 `cqu-quicklogin-0.5.3-canary.zip`；发布源码、正式 SHA-256、Auth Worker 版本和线上浏览器证据在合并发布后记录。本地历史候选及 0.5.1 审计构建不代表本次正式包。
- 用户已授权两仓库 PR、CI 通过后合并、Auth 配套部署、官网 Canary 发布和上线 UX 验收。沿用现有自动商店 CD，不手动撤审或修改商品详情；Canary、商店送审与上架分别记录。
- PR 首轮设备组暴露旧测试前提缺失：分配名额不会开启账号或设备。迟到 token 刷新用例现通过真实账号 API 和扩展开关显式启用后再执行关闭；保留刷新代际隔离断言。失败运行 [39774406726](https://github.com/cqu-moe/quick-login/actions/runs/39774406726) 及其产物保留，当前提交完整 CI 另验。
- 同时修复首次连接遇到账号暂停/名额限制时仍提交启用请求的问题：保留当前策略指引并结束启用待办，关闭操作仍正常发送。新增策略用例先红后绿，226 项应用测试与构建/包检查通过；真实隔离 Auth 的首次注册和迟到刷新用例 2/2 通过，清理完成。
- Auth [CI 39773384980](https://github.com/cqu-moe/auth/actions/runs/39773384980) 第一轮学校组 18 个用例通过；第二轮业务与清理通过，但产物敏感值扫描拒绝发布，artifact `12425590633` 保留隔离回执。仅原样重跑失败作业，未放宽扫描规则；重跑结果另验。

---

# 2026-10-22 0.5.2 正式 Canary 与三项蓝色素材送审

- [PR #35](https://github.com/cqu-moe/quick-login/pull/35) 的 7 项检查全部通过后 squash 合并；发布源码及标签 `v0.5.2`：`543e85cc7684c8f1eea55fb0a59c899fa3babe33`。只恢复工具栏弹窗 390×468，官网响应式覆盖独立保留；协议、权限、Auth 和 Cookie 行为不变。
- PR [常规检查 39762971794](https://github.com/cqu-moe/quick-login/actions/runs/39762971794)与[四组两轮 MV3 E2E 39762971728](https://github.com/cqu-moe/quick-login/actions/runs/39762971728)全绿。新增原生工具栏弹窗门禁在 Linux 上通过，浅深主题均为 390×468、无溢出，报告 artifact `12418214190`；旧样式在本地明确失败 `190 !== 390`。首轮仅报告上传忽略隐藏目录失败，补 `include-hidden-files: true` 后全套重跑通过，未放宽断言。
- [主分支常规检查 39766123425](https://github.com/cqu-moe/quick-login/actions/runs/39766123425)及[Canary 发布 39766123403](https://github.com/cqu-moe/quick-login/actions/runs/39766123403)成功。正式 `cqu-quicklogin-0.5.2-canary.zip`：152810 bytes，SHA-256 `6f43a6f4f63c7061e7cb06de7536bba27ceaf4b132dddf18e35434c2d3381ddc`。本地候选 `9444ce52…` 未覆盖，不能混用摘要。
- 现有 Auth 浏览器会话同源下载 200、匿名下载 401；公开元数据、CRC、14 个运行文件、manifest 0.5.2、build-info 源码与主分支 CI ZIP 逐字节匹配。实际下载包再次加载隔离 Chromium，原生浅深主题均为 390×468，进程及 profile 清理通过。官网跨域下载事件未被工具捕获，未将事件超时称为成功；认证下载证据来自 Auth 同源真实 HTTP 响应。
- 官网生产[构建 0b50787e-694b-40cd-946b-97422319956e](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/0b50787e-694b-40cd-946b-97422319956e)成功。浏览器实际加载 `main-RrCabluH.js`，内含 `0.5.2+543e85cc7684c8f1eea55fb0a59c899fa3babe33`，与 CI 官网脚本逐字节一致，SHA-256 `ae7d3250ff56879d37c1f2e134ac6331b5ad52ec5f83b12e39b49bb21061ce8b`。官网 CSP 不允许页面内 fetch 本站脚本，验收读取的是浏览器已加载资源，没有更改 CSP。
- 商店图标 `public/icons/icon-128.png`、`store-assets/screenshot-ready.png`、`store-assets/promo-small.png` 已从仓库上传、保存并刷新核对；旧橙色截图已移除。素材是独立商品详情，不随扩展 ZIP 自动替换。操作前暂停商店 CD、确认无运行中的上传；保存后恢复，工作流已为 active。
- [商店 CD 39766956536](https://github.com/cqu-moe/quick-login/actions/runs/39766956536)成功签名上传并以 `DEFAULT_PUBLISH` 送审。2026-10-22 18:57:53（Asia/Shanghai）API 回读 0.5.2 `PENDING_REVIEW`，后台同样显示“待审核”；保持 Unlisted、获批后自动发布。上传 CRX：154849 bytes，SHA-256 `c1ff50807489dca6bb2d497bbb947f5a133c351d89456e086af56d5bcd4d3bfa`；商店准备 ZIP：152440 bytes，SHA-256 `925d68fe0ae38b566f66231f2492b3def16c4d39b4b1fc893a5e0b1a7c583a91`。Google 状态接口不返回远端包摘要，以上是流水线上传前校验值。
- 合并提交的完整 [E2E 39766123150](https://github.com/cqu-moe/quick-login/actions/runs/39766123150)另行记录结果；生产复验不冒充学校 SSO 或已安装商店版升级验收。当前送审不等于商店已上架。

---

# 2026-10-22 0.5.1 蓝色品牌与首页交互候选

- 可执行源码 `4bcb99afdad9bc72cdd19ff7e49e128a91bef474`；官网与插件接入 theme 1.2.0，19 份官方品牌素材核验通过。保留协议 v3、设备授权、Cookie 所有权和现有权限，Auth 源码与 Worker 未改。
- 本地候选 `cqu-quicklogin-0.5.1-canary.zip`：152054 bytes，SHA-256 `0029540913aadf1a5d0e380656ffe884beb6186e891364b7851c12ff307c693c`。ZIP CRC、14 个运行文件、manifest 0.5.1、build-info 来源与 dist 字节比对通过。该包未启用诊断 token，正式包需按合并提交重新构建，不复用此摘要。
- 扩展/官网类型检查、应用测试、发布工具测试、扩展构建/包检查、官网构建/7 页资源检查通过；首页 12 组视口/主题、鼠标/触摸/Space/Tab 与减少动态效果检查通过。候选未做真实大学 SSO 验收。
- 用户已授权 PR、CI 通过后合并上线与生产复验。PR CI、官网自动构建、正式 Canary 和商店 CD 状态待发布后独立记录；当前不将本地验证称为上线或商店上架。

---

# 2026-10-21 0.5.0 官网 Canary 正式发布；商店等待既有审核

- [PR #32](https://github.com/cqu-moe/quick-login/pull/32) 全部 7 项检查通过后 squash 合并；源码及标签 `v0.5.0` 为 `0b6ba77e54555558bb2b8251dd2fc1682d9530cb`。本次仍为协议 v3，Auth 源码/Worker、权限和数据申报不变。
- PR 的[常规检查](https://github.com/cqu-moe/quick-login/actions/runs/39462177720)及[四组两轮真实 MV3 E2E](https://github.com/cqu-moe/quick-login/actions/runs/39462178071)通过。首轮 CI 的移动端设备组在第二轮最后一个场景、扩展连接前，隔离学校绑定返回 `BROWSER_DEADLINE`；账号数量 0、无扩展 Auth 请求，容器/proxy/镜像清理通过。失败证据 artifact `12284465557` 保留；仅受控重跑失败组及汇总一次，两轮业务、原生 alarm/ACK 负向控制和证据准入全部通过，没有改代码或放宽断言。
- [主分支常规检查 39468618529](https://github.com/cqu-moe/quick-login/actions/runs/39468618529)与[Canary 发布 39468618619](https://github.com/cqu-moe/quick-login/actions/runs/39468618619)成功。正式包 `cqu-quicklogin-0.5.0-canary.zip`：152024 bytes，SHA-256 `59df7e4469f389239349ff471a4d5b2e782cf21abea50f536d37ba1e812e0b8f`。R2 包、不可变记录及渠道读回通过，不能套用下方本地候选摘要。
- 现有 Auth 浏览器会话实际下载 200 ZIP，匿名下载 401；公开元数据为 0.5.0、上述大小及 SHA。实际 ZIP 与主分支 CI archive 逐字节相同，14 个运行文件、CRC、manifest 0.5.0、build-info 源码/协议/契约和逐文件内容全部核验通过。CI runner 的公开请求被 Cloudflare challenge 拦截，已补这层真实浏览器验收。
- 官网生产[构建 195bbf4d-f0d5-49c6-8994-7ba7dc4e5002](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/195bbf4d-f0d5-49c6-8994-7ba7dc4e5002)成功；Worker 版本 `ed62fc94-e34d-43b5-bee8-5aa34ff0eb2c` 为 100% 流量。下载页显示 0.5.0；实际加载的公开脚本读回 `0.5.0+0b6ba77e54555558bb2b8251dd2fc1682d9530cb`，与 CI 官网脚本逐字节一致。
- [商店 CD 39468811125](https://github.com/cqu-moe/quick-login/actions/runs/39468811125)成功完成候选准备、签名验证和 Google 状态查询，实际返回 `WAITING_REVIEW`、`reviewVersions: ["0.4.9"]`。**0.5.0 尚未上传、送审或上架**；保持已有 0.4.9 审核、Unlisted 和最新候选，不撤审、不并行上传。准备的商店 ZIP 为 151654 bytes，SHA-256 `14047d877ddc30f12db8fbd506ec7173adbcb30b685f4707be2e6b6dfe1a846e`；签名 CRX 为 154069 bytes，SHA-256 `49848c938083a6b21c8676fd80ee1c94219aeb2ce9d59bf06fcae2557a61ed38`，这些是已准备文件的摘要，不能称为已上传回执。
- [主分支原生 E2E 39468618618](https://github.com/cqu-moe/quick-login/actions/runs/39468618618)已在发布提交上全部通过：四组各两轮独立业务、原生 alarm/ACK 负向控制、证据准入及最终汇总成功。本次发布不等于已安装扩展自动升级或真实大学 SSO 验收。浏览器安全策略禁止扩展管理页访问，未绕过。主目录 fast-forward 因未跟踪的 `posthog-audit-report.md` 会被覆盖而中止，原文件保持不动；发布和证据记录在独立工作树完成。

---

# 2026-10-21 0.5.0 商店自动更新候选

- 候选源码 `619e8d1f41f585ca885a9091261f157cec67908e`，分支 `codex/extension-auto-update`。Chrome 负责商店检查及下载；下载就绪后等待授权、后台同步、Cookie 写入和 ACK 完成，再自动重载应用。服务端要求升级时自动检查，持久化升级状态在 worker 重启后也会检查；现有更新按钮返回结果，连续检查合并并使用 session 冷却。
- 本地候选 `releases/cqu-quicklogin-0.5.0-canary.zip`：151270 bytes，SHA-256 `232b93b5c0006cd8b84166548677150d58238b17905289879ca76eaef45cf0cf`。14 个运行文件、CRC、manifest 0.5.0、build-info 源码/协议/契约及 dist 逐文件字节核对通过。此包为未启用诊断 token 的本地候选，正式发布包应由合并提交重新构建，不能套用此摘要。
- 203 项应用测试、30 项发布工具测试、扩展/官网/E2E 类型检查、扩展及官网构建/包与页面检查通过。原先缺失的下载就绪应用和升级检查测试先红后绿；真实 Cookie 写入并挂起 ACK 时不提前重载、OAuth 完成/取消后再更新、worker 重启、检查并发与限频均有回归。规范与需求两轴审查完成；持久化升级状态漏检已修复。
- 2026-10-21 公开商店页实际读回 0.4.9、更新日期 2026-10-20。本机 Chrome 磁盘中此商店 ID 的 manifest 为 0.4.6，update_url 为 Google 官方地址；这不能证明运行中的已加载版本或停留原因。浏览器工具安全策略拒绝访问 `chrome://extensions`，未通过其他途径绕过；真实商店更新及学校 SSO 仍未验收。
- 本候选尚未合并 main、晋级官网 Canary、上传商店或送审。旧版获得新逻辑前仍依赖 Chrome 原生更新机制。Auth 源码和 Worker 未改动，扩展权限及数据申报不变。

---

# 2026-10-20 0.4.9 商店自动 CD 已启用并送审

- [PR #30](https://github.com/cqu-moe/quick-login/pull/30) 合入自动 CD；[PR #31](https://github.com/cqu-moe/quick-login/pull/31) 修复 Chrome CRX 合法目录条目校验。发布工具提交 `d3643ced9f1be2935d631a6a2924ce55582919b3`，扩展仍使用已发布 Canary 的源码 `8a42236dad09566255d165142a3b361e9c0676fd`，未重新构建运行代码。
- [首次成功运行 39443868183](https://github.com/cqu-moe/quick-login/actions/runs/39443868183)：R2 包和不可变元数据校验、RSA CRX3 签名及逐文件比对、Google OIDC、真实上传、`DEFAULT_PUBLISH` 送审均成功；2026-10-20 22:57（Asia/Shanghai）API 回读 0.4.9 `PENDING_REVIEW`。获批后自动发布，不把送审当作已上架。未修改既有 Unlisted 分发设置。
- 本次实际上传 `cqu-quicklogin-0.4.9-webstore.crx`：153440 bytes，SHA-256 `387e800f47c321baeff57a58e97345502ec73c9ff19e1025aa65c4f4d458eefa`。准备 ZIP：151052 bytes，SHA-256 `882a77516ec43926eb01069d3e320b7774e9241bbfb32d5803a49d8b4732cc90`。这些摘要来自上传前验证；Google API 不提供远端包摘要。
- [重复检查 39444049036](https://github.com/cqu-moe/quick-login/actions/runs/39444049036) 成功，22:58 仍回读 `PENDING_REVIEW`，已有版本分支未上传或再次送审。重复签名的本地 CRX 可能因 Chrome ZIP 时间戳而有不同摘要，不代表商店包被替换。
- `webstore.yml` 已启用：Canary 成功后检查，另在每小时第 17、47 分钟检查；审核中保留最新 R2 候选，拒审/政策告警停止变更。Google 身份联合、商店服务账号、用户自行配置的 Verified CRX Uploads 及签名 Secret 均已通过真实流程。
- 验证边界：PR #30 四组两轮 MV3 E2E 全部通过；目录修复的 CI 通过 186 项单测、30 项发布测试和构建检查，真实完整本地包签名也通过。该打包工具小修复未重新等待完整 E2E；扩展运行代码未变。首次失败运行 39443083971 在签名目录校验处停止，未调用 Google API；真实大学 SSO、商店获批和商店安装后的业务行为仍未验收。Auth 代码与 Worker 未修改。浏览器任务页在最终核对前已关闭，送审结果使用 Google API 回读证据。
- 配置、暂停与恢复见 [商店 CD 运维](quicklogin-webstore-cd.md)。

---

# 2026-10-16 QUICKLOGIN-02 / 0.4.8 本地验证完成，未发布

- 可执行源码 `e1fde7ddf48c48fb3bc06250aadd568be46e1c93`；实际固定 Auth `870933794326b9d280dcf07f392c80c127fd7233`。两轮全新真实扩展/内部 Auth/原生容器/学校替身业务各16/16；40业务容器、40proxy、20镜像已独立确认消失。合成学校通过不代表真实大学登录通过。
- 本地候选 `.e2e/local-candidates/QUICKLOGIN-02-e1fde7d/cqu-quicklogin-0.4.8-canary.zip`：142522字节，14文件/CRC/manifest与源码/逐文件字节核对通过，SHA256 `62602b9765a78fe5dbf55a392bad1111b0a5186b4dbeb7d8c5956b3f336a6194`。旧候选未覆盖。
- 171项单测、10项发布测试、类型与构建/包检查及失败控制通过；既往transport500首败与尚未确定的原因如实保留。详见 [QUICKLOGIN-02报告](../e2e/results/QUICKLOGIN-02.md)。
- 本票未合入integration/main、未push、未创建标签、未部署Worker/官网、未上传或晋级canary、未操作商店。Auth仅作本地固定依赖，生产Worker版本不适用。父任务负责独立审查与integration推送。

---

# QuickLogin 发布操作与历史记录

发布规则见 [发布约定](../agents/release.md)。以下按历次工作追加，顶部不是最新状态；按版本标题查找证据，历史“待部署”等措辞只适用于对应记录。当前源码版本查 package.json，线上版本需实际读回。

# 2026-10-14 0.4.6 遥测 v2 与商店送审

- 扩展 PR #17 合并、标签 `v0.4.6`，源码 `1f9130b9438715c230294bff08b25665b88f32a2`。CI 与 canary 发布成功。
- 真实 Auth 受控下载取得 `cqu-quicklogin-0.4.6-canary.zip`：141876 bytes，SHA-256 `62b45dcb09d1275ab0cd2c074dbb86fcdd3d2af2d6f13baaf7be4e0da8e46681`。CRC、14文件、版本、build-info 与源码一致。
- 商店包 `cqu-quicklogin-0.4.6-webstore.zip`：141509 bytes，SHA-256 `5795c1fd66537b407e52f78517bf27803fb31c4f012c5493d8664b0e2448278f`。13个运行文件与实际 canary 逐字节相同，manifest 只删除 canary 公钥。
- 用户明确授权上传、提交审核、通过后自动发布。Google 后台读回草稿0.4.6、状态待审核；确认勾选自动发布。当前已发布0.4.4，不把送审当作0.4.6已上架。保持Unlisted和既有权限。
- 商店说明同步中央内部账号标识/未连接独立安装标识、结果/耗时/有限错误分类，不上传 Cookie、账号凭据、输入内容。扩展无录制；自己的官网100%范围受控遮蔽录制，新PostHog项目662666，GeoIP关闭。
- Auth配套生产提交 `6aa18abfa01f8c128724ed7ddd95986cb3ec064e`，Worker `b8b25624-c507-4731-a9d1-c88f931f6e20`；RELEASE/QUICKLOGIN_SERVER_BUILD均实际读回匹配。官网Worker `6419558e-94bf-4189-a023-7cbecd5bb313`，页面下载链接实际显示0.4.6。
- 待完成：0.4.6商店审核与安装渠道升级、真实扩展遥测接收验收。学校目标站登录仍记未验证，不额外请求学校接口只为遥测。旧PostHog608620在全量迁移验收前保留。


# 2026-10-10 0.4.3 商店送审与官网 canary

- 扩展 [PR #11](https://github.com/cqu-moe/quick-login/pull/11) 已 squash 合并；源码 / `v0.4.3`：`ec565f422cb81cdf29e8efc0e1f84de44f46548f`。
- 正式官网包：`cqu-quicklogin-0.4.3-canary.zip`，127149 bytes；SHA-256：`010839a52d837002fdfd15afb2d4e4b60b4498244f5f2a2999a7e37f30f5b36e`。
- [Publish canary 38023555881](https://github.com/cqu-moe/quick-login/actions/runs/38023555881) 成功；实际 Auth 浏览器读回 0.4.3 元数据并受控下载 200。下载 ZIP 的 SHA、CRC、12 个 dist 文件、manifest 版本和 build-info 源码均匹配；早期本地候选 archive 未覆盖。
- 商店最终包：`cqu-quicklogin-0.4.3-webstore.zip`，126779 bytes；SHA-256：`991b8ab6100ec0b643c6c8ccbafa9850c089294b11b96cd3c2d9d7a803b27342`。从上述正式 canary 内容生成，仅删除 manifest 的 canary 公钥字段，其他运行文件逐字节一致。Google 草稿 CRX 回读也确认同一 sourceCommit 与运行文件；原始 canary ID 保留。
- 官网生产 Worker：`bba72ea7-5434-4666-95ed-5e5bf58d6faa`，100% 流量。隐私页浏览器读回 2026 年 10 月 10 日、支持邮箱和 Cloudflare/PostHog、保存与删除说明。
- Auth [PR #53](https://github.com/cqu-moe/auth/pull/53) 全绿后 squash 合并：`8e24696a364b627a9432c06719892a29350fbb57`；自动 [Workers Build](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/cqu-moe-auth/production/builds/39c6e4f0-2fb5-4d50-ab4f-a7f4b9d8abe9) 成功，生产版本 `5c7d560d-271f-4047-b42b-5d3507c46e51`，100% 流量。保留 public client/PKCE/scopes，登记两个精确回调；store 与 canary Origin 共存，不使用通配扩展来源。
- 同一生产 Worker 的 workers.dev 协议验收：两个精确 Origin 的 registrations OPTIONS 204 / 匿名 POST 401 均精确回显 ACAO；伪造后缀来源 403、无 ACAO。无效 token grant 返回 400 invalid_grant，并只给接受的 Origin 精确 ACAO；无凭据 CORS。自定义域 CLI 被 Cloudflare challenge 拦截，不能算接口结果。
- 真实 Ego canary 页读 capabilities 200；浏览器协议层临时 Origin 复核自定义域对 canary/store 回显精确 ACAO，伪造来源的公开能力接口不回显 ACAO（公开响应仍为 200），临时请求头已清除。协议测试不等于商店签名安装验收。
- 修复安全退出普通用户模拟会话：仅 stop-impersonating 交给原生 signed admin-session Cookie / impersonatedBy / 原管理员会话归属校验，其余管理接口继续强认证。实际浏览器退出预览 200，恢复原管理员会话。
- 扩展：typecheck、124 tests、build、12-file package check、8 release-script tests、官网 typecheck/build/check 全部通过；Auth：892 单元、387 Workers/DO、两套 typecheck、API 生成/检查、边界与 lint 通过。两个仓库独立审核无阻塞发现，PR CI 全绿。
- Ego 原 canary 加载目录已先备份再覆盖正式 0.4.3 并 reload，保留设备与浏览器存储；实际弹窗正常显示“需要重新连接 Auth”。未操作无关 HTTPS 验收扩展，未重新授权用户设备或宣称学校 SSO 成功。
- Chrome Web Store 条目：`ainapeknaclcpoioimonkodmoakhacjd`，公钥推导 ID 已核对。免费、Unlisted（不公开），保留所有地区。图标、真实恢复截图、RGB 宣传图、权限/隐私申报与测试说明均已提交。
- Google 于 2026-10-10 显示“已将您的扩展程序提交送审”；选择审核通过后自动发布。当前未获批、未上架；[查看审核状态](https://chrome.google.com/webstore/devconsole/49da818d-a01c-4995-a0cd-f0f3f2535c71/ainapeknaclcpoioimonkodmoakhacjd/edit/status)。
- 专用普通 Auth 审核账号已验证密码登录，额度 2 台、无管理权限、无学校绑定；凭据已在 Google 保密测试字段持久读回，仅保留于该后台。审核说明明确完整学校 SSO 需要审核员自己的合法重庆大学账号；本次未提供学校测试账号，也未验证商店签名安装或真实学校业务登录。

---

# 0.4.1 已发布（2026-10-09）

- 发布源码/标签：`e36312d3a314e405409ac06dba2ff8fd4286a175` / `v0.4.1`。
- 官网包：`cqu-quicklogin-0.4.1-canary.zip`，122473 字节。
- SHA-256：`9839ffd6f01125af45dc2f9256e929749b5b96dbb8e1d5e480d04517d5a46a02`。
- Publish canary 运行 `37921956246` 完成不可变包上传、R2 回读及 canary 从 0.4.0 晋级 0.4.1。随后公开接口 curl 验收被 Cloudflare challenge 拦截；已用真实浏览器读回 0.4.1 与相同 SHA-256。
- 官网 changelog 已显示 0.4.1/0.4.0；后续由版本说明生成。CI 对明确的 Cloudflare challenge 记录浏览器验收待办，普通 HTTP 错误和元数据不一致仍失败。Chrome Web Store 未发布。

# 版本自动发布与更新记录（2026-10-09）

main 当前版本尚无标签时，Publish canary 工作流在完整校验后创建 vX.Y.Z 标签、发布不可覆盖的 ZIP/元数据并推进 canary 下载渠道。已有标签的普通 main 提交不重复发布；失败可重跑原工作流，或对已有标签手动 dispatch 重试。

每次更新统一 package.json、package-lock.json、public/manifest.json 的版本，并添加 docs/releases/X.Y.Z.md（Date: YYYY-MM-DD 和面向用户的条目）。官网构建自动从这些文件生成 changelog 和 RSS，缺失当前版本说明会阻止构建。官网仍由 Cloudflare Git Connector 部署。

0.4.1 说明已补齐，本次发布不更改插件行为或扩展 ID。发布提交、ZIP SHA-256 和渠道读回结果以 Publish canary 工作流的 release evidence 为准；Auth 配套为已合并提交 ac8346f675f8f065759610d6609ba54e7839dcb9，生产 Worker 404705d6-8b47-42d4-91bb-b0bfb7079028。Chrome Web Store 未发布。

---

# 官网改用 Cloudflare Git 集成（2026-09-28）

生产 Worker 使用控制台实际创建的 `quick-login-website`，域名仍为 `quicklogin.cqu.moe`。官网由 Cloudflare Workers Builds 连接 `cqu-moe/quick-login` 的 main 自动构建部署；移除 GitHub 的官网部署工作流，不再要求 quicklogin-website 环境中的部署 Token。

- 根目录：仓库根目录。
- 构建命令：`npm run typecheck:website && npm run build:website && npm run check:website`。
- 部署命令：`npm run deploy:website`。
- 新版 Worker Previews 的预览命令保留 `npx wrangler preview`；仓库根目录 `wrangler.jsonc` 含空 `previews` 区块，静态资源固定为 `website/dist`。
- 插件 ZIP 仍由 GitHub 的 vX.Y.Z 标签流水线发到私有 R2，quicklogin-release 环境及其凭据继续使用。

控制台 build 72d3f313 失败原因：官网 PR 尚未合入 main，所克隆旧代码没有 typecheck:website 脚本。构建命令本身无需改成扩展构建命令。

## 之前的配置记录

# QuickLogin 0.4.0 官网与受控下载（本地完成，未上线）

- 官网及 CI 代码提交：`27f20484146a45f09238ebe055202e6ba05f670e`；分支 `codex/quicklogin-website`，尚未推送或合入 main。
- Auth 提交：`08593b35159d4822904471131e6a477f4884c389`；尚未推送或部署，本次 Worker version 不适用。
- 本地候选包：`releases/cqu-quicklogin-0.4.0-canary.zip`，122318 字节；扩展源码 `c29f7ec84416bdce610d4c0e9b15fbbea14d7c42`。
- SHA-256：`c017d12fec904768b2bfc4e6a80fbb6fc034f9436e46bed9f0095f6d7151d474`；ZIP CRC、8 个文件、manifest 与 build-info 均已核验。
- 已通过 94 项插件/官网、8 项发布脚本、858 项 Auth 单元及 317 项集成测试；复核提出的窄屏与不同版本字节验证已修正。
- CI 已实现标签发包、私有 R2 条件写入与校验后切换版本；当前仓库尚无 CI secrets/environments，R2 目标桶尚未建立，不能声称自动发布已启用。
- [完整验收与首次上线清单](../acceptance/quicklogin-website.md)。未操作用户 Chrome，未上传 Chrome Web Store。

## 此前记录

# 官网与 0.4.0 发布初始化（待部署）

1. 在目标 Cloudflare 账户创建或核对私有桶 `cqu-quicklogin-releases`，确认 r2.dev 和自定义公开域名均关闭。
2. Auth 的 `QUICKLOGIN_RELEASES` binding 指向此桶；先部署并验证 Auth 新接口，公开 `/release` 在尚无包时应返回 503。
3. QuickLogin 仓库配置 `quicklogin-release` 环境：secrets `R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`CLOUDFLARE_ACCOUNT_ID`，变量 `R2_BUCKET=cqu-quicklogin-releases`。R2 token 只授权该桶对象读写。限制环境为受信任版本标签及 main 回滚，不把密钥复制进源码。
4. 配置 `quicklogin-website` 环境：secrets `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`。令牌仅授予官网 Worker 部署及所需域名操作权限。
5. 官网 main 变更通过门禁后部署；插件须明确推送 `v0.4.0` 标签才发布。每次发布先在源码中统一版本，添加 `docs/releases/X.Y.Z.md`，将提交合入 main 后再推送同名标签。
6. `Publish canary` 自动校验、打包、上传、读回并提升版本，Workflow Summary 和私有 R2 release.json 记录来源及摘要。按这份证据更新运维文档，不让流水线自行改 main 或 Git 身份。
7. `Roll back canary` 仅从 main 手动指定已发布版本运行，与发布共享并发组；它不删除或覆盖历史包。

首次上线尚未执行。网站本地合成预览不代表生产身份校验或真实下载验收。受保护环境、密钥与资源必须先核对；没有配置时工作流应失败而不是公开包。

# 私有 R2 发布脚本（尚未上线）

发布使用 AWS CLI 1.42.49；S3 凭据从 `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` 读取。构建后的版本记录路径为 `releases/X.Y.Z.json`。

- 发布：`python3 scripts/release.py publish --record releases/X.Y.Z.json --bucket <目标私有桶> --endpoint https://<账户ID>.r2.cloudflarestorage.com`
- 回滚：`python3 scripts/release.py rollback --version X.Y.Z --bucket <目标私有桶> --endpoint https://<账户ID>.r2.cloudflarestorage.com`
- ZIP 与版本记录只允许条件创建；重复执行必须内容相同。读取远端 ZIP 核验摘要和内嵌 provenance 后，才按 ETag 条件更新当前指针。
- CLI 失败、权限不足不能被当作对象不存在；旧任务不能自动降级。回滚也要验证目标包。
- 每个 ZIP 写入 `sha256` 自定义元数据，Auth 按记录、对象大小及此摘要核验后流式下载。

当前仅通过本地合成存储与真实 CLI 参数校验，未上传生产 R2。

# 官网安装包构建（实现中）

使用 `python3 scripts/release.py build --tag vX.Y.Z --notes docs/releases/X.Y.Z.md --output releases`，先执行现有 package 门禁，再验证标签、源码与构建版本及 HEAD。ZIP 仅含 dist 内容，顺序、时间和权限固定；已有不同版本文件拒绝覆盖。记录输出为 `releases/X.Y.Z.json`。当前未上传 R2 或部署。

# QuickLogin 0.3.4 授权恢复与开关修复（2026-09-28）

- 扩展源码提交：`62c79f9aedac5a4da632b0bb6c83fae507a35a92`（隔离分支 `codex/quicklogin-auth-recovery`，未推送或合入 main）。
- 安装包：`releases/cqu-quicklogin-0.3.4-canary.zip`，122678 字节，仅含 8 个 dist 文件。
- SHA-256：`993204a2c3ea4daf888b1a07ac3132f8f3ff96198bc9eef64914afd4e5c0877b`。ZIP CRC、文件清单、逐文件内容、manifest 版本与 build-info 源码提交均已核验。
- 根因：Auth QuickLogin refresh 校验钩子使用 `code: INVALID_GRANT`，扩展仅识别 OAuth 标准的 `error: invalid_grant`，误报网络故障。现兼容两种格式，提示前往 Auth 恢复原设备，停止重复刷新失效授权。
- 本地关闭而服务端快照仍开启时，`canEnable=false` 不再锁死重新开启；确实无法开启时保留 Auth 入口。禁用开关不再显示等待鼠标。
- 验证：19 个测试文件 / 88 项测试、typecheck、build、check:package 通过；新增回归在修复前失败，修复后通过，包含真实外部消息到 OAuth、原设备注册、重新开启与同步（仅浏览器 API/HTTP 使用合成数据）。独立代码复核通过。
- 测试存在上游 posthog-js source map 警告，基线亦存在，不影响通过结果。
- Auth 代码未修改或部署。未操作用户 Chrome、未覆盖已加载目录、未重载扩展、未上传或发布 Chrome Web Store。实际浏览器重连与学校登录仍待升级后验证。
- 使用方式：解压并覆盖原加载目录，在 Chrome 扩展管理页重载，随后在弹窗点“前往 Auth”恢复原设备授权；不要卸载重装。
- 本次合成 token 在线格式探测被 Cloudflare 403 挑战拦截；错误格式依据 Auth 源码确认，未声称完成线上授权验收，也未确定用户 token 最初失效的具体原因。

## 历史记录

# QuickLogin 0.2.5 弹窗稳定性修复（2026-09-15）

- 源码 `486b334af778a1bf4f09e7e84d4e37e4cc37e426`；安装包 `releases/cqu-quicklogin-0.2.5-canary.zip`，23290 字节，8 个 dist 文件。
- SHA-256 `db56cb0dc3e88809a65e0a8ad129e3aea2f567a1ddb31907aebca55fa3fdca81`；manifest、源码标识、ZIP CRC 均通过核验，旧包保留。
- 例行 Cookie 续验保留已确认回执状态，不再每次标为 pendingAck；首次同步仍等待 ACK，服务端拒绝匹配回执时清空并重新导出。状态区不再重复淡入或上下移动。
- 81 项测试、typecheck、build、check:package 和独立复核通过。回归在旧实现中复现轮询把 ready 变为 pending_ack；修复后保持 ready，并覆盖首次 pending 和拒绝回执恢复。
- Auth 本次未改动、未部署；协议和存储格式不变。用户 Chrome 未操作，覆盖原目录并重载后生效；原生弹窗视觉验收待该安装更新。未上传 Chrome Web Store。

## 历史记录

# QuickLogin 0.2.4 切换授权修复（2026-09-15）

- 插件源码：`3fbc350e64a9ed6fc8ddbd1a6d363967da880b4e`。
- 最终包：`releases/cqu-quicklogin-0.2.4-canary.zip`，23293 字节，仅含 8 个 dist 文件。
- SHA-256：`30182b9775189890f0e88ed9e0d980c7f16f6e9ddc53cd1f4b41b3ef8fbf5fce`。
- 协议仍为 3，指纹 `0263d6f205e113cdc2da8661f2fdf8c7e5b52b5a41045b90633d8d5989625a38`；本地 schema 2 增加可选切换记录，旧安装不需要重建身份。
- Auth 本次无改动、无再次部署；线上源码读回仍为 `cb4389300e261996551ffac79450c2f66277af5d`。

“已有学校登录”是本地 Cookie 归属保护，不代表账号异常。已复现旧的一次覆盖授权在云端 sessionVersion 更新时失效，以及等待下一轮同步时丢失。现将切换记录保存 15 分钟，绑定设备、授权、学校绑定及用户操作版本；同一绑定的会话更新可以继续。关闭开关、手动模式、改绑、重新授权或到期会取消；写入成功时与 Cookie 所有权记录一起原子消耗，后台重启不会重复使用。

78 项测试、类型检查、构建、包检查和独立复核通过。回归覆盖先失败后通过、跨等待与后台模块重启、取消边界、真实 Cookie writer 的一次消耗，以及后来手动登录不被再次覆盖。ZIP CRC、版本及源码标识已核验。

本次只读线上检查时，两台既有 0.2.3 设备均 cloud ready / Cookie applied / ACK 成功；这是服务端事实，不能据此认定用户原生弹窗切换流程通过。0.2.4 尚待用户覆盖原目录并重载验证，未操作用户 Chrome、未修改学校 Cookie；未上传 Chrome Web Store。

## 历史记录

# QuickLogin 0.2.3 Cookie 导出与任务恢复修复（2026-09-15）

- 插件源码：`683081ad9b38b43219d024916b9a4f193f040efc`。
- Auth 源码：`cb4389300e261996551ffac79450c2f66277af5d`。
- [生产 CI](https://github.com/cqu-moe/auth/actions/runs/34976675384)：成功。
- Worker：`22014c4d-c283-4f5f-b12d-557ec2d4ee74`，100% 流量。Container 68 / `22014c4d`，5 healthy、0 failed，无活动 rollout 或 health.errors。
- 安装包：`releases/cqu-quicklogin-0.2.3-canary.zip`，23022 字节，8 个 dist 文件。
- SHA-256：`046cfbb810f7379a366f5a6b882374f46230f7758eba1bb00227e909af021770`。
- 契约指纹：`0263d6f205e113cdc2da8661f2fdf8c7e5b52b5a41045b90633d8d5989625a38`，协议仍为 3。
- ZIP CRC、manifest 0.2.3 和源码标识已核验。旧包均保留；未上传或发布 Chrome Web Store。

容器现在导出完整会话 Cookie；Auth 对登录结果处理异常及时结束任务，并恢复符合条件但缺失的调度。插件补齐 queued 且无 operationId 时的 ensure_session 请求；已有任务、未来冷却时间或 canEnsure=false 均不会触发。已安装的 0.2.1 使用同一 Cookie 服务修复，但无任务恢复需要更新至 0.2.3。无需卸载或新建设备。

本地验证：Auth 850 单元测试、284 DO 测试、两套类型检查；Container 368 测试及 13 subtests；插件 69 测试、typecheck、build、check:package 全部通过。生产者与消费者共享 Cookie fixture，独立复核无阻塞发现。

实际读回：22:01，Ego 原设备在新容器上完成登录，cloud=ready、Cookie=applied、ACK 成功；未更换设备身份。用户 Chrome 仍为 0.2.1、queued 且无任务，需更新 0.2.3 并重载后验证客户端恢复分支。尚未证明两台设备均通过实际学校业务页面验收。

详细证据见 [准备登录故障记录](quicklogin-023-preparing-incident.md)。

## 历史发布记录

# QuickLogin 0.2.1 发布与验收（2026-09-15）

## 已交付

- 插件源码：`6a4be4289d380c12b92f27c388cdbe41deab5a4c`，已推送 `quick-login/main`。
- Auth 源码：`0f640b52d78ff9425dd978a238cc1e1fbc390ab8`，已推送 `auth/main`。
- [生产 CI](https://github.com/cqu-moe/auth/actions/runs/34964465904)：成功；检查、迁移、部署均完成。
- Worker：`d6bd0feb-bc91-4dff-b074-e1b57c8e12f5`，100% 流量。
- Container：版本 67，当前镜像标签 `d6bd0feb`，5 healthy / 0 failed，health.errors 为空。
- 健康、capabilities、overview 均 HTTP 200；protocolVersion=3，serverBuild 与上述 Auth 提交一致。
- 安装包：`releases/cqu-quicklogin-0.2.1-canary.zip`，22986 字节，仅含 dist 的 8 个文件。
- SHA-256：`e811fe778471c99f40fdf1cff2d2cbcc5b230d109765f2f82e44003e60cc9258`。
- 契约指纹：`0263d6f205e113cdc2da8661f2fdf8c7e5b52b5a41045b90633d8d5989625a38`。
- ZIP 内容、CRC、manifest 版本和 build-info 源码提交均已核验。旧 0.2.0 包保留，未覆盖。
- Chrome Web Store：未上传、未发布。

## 验证结果及实际边界

| 项目 | 结果 |
| --- | --- |
| 插件 | 65 测试、typecheck、build、check:package 通过 |
| Auth | 849 单元测试、281 DO 测试、两套 typecheck、API/边界检查、API lint、前端 lint/build 通过 |
| Container | 365 个测试通过；13 种实际 raw-CDP 失败格式贯穿生产响应与 Worker 消费测试 |
| 独立审查 | 协议、跨仓库整合及所有具体修正复审通过 |
| 既有 Ego 安装升级 | 实际运行 0.2.1/sourceCommit 与包一致；deviceId、授权及 schema 2 保留，设备数仍为 2 |
| 真实学校自动登录 | **未通过**：交付读回为 `retry_wait / VERIFICATION_COOLDOWN`（等待验证恢复），尚无当前 Cookie 的成功 ACK，不能据此声称已进入学校业务页面 |
| 用户 Chrome | 未控制、未自动重载；需用户从最终包更新原安装目录 |

Ego 的普通扩展标签页不等于原生 action popup；该测试环境无 active browser window，不能用其调试标签页标题证明真实 Chrome 弹窗。此次以实际后台存储、服务器快照和包 provenance 核验升级；UI 有自动化与实际组件预览证据。学校登录成功与 Cookie 回执仍是独立业务门禁。

当前实现已把上游返回的验证码、凭据、人工验证和超时错误分类，并保留正确的等待/人工处理状态；这不等于校方登录已经恢复。后续排查入口见 [运行状态交接](quicklogin-021-runtime-status.md)。

## 安装

已有插件无需卸载：把新包内容解压覆盖原加载目录，然后在扩展管理页点击“重新加载”。根目录应直接包含 manifest.json。不要并行加载另一份副本。

原始主目录 dist 在用户更新前保持旧安装内容，避免运行中的旧后台与新弹窗混用；交付文件以上述版本化 ZIP 为准。

## 本次主要行为

- 共用协议、状态及错误定义；Auth 主学校会话、设备会话、浏览器应用回执分开表达。
- generation/绑定/凭据/会话版本完整校验，网络错误不再冒充未绑定。
- 作业与验证码租约持久化，旧任务、旧保活和旧回执不能覆盖新意图。
- 实际容器错误被规范化；设备 CAPTCHA 不污染其他设备或全局凭据，手动登录先停止自动写入。
- 设备行仅保留名称、一个状态、一行版本/联系信息；退出后果仅在确认时显示。

## 历史发布记录（不代表当前状态）

# QuickLogin 发布门禁

本文只描述发布顺序，不授权部署、生产写入或 Chrome Web Store 上传。所有命令先在测试环境执行；任何一步读回不一致都停止，不继续切换 mode。

## 发布前资料

- 保存脱敏的旧资格与总开关清单，只含用户 ID、旧 access/master 值和更新时间。
- 管理员逐用户确认设备额度映射。`0` 是有效决定；缺项不是 `0`，必须阻止 apply。
- 确认正式扩展 ID、公开 `clientId`、固定 `https://<extension-id>.chromiumapp.org/` 回调和 `chrome-extension://<extension-id>` Origin。
- 备份当前 Worker 配置和 D1 元数据；不导出密码、Cookie、OTP、token 或 ticket URL。

额度映射格式：

```json
{
  "schemaVersion": 1,
  "migrationId": "quicklogin-devices-2026-09-09",
  "users": [
    { "userId": "synthetic-user-a", "deviceLimit": 3 },
    { "userId": "synthetic-user-b", "deviceLimit": 0 }
  ]
}
```

示例用户是合成值，不代表生产决定。

## 固定顺序

1. 部署兼容后端，保持 `QUICKLOGIN_DEVICE_MODE=off`。此时设备 API 返回 `503 TEMPORARY_UNAVAILABLE`，旧网页开关和广路径 ticket 仍读旧策略，设备维护 alarm 会停止。
2. 通过 Better Auth 管理模型登记官方 public OAuth client；核对 `requirePKCE=true`、`skipConsent=false`、`tokenEndpointAuthMethod=none`、授权码与 refresh grant、固定回调、`cqu:quicklogin:device` scope 和 official metadata。相同配置重跑只读回，不新增 client。
3. 运行迁移 dry-run，核对总人数、缺失映射、冲突用户、每位用户旧 master 与新额度。保存 preview hash。
4. 由管理员明确确认完整映射。存在 `missingMapping` 时不得 apply。
5. 使用受控 Auth 内部 runner 调用 `initializeQuickloginPolicy`，逐用户读回；同一 `migrationId` 和输入可重跑，不同输入必须走常规 quota preview/apply。
6. 部署新版 Auth UI 和未打包发布的扩展内测构建，仍保持 mode off，检查旧登录、课表、验证码租约和网站会话。
7. 仅在前述读回一致后把 `QUICKLOGIN_DEVICE_MODE` 切为 `on`。从此账号协调器是授权、额度与总开关唯一权威；DO 读取失败不得回退旧布尔值。
8. 执行 `docs/acceptance/quicklogin.md` 的新旧业务回归。失败则停止商店发布。
9. 经过单独发布批准后才上传 Chrome Web Store 包。不得从本仓库步骤自动上传。

## 回退

把 mode 关闭会停止新设备 API 与云端维护，旧策略重新服务旧 ticket/开关路径。回退不自动撤销学校 Cookie，也不保证清除浏览器本地会话；需要单独说明用户影响。保留已迁移的账号 DO 状态、grant 墓碑和设备记录，不删除或重置；再次开启 mode 后，仍有效的开关和设备可以在下一次心跳恢复维护。

回退是生产配置变更，必须另行获得发布授权。本地测试通过不构成回退或上线授权。

## 当前门禁状态

- canary 额度映射：`PASS`（唯一旧 QuickLogin 用户，显式额度 5，保留旧 master=true；preview 无缺失/冲突）
- canary OAuth client 登记：`PASS`（固定 public clientId、PKCE、精确回调与 Origin 已读回）
- Auth 部署与 mode 切换：`PASS`（Worker 版本 `0eefd288-6ecd-44db-8bd3-88eb7da9f479`，mode=on）
- Chrome Web Store 发布：`NOT RUN`

## 本地候选包

2026-09-15 generation reconciliation 协议 v2 构建为
`releases/cqu-quicklogin-0.1.4-canary.zip`，只包含 `dist/`，对应扩展提交
`974d703`，SHA-256 为
`68946df7d2c230b8c1f233aa900bc5e277f4205224c9402fc3c33e96e4fcb94c`。
配套 Auth 提交为 `b5ebf82`，生产 Worker
`bdbb2023-62a7-439b-861a-22f0863a73d5` 已接管 100%。status 心跳改用
`observedGeneration`：旧观察值仍返回当前状态并更新在线信息，但不会接受旧
`appliedVersion`。refresh/export 继续要求当前 generation。协议 v1 不兼容，使用前必须
更新到扩展 0.1.4；未上传 Chrome Web Store。

2026-09-13 API v1 构建为 `releases/cqu-quicklogin-0.1.3-v1.zip`，只包含
`dist/`，对应扩展提交 `39377c0`，SHA-256 为
`683449397ce213858bd01576a0ca91c422b4d2769e08aa9bb21c92dccd30417a`。
它固定使用 `/api/v1` OAuth/device 路径和稳定 issuer audience；未上传商店。

2026-09-11 canary 构建为 `releases/cqu-quicklogin-0.1.2-canary.zip`，只包含 `dist/`，对应扩展提交 `09e0158`，SHA-256 为 `498d2c45ee7b24b5f4cf37042aa9ed3e4bc4a1cca896df7489180d620e44fa1f`。该文件未上传到商店；它固定使用 canary 扩展 ID。

2026-09-16 PostHog 本地候选构建为
`releases/cqu-quicklogin-0.3.0-canary.zip`，只包含 `dist/`，对应扩展提交
`8bb2cb634729f090af18a118be403abacc2dc7eb`，SHA-256 为
`c55434507cab339d18c0e6e23346810d3a920fd1694f34cf2bef8c0962e9910e`。
ZIP 完整性、manifest 0.3.0、build-info 提交、typecheck、83 tests、build 和
package gate 均通过。该构建从已验证的 PostHog US 项目 `608620` 动态读取公共项目
token，采集 host 为 `https://us.i.posthog.com`。仍需完成 unpacked extension Reload
和真实操作采集验收；未上传 Chrome Web Store。

2026-09-16 修复 0.3.0 扩展 CSP 遗漏 Auth origin，发布本地候选
`releases/cqu-quicklogin-0.3.1-canary.zip`。包对应源码提交
`9631cf176a085b2b9167a48f24ae45e29ee424bd`，SHA-256 为
`0fd1e571c07c4e1bd400dc4e784276b6ebf3ba5e9ae1ac7b4a655cfd865dac92`。
manifest 的 `connect-src` 精确允许扩展自身、Auth API 和 PostHog US ingest；
package gate 会拒绝再次遗漏任一必要 origin。typecheck、83 tests、build、包检查和
ZIP integrity 均通过。仍需在 Chrome 对 unpacked 扩展执行 Reload；未上传商店。

随后发现 PostHog SDK 的 `advanced_disable_feature_flags` 仍会请求
`us-assets.i.posthog.com/array/<token>/config`。0.3.2 改用当前 SDK 的
`advanced_disable_flags=true`，完全关闭扩展不需要的 flags/remote-config 网络路径，
同时不扩大 CSP。候选包 `releases/cqu-quicklogin-0.3.2-canary.zip` 对应提交
`1c7de1a58e364cd8a128cbbc3b77f715e5fd3c01`，SHA-256 为
`b8b16dc4c164dcfbeb0e9ac1ba90476818e3addd86fa6e82ebf8293314ea603a`。
所有自动门禁通过；Chrome unpacked 目录已更新，待 Reload 后实时验收。

## 2026-10-09 0.4.2 同步编号恢复候选

- 扩展源码提交：`caa17f5b9dedd04c5f4d19e298401af2f16e3cfb`
- 本地候选包：`releases/cqu-quicklogin-0.4.2-canary.zip`
- SHA-256：`5f215fbdac3c3169b8c4647eba5cf6cf26ffc5bde644a22426372780b8f5a745`
- 包大小：122976 bytes；仅包含 dist 内容，ZIP 完整性、根目录路径、manifest 0.4.2 和 build-info 提交均已核对。
- 检查：typecheck、21 files / 111 tests、8 release tests、build、check:package，以及网站 typecheck/build/check 全部通过。
- 审查：规范与需求两轴独立审查完成，发现的授权刷新竞争和中断连接卡死均已修复并复核，无剩余发现。
- 修复：单次、经服务端确认的同步编号恢复；失败引导重连；授权与编号原子保存；旧请求隔离；中断授权恢复。详情见 [故障记录](quicklogin-report-epoch-incident.md)。
- Auth 源码未修改，Worker 未部署。
- 官网 canary：待合并主分支后的发布工作流执行。本地包不是线上发布证据；CI 将按合并提交重新构建，其 sourceCommit/SHA-256 以发布工作流产物为准。
- 真实浏览器覆盖升级、学校页面验收：待验证。Chrome Web Store 未上传、未发布。

## 2026-10-09 0.4.2 官网 canary 正式发布

- PR #10 已 squash 合并；发布源码提交：`6c9cdc2d2ae83f9a127e38cd743556a07dbb6064`，版本标签 `v0.4.2`。
- 正式包：`cqu-quicklogin-0.4.2-canary.zip`，122983 bytes。
- 正式 SHA-256：`ecfa184b81466f53ddad72a1c51e5051f98450f04819a6769118af4949624cec`。此值取代本地候选包校验值用于官网下载验收；没有覆盖旧候选档案。
- [发布工作流 37927789633](https://github.com/cqu-moe/quick-login/actions/runs/37927789633) 成功：完整检查、ZIP 验证、R2 安装包与 canary 通道写入和回读均通过。
- 官网生产构建 `ae34aff9-9729-4fdb-a1ae-a84cefa11902` 成功；浏览器访问 [下载页](https://quicklogin.cqu.moe/download/) 已显示 v0.4.2、正式包名与上述 SHA-256。
- 命令行公开 HTTP 验收被 Cloudflare challenge 拦截；官网下载页公开元数据已通过浏览器读回。登录后实际下载、覆盖安装及学校页面验收仍待验证。
- Auth 源码和 Worker 未变更。Chrome Web Store 未上传、未发布。

# 2026-10-13 0.4.4 品牌与暖橙主题候选（本地，未发布）

- 扩展源码：`ca2ca90ed0791146985b99ec38ffc1ca879c70fe`。
- 本地候选包：`releases/cqu-quicklogin-0.4.4-canary.zip`，138767 bytes。
- SHA-256：`bdc1d68ffc3f1896499f2c0dda2015f0818c63e763757a98e9774cc0e1eea813`。
- ZIP 完整性、仅包含 dist、manifest 0.4.4、build-info 提交和逐文件字节比对通过。此 ZIP 保留为本地候选；合并后的正式 canary 由工作流按合并提交重新构建，不覆盖此候选。
- 扩展 typecheck、124 项测试、build、check:package、10 项发布工具测试及官网 typecheck/build/6 页资源检查通过。
- 四种宽度、双主题和暖橙色对比度已核对；弹窗使用构建产物与合成 chrome.runtime 状态，未加载真实扩展后台、未写 Cookie。官网验收阻断生产 API，不代表真实下载流程通过。
- Auth 配套仅为黑白品牌标识接入（源码 `acbd6f8`）；未部署 Worker。
- 官网 canary、官网生产部署、unpacked 扩展升级与真实学校 SSO 均未执行；Chrome Web Store 未上传、未送审。`release.py build` 生成的 publishedAt 字段是候选记录格式，不是线上发布证据。

# 2026-10-13 0.4.5 动效与响应候选（本地，未发布）

- 当前任务独立工作区基于 `767146b`，0.4.5 修改尚未提交；该基线不是候选修改的发布 commit。
- 版本已同步到 package、lockfile 和 manifest，用户说明见 `docs/releases/0.4.5.md`。
- 本地生成 `dist/` 和 `website/dist/` 供验证。尚未创建不可变 canary ZIP，包名待发布为 `cqu-quicklogin-0.4.5-canary.zip`，SHA-256 待正式包生成后记录；不把未提交工作区的 build-info 当作发布源码证据。
- 已复现的问题及合成状态浏览器验收见 `docs/acceptance/2026-10-13-motion-responsiveness.md`。
- 尚未推送、运行远端 CI、部署官网、重载用户已安装扩展或发布商店；Auth 无改动。正式合并发布时仍需按发布约定生成 ZIP、核验 SHA 并读回 canary。

# 2026-10-13 0.4.5 canary 与官网已发布

- [PR #15](https://github.com/cqu-moe/quick-login/pull/15) 在检查全绿后 squash 合并；发布源码与 `v0.4.5` 标签均为 `d4638e8c56b7b1f731336fb285d492ddc93343c7`。
- 正式包：`releases/cqu-quicklogin-0.4.5-canary.zip`，140464 bytes；SHA-256：`9230d2c344659c846501aa87dfcc73c30a938974d86addad378e3ebb8bfd4991`。
- [PR CI](https://github.com/cqu-moe/quick-login/actions/runs/38346063058)、[主分支 CI](https://github.com/cqu-moe/quick-login/actions/runs/38346178701) 和 [Publish canary](https://github.com/cqu-moe/quick-login/actions/runs/38346178672) 全部成功；142 项应用测试、10 项发布测试、类型检查、构建及包/网站检查通过。发布流程完成不可变包上传、R2 回读及 canary 从 0.4.4 晋级 0.4.5。
- 官网 `quick-login-website` [生产构建 d87dadb3-ac60-4d20-9d9a-34f5a7e8ec41](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/d87dadb3-ac60-4d20-9d9a-34f5a7e8ec41) 成功；真实浏览器已读回下载页版本/文件名/SHA 和 0.4.5 更新记录，线上引用本次 CI 的 `main-DvUMvUf9.js`、`main-CNhbyHtI.css`。
- CI 的公开 HTTP 验收遇到 Cloudflare challenge，已在真实浏览器补验：公开元数据为 0.4.5；携带现有登录会话的下载接口返回 HTTP 200 ZIP，保存后的字节与正式包完全一致，CRC、manifest、build-info 的版本/提交/协议指纹均通过；省略凭据时返回 HTTP 401，未遇到 challenge。浏览器点击下载的自动化事件未捕获到文件，实际字节验证使用同源会话 fetch，不将其表述为点击流程验收。
- 主分支 CI 产物与正式 canary 字节一致，已保存上述不可变本地包及 `releases/0.4.5.json`；未重新构造一个不同的本地候选包。
- 本轮动效/故障回归详见 [验收记录](../acceptance/2026-10-13-motion-responsiveness.md)。真实 Chrome 已安装扩展重载、学校 SSO 尚未验收；Auth 源码与 Worker 未修改。Chrome Web Store 未操作、未上传、未送审。

## 2026-10-15 0.4.7 学校登录恢复候选

- 工作区：`codex/quicklogin-login-recovery-state`，基线 `c410e127f908a11e25608a8c7e5f81d9d00fd8c9`。本次修改尚未提交；此基线不代表修复后的发布提交。
- 学校登录表单即时撤销 ready/usable，后台安全通知与前台 5 秒检查更新进度。本轮新会话写入、读回及 ACK 后才刷新等待文档；再次出现表单停止自动刷新。离开 SSO 或关闭标签页清理该页面轮次，不据此宣称业务登录成功。
- 验证：23 个测试文件、171 项测试通过；typecheck、build、check:package、契约指纹及三处版本一致检查通过。官网 typecheck/build/check 通过；10 项发布脚本测试通过。新增状态通知不开放可信存储、不新增扩展权限。
- 本地构建：`dist/`；目标正式包名 `cqu-quicklogin-0.4.7-canary.zip`。未创建发布 ZIP，SHA-256 待正式发布记录；未提交的本地 build-info 中 sourceCommit 仍是基线，不能作为修复产物的发布来源证明。
- 待发布：提交/PR/CI、合并触发官网 canary 后记录实际提交及包 SHA，再独立验证安装扩展和 `my.cqu.edu.cn`。当前用户安装仍按诊断时 0.4.6 记录，本地通过不等于已升级。
- Auth 源码和 Worker 未改动；未执行商店上传、送审或发布。
- 诊断和回归入口：`docs/research/2026-10-15-ready-status/README.md`。

## 2026-10-15 0.4.7 官网 canary 正式发布

- 修复 [PR #21](https://github.com/cqu-moe/quick-login/pull/21) 在 CI 与官网预览全绿后 squash 合并；源码 / 标签 `v0.4.7`：`1579ec9a6c93c82c82c10b60e3ae850e9f608d26`。
- [PR CI 38670075452](https://github.com/cqu-moe/quick-login/actions/runs/38670075452)、[主分支 CI 38670205068](https://github.com/cqu-moe/quick-login/actions/runs/38670205068)、[Publish canary 38670205046](https://github.com/cqu-moe/quick-login/actions/runs/38670205046) 均成功；R2 包与通道读回确认从 0.4.6 晋级 0.4.7。
- 正式包：`cqu-quicklogin-0.4.7-canary.zip`，143272 bytes；SHA-256：`f4cc5e9471543d69f0489cbe424779d32a3cca9edf920d79b5cd6023d6f2b4ec`。
- 使用现有浏览器登录会话从 Auth 同源下载接口实际取得 HTTP 200 ZIP，字节数/SHA 与发布日志和公开元数据一致；CRC、14 个运行文件、根目录路径、manifest 0.4.7、build-info 来源提交/协议版本/契约指纹全部核对。仓库 `verify_package` 对该实际下载通过。未覆盖旧版本包。
- CI runner 的公开请求被 Cloudflare challenge 拦截，已补浏览器验收：公开元数据为 0.4.7，匿名下载（credentials omit）返回 401，认证下载返回 200。
- 官网生产 [构建 724b083c-d3ef-4d2e-a3d7-34f3badb2b48](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/724b083c-d3ef-4d2e-a3d7-34f3badb2b48) 成功；真实浏览器读回 [下载页](https://quicklogin.cqu.moe/download/) 的 0.4.7、正式包名及 SHA，更新记录显示本次修复。
- 本地验证：23 个文件 / 171 项测试、10 项发布脚本测试，扩展与官网 typecheck、build、包/页面检查通过。规范与需求审查中的页面生命周期问题已修复。
- 安装扩展升级与 `my.cqu.edu.cn` 真实学校登录验收仍待单独执行；本次发布不会自动更新用户当前安装。Auth 源码和 Worker 未变更，Chrome Web Store 未上传、送审或发布。

## 2026-10-20 0.4.9 PostHog 代理诊断正式发布

- [PR #29](https://github.com/cqu-moe/quick-login/pull/29) 在常规检查、四组两轮 MV3 E2E 和规范/需求审查通过后 squash 合并。源码/标签 `v0.4.9`：`8a42236dad09566255d165142a3b361e9c0676fd`。
- 正式包：`releases/cqu-quicklogin-0.4.9-canary.zip`，151421 bytes；SHA-256：`c38a7d458a86635c65ffab8aa1283a145d0b42d2810fd22424eccd410f62a669`。
- [PR Checks 39366188236](https://github.com/cqu-moe/quick-login/actions/runs/39366188236)、[PR E2E 39366188123](https://github.com/cqu-moe/quick-login/actions/runs/39366188123)、[主分支 Checks 39368261491](https://github.com/cqu-moe/quick-login/actions/runs/39368261491) 和 [Publish canary 39368261478](https://github.com/cqu-moe/quick-login/actions/runs/39368261478) 均成功。合并树与通过 PR E2E 的树完全一致；R2 包与 canary 通道已读回。
- 真实浏览器认证下载 HTTP 200 ZIP，匿名下载 401；实际包与主分支 CI 逐字节一致，SHA、CRC、14 个文件、manifest 0.4.9 和 build-info 来源/协议/契约指纹均通过。未覆盖旧包。
- 官网 [生产构建 27b0b1ce-bc80-47b7-ae97-7da033eabb24](https://dash.cloudflare.com/a666c560407022706a52a703923548d5/workers/services/view/quick-login-website/production/builds/27b0b1ce-bc80-47b7-ae97-7da033eabb24) 成功；部署 `9c84b3b2-11eb-4647-8f80-65072fe9f3b5` 将版本 `54be953c-85ca-4692-a8e8-2cd5aac34e58` 投放到 100%。浏览器下载页显示正式版本/包名/SHA，主模块 `assets/main-tLKDSPjQ.js` 与 CI 官网包的模块名一致。
- PostHog 662666 在 `2026-10-20 12:15:09.138 +08:00` 收到官网 `$pageview`：release=`0.4.9+8a42236dad09566255d165142a3b361e9c0676fd`，SDK=`1.438.12`，`$lib_custom_api_host=https://p.cqu.moe`，`is_test=true`、`$geoip_disable=true`、`$process_person_profile=false`。查询入库有数分钟延迟。
- 代理健康问题 `01a13ede-c153-7488-91d1-52456f34684c` 仍 active，等每日重新计算，未手动关闭。[审计 notebook](https://us.posthog.com/project/662666/notebooks/dHB8mFAz) 保留历史报告并记录修复复核。
- 本地 186 项应用测试、10 项发布测试、两套 typecheck/build、包和官网检查均通过。已安装扩展重载与真实学校 SSO 未验收；Auth 源码/Worker 和 Chrome Web Store 未操作。
