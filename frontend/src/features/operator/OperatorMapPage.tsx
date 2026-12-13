import { useQuery } from "@tanstack/react-query";
import { Flame, Layers } from "lucide-react";
import { useState } from "react";
import { CivicMap } from "@/components/shared/CivicMap";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";

export function OperatorMapPage() {
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [wardFilter, setWardFilter] = useState("");
  const [showHotspots, setShowHotspots] = useState(true);
  const [showWards, setShowWards] = useState(true);
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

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

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Interactive Civic &amp; Hotspot Map</h2>
          <p className="text-xs text-slate-400">
            Showing {filteredIssues.length} database issue(s) • {hotspots?.length ?? 0} civic hotspot cluster(s)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-100"
          >
            <option value="">All Categories</option>
            {(categories || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-100"
          >
            <option value="">All Statuses</option>
            <option value="reported">Reported</option>
            <option value="triaged">Triaged</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-100"
          >
            <option value="">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-2.5 text-xs text-slate-100"
          >
            <option value="">All Wards ({wards?.length ?? 0})</option>
            {(wards || []).map((w) => (
              <option key={w.wardno} value={w.wardno}>
                {w.wardno} — {w.municipalzone}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowWards((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              showWards
                ? "border-indigo-500 bg-indigo-950/50 text-indigo-300"
                : "border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            Wards {showWards ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setShowHotspots((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
              showHotspots
                ? "border-amber-500 bg-amber-950/50 text-amber-300"
                : "border-slate-700 bg-slate-900 text-slate-300"
            }`}
          >
            <Flame className="h-3.5 w-3.5" />
            Hotspots {showHotspots ? "ON" : "OFF"}
          </button>
        </div>
      </div>

      {isLoading ? (
        <LoadingState label="Loading map markers from SQLite..." />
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
            <div className="rounded-xl border border-slate-800 bg-dark-surface p-4 space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-indigo-400" />
                Selected Issue Details
              </h3>
              {!selectedIssue ? (
                <p className="text-xs text-slate-400">
                  Click any marker on the map to inspect its database record and priority score.
                </p>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-indigo-400">
                      {selectedIssue.reference_code}
                    </span>
                    <PriorityBadge priority={selectedIssue.priority} />
                    <StatusBadge status={selectedIssue.status} />
                  </div>
                  <p className="text-sm font-bold text-white">{selectedIssue.title}</p>
                  <p className="text-slate-300">{selectedIssue.description}</p>
                  {selectedIssue.priority_score != null ? (
                    <div className="rounded-lg bg-slate-900 p-2.5 border border-slate-800 space-y-1">
                      <p className="font-semibold text-indigo-300">
                        Priority Score: {selectedIssue.priority_score}/100
                      </p>
                      <p className="text-slate-400">{selectedIssue.priority_explanation}</p>
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {showHotspots && hotspots && hotspots.length > 0 ? (
              <div className="rounded-xl border border-slate-800 bg-dark-surface p-4 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
                  Detected Civic Hotspots ({hotspots.length})
                </h3>
                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {hotspots.map((hs) => (
                    <div key={hs.hotspot_id} className="rounded-lg border border-slate-800 bg-slate-900 p-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-bold text-amber-300">{hs.hotspot_id}</span>
                        <PriorityBadge priority={hs.average_priority} />
                      </div>
                      <p className="text-slate-200">{hs.location_sample}</p>
                      <p className="text-slate-400">
                        {hs.distinct_issues} issue(s) • {hs.independent_reports} report(s) • {hs.recurrence_level}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
