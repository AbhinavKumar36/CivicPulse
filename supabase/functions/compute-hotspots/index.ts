import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";
import { getAdminClient } from "../_shared/client.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const supabase = getAdminClient();
    const url = new URL(req.url);
    const radiusKm = Number(url.searchParams.get("radius_km") ?? "1.2");
    const { data, error } = await supabase.rpc("cp_compute_hotspots", {
      p_radius_km: Number.isFinite(radiusKm) ? radiusKm : 1.2,
    });
    if (error) return errorResponse(error.message, 400);
    return jsonResponse(data);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
