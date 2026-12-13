import { Languages } from "lucide-react";
import { useLanguage } from "@/app/providers/LanguageProvider";
import { cn } from "@/lib/utils";

export function LanguageSwitcher({ variant = "dark" }: { variant?: "dark" | "light" }) {
  const { lang, setLang } = useLanguage();
  const isDark = variant === "dark";

  return (
    <div
      role="group"
      aria-label="Language selector"
      className={cn(
        "inline-flex items-center rounded-md border p-0.5 text-xs font-semibold",
        isDark
          ? "border-white/25 bg-white/10 text-white"
          : "border-slate-300 bg-white text-slate-800 shadow-sm"
      )}
    >
      <Languages
        className={cn("mx-1.5 h-3.5 w-3.5", isDark ? "text-amber-200" : "text-emerald-700")}
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={() => setLang("en")}
        className={cn(
          "rounded px-2 py-0.5 transition-colors",
          lang === "en"
            ? isDark
              ? "bg-white text-slate-900"
              : "bg-emerald-700 text-white"
            : isDark
              ? "text-slate-200 hover:text-white"
              : "text-slate-600 hover:text-slate-900"
        )}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLang("hi")}
        className={cn(
          "rounded px-2 py-0.5 transition-colors",
          lang === "hi"
            ? isDark
              ? "bg-white text-slate-900"
              : "bg-emerald-700 text-white"
            : isDark
              ? "text-slate-200 hover:text-white"
              : "text-slate-600 hover:text-slate-900"
        )}
      >
        हिंदी
      </button>
    </div>
  );
}
