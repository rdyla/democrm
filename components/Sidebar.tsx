import Link from "next/link";
import Image from "next/image";
import { SidebarNav } from "./SidebarNav";
import { BRAND } from "@/lib/brand";

export function Sidebar() {
  return (
    <aside className="flex h-screen flex-col border-r border-border bg-surface">
      <Link href="/" className="flex flex-col gap-1 border-b border-border px-5 py-5">
        <Image src={BRAND.logoSrc} alt={BRAND.name} width={87} height={28} priority />
        <span className="text-[11px] font-medium tracking-wide text-muted">{BRAND.shortProduct}</span>
      </Link>

      <SidebarNav />

      <div className="space-y-2 border-t border-border px-5 py-4 text-[11px] leading-relaxed text-muted">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden />
          <span>{BRAND.demoNotice}</span>
        </div>
        <div>
          Integrated with <span className="font-medium text-foreground">{BRAND.integrationPartner}</span>
          <br />
          Built by {BRAND.builtBy}
        </div>
      </div>
    </aside>
  );
}
