import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient, getSessionKey } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const sessionKey = getSessionKey(req);
    const body = await req.json();

    if (body.kind === "emergency") {
      const { data, error } = await supabase.rpc("cp_responder_progress", {
        p_session_key: sessionKey,
        p_dispatch_id: body.dispatch_id,
        p_status: body.status,
        p_notes: body.notes ?? "",
      });
      if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
      return jsonResponse(data);
    }

    const { data, error } = await supabase.rpc("cp_worker_progress", {
      p_session_key: sessionKey,
      p_assignment_id: body.assignment_id,
      p_status: body.status,
      p_notes: body.notes ?? "",
      p_evidence_file_name: body.evidence?.file_name ?? null,
      p_evidence_mime_type: body.evidence?.mime_type ?? null,
      p_evidence_storage_bucket: body.evidence?.storage_bucket ?? null,
      p_evidence_storage_path: body.evidence?.storage_path ?? null,
      p_evidence_caption: body.evidence?.caption ?? "Field completion evidence",
    });
    if (error) return errorResponse(error.message, error.code === "42501" ? 403 : 400);
    return jsonResponse(data);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
