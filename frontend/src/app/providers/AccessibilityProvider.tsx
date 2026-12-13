import { createContext, useContext, useEffect, useState } from "react";

interface AccessibilityState {
  largeText: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  toggleLargeText: () => void;
  toggleHighContrast: () => void;
  toggleReducedMotion: () => void;
}

const AccessibilityContext = createContext<AccessibilityState | null>(null);

export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [largeText, setLargeText] = useState(() => localStorage.getItem("cp_a11y_large") === "true");
  const [highContrast, setHighContrast] = useState(() => localStorage.getItem("cp_a11y_contrast") === "true");
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      localStorage.getItem("cp_a11y_motion") === "true" ||
      Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches)
  );

  useEffect(() => {
    document.documentElement.classList.toggle("a11y-large-text", largeText);
    localStorage.setItem("cp_a11y_large", String(largeText));
  }, [largeText]);

  useEffect(() => {
    document.documentElement.classList.toggle("a11y-high-contrast", highContrast);
    localStorage.setItem("cp_a11y_contrast", String(highContrast));
  }, [highContrast]);

  useEffect(() => {
    document.documentElement.classList.toggle("a11y-reduced-motion", reducedMotion);
    localStorage.setItem("cp_a11y_motion", String(reducedMotion));
  }, [reducedMotion]);

  return (
    <AccessibilityContext.Provider
      value={{
        largeText,
        highContrast,
        reducedMotion,
        toggleLargeText: () => setLargeText((v) => !v),
        toggleHighContrast: () => setHighContrast((v) => !v),
        toggleReducedMotion: () => setReducedMotion((v) => !v),
      }}
    >
      {children}
    </AccessibilityContext.Provider>
  );
}

export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) throw new Error("useAccessibility must be used within AccessibilityProvider");
  return ctx;
}
