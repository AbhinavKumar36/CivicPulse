import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LocateFixed, Send, Sparkles, Upload } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Input, Select, Textarea } from "@/components/ui/FormControls";
import { CivicMap } from "@/components/shared/CivicMap";
import { ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { geminiApi, type GeminiReportExtraction } from "@/lib/ai/geminiClient";
import { civicApi } from "@/lib/api/client";
import { fileToBase64 } from "@/lib/utils";

const BHUBANESWAR_SPOTS = [
  { label: "Sahid Nagar Square (Ward 12)", lat: 20.2905, lng: 85.8452, ward: "W12" },
  { label: "Master Canteen / Station Square", lat: 20.2683, lng: 85.8436, ward: "W40" },
  { label: "KIIT Square, Patia", lat: 20.3533, lng: 85.8195, ward: "W3" },
  { label: "Khandagiri Crossing", lat: 20.2569, lng: 85.7792, ward: "W49" },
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

  const [aiPrompt, setAiPrompt] = useState("");
  const [aiResult, setAiResult] = useState<GeminiReportExtraction | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const {
    data: categories,
    isLoading: catsLoading,
    isError: catsError,
    error: catsErrObj,
  } = useQuery({
    queryKey: ["categories"],
    queryFn: civicApi.getCategories,
  });

  const { data: departments } = useQuery({
    queryKey: ["departments"],
    queryFn: civicApi.getDepartments,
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
      ward_name: "W12",
      is_anonymous: false,
    },
  });

  const lat = watch("latitude");
  const lng = watch("longitude");

  const aiMutation = useMutation({
    mutationFn: () =>
      geminiApi.extractReport(
        aiPrompt,
        (categories || []).map((c) => ({ code: c.code, name: c.name })),
        (departments || []).map((d) => ({ code: d.code, name: d.name }))
      ),
    onSuccess: (res) => {
      setAiError(null);
      setAiResult(res.result);
    },
    onError: (err: Error) => {
      setAiResult(null);
      setAiError(err.message);
    },
  });

  const applyAiSuggestion = () => {
    if (!aiResult) return;
    setValue("title", aiResult.structured_title);
    setValue("description", aiResult.structured_description);
    const matchedCat = (categories || []).find(
      (c) => c.code.toLowerCase() === aiResult.suggested_category_code.toLowerCase()
    );
    if (matchedCat) setValue("category_id", matchedCat.id);
  };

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

  if (catsLoading) return <LoadingState label="Loading civic categories..." />;
  if (catsError) return <ErrorState message={(catsErrObj as Error).message} />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-primary-text">Report a Civic Issue</h2>
        <p className="text-sm text-secondary-text">
          Describe the issue naturally with Gemini AI assistance, or complete the guided form below.
        </p>
      </div>

      {/* Gemini Conversational Reporting Composer */}
      <Card className="border-blue-200 bg-gradient-to-br from-blue-50/70 via-white to-soft-green/70">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-primary-text flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-gov-blue" />
              AI-Assisted Conversational Composer (Gemini)
            </h3>
            <span className="rounded-full border border-blue-200 bg-white px-2.5 py-0.5 text-[11px] font-medium text-gov-blue">
              Advisory • Review Before Submit
            </span>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <Textarea
            placeholder="e.g. There is a lot of garbage accumulating near our local market for the last three days. It is creating a bad smell."
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            className="min-h-[76px] bg-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-text">
              Gemini extracts problem, category, department, duration &amp; impact for your review.
            </p>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={aiMutation.isPending || aiPrompt.trim().length < 6}
              onClick={() => aiMutation.mutate()}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiMutation.isPending ? "Analyzing..." : "Structure with Gemini AI"}
            </Button>
          </div>

          {aiError ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              {aiError} You can still submit your report normally using the form below.
            </div>
          ) : null}

          {aiResult ? (
            <div className="rounded-xl border border-emerald-200 bg-white p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-civic-emerald-deep">Extracted Report Draft</span>
                <Button type="button" size="sm" variant="emerald" onClick={applyAiSuggestion}>
                  Apply to Report Form
                </Button>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-secondary-text">
                <p><strong>Problem:</strong> {aiResult.problem}</p>
                <p><strong>Suggested Category:</strong> {aiResult.suggested_category_code}</p>
                <p><strong>Suggested Dept:</strong> {aiResult.suggested_department_code}</p>
                <p><strong>Duration:</strong> {aiResult.duration}</p>
                <p><strong>Urgency:</strong> {aiResult.suggested_urgency.toUpperCase()}</p>
                <p><strong>Impact:</strong> {aiResult.potential_impact}</p>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Main Guided Form */}
      <Card>
        <CardHeader>
          <p className="text-xs text-muted-text">
            Mock DigiLocker KYC status: Demo Mode (no real citizen identity collected).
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
              <label className="mb-1 block text-xs font-semibold">1. Issue Category *</label>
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
              <label className="mb-1 block text-xs font-semibold">2. Issue Title *</label>
              <Input placeholder="e.g. Deep pothole near Sahid Nagar Bus Stop" {...register("title")} />
              {errors.title ? <p className="mt-1 text-xs text-danger">{errors.title.message}</p> : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">3. Description *</label>
              <Textarea placeholder="Describe the severity, landmark, and impact on citizens..." {...register("description")} />
              {errors.description ? (
                <p className="mt-1 text-xs text-danger">{errors.description.message}</p>
              ) : null}
            </div>

            <div className="space-y-2 rounded-xl border border-border bg-muted/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold">4. Location (Click Map or Use GPS)</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    navigator.geolocation?.getCurrentPosition((pos) => {
                      setValue("latitude", Number(pos.coords.latitude.toFixed(6)));
                      setValue("longitude", Number(pos.coords.longitude.toFixed(6)));
                    })
                  }
                >
                  <LocateFixed className="h-3.5 w-3.5 text-gov-blue" />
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
                    className="rounded-md border border-border bg-white px-2.5 py-1 text-xs hover:border-gov-blue"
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
                <Input placeholder="Location landmark" {...register("location_label")} />
                <Input placeholder="Ward" {...register("ward_name")} />
                <Input type="number" step="any" {...register("latitude")} />
                <Input type="number" step="any" {...register("longitude")} />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold">5. Photo Evidence (Optional, Max 5 MB)</label>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-muted/40 px-3 py-3 text-xs text-secondary-text hover:bg-muted">
                <Upload className="h-4 w-4 text-civic-emerald" />
                <span>{selectedFile ? selectedFile.name : "Choose PNG, JPEG, WEBP, or GIF image..."}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input type="checkbox" className="h-4 w-4 rounded accent-gov-blue" {...register("is_anonymous")} />
              Submit anonymously (do not link my demo citizen persona)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="submit" variant="emerald" size="lg" disabled={createMutation.isPending}>
                <Send className="h-4 w-4" />
                {createMutation.isPending ? "Submitting..." : "Submit Civic Report"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
