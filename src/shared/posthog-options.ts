/** Both clients disable automatic collection. Each SDK instance receives fresh options. */
export function commonPostHogOptions(publicHost?: string) {
  return {
    api_host: publicHost?.trim() || "https://p.cqu.moe",
    ui_host: "https://us.posthog.com",
    defaults: "2026-05-30",
    disable_external_dependency_loading: true,
    capture_pageview: false,
    capture_pageleave: false,
    autocapture: false,
    rageclick: false,
    capture_performance: false,
    capture_heatmaps: false,
    capture_dead_clicks: false,
    disable_surveys: true,
    disable_surveys_automatic_display: true,
    disable_product_tours: true,
    disable_conversations: true,
    disable_web_experiments: true,
    logs: { captureConsoleLogs: false },
    save_referrer: false,
    save_campaign_params: false,
    disable_scroll_properties: true,
    person_profiles: "never",
    capture_exceptions: false,
    ip: false,
  } as const;
}
