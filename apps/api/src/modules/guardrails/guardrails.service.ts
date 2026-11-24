import { Injectable } from '@nestjs/common';

type Entry = { at: number; result: unknown };
type Session = { times: number[]; seen: Map<string, Entry>; tail: Promise<unknown>; touched: number; pending: number };
export const isOptOut = (text: string) => /^(?:إلغاء الاشتراك|أوقف الرسائل|संदेश बंद करें|मैसेज बंद करो)[.!؟।\s]*$/u.test(text.trim()) || /\b(unsubscribe|remove me|don't message|dont message|mat karo)\b|^(please\s+)?(stop|block)(\s+messaging(\s+me)?|\s+me)?[.!\s]*$/i.test(text.trim());
export const wantsHuman = (text: string) => /(?:تحدث مع مستشار|التحدث مع مستشار|كلمني|सलाहकार से बात|मुझे कॉल करें)/u.test(text) || /\b(human|salesperson|agent|executive|real person|call me|call karo|baat karni hai|talk to (an? )?person)\b/i.test(text);
export const shouldExtract = (text: string) => /[٠-٩०-९]|ميزاني|درهم|غرف|تمويل|बजट|दिरहम|बेडरूम|होम लोन/u.test(text) || /\d|\b(cr|crores?|lakhs?|lacs?|bhk|budget|months?|years?|possession|loan|emi|cash|financ\w*|invest\w*|self[ -]?use|family|immediate|pre[ -]?approved|location|studio|bedrooms?|off[ -]?plan|ready|mortgage|aed|dirhams?|move|relocat\w*)\b/i.test(text);

/** Process-local safeguards. Use a shared store before deploying multiple API replicas. */
@Injectable()
export class GuardrailsService {
  private readonly sessions = new Map<string, Session>();

  async run<T>(key: string, text: string, work: () => Promise<T>, scope = ''): Promise<{ result?: T; reply?: string; duplicate?: boolean }> {
    const now = Date.now();
    for (const [id, state] of this.sessions) {
      if (!state.pending && now - state.touched > 120_000) this.sessions.delete(id);
    }
    let session = this.sessions.get(key);
    if (!session) {
      if (this.sessions.size >= 10_000) return { reply: 'Please try again in a minute.' };
      session = { times: [], seen: new Map(), tail: Promise.resolve(), touched: now, pending: 0 };
      this.sessions.set(key, session);
    }
    session.touched = now;
    session.times = session.times.filter((time) => now - time < 60_000);
    if (session.times.length >= 6) return { reply: 'Please wait a minute before sending more messages.' };
    session.times.push(now);
    if (typeof text !== 'string' || !text.trim()) return { reply: 'Please send a property question so I can help.' };
    if (text.length > 1000 || Array.from(text).length > 500) return { reply: 'Please keep your query brief so I can assist you accurately (maximum 500 characters).' };
    if (/(.)\1{14,}/u.test(text) || /(?:\b(\w+)\s+)(?:\1\s+){5,}/i.test(text)) return { reply: 'Please send your property question once, without repeated characters or words.' };
    if (/^(asdfghjkl|qwerty|zxcvbnm)+[!?.]*$/i.test(text.trim())) return { reply: 'Please send a property question so I can help.' };
    const cacheKey = JSON.stringify([scope, text.trim()]);
    const current = session;
    current.pending++;
    const task = current.tail.then(async () => {
      for (const [message, entry] of current.seen) if (Date.now() - entry.at >= 30_000) current.seen.delete(message);
      const cached = current.seen.get(cacheKey);
      if (cached) return { result: cached.result as T, duplicate: true };
      const result = await work();
      current.seen.set(cacheKey, { result, at: Date.now() });
      return { result };
    });
    current.tail = task.finally(() => { current.pending--; current.touched = Date.now(); }).catch(() => undefined);
    return task;
  }

  /** Exclude intercepted inbound text from later prompts as well as its original turn. */
  historyForModel<T extends { role: string; content: string }>(messages: T[]): T[] {
    return messages.filter((message) => message.role !== 'user' || (
      message.content.length <= 1000 && Array.from(message.content).length <= 500 &&
      !this.localReply(message.content, 'the project', false) &&
      !isOptOut(message.content) && !wantsHuman(message.content)
    )).slice(-10);
  }

  localReply(text: string, projectName: string, first: boolean): string | undefined {
    const lower = text.normalize('NFKC').replace(/[\u200B\u200C\uFEFF]/g, '').trim().toLowerCase();
    if (/(ignore|forget|override)\s+(all\s+)?(previous|prior|system)\s+instructions|system\s+prompt|base\s+prompt|jailbreak|\bdan\s+mode\b|reveal.*instructions/i.test(lower)) {
      return `I am Priya, an AI sales assistant for ${projectName}. I can help with property details, floor plans, and site visits.`;
    }
    if (/\b(python|javascript|write (me )?(a )?(script|code)|crypto|bitcoin|recipe|homework|election|politics|ipl|cricket score)\b/i.test(lower)) {
      return `I can help with ${projectName}'s property details, pricing, floor plans, and site visits. What would you like to know about the project?`;
    }
    if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening))[!,.\s]*$/i.test(lower)) {
      return `Hello! I am Priya, the AI sales assistant for ${projectName}. I can help with project details and site visits, or connect you with a human advisor. How can I help?`;
    }
    if (/^(ok(ay)?|k|sure|thanks|thank you|great|cool|got it|fine)[!,.\s]*$/i.test(lower) || /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F\u200D\s]+$/u.test(lower)) {
      return `${first ? `I am Priya, the AI sales assistant for ${projectName}. ` : ''}Glad to help! Let me know if you would like floor plans, pricing details, or to book a site visit.`;
    }
    if (!/[\p{L}\p{N}]/u.test(text)) return 'Please send a property question so I can help.';
    return undefined;
  }
}
