import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient, getSessionKey } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const sessionKey = getSessionKey(req);

    if (req.method === "GET") {
      const { data, error } = await supabase.rpc("cp_get_demo_context", {
        p_session_key: sessionKey,
      });
      if (error) return errorResponse(error.message, 400);
      return jsonResponse(data);
    }

    if (req.method === "POST") {
      const body = await req.json();
      const { data, error } = await supabase.rpc("cp_select_demo_role", {
        p_session_key: sessionKey,
        p_role: body.role ?? null,
        p_persona_id: body.persona_id ?? null,
      });
      if (error) return errorResponse(error.message, 404);
      return jsonResponse(data);
    }

    return errorResponse("Method not allowed", 405);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
