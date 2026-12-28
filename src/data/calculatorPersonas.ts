export type CalcPersonaId = 'student' | 'part-time' | 'job-holder' | 'professional';
export type CalcPeriod = 'monthly' | 'weekly' | 'daily';

export interface IncomeFieldItem {
  id: string;
  label: string;
  amount: number;
}

export interface ExpenseCategoryItem {
  id: string;
  name: string;
  amount: number;
  color: string;
  isCustom?: boolean;
}

export interface QuickAddPreset {
  name: string;
  color: string;
}

export interface CalcPersonaConfig {
  id: CalcPersonaId;
  label: string;
  shortLabel: string;
  tagline: string;
  incomeFields: Array<{ id: string; label: string; baseUsd: number }>;
  expenseCategories: Array<{ id: string; name: string; baseUsd: number; color: string }>;
  quickAdds: QuickAddPreset[];
  recommendedSavingsPct: number;
}

export const CATEGORY_COLOR_PALETTE: readonly string[] = [
  '#10B981', // Emerald
  '#3B82F6', // Sapphire
  '#F59E0B', // Amber
  '#F43F5E', // Coral Red
  '#8B5CF6', // Violet
  '#14B8A6', // Teal
  '#FB923C', // Tangerine
  '#0EA5E9', // Sky Blue
  '#EC4899', // Rose
  '#84CC16', // Lime
  '#6366F1', // Indigo
  '#64748B', // Slate
] as const;

export const CURRENCY_SCALE_MAP: Record<string, number> = {
  USD: 1,
  GBP: 0.8,
  EUR: 0.9,
  CAD: 1.35,
  AUD: 1.5,
  BDT: 25,
  INR: 20,
  PKR: 50,
  NPR: 30,
  LKR: 60,
  JPY: 150,
  KRW: 1300,
  AED: 3.6,
  SAR: 3.7,
};

function scaleAmount(baseUsd: number, currencyCode: string): number {
  const code = (currencyCode || 'USD').toUpperCase();
  const mult = CURRENCY_SCALE_MAP[code] ?? 1;
  const raw = baseUsd * mult;
  if (raw === 0) return 0;
  if (raw >= 10000) return Math.round(raw / 500) * 500;
  if (raw >= 1000) return Math.round(raw / 100) * 100;
  if (raw >= 100) return Math.round(raw / 10) * 10;
  return Math.round(raw);
}

