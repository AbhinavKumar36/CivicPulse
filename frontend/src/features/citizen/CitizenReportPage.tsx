import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LocateFixed, Send, Upload } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/FormControls";
import { CivicMap } from "@/components/shared/CivicMap";
import { ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { fileToBase64 } from "@/lib/utils";

const BHUBANESWAR_SPOTS = [
  { label: "Sahid Nagar Square (Ward 12)", lat: 20.2905, lng: 85.8452, ward: "Ward 12 - Sahid Nagar" },
  { label: "Master Canteen / Station Square", lat: 20.2683, lng: 85.8436, ward: "Ward 40 - Kharavela Nagar" },
  { label: "KIIT Square, Patia", lat: 20.3533, lng: 85.8195, ward: "Ward 3 - Patia" },
  { label: "Khandagiri Crossing", lat: 20.2569, lng: 85.7792, ward: "Ward 49 - Khandagiri" },
];

const reportSchema = z.object({
  title: z.string().min(4, "Title must be at least 4 characters").max(160),
  category_id: z.string().min(1, "Please select a category"),
  description: z.string().min(8, "Description must be at least 8 characters").max(2000),
  location_label: z.string().min(2, "Location description is required"),
  ward_name: z.string().optional(),
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
  is_anonymous: z.boolean().default(false),
});

type ReportFormValues = z.infer<typeof reportSchema>;

export function CitizenReportPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    data: categories,
    isLoading: catsLoading,
    isError: catsError,
    error: catsErrObj,
  } = useQuery({
    queryKey: ["categories"],
    queryFn: civicApi.getCategories,
  });

  const { data: existingIssues } = useQuery({
    queryKey: ["issues", "citizen-map"],
    queryFn: () => civicApi.listIssues(),
  });

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: {
      latitude: 20.2905,
      longitude: 85.8452,
      location_label: "Sahid Nagar Square, Bhubaneswar",
      ward_name: "Ward 12 - Sahid Nagar",
      is_anonymous: false,
    },
  });

  const lat = watch("latitude");
  const lng = watch("longitude");

  const createMutation = useMutation({
    mutationFn: civicApi.createIssue,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      navigate("/citizen/reports");
    },
    onError: (err: Error) => setSubmitError(err.message),
  });

  const onSubmit = async (values: ReportFormValues) => {
    setSubmitError(null);
    let evidencePayload;
    if (selectedFile) {
      const base64 = await fileToBase64(selectedFile);
      evidencePayload = {
        file_name: selectedFile.name,
        mime_type: selectedFile.type || "application/octet-stream",
        content_base64: base64,
        caption: "Citizen submitted evidence",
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
      evidence: evidencePayload,
    });
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setValue("latitude", Number(pos.coords.latitude.toFixed(6)));
      setValue("longitude", Number(pos.coords.longitude.toFixed(6)));
    });
  };

  if (catsLoading) return <LoadingState label="Loading civic categories..." />;
  if (catsError) return <ErrorState message={(catsErrObj as Error).message} />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-xl font-bold">Submit Civic Issue</h2>
        <p className="text-sm text-secondary-text">
          Reports are persisted directly to SQLite and routed to Central Operators for triage.
        </p>
      </div>

      <Card>
        <CardHeader>
          <p className="text-xs text-secondary-text">
            Mock DigiLocker KYC status: Demo mode (no real identity data collected).
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            {submitError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {submitError}
              </div>
            ) : null}

            <div>
              <label className="mb-1 block text-xs font-semibold">Issue Category *</label>
              <Select {...register("category_id")}>
                <option value="">Select category from database...</option>
                {(categories || []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} (Default: {cat.default_priority.toUpperCase()})
                  </option>
                ))}
              </Select>
              {errors.category_id ? (
                <p className="mt-1 text-xs text-danger">{errors.category_id.message}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Issue Title *</label>
              <Input
                placeholder="e.g. Deep pothole near Sahid Nagar Bus Stop"
                {...register("title")}
              />
              {errors.title ? (
                <p className="mt-1 text-xs text-danger">{errors.title.message}</p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Description *</label>
              <Textarea
                placeholder="Describe the severity, landmark, and impact on citizens..."
                {...register("description")}
              />
              {errors.description ? (
                <p className="mt-1 text-xs text-danger">{errors.description.message}</p>
              ) : null}
            </div>

            <div className="space-y-2 rounded-lg border border-border bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">Location (Bhubaneswar Pilot)</span>
                <Button type="button" variant="outline" size="sm" onClick={handleUseGps}>
                  <LocateFixed className="h-3.5 w-3.5" />
                  Use Device GPS
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {BHUBANESWAR_SPOTS.map((spot) => (
                  <button
                    key={spot.label}
                    type="button"
                    onClick={() => {
                      setValue("location_label", spot.label);
                      setValue("latitude", spot.lat);
                      setValue("longitude", spot.lng);
                      setValue("ward_name", spot.ward);
                    }}
                    className="rounded-md border border-border bg-white px-2 py-1 text-xs hover:border-primary-accent"
                  >
                    {spot.label}
                  </button>
                ))}
              </div>
              <CivicMap
                heightClass="h-[240px]"
                issues={existingIssues || []}
                selectedLocation={{ lat: Number(lat) || 20.2905, lng: Number(lng) || 85.8452 }}
                onSelectLocation={(pickedLat, pickedLng) => {
                  setValue("latitude", pickedLat);
                  setValue("longitude", pickedLng);
                }}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Location Label *</label>
                  <Input {...register("location_label")} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Ward Name</label>
                  <Input {...register("ward_name")} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Latitude</label>
                  <Input type="number" step="any" {...register("latitude")} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Longitude</label>
                  <Input type="number" step="any" {...register("longitude")} />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">Photo Evidence (Optional)</label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-slate-50 px-3 py-3 text-xs text-secondary-text hover:bg-slate-100">
                <Upload className="h-4 w-4 text-primary-accent" />
                <span>{selectedFile ? selectedFile.name : "Choose image file (max 5 MB)..."}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-border"
                {...register("is_anonymous")}
              />
              Submit anonymously (do not link my demo citizen persona)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="submit" disabled={createMutation.isPending}>
                <Send className="h-4 w-4" />
                {createMutation.isPending ? "Submitting..." : "Submit Report"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
