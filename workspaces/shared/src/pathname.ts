export const getPathname = (): string => window.location.pathname + window.location.search;

/**
 * Address of the current page up to the first `?` or `#`. With a hash router, this leaves out the
 * whole route.
 */
export const getPageAddress = (): string => window.location.href.replace(/[?#].*/, "");

export const isInternalLink = (href: string, target?: "_blank"): boolean => {
  if (target === "_blank") return false;
  try {
    const _url = new URL(href);
    return false;
  } catch {
    return true;
  }
};
