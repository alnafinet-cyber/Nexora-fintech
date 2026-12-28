export interface AiVerdictResponse {
  configured: boolean;
  verdict: 'BUY NOW' | 'WAIT FOR A BETTER DEAL' | 'INSUFFICIENT DATA' | null;
  explanation: string;
  checkedAt: string;
}

const OPENAI_TIMEOUT_MS = 14_000;

export function isAiVerdictConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export async function generateDealVerdict(params: {
  name: string;
  category: string;
  originalPrice: number;
  currentPrice: number;
  targetBudget: number;
  qualityScore: number;
  currencyCode: string;
  storeName?: string;
  notes?: string;
}): Promise<AiVerdictResponse> {
  const checkedAt = new Date().toISOString();
  const apiKey = process.env.OPENAI_API_KEY?.trim();

  if (!apiKey) {
    return {
      configured: false,
      verdict: null,
      explanation: 'AI Deal Verdict is optional and currently unavailable.',
      checkedAt,
    };
  }

  const discountPct =
    params.originalPrice > 0
      ? Math.round(((params.originalPrice - params.currentPrice) / params.originalPrice) * 100)
      : null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS);

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        temperature: 0.2,
        max_tokens: 140,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a concise, honest shopping analyst for Nexora fin-calculator. Never invent specs or guarantee future prices. Return JSON {"verdict":"BUY NOW"|"WAIT FOR A BETTER DEAL"|"INSUFFICIENT DATA","explanation":"max two short lines"}.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              product: params.name,
              category: params.category,
              currency: params.currencyCode,
              originalPrice: params.originalPrice,
              currentPrice: params.currentPrice,
              discountPercent: discountPct,
              targetBudget: params.targetBudget,
              qualityScoreOutOf10: params.qualityScore,
              store: params.storeName || 'Not specified',
              notes: params.notes || '',
            }),
          },
        ],
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      console.error('[aiVerdictService] HTTP', res.status);
      return {
        configured: true,
        verdict: 'INSUFFICIENT DATA',
        explanation: 'Could not generate a recommendation right now. Please review the price and budget target directly.',
        checkedAt,
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content || '{}';
    const parsed = JSON.parse(rawContent) as { verdict?: string; explanation?: string };

    const validVerdict =
      parsed.verdict === 'BUY NOW' || parsed.verdict === 'WAIT FOR A BETTER DEAL'
        ? parsed.verdict
        : 'INSUFFICIENT DATA';

    return {
      configured: true,
      verdict: validVerdict,
      explanation:
        typeof parsed.explanation === 'string' && parsed.explanation.trim()
          ? parsed.explanation.trim().slice(0, 260)
          : 'Based on the available price and target details, please verify seller reliability before buying.',
      checkedAt,
    };
  } catch (err) {
    console.error('[aiVerdictService] error:', err instanceof Error ? err.message : 'unknown');
    return {
      configured: true,
      verdict: 'INSUFFICIENT DATA',
      explanation: 'Recommendation service is temporarily unavailable. Check the calculated discount and target budget above.',
      checkedAt,
    };
  } finally {
    clearTimeout(timer);
  }
}
