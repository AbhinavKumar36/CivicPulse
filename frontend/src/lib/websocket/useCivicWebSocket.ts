import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";

export function useCivicWebSocket() {
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const channel = supabase
      .channel("civiclens-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "issues" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["issues"] });
          queryClient.invalidateQueries({ queryKey: ["issue-detail"] });
          queryClient.invalidateQueries({ queryKey: ["hotspots"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "issue_assignments" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["assignments"] });
          queryClient.invalidateQueries({ queryKey: ["issues"] });
          queryClient.invalidateQueries({ queryKey: ["issue-detail"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "emergency_incidents" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
          queryClient.invalidateQueries({ queryKey: ["emergency-incident"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "sos_activations" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
          queryClient.invalidateQueries({ queryKey: ["emergency-incident"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "department_acknowledgements" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
          queryClient.invalidateQueries({ queryKey: ["emergency-incident"] });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "responder_dispatches" },
        () => {
          queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
          queryClient.invalidateQueries({ queryKey: ["emergency-incident"] });
          queryClient.invalidateQueries({ queryKey: ["emergency-dispatches"] });
        }
      )
      .subscribe((status) => {
        setConnected(status === "SUBSCRIBED");
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  return { connected };
}
