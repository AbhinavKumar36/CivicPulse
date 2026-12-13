import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ThumbsUp, Users } from "lucide-react";
import { Card, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";

export function CitizenCommunityPage() {
  const queryClient = useQueryClient();

  const {
    data: issues,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["issues", "community-feed"],
    queryFn: () => civicApi.listIssues(),
  });

  const supportMutation = useMutation({
    mutationFn: ({ issueId, supported }: { issueId: string; supported: boolean }) =>
      supported ? civicApi.withdrawIssueSupport(issueId) : civicApi.supportIssue(issueId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["issue-detail"] });
    },
  });

  const canonical = (issues || [])
    .filter((i) => i.status !== "duplicate")
    .sort((a, b) => (b.community_support_count ?? 0) - (a.community_support_count ?? 0));

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-primary-text flex items-center gap-2">
          <Users className="h-5 w-5 text-civic-emerald" />
          Community Support &amp; Civic Priorities
        </h2>
        <p className="text-sm text-secondary-text">
          Support verified public issues in your ward so operators can see community impact. One active support per citizen per issue.
        </p>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !canonical.length ? (
        <EmptyState
          title="No public issues yet"
          description="Submitted civic issues will appear here for community support."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {canonical.map((issue) => (
            <Card key={issue.id}>
              <CardContent className="p-4 flex flex-col justify-between gap-3 h-full">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-gov-blue">{issue.reference_code}</span>
                    <StatusBadge status={issue.status} />
                    <PriorityBadge priority={issue.priority} />
                  </div>
                  <h3 className="text-sm font-bold text-primary-text">{issue.title}</h3>
                  <p className="text-xs text-secondary-text line-clamp-2">{issue.description}</p>
                  <p className="text-[11px] text-muted-text">
                    {issue.location_label} • {issue.independent_report_count ?? 1} independent report(s) • {formatDateTime(issue.created_at)}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-3">
                  <span className="text-xs font-semibold text-secondary-text">
                    {issue.community_support_count ?? 0} community support(s)
                  </span>
                  <Button
                    size="sm"
                    variant={issue.supported_by_me ? "primary" : "emerald"}
                    disabled={supportMutation.isPending}
                    onClick={() =>
                      supportMutation.mutate({
                        issueId: issue.id,
                        supported: Boolean(issue.supported_by_me),
                      })
                    }
                  >
                    <ThumbsUp className="h-3.5 w-3.5" />
                    {issue.supported_by_me ? "Withdraw Support" : "Support Issue"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
