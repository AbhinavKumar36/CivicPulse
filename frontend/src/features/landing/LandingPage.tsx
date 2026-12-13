import { useQuery } from "@tanstack/react-query";
import {
  Activity, ArrowDownRight, ArrowRight, AudioLines, BadgeCheck, Building2,
  ChevronRight, CircleAlert, Clock3, FileImage, HeartPulse, Map, MapPin, MessageSquareText,
  Shield, ShieldAlert, Sparkles, Waves,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/app/providers/LanguageProvider";
import { civicApi } from "@/lib/api/client";
import { geminiApi } from "@/lib/ai/geminiClient";
import { CivicPulseLogo, CivicPulseWordmark } from "@/components/shared/CivicPulseLogo";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";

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
  const { lang, t } = useLanguage();
  const { data: health } = useQuery({ queryKey: ["health"], queryFn: civicApi.getHealth, staleTime: 30_000 });
  const { data: gemini } = useQuery({ queryKey: ["gemini-health"], queryFn: geminiApi.checkHealth, staleTime: 60_000, retry: false });
  const { data: wardGeoJson, isError: wardGeoError } = useQuery({ queryKey: ["ward-geojson"], queryFn: civicApi.getWardsGeoJson, staleTime: 300_000, retry: false });
  const wardPaths = getWardRings(wardGeoJson);
  const pathways = lang === "hi"
    ? [
        { label: "बाढ़ और तूफ़ान", icon: Waves, to: "/citizen/emergency" },
        { label: "सड़क सुरक्षा", icon: Activity, to: "/citizen/emergency" },
        { label: "चिकित्सा सहायता", icon: HeartPulse, to: "/citizen/emergency" },
        { label: "सड़कें और नागरिक सेवाएं", icon: Building2, to: "/citizen/report" },
      ]
    : PATHWAYS;
  const workspaces = lang === "hi"
    ? [
        { number: "01", name: "नागरिक", detail: "समस्या साझा करें और हर अपडेट देखें।", link: "/citizen", label: "पब्लिक डेस्क खोलें" },
        { number: "02", name: "केंद्रीय संचालन", detail: "आने वाली रिपोर्ट की समीक्षा करें और कार्रवाई समन्वित करें।", link: "/operator", label: "कमांड खोलें" },
        { number: "03", name: "विभाग प्रमुख", detail: "सौंपे गए कार्यों और नगर टीमों का प्रबंधन करें।", link: "/department", label: "विभाग डेस्क खोलें" },
        { number: "04", name: "फ़ील्ड टीम", detail: "सौंपे गए कार्य देखें और साइट से प्रगति साझा करें।", link: "/worker", label: "फ़ील्ड डेस्क खोलें" },
      ]
    : WORKSPACES;

  return (
    <div className="cp-landing">
      <div className="cp-edition"><span className="cp-edition-dot" /> {t("landing.editionLeft")} <span className="cp-edition-divider">/</span> {t("landing.editionSub")} <span className="cp-edition-right"><Shield size={13} /> {t("landing.editionRight")}</span></div>

      <header className="cp-header">
        <Link to="/" className="cp-brand" aria-label="Civic Pulse home">
          <CivicPulseLogo className="h-10 w-10" />
          <CivicPulseWordmark className="h-10 w-auto mix-blend-multiply" />
        </Link>
        <nav aria-label="Main navigation" className="cp-main-nav"><a href="#how-it-works">{t("landing.nav.how")}</a><a href="#what-we-cover">{t("landing.nav.cover")}</a><a href="#the-desks">{t("landing.nav.explore")}</a></nav>
        <div className="flex items-center gap-3">
          <LanguageSwitcher variant="light" />
          <Link className="cp-header-action" to="/citizen/report">{t("landing.headerCta")} <ArrowRight size={15} /></Link>
        </div>
      </header>

      <main>
        <section className="cp-hero">
          <div className="cp-hero-copy">
            <div className="cp-kicker"><span /> {t("landing.kicker")}</div>
            <h1>{t("landing.heroTitle1")}<br /><em>{t("landing.heroTitleEm")}</em></h1>
            <p className="cp-hero-description">{t("landing.heroDesc")}</p>
            <div className="cp-hero-actions">
              <Link to="/citizen/emergency" className="cp-button cp-button-primary"><CircleAlert size={17} /> {t("landing.ctaEmergency")} <ArrowRight size={16} /></Link>
              <Link to="/citizen/report" className="cp-button cp-button-secondary">{t("landing.ctaCivic")} <ArrowDownRight size={17} /></Link>
            </div>
            <div className="cp-trust-line"><span className="cp-trust-icon"><Shield size={14} /></span><span><strong>{t("landing.trustTitle")}</strong><small>{t("landing.trustDesc")}</small></span></div>
          </div>

          <div className="cp-casefile" aria-label="Illustrative example of an organized flood report">
            <div className="cp-casefile-top"><div><span className="cp-casefile-label"><span /> {t("landing.caseLabel")}</span><span className="cp-sample-pill">{t("landing.casePill")}</span></div><span className="cp-casefile-ref">FIELD NOTE  /  001</span></div>
            <div className="cp-original-note"><span className="cp-note-label">{t("landing.caseMsgLabel")}</span><p>{t("landing.caseMsgQuote")}</p><span className="cp-note-source"><MessageSquareText size={13} /> {t("landing.caseMsgSource")}</span></div>
            <div className="cp-translation-line"><span /><span className="cp-ai-seal"><Sparkles size={13} /> {t("landing.caseOrganized")}</span><span /></div>
            <div className="cp-situation">
              <div className="cp-situation-heading"><div><span className="cp-note-label">{t("landing.caseCategory")}</span><h2>{t("landing.caseTitle")}</h2></div><span className="cp-severity"><span /> {t("landing.caseSeverity")}</span></div>
              <div className="cp-situation-detail"><MapPin size={15} /><span><strong>{t("landing.caseLocTitle")}</strong><small>{t("landing.caseLocDesc")}</small></span><ChevronRight size={15} /></div>
              <div className="cp-situation-detail"><Waves size={15} /><span><strong>{t("landing.caseRiskTitle")}</strong><small>{t("landing.caseRiskDesc")}</small></span><ChevronRight size={15} /></div>
              <div className="cp-situation-detail"><Clock3 size={15} /><span><strong>{t("landing.caseNextTitle")}</strong><small>{t("landing.caseNextDesc")}</small></span><ChevronRight size={15} /></div>
            </div>
            <div className="cp-atlas-strip">
              <div className="cp-atlas-map-frame">
                <svg viewBox="0 0 220 150" role="img" aria-label="Municipal ward boundaries of Bhubaneswar" focusable="false">
                  {wardPaths.map((ward) => <path key={ward.key} d={ward.path} fill={ward.fill} stroke="#7f9478" strokeWidth=".65" vectorEffect="non-scaling-stroke" />)}
                </svg>
                {!wardPaths.length ? <span className="cp-atlas-loading">{wardGeoError ? "Ward boundary layer unavailable" : "Loading municipal boundaries…"}</span> : null}
              </div>
              <div className="cp-atlas-caption"><span className="cp-note-label">{t("landing.atlasEyebrow")}</span><strong>{t("landing.atlasCity")}</strong><span><Map size={12} /> {wardGeoJson ? `${wardGeoJson.features.length} ${lang === "hi" ? "नगर निगम वार्ड" : "municipal ward boundaries"}` : wardGeoError ? "Boundary layer unavailable" : "Ward boundaries loading…"}</span><span className="cp-atlas-note">{t("landing.atlasNote")}</span></div>
            </div>
            <div className="cp-casefile-foot"><span><Sparkles size={14} /> {t("landing.caseFoot1")}</span><span><Shield size={13} /> {t("landing.caseFoot2")}</span></div>
            <div className="cp-casefile-index">01 <span>—</span> 04</div>
          </div>
          <div className="cp-hero-caption"><span /> {t("landing.heroCaption")}</div>
        </section>

        <section className="cp-route-strip" aria-label="Choose a report type"><span className="cp-route-heading">{t("landing.routeHeading")}</span>{pathways.map(({ label, icon: Icon, to }) => <Link key={label} to={to}><Icon size={16} /> {label}<ArrowRight className="cp-route-arrow" size={14} /></Link>)}</section>

        <section id="how-it-works" className="cp-how">
          <div className="cp-section-aside"><span className="cp-section-number">{t("landing.howNumber")}</span><p>{t("landing.howAside")}</p><span className="cp-section-caption">{t("landing.howCaption")}</span></div>
          <div className="cp-steps">
            <article className="cp-step"><span className="cp-step-mark"><MessageSquareText size={19} /></span><span className="cp-step-index">{t("landing.step1Index")}</span><h3>{t("landing.step1Title")}</h3><p>{t("landing.step1Desc")}</p><div className="cp-input-types"><span><MessageSquareText size={13} /> {t("report.modeText")}</span><span><FileImage size={13} /> {t("report.modeImage")}</span><span><AudioLines size={13} /> {t("report.modeVoice")}</span></div></article>
            <article className="cp-step"><span className="cp-step-mark cp-step-mark-ai"><Sparkles size={19} /></span><span className="cp-step-index">{t("landing.step2Index")}</span><h3>{t("landing.step2Title")}</h3><p>{t("landing.step2Desc")}</p><div className="cp-input-types"><span><Sparkles size={13} /> GEMINI AI</span><span><Shield size={13} /> {lang === "hi" ? "मानवीय समीक्षा" : "HUMAN REVIEW"}</span></div></article>
            <article className="cp-step"><span className="cp-step-mark cp-step-mark-next"><ArrowRight size={19} /></span><span className="cp-step-index">{t("landing.step3Index")}</span><h3>{t("landing.step3Title")}</h3><p>{t("landing.step3Desc")}</p><Link className="cp-text-link" to="/operator">{lang === "hi" ? "संचालन डेस्क देखें" : "See the operations desk"} <ArrowRight size={15} /></Link></article>
          </div>
        </section>

        <section id="what-we-cover" className="cp-categories"><div className="cp-category-intro"><div><span className="cp-section-number">{t("landing.coverNumber")}</span><h2>{t("landing.coverTitle")}</h2></div><p>{t("landing.coverDesc")}</p></div><div className="cp-category-grid">{pathways.map(({ label, icon: Icon, to }, index) => <Link key={label} to={to} className="cp-category-card"><span className="cp-category-icon"><Icon size={19} /></span><span className="cp-category-number">0{index + 1}</span><strong>{label}</strong><span className="cp-category-cta">{lang === "hi" ? "यह श्रेणी चुनें" : "Choose this report"} <ArrowRight size={14} /></span></Link>)}</div><div className="cp-boundary-note"><BadgeCheck size={16} /><span>{t("landing.footerDisclaimer")}</span></div></section>

        <section id="the-desks" className="cp-desks"><div className="cp-desks-heading"><div><span className="cp-section-number">{t("landing.desksNumber")}</span><h2>{t("landing.desksTitle")}</h2></div><p>{t("landing.desksDesc")}</p></div><div className="cp-desk-grid">{workspaces.map((workspace) => <Link to={workspace.link} className="cp-desk-card" key={workspace.number}><span className="cp-desk-num">{workspace.number} <span>—</span> CIVIC PULSE</span><span className="cp-desk-name">{workspace.name}</span><span className="cp-desk-detail">{workspace.detail}</span><span className="cp-desk-open">{workspace.label} <ArrowRight size={14} /></span></Link>)}</div></section>

        <section className="cp-footer-cta"><div><span className="cp-kicker cp-kicker-light"><span /> {t("landing.footerCtaKicker")}</span><h2>{t("landing.footerCtaTitle")}</h2><p>{t("landing.footerCtaDesc")}</p></div><div className="cp-footer-actions"><Link to="/citizen/emergency" className="cp-button cp-button-light"><CircleAlert size={16} /> {t("landing.ctaEmergency")} <ArrowRight size={16} /></Link><Link to="/citizen/report" className="cp-footer-secondary">{t("landing.ctaCivic")} <ArrowRight size={15} /></Link><span className="cp-footer-ai"><span className="cp-config-dot" /> Gemini {gemini?.configured ? (lang === "hi" ? "सहायता उपलब्ध" : "advisory available") : (lang === "hi" ? "जांच जारी" : "advisory status unknown")}<span> · </span> {health?.status === "ok" ? t("common.systemOnline") : t("common.connecting")}</span></div></section>
      </main>

      <footer className="cp-footer"><Link to="/" className="cp-footer-brand"><CivicPulseLogo className="h-7 w-7" /><CivicPulseWordmark className="h-7 w-auto mix-blend-multiply" /></Link><span>{t("landing.editionLeft")} <span className="cp-footer-dot">·</span> {t("landing.editionRight")}</span><Link to="/operator" className="cp-footer-operator">{lang === "hi" ? "ऑपरेटर कार्यक्षेत्र" : "OPERATOR WORKSPACE"} <ArrowRight size={13} /></Link></footer>
      <div className="cp-prototype-disclaimer"><ShieldAlert size={13} /> {t("landing.footerDisclaimer")}</div>
    </div>
  );
}
