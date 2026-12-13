import {
  Activity,
  ArrowRight,
  Building2,
  CheckCircle2,
  HardHat,
  Layers,
  MapPin,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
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
    badge: "Public Service",
    color: "text-civic-emerald bg-soft-green border-emerald-200",
    desc: "Conversational Gemini AI reporting, map/GPS pinning, photo evidence, and live status tracking.",
  },
  {
    title: "Operator Command Center",
    to: "/operator",
    icon: Activity,
    badge: "Citywide Triage",
    color: "text-gov-blue bg-blue-50 border-blue-200",
    desc: "7-factor explainable priority queue, 67-ward GeoJSON map, duplicate detection, and official SOS control.",
  },
  {
    title: "Department Head Portal",
    to: "/department",
    icon: Building2,
    badge: "Workforce Ops",
    color: "text-gov-blue-deep bg-indigo-50 border-indigo-200",
    desc: "Department queue oversight, emergency acknowledgements, and ranked crew allocation.",
  },
  {
    title: "Field Worker Portal",
    to: "/worker",
    icon: HardHat,
    badge: "Mobile Field",
    color: "text-civic-emerald-deep bg-emerald-50 border-emerald-200",
    desc: "Large-touch mobile task execution, progress updates, and completion photo proof.",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-primary-text">
      {/* Demo Notice */}
      <div className="border-b border-border bg-blue-50/90 px-4 py-2 text-center text-xs text-secondary-text">
        <span className="inline-flex items-center gap-1 rounded bg-amber-600 px-2 py-0.5 font-semibold text-white mr-2">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          DEMO MODE
        </span>
        Civic Pulse Bhubaneswar Pilot • Powered by Supabase PostgreSQL, Storage, Realtime &amp; Gemini AI
      </div>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-gov-blue to-civic-emerald text-white font-bold shadow-sm">
              CP
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-primary-text">Civic Pulse</span>
              <span className="ml-2 hidden text-xs text-muted-text sm:inline">
                Cleaner Cities, Brighter Tomorrow.
              </span>
            </div>
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-secondary-text">
            <a href="#top" className="hover:text-gov-blue transition-colors">Home</a>
            <a href="#features" className="hover:text-gov-blue transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-gov-blue transition-colors">How it Works</a>
            <a href="#impact" className="hover:text-gov-blue transition-colors">Impact</a>
            <a href="#about" className="hover:text-gov-blue transition-colors">About</a>
          </nav>

          <div className="flex items-center gap-2">
            <Link to="/operator">
              <Button size="sm" variant="outline">Login</Button>
            </Link>
            <Link to="/citizen">
              <Button size="sm" variant="emerald">
                Get Started
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="top" className="mx-auto max-w-7xl px-4 py-12 lg:py-16">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-soft-green px-3 py-1 text-xs font-semibold text-civic-emerald-deep">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              AI-Powered Civic Intelligence • Bhubaneswar Pilot
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-primary-text sm:text-5xl lg:text-6xl leading-[1.1]">
              See a Problem.
              <br />
              <span className="text-civic-emerald">Make a Difference.</span>
            </h1>
            <p className="text-base sm:text-lg text-secondary-text leading-relaxed max-w-xl">
              Civic Pulse connects citizens, authorities and field workers through AI to identify,
              prioritize and resolve civic issues — faster, smarter, together.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/citizen/report">
                <Button size="lg" variant="emerald">
                  Report an Issue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/operator">
                <Button size="lg" variant="primary">
                  Explore Platform
                </Button>
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs text-muted-text">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-civic-emerald" />
                67 Bhubaneswar Wards
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-civic-emerald" />
                Gemini Conversational Triage
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-civic-emerald" />
                Operator-Controlled SOS
              </span>
            </div>
          </div>

          <div className="lg:col-span-6 h-[340px] sm:h-[420px]">
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center rounded-2xl border border-border bg-soft-green text-xs text-secondary-text">
                  Loading Bhubaneswar Smart City View...
                </div>
              }
            >
              <LazyCity3D />
            </Suspense>
          </div>
        </div>
      </section>

      {/* Features Overview */}
      <section id="features" className="border-y border-border bg-soft-green/70 py-14">
        <div className="mx-auto max-w-7xl px-4 space-y-8">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl font-bold text-primary-text">Built for Real Municipal Operations</h2>
            <p className="text-sm text-secondary-text">
              Every issue, evidence photo, assignment, and SOS broadcast is backed by Supabase PostgreSQL, Storage, and Realtime.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-xl border border-border bg-surface p-6 shadow-sm space-y-2.5">
              <MapPin className="h-6 w-6 text-civic-emerald" />
              <h3 className="text-base font-bold">Guided Citizen Reporting</h3>
              <p className="text-sm text-secondary-text">
                Describe an issue naturally with Gemini AI extraction, pin GPS coordinates, attach photo evidence, or report anonymously.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-6 shadow-sm space-y-2.5">
              <Layers className="h-6 w-6 text-gov-blue" />
              <h3 className="text-base font-bold">7-Factor Priority &amp; Hotspots</h3>
              <p className="text-sm text-secondary-text">
                Explainable deterministic priority scoring, duplicate candidate detection, and 67-ward spatial clustering.
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-6 shadow-sm space-y-2.5">
              <Radio className="h-6 w-6 text-danger" />
              <h3 className="text-base font-bold">Human-Verified SOS Command</h3>
              <p className="text-sm text-secondary-text">
                Only Central Operators can activate or end official SOS broadcasts, coordinating multi-department acknowledgements and dispatches.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* How it Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-14 space-y-8">
        <h2 className="text-2xl font-bold text-primary-text">How Civic Reporting Works</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { step: "01", title: "Citizen Reports", desc: "Describe naturally or pin on the map, attach evidence, and receive a tracking reference." },
            { step: "02", title: "AI & Operator Triage", desc: "7-factor priority & Gemini summary assist Operators to verify and dispatch departments." },
            { step: "03", title: "Department Allocates", desc: "Department Heads assign qualified, available field crews ranked by distance and skills." },
            { step: "04", title: "Field Resolution", desc: "Workers acknowledge, update live progress, and upload completion photo proof." },
          ].map((item) => (
            <div key={item.step} className="rounded-xl border border-border bg-surface p-5 space-y-2">
              <span className="font-mono text-xs font-bold text-gov-blue">STEP {item.step}</span>
              <h3 className="text-base font-bold">{item.title}</h3>
              <p className="text-xs text-secondary-text leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Role-Based Portals */}
      <section id="impact" className="border-t border-border bg-muted/60 py-14">
        <div className="mx-auto max-w-7xl px-4 space-y-8">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="text-2xl font-bold text-primary-text">Explore Role Workspaces</h2>
              <p className="text-sm text-secondary-text">
                Each browser session gets an isolated demo context so visitors can test all four roles safely.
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
                  className="group rounded-xl border border-border bg-surface p-5 shadow-sm transition-all hover:border-gov-blue hover:shadow-md flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className={`inline-flex rounded-lg border p-2 ${r.color}`}>
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-[11px] font-semibold text-muted-text">{r.badge}</span>
                    </div>
                    <h3 className="text-base font-bold group-hover:text-gov-blue transition-colors">
                      {r.title}
                    </h3>
                    <p className="text-xs text-secondary-text leading-relaxed">{r.desc}</p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-gov-blue">
                    Open Portal <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Final CTA & Footer */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-12">
        <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-blue-50 via-white to-soft-green p-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-primary-text">Ready to test Civic Pulse?</h2>
            <p className="text-sm text-secondary-text">
              Cleaner Cities, Brighter Tomorrow. Report an issue or inspect the live Bhubaneswar command center.
            </p>
          </div>
          <div className="flex gap-3">
            <Link to="/citizen/report">
              <Button variant="emerald">Report an Issue</Button>
            </Link>
            <Link to="/operator">
              <Button variant="primary">Operator Console</Button>
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-border bg-surface py-6">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 text-xs text-muted-text sm:flex-row sm:items-center sm:justify-between">
          <span className="inline-flex items-center gap-1.5 font-medium text-secondary-text">
            <ShieldCheck className="h-4 w-4 text-civic-emerald" />
            Civic Pulse / CivicLens — Bhubaneswar Pilot
          </span>
          <span>
            DEMO MODE: Simulated auth, mock DigiLocker, and synthetic station coordinates (no real emergency dispatch).
          </span>
        </div>
      </footer>
    </div>
  );
}
