import { useMutation, useQuery } from "@tanstack/react-query";
import { Flame, Layers, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/FormControls";
import { CivicMap } from "@/components/shared/CivicMap";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { geminiApi } from "@/lib/ai/geminiClient";
import { civicApi } from "@/lib/api/client";

export function OperatorMapPage() {
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [wardFilter, setWardFilter] = useState("");
  const [showHotspots, setShowHotspots] = useState(true);
  const [showWards, setShowWards] = useState(true);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [trendInsight, setTrendInsight] = useState<string | null>(null);
  const [trendError, setTrendError] = useState<string | null>(null);

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: civicApi.getCategories,
  });

  const { data: wards } = useQuery({
    queryKey: ["wards"],
    queryFn: civicApi.getWards,
  });

  const { data: wardGeoJson } = useQuery({
    queryKey: ["wards-geojson"],
    queryFn: civicApi.getWardsGeoJson,
    enabled: showWards,
    staleTime: 600_000,
  });

  const {
    data: issues,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["issues", "operator-map", statusFilter, priorityFilter, wardFilter],
    queryFn: () =>
      civicApi.listIssues({
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        ward_name: wardFilter || undefined,
      }),
  });

  const { data: hotspots } = useQuery({
    queryKey: ["hotspots"],
    queryFn: () => civicApi.getHotspots(1.2),
    enabled: showHotspots,
  });

  const { data: selectedIssue } = useQuery({
    queryKey: ["issue-detail", selectedIssueId],
    queryFn: () => civicApi.getIssue(selectedIssueId!),
    enabled: Boolean(selectedIssueId),
  });

  const filteredIssues = (issues || []).filter((i) =>
    categoryFilter ? i.category_id === categoryFilter : true
  );

  const trendMutation = useMutation({
    mutationFn: () =>
      geminiApi.getInsights("ward_trends", "Summarize ward and hotspot trends", {
        ward_filter: wardFilter || "All 67 Bhubaneswar Wards",
        visible_issue_count: filteredIssues.length,
        hotspot_count: hotspots?.length ?? 0,
        hotspots: (hotspots || []).slice(0, 5),
      }),
    onSuccess: (res) => {
      setTrendError(null);
      setTrendInsight(`${res.result.headline}: ${res.result.insights.join(" • ")}`);
    },
    onError: (err: Error) => setTrendError(err.message),
  });

  return (
    <div className="cp-map-workspace space-y-4">
      <div className="cp-page-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="cp-page-eyebrow">CITY INTELLIGENCE <span>·</span> BHUBANESWAR</span>
          <h2 className="text-xl font-bold text-primary-text">Interactive Civic &amp; Hotspot Map</h2>
          <p className="text-xs text-secondary-text">
            Showing {filteredIssues.length} database issue(s) • {hotspots?.length ?? 0} civic hotspot cluster(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-40">
            <option value="">All Categories</option>
            {(categories || []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>

          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-36">
            <option value="">All Statuses</option>
            <option value="reported">Reported</option>
            <option value="triaged">Triaged</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </Select>

          <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="w-36">
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>

          <Select value={wardFilter} onChange={(e) => setWardFilter(e.target.value)} className="w-44">
            <option value="">All Wards ({wards?.length ?? 0})</option>
            {(wards || []).map((w) => (
              <option key={w.wardno} value={w.wardno}>
                {w.wardno} — {w.municipalzone}
              </option>
            ))}
          </Select>

          <Button
            size="sm"
            variant={showWards ? "primary" : "outline"}
            onClick={() => setShowWards((v) => !v)}
          >
            Wards {showWards ? "ON" : "OFF"}
          </Button>

          <Button
            size="sm"
            variant={showHotspots ? "emerald" : "outline"}
            onClick={() => setShowHotspots((v) => !v)}
          >
            <Flame className="h-3.5 w-3.5" />
            Hotspots {showHotspots ? "ON" : "OFF"}
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={trendMutation.isPending}
            onClick={() => trendMutation.mutate()}
          >
            <Sparkles className="h-3.5 w-3.5 text-gov-blue" />
            {trendMutation.isPending ? "Analyzing..." : "AI Ward Summary"}
          </Button>
        </div>
      </div>

      {trendError ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {trendError}
        </div>
      ) : null}

      {trendInsight ? (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-primary-text">
          <strong className="text-gov-blue">Gemini AI Ward Trend Summary (Advisory):</strong> {trendInsight}
        </div>
      ) : null}

      {isLoading ? (
        <LoadingState label="Loading map markers from Supabase..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-3">
            <CivicMap
              heightClass="h-[480px]"
              issues={filteredIssues}
              hotspots={showHotspots ? hotspots || [] : []}
              wardGeoJson={showWards ? wardGeoJson || null : null}
              selectedWardNo={wardFilter}
              onSelectWard={(wardno) => setWardFilter((prev) => (prev === wardno ? "" : wardno))}
              onSelectIssue={(id) => setSelectedIssueId(id)}
            />
            {!filteredIssues.length ? (
              <EmptyState
                title="No civic issues match the active map filters"
                description="Try clearing filters or submit a new citizen report."
              />
            ) : null}
          </div>

          <div className="lg:col-span-4 space-y-3">
            <Card>
              <CardContent className="p-4 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary-text flex items-center gap-1.5">
                  <Layers className="h-4 w-4 text-gov-blue" />
                  Selected Issue Details
                </h3>
                {!selectedIssue ? (
                  <p className="text-xs text-muted-text">
                    Click any marker on the map to inspect its database record and priority score.
                  </p>
                ) : (
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-gov-blue">
                        {selectedIssue.reference_code}
                      </span>
                      <PriorityBadge priority={selectedIssue.priority} />
                      <StatusBadge status={selectedIssue.status} />
                    </div>
                    <p className="text-sm font-bold text-primary-text">{selectedIssue.title}</p>
                    <p className="text-secondary-text">{selectedIssue.description}</p>
                    {selectedIssue.priority_score != null ? (
                      <div className="rounded-lg bg-soft-green p-2.5 border border-emerald-200 space-y-1">
                        <p className="font-semibold text-civic-emerald-deep">
                          Priority Score: {selectedIssue.priority_score}/100
                        </p>
                        <p className="text-secondary-text">{selectedIssue.priority_explanation}</p>
                      </div>
                    ) : null}
                  </div>
                )}
              </CardContent>
            </Card>

            {showHotspots && hotspots && hotspots.length > 0 ? (
              <Card>
                <CardContent className="p-4 space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-warning">
                    Detected Civic Hotspots ({hotspots.length})
                  </h3>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {hotspots.map((hs) => (
                      <div key={hs.hotspot_id} className="rounded-lg border border-border bg-muted/40 p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-bold text-warning">{hs.hotspot_id}</span>
                          <PriorityBadge priority={hs.average_priority} />
                        </div>
                        <p className="text-primary-text font-medium">{hs.location_sample}</p>
                        <p className="text-secondary-text">
                          {hs.distinct_issues} issue(s) • {hs.independent_reports} report(s) • {hs.recurrence_level}
                        </p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
