import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertOctagon,
  Building2,
  ClipboardList,
  FilePlus2,
  HardHat,
  Home,
  Map,
  ShieldCheck,
} from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { DemoRoleBanner } from "@/components/shared/DemoRoleBanner";
import { civicApi } from "@/lib/api/client";
import { useCivicWebSocket } from "@/lib/websocket/useCivicWebSocket";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  end?: boolean;
}

const ROLE_NAV: Record<"citizen" | "operator" | "department" | "worker", NavItem[]> = {
  citizen: [
    { to: "/citizen", label: "Overview", icon: Home, end: true },
    { to: "/citizen/report", label: "Report Issue", icon: FilePlus2 },
    { to: "/citizen/reports", label: "My Reports", icon: ClipboardList },
    { to: "/citizen/emergency", label: "Emergency", icon: AlertOctagon },
  ],
  operator: [
    { to: "/operator", label: "Command Center", icon: Activity, end: true },
    { to: "/operator/map", label: "Live Map & Wards", icon: Map },
    { to: "/operator/emergencies", label: "Emergency & SOS", icon: AlertOctagon },
  ],
  department: [
    { to: "/department", label: "Department Operations", icon: Building2, end: true },
  ],
  worker: [
    { to: "/worker", label: "Field Tasks", icon: HardHat, end: true },
  ],
};

export function AppShell({
  area,
  title,
  subtitle,
}: {
  area: "citizen" | "operator" | "department" | "worker";
  title: string;
  subtitle: string;
}) {
  const navItems = ROLE_NAV[area];
  const { connected: rtConnected } = useCivicWebSocket();

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: civicApi.getHealth,
    refetchInterval: 30_000,
  });

  return (
    <div className="min-h-screen flex flex-col bg-background text-primary-text pb-16 sm:pb-0">
      <DemoRoleBanner />

      <header className="sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-3 hover:opacity-90">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-gov-blue to-civic-emerald text-white font-bold shadow-sm">
              CP
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-primary-text">{title}</h1>
              <p className="text-xs text-secondary-text">{subtitle}</p>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <nav aria-label="Workspace navigation" className="hidden sm:flex items-center gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-gov-blue text-white shadow-sm"
                          : "text-secondary-text hover:bg-muted hover:text-primary-text"
                      )
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>

            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium",
                health?.status === "ok"
                  ? "border-emerald-200 bg-soft-green text-success"
                  : "border-red-200 bg-red-50 text-danger"
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              {health?.status === "ok"
                ? rtConnected
                  ? "Supabase Live"
                  : "Supabase Connected"
                : "Connecting..."}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-20 flex sm:hidden border-t border-border bg-surface px-2 py-1.5 justify-around"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center gap-0.5 rounded-lg px-3 py-1 text-[11px] font-medium",
                  isActive ? "text-gov-blue" : "text-muted-text"
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
