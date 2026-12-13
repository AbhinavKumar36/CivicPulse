import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function LoadingState({ label = "Loading records from database..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-primary-accent" />
      <p className="mt-2 text-sm text-secondary-text">{label}</p>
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-8 text-center">
      <Inbox className="h-8 w-8 text-secondary-text" />
      <h3 className="mt-3 text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-md text-xs text-secondary-text">{description}</p>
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
      <h3 className="mt-2 text-sm font-semibold">Unable to load data</h3>
      <p className="mt-1 text-xs">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}
