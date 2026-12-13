import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient, getSessionKey } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const sessionKey = getSessionKey(req);
    const body = await req.json();

    if (body.action === "submit_report") {
      const { data, error } = await supabase.rpc("cp_submit_emergency", {
        p_session_key: sessionKey,
        p_title: body.title,
        p_description: body.description,
        p_category_id: body.category_id,
        p_latitude: body.latitude,
        p_longitude: body.longitude,
        p_location_label: body.location_label ?? "",
        p_ward_name: body.ward_name ?? "",
        p_is_anonymous: Boolean(body.is_anonymous),
        p_evidence_storage_bucket: body.evidence?.storage_bucket ?? "emergency-evidence",
        p_evidence_storage_path: body.evidence?.storage_path ?? "",
      });
      if (error) return errorResponse(error.message, 400);
      return jsonResponse(data, 201);
    }

    if (body.action === "review_report") {
      const { data, error } = await supabase.rpc("cp_review_emergency", {
        p_session_key: sessionKey,
        p_report_id: body.report_id,
        p_decision: body.decision,
        p_severity: body.severity ?? "critical",
        p_notes: body.notes ?? "",
      });
      if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
      return jsonResponse(data);
    }

    if (body.action === "activate_sos") {
      const { data, error } = await supabase.rpc("cp_activate_sos", {
        p_session_key: sessionKey,
        p_incident_id: body.incident_id,
        p_reason: body.reason,
      });
      if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
      return jsonResponse(data);
    }

    if (body.action === "end_sos") {
      const { data, error } = await supabase.rpc("cp_end_sos", {
        p_session_key: sessionKey,
        p_incident_id: body.incident_id,
        p_reason: body.reason,
      });
      if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
      return jsonResponse(data);
    }

    if (body.action === "close_incident") {
      const { data, error } = await supabase.rpc("cp_close_incident", {
        p_session_key: sessionKey,
        p_incident_id: body.incident_id,
        p_reason: body.reason,
      });
      if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
      return jsonResponse(data);
    }

    return errorResponse("Unknown emergency-command action", 400);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
