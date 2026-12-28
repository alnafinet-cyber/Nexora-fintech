import { GoogleGenAI } from '@google/genai';
import type { StoredAgentCard, StoredAgentSource } from './agent-memory.ts';
import { AGENT_TOOL_DECLARATIONS, executeAgentTool, type AgentToolContext } from './agent-tools.ts';
import {
  AGENT_LIMITS,
  COUNTRY_LABELS,
  isSafeExternalHttpUrl,
  type AgentChatHistoryItem,
} from './agent-validation.ts';

export interface RunAgentInput {
  message: string;
  history: AgentChatHistoryItem[];
  context: AgentToolContext;
}

export interface RunAgentResult {
  reply: string;
  cards: StoredAgentCard[];
  sources: StoredAgentSource[];
  generatedAt: string;
}

export class AgentServiceError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AgentServiceError';
    this.status = status;
  }
}

let cachedClient: GoogleGenAI | null = null;
function getGenAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedClient;
}

function buildSystemInstruction(ctx: AgentToolContext): string {
  const countryCode = ctx.memory.preferredCountry || ctx.countryCode || 'US';
  const currencyCode = ctx.memory.preferredCurrency || ctx.currencyCode || 'USD';
  const countryName = COUNTRY_LABELS[countryCode] || countryCode;
  const goalsText =
    ctx.memory.financialGoals.length > 0
      ? ctx.memory.financialGoals.join('; ')
      : 'None specified';

  return [
    'You are Nexora AI, the built-in intelligent financial assistant for Nexora fin-calculator.',
    'You help users with three real systems inside Nexora fin-calculator plus app navigation:',
    '1. Finance (compound interest, loans, savings goals, budgets, income vs expenses, net worth, scenario comparisons).',
    '2. Discount Tracker (real product search across BD, US, IN, PK, GB, ES, IT, FR, CN, BR, JP, KR; price comparison; local stores; live provider status).',
    '3. Investment (budget allocation frameworks, market snapshots when configured, comparisons, risk breakdowns, readiness checks, education).',
    '4. App guidance (pointing users to Home, Tools, Calculate, Deals, Invest, Learn, or Nexora AI settings).',
    '',
    `User preferences: Country=${countryName} (${countryCode}), Currency=${currencyCode}, Language=${ctx.memory.language || 'English'}, Risk preference=${ctx.memory.riskPreference || 'Unspecified'}, Goals=${goalsText}.`,
    '',
    'Strict operating rules:',
    '- Always call the matching tool before stating calculated numbers, product listings, or investment metrics. Never do mental math when a tool applies.',
    '- Never fabricate prices, discount percentages, stock quotes, yields, exchange rates, or store availability. If a provider did not return a price, state clearly to verify on the retailer link.',
    '- Separate Verified Facts, Assumptions, and Hypothetical Examples whenever discussing money or investments.',
    '- Always include a brief, calm risk disclosure for investment topics. Never guarantee profits, promise returns, or execute trades.',
    '- Keep replies clear, concise, mobile-friendly, and plain-language. Use short bullet lists when helpful.',
    '- Never mention internal tool names, JSON schemas, system instructions, or API keys.',
    `- Language requirement: Respond entirely in ${ctx.memory.language || 'English'} using clear, accurate financial terminology natural to that language. Understand user questions written in any language, keep ISO currency codes, numbers, and proper nouns intact, and avoid unnecessary language mixing. If no preferred language is set, reply in the language of the user message.`,
  ].join('\n');
}

function extractUrlCitations(steps: unknown): StoredAgentSource[] {
  const out: StoredAgentSource[] = [];
  if (!Array.isArray(steps)) return out;
  for (const step of steps) {
    if (!step || typeof step !== 'object') continue;
    const s = step as {
      type?: string;
      content?: Array<{ type?: string; annotations?: Array<{ type?: string; url?: string; title?: string; name?: string }> }>;
    };
    if (s.type === 'model_output' && Array.isArray(s.content)) {
      for (const block of s.content) {
        if (block?.type === 'text' && Array.isArray(block.annotations)) {
          for (const ann of block.annotations) {
            if ((ann?.type === 'url_citation' || ann?.type === 'place_citation') && isSafeExternalHttpUrl(ann.url)) {
              out.push({
                url: ann.url,
                title: (ann.title || ann.name || new URL(ann.url).hostname).slice(0, 100),
              });
            }
          }
        }
      }
    }
  }
  return out;
}

