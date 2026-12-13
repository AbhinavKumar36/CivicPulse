import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient, getSessionKey } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const sessionKey = getSessionKey(req);
    const body = await req.json();

    const { data, error } = await supabase.rpc("cp_assign_worker", {
      p_session_key: sessionKey,
      p_assignment_id: body.assignment_id,
      p_worker_id: body.worker_id,
      p_notes: body.notes ?? "",
    });
    if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
    return jsonResponse(data);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
