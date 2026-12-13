import { useQuery } from "@tanstack/react-query";
import { Eye, ShieldAlert, UserCheck } from "lucide-react";
import { useAccessibility } from "@/app/providers/AccessibilityProvider";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { civicApi } from "@/lib/api/client";

export function CitizenProfilePage() {
  const { data: context } = useQuery({
    queryKey: ["demo-context"],
    queryFn: civicApi.getCurrentContext,
  });

  const {
    largeText,
    highContrast,
    reducedMotion,
    toggleLargeText,
    toggleHighContrast,
    toggleReducedMotion,
  } = useAccessibility();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold text-primary-text">Profile &amp; Accessibility Settings</h2>
        <p className="text-sm text-secondary-text">
          Manage your demonstration identity and display accessibility preferences.
        </p>
      </div>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-bold flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-civic-emerald" />
            Active Demo Persona
          </h3>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-secondary-text">
          <p><strong>Display Name:</strong> {context?.active_persona?.display_name || "—"}</p>
          <p><strong>Role:</strong> {context?.active_persona?.role || "—"}</p>
          <p><strong>Ward:</strong> {context?.active_persona?.ward_name || "Bhubaneswar Pilot"}</p>
          <div className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 flex items-start gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              <strong>Mock DigiLocker KYC ({context?.kyc_adapter || "mock-digilocker-dev-only"}):</strong>{" "}
              This public demo uses browser-isolated synthetic personas and does not store real citizen identity documents.
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Eye className="h-4 w-4 text-gov-blue" />
            Accessibility Preferences (Saved Locally)
          </h3>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <label className="flex items-center justify-between rounded-lg border border-border p-3 cursor-pointer">
            <div>
              <p className="font-medium text-primary-text">Large Text Mode</p>
              <p className="text-xs text-muted-text">Increases base font size to 18px across all screens.</p>
            </div>
            <input type="checkbox" checked={largeText} onChange={toggleLargeText} className="h-4 w-4 accent-gov-blue" />
          </label>
          <label className="flex items-center justify-between rounded-lg border border-border p-3 cursor-pointer">
            <div>
              <p className="font-medium text-primary-text">High Contrast Borders</p>
              <p className="text-xs text-muted-text">Strengthens border contrast and secondary text legibility.</p>
            </div>
            <input type="checkbox" checked={highContrast} onChange={toggleHighContrast} className="h-4 w-4 accent-gov-blue" />
          </label>
          <label className="flex items-center justify-between rounded-lg border border-border p-3 cursor-pointer">
            <div>
              <p className="font-medium text-primary-text">Reduced Motion</p>
              <p className="text-xs text-muted-text">Disables 3D city rotation and UI transition animations.</p>
            </div>
            <input type="checkbox" checked={reducedMotion} onChange={toggleReducedMotion} className="h-4 w-4 accent-gov-blue" />
          </label>
        </CardContent>
      </Card>
    </div>
  );
}
