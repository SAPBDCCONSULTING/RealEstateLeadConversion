import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

export interface ConversationContext {
  systemPrompt: string;
  messages: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>;
  knowledgeContext?: string;
  qualificationData?: Record<string, unknown>;
}

export interface AIResponse {
  reply: string;
  extractedData?: Record<string, unknown>;   // Qualification data extracted from user message
  suggestedAction?: string;                    // e.g., "PROPOSE_VISIT", "ESCALATE_TO_HUMAN"
  confidence?: number;
}

@Injectable()
export class AIService {
  private readonly logger = new Logger(AIService.name);
  private openai: OpenAI;
  private readonly model: string;
  private readonly maxTokens: number;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY', '');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.maxTokens = this.configService.get<number>('OPENAI_MAX_TOKENS', 2048);

    this.openai = new OpenAI({ apiKey });
    this.logger.log(`AI Service initialized with model: ${this.model}`);
  }

  /** Generate a conversational reply for the lead */
  async generateReply(context: ConversationContext): Promise<AIResponse> {
    try {
      const systemMessage = this.buildSystemMessage(context);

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
        // TODO: Parse structured data from reply (function calling)
        extractedData: {},
        suggestedAction: undefined,
        confidence: 1.0,
      };
    } catch (error) {
      this.logger.error('OpenAI API error', error);
      return {
        reply: 'I apologize, I\'m having trouble processing your request. Let me connect you with a team member.',
        suggestedAction: 'ESCALATE_TO_HUMAN',
        confidence: 0,
      };
    }
  }

  /** Extract qualification data from a conversation message */
  async extractQualificationData(
    message: string,
    existingData: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    this.logger.log('[STUB] Extracting qualification data from message');
    // TODO: Use function calling / structured output to extract:
    // budget, configuration, timeline, purpose, financing, etc.
    return existingData;
  }

  /** Score a lead based on qualification profile */
  async scoreLead(profileData: Record<string, unknown>): Promise<{
    score: 'HOT' | 'WARM' | 'COLD';
    reason: string;
  }> {
    this.logger.log('[STUB] Scoring lead');
    // TODO: Use AI or rule-based scoring
    return { score: 'WARM', reason: 'Stub scoring — needs implementation' };
  }

  /** Summarize a conversation */
  async summarizeConversation(
    messages: Array<{ role: string; content: string }>,
  ): Promise<string> {
    this.logger.log('[STUB] Summarizing conversation');
    // TODO: Generate a summary with key points
    return 'Conversation summary pending implementation.';
  }

  private buildSystemMessage(context: ConversationContext): string {
    let system = context.systemPrompt;

    if (context.knowledgeContext) {
      system += `\n\n--- PROPERTY KNOWLEDGE BASE ---\n${context.knowledgeContext}`;
    }

    if (context.qualificationData) {
      system += `\n\n--- BUYER PROFILE (so far) ---\n${JSON.stringify(context.qualificationData, null, 2)}`;
    }

    return system;
  }
}
