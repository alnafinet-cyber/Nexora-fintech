import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AGENT_LIMITS,
  buildDefaultMemory,
  deriveConversationTitle,
  isValidConversationId,
  sanitizeMemoryPatch,
  sanitizeText,
  type AgentMemoryPreferences,
} from './agent-validation.ts';

export interface StoredAgentSource {
  url: string;
  title: string;
}

export interface StoredAgentCard {
  kind: 'finance' | 'discount' | 'investment' | 'status';
  title: string;
  subtitle?: string;
  highlights?: Array<{ label: string; value: string }>;
  items?: Array<Record<string, unknown>>;
  disclaimer?: string;
  verifiedAt?: string;
}

export interface StoredAgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  cards?: StoredAgentCard[];
  sources?: StoredAgentSource[];
  createdAt: string;
}

export interface StoredAgentConversation {
  id: string;
  userId: string;
  title: string;
  messages: StoredAgentMessage[];
  createdAt: string;
  updatedAt: string;
}

interface AgentStoreShape {
  conversations: StoredAgentConversation[];
  memories: Record<string, AgentMemoryPreferences>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const AGENT_STORE_PATH = path.resolve(DATA_DIR, 'nexora-agent-store.json');

const EMPTY_AGENT_STORE: AgentStoreShape = {
  conversations: [],
  memories: {},
};

function ensureAgentStoreFile(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
  if (!fs.existsSync(AGENT_STORE_PATH)) {
    fs.writeFileSync(AGENT_STORE_PATH, JSON.stringify(EMPTY_AGENT_STORE, null, 2), { mode: 0o600 });
  }
}

function readAgentStore(): AgentStoreShape {
  ensureAgentStoreFile();
  try {
    const raw = fs.readFileSync(AGENT_STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<AgentStoreShape>;
    return {
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      memories:
        parsed.memories && typeof parsed.memories === 'object' && !Array.isArray(parsed.memories)
          ? parsed.memories
          : {},
    };
  } catch {
    return { conversations: [], memories: {} };
  }
}

function writeAgentStore(store: AgentStoreShape): void {
  ensureAgentStoreFile();
  const tmpPath = path.resolve(DATA_DIR, `nexora-agent.${crypto.randomBytes(6).toString('hex')}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid agent store path');
  }
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), { mode: 0o600 });
  fs.renameSync(tmpPath, AGENT_STORE_PATH);
}

export interface AgentConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
}

export function listUserConversations(
  userId: string,
  limit = 30
): AgentConversationSummary[] {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
  const store = readAgentStore();
  return store.conversations
    .filter((c) => c.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, safeLimit)
    .map((c) => {
      const last = c.messages[c.messages.length - 1];
      return {
        id: c.id,
        title: c.title,
        messageCount: c.messages.length,
        lastMessagePreview: last ? sanitizeText(last.content, 110) : '',
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      };
    });
}

export function getUserConversation(
  userId: string,
  conversationId: string
): StoredAgentConversation | null {
  if (!isValidConversationId(conversationId)) return null;
  const store = readAgentStore();
  const found = store.conversations.find((c) => c.id === conversationId && c.userId === userId);
  return found ?? null;
}

export function createUserConversation(
  userId: string,
  title?: string
): StoredAgentConversation {
  const store = readAgentStore();
  const now = new Date().toISOString();
  const conv: StoredAgentConversation = {
    id: `conv_${crypto.randomBytes(8).toString('hex')}`,
    userId,
    title: sanitizeText(title, 80) || 'New conversation',
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
  store.conversations.unshift(conv);

  // Enforce per-user conversation cap
  const mine = store.conversations
    .filter((c) => c.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  if (mine.length > AGENT_LIMITS.MAX_CONVERSATIONS_PER_USER) {
    const keepIds = new Set(mine.slice(0, AGENT_LIMITS.MAX_CONVERSATIONS_PER_USER).map((m) => m.id));
    store.conversations = store.conversations.filter((c) => c.userId !== userId || keepIds.has(c.id));
  }

  writeAgentStore(store);
  return conv;
}

export function appendConversationTurn(
  userId: string,
  conversationId: string | undefined,
  userText: string,
  assistantReply: string,
  cards: StoredAgentCard[],
  sources: StoredAgentSource[]
): StoredAgentConversation {
  const store = readAgentStore();
  const now = new Date().toISOString();

  let conv =
    conversationId && isValidConversationId(conversationId)
      ? store.conversations.find((c) => c.id === conversationId && c.userId === userId)
      : undefined;

  if (!conv) {
    conv = {
      id: `conv_${crypto.randomBytes(8).toString('hex')}`,
      userId,
      title: deriveConversationTitle(userText),
      messages: [],
      createdAt: now,
      updatedAt: now,
    };
    store.conversations.unshift(conv);
  } else if (conv.messages.length === 0 || conv.title === 'New conversation') {
    conv.title = deriveConversationTitle(userText);
  }

  conv.messages.push(
    {
      id: `msg_${crypto.randomBytes(6).toString('hex')}`,
      role: 'user',
      content: sanitizeText(userText, AGENT_LIMITS.MAX_MESSAGE_LENGTH),
      createdAt: now,
    },
    {
      id: `msg_${crypto.randomBytes(6).toString('hex')}`,
      role: 'assistant',
      content: sanitizeText(assistantReply, 8000),
      cards: cards.slice(0, 6),
      sources: sources.slice(0, 12),
      createdAt: new Date().toISOString(),
    }
  );

  if (conv.messages.length > AGENT_LIMITS.MAX_MESSAGES_PER_CONVERSATION) {
    conv.messages = conv.messages.slice(-AGENT_LIMITS.MAX_MESSAGES_PER_CONVERSATION);
  }
  conv.updatedAt = new Date().toISOString();

  // Keep per-user cap bounded
  const mine = store.conversations
    .filter((c) => c.userId === userId)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  if (mine.length > AGENT_LIMITS.MAX_CONVERSATIONS_PER_USER) {
    const keepIds = new Set(mine.slice(0, AGENT_LIMITS.MAX_CONVERSATIONS_PER_USER).map((m) => m.id));
    store.conversations = store.conversations.filter((c) => c.userId !== userId || keepIds.has(c.id));
  }

  writeAgentStore(store);
  return conv;
}

export function deleteUserConversation(userId: string, conversationId: string): boolean {
  if (!isValidConversationId(conversationId)) return false;
  const store = readAgentStore();
  const before = store.conversations.length;
  store.conversations = store.conversations.filter(
    (c) => !(c.id === conversationId && c.userId === userId)
  );
  if (store.conversations.length === before) return false;
  writeAgentStore(store);
  return true;
}

export function getUserAgentMemory(
  userId: string,
  fallbackCountry = 'US',
  fallbackCurrency = 'USD'
): AgentMemoryPreferences {
  const store = readAgentStore();
  const existing = store.memories[userId];
  if (!existing) {
    return buildDefaultMemory(fallbackCountry, fallbackCurrency);
  }
  return {
    ...buildDefaultMemory(fallbackCountry, fallbackCurrency),
    ...existing,
  };
}

export function updateUserAgentMemory(
  userId: string,
  rawPatch: unknown,
  fallbackCountry = 'US',
  fallbackCurrency = 'USD'
): AgentMemoryPreferences {
  const store = readAgentStore();
  const current = store.memories[userId] || buildDefaultMemory(fallbackCountry, fallbackCurrency);
  const patch = sanitizeMemoryPatch(rawPatch, fallbackCountry, fallbackCurrency);
  const updated: AgentMemoryPreferences = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  store.memories[userId] = updated;
  writeAgentStore(store);
  return updated;
}

export function clearUserAgentMemory(userId: string): void {
  const store = readAgentStore();
  if (store.memories[userId]) {
    delete store.memories[userId];
    writeAgentStore(store);
  }
}
