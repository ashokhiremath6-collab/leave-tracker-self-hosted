export const PRODUCTION_APP_ORIGIN = "https://staff-leave-track-ashokhiremath6.replit.app";

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, "");
}

function isPreviewDevOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return hostname.endsWith(".replit.dev");
  } catch {
    return origin.includes(".replit.dev");
  }
}

/**
 * Returns the canonical public origin for generated links (access links, logout redirects, etc.).
 * In production — or whenever the candidate origin is a .replit.dev preview URL — this always
 * returns the live production domain.
 */
export function getPublicAppOrigin(req?: { protocol?: string; hostname?: string }): string {
  const configured = process.env.PUBLIC_APP_URL ? normalizeOrigin(process.env.PUBLIC_APP_URL) : "";
  if (configured && !isPreviewDevOrigin(configured)) {
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    return PRODUCTION_APP_ORIGIN;
  }

  if (req?.hostname) {
    const protocol = req.protocol || "https";
    const candidate = normalizeOrigin(`${protocol}://${req.hostname}`);
    if (!isPreviewDevOrigin(candidate)) {
      return candidate;
    }
  }

  return PRODUCTION_APP_ORIGIN;
}

/**
 * Builds an absolute app URL using the canonical public origin (never a .replit.dev preview URL).
 */
export function buildPublicAppUrl(path: string, req?: { protocol?: string; hostname?: string }): string {
  const origin = getPublicAppOrigin(req);
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  return `${origin}${cleanPath}`;
}

/**
 * Cleans an access-link token copied from messaging apps or browsers:
 * strips whitespace, query params, fragments, trailing slashes, and stray trailing punctuation.
 */
export function normalizeAccessToken(raw: string): string {
  const trimmed = String(raw || "").trim();
  const withoutQueryOrHash = trimmed.split(/[?#]/)[0] || "";
  return withoutQueryOrHash.replace(/\/+$/, "").replace(/[.,;:!?)\]]+$/, "").trim();
}
