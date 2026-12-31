"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Рабочий стол", short: "Стол" },
  { href: "/knowledge", label: "База знаний", short: "База" },
  { href: "/transcripts", label: "Аудиозаписи и анализ", short: "Записи" },
  { href: "/tasks", label: "Постановка задач", short: "Задача" },
  { href: "/runs", label: "История запусков", short: "Запуски" },
  { href: "/settings", label: "Настройки", short: "Ещё" },
  { href: "/system-map.html", label: "Карта системы", short: "Карта" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="shell">
      <aside className="nav">
        <div className="brand">
          TAGIR Workbench
          <small>Память, процедуры, контекст</small>
        </div>
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className={pathname === link.href || pathname.startsWith(`${link.href}/`) ? "active" : ""}
          >
            {link.label}
          </Link>
        ))}
      </aside>
      <main className="main">{children}</main>
      <nav className="mobile-nav">
        {LINKS.map((link) => (
          <Link key={link.href} href={link.href}>
            {link.short}
          </Link>
        ))}
      </nav>
    </div>
  );
}
