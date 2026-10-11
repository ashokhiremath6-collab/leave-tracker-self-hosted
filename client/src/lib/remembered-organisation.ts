export const LAST_SLUG_KEY = "em_last_org_slug";

export function urlOrganisation(path: string): string | undefined {
  return path.match(/^\/t\/([^/?]+)/)?.[1];
}

export function rememberedOrganisation(): string | undefined {
  try {
    const slug = window.localStorage.getItem(LAST_SLUG_KEY);
    return slug && /^[a-z0-9-]+$/.test(slug) ? slug : undefined;
  } catch {
    return undefined;
  }
}

export function rememberOrganisation(slug: string) {
  try {
    window.localStorage.setItem(LAST_SLUG_KEY, slug);
  } catch {
    // Authentication still works when browser storage is unavailable.
  }
}

export function currentOrganisation(): string {
  return urlOrganisation(window.location.pathname) || rememberedOrganisation() || "default";
}

export function authUserUrl(): string {
  const explicit = urlOrganisation(window.location.pathname);
  if (explicit) return `/t/${explicit}/api/auth/user`;
  const remembered = rememberedOrganisation();
  return "/api/auth/user" + (remembered ? `?organisation=${encodeURIComponent(remembered)}` : "");
}
