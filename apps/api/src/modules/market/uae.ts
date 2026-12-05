import { BadRequestException } from '@nestjs/common';

export const DUBAI_AREAS = ['Dubai Marina', 'Downtown Dubai', 'JVC', 'Jumeirah Village Circle', 'Business Bay', 'Dubai Creek Harbour', 'Palm Jumeirah', 'Al Furjan', 'Dubai Hills', 'Meydan', 'Dubai South', 'Jumeirah', 'DAMAC Hills'];
export const LANGUAGES = ['en', 'ar', 'hi'] as const;
export type BuyerLanguage = typeof LANGUAGES[number];

export function normalizePhone(raw: string): string {
  const input = raw.trim();
  let digits = input.replace(/\D/g, '');
  if (input.startsWith('00')) digits = digits.slice(2);
  if (/^05\d{8}$/.test(digits)) digits = `971${digits.slice(1)}`;
  else if (/^5\d{8}$/.test(digits)) digits = `971${digits}`;
  if (!/^\d{8,15}$/.test(digits)) throw new BadRequestException('Enter a valid UAE or international phone number.');
  return `+${digits}`;
}

/** Currency-qualified amounts only: bedroom counts, dates and years are not budgets. */
export function parseAedBudget(text: string): { budget: string; budgetMin: number; budgetMax: number } | undefined {
  const clean = text.replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[०-९]/g, d => String('०१२३४५६७८९'.indexOf(d)));
  const scale = (unit = '') => /^(million|mn|m)$/i.test(unit) ? 1_000_000 : /^(thousand|k)$/i.test(unit) ? 1_000 : 1;
  const range = clean.match(/(?:AED\s*|Dhs?\.?\s*)?(\d[\d,]*(?:\.\d+)?)\s*(million|mn|m|thousand|k)?\s*(?:-|–|to)\s*(\d[\d,]*(?:\.\d+)?)\s*(million|mn|m|thousand|k)\b/i);
  const pattern = /(?:AED\s*|Dhs?\.?\s*|dirhams?\s*)(\d[\d,]*(?:\.\d+)?)(?:\s*(million|mn|m|thousand|k)\b)?|(\d[\d,]*(?:\.\d+)?)(?:\s*(million|mn|m|thousand|k)\b)(?:\s*(?:AED|Dhs?\.?|dirhams?))?|(\d[\d,]*(?:\.\d+)?)\s*(?:AED|Dhs?\.?|dirhams?)\b/gi;
  let values = range ? [Number(range[1].replace(/,/g, '')) * scale(range[2] || range[4]), Number(range[3].replace(/,/g, '')) * scale(range[4])] : [...clean.matchAll(pattern)].map(m => Number((m[1] || m[3] || m[5]).replace(/,/g, '')) * scale(m[2] || m[4]));
  if (!values.length) {
    const plain = clean.match(/\bbudget\s*(?:is|of|:|around|under|up to)?\s*(\d[\d,]{3,})/i);
    if (plain) values = [Number(plain[1].replace(/,/g, ''))];
  }
  values = values.filter(n => Number.isFinite(n) && n > 0);
  if (!values.length) return undefined;
  const budgetMin = Math.min(...values), budgetMax = Math.max(...values);
  return { budget: budgetMin === budgetMax ? `AED ${budgetMax.toLocaleString('en-AE')}` : `AED ${budgetMin.toLocaleString('en-AE')}–${budgetMax.toLocaleString('en-AE')}`, budgetMin, budgetMax };
}

/** Explicit IDs always win. A project supplied with another tenant is rejected. */
export async function resolveUaeProject(prisma: any, tenantId?: string, projectId?: string, text = ''): Promise<{tenantId: string; projectId?: string}> {
  if (projectId) {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project || (tenantId && project.tenantId !== tenantId)) throw new BadRequestException('Project does not belong to the selected developer.');
    return { tenantId: project.tenantId, projectId: project.id };
  }
  const tenants: any[] = await prisma.tenant.findMany({ orderBy: { createdAt: 'asc' } });
  const lower = text.toLowerCase();
  const tenant = tenantId ? tenants.find(t => t.id === tenantId) : tenants.find(t => lower.includes(t.slug) || lower.includes(t.name.toLowerCase())) || tenants[0];
  if (!tenant) throw new BadRequestException('No matching developer. Run the UAE seed first.');
  const projects: any[] = await prisma.project.findMany({ where: { tenantId: tenant.id, status: 'ACTIVE' }, orderBy: { name: 'asc' } });
  const project = projects.find(p => lower.includes(p.name.toLowerCase())) || projects[0];
  return { tenantId: tenant.id, projectId: project?.id };
}
