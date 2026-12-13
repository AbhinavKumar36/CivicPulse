import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient, getSessionKey } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const sessionKey = getSessionKey(req);
    const body = await req.json();

    if (body.action === "acknowledge") {
      const { data, error } = await supabase.rpc("cp_acknowledge_emergency", {
        p_session_key: sessionKey,
        p_incident_id: body.incident_id,
        p_department_id: body.department_id,
        p_notes: body.notes ?? "",
      });
      if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
      return jsonResponse(data);
    }

    if (body.action === "rank_responders") {
      const { data, error } = await supabase.rpc("cp_rank_responders", {
        p_incident_id: body.incident_id,
        p_department_id: body.department_id ?? null,
      });
      if (error) return errorResponse(error.message, 400);
      return jsonResponse(data);
    }

    if (body.action === "dispatch") {
      const { data, error } = await supabase.rpc("cp_dispatch_responder", {
        p_session_key: sessionKey,
        p_incident_id: body.incident_id,
        p_department_id: body.department_id,
        p_worker_id: body.worker_id,
        p_notes: body.notes ?? "",
      });
      if (error) {
        const status = error.code === "42501" ? 403 : error.code === "23505" ? 409 : 400;
        return errorResponse(error.message, status);
      }
      return jsonResponse(data);
    }

    return errorResponse("Unknown department-emergency action", 400);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
