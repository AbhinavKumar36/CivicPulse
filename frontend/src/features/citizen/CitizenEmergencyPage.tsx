import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, LocateFixed, Send, ShieldAlert, Upload } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";
import { Input, Select, Textarea } from "@/components/ui/FormControls";
import { CivicMap } from "@/components/shared/CivicMap";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { fileToBase64, formatDateTime } from "@/lib/utils";

const emergencySchema = z.object({
  title: z.string().min(4, "Title must be at least 4 characters").max(160),
  category_id: z.string().min(1, "Please select an emergency category"),
  description: z.string().min(8, "Description must be at least 8 characters").max(2000),
  location_label: z.string().min(2, "Location is required"),
  ward_name: z.string().optional(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  is_anonymous: z.boolean().default(false),
});

type EmergencyFormValues = z.infer<typeof emergencySchema>;

export function CitizenEmergencyPage() {
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const { data: categories, isLoading: catsLoading } = useQuery({
    queryKey: ["emergency-categories"],
    queryFn: civicApi.getEmergencyCategories,
  });

  const {
    data: reports,
    isLoading: reportsLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["emergency-reports"],
    queryFn: civicApi.listEmergencyReports,
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<EmergencyFormValues>({
    resolver: zodResolver(emergencySchema),
    defaultValues: {
      latitude: 20.2905,
      longitude: 85.8452,
      location_label: "Sahid Nagar, Bhubaneswar",
      ward_name: "Ward 12 - Sahid Nagar",
      is_anonymous: false,
    },
  });

  const lat = watch("latitude");
  const lng = watch("longitude");

  const createMutation = useMutation({
    mutationFn: civicApi.submitEmergencyReport,
    onSuccess: (created) => {
      setSubmitSuccess(`Emergency report ${created.reference_code} submitted for Operator verification.`);
      setSelectedFile(null);
      reset();
      queryClient.invalidateQueries({ queryKey: ["emergency-reports"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
    onError: (err: Error) => setSubmitError(err.message),
  });

  const onSubmit = async (values: EmergencyFormValues) => {
    setSubmitError(null);
    setSubmitSuccess(null);
    let evidence;
    if (selectedFile) {
      evidence = {
        file_name: selectedFile.name,
        mime_type: selectedFile.type || "application/octet-stream",
        content_base64: await fileToBase64(selectedFile),
        caption: "Citizen emergency evidence",
        evidence_type: "citizen_report" as const,
      };
    }
    createMutation.mutate({
      title: values.title,
      description: values.description,
      category_id: values.category_id,
      latitude: values.latitude,
      longitude: values.longitude,
      location_label: values.location_label,
      ward_name: values.ward_name || "",
      is_anonymous: values.is_anonymous,
      evidence,
    });
  };

  if (catsLoading) return <LoadingState label="Loading emergency categories..." />;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 flex items-start gap-3">
        <ShieldAlert className="h-5 w-5 text-danger shrink-0 mt-0.5" />
        <div className="text-xs text-red-900 space-y-1">
          <p className="font-semibold">Bhubaneswar Pilot — Emergency Reporting (Simulated Dispatch Only)</p>
          <p>
            Submitting an emergency report alerts the Central Operator for verification. It does{" "}
            <strong>not</strong> automatically activate official SOS or contact real police, ambulance, or fire services.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <h2 className="text-lg font-bold flex items-center gap-2">
              <AlertOctagon className="h-5 w-5 text-danger" />
              Report Municipal Emergency
            </h2>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              {submitError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                  {submitError}
                </div>
              ) : null}
              {submitSuccess ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                  {submitSuccess}
                </div>
              ) : null}

              <div>
                <label className="mb-1 block text-xs font-semibold">Emergency Category *</label>
                <Select {...register("category_id")}>
                  <option value="">Select emergency category...</option>
                  {(categories || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (Default Severity: {c.default_severity.toUpperCase()})
                    </option>
                  ))}
                </Select>
                {errors.category_id ? (
                  <p className="mt-1 text-xs text-danger">{errors.category_id.message}</p>
                ) : null}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Incident Title *</label>
                <Input placeholder="e.g. Live transformer wire fallen on waterlogged street" {...register("title")} />
                {errors.title ? <p className="mt-1 text-xs text-danger">{errors.title.message}</p> : null}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">Situation Description *</label>
                <Textarea placeholder="Describe immediate hazards, people affected, and landmarks..." {...register("description")} />
                {errors.description ? <p className="mt-1 text-xs text-danger">{errors.description.message}</p> : null}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">Click Map to Pin Exact Location</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      navigator.geolocation?.getCurrentPosition((pos) => {
                        setValue("latitude", Number(pos.coords.latitude.toFixed(6)));
                        setValue("longitude", Number(pos.coords.longitude.toFixed(6)));
                      })
                    }
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    Use GPS
                  </Button>
                </div>
                <CivicMap
                  heightClass="h-[240px]"
                  selectedLocation={{ lat: Number(lat) || 20.2961, lng: Number(lng) || 85.8245 }}
                  onSelectLocation={(pickedLat, pickedLng) => {
                    setValue("latitude", pickedLat);
                    setValue("longitude", pickedLng);
                  }}
                />
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input placeholder="Location landmark" {...register("location_label")} />
                  <Input placeholder="Ward name" {...register("ward_name")} />
                  <Input type="number" step="any" {...register("latitude")} />
                  <Input type="number" step="any" {...register("longitude")} />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-slate-50 px-3 py-2.5 text-xs text-secondary-text">
                <Upload className="h-4 w-4 text-primary-accent" />
                <span>{selectedFile ? selectedFile.name : "Attach photo evidence (optional)"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>

              <label className="flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" className="h-4 w-4 rounded" {...register("is_anonymous")} />
                Submit anonymously
              </label>

              <Button type="submit" variant="danger" disabled={createMutation.isPending}>
                <Send className="h-4 w-4" />
                {createMutation.isPending ? "Submitting..." : "Submit Emergency Report"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="lg:col-span-5 space-y-3">
          <h3 className="text-sm font-bold">Emergency Report Status</h3>
          {reportsLoading ? (
            <LoadingState />
          ) : isError ? (
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          ) : !reports?.length ? (
            <EmptyState
              title="No emergency reports"
              description="Submitted emergency reports and their operator verification status appear here."
            />
          ) : (
            <div className="space-y-2.5">
              {reports.map((r) => (
                <Card key={r.id}>
                  <CardContent className="p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-danger">{r.reference_code}</span>
                      <StatusBadge status={r.status} />
                    </div>
                    <p className="text-sm font-semibold">{r.title}</p>
                    <p className="text-xs text-secondary-text">
                      {r.category_name} • {r.location_label}
                    </p>
                    <p className="text-[11px] text-secondary-text">
                      Submitted {formatDateTime(r.created_at)}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
