export const SCHOOL_SSO_HOST = "sso.cqu.edu.cn";
export const SCHOOL_SSO_ORIGIN = `https://${SCHOOL_SSO_HOST}`;
export const SCHOOL_LOGIN_PATHS: readonly string[] = ["/login", "/authserver/login"];

export function isSchoolLoginUrl(url: URL): boolean {
  return url.protocol === "https:" && url.hostname === SCHOOL_SSO_HOST &&
    SCHOOL_LOGIN_PATHS.includes(url.pathname);
}
