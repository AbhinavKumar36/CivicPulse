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
    { to: "/operator", label: "Command Queue", icon: Activity, end: true },
    { to: "/operator/map", label: "Civic Map", icon: Map },
    { to: "/operator/emergencies", label: "Emergency SOS", icon: AlertOctagon },
  ],
  department: [
    { to: "/department", label: "Department Queue", icon: Building2, end: true },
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
  const dark = area === "operator";
  const navItems = ROLE_NAV[area];
  const { connected: wsConnected } = useCivicWebSocket();

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: civicApi.getHealth,
    refetchInterval: 30_000,
  });

  return (
    <div
      className={cn(
        "min-h-screen flex flex-col",
        dark ? "bg-dark-background text-slate-100" : "bg-background text-primary-text"
      )}
    >
      <DemoRoleBanner dark={dark} />

      <header
        className={cn(
          "border-b",
          dark ? "border-slate-800 bg-dark-surface" : "border-border bg-surface"
        )}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-3 hover:opacity-90">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-teal-500 text-slate-950 font-bold">
              CL
            </div>
            <div>
              <h1 className="text-base font-semibold leading-tight">{title}</h1>
              <p
                className={cn(
                  "text-xs",
                  dark ? "text-slate-400" : "text-secondary-text"
                )}
              >
                {subtitle}
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <nav className="hidden sm:flex items-center gap-1">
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
                          ? "bg-primary-accent text-white"
                          : dark
                            ? "text-slate-300 hover:bg-slate-800"
                            : "text-slate-700 hover:bg-slate-100"
                      )
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </NavLink>
                );
              })}
            </nav>

            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
                health?.status === "ok"
                  ? "bg-emerald-500/15 text-emerald-600"
                  : "bg-red-500/15 text-red-500"
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              {health?.status === "ok" ? (wsConnected ? "Supabase + Realtime" : "Supabase Connected") : "Connecting..."}
            </span>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="flex sm:hidden border-t border-border/50 px-2 py-1.5 gap-1 overflow-x-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap",
                    isActive
                      ? "bg-primary-accent text-white"
                      : dark
                        ? "text-slate-300"
                        : "text-slate-700"
                  )
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </NavLink>
            );
          })}
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
