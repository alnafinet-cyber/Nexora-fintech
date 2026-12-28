import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import { apiRequest } from '../lib/api';
import { db } from '../lib/firebase';

export type RiskPreference = 'Safe' | 'Medium' | 'High Risk' | 'Unspecified';

export interface AgentSource {
  url: string;
  title: string;
}

export interface AgentCard {
  kind: 'finance' | 'discount' | 'investment' | 'status';
  title: string;
  subtitle?: string;
  highlights?: Array<{ label: string; value: string }>;
  items?: Array<Record<string, unknown>>;
  disclaimer?: string;
  verifiedAt?: string;
}

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  cards?: AgentCard[];
  sources?: AgentSource[];
  createdAt: string;
}

export interface AgentConversationSummary {
  id: string;
  title: string;
  messageCount: number;
  lastMessagePreview: string;
  createdAt: string;
  updatedAt: string;
}

export interface AgentMemoryPreferences {
  preferredCountry: string;
  preferredCurrency: string;
  language: string;
  riskPreference: RiskPreference;
  financialGoals: string[];
  updatedAt: string;
}

export interface SendAgentMessageResult {
  conversationId: string;
  conversationTitle: string;
  userMessage: AgentMessage;
  assistantMessage: AgentMessage;
}

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function deriveTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'New conversation';
  return clean.length <= 48 ? clean : `${clean.slice(0, 45).trimEnd()}…`;
}

export function defaultAgentMemory(countryCode = 'US', currencyCode = 'USD'): AgentMemoryPreferences {
  return {
    preferredCountry: (countryCode || 'US').toUpperCase().slice(0, 3),
    preferredCurrency: (currencyCode || 'USD').toUpperCase().slice(0, 3),
    language: 'English',
    riskPreference: 'Unspecified',
    financialGoals: [],
    updatedAt: new Date().toISOString(),
  };
}

export async function listAgentConversations(params: {
  userId?: string;
  isFirebaseUser: boolean;
}): Promise<AgentConversationSummary[]> {
  if (params.isFirebaseUser && params.userId) {
    try {
      const q = query(
        collection(db, `users/${params.userId}/aiConversations`),
        where('userId', '==', params.userId),
        orderBy('updatedAt', 'desc'),
        limit(30)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || 'New conversation'),
          messageCount: typeof data.messageCount === 'number' ? data.messageCount : 0,
          lastMessagePreview: String(data.lastMessagePreview || ''),
          createdAt: tsToIso(data.createdAt),
          updatedAt: tsToIso(data.updatedAt),
        };
      });
    } catch {
      // Fallback cleanly to server-side history if Firestore is unavailable/offline
    }
  }
  const res = await apiRequest<{ conversations: AgentConversationSummary[] }>('/api/agent/conversations?limit=30');
  return Array.isArray(res.conversations) ? res.conversations : [];
}

export async function loadAgentConversationMessages(params: {
  userId?: string;
  isFirebaseUser: boolean;
  conversationId: string;
}): Promise<AgentMessage[]> {
  if (params.isFirebaseUser && params.userId) {
    try {
      const q = query(
        collection(db, `users/${params.userId}/aiConversations/${params.conversationId}/messages`),
        where('userId', '==', params.userId),
        orderBy('createdAt', 'asc'),
        limit(100)
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          role: data.role === 'assistant' ? 'assistant' : 'user',
          content: String(data.content || ''),
          cards: Array.isArray(data.cards) ? (data.cards as AgentCard[]) : [],
          sources: Array.isArray(data.sources) ? (data.sources as AgentSource[]) : [],
          createdAt: tsToIso(data.createdAt),
        };
      });
    } catch {
      // Fallback to API below
    }
  }
  const res = await apiRequest<{ conversation?: { messages?: AgentMessage[] } }>(
    `/api/agent/conversations/${encodeURIComponent(params.conversationId)}`
  );
  return Array.isArray(res.conversation?.messages) ? res.conversation.messages : [];
}

