import { corsHeaders, errorResponse, jsonResponse } from "../_shared/cors.ts";

const SYSTEM_SAFETY_RULES = `
You are CivicLens AI, an advisory assistant for the Civic Pulse Bhubaneswar municipal platform.
STRICT SAFETY RULES:
- You are ADVISORY ONLY. You cannot verify reports, change official priority, merge duplicates, activate or end SOS, dispatch workers, or close incidents.
- Base your response strictly on the provided input and database context. Never invent citizen names, phone numbers, or fake statistics.
- Always return valid JSON matching the requested schema.
`.trim();

async function callGemini(prompt: string, responseSchemaHint: string) {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";

  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: "GEMINI_API_KEY is not configured in Supabase Edge Function Secrets.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_SAFETY_RULES }] },
          contents: [
            {
              role: "user",
              parts: [{ text: `${prompt}\n\nReturn ONLY JSON matching:\n${responseSchemaHint}` }],
            },
          ],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
      }
    );

    if (res.status === 429) {
      return { ok: false, status: 429, error: "Gemini API rate limit reached. Please try again shortly." };
    }
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, status: 502, error: `Gemini API error (${res.status}): ${txt.slice(0, 200)}` };
    }

    const body = await res.json();
    const rawText = body?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return { ok: false, status: 502, error: "Gemini returned an empty response." };
    }

    try {
      const parsed = JSON.parse(rawText);
      return { ok: true, status: 200, model, data: parsed };
    } catch {
      return { ok: false, status: 502, error: "Gemini returned invalid JSON." };
    }
  } catch (err) {
    const isAbort = (err as Error).name === "AbortError";
    return {
      ok: false,
      status: isAbort ? 504 : 500,
      error: isAbort ? "Gemini request timed out after 15 seconds." : (err as Error).message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const body = await req.json();
    const action = String(body.action || "");

    if (action === "health") {
      const configured = Boolean(Deno.env.get("GEMINI_API_KEY"));
      return jsonResponse({
        configured,
        model: Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash",
      });
    }

    if (action === "extract_report") {
      const text = String(body.text || "").trim();
      if (text.length < 6) return errorResponse("Please describe the issue in at least 6 characters.", 400);
      const categories = JSON.stringify(body.categories || []);
      const departments = JSON.stringify(body.departments || []);
      const prompt = `Extract a structured civic issue report from this citizen message:\n"${text}"\n\nAvailable categories (pick matching code): ${categories}\nAvailable departments (pick matching code): ${departments}`;
      const schema = `{
        "problem": "string",
        "suggested_category_code": "string",
        "suggested_department_code": "string",
        "duration": "string",
        "potential_impact": "string",
        "suggested_urgency": "low | medium | high | critical",
        "structured_title": "string (max 120 chars)",
        "structured_description": "string (clear municipal report)"
      }`;
      const result = await callGemini(prompt, schema);
      if (!result.ok) return errorResponse(result.error!, result.status);
      return jsonResponse({ advisory: true, model: result.model, result: result.data });
    }

    if (action === "explain_priority") {
      const prompt = `Explain this deterministic 7-factor civic issue priority assessment in plain operational language:\n${JSON.stringify(body.issue || {})}`;
      const schema = `{ "summary": "string", "key_drivers": ["string"], "recommended_operator_check": "string" }`;
      const result = await callGemini(prompt, schema);
      if (!result.ok) return errorResponse(result.error!, result.status);
      return jsonResponse({ advisory: true, model: result.model, result: result.data });
    }

    if (action === "compare_duplicates") {
      const prompt = `Compare these two civic issues for potential duplication (do NOT merge; advise operator):\nPrimary: ${JSON.stringify(body.primary || {})}\nCandidate: ${JSON.stringify(body.candidate || {})}`;
      const schema = `{ "similarity_assessment": "low | moderate | high", "rationale": "string", "recommendation": "string" }`;
      const result = await callGemini(prompt, schema);
      if (!result.ok) return errorResponse(result.error!, result.status);
      return jsonResponse({ advisory: true, model: result.model, result: result.data });
    }

    if (action === "summarize_emergency") {
      const prompt = `Summarize this emergency report for an operator (advisory only; AI cannot activate SOS):\n${JSON.stringify(body.report || {})}`;
      const schema = `{ "risk_summary": "string", "suggested_departments": ["string"], "immediate_verification_steps": ["string"] }`;
      const result = await callGemini(prompt, schema);
      if (!result.ok) return errorResponse(result.error!, result.status);
      return jsonResponse({ advisory: true, model: result.model, result: result.data });
    }

    if (action === "ward_trends" || action === "operator_assistant" || action === "department_workload") {
      const prompt = `Action: ${action}\nQuestion/Focus: ${String(body.question || "Summarize current operational posture")}\nLive Database Summary:\n${JSON.stringify(body.context || {})}`;
      const schema = `{ "headline": "string", "insights": ["string"], "suggested_next_steps": ["string"] }`;
      const result = await callGemini(prompt, schema);
      if (!result.ok) return errorResponse(result.error!, result.status);
      return jsonResponse({ advisory: true, model: result.model, result: result.data });
    }

    return errorResponse("Unsupported gemini-intelligence action.", 400);
  } catch (err) {
    return errorResponse((err as Error).message, 500);
  }
});
