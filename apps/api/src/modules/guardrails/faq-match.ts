// Canonical matching is intentionally conservative: never merge BHKs, numbers or negations.
export function normalizeFaq(text: string): string {
  return text.normalize('NFKC').toLowerCase()
    .replace(/\b(project|property|development)\b/g, 'project')
    .replace(/\b(located|location|address)\b/g, 'location')
    .replace(/\b(registration|registered)\b/g, 'registration')
    .replace(/\b(prices|pricing|cost)\b/g, 'price')
    .replace(/\b(what|where|is|are|the|a|an|of|for|please|tell|me|your|this)\b/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/).sort().join(' ');
}