export async function deleteAgentConversation(params: {
  userId?: string;
  isFirebaseUser: boolean;
  conversationId: string;
}): Promise<void> {
  if (params.isFirebaseUser && params.userId) {
    try {
      const msgsRef = collection(db, `users/${params.userId}/aiConversations/${params.conversationId}/messages`);
      const snap = await getDocs(query(msgsRef, where('userId', '==', params.userId), limit(100)));
      const batch = writeBatch(db);
      for (const d of snap.docs) {
        batch.delete(d.ref);
      }
      batch.delete(doc(db, `users/${params.userId}/aiConversations/${params.conversationId}`));
      await batch.commit();
      return;
    } catch {
      // Fallback to server API below
    }
  }
  await apiRequest(`/api/agent/conversations/${encodeURIComponent(params.conversationId)}`, {
    method: 'DELETE',
  });
}

export async function loadAgentMemory(params: {
  userId?: string;
  isFirebaseUser: boolean;
  countryCode: string;
  currencyCode: string;
}): Promise<AgentMemoryPreferences> {
  if (params.isFirebaseUser && params.userId) {
    try {
      const ref = doc(db, `users/${params.userId}/aiMemory/preferences`);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const d = snap.data();
        return {
          preferredCountry: String(d.preferredCountry || params.countryCode || 'US'),
          preferredCurrency: String(d.preferredCurrency || params.currencyCode || 'USD'),
          language: String(d.language || 'English'),
          riskPreference: (['Safe', 'Medium', 'High Risk', 'Unspecified'].includes(d.riskPreference)
            ? d.riskPreference
            : 'Unspecified') as RiskPreference,
          financialGoals: Array.isArray(d.financialGoals)
            ? d.financialGoals.map((g) => String(g)).slice(0, 5)
            : [],
          updatedAt: tsToIso(d.updatedAt),
        };
      }
      return defaultAgentMemory(params.countryCode, params.currencyCode);
    } catch {
      // Fallback to server API below
    }
  }
  const res = await apiRequest<{ memory: AgentMemoryPreferences }>('/api/agent/memory');
  return res.memory || defaultAgentMemory(params.countryCode, params.currencyCode);
}

