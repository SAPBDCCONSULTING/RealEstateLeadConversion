import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { SYSTEM_PROMPT_V1 } from './prompts/system-prompt.v1';

export interface ConversationContext {
  projectName?: string;
  developerName?: string;
  reraNumber?: string;
  systemPrompt?: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  knowledgeContext?: string;
  qualificationData?: Record<string, unknown>;
}

export interface AIResponse {
  reply: string;
  extractedData?: Record<string, unknown>;
  suggestedAction?: string;
  confidence?: number;
}

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);
  private openai: OpenAI | null = null;
  private readonly model: string;
  private readonly maxTokens: number;
  private readonly apiKey: string;
  private readonly baseUrl?: string;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('OPENAI_API_KEY', '');
    this.baseUrl = this.configService.get<string>('OPENAI_BASE_URL', '');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.maxTokens = this.configService.get<number>('OPENAI_MAX_TOKENS', 2048);

    if (this.isKeyConfigured(this.apiKey)) {
      this.openai = new OpenAI({
        apiKey: this.apiKey,
        ...(this.baseUrl ? { baseURL: this.baseUrl } : {}),
      });
      this.logger.log(`AI Service initialized with model: ${this.model} (baseURL: ${this.baseUrl || 'default OpenAI'})`);
    } else {
      this.logger.warn('AI Service running in mock/fallback mode (no valid OPENAI_API_KEY provided)');
    }
  }

  private isKeyConfigured(key?: string): boolean {
    if (!key) return false;
    if (key.includes('your-key-here') || key.includes('your-openai-api-key')) return false;
    return key.length > 5;
  }

  /** Generate a conversational reply for the lead */
  async generateReply(context: ConversationContext): Promise<AIResponse> {
    const systemMessage = this.buildSystemMessage(context);

    if (this.openai) {
      try {
        const completion = await this.openai.chat.completions.create({
          model: this.model,
          max_tokens: this.maxTokens,
          temperature: 0.7,
          messages: [
            { role: 'system', content: systemMessage },
            ...context.messages,
          ],
        });

        const reply = completion.choices[0]?.message?.content ?? '';
        return {
          reply,
          confidence: 1.0,
        };
      } catch (error: any) {
        this.logger.error(`OpenAI/OpenRouter API error: ${error?.message || error}`);
        return this.getFallbackReply(context);
      }
    }

    return this.getFallbackReply(context);
  }

  /** Build system prompt with project grounding and knowledge context */
  private buildSystemMessage(context: ConversationContext): string {
    let base = context.systemPrompt || SYSTEM_PROMPT_V1;
    base = base
      .replace(/{projectName}/g, context.projectName || 'our premium residential project')
      .replace(/{developerName}/g, context.developerName || 'the developer')
      .replace(/{reraNumber}/g, context.reraNumber || 'Available on request');

    if (context.knowledgeContext) {
      base += `\n\n--- PROPERTY KNOWLEDGE BASE ---\n${context.knowledgeContext}`;
    }

    if (context.qualificationData && Object.keys(context.qualificationData).length > 0) {
      base += `\n\n--- BUYER PROFILE (Known details) ---\n${JSON.stringify(context.qualificationData, null, 2)}`;
    }

    return base;
  }

  /** Smart fallback reply when LLM key is absent or credit exhausted */
  private getFallbackReply(context: ConversationContext): AIResponse {
    const lastUserMsg = [...context.messages].reverse().find((m) => m.role === 'user')?.content.toLowerCase() || '';

    if (lastUserMsg.includes('price') || lastUserMsg.includes('cost') || lastUserMsg.includes('rate') || lastUserMsg.includes('bhk')) {
      return {
        reply: `Namaste! For ${context.projectName || 'our project'}, 2BHK floors start at ₹1.15 Cr and 3BHK luxury floors start at ₹1.65 Cr. Are you looking for self-use or investment purpose?`,
        suggestedAction: 'QUALIFY',
        confidence: 0.8,
      };
    }

    if (lastUserMsg.includes('visit') || lastUserMsg.includes('location') || lastUserMsg.includes('site') || lastUserMsg.includes('dekhna')) {
      return {
        reply: `We would love to arrange a site visit for you to experience the sample flat in person! Would this Saturday or Sunday at 11 AM or 3 PM work for you?`,
        suggestedAction: 'PROPOSE_VISIT',
        confidence: 0.8,
      };
    }

    return {
      reply: `Namaste! I am Priya, your AI sales assistant for ${context.projectName || 'our project'}. How can I assist you with project configurations, pricing, or scheduling a site visit today?`,
      confidence: 0.7,
    };
  }
}
