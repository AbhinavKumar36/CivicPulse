import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient, getSessionKey } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const sessionKey = getSessionKey(req);
    const body = await req.json();

    const { data, error } = await supabase.rpc("cp_triage_issue", {
      p_session_key: sessionKey,
      p_issue_id: body.issue_id,
      p_priority: body.priority ?? null,
      p_priority_override_reason: body.priority_override_reason ?? "",
      p_status: body.status ?? null,
      p_department_id: body.department_id ?? null,
      p_duplicate_of_issue_id: body.duplicate_of_issue_id ?? null,
      p_notes: body.notes ?? "",
    });
    if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
    return jsonResponse(data);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