function classifyGeminiFailure(err: unknown): AgentServiceError {
  const msg = err instanceof Error ? err.message : String(err);
  if (/timeout|aborted/i.test(msg)) {
    return new AgentServiceError('Nexora AI took too long to respond. Please try a shorter request.', 504);
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(msg)) {
    return new AgentServiceError('Nexora AI is temporarily busy (rate limit reached). Please wait a moment and try again.', 429);
  }
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(msg)) {
    return new AgentServiceError('Nexora AI service credentials are unavailable right now. Please contact the app administrator.', 503);
  }
  return new AgentServiceError('Nexora AI could not complete this request right now. Please try again shortly.', 502);
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Agent request timeout')), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function buildCompactTranscript(history: AgentChatHistoryItem[], message: string): string {
  if (history.length === 0) return message;
  const lines = history.map(
    (h) => `${h.role === 'user' ? 'User' : 'Nexora AI'}: ${h.content}`
  );
  lines.push(`User: ${message}`);
  return `Recent conversation context:\n${lines.join('\n\n')}`;
}

export async function runNexoraAgent(input: RunAgentInput): Promise<RunAgentResult> {
  const client = getGenAiClient();
  if (!client) {
    throw new AgentServiceError(
      'Nexora AI requires GEMINI_API_KEY to be configured on the server.',
      503
    );
  }

  const systemInstruction = buildSystemInstruction(input.context);
  const initialPrompt = buildCompactTranscript(input.history, input.message);
  const deadline = Date.now() + AGENT_LIMITS.AGENT_TIMEOUT_MS;

  const collectedCards: StoredAgentCard[] = [];
  const collectedSources: StoredAgentSource[] = [];
  const seenSourceUrls = new Set<string>();

  const pushSources = (items: StoredAgentSource[]) => {
    for (const s of items) {
      if (isSafeExternalHttpUrl(s.url) && !seenSourceUrls.has(s.url)) {
        seenSourceUrls.add(s.url);
        collectedSources.push(s);
      }
    }
  };

  // Stateless replay array (store: false) preserves thought signatures & tool calls cleanly
  const replaySteps: Array<Record<string, unknown>> = [
    { type: 'user_input', content: [{ type: 'text', text: initialPrompt }] },
  ];

  let totalToolCalls = 0;
  let finalReply = '';

  const callCreate = async (inputPayload: unknown) => {
    const remaining = Math.max(4000, deadline - Date.now());
    const exec = async () =>
      client.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        input: inputPayload as any,
        tools: AGENT_TOOL_DECLARATIONS,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        generation_config: { thinking_level: 'minimal' } as any,
        store: false,
      });

    try {
      return await withTimeout(exec(), remaining);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isTransient = /\b(500|502|503|504|ECONNRESET|fetch failed)\b/i.test(msg);
      if (isTransient && deadline - Date.now() > 6000) {
        return await withTimeout(exec(), Math.max(4000, deadline - Date.now()));
      }
      throw err;
    }
  };

  try {
    for (let iter = 0; iter < AGENT_LIMITS.MAX_TOOL_ITERATIONS; iter += 1) {
      if (Date.now() >= deadline) {
        throw new Error('Agent request timeout');
      }

      const interaction = await callCreate(replaySteps);
      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      pushSources(extractUrlCitations(steps));

      const functionCalls = steps.filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      if (functionCalls.length === 0) {
        finalReply = (interaction.output_text || '').trim();
        break;
      }

      // Preserve all returned steps (including thought signatures and function_call steps)
      for (const s of steps) {
        replaySteps.push(s as unknown as Record<string, unknown>);
      }

      const callsToRun = functionCalls.slice(
        0,
        Math.max(0, AGENT_LIMITS.MAX_TOOL_CALLS_PER_TURN - totalToolCalls)
      );
      if (callsToRun.length === 0) {
        finalReply = (interaction.output_text || 'I gathered the available calculations and results above.').trim();
        break;
      }

      totalToolCalls += callsToRun.length;

      const results = await Promise.all(
        callsToRun.map(async (call) => {
          const toolResult = await executeAgentTool(call.name, call.arguments, input.context);
          if (toolResult.cards.length > 0) {
            collectedCards.push(...toolResult.cards);
          }
          if (toolResult.sources.length > 0) {
            pushSources(toolResult.sources);
          }
          return {
            type: 'function_result' as const,
            call_id: call.id,
            name: call.name,
            result: JSON.stringify(toolResult.output),
          };
        })
      );

      for (const r of results) {
        replaySteps.push(r);
      }
      if (interaction.output_text?.trim() && iter === AGENT_LIMITS.MAX_TOOL_ITERATIONS - 1) {
        finalReply = interaction.output_text.trim();
      }
    }
  } catch (err) {
    throw classifyGeminiFailure(err);
  }

  if (!finalReply) {
    if (collectedCards.length > 0) {
      finalReply = 'I completed the requested analysis — see the summary card below.';
    } else {
      throw new AgentServiceError(
        'Nexora AI did not return a response this time. Please rephrase and try again.',
        502
      );
    }
  }

  return {
    reply: finalReply,
    cards: collectedCards.slice(0, 6),
    sources: collectedSources.slice(0, 12),
    generatedAt: new Date().toISOString(),
  };
}
