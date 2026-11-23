/** UAE POC fixtures. Developer names are real; every property and commercial fact below is fictional. */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
const developers = ['Emaar', 'DAMAC', 'Sobha', 'Nakheel', 'Azizi'];
const locations = ['Dubai Marina', 'Downtown Dubai', 'JVC', 'Business Bay', 'Dubai Creek Harbour', 'Al Furjan', 'Dubai Hills'];
const names = ['Marina Horizon', 'Downtown Oasis', 'Garden Court', 'Bay Terrace', 'Creek Vista', 'Palm Courtyard', 'Hills Retreat'];
const people = ['Omar Hassan', 'Aisha Khan', 'Khalid Ahmed', 'Sara Ali', 'Rami Mansour', 'Noor Ibrahim', 'Arjun Mehta'];

async function main() {
  const password = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD || 'UaePoc!2026', 10);
  for (const [di, developer] of developers.entries()) {
    const slug = developer.toLowerCase();
    const settings = { city: 'Dubai', state: 'Dubai', country: 'AE', currency: 'AED', timezone: 'Asia/Dubai', syntheticData: true,
      whatsappNumber: `+97150000000${di}`, billing: { visitFee: 500, taxRate: 0 },
      workingHours: { start: '09:00', end: '18:00', timezone: 'Asia/Dubai', days: ['MON','TUE','WED','THU','FRI','SAT'] },
      qualificationRules: { hotThreshold: 6, warmThreshold: 3 }, crm: {} };
    const tenant = await prisma.tenant.upsert({ where: { slug }, update: { name: developer, settings }, create: { id: `uae_${slug}`, name: developer, slug, settings } });
    const admin = await prisma.user.upsert({ where: { email: `admin@${slug}.example.com` }, update: { password, tenantId: tenant.id, isActive: true }, create: { id: `uae_${slug}_admin`, tenantId: tenant.id, email: `admin@${slug}.example.com`, name: `${developer} Administrator`, role: 'CUSTOMER_ADMIN', password } });
    const rep = await prisma.user.upsert({ where: { email: `sales@${slug}.example.com` }, update: { password, tenantId: tenant.id, isActive: true }, create: { id: `uae_${slug}_sales`, tenantId: tenant.id, email: `sales@${slug}.example.com`, name: people[di], phone: `+97150000001${di}`, role: 'SALES_EXECUTIVE', password } });
    for (let pi = 0; pi < 7; pi++) {
      const id = `uae_${slug}_project_${pi+1}`;
      const name = `${developer} ${names[pi]}`;
      const price = 750_000 + di * 180_000 + pi * 220_000;
      const ready = pi % 3 === 0;
      const configurations = [ { type: 'Studio', area: '450 sq ft', priceRange: `AED ${price.toLocaleString('en-AE')}`, startingPrice: price }, { type: '1 Bedroom', area: '780 sq ft', priceRange: `AED ${(price+400_000).toLocaleString('en-AE')}`, startingPrice: price+400_000 }, { type: '2 Bedroom', area: '1,250 sq ft', priceRange: `AED ${(price+850_000).toLocaleString('en-AE')}`, startingPrice: price+850_000 }, { type: '3 Bedroom', area: '1,850 sq ft', priceRange: `AED ${(price+1_500_000).toLocaleString('en-AE')}`, startingPrice: price+1_500_000 } ];
      const data = { tenantId: tenant.id, name, city: 'Dubai', state: 'Dubai', location: locations[pi], completionStatus: ready ? 'READY' : 'OFF_PLAN', isSynthetic: true, reraId: `SYNTHETIC-DLD-${slug.toUpperCase()}-${pi+1}`, description: 'Fictional UAE property for POC testing. No affiliation, live inventory or verified commercial offer.', configurations, amenities: ['Swimming pool', 'Gym', 'Covered parking', 'Children’s play area'], possessionDate: new Date(ready ? '2026-06-01T08:00:00Z' : '2028-12-01T08:00:00Z'), paymentPlans: [{ name: ready ? 'Full payment / mortgage' : '60/40 sample plan', details: ready ? 'Subject to lender review' : '60% during construction, 40% on handover' }] };
      await prisma.project.upsert({ where: { id }, update: data, create: { id, ...data } });
      const faqs = [
        ['GENERAL', 'Is this a real property listing?', 'This property, prices, permit reference and commercial terms are synthetic POC fixtures, not a real listing or approved developer offer.'],
        ['PRICING', 'What is the starting price?', `Synthetic prices: ${configurations.map(c => `${c.type}: ${c.priceRange}`).join('; ')}. Availability and actual prices require advisor verification.`],
        ['PRICING', 'What is the price of 2BHK?', `Synthetic 2 bedroom starting price is AED ${(price+850_000).toLocaleString('en-AE')}.`],
        ['LOCATION', 'Where is the project located?', `The fictional ${name} is placed in ${locations[pi]}, Dubai for POC testing.`],
        ['AMENITY', 'Is there a swimming pool?', 'The synthetic amenities include a swimming pool, gym, covered parking and children’s play area.'],
        ['PAYMENT_PLAN', 'What is the payment plan?', ready ? 'Sample ready-property payment by cash or mortgage, subject to lender approval.' : 'Synthetic 60/40 plan: 60% during construction and 40% on handover.'],
        ['GENERAL', 'When is handover?', ready ? 'The fictional property is marked ready.' : 'Synthetic handover target: December 2028; not a developer commitment.'],
        ['GENERAL', 'What are the service charges?', 'Synthetic service charge assumption: AED 18 per sq ft per year. This is a POC value requiring verification.'],
        ['GENERAL', 'What is the DLD transfer fee?', 'The POC uses an illustrative 4% transfer fee assumption. Actual fees, allocation and additional costs must be verified for the transaction.'],
        ['GENERAL', 'Is the off-plan escrow approved?', 'No actual escrow verification has been performed. This fictional property has no verified escrow account or registration.'],
        ['GENERAL', 'Does this qualify for a Golden Visa?', 'An AED 2 million budget indicates potential interest only. Property eligibility, ownership and current authority requirements require verification; no visa approval is promised.'],
        ['GENERAL', 'Can I book a site visit?', 'Request a viewing with your preferred day and time. A consultant will confirm availability in Dubai local time.'],
      ];
      for (const [fi, [category, question, answer]] of faqs.entries()) {
        const item = { projectId: id, category, question, answer, isApproved: true, priority: fi === 0 ? 100 : 10 };
        await prisma.knowledgeItem.upsert({ where: { id: `${id}_faq_${fi}` }, update: item, create: { id: `${id}_faq_${fi}`, ...item } });
      }
      const contactId = `${id}_contact`, leadId = `${id}_lead`, convId = `${id}_chat`;
      await prisma.contact.upsert({ where: { tenantId_phone: { tenantId: tenant.id, phone: `+971509${di}${String(pi).padStart(5,'0')}` } }, update: { name: people[pi] }, create: { id: contactId, tenantId: tenant.id, phone: `+971509${di}${String(pi).padStart(5,'0')}`, name: people[pi], email: `buyer${pi}@${slug}.example.com`, source: 'WEBSITE' } });
      const contact = await prisma.contact.findUniqueOrThrow({ where: { tenantId_phone: { tenantId: tenant.id, phone: `+971509${di}${String(pi).padStart(5,'0')}` } } });
      await prisma.lead.upsert({ where: { id: leadId }, update: {}, create: { id: leadId, tenantId: tenant.id, projectId: id, contactId: contact.id, source: pi % 2 ? 'WHATSAPP' : 'WEBSITE', status: pi === 6 ? 'CONVERTED' : pi === 0 ? 'VISIT_BOOKED' : 'QUALIFIED', assignedToId: rep.id, sourceDetail: { synthetic: true } } });
      const budget = price + 1_000_000;
      const rawData = { budget: `AED ${budget}`, budgetMin: budget, budgetMax: budget, configuration: '2 Bedroom', preferredLocation: locations[pi], purchaseTimeline: '1-3 months', purpose: 'INVESTMENT', financingStatus: 'CASH', propertyPreference: ready ? 'READY' : 'OFF_PLAN' };
      const profile = { ...rawData, purpose: 'INVESTMENT' as const, financingStatus: 'CASH' as const, currency: 'AED', score: pi % 3 ? 'HOT' as const : 'WARM' as const, completeness: 86, rawData };
      await prisma.qualificationProfile.upsert({ where: { leadId }, update: {}, create: { leadId, ...profile } });
      await prisma.conversation.upsert({ where: { id: convId }, update: {}, create: { id: convId, leadId, channel: pi % 2 ? 'WHATSAPP' : 'WEBSITE_CHAT', state: 'QUALIFYING', messageCount: 2, lastMessageAt: new Date() } });
      const msgs = [ { sender: 'BUYER' as const, direction: 'INBOUND' as const, content: `My budget is AED ${budget}. I want a 2 bedroom ${ready ? 'ready' : 'off-plan'} property in ${locations[pi]}.` }, { sender: 'AI_AGENT' as const, direction: 'OUTBOUND' as const, content: `Hello ${people[pi]}! I am the AI sales assistant for ${name}. Would you like to arrange a viewing?` } ];
      for (const [mi, m] of msgs.entries()) await prisma.message.upsert({ where: { id: `${convId}_${mi}` }, update: {}, create: { id: `${convId}_${mi}`, conversationId: convId, ...m, metadata: { synthetic: true, responseSource: mi ? 'MODEL' : 'BUYER' } } });
      if (pi === 0 || pi === 6) {
        const scheduledAt = new Date(Date.now() + (pi === 0 ? 1 : -1) * 86400000);
        await prisma.visitRequest.upsert({ where: { id: `${id}_request` }, update: {}, create: { id: `${id}_request`, leadId, projectId: id, assignedToId: rep.id, requestedSlot: scheduledAt, status: 'CONFIRMED', confirmedAt: new Date() } });
        await prisma.visit.upsert({ where: { id: `${id}_visit` }, update: {}, create: { id: `${id}_visit`, visitRequestId: `${id}_request`, leadId, projectId: id, assignedToId: rep.id, scheduledAt, status: pi === 0 ? 'UPCOMING' : 'COMPLETED', completedAt: pi === 6 ? scheduledAt : null } });
        if (pi === 6) await prisma.billingEvent.upsert({ where: { id: `${id}_fee` }, update: {}, create: { id: `${id}_fee`, tenantId: tenant.id, visitId: `${id}_visit`, type: 'VISIT_FEE', amount: 500, currency: 'AED' } });
      }
    }
    console.log(`Seeded ${developer}: 7 fictional projects, 84 FAQs, 7 leads. Admin: ${admin.email}`);
  }
  const tenant = await prisma.tenant.findUniqueOrThrow({ where: { slug: 'emaar' } });
  await prisma.user.upsert({ where: { email: 'platform@uae.example.com' }, update: { password }, create: { tenantId: tenant.id, email: 'platform@uae.example.com', name: 'Platform Administrator', role: 'PLATFORM_ADMIN', password } });
  console.log('UAE synthetic dataset ready. Password is SEED_ADMIN_PASSWORD or the documented local POC default. No outbound messages sent.');
}
main().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
