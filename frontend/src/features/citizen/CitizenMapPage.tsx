import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/FormControls";
import { CivicMap } from "@/components/shared/CivicMap";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";

export function CitizenMapPage() {
  const queryClient = useQueryClient();
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const { data: categories } = useQuery({
    queryKey: ["categories"],
    queryFn: civicApi.getCategories,
  });

  const { data: wardGeoJson } = useQuery({
    queryKey: ["wards-geojson"],
    queryFn: civicApi.getWardsGeoJson,
    staleTime: 600_000,
  });

  const {
    data: issues,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["issues", "citizen-city-map", statusFilter],
    queryFn: () => civicApi.listIssues({ status: statusFilter || undefined }),
  });

  const { data: selectedIssue } = useQuery({
    queryKey: ["issue-detail", selectedIssueId],
    queryFn: () => civicApi.getIssue(selectedIssueId!),
    enabled: Boolean(selectedIssueId),
  });

  const supportMutation = useMutation({
    mutationFn: ({ issueId, supported }: { issueId: string; supported: boolean }) =>
      supported ? civicApi.withdrawIssueSupport(issueId) : civicApi.supportIssue(issueId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["issue-detail"] });
    },
  });

  const filteredIssues = (issues || []).filter((i) =>
    categoryFilter ? i.category_id === categoryFilter : true
  );

  return (
    <div className="cp-community-map space-y-4">
      <div className="cp-page-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="cp-page-eyebrow">CITY ATLAS <span>·</span> BHUBANESWAR</span>
          <h2 className="text-xl font-bold text-primary-text">Bhubaneswar City Issue Map</h2>
          <p className="text-xs text-secondary-text">
            Explore {filteredIssues.length} public civic issue(s) across 67 wards.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="w-44">
            <option value="">All Categories</option>
            {(categories || []).map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="">All Statuses</option>
            <option value="reported">Reported</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
          </Select>
        </div>
      </div>

      {isLoading ? (
        <LoadingState label="Loading Bhubaneswar city map..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <CivicMap
              heightClass="h-[460px]"
              issues={filteredIssues}
              wardGeoJson={wardGeoJson || null}
              onSelectIssue={(id) => setSelectedIssueId(id)}
            />
          </div>

          <div className="lg:col-span-4">
            {!selectedIssue ? (
              <EmptyState
                title="Select a Map Marker"
                description="Click any issue pin on the Bhubaneswar map to view its status and support it."
              />
            ) : (
              <Card>
                <CardContent className="p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-gov-blue">{selectedIssue.reference_code}</span>
                    <StatusBadge status={selectedIssue.status} />
                    <PriorityBadge priority={selectedIssue.priority} />
                  </div>
                  <h3 className="text-sm font-bold text-primary-text">{selectedIssue.title}</h3>
                  <p className="text-secondary-text">{selectedIssue.description}</p>
                  <p className="text-muted-text flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-civic-emerald" />
                    {selectedIssue.location_label}
                  </p>
                  {selectedIssue.status !== "duplicate" ? (
                    <Button
                      size="sm"
                      variant={selectedIssue.supported_by_me ? "primary" : "emerald"}
                      disabled={supportMutation.isPending}
                      onClick={() =>
                        supportMutation.mutate({
                          issueId: selectedIssue.id,
                          supported: Boolean(selectedIssue.supported_by_me),
                        })
                      }
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      {selectedIssue.supported_by_me ? "Supported" : "Support Issue"} (
                      {selectedIssue.community_support_count ?? 0})
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
