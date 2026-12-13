import { cn } from "@/lib/utils";
import type { IssuePriority, IssueStatus } from "@/types/civic";

const statusStyles: Record<string, string> = {
  reported: "bg-slate-100 text-slate-700 border-slate-300",
  triaged: "bg-indigo-50 text-indigo-700 border-indigo-200",
  assigned: "bg-amber-50 text-amber-800 border-amber-200",
  acknowledged: "bg-sky-50 text-sky-800 border-sky-200",
  in_progress: "bg-purple-50 text-purple-800 border-purple-200",
  resolved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  closed: "bg-slate-200 text-slate-700 border-slate-300",
  duplicate: "bg-rose-50 text-rose-700 border-rose-200",
  completed: "bg-emerald-50 text-emerald-800 border-emerald-200",
};

const priorityStyles: Record<IssuePriority, string> = {
  low: "bg-slate-100 text-slate-700 border-slate-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  high: "bg-orange-50 text-orange-800 border-orange-200",
  critical: "bg-red-50 text-red-700 border-red-200 font-semibold",
};

export function StatusBadge({ status }: { status: IssueStatus | string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
        statusStyles[status] || "bg-slate-100 text-slate-700 border-slate-200"
      )}
    >
      {status.replace("_", " ")}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: IssuePriority }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide",
        priorityStyles[priority]
      )}
    >
      {priority}
    </span>
  );
}
