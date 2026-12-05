import { Injectable, Logger } from '@nestjs/common';

export interface PortalEmailPayload {
  sender?: string;
  subject: string;
  body: string;
  html?: string;
  source?: string;
  tenantId?: string;
  projectId?: string;
}

export interface ExtractedPortalLead {
  name?: string;
  phone: string;
  email?: string;
  projectName?: string;
  portal: '99acres' | 'magicbricks' | 'housing' | 'portal';
  budget?: string;
  configuration?: string;
  comments?: string;
  rawDetails: Record<string, string>;
}

@Injectable()
export class PortalEmailParserService {
  private readonly logger = new Logger(PortalEmailParserService.name);

  /**
   * Parse email content and extract structured lead info
   */
  parse(payload: PortalEmailPayload): ExtractedPortalLead | null {
    const text = `${payload.subject || ''}\n${payload.body || ''}\n${payload.html || ''}`;
    const portal = this.detectPortal(payload);

    this.logger.log(`Parsing portal lead email. Detected portal: ${portal}, Subject: "${payload.subject}"`);

    // 1. Extract Phone Number (Must have for real estate lead contact)
    const phone = this.extractPhone(text);
    if (!phone) {
      this.logger.warn(`Could not extract valid phone number from email. Subject: "${payload.subject}"`);
      return null;
    }

    // 2. Extract Name
    const name = this.extractName(text, portal);

    // 3. Extract Email
    const email = this.extractEmail(text);

    // 4. Extract Project Name
    const projectName = this.extractProject(text, portal);

    // 5. Extract Configuration & Budget
    const configuration = this.extractConfig(text);
    const budget = this.extractBudget(text);

    // 6. Extract Comments / Notes
    const comments = this.extractComments(text);

    return {
      name,
      phone,
      email,
      projectName,
      portal,
      budget,
      configuration,
      comments,
      rawDetails: {
        sender: payload.sender || '',
        subject: payload.subject || '',
      },
    };
  }

  private detectPortal(payload: PortalEmailPayload): ExtractedPortalLead['portal'] {
    if (payload.source) {
      const src = payload.source.toLowerCase();
      if (src.includes('99acres')) return '99acres';
      if (src.includes('magicbricks')) return 'magicbricks';
      if (src.includes('housing')) return 'housing';
    }

    const checkStr = `${payload.sender || ''} ${payload.subject || ''} ${payload.body || ''}`.toLowerCase();
    if (checkStr.includes('99acres')) return '99acres';
    if (checkStr.includes('magicbricks') || checkStr.includes('magic bricks')) return 'magicbricks';
    if (checkStr.includes('housing.com') || checkStr.includes('housing')) return 'housing';

    return 'portal';
  }

  private extractPhone(text: string): string | null {
    // Look for explicit labels first: Mobile:, Phone:, Contact:, Contact No:
    const labelMatch = text.match(/(?:mobile|phone|contact(?:\s*no)?|contact\s*number)[\s:]+([+\d\s\-]{10,15})/i);
    if (labelMatch) {
      const clean = this.normalizeIndianPhone(labelMatch[1]);
      if (clean) return clean;
    }

    // Regex match for Indian phone numbers (10 digits starting with 6-9)
    const phoneRegex = /(?:\+?91[\-\s]?)?[6789]\d{9}\b/g;
    const matches = text.match(phoneRegex);
    if (matches && matches.length > 0) {
      for (const m of matches) {
        const clean = this.normalizeIndianPhone(m);
        if (clean) return clean;
      }
    }

    return null;
  }

  private normalizeIndianPhone(raw: string): string | null {
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 10 && /^[6-9]/.test(digits)) {
      return `+91${digits}`;
    }
    if (digits.length === 12 && digits.startsWith('91') && /^[6-9]/.test(digits.substring(2))) {
      return `+${digits}`;
    }
    if (digits.length === 11 && digits.startsWith('0') && /^[6-9]/.test(digits.substring(1))) {
      return `+91${digits.substring(1)}`;
    }
    return null;
  }

  private extractName(text: string, portal: string): string | undefined {
    const namePatterns = [
      /(?:buyer\s*name|client\s*name|applicant\s*name|contact\s*person|lead\s*name)[\s:]+([A-Za-z\s.]{2,40})/i,
      /(?:name)[\s:]+([A-Za-z\s.]{2,40})/i,
      /query\s*(?:received\s*)?from[\s:]+([A-Za-z\s.]{2,40})/i,
    ];

    for (const pat of namePatterns) {
      const match = text.match(pat);
      if (match && match[1]) {
        const cleanName = match[1].trim();
        // Ignore portal keywords captured as name
        if (!/^(99acres|magicbricks|housing|team|support|lead|enquiry|noreply)$/i.test(cleanName)) {
          return cleanName;
        }
      }
    }

    return undefined;
  }

  private extractEmail(text: string): string | undefined {
    const match = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (match) {
      const email = match[0].toLowerCase();
      // Skip system email domains
      if (!email.includes('99acres.com') && !email.includes('magicbricks.com') && !email.includes('housing.com')) {
        return email;
      }
    }
    return undefined;
  }

  private extractProject(text: string, portal: string): string | undefined {
    const projectPatterns = [
      /(?:project(?:\s*name)?|property(?:\s*name)?|listing)[\s:]+([^\r\n,;]+)/i,
      /enquiry\s+for\s+([^\r\n,;]+)/i,
      /interested\s+in\s+([^\r\n,;]+)/i,
    ];

    for (const pat of projectPatterns) {
      const match = text.match(pat);
      if (match && match[1]) {
        const val = match[1].trim();
        if (val.length > 3 && val.length < 80) {
          return val;
        }
      }
    }

    return undefined;
  }

  private extractConfig(text: string): string | undefined {
    const match = text.match(/(?:configuration|bhk|bedrooms?)[\s:]+([^\r\n,;]+)/i) ||
                  text.match(/\b([1-5]\s*BHK(?:\s*\+\s*[1-4]T)?)\b/i);
    return match ? match[1].trim() : undefined;
  }

  private extractBudget(text: string): string | undefined {
    const match = text.match(/(?:budget|price\s*range)[\s:]+([^\r\n,;]+)/i) ||
                  text.match(/(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d+)?\s*(?:cr|crore|lakh|lakhs))/i);
    return match ? match[1].trim() : undefined;
  }

  private extractComments(text: string): string | undefined {
    const match = text.match(/(?:comments?|message|notes?|details?)[\s:]+([^\r\n]+)/i);
    return match ? match[1].trim() : undefined;
  }
}
