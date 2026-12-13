import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertOctagon,
  Building2,
  ClipboardList,
  FilePlus2,
  HardHat,
  Home,
  LayoutDashboard,
  Map,
  Menu,
  ShieldCheck,
  User,
  Users,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { CivicPulseLogo } from "@/components/shared/CivicPulseLogo";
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
    { to: "/citizen", label: "Home", icon: Home, end: true },
    { to: "/citizen/report", label: "Report an Issue", icon: FilePlus2 },
    { to: "/citizen/reports", label: "My Reports", icon: ClipboardList },
    { to: "/citizen/map", label: "City Map", icon: Map },
    { to: "/citizen/community", label: "Community", icon: Users },
    { to: "/citizen/emergency", label: "Emergency Report", icon: AlertOctagon },
    { to: "/citizen/profile", label: "Profile & Settings", icon: User },
  ],
  operator: [
    { to: "/operator", label: "Command Center", icon: LayoutDashboard, end: true },
    { to: "/operator/issues", label: "Issue Management", icon: Activity },
    { to: "/operator/map", label: "Live Civic Map", icon: Map },
    { to: "/operator/emergencies", label: "Emergency & SOS", icon: AlertOctagon },
  ],
  department: [
    { to: "/department", label: "Department Overview", icon: Building2, end: true },
  ],
  worker: [
    { to: "/worker", label: "My Tasks", icon: HardHat, end: true },
  ],
};

const ROLE_BADGE: Record<"citizen" | "operator" | "department" | "worker", string> = {
  citizen: "Citizen Portal",
  operator: "Operator Command",
  department: "Department Head",
  worker: "Field Worker",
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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: civicApi.getHealth,
    refetchInterval: 30_000,
  });

  const renderLinks = (onClick?: () => void) =>
    navItems.map((item) => {
      const Icon = item.icon;
      return (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onClick}
          className={({ isActive }) =>
            cn(
              "cp-nav-link flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
              isActive
                ? "cp-nav-link-active bg-white/15 text-white shadow-sm"
                : "cp-nav-link-idle text-slate-200 hover:bg-white/10 hover:text-white"
            )
          }
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{item.label}</span>
        </NavLink>
      );
    });

  return (
    <div className="cp-workspace min-h-screen bg-background text-primary-text flex flex-col">
      <DemoRoleBanner />

      <div className="flex flex-1">
        {/* Desktop Sidebar (CivicLensV2 260px rail) */}
        <aside
          aria-label="Sidebar navigation"
          className="cp-sidebar hidden md:flex md:w-64 md:flex-col md:px-4 md:py-5 shrink-0 bg-[#122E27] text-slate-100"
        >
          <Link to="/" className="cp-sidebar-brand flex items-center gap-3 px-2 pb-5 border-b border-white/15">
            <div className="cp-sidebar-logo flex h-10 w-10 items-center justify-center rounded-xl shrink-0">
              <CivicPulseLogo className="h-10 w-10" />
            </div>
            <div>
              <span className="block text-base font-extrabold tracking-tight text-white leading-none">
                Civic Pulse
              </span>
              <span className="mt-1 block text-[11px] font-medium text-emerald-200">
                Cleaner Cities, Brighter Tomorrow.
              </span>
            </div>
          </Link>

          <div className="mt-4 px-2">
            <span className="cp-role-label inline-flex items-center rounded-md bg-white/10 border border-amber-300/40 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-amber-200">
              {ROLE_BADGE[area]}
            </span>
          </div>

          <nav className="mt-4 flex-1 space-y-1.5" aria-label="Role workspace navigation">
            {renderLinks()}
          </nav>

          <div className="cp-connection-card mt-6 rounded-xl border border-white/15 bg-white/10 p-3 text-xs space-y-1 text-slate-100">
            <div className="flex items-center gap-1.5 font-semibold text-amber-200">
              <ShieldCheck className="h-4 w-4" />
              <span>
                {health?.status === "ok"
                  ? rtConnected
                    ? "Supabase Live"
                    : "Supabase Connected"
                  : "Connecting..."}
              </span>
            </div>
            <p className="text-[11px] text-slate-300">
              Bhubaneswar Pilot • 67 GeoJSON Wards Active
            </p>
          </div>
        </aside>

        {/* Main Content Column */}
        <div className="cp-workspace-body flex-1 flex flex-col min-w-0 pb-20 md:pb-0">
          <header className="cp-topbar sticky top-0 z-20 border-b border-border bg-surface/95 backdrop-blur px-4 py-3 sm:px-6">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="md:hidden rounded-lg border border-border p-2 text-secondary-text hover:bg-muted"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div>
                  <h1 className="cp-topbar-title text-base sm:text-lg font-bold text-primary-text leading-tight">
                    {title}
                  </h1>
                  <p className="text-xs text-secondary-text">{subtitle}</p>
                </div>
              </div>

              <span
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium shrink-0",
                  health?.status === "ok"
                    ? "border-emerald-200 bg-soft-green text-success"
                    : "border-red-200 bg-red-50 text-danger"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {health?.status === "ok"
                    ? rtConnected
                      ? "Supabase Live"
                      : "Supabase Connected"
                    : "Connecting..."}
                </span>
              </span>
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="cp-mobile-drawer relative z-10 flex w-72 flex-col bg-[#122E27] text-slate-100 p-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/15 pb-3">
              <div className="flex items-center gap-2.5">
                <CivicPulseLogo className="h-7 w-7" />
                <span className="font-bold text-white">Civic Pulse</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1 text-slate-200 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="mt-4 flex-1 space-y-1.5">
              {renderLinks(() => setMobileMenuOpen(false))}
            </nav>
          </div>
        </div>
      ) : null}

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile bottom navigation"
        className="cp-mobile-dock fixed bottom-0 inset-x-0 z-20 flex md:hidden border-t border-border bg-surface px-1 py-1.5 justify-around shadow-[0_-4px_12px_rgba(15,23,42,0.06)]"
      >
        {navItems.slice(0, 4).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                cn(
                  "flex flex-col items-center gap-0.5 rounded-lg px-2.5 py-1 text-[11px] font-medium",
                  isActive ? "text-gov-blue bg-blue-50/70" : "text-muted-text"
                )
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate max-w-[68px]">{item.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
