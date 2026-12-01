import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "jsdom",
    restoreMocks: true,
    // 审计诊断已迁入活动测试；此处只复跑当前仓库内的对应回归。
    include: [
      "src/background/external.test.ts",
      "src/background/ux-transitions.test.ts",
      "src/background/content-ux.test.ts",
      "src/popup/recovery.test.ts",
    ],
  },
});
