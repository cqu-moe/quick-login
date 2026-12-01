export const config = {
  authOrigin: "https://auth.cqu.moe",
  clientId: "cqu-quicklogin-chrome",
};

export const AUTH_ISSUER = `${config.authOrigin}/api/auth`;

export const API_PATHS = {
  quicklogin: "/api/v1/cqu/quicklogin",
  oauthAuthorize: "/api/v1/auth/oauth2/authorize",
  oauthToken: "/api/v1/auth/oauth2/token",
} as const;

export const DEVICE_SCOPE = "cqu:quicklogin:device";
export const SYNC_ALARM = "quicklogin-sync";
export const SYNC_PERIOD_MINUTES = 5;
export const PREPARING_SYNC_DELAY_MS = 30_000;
