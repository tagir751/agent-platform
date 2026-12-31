"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const PRIMARY = [
  { href: "/", label: "Рабочий стол", short: "Стол" },
  { href: "/transcripts", label: "Аудиозаписи и анализ", short: "Записи" },
  { href: "/knowledge", label: "База знаний", short: "База" },
  { href: "/runs", label: "История запусков", short: "Запуски" },
];

const SECONDARY = [
  { href: "/tasks", label: "Постановка задач", short: "Задача" },
  { href: "/settings", label: "Настройки", short: "Ещё" },
  { href: "/system-map.html", label: "Карта системы", short: "Карта" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  if (pathname === "/login") return <>{children}</>;
  const active = (href: string) => pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
  return (
    <div className="shell">
      <aside className="nav">
        <div className="brand">
          TAGIR Workbench
          <small>Память, процедуры, контекст</small>
        </div>
        {[...PRIMARY, ...SECONDARY].map((link) => (
          <Link key={link.href} href={link.href} className={active(link.href) ? "active" : ""}>
            {link.label}
          </Link>
        ))}
      </aside>
      <main className="main">{children}</main>
      <nav className="mobile-nav">
        {PRIMARY.map((link) => (
          <Link key={link.href} href={link.href} className={active(link.href) ? "active" : ""}>
            {link.short}
          </Link>
        ))}
        <button type="button" className="more-btn" onClick={() => setMore((value) => !value)}>Ещё</button>
      </nav>
      {more && (
        <div className="more-menu">
          {SECONDARY.map((link) => (
            <Link key={link.href} href={link.href} onClick={() => setMore(false)}>
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
