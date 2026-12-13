import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient, getSessionKey } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const sessionKey = getSessionKey(req);
    const body = await req.json();

    if (body.action === "support" || body.action === "withdraw") {
      const { data, error } = await supabase.rpc("cp_toggle_support", {
        p_session_key: sessionKey,
        p_issue_id: body.issue_id,
        p_action: body.action === "support" ? "add" : "withdraw",
      });
      if (error) return errorResponse(error.message, error.code === "23505" ? 409 : 400);
      return jsonResponse(data);
    }

    const { data, error } = await supabase.rpc("cp_submit_issue", {
      p_session_key: sessionKey,
      p_title: body.title,
      p_description: body.description,
      p_category_id: body.category_id,
      p_latitude: body.latitude,
      p_longitude: body.longitude,
      p_location_label: body.location_label ?? "",
      p_ward_name: body.ward_name ?? "",
      p_is_anonymous: Boolean(body.is_anonymous),
      p_evidence_file_name: body.evidence?.file_name ?? null,
      p_evidence_mime_type: body.evidence?.mime_type ?? null,
      p_evidence_storage_bucket: body.evidence?.storage_bucket ?? null,
      p_evidence_storage_path: body.evidence?.storage_path ?? null,
      p_evidence_caption: body.evidence?.caption ?? "",
    });
    if (error) return errorResponse(error.message, 400);
    return jsonResponse(data, 201);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