export async function saveAgentMemory(params: {
  userId?: string;
  isFirebaseUser: boolean;
  preferences: Omit<AgentMemoryPreferences, 'updatedAt'>;
}): Promise<AgentMemoryPreferences> {
  const cleanGoals = params.preferences.financialGoals
    .map((g) => g.trim().slice(0, 100))
    .filter(Boolean)
    .slice(0, 5);
  const payload = {
    preferredCountry: params.preferences.preferredCountry.toUpperCase().slice(0, 3),
    preferredCurrency: params.preferences.preferredCurrency.toUpperCase().slice(0, 3),
    language: params.preferences.language.trim().slice(0, 40) || 'English',
    riskPreference: params.preferences.riskPreference,
    financialGoals: cleanGoals,
  };

  if (params.isFirebaseUser && params.userId) {
    try {
      await setDoc(doc(db, `users/${params.userId}/aiMemory/preferences`), {
        userId: params.userId,
        ...payload,
        updatedAt: serverTimestamp(),
      });
      return { ...payload, updatedAt: new Date().toISOString() };
    } catch {
      // Fall through to server API
    }
  }
  const res = await apiRequest<{ memory: AgentMemoryPreferences }>('/api/agent/memory', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
  return res.memory;
}

export async function clearAgentMemory(params: {
  userId?: string;
  isFirebaseUser: boolean;
  countryCode: string;
  currencyCode: string;
}): Promise<AgentMemoryPreferences> {
  if (params.isFirebaseUser && params.userId) {
    try {
      await deleteDoc(doc(db, `users/${params.userId}/aiMemory/preferences`));
      return defaultAgentMemory(params.countryCode, params.currencyCode);
    } catch {
      // Fall through
    }
  }
  const res = await apiRequest<{ memory: AgentMemoryPreferences }>('/api/agent/memory', {
    method: 'DELETE',
  });
  return res.memory || defaultAgentMemory(params.countryCode, params.currencyCode);
}

export async function sendAgentChatMessage(params: {
  userId?: string;
  isFirebaseUser: boolean;
  conversationId?: string;
  message: string;
  history: AgentMessage[];
  memory?: AgentMemoryPreferences | null;
  signal?: AbortSignal;
  timeoutMs?: number;
}): Promise<SendAgentMessageResult> {
  const compactHistory = params.history.slice(-10).map((m) => ({
    role: m.role,
    content: m.content.slice(0, 1200),
  }));

  const response = await apiRequest<{
    conversationId?: string;
    conversationTitle?: string;
    reply: string;
    cards?: AgentCard[];
    sources?: AgentSource[];
    generatedAt: string;
  }>('/api/agent/chat', {
    method: 'POST',
    signal: params.signal,
    timeoutMs: params.timeoutMs,
    body: JSON.stringify({
      message: params.message,
      history: compactHistory,
      conversationId: params.conversationId,
      persistServerSide: !params.isFirebaseUser,
      memory: params.memory || undefined,
    }),
  });

  const nowIso = new Date().toISOString();
  const userMessage: AgentMessage = {
    id: makeId('msg_u'),
    role: 'user',
    content: params.message.trim(),
    createdAt: nowIso,
  };
  const assistantMessage: AgentMessage = {
    id: makeId('msg_a'),
    role: 'assistant',
    content: response.reply,
    cards: Array.isArray(response.cards) ? response.cards : [],
    sources: Array.isArray(response.sources) ? response.sources : [],
    createdAt: response.generatedAt || nowIso,
  };

  const finalConvId = params.conversationId || response.conversationId || makeId('conv');
  const finalTitle = response.conversationTitle || deriveTitle(params.message);

  // Persist Firebase-authenticated chats in the background so offline/slow Firestore never stalls the UI reply
  if (params.isFirebaseUser && params.userId) {
    const uid = params.userId;
    const prevLen = params.history.length;
    void (async () => {
      try {
        const convRef = doc(db, `users/${uid}/aiConversations/${finalConvId}`);
        const convSnap = await getDoc(convRef);
        const prevCount =
          convSnap.exists() && typeof convSnap.data().messageCount === 'number'
            ? convSnap.data().messageCount
            : prevLen;
        const existingTitle = convSnap.exists()
          ? String(convSnap.data().title || finalTitle)
          : finalTitle;

        const batch = writeBatch(db);
        if (!convSnap.exists()) {
          batch.set(convRef, {
            userId: uid,
            title: finalTitle.slice(0, 100),
            lastMessagePreview: assistantMessage.content.slice(0, 160),
            messageCount: 2,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.update(convRef, {
            title: existingTitle.slice(0, 100),
            lastMessagePreview: assistantMessage.content.slice(0, 160),
            messageCount: prevCount + 2,
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, `users/${uid}/aiConversations/${finalConvId}/messages/${userMessage.id}`), {
          userId: uid,
          role: 'user',
          content: userMessage.content.slice(0, 10000),
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, `users/${uid}/aiConversations/${finalConvId}/messages/${assistantMessage.id}`), {
          userId: uid,
          role: 'assistant',
          content: assistantMessage.content.slice(0, 10000),
          cards: (assistantMessage.cards || []).slice(0, 6),
          sources: (assistantMessage.sources || []).slice(0, 12),
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch {
        // Keep conversation active in UI even if Firestore write fails offline
      }
    })();
  }

  return {
    conversationId: finalConvId,
    conversationTitle: finalTitle,
    userMessage,
    assistantMessage,
  };
}
