import { useQuery } from "@tanstack/react-query";
import {
  Activity, ArrowDownRight, ArrowRight, AudioLines, BadgeCheck, Building2,
  ChevronRight, CircleAlert, Clock3, FileImage, HeartPulse, Map, MapPin, MessageSquareText,
  Shield, ShieldAlert, Sparkles, Waves,
} from "lucide-react";
import { Link } from "react-router-dom";
import { civicApi } from "@/lib/api/client";
import { geminiApi } from "@/lib/ai/geminiClient";
import { CivicPulseLogo } from "@/components/shared/CivicPulseLogo";

const PATHWAYS = [
  { label: "Flooding & storms", icon: Waves, to: "/citizen/emergency" },
  { label: "Road safety", icon: Activity, to: "/citizen/emergency" },
  { label: "Medical help", icon: HeartPulse, to: "/citizen/emergency" },
  { label: "Roads & services", icon: Building2, to: "/citizen/report" },
];

const WORKSPACES = [
  { number: "01", name: "Citizen", detail: "Share what is happening. Follow each update.", link: "/citizen", label: "Open the public desk" },
  { number: "02", name: "Central operations", detail: "Review incoming reports and coordinate a human response.", link: "/operator", label: "Open command" },
  { number: "03", name: "Departments", detail: "Review assignments and coordinate municipal teams.", link: "/department", label: "Open department desk" },
  { number: "04", name: "Field teams", detail: "Track assigned work and share progress from the field.", link: "/worker", label: "Open field desk" },
];

