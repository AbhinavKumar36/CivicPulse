import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Building2,
  Compass,
  HardHat,
  Layers,
  MapPin,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Suspense, lazy } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";

const LazyCity3D = lazy(() =>
  import("@/components/three/BhubaneswarCity3D").then((m) => ({
    default: m.BhubaneswarCity3D,
  }))
);

const ROLES = [
  {
    title: "Citizen Portal",
    to: "/citizen",
    icon: Users,
    accent: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10",
    desc: "Pin issues on the Bhubaneswar map, upload photo evidence, support community reports, or flag emergencies.",
  },
  {
    title: "Central Operator",
    to: "/operator",
    icon: Activity,
    accent: "text-teal-400 border-teal-500/30 bg-teal-500/10",
    desc: "7-factor explainable priority triage, duplicate detection, 67-ward hotspot map, and official SOS control.",
  },
  {
    title: "Department Head",
    to: "/department",
    icon: Building2,
    accent: "text-indigo-400 border-indigo-500/30 bg-indigo-500/10",
    desc: "Manage assigned departmental queues, acknowledge SOS alerts, and dispatch ranked field crews.",
  },
  {
    title: "Field Worker",
    to: "/worker",
    icon: HardHat,
    accent: "text-amber-400 border-amber-500/30 bg-amber-500/10",
    desc: "Mobile-first task acknowledgement, live field progress updates, and completion photo proof.",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100">
      {/* Demo Mode Top Bar */}
      <div className="border-b border-slate-800/80 bg-[#05080F] px-4 py-2 text-center text-xs text-slate-300">
        <span className="inline-flex items-center gap-1.5 rounded bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-300 mr-2">
          <ShieldAlert className="h-3.5 w-3.5" />
          DEMO MODE
        </span>
        Bhubaneswar Pilot Sandbox • Powered by Supabase PostgreSQL, Storage &amp; Realtime • Simulated Role Switching
      </div>

      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-500 to-teal-500 font-bold text-slate-950 shadow-lg shadow-cyan-500/20">
              CL
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-white">CivicLens</span>
              <span className="ml-2 hidden rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300 sm:inline-block">
                CivicPulse Pilot
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
            <a href="#workflow" className="hover:text-cyan-400 transition-colors">Workflow</a>
            <a href="#intelligence" className="hover:text-cyan-400 transition-colors">Intelligence</a>
            <a href="#emergency" className="hover:text-cyan-400 transition-colors">SOS Command</a>
            <a href="#roles" className="hover:text-cyan-400 transition-colors">Roles</a>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/citizen">
              <Button size="sm" className="bg-cyan-500 text-slate-950 hover:bg-cyan-400 font-semibold">
                Launch Demo
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero + 3D Bhubaneswar Smart City */}
      <section className="mx-auto max-w-7xl px-4 py-12 lg:py-16">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
              <Compass className="h-3.5 w-3.5" />
              Bhubaneswar Municipal Operations • 67 GeoJSON Wards
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-5xl leading-tight">
              Urban Civic Intelligence &amp;{" "}
              <span className="bg-gradient-to-r from-cyan-400 to-teal-300 bg-clip-text text-transparent">
                Emergency Coordination
              </span>
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Citizens report with map precision. Explainable 7-factor intelligence prioritizes and clusters hotspots.
              Operators command multi-department dispatch and official SOS broadcasts in real time.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/citizen/report">
                <Button size="lg" className="bg-cyan-500 text-slate-950 hover:bg-cyan-400 font-semibold">
                  Report an Issue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/operator">
                <Button size="lg" variant="outline" className="border-slate-700 text-slate-100 hover:bg-slate-800">
                  Open Command Center
                </Button>
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 h-[340px] sm:h-[400px]">
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center rounded-2xl border border-slate-800 bg-[#0E1525] text-xs text-slate-400">
                  Initializing 3D Bhubaneswar Digital Twin...
                </div>
              }
            >
              <LazyCity3D />
            </Suspense>
          </div>
        </div>
      </section>

      {/* Workflow + Intelligence + Emergency Highlights */}
      <section id="workflow" className="border-t border-slate-800/80 bg-[#0A101D] py-14">
        <div className="mx-auto max-w-7xl px-4 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-[#0E1525] p-6 space-y-3">
            <MapPin className="h-6 w-6 text-cyan-400" />
            <h2 className="text-lg font-bold text-white">Verified &amp; Anonymous Reporting</h2>
            <p className="text-sm text-slate-400">
              Pinpoint issues across Bhubaneswar&apos;s 67 wards, attach photo evidence in Supabase Storage, and track resolution live.
            </p>
          </div>

          <div id="intelligence" className="rounded-2xl border border-slate-800 bg-[#0E1525] p-6 space-y-3">
            <Layers className="h-6 w-6 text-teal-400" />
            <h2 className="text-lg font-bold text-white">Explainable Civic Intelligence</h2>
            <p className="text-sm text-slate-400">
              Deterministic 7-factor priority scoring, geographic duplicate candidate matching, and live hotspot clustering.
            </p>
          </div>

          <div id="emergency" className="rounded-2xl border border-slate-800 bg-[#0E1525] p-6 space-y-3">
            <Radio className="h-6 w-6 text-red-400" />
            <h2 className="text-lg font-bold text-white">Operator-Controlled SOS</h2>
            <p className="text-sm text-slate-400">
              Human-in-the-loop emergency verification, multi-department acknowledgement tracking, and ranked responder dispatch.
            </p>
          </div>
        </div>
      </section>

      {/* Four Role Interfaces */}
      <section id="roles" className="mx-auto max-w-7xl px-4 py-14 space-y-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-white">Four Connected Operational Experiences</h2>
            <p className="text-sm text-slate-400">
              Switch roles anytime using the browser-isolated Demo Role Switcher.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ROLES.map((r) => {
            const Icon = r.icon;
            return (
              <Link
                key={r.to}
                to={r.to}
                className="group rounded-2xl border border-slate-800 bg-[#0E1525] p-5 transition-all hover:border-cyan-500/50 hover:-translate-y-0.5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className={`inline-flex rounded-xl border p-2.5 ${r.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-base font-bold text-white group-hover:text-cyan-300 transition-colors">
                    {r.title}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{r.desc}</p>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-400">
                  Enter Workspace <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#05080F] py-8">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 text-xs text-slate-400 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-teal-400" />
            <span>CivicLens • Bhubaneswar Pilot Demonstration Platform</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1 text-amber-300/90">
              <AlertOctagon className="h-3.5 w-3.5" />
              Simulated Auth, Mock DigiLocker &amp; Internal Demo Dispatch Only
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
