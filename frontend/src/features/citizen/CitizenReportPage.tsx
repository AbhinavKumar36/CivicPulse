import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Camera, CheckCircle2, FileText, LocateFixed, Mic, MicOff, Send, Sparkles, Upload, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { useLanguage } from "@/app/providers/LanguageProvider";
import { useToast } from "@/app/providers/ToastProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { Input, Textarea } from "@/components/ui/FormControls";
import { CivicMap } from "@/components/shared/CivicMap";
import { ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { geminiApi, type GeminiReportExtraction } from "@/lib/ai/geminiClient";
import { civicApi } from "@/lib/api/client";
import { cn, fileToBase64 } from "@/lib/utils";

const STEPS = [
  { num: 1, label: "Describe" },
  { num: 2, label: "Category" },
  { num: 3, label: "Location" },
  { num: 4, label: "Evidence" },
  { num: 5, label: "Review" },
];

const BHUBANESWAR_SPOTS = [
  { label: "Sahid Nagar Square", lat: 20.2905, lng: 85.8452, ward: "W12" },
  { label: "Master Canteen", lat: 20.2683, lng: 85.8436, ward: "W40" },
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
  const { toast } = useToast();
  const { lang, t } = useLanguage();
  const [step, setStep] = useState(1);
  const [inputMode, setInputMode] = useState<"text" | "voice" | "image">("text");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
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
    trigger,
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

  const values = watch();

  useEffect(() => {
    if (!selectedFile) {
      setImagePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setImagePreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const toggleVoiceRecording = () => {
    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setVoiceStatus("Voice dictation is not supported in this browser. You can type or upload a photo instead.");
      return;
    }

    const recognition = new (SpeechRec as new () => {
      lang: string;
      interimResults: boolean;
      continuous: boolean;
      onresult: (e: { results: ArrayLike<{ 0: { transcript: string }; isFinal?: boolean }> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    })();
    recognition.lang = lang === "hi" ? "hi-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((r) => r[0]?.transcript || "")
        .join(" ")
        .trim();
      if (transcript) {
        setAiPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
        const currentDesc = values.description || "";
        setValue("description", currentDesc ? `${currentDesc} ${transcript}` : transcript, {
          shouldValidate: true,
        });
        setVoiceStatus(`Captured: "${transcript}"`);
      }
    };
    recognition.onerror = () => {
      setVoiceStatus("Could not capture audio. Please check microphone permissions.");
      setIsRecording(false);
    };
    recognition.onend = () => {
      setIsRecording(false);
    };
    recognitionRef.current = recognition;
    setVoiceStatus("Listening... speak clearly about the civic issue.");
    setIsRecording(true);
    recognition.start();
  };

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
    toast({ type: "info", title: "AI Draft Applied", description: "Review the pre-filled fields before submitting." });
  };

  const createMutation = useMutation({
    mutationFn: civicApi.createIssue,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      toast({
        type: "success",
        title: `Report ${created.reference_code} Submitted`,
        description: "Routed to Central Operator triage queue.",
      });
      navigate("/citizen/reports");
    },
    onError: (err: Error) => setSubmitError(err.message),
  });

  const handleNext = async () => {
    if (step === 1) {
      const ok = await trigger(["title", "description"]);
      if (ok) setStep(2);
    } else if (step === 2) {
      const ok = await trigger(["category_id"]);
      if (ok) setStep(3);
    } else if (step === 3) {
      const ok = await trigger(["location_label", "latitude", "longitude"]);
      if (ok) setStep(4);
    } else if (step === 4) {
      setStep(5);
    }
  };

  const onSubmit = async (formValues: ReportFormValues) => {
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
      title: formValues.title,
      description: formValues.description,
      category_id: formValues.category_id,
      latitude: formValues.latitude,
      longitude: formValues.longitude,
      location_label: formValues.location_label,
      ward_name: formValues.ward_name || "",
      is_anonymous: formValues.is_anonymous,
      evidence: evidencePayload,
    });
  };

  if (catsLoading) return <LoadingState label="Loading civic categories..." />;
  if (catsError) return <ErrorState message={(catsErrObj as Error).message} />;

  const selectedCategory = (categories || []).find((c) => c.id === values.category_id);

  return (
    <div className="cp-report-builder mx-auto max-w-3xl space-y-6">
      <div className="cp-page-heading">
        <span className="cp-page-eyebrow">{t("report.eyebrow")}</span>
        <h2 className="cp-page-title text-2xl font-bold tracking-tight text-primary-text">{t("report.title")}</h2>
        <p className="text-sm text-secondary-text">
          {t("report.subtitle")}
        </p>
      </div>

      {/* 5-Step Progress Indicator */}
      <nav aria-label="Report progress" className="cp-report-steps grid grid-cols-5 gap-2">
        {STEPS.map((s) => {
          const active = s.num === step;
          const done = s.num < step;
          const stepLabel = t(`report.step${s.num}` as Parameters<typeof t>[0]);
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => (s.num < step ? setStep(s.num) : undefined)}
              className={cn(
                "cp-report-step flex flex-col items-center rounded-xl border p-2.5 text-center transition-all",
                active
                  ? "cp-report-step-active border-gov-blue bg-blue-50 text-gov-blue shadow-sm"
                  : done
                    ? "cp-report-step-done border-emerald-200 bg-soft-green text-civic-emerald-deep cursor-pointer"
                    : "border-border bg-surface text-muted-text cursor-default"
              )}
            >
              <span className="text-[11px] font-bold">
                {done ? "✓" : `0${s.num}`}
              </span>
              <span className="text-xs font-semibold truncate max-w-full">{stepLabel}</span>
            </button>
          );
        })}
      </nav>

      <Card>
        <CardContent className="p-6">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {submitError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-danger">
                {submitError}
              </div>
            ) : null}

            {/* STEP 1: Multimodal Describe Issue (Text, Voice, Image + Gemini AI) */}
            {step === 1 ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-secondary-text mr-1">{t("report.inputMode")}</span>
                  <button
                    type="button"
                    onClick={() => setInputMode("text")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                      inputMode === "text"
                        ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                        : "border-border bg-white text-secondary-text hover:bg-muted"
                    )}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    {t("report.modeText")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("voice")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                      inputMode === "voice"
                        ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                        : "border-border bg-white text-secondary-text hover:bg-muted"
                    )}
                  >
                    <Mic className="h-3.5 w-3.5" />
                    {t("report.modeVoice")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputMode("image")}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors",
                      inputMode === "image"
                        ? "border-emerald-700 bg-emerald-50 text-emerald-900"
                        : "border-border bg-white text-secondary-text hover:bg-muted"
                    )}
                  >
                    <Camera className="h-3.5 w-3.5" />
                    {t("report.modeImage")} {selectedFile ? "✓" : ""}
                  </button>
                </div>

                {inputMode === "voice" ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-primary-text">{t("report.voiceTitle")}</p>
                        <p className="text-xs text-secondary-text">
                          {t("report.voiceDesc")}
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant={isRecording ? "danger" : "emerald"}
                        size="sm"
                        onClick={toggleVoiceRecording}
                      >
                        {isRecording ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                        {isRecording ? t("report.voiceStop") : t("report.voiceStart")}
                      </Button>
                    </div>
                    {voiceStatus ? (
                      <p className="text-xs font-medium text-emerald-900 bg-white rounded-lg border border-emerald-200 px-3 py-2">
                        {voiceStatus}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {inputMode === "image" ? (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold text-primary-text">Capture or Upload Photo</p>
                        <p className="text-xs text-secondary-text">
                          Attach a photo of the problem now (automatically linked in Step 4).
                        </p>
                      </div>
                      {selectedFile ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setSelectedFile(null)}
                        >
                          <X className="h-3.5 w-3.5" />
                          Remove
                        </Button>
                      ) : null}
                    </div>
                    {imagePreviewUrl ? (
                      <div className="flex items-center gap-3 rounded-lg border border-border bg-white p-2.5">
                        <img
                          src={imagePreviewUrl}
                          alt="Selected evidence preview"
                          className="h-20 w-24 rounded-md object-cover border border-border"
                        />
                        <div className="min-w-0 text-xs">
                          <p className="font-semibold text-primary-text truncate">{selectedFile?.name}</p>
                          <p className="text-secondary-text">Ready to attach as photo evidence</p>
                        </div>
                      </div>
                    ) : (
                      <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-300 bg-white p-5 text-center hover:bg-emerald-50/40">
                        <Camera className="h-6 w-6 text-emerald-700" />
                        <span className="text-xs font-semibold text-primary-text">
                          Click to take a photo or choose an image (PNG, JPEG, WEBP)
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          capture="environment"
                          className="hidden"
                          onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    )}
                  </div>
                ) : null}

                <div className="cp-ai-assist rounded-xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="cp-ai-label text-xs font-bold text-gov-blue flex items-center gap-1.5">
                      <Sparkles className="h-4 w-4" />
                      {t("report.aiOptional")}
                    </span>
                    <span className="text-[10px] font-medium text-secondary-text">{t("report.advisoryOnly")}</span>
                  </div>
                  <Textarea
                    placeholder="e.g. There is a lot of garbage accumulating near our local market for the last three days..."
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    className="min-h-[72px] bg-white"
                  />
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      disabled={aiMutation.isPending || aiPrompt.trim().length < 6}
                      onClick={() => aiMutation.mutate()}
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {aiMutation.isPending ? t("report.aiAnalyzing") : t("report.aiBtn")}
                    </Button>
                  </div>
                  {aiError ? (
                    <p className="text-xs text-amber-800">{aiError} — continue filling the fields below.</p>
                  ) : null}
                  {aiResult ? (
                    <div className="rounded-lg border border-emerald-200 bg-white p-3 text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <strong className="text-civic-emerald-deep">AI Draft Ready</strong>
                        <Button type="button" size="sm" variant="emerald" onClick={applyAiSuggestion}>
                          Apply to Form
                        </Button>
                      </div>
                      <p className="text-secondary-text">
                        <strong>Problem:</strong> {aiResult.problem} • <strong>Category:</strong> {aiResult.suggested_category_code} • <strong>Urgency:</strong> {aiResult.suggested_urgency.toUpperCase()}
                      </p>
                    </div>
                  ) : null}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("report.titleLabel")}</label>
                  <Input placeholder="e.g. Deep pothole near Sahid Nagar Bus Stop" {...register("title")} />
                  {errors.title ? <p className="mt-1 text-xs text-danger">{errors.title.message}</p> : null}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("report.descLabel")}</label>
                  <Textarea placeholder="Describe the issue, landmark, and impact on citizens..." {...register("description")} />
                  {errors.description ? <p className="mt-1 text-xs text-danger">{errors.description.message}</p> : null}
                </div>
              </div>
            ) : null}

            {/* STEP 2: Category */}
            {step === 2 ? (
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-xs font-semibold">Select Issue Category *</label>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(categories || []).map((cat) => {
                      const chosen = values.category_id === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setValue("category_id", cat.id, { shouldValidate: true })}
                          className={cn(
                            "rounded-xl border p-3.5 text-left transition-all",
                            chosen
                              ? "border-gov-blue bg-blue-50/70 shadow-sm"
                              : "border-border bg-surface hover:border-slate-300"
                          )}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-bold text-primary-text">{cat.name}</span>
                            <span className="text-[10px] font-semibold uppercase text-muted-text">
                              {cat.default_priority}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-secondary-text">{cat.description}</p>
                        </button>
                      );
                    })}
                  </div>
                  {errors.category_id ? (
                    <p className="mt-2 text-xs text-danger">{errors.category_id.message}</p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* STEP 3: Location */}
            {step === 3 ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold">Pin Location on Bhubaneswar Map</span>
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
                      className="rounded-md border border-border bg-muted/60 px-2.5 py-1 text-xs hover:border-gov-blue"
                    >
                      {spot.label}
                    </button>
                  ))}
                </div>

                <CivicMap
                  heightClass="h-[260px]"
                  issues={existingIssues || []}
                  selectedLocation={{ lat: Number(values.latitude) || 20.2905, lng: Number(values.longitude) || 85.8452 }}
                  onSelectLocation={(pickedLat, pickedLng) => {
                    setValue("latitude", pickedLat);
                    setValue("longitude", pickedLng);
                  }}
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium">Landmark / Address *</label>
                    <Input {...register("location_label")} />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Ward (auto-detected on submit)</label>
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
            ) : null}

            {/* STEP 4: Evidence & Privacy */}
            {step === 4 ? (
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold">Attach Photo Evidence (Optional, Max 5 MB)</label>
                  <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 p-8 text-center hover:bg-muted/60">
                    <Upload className="h-6 w-6 text-civic-emerald" />
                    <span className="text-sm font-medium text-primary-text">
                      {selectedFile ? selectedFile.name : "Click to upload PNG, JPEG, WEBP, or GIF"}
                    </span>
                    <span className="text-xs text-muted-text">
                      Attached securely to your civic report.
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                <label className="flex items-center gap-2.5 rounded-xl border border-border bg-muted/30 p-3.5 text-xs font-medium cursor-pointer">
                  <input type="checkbox" className="h-4 w-4 rounded accent-gov-blue" {...register("is_anonymous")} />
                  <span>Submit anonymously (keep my identity hidden from public view)</span>
                </label>
              </div>
            ) : null}

            {/* STEP 5: Review & Submit */}
            {step === 5 ? (
              <div className="space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-soft-green p-4 space-y-2 text-xs">
                  <p className="font-bold text-civic-emerald-deep flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Ready to Submit
                  </p>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-secondary-text">
                    <p><strong>Title:</strong> {values.title}</p>
                    <p><strong>Category:</strong> {selectedCategory?.name || "—"}</p>
                    <p><strong>Location:</strong> {values.location_label}</p>
                    <p><strong>Coordinates:</strong> {values.latitude}, {values.longitude}</p>
                    <p><strong>Evidence:</strong> {selectedFile ? selectedFile.name : "None attached"}</p>
                    <p><strong>Identity:</strong> {values.is_anonymous ? "Anonymous" : "Demo Citizen"}</p>
                  </div>
                  <p className="text-secondary-text pt-1"><strong>Description:</strong> {values.description}</p>
                </div>
              </div>
            ) : null}

            {/* Wizard Navigation Footer */}
            <div className="flex items-center justify-between border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1))}
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>

              {step < 5 ? (
                <Button type="button" variant="primary" onClick={handleNext}>
                  Next Step
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button type="submit" variant="emerald" size="lg" disabled={createMutation.isPending}>
                  <Send className="h-4 w-4" />
                  {createMutation.isPending ? "Submitting..." : "Submit Civic Report"}
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
