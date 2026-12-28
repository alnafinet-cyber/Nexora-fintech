import {
  collection,
  deleteDoc,
  doc,
  documentId,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isFirestoreOfflineError,
  OperationType,
} from '../lib/firebase';
import {
  calculateInvestmentSchedule,
  InvestmentCalcInputs,
  sanitizeCalcInputs,
  SavedInvestmentScenario,
} from '../lib/investmentCalculator';

const LOCAL_SCENARIOS_KEY = 'nexora_investment_scenarios_v1';
const MAX_LOCAL_SCENARIOS = 40;
const FIRESTORE_LIST_LIMIT = 30;

function safeScenarioId(prefix = 'scn'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9]/g, '').slice(0, 18)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  if (value && typeof (value as { toDate?: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function loadLocalScenarios(ownerKey: string): SavedInvestmentScenario[] {
  try {
    const raw = localStorage.getItem(LOCAL_SCENARIOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is SavedInvestmentScenario => {
        return Boolean(
          item &&
            typeof item === 'object' &&
            typeof (item as SavedInvestmentScenario).id === 'string' &&
            typeof (item as SavedInvestmentScenario).name === 'string'
        );
      })
      .filter((item) => item.userId === ownerKey || item.userId === 'local')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

function saveLocalScenarios(allItems: SavedInvestmentScenario[]): void {
  try {
    localStorage.setItem(
      LOCAL_SCENARIOS_KEY,
      JSON.stringify(allItems.slice(0, MAX_LOCAL_SCENARIOS))
    );
  } catch {
    // ignore storage quota errors
  }
}

function upsertLocalScenario(scenario: SavedInvestmentScenario): void {
  try {
    const raw = localStorage.getItem(LOCAL_SCENARIOS_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedInvestmentScenario[]) : [];
    const safeList = Array.isArray(parsed) ? parsed : [];
    const filtered = safeList.filter((item) => item && item.id !== scenario.id);
    saveLocalScenarios([scenario, ...filtered]);
  } catch {
    saveLocalScenarios([scenario]);
  }
}

function removeLocalScenario(scenarioId: string): void {
  try {
    const raw = localStorage.getItem(LOCAL_SCENARIOS_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedInvestmentScenario[]) : [];
    const safeList = Array.isArray(parsed) ? parsed : [];
    saveLocalScenarios(safeList.filter((item) => item && item.id !== scenarioId));
  } catch {
    // ignore
  }
}

function canUseFirestore(uid?: string, isFirebaseUser?: boolean): uid is string {
  return Boolean(
    isFirebaseUser &&
      uid &&
      auth.currentUser &&
      auth.currentUser.uid === uid &&
      /^[a-zA-Z0-9_-]{1,128}$/.test(uid)
  );
}

function canWriteFirestore(uid?: string, isFirebaseUser?: boolean): uid is string {
  return canUseFirestore(uid, isFirebaseUser) && auth.currentUser?.emailVerified === true;
}

export interface ScenarioListResponse {
  items: SavedInvestmentScenario[];
  storageMode: 'firestore' | 'local';
  warning?: string;
}

export interface ScenarioMutationResponse {
  item: SavedInvestmentScenario;
  storageMode: 'firestore' | 'local';
  warning?: string;
}

export async function listInvestmentScenarios(
  uid?: string,
  isFirebaseUser?: boolean
): Promise<ScenarioListResponse> {
  const ownerKey = uid || 'local';

  if (!canUseFirestore(uid, isFirebaseUser)) {
    return {
      items: loadLocalScenarios(ownerKey),
      storageMode: 'local',
    };
  }

  const colPath = `users/${uid}/investment_scenarios`;
  try {
    const q = query(
      collection(db, colPath),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      limit(FIRESTORE_LIST_LIMIT)
    );
    const snap = await getDocs(q);
    const items: SavedInvestmentScenario[] = snap.docs.map((d) => {
      const data = d.data();
      const sanitized = sanitizeCalcInputs({
        currency: data.currency,
        initialPrincipal: data.initialPrincipal,
        recurringContribution: data.recurringContribution,
        contributionFrequency: data.contributionFrequency,
        annualStepUpPct: data.annualStepUpPct,
        timeHorizonYears: data.timeHorizonYears,
        expectedAnnualReturnPct: data.expectedAnnualReturnPct,
        compoundingFrequency: data.compoundingFrequency,
        inflationRatePct: data.inflationRatePct,
        expenseRatioPct: data.expenseRatioPct,
        capitalGainsTaxPct: data.capitalGainsTaxPct,
        activeScenario: data.activeScenario,
        template: data.template,
      });

      return {
        ...sanitized,
        id: d.id,
        userId: String(data.userId || uid),
        name: String(data.name || 'Saved Scenario'),
        projectedNominal: Number(data.projectedNominal || 0),
        projectedReal: Number(data.projectedReal || 0),
        totalInvested: Number(data.totalInvested || 0),
        effectiveCagrPct: Number(data.effectiveCagrPct || 0),
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
        source: 'firestore',
      };
    });

    // Also include any locally-cached offline drafts not yet synced
    const localDrafts = loadLocalScenarios(uid).filter((l) => l.source === 'local');
    const seen = new Set(items.map((i) => i.id));
    const merged = [...items, ...localDrafts.filter((d) => !seen.has(d.id))];

    return {
      items: merged,
      storageMode: 'firestore',
      warning:
        auth.currentUser?.emailVerified === false
          ? 'Verify your email address to enable cloud saving for new scenarios. Local device storage is active.'
          : undefined,
    };
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      return {
        items: loadLocalScenarios(ownerKey),
        storageMode: 'local',
        warning: 'You appear offline. Showing locally saved scenarios until connection resumes.',
      };
    }
    try {
      handleFirestoreError(err, OperationType.LIST, colPath);
    } catch {
      // Fallback cleanly to local scenarios while surfacing a clear banner
    }
    return {
      items: loadLocalScenarios(ownerKey),
      storageMode: 'local',
      warning: 'Could not sync scenarios from cloud storage right now. Showing local saved scenarios.',
    };
  }
}

export async function saveInvestmentScenario(
  name: string,
  rawInputs: InvestmentCalcInputs,
  uid?: string,
  isFirebaseUser?: boolean
): Promise<ScenarioMutationResponse> {
  const trimmedName = name.trim().slice(0, 120);
  if (!trimmedName) {
    throw new Error('Please enter a name for this scenario.');
  }

  const sanitized = sanitizeCalcInputs(rawInputs);
  const calc = calculateInvestmentSchedule(sanitized);
  const scenarioId = safeScenarioId('scn');
  const nowIso = new Date().toISOString();
  const ownerKey = uid || 'local';

  const localItem: SavedInvestmentScenario = {
    ...sanitized,
    id: scenarioId,
    userId: ownerKey,
    name: trimmedName,
    projectedNominal: Math.max(0, calc.projectedNominalValue),
    projectedReal: Math.max(0, calc.projectedRealValue),
    totalInvested: Math.max(0, calc.totalInvested),
    effectiveCagrPct: calc.effectiveCagrPct,
    createdAt: nowIso,
    updatedAt: nowIso,
    source: 'local',
  };

  if (!canWriteFirestore(uid, isFirebaseUser)) {
    upsertLocalScenario(localItem);
    const reason = canUseFirestore(uid, isFirebaseUser)
      ? 'Saved locally. Verify your email address to sync scenarios to the cloud.'
      : 'Saved locally on this device. Sign in to sync scenarios to the cloud.';
    return {
      item: localItem,
      storageMode: 'local',
      warning: reason,
    };
  }

  const docPath = `users/${uid}/investment_scenarios/${scenarioId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'investment_scenarios', scenarioId), {
      userId: uid,
      name: trimmedName,
      template: sanitized.template,
      currency: sanitized.currency,
      initialPrincipal: sanitized.initialPrincipal,
      recurringContribution: sanitized.recurringContribution,
      contributionFrequency: sanitized.contributionFrequency,
      annualStepUpPct: sanitized.annualStepUpPct,
      timeHorizonYears: sanitized.timeHorizonYears,
      expectedAnnualReturnPct: sanitized.expectedAnnualReturnPct,
      compoundingFrequency: sanitized.compoundingFrequency,
      inflationRatePct: sanitized.inflationRatePct,
      expenseRatioPct: sanitized.expenseRatioPct,
      capitalGainsTaxPct: sanitized.capitalGainsTaxPct,
      activeScenario: sanitized.activeScenario,
      projectedNominal: Math.min(100_000_000_000_000, Math.max(0, calc.projectedNominalValue)),
      projectedReal: Math.min(100_000_000_000_000, Math.max(0, calc.projectedRealValue)),
      totalInvested: Math.min(100_000_000_000_000, Math.max(0, calc.totalInvested)),
      effectiveCagrPct: Math.min(200, Math.max(-100, calc.effectiveCagrPct)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return {
      item: { ...localItem, source: 'firestore' },
      storageMode: 'firestore',
    };
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      upsertLocalScenario(localItem);
      return {
        item: localItem,
        storageMode: 'local',
        warning: 'Offline mode: scenario saved locally on this device.',
      };
    }
    try {
      handleFirestoreError(err, OperationType.CREATE, docPath);
    } catch {
      // Save locally so user work is never lost, and surface warning
    }
    upsertLocalScenario(localItem);
    return {
      item: localItem,
      storageMode: 'local',
      warning: 'Cloud save unavailable; scenario was saved locally on this device.',
    };
  }
}

export async function deleteInvestmentScenario(
  scenario: SavedInvestmentScenario,
  uid?: string,
  isFirebaseUser?: boolean
): Promise<void> {
  if (scenario.source === 'local' || !canWriteFirestore(uid, isFirebaseUser)) {
    removeLocalScenario(scenario.id);
    return;
  }

  const docPath = `users/${uid}/investment_scenarios/${scenario.id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'investment_scenarios', scenario.id));
    removeLocalScenario(scenario.id);
  } catch (err) {
    if (isFirestoreOfflineError(err)) {
      removeLocalScenario(scenario.id);
      throw new Error('You appear offline. Cloud deletion will need to be retried once connected.');
    }
    handleFirestoreError(err, OperationType.DELETE, docPath);
  }
}