export const PERSONA_CONFIGS: readonly CalcPersonaConfig[] = [
  {
    id: 'student',
    label: 'Student',
    shortLabel: 'Student',
    tagline: 'Track pocket money, tuition, hostel rent, food, books & daily study costs.',
    incomeFields: [
      { id: 'allowance', label: 'Family Allowance', baseUsd: 350 },
      { id: 'scholarship', label: 'Scholarship / Stipend', baseUsd: 120 },
      { id: 'tuition_job', label: 'Tutoring / Side Job', baseUsd: 130 },
    ],
    expenseCategories: [
      { id: 'stu_tuition', name: 'Tuition & Fees', baseUsd: 140, color: '#3B82F6' },
      { id: 'stu_hostel', name: 'Hostel / Room Rent', baseUsd: 120, color: '#10B981' },
      { id: 'stu_food', name: 'Food & Canteen', baseUsd: 95, color: '#F59E0B' },
      { id: 'stu_transport', name: 'Bus & Transport', baseUsd: 35, color: '#8B5CF6' },
      { id: 'stu_books', name: 'Books & Stationery', baseUsd: 30, color: '#14B8A6' },
      { id: 'stu_internet', name: 'Phone & Internet', baseUsd: 20, color: '#0EA5E9' },
      { id: 'stu_hangout', name: 'Hangouts & Fun', baseUsd: 35, color: '#F43F5E' },
    ],
    quickAdds: [
      { name: 'Coaching', color: '#6366F1' },
      { name: 'Printing & Notes', color: '#84CC16' },
      { name: 'Coffee & Snacks', color: '#FB923C' },
      { name: 'Gym', color: '#EC4899' },
      { name: 'Health / Medicine', color: '#64748B' },
      { name: 'Charity / Zakat', color: '#14B8A6' },
    ],
    recommendedSavingsPct: 15,
  },
  {
    id: 'part-time',
    label: 'Part-Time Job',
    shortLabel: 'Part-Time',
    tagline: 'Balance hourly wages, tips, shared rent, study expenses & weekly savings.',
    incomeFields: [
      { id: 'wages', label: 'Part-Time Wages', baseUsd: 950 },
      { id: 'tips', label: 'Tips / Extra Shifts', baseUsd: 180 },
      { id: 'support', label: 'Other Support', baseUsd: 120 },
    ],
    expenseCategories: [
      { id: 'pt_rent', name: 'Shared Room / Rent', baseUsd: 380, color: '#10B981' },
      { id: 'pt_food', name: 'Groceries & Meals', baseUsd: 220, color: '#F59E0B' },
      { id: 'pt_commute', name: 'Commute & Transit', baseUsd: 95, color: '#8B5CF6' },
      { id: 'pt_study', name: 'Classes & Courses', baseUsd: 120, color: '#3B82F6' },
      { id: 'pt_phone', name: 'Phone & Wi-Fi', baseUsd: 55, color: '#0EA5E9' },
      { id: 'pt_personal', name: 'Clothes & Personal', baseUsd: 90, color: '#F43F5E' },
    ],
    quickAdds: [
      { name: 'Work Uniform', color: '#6366F1' },
      { name: 'Gym', color: '#EC4899' },
      { name: 'Streaming', color: '#FB923C' },
      { name: 'Emergency Fund', color: '#14B8A6' },
      { name: 'Gifts', color: '#84CC16' },
    ],
    recommendedSavingsPct: 18,
  },
  {
    id: 'job-holder',
    label: 'Job Holder',
    shortLabel: 'Job Holder',
    tagline: 'Plan monthly salary, bills, family support, loans/EMI & long-term savings.',
    incomeFields: [
      { id: 'salary', label: 'Monthly Salary', baseUsd: 3200 },
      { id: 'bonus', label: 'Bonus / Overtime', baseUsd: 300 },
      { id: 'side', label: 'Other Income', baseUsd: 200 },
    ],
    expenseCategories: [
      { id: 'jh_rent', name: 'Housing / Rent', baseUsd: 1050, color: '#10B981' },
      { id: 'jh_groceries', name: 'Groceries & Dining', baseUsd: 480, color: '#F59E0B' },
      { id: 'jh_utilities', name: 'Utilities & Bills', baseUsd: 210, color: '#0EA5E9' },
      { id: 'jh_transport', name: 'Transport / Fuel', baseUsd: 220, color: '#8B5CF6' },
      { id: 'jh_family', name: 'Family Support', baseUsd: 320, color: '#14B8A6' },
      { id: 'jh_emi', name: 'Loan / EMI', baseUsd: 280, color: '#F43F5E' },
      { id: 'jh_health', name: 'Health & Insurance', baseUsd: 160, color: '#3B82F6' },
    ],
    quickAdds: [
      { name: 'Subscriptions', color: '#FB923C' },
      { name: 'Shopping', color: '#EC4899' },
      { name: 'Travel', color: '#6366F1' },
      { name: 'Parents', color: '#84CC16' },
      { name: 'Charity / Zakat', color: '#64748B' },
    ],
    recommendedSavingsPct: 20,
  },
  {
    id: 'professional',
    label: 'Professional',
    shortLabel: 'Pro / Freelance',
    tagline: 'Manage retainers, software tools, taxes, workspace costs & net take-home.',
    incomeFields: [
      { id: 'primary', label: 'Primary Retainers', baseUsd: 4800 },
      { id: 'freelance', label: 'Projects / Consulting', baseUsd: 1400 },
      { id: 'passive', label: 'Passive / Other', baseUsd: 400 },
    ],
    expenseCategories: [
      { id: 'pr_workspace', name: 'Home Office / Rent', baseUsd: 1450, color: '#10B981' },
      { id: 'pr_taxes', name: 'Tax Reserve', baseUsd: 980, color: '#F43F5E' },
      { id: 'pr_software', name: 'Software & Tools', baseUsd: 240, color: '#3B82F6' },
      { id: 'pr_living', name: 'Food & Living', baseUsd: 620, color: '#F59E0B' },
      { id: 'pr_travel', name: 'Travel & Commute', baseUsd: 320, color: '#8B5CF6' },
      { id: 'pr_marketing', name: 'Client & Growth', baseUsd: 260, color: '#14B8A6' },
      { id: 'pr_health', name: 'Health & Wellness', baseUsd: 220, color: '#0EA5E9' },
    ],
    quickAdds: [
      { name: 'Gear & Hardware', color: '#6366F1' },
      { name: 'Accounting', color: '#64748B' },
      { name: 'Courses & Books', color: '#84CC16' },
      { name: 'Team / Assistant', color: '#FB923C' },
      { name: 'Insurance', color: '#EC4899' },
    ],
    recommendedSavingsPct: 25,
  },
] as const;

export function getPersonaConfig(id: CalcPersonaId): CalcPersonaConfig {
  return PERSONA_CONFIGS.find((p) => p.id === id) || PERSONA_CONFIGS[0];
}

export function buildDefaultPersonaState(
  personaId: CalcPersonaId,
  currencyCode: string
): {
  incomes: IncomeFieldItem[];
  categories: ExpenseCategoryItem[];
} {
  const cfg = getPersonaConfig(personaId);
  return {
    incomes: cfg.incomeFields.map((f) => ({
      id: f.id,
      label: f.label,
      amount: scaleAmount(f.baseUsd, currencyCode),
    })),
    categories: cfg.expenseCategories.map((c) => ({
      id: c.id,
      name: c.name,
      amount: scaleAmount(c.baseUsd, currencyCode),
      color: c.color,
      isCustom: false,
    })),
  };
}

export function getNextAvailableColor(existingColors: string[]): string {
  const used = new Set(existingColors.map((c) => c.toUpperCase()));
  for (const color of CATEGORY_COLOR_PALETTE) {
    if (!used.has(color.toUpperCase())) return color;
  }
  return CATEGORY_COLOR_PALETTE[existingColors.length % CATEGORY_COLOR_PALETTE.length];
}

export function getPeriodDays(period: CalcPeriod): number {
  if (period === 'weekly') return 7;
  if (period === 'daily') return 1;
  return 30;
}

export function getPeriodLabel(period: CalcPeriod): string {
  if (period === 'weekly') return 'Weekly';
  if (period === 'daily') return 'Daily';
  return 'Monthly';
}
