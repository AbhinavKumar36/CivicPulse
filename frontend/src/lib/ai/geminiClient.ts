import { supabase } from "@/lib/supabase/client";

export interface GeminiReportExtraction {
  problem: string;
  suggested_category_code: string;
  suggested_department_code: string;
  duration: string;
  potential_impact: string;
  suggested_urgency: "low" | "medium" | "high" | "critical";
  structured_title: string;
  structured_description: string;
}

export interface GeminiPriorityExplanation {
  summary: string;
  key_drivers: string[];
  recommended_operator_check: string;
}

export interface GeminiInsightResponse {
  headline: string;
  insights: string[];
  suggested_next_steps: string[];
}

async function invokeGemini<T>(body: Record<string, unknown>): Promise<{ advisory: boolean; model: string; result: T }> {
  const { data, error } = await supabase.functions.invoke("gemini-intelligence", {
    body,
  });
  if (error) {
    let detail = error.message || "Gemini Edge Function unavailable.";
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") {
        const errBody = await ctx.json();
        if (errBody?.detail) detail = String(errBody.detail);
      }
    } catch {
      // ignore parse error
    }
    throw new Error(detail);
  }
  if (data?.detail) {
    throw new Error(String(data.detail));
  }
  return data as { advisory: boolean; model: string; result: T };
}

export const geminiApi = {
  checkHealth: async (): Promise<{ configured: boolean; model: string }> => {
    const { data, error } = await supabase.functions.invoke("gemini-intelligence", {
      body: { action: "health" },
    });
    if (error) return { configured: false, model: "unavailable" };
    return data as { configured: boolean; model: string };
  },

  extractReport: (
    text: string,
    categories: Array<{ code: string; name: string }>,
    departments: Array<{ code: string; name: string }>
  ) =>
    invokeGemini<GeminiReportExtraction>({
      action: "extract_report",
      text,
      categories,
      departments,
    }),

  explainPriority: (issue: Record<string, unknown>) =>
    invokeGemini<GeminiPriorityExplanation>({
      action: "explain_priority",
      issue,
    }),

  compareDuplicates: (primary: Record<string, unknown>, candidate: Record<string, unknown>) =>
    invokeGemini<{ similarity_assessment: string; rationale: string; recommendation: string }>({
      action: "compare_duplicates",
      primary,
      candidate,
    }),

  summarizeEmergency: (report: Record<string, unknown>) =>
    invokeGemini<{
      risk_summary: string;
      suggested_departments: string[];
      immediate_verification_steps: string[];
    }>({
      action: "summarize_emergency",
      report,
    }),

  getInsights: (
    action: "ward_trends" | "operator_assistant" | "department_workload",
    question: string,
    context: Record<string, unknown>
  ) =>
    invokeGemini<GeminiInsightResponse>({
      action,
      question,
      context,
    }),
};
