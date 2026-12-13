import { useLanguage } from "@/app/providers/LanguageProvider";
import { cn } from "@/lib/utils";
import type { IssuePriority, IssueStatus } from "@/types/civic";

const statusStyles: Record<string, string> = {
  reported: "bg-stone-100 text-stone-700 border-stone-300",
  triaged: "bg-green-50 text-green-800 border-green-200",
  assigned: "bg-amber-50 text-amber-900 border-amber-200",
  acknowledged: "bg-teal-50 text-teal-800 border-teal-200",
  in_progress: "bg-lime-50 text-lime-900 border-lime-200",
  resolved: "bg-green-50 text-green-800 border-green-200",
  closed: "bg-stone-200 text-stone-700 border-stone-300",
  duplicate: "bg-orange-50 text-orange-900 border-orange-200",
  completed: "bg-green-50 text-green-800 border-green-200",
};

const priorityStyles: Record<IssuePriority, string> = {
  low: "bg-stone-100 text-stone-700 border-stone-200",
  medium: "bg-amber-50 text-amber-900 border-amber-200",
  high: "bg-orange-50 text-orange-900 border-orange-200",
  critical: "bg-red-50 text-red-800 border-red-200 font-semibold",
};

export function StatusBadge({ status }: { status: IssueStatus | string }) {
  const { t } = useLanguage();
  const key = `status.${status}` as Parameters<typeof t>[0];
  const label = t(key);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize",
        statusStyles[status] || "bg-stone-100 text-stone-700 border-stone-200"
      )}
    >
      {label !== key ? label : status.replace("_", " ")}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: IssuePriority }) {
  const { t } = useLanguage();
  const key = `priority.${priority}` as Parameters<typeof t>[0];
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium uppercase tracking-wide",
        priorityStyles[priority]
      )}
    >
      {t(key)}
    </span>
  );
}
