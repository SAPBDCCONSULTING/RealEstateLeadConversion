export function buyerText(language: string | undefined, english: string, arabic: string, hindi: string): string {
  if (language === 'ar') return arabic;
  if (language === 'hi') return hindi;
  return english;
}

export function requestsViewing(text: string): boolean {
  return /\b(book|schedule|request|arrange)\b.*\b(visit|viewing|slot)\b|\b(can i|want to) visit\b/i.test(text)
    || /(?:احجز|حجز|أريد|اريد)\s+(?:موعد\s+)?(?:ل)?(?:زيارة|معاينة)/u.test(text)
    || /(?:साइट विज़िट|साइट विजिट|विज़िट|विजिट|व्यूइंग)\s+(?:बुक|तय|करना)/u.test(text);
}
