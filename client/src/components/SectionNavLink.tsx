import React, { type AnchorHTMLAttributes } from "react";
import { Link, useLocation } from "wouter";

export function isSectionActive(location: string, href: string): boolean {
  const normalizePath = (value: string) => {
    const pathname = value.split(/[?#]/, 1)[0] || "/";
    const withoutTrailingSlash = pathname.replace(/\/+$/, "");
    return withoutTrailingSlash || "/";
  };

  const currentPath = normalizePath(location);
  const targetPath = normalizePath(href);

  if (targetPath === "/" || /^\/t\/[^/]+$/.test(targetPath)) {
    return currentPath === targetPath;
  }
  return currentPath === targetPath || currentPath.startsWith(`${targetPath}/`);
}

type SectionNavLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  href: string;
};

export function SectionNavLink({ className = "", href, ...props }: SectionNavLinkProps) {
  const [location] = useLocation();
  const active = isSectionActive(location, href);
  const activeTreatment =
    " !bg-[#2b4942] !text-white hover:!bg-[#2b4942] hover:!text-white !font-semibold";

  return (
    <Link
      {...props}
      to={href}
      className={`${className}${active ? activeTreatment : ""}`}
      aria-current={active ? "page" : undefined}
    />
  );
}