function getWardRings(geoJson: Awaited<ReturnType<typeof civicApi.getWardsGeoJson>> | undefined) {
  const rings: Array<Array<[number, number]>> = [];

  const collectRings = (value: unknown): void => {
    if (!Array.isArray(value)) return;
    const firstPoint = value[0];
    if (value.length > 3 && Array.isArray(firstPoint) && typeof firstPoint[0] === "number") {
      rings.push(value as Array<[number, number]>);
      return;
    }
    value.forEach(collectRings);
  };

  const collectGeometry = (geometry: NonNullable<Awaited<ReturnType<typeof civicApi.getWardsGeoJson>>["features"][number]["geometry"]>) => {
    if ("geometries" in geometry) {
      geometry.geometries.forEach(collectGeometry);
    } else {
      collectRings(geometry.coordinates);
    }
  };

  (geoJson?.features || []).forEach((feature) => {
    if (feature.geometry) collectGeometry(feature.geometry);
  });
  if (!rings.length) return [];

  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  rings.forEach((ring) => ring.forEach(([longitude, latitude]) => {
    west = Math.min(west, longitude);
    east = Math.max(east, longitude);
    south = Math.min(south, latitude);
    north = Math.max(north, latitude);
  }));
  const scale = Math.min(184 / (east - west || 1), 118 / (north - south || 1));
  const offsetX = (220 - (east - west) * scale) / 2;
  const offsetY = (150 - (north - south) * scale) / 2;

  return rings.map((ring, index) => {
    const points = ring.map(([longitude, latitude]) => [
      (longitude - west) * scale + offsetX,
      150 - ((latitude - south) * scale + offsetY),
    ]);
    return {
      key: `ward-boundary-${index}`,
      fill: index % 2 === 0 ? "#e5ead8" : "#edf0e3",
      path: `${points.map(([x, y], pointIndex) => `${pointIndex ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`).join("")}Z`,
    };
  });
}

export function LandingPage() {
  const { data: health } = useQuery({ queryKey: ["health"], queryFn: civicApi.getHealth, staleTime: 30_000 });
  const { data: gemini } = useQuery({ queryKey: ["gemini-health"], queryFn: geminiApi.checkHealth, staleTime: 60_000, retry: false });
  const { data: wardGeoJson, isError: wardGeoError } = useQuery({ queryKey: ["ward-geojson"], queryFn: civicApi.getWardsGeoJson, staleTime: 300_000, retry: false });
  const wardPaths = getWardRings(wardGeoJson);

  return (
    <div className="cp-landing">
      <div className="cp-edition"><span className="cp-edition-dot" /> BHUBANESWAR, ODISHA <span className="cp-edition-divider">/</span> A CIVIC RESPONSE DESK <span className="cp-edition-right"><Shield size={13} /> An advisory civic pilot</span></div>

      <header className="cp-header">
        <Link to="/" className="cp-brand" aria-label="Civic Pulse home">
          <span className="cp-brand-mark !bg-transparent !shadow-none"><CivicPulseLogo className="h-10 w-10" /></span>
          <span className="cp-brand-words">civic<span>pulse</span><small>BHUBANESWAR • ODISHA</small></span>
        </Link>
        <nav aria-label="Main navigation" className="cp-main-nav"><a href="#how-it-works">How it works</a><a href="#what-we-cover">What we cover</a><a href="#the-desks">Explore the platform</a></nav>
        <Link className="cp-header-action" to="/citizen/report">Make a civic report <ArrowRight size={15} /></Link>
      </header>

      <main>
        <section className="cp-hero">
          <div className="cp-hero-copy">
            <div className="cp-kicker"><span /> WHEN SOMETHING HAPPENS, START HERE</div>
            <h1>Turn what’s<br />happening into<br /><em>what happens next.</em></h1>
            <p className="cp-hero-description">A blocked road. Rising floodwater. Someone who needs help. Tell Civic Pulse in your own words. We’ll help shape the details so the right people can review them.</p>
            <div className="cp-hero-actions">
              <Link to="/citizen/emergency" className="cp-button cp-button-primary"><CircleAlert size={17} /> Report an emergency <ArrowRight size={16} /></Link>
              <Link to="/citizen/report" className="cp-button cp-button-secondary">Report a civic issue <ArrowDownRight size={17} /></Link>
            </div>
            <div className="cp-trust-line"><span className="cp-trust-icon"><Shield size={14} /></span><span><strong>A human reviews every emergency report.</strong><small>AI can organize information. It cannot verify, dispatch or call emergency services.</small></span></div>
          </div>

          <div className="cp-casefile" aria-label="Illustrative example of an organized flood report">
            <div className="cp-casefile-top"><div><span className="cp-casefile-label"><span /> A REPORT, MADE CLEARER</span><span className="cp-sample-pill">ILLUSTRATIVE EXAMPLE</span></div><span className="cp-casefile-ref">FIELD NOTE  /  001</span></div>
            <div className="cp-original-note"><span className="cp-note-label">THE ORIGINAL MESSAGE</span><p>“Water’s coming up by the school. The road is blocked and children are still inside.”</p><span className="cp-note-source"><MessageSquareText size={13} /> Shared in plain language</span></div>
            <div className="cp-translation-line"><span /><span className="cp-ai-seal"><Sparkles size={13} /> INFORMATION, ORGANIZED</span><span /></div>
            <div className="cp-situation">
              <div className="cp-situation-heading"><div><span className="cp-note-label">POTENTIAL SAFETY CONCERN</span><h2>School access · rising water</h2></div><span className="cp-severity"><span /> URGENT · REVIEW NEEDED</span></div>
              <div className="cp-situation-detail"><MapPin size={15} /><span><strong>Location</strong><small>School and blocked road · exact location not yet confirmed</small></span><ChevronRight size={15} /></div>
              <div className="cp-situation-detail"><Waves size={15} /><span><strong>Risk to check</strong><small>Rising water and children potentially needing assistance</small></span><ChevronRight size={15} /></div>
              <div className="cp-situation-detail"><Clock3 size={15} /><span><strong>Next step</strong><small>Confirm location and alert the responsible human operator</small></span><ChevronRight size={15} /></div>
            </div>
            <div className="cp-atlas-strip">
              <div className="cp-atlas-map-frame">
                <svg viewBox="0 0 220 150" role="img" aria-label="Municipal ward boundaries of Bhubaneswar" focusable="false">
                  {wardPaths.map((ward) => <path key={ward.key} d={ward.path} fill={ward.fill} stroke="#7f9478" strokeWidth=".65" vectorEffect="non-scaling-stroke" />)}
                </svg>
                {!wardPaths.length ? <span className="cp-atlas-loading">{wardGeoError ? "Ward boundary layer unavailable" : "Loading municipal boundaries…"}</span> : null}
              </div>
              <div className="cp-atlas-caption"><span className="cp-note-label">THE CITY, IN CONTEXT</span><strong>Bhubaneswar</strong><span><Map size={12} /> {wardGeoJson ? `${wardGeoJson.features.length} municipal ward boundaries` : wardGeoError ? "Boundary layer unavailable" : "Ward boundaries loading…"}</span><span className="cp-atlas-note">Boundary reference · no live responder tracking</span></div>
            </div>
            <div className="cp-casefile-foot"><span><Sparkles size={14} /> Gemini-assisted structuring</span><span><Shield size={13} /> Review before acting</span></div>
            <div className="cp-casefile-index">01 <span>—</span> 04</div>
          </div>
          <div className="cp-hero-caption"><span /> A clearer starting point for your community.</div>
        </section>

        <section className="cp-route-strip" aria-label="Choose a report type"><span className="cp-route-heading">WHAT NEEDS ATTENTION?</span>{PATHWAYS.map(({ label, icon: Icon, to }) => <Link key={label} to={to}><Icon size={16} /> {label}<ArrowRight className="cp-route-arrow" size={14} /></Link>)}</section>

        <section id="how-it-works" className="cp-how">
          <div className="cp-section-aside"><span className="cp-section-number">01 / THE APPROACH</span><p>From a voice note<br />to a clearer next step.</p><span className="cp-section-caption">Built for real reports, as they arrive.</span></div>
          <div className="cp-steps">
            <article className="cp-step"><span className="cp-step-mark"><MessageSquareText size={19} /></span><span className="cp-step-index">FIRST, SAY IT YOUR WAY</span><h3>Share the situation</h3><p>Start with what you know: your message, the place, and a photo if one helps.</p><div className="cp-input-types"><span><MessageSquareText size={13} /> TEXT</span><span><FileImage size={13} /> PHOTO</span><span><AudioLines size={13} /> VOICE, PLANNED</span></div></article>
            <article className="cp-step"><span className="cp-step-mark cp-step-mark-ai"><Sparkles size={19} /></span><span className="cp-step-index">THEN, ORGANIZE THE DETAILS</span><h3>Make it easier to act on</h3><p>Gemini can turn a written description into a structured civic report for someone to check.</p><div className="cp-input-types"><span><Sparkles size={13} /> GEMINI ASSISTED</span><span><Shield size={13} /> HUMAN REVIEW</span></div></article>
            <article className="cp-step"><span className="cp-step-mark cp-step-mark-next"><ArrowRight size={19} /></span><span className="cp-step-index">FINALLY, GET IT TO THE RIGHT DESK</span><h3>Keep the next step visible</h3><p>Reports enter an operator review queue, with updates available through the role-based workspaces.</p><Link className="cp-text-link" to="/operator">See the operations desk <ArrowRight size={15} /></Link></article>
          </div>
        </section>

        <section id="what-we-cover" className="cp-categories"><div className="cp-category-intro"><div><span className="cp-section-number">02 / BUILT FOR THE MOMENT</span><h2>One city.<br /><em>Many things to solve.</em></h2></div><p>Different situations need different eyes. Start with a category; the civic report flow will guide you from there.</p></div><div className="cp-category-grid">{PATHWAYS.map(({ label, icon: Icon, to }, index) => <Link key={label} to={to} className="cp-category-card"><span className="cp-category-icon"><Icon size={19} /></span><span className="cp-category-number">0{index + 1}</span><strong>{label}</strong><span className="cp-category-cta">Choose this report <ArrowRight size={14} /></span></Link>)}</div><div className="cp-boundary-note"><BadgeCheck size={16} /><span>For an immediate threat to life, contact the appropriate official emergency service directly. This demonstration does not call or dispatch real responders.</span></div></section>

        <section id="the-desks" className="cp-desks"><div className="cp-desks-heading"><div><span className="cp-section-number">03 / THE PEOPLE BEHIND THE RESPONSE</span><h2>Four desks.<br /><em>One shared picture.</em></h2></div><p>Walk through the same incident from the perspective of the people who report it, review it, assign it and follow up.</p></div><div className="cp-desk-grid">{WORKSPACES.map((workspace) => <Link to={workspace.link} className="cp-desk-card" key={workspace.number}><span className="cp-desk-num">{workspace.number} <span>—</span> CIVIC PULSE</span><span className="cp-desk-name">{workspace.name}</span><span className="cp-desk-detail">{workspace.detail}</span><span className="cp-desk-open">{workspace.label} <ArrowRight size={14} /></span></Link>)}</div></section>

        <section className="cp-footer-cta"><div><span className="cp-kicker cp-kicker-light"><span /> YOUR CITY, MORE CLEARLY CONNECTED</span><h2>Start with what<br />you know.</h2><p>A few real details can give someone the context they need to respond.</p></div><div className="cp-footer-actions"><Link to="/citizen/emergency" className="cp-button cp-button-light"><CircleAlert size={16} /> Report an emergency <ArrowRight size={16} /></Link><Link to="/citizen/report" className="cp-footer-secondary">Or report a civic issue <ArrowRight size={15} /></Link><span className="cp-footer-ai"><span className="cp-config-dot" /> Gemini {gemini?.configured ? "advisory available" : "advisory status unknown"}<span> · </span> {health?.status === "ok" ? "civic database connected" : "database connection not confirmed"}</span></div></section>
      </main>

      <footer className="cp-footer"><Link to="/" className="cp-footer-brand"><span className="cp-brand-mark !bg-transparent !shadow-none"><CivicPulseLogo className="h-7 w-7" /></span> civic<span>pulse</span></Link><span>BHUBANESWAR, ODISHA <span className="cp-footer-dot">·</span> AN OPERATIONAL DEMONSTRATION</span><Link to="/operator" className="cp-footer-operator">OPERATOR WORKSPACE <ArrowRight size={13} /></Link></footer>
      <div className="cp-prototype-disclaimer"><ShieldAlert size={13} /> Demonstration environment. Authentication, responder locations and dispatch are simulated. Gemini suggestions are advisory and require human verification.</div>
    </div>
  );
}
