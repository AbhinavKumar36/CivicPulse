import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

export function useCivicWebSocket() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    let ws: WebSocket | null = null;

    const connect = () => {
      if (!active) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsUrl = `${proto}//${window.location.host}/ws`;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        return;
      }

      ws.onopen = () => {
        if (active) setConnected(true);
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as { event?: string };
          const evt = msg.event || "";
          if (evt.startsWith("issue.") || evt.startsWith("assignment.")) {
            queryClient.invalidateQueries({ queryKey: ["issues"] });
            queryClient.invalidateQueries({ queryKey: ["issue-detail"] });
            queryClient.invalidateQueries({ queryKey: ["assignments"] });
            queryClient.invalidateQueries({ queryKey: ["hotspots"] });
          }
          if (
            evt.startsWith("sos.") ||
            evt.startsWith("department.") ||
            evt.startsWith("responder.")
          ) {
            queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
            queryClient.invalidateQueries({ queryKey: ["emergency-incident"] });
            queryClient.invalidateQueries({ queryKey: ["emergency-dispatches"] });
          }
          if (evt === "notification.created") {
            queryClient.invalidateQueries({ queryKey: ["notifications"] });
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        if (active) {
          setConnected(false);
          timerRef.current = window.setTimeout(connect, 4000);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      active = false;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      ws?.close();
    };
  }, [queryClient]);

  return { connected };
}
