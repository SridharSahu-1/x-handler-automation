"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/", "Overview"],
  ["/drafts", "Drafts"],
  ["/posts", "Posts"],
  ["/accounts", "Accounts"],
  ["/usage", "API usage"],
  ["/settings", "Settings"],
  ["/analytics", "Analytics"],
  ["/devices", "Render devices"],
  ["/studio", "3D Studio"],
  ["/calendar", "Calendar"],
  ["/trends", "Trends"],
  ["/replies", "Replies"],
  ["/voice", "Voice"],
  ["/profile", "Profile"],
  ["/logs", "Logs"],
] as const;

export function Nav() {
  const path = usePathname();
  const links = LINKS.map(([href, label]) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm ${active ? "bg-stone-500/15 font-medium" : "text-muted hover:bg-stone-500/10"}`}
          >
            {label}
          </Link>
        );
  });
  return (
    <nav className="space-y-1 pb-1">
      <div className="flex gap-1 overflow-x-auto md:flex-col">{links.slice(0,6)}</div>
      <details key={path} open={LINKS.slice(6).some(([href]) => path.startsWith(href))}>
        <summary className="cursor-pointer px-3 py-2 text-sm text-muted">More tools</summary>
        <div className="flex flex-wrap gap-1 md:flex-col">{links.slice(6)}</div>
      </details>
    </nav>
  );
}
