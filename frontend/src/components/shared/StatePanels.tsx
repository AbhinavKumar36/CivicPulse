import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { useLanguage } from "@/app/providers/LanguageProvider";
import { Button } from "@/components/ui/Button";

export function SkeletonCard() {
  return (
    <div className="animate-pulse rounded-xl border border-border bg-surface p-4 space-y-3">
      <div className="flex items-center gap-2">
        <div className="h-4 w-24 rounded bg-muted" />
        <div className="h-4 w-16 rounded-full bg-muted" />
      </div>
      <div className="h-4 w-3/4 rounded bg-muted" />
      <div className="h-3 w-1/2 rounded bg-muted" />
    </div>
  );
}

export function LoadingState({ label }: { label?: string }) {
  const { t } = useLanguage();
  const displayLabel = label || t("common.loading");
  return (
    <div className="space-y-3" aria-busy="true" aria-label={displayLabel}>
      <div className="flex items-center gap-2 text-xs font-medium text-secondary-text">
        <Loader2 className="h-4 w-4 animate-spin text-gov-blue" />
        <span>{displayLabel}</span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface p-8 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-soft-green text-civic-emerald">
        <Inbox className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-bold text-primary-text">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-secondary-text leading-relaxed">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-red-200 bg-red-50/70 p-6 text-center text-red-900">
      <AlertCircle className="h-7 w-7 text-danger" />
      <h3 className="mt-2 text-sm font-bold">Unable to load data</h3>
      <p className="mt-1 text-xs max-w-md">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Retry Connection
        </Button>
      ) : null}
    </div>
  );
}
