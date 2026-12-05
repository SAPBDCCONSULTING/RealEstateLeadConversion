import {
  PrismaClient,
  UserRole,
  ProjectStatus,
  LeadSource,
  LeadStatus,
  QualificationScore,
  PurchasePurpose,
  FinancingStatus,
  ConversationChannel,
  ConversationState,
  MessageDirection,
  MessageSender,
  ContentType,
  VisitRequestStatus,
  VisitStatus,
  BillingEventType,
  BillingEventStatus,
  InvoiceStatus,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function seedLeadWorkflow(params: {
  tenantId: string;
  projectId: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  leadSource: LeadSource;
  leadStatus: LeadStatus;
  assignedUserId?: string;
  qualProfile?: {
    budget: string;
    configuration: string;
    timeline: string;
    purpose: PurchasePurpose;
    financingStatus: FinancingStatus;
    score: QualificationScore;
    completeness: number;
    scoreReason: string;
  };
  messages?: {
    sender: MessageSender;
    direction: MessageDirection;
    content: string;
  }[];
  visit?: {
    slot: Date;
    status: VisitStatus;
    assignedUserId?: string;
    completedAt?: Date;
    feedback?: string;
    isBillable?: boolean;
    fee?: number;
  };
}) {
  const contact = await prisma.contact.upsert({
    where: {
      tenantId_phone: { tenantId: params.tenantId, phone: params.contactPhone },
    },
    update: {
      name: params.contactName,
      email: params.contactEmail,
    },
    create: {
      tenantId: params.tenantId,
      phone: params.contactPhone,
      name: params.contactName,
      email: params.contactEmail,
      source: params.leadSource,
    },
  });

  let lead = await prisma.lead.findFirst({
    where: { tenantId: params.tenantId, contactId: contact.id },
  });

  if (!lead) {
    lead = await prisma.lead.create({
      data: {
        tenantId: params.tenantId,
        contactId: contact.id,
        projectId: params.projectId,
        source: params.leadSource,
        status: params.leadStatus,
        assignedToId: params.assignedUserId,
      },
    });
  } else {
    lead = await prisma.lead.update({
      where: { id: lead.id },
      data: {
        status: params.leadStatus,
        assignedToId: params.assignedUserId,
      },
    });
  }

  if (params.qualProfile) {
    await prisma.qualificationProfile.upsert({
      where: { leadId: lead.id },
      update: {
        budget: params.qualProfile.budget,
        configuration: params.qualProfile.configuration,
        purchaseTimeline: params.qualProfile.timeline,
        purpose: params.qualProfile.purpose,
        financingStatus: params.qualProfile.financingStatus,
        score: params.qualProfile.score,
        completeness: params.qualProfile.completeness,
        scoreReason: params.qualProfile.scoreReason,
      },
      create: {
        leadId: lead.id,
        budget: params.qualProfile.budget,
        configuration: params.qualProfile.configuration,
        purchaseTimeline: params.qualProfile.timeline,
        purpose: params.qualProfile.purpose,
        financingStatus: params.qualProfile.financingStatus,
        score: params.qualProfile.score,
        completeness: params.qualProfile.completeness,
        scoreReason: params.qualProfile.scoreReason,
      },
    });
  }

  if (params.messages && params.messages.length > 0) {
    let conv = await prisma.conversation.findFirst({
      where: { leadId: lead.id },
    });
    if (!conv) {
      conv = await prisma.conversation.create({
        data: {
          leadId: lead.id,
          channel:
            params.leadSource === LeadSource.WEBSITE
              ? ConversationChannel.WEBSITE_CHAT
              : ConversationChannel.WHATSAPP,
          state: ConversationState.ACTIVE,
          messageCount: params.messages.length,
          lastMessageAt: new Date(),
        },
      });
    }

    const existingMsgCount = await prisma.message.count({
      where: { conversationId: conv.id },
    });
    if (existingMsgCount === 0) {
      for (const m of params.messages) {
        await prisma.message.create({
          data: {
            conversationId: conv.id,
            sender: m.sender,
            direction: m.direction,
            contentType: ContentType.TEXT,
            content: m.content,
          },
        });
      }
    }
  }

  if (params.visit) {
    let vr = await prisma.visitRequest.findFirst({
      where: { leadId: lead.id },
    });
    if (!vr) {
      vr = await prisma.visitRequest.create({
        data: {
          leadId: lead.id,
          projectId: params.projectId,
          requestedSlot: params.visit.slot,
          status:
            params.visit.status === VisitStatus.CANCELLED
              ? VisitRequestStatus.CANCELLED
              : VisitRequestStatus.CONFIRMED,
          assignedToId: params.visit.assignedUserId,
          confirmedAt: new Date(),
        },
      });
    }

    let visit = await prisma.visit.findFirst({
      where: { leadId: lead.id },
    });
    if (!visit) {
      visit = await prisma.visit.create({
        data: {
          visitRequestId: vr.id,
          leadId: lead.id,
          projectId: params.projectId,
          scheduledAt: params.visit.slot,
          assignedToId: params.visit.assignedUserId,
          status: params.visit.status,
          completedAt: params.visit.completedAt,
          feedback: params.visit.feedback,
          isBillable: params.visit.isBillable ?? true,
        },
      });
    }

    if (params.visit.status === VisitStatus.COMPLETED && params.visit.fee) {
      const existingBe = await prisma.billingEvent.findFirst({
        where: { visitId: visit.id },
      });
      if (!existingBe) {
        await prisma.billingEvent.create({
          data: {
            tenantId: params.tenantId,
            visitId: visit.id,
            type: BillingEventType.VISIT_FEE,
            amount: params.visit.fee,
            currency: 'INR',
            status: BillingEventStatus.INVOICED,
          },
        });
      }
    }
  }

  return lead;
}

async function main() {
  console.log('🌱 Seeding multi-tenant real estate database (Gurugram & Delhi)...');

  // ==========================================
  // 1. TENANT 1: Gurugram (Signature Global)
  // ==========================================
  const tenantGgm = await prisma.tenant.upsert({
    where: { slug: 'signature-global' },
    update: {
      name: 'Signature Global Developers (Gurugram)',
      settings: {
        city: 'Gurugram',
        state: 'Haryana',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        whatsappNumber: '+919876543210',
        workingHours: {
          start: '09:00',
          end: '19:00',
          timezone: 'Asia/Kolkata',
          days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        },
        qualificationRules: {
          mandatoryFields: ['budget', 'configuration'],
          scoringWeights: { budget: 3, configuration: 2, timeline: 3, purpose: 2 },
          hotThreshold: 7,
          warmThreshold: 4,
        },
        assignmentRules: {
          strategy: 'ROUND_ROBIN',
          fallbackToManager: true,
        },
        escalationTimers: {
          salespersonConfirmationTimeoutMinutes: 30,
          leadInactivityTimeoutHours: 4,
        },
      },
    },
    create: {
      name: 'Signature Global Developers (Gurugram)',
      slug: 'signature-global',
      settings: {
        city: 'Gurugram',
        state: 'Haryana',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        whatsappNumber: '+919876543210',
        workingHours: {
          start: '09:00',
          end: '19:00',
          timezone: 'Asia/Kolkata',
          days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        },
        qualificationRules: {
          mandatoryFields: ['budget', 'configuration'],
          scoringWeights: { budget: 3, configuration: 2, timeline: 3, purpose: 2 },
          hotThreshold: 7,
          warmThreshold: 4,
        },
        assignmentRules: {
          strategy: 'ROUND_ROBIN',
          fallbackToManager: true,
        },
        escalationTimers: {
          salespersonConfirmationTimeoutMinutes: 30,
          leadInactivityTimeoutHours: 4,
        },
      },
    },
  });

  console.log(`✅ Tenant 1 ready: ${tenantGgm.name} (${tenantGgm.id})`);

  // Gurugram Users (with secure bcrypt hashed passwords)
  const adminPasswordHash = bcrypt.hashSync('admin123', 10);
  const salesPasswordHash = bcrypt.hashSync('sales123', 10);
  const superAdminPasswordHash = bcrypt.hashSync('superadmin123', 10);

  const adminGgm = await prisma.user.upsert({
    where: { email: 'admin@signatureglobal.in' },
    update: { tenantId: tenantGgm.id, password: adminPasswordHash },
    create: {
      tenantId: tenantGgm.id,
      name: 'Rajesh Sharma',
      email: 'admin@signatureglobal.in',
      phone: '+919811122233',
      password: adminPasswordHash,
      role: UserRole.CUSTOMER_ADMIN,
    },
  });

  const salesGgm = await prisma.user.upsert({
    where: { email: 'vikram.sales@signatureglobal.in' },
    update: { tenantId: tenantGgm.id, password: salesPasswordHash },
    create: {
      tenantId: tenantGgm.id,
      name: 'Vikram Mehta',
      email: 'vikram.sales@signatureglobal.in',
      phone: '+919822233344',
      password: salesPasswordHash,
      role: UserRole.SALES_EXECUTIVE,
    },
  });

  console.log(`  Users: Admin (${adminGgm.email}), Sales Rep (${salesGgm.email})`);

  // Gurugram Project
  let projectGgm = await prisma.project.findFirst({
    where: { tenantId: tenantGgm.id, name: 'Signature Global City 79B' },
  });

  if (!projectGgm) {
    projectGgm = await prisma.project.create({
      data: {
        tenantId: tenantGgm.id,
        name: 'Signature Global City 79B',
        reraId: 'RC/REP/HARERA/GGM/680/412/2023/24',
        description: 'Luxury low-rise independent floors located in Sector 79B, Gurgaon.',
        location: 'Sector 79B, Southern Peripheral Road',
        city: 'Gurugram',
        state: 'Haryana',
        configurations: [
          { type: '2BHK+2T', area: '1055 sq.ft', priceRange: '₹1.15 Cr - ₹1.25 Cr' },
          { type: '3BHK+3T', area: '1525 sq.ft', priceRange: '₹1.65 Cr - ₹1.85 Cr' },
        ],
        amenities: [
          'Clubhouse',
          'Swimming Pool',
          'Kids Play Area',
          'Jogging Track',
          '24/7 Security',
          'EV Charging Stations',
        ],
        possessionDate: new Date('2026-12-31'),
        paymentPlans: [
          {
            name: 'Construction Linked Plan (CLP)',
            description: '10% on booking, 10% within 30 days, remainder tied to construction milestones.',
          },
          {
            name: 'Special Payment Plan',
            description: '25:25:50 subvention option available for select units.',
          },
        ],
        status: ProjectStatus.ACTIVE,
      },
    });
  }

  console.log(`  Project: ${projectGgm.name} (${projectGgm.id})`);

  // Gurugram Knowledge Items
  const ggmKnowledge = [
    {
      projectId: projectGgm.id,
      category: 'PRICING',
      question: 'What is the starting price for 2BHK and 3BHK?',
      answer: 'The 2BHK floors start at ₹1.15 Cr (1055 sq.ft) and 3BHK floors start at ₹1.65 Cr (1525 sq.ft). Prices exclude GST, registry, and possessional charges.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectGgm.id,
      category: 'LOCATION',
      question: 'Where is the project located and how is connectivity?',
      answer: 'Signature Global City 79B is located right off Southern Peripheral Road (SPR) in Sector 79B, Gurgaon. It is 5 minutes from NH-48, 10 minutes from Dwarka Expressway, and 25 minutes from Cyber City.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectGgm.id,
      category: 'LOCATION',
      question: 'What is the nearest metro station to Signature Global City 79B?',
      answer: 'The nearest operational metro station is Millennium City Centre (Huda City Centre) on the Yellow Line, approximately 20 minutes away. The upcoming Gurugram Metro extension along SPR will be within 3 km.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectGgm.id,
      category: 'RERA',
      question: 'What is the RERA registration number for Signature Global City 79B?',
      answer: 'The project is fully registered under Haryana RERA with registration number RC/REP/HARERA/GGM/680/412/2023/24. All approvals from DTCP Haryana are in place.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectGgm.id,
      category: 'POSSESSION',
      question: 'When will possession be handed over?',
      answer: 'Possession is scheduled for December 2026 as per the RERA compliance timeline, with construction progressing on schedule.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectGgm.id,
      category: 'PAYMENT_PLAN',
      question: 'What payment plans are available?',
      answer: 'We offer a standard Construction Linked Plan (CLP) and a flexible 25:25:50 plan for pre-approved home buyers. Booking starts with a 10% token amount.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: projectGgm.id,
      category: 'BANK_LOANS',
      question: 'Which banks have approved home loans for this project?',
      answer: 'Home loans are pre-approved by leading institutions including SBI, HDFC Bank, ICICI Bank, Axis Bank, and Punjab National Bank (PNB) with competitive interest rates.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectGgm.id,
      category: 'VISIT',
      question: 'Can I visit the sample flat?',
      answer: 'Yes! The fully furnished sample flat is ready at our site office in Sector 79B. Visits are arranged Monday to Sunday between 10:00 AM and 6:30 PM. We can also arrange a complimentary site visit pickup.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectGgm.id,
      category: 'AMENITIES',
      question: 'What amenities are provided in Signature Global City 79B?',
      answer: 'Signature Global City 79B features a 20,000 sq.ft Clubhouse, swimming pool, badminton court, children play area, reflexology path, EV charging bays, 24/7 security, and 100% power backup.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectGgm.id,
      category: 'CHARGES',
      question: 'What are the maintenance charges and extra costs?',
      answer: 'Estimated maintenance is ₹3.50 per sq.ft per month for the first 2 years. Additional costs include 5% GST for under-construction units, Haryana stamp duty (6% male / 4% female), and IFMS.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: projectGgm.id,
      category: 'PARKING',
      question: 'Is car parking included with the apartment?',
      answer: 'Yes, each independent floor includes dedicated covered stilt parking. 2BHK floors receive 1 dedicated parking bay, and 3BHK floors receive 2 bays.',
      isApproved: true,
      priority: 8,
    },
  ];

  for (const item of ggmKnowledge) {
    const existing = await prisma.knowledgeItem.findFirst({
      where: { projectId: projectGgm.id, question: item.question },
    });
    if (!existing) {
      await prisma.knowledgeItem.create({ data: item });
    } else {
      await prisma.knowledgeItem.update({
        where: { id: existing.id },
        data: { answer: item.answer, category: item.category, priority: item.priority },
      });
    }
  }

  // ==========================================
  // 2. TENANT 2: Delhi (DLF Luxury Homes)
  // ==========================================
  const tenantDelhi = await prisma.tenant.upsert({
    where: { slug: 'dlf-delhi' },
    update: {
      name: 'DLF Luxury Homes (Delhi)',
      settings: {
        city: 'Delhi',
        state: 'Delhi',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        whatsappNumber: '+919811100011',
        workingHours: {
          start: '09:30',
          end: '19:30',
          timezone: 'Asia/Kolkata',
          days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        },
        qualificationRules: {
          mandatoryFields: ['budget', 'configuration'],
          scoringWeights: { budget: 3, configuration: 2, timeline: 3, purpose: 2 },
          hotThreshold: 7,
          warmThreshold: 4,
        },
        assignmentRules: {
          strategy: 'ROUND_ROBIN',
          fallbackToManager: true,
        },
        escalationTimers: {
          salespersonConfirmationTimeoutMinutes: 20,
          leadInactivityTimeoutHours: 3,
        },
      },
    },
    create: {
      name: 'DLF Luxury Homes (Delhi)',
      slug: 'dlf-delhi',
      settings: {
        city: 'Delhi',
        state: 'Delhi',
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        whatsappNumber: '+919811100011',
        workingHours: {
          start: '09:30',
          end: '19:30',
          timezone: 'Asia/Kolkata',
          days: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        },
        qualificationRules: {
          mandatoryFields: ['budget', 'configuration'],
          scoringWeights: { budget: 3, configuration: 2, timeline: 3, purpose: 2 },
          hotThreshold: 7,
          warmThreshold: 4,
        },
        assignmentRules: {
          strategy: 'ROUND_ROBIN',
          fallbackToManager: true,
        },
        escalationTimers: {
          salespersonConfirmationTimeoutMinutes: 20,
          leadInactivityTimeoutHours: 3,
        },
      },
    },
  });

  console.log(`✅ Tenant 2 ready: ${tenantDelhi.name} (${tenantDelhi.id})`);

  // Delhi Users
  const adminDelhi = await prisma.user.upsert({
    where: { email: 'admin@dlfmidtown.in' },
    update: { tenantId: tenantDelhi.id, password: adminPasswordHash },
    create: {
      tenantId: tenantDelhi.id,
      name: 'Priya Narang',
      email: 'admin@dlfmidtown.in',
      phone: '+919811998877',
      password: adminPasswordHash,
      role: UserRole.CUSTOMER_ADMIN,
    },
  });

  const salesDelhi = await prisma.user.upsert({
    where: { email: 'rohan.sales@dlfmidtown.in' },
    update: { tenantId: tenantDelhi.id, password: salesPasswordHash },
    create: {
      tenantId: tenantDelhi.id,
      name: 'Rohan Kapoor',
      email: 'rohan.sales@dlfmidtown.in',
      phone: '+919877112233',
      password: salesPasswordHash,
      role: UserRole.SALES_EXECUTIVE,
    },
  });

  console.log(`  Users: Admin (${adminDelhi.email}), Sales Rep (${salesDelhi.email})`);

  // Platform SuperAdmin
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@platform.com' },
    update: { role: UserRole.PLATFORM_ADMIN, password: superAdminPasswordHash },
    create: {
      tenantId: tenantGgm.id,
      name: 'Vikramaditya Roy (Platform SuperAdmin)',
      email: 'superadmin@platform.com',
      phone: '+919800011122',
      password: superAdminPasswordHash,
      role: UserRole.PLATFORM_ADMIN,
    },
  });

  console.log(`  SuperAdmin: ${superAdmin.name} (${superAdmin.email})`);

  // Delhi Project
  let projectDelhi = await prisma.project.findFirst({
    where: { tenantId: tenantDelhi.id, name: 'DLF One Midtown' },
  });

  if (!projectDelhi) {
    projectDelhi = await prisma.project.create({
      data: {
        tenantId: tenantDelhi.id,
        name: 'DLF One Midtown',
        reraId: 'DLRERA2021P0007',
        description: 'Ultra-luxury high-rise residences by DLF located in West Delhi, adjacent to 128 acres of greenery.',
        location: 'Shivaji Marg, Moti Nagar',
        city: 'Delhi',
        state: 'Delhi',
        configurations: [
          { type: '2BHK+2T', area: '1732 sq.ft', priceRange: '₹3.20 Cr - ₹3.50 Cr' },
          { type: '3BHK+3T', area: '2279 sq.ft', priceRange: '₹4.30 Cr - ₹4.80 Cr' },
          { type: '4BHK+4T', area: '3030 sq.ft', priceRange: '₹6.50 Cr - ₹7.10 Cr' },
        ],
        amenities: [
          '45,000 sq.ft Grand Clubhouse',
          'Olympic Swimming Pool',
          'Metro Connectivity (Blue, Red, Green Lines)',
          '128 Acres Surrounding Greenery',
          'Multi-Tier 24/7 Security',
          'Fine Dining Restaurant & Bar',
        ],
        possessionDate: new Date('2026-06-30'),
        paymentPlans: [
          {
            name: 'Milestone Linked Plan',
            description: '15% booking advance, 35% on super structure completion, 50% on offer of possession.',
          },
          {
            name: 'Down Payment Subvention',
            description: 'Flexible bank subvention plan available through HDFC and ICICI.',
          },
        ],
        status: ProjectStatus.ACTIVE,
      },
    });
  }

  console.log(`  Project: ${projectDelhi.name} (${projectDelhi.id})`);

  // Delhi Knowledge Items
  const delhiKnowledge = [
    {
      projectId: projectDelhi.id,
      category: 'PRICING',
      question: 'What is the starting price for 2BHK, 3BHK, and 4BHK at DLF One Midtown?',
      answer: '2BHK residences start at ₹3.20 Cr (1732 sq.ft), 3BHK residences start at ₹4.30 Cr (2279 sq.ft), and 4BHK luxury penthouses start at ₹6.50 Cr (3030 sq.ft). Prices exclude GST and stamp duty.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectDelhi.id,
      category: 'LOCATION',
      question: 'Where in Delhi is DLF One Midtown located and what is the metro connectivity?',
      answer: 'DLF One Midtown is situated on Shivaji Marg, Moti Nagar, New Delhi. It is served by 3 metro stations within 5-10 minutes (Moti Nagar Blue Line, Kirti Nagar interchange, Inderlok Red/Green Lines). Connaught Place is only 20 minutes away.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectDelhi.id,
      category: 'POSSESSION',
      question: 'What is the RERA registration number and expected possession date for One Midtown?',
      answer: 'DLF One Midtown is registered under Delhi RERA with number DLRERA2021P0007. Tower handovers commence from June 2026 across phased deliveries.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectDelhi.id,
      category: 'VISIT',
      question: 'Can I visit the experiential sales gallery and show apartment in Delhi?',
      answer: 'Yes! The DLF Experience Centre with fully furnished mock apartments is open daily from 10:00 AM to 7:00 PM at Shivaji Marg. Prior appointment is recommended.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: projectDelhi.id,
      category: 'AMENITIES',
      question: 'What amenities are provided in DLF One Midtown?',
      answer: 'DLF One Midtown features a 45,000 sq.ft Grand Clubhouse, temperature-controlled Olympic swimming pool, 6 banquet lawns, sports arenas, spa, fine-dining restaurant, and 24/7 5-tier security.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectDelhi.id,
      category: 'PAYMENT_PLAN',
      question: 'What payment plans are offered for DLF One Midtown?',
      answer: 'DLF offers a milestone-based Construction Linked Plan (CLP) and a flexible 25:25:50 subvention plan in partnership with HDFC Bank and ICICI Bank.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectDelhi.id,
      category: 'BANK_LOANS',
      question: 'Which banks have approved home loans for DLF One Midtown?',
      answer: 'DLF One Midtown is pre-approved by leading financial institutions including HDFC Bank, SBI, ICICI Bank, Kotak Mahindra Bank, and Standard Chartered.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectDelhi.id,
      category: 'LOCATION',
      question: 'How much open green space is there around DLF One Midtown?',
      answer: 'The project is nestled right next to 128 acres of lush DDA maintained green parks, providing rare unpolluted, panoramic green views in the heart of central Delhi.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: projectDelhi.id,
      category: 'PARKING',
      question: 'How many car parking spots are allotted per apartment?',
      answer: '2BHK residences include 2 dedicated multi-level basement parking bays, 3BHK residences receive 2 to 3 bays, and 4BHK penthouses include 3 to 4 reserved bays with EV charging provisions.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: projectDelhi.id,
      category: 'CHARGES',
      question: 'What are the maintenance charges and taxes for DLF One Midtown?',
      answer: 'Estimated maintenance is ₹4.50 per sq.ft managed directly by DLF Services. Government taxes include 5% GST for under-construction units, and Delhi stamp duty (4% for female, 6% for male buyers).',
      isApproved: true,
      priority: 8,
    },
  ];

  for (const item of delhiKnowledge) {
    const existing = await prisma.knowledgeItem.findFirst({
      where: { projectId: projectDelhi.id, question: item.question },
    });
    if (!existing) {
      await prisma.knowledgeItem.create({ data: item });
    } else {
      await prisma.knowledgeItem.update({
        where: { id: existing.id },
        data: { answer: item.answer, category: item.category, priority: item.priority },
      });
    }
  }

  // ==========================================
  // 3. SEED GURUGRAM PIPELINE DATA
  // ==========================================
  console.log(`📦 Seeding Gurugram leads, conversations & visits...`);

  // Gurugram Lead 1: Amit Verma (WhatsApp - HOT - Booked Visit)
  const tomorrowGgm = new Date();
  tomorrowGgm.setDate(tomorrowGgm.getDate() + 1);
  tomorrowGgm.setHours(11, 30, 0, 0);

  await seedLeadWorkflow({
    tenantId: tenantGgm.id,
    projectId: projectGgm.id,
    contactName: 'Amit Verma',
    contactPhone: '+919811122334',
    contactEmail: 'amit.verma@gmail.com',
    leadSource: LeadSource.WHATSAPP,
    leadStatus: LeadStatus.VISIT_BOOKED,
    assignedUserId: salesGgm.id,
    qualProfile: {
      budget: '₹1.65 Cr - ₹1.85 Cr',
      configuration: '3BHK+3T',
      timeline: '1 month',
      purpose: PurchasePurpose.SELF_USE,
      financingStatus: FinancingStatus.PRE_APPROVED,
      score: QualificationScore.HOT,
      completeness: 95,
      scoreReason: 'Pre-approved loan with HDFC; looking for immediate possession low-rise floor in Sector 79B.',
    },
    messages: [
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Hi, I saw your ad for Signature Global City 79B. What is the price for a 3BHK independent floor?',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'Namaste Amit ji! 3BHK luxury independent floors (1525 sq.ft) start at ₹1.65 Cr. They feature private terrace rights and basement office space. Are you purchasing for self-use?',
      },
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Yes, looking for self-use. I work in DLF Cyber City. Can I visit tomorrow morning around 11:30 AM?',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'Done! Your site visit is confirmed for tomorrow at 11:30 AM. Our sales executive Vikram Mehta (+919822233344) will guide you through the sample floor.',
      },
    ],
    visit: {
      slot: tomorrowGgm,
      status: VisitStatus.UPCOMING,
      assignedUserId: salesGgm.id,
      isBillable: true,
    },
  });

  // Gurugram Lead 2: Neha Gupta (Meta Ads - WARM - Qualified)
  await seedLeadWorkflow({
    tenantId: tenantGgm.id,
    projectId: projectGgm.id,
    contactName: 'Neha Gupta',
    contactPhone: '+919822233445',
    contactEmail: 'neha.gupta@outlook.com',
    leadSource: LeadSource.META_ADS,
    leadStatus: LeadStatus.QUALIFIED,
    assignedUserId: salesGgm.id,
    qualProfile: {
      budget: '₹1.15 Cr - ₹1.25 Cr',
      configuration: '2BHK+2T',
      timeline: '3-6 months',
      purpose: PurchasePurpose.INVESTMENT,
      financingStatus: FinancingStatus.LOAN_NEEDED,
      score: QualificationScore.WARM,
      completeness: 80,
      scoreReason: 'First-time investor seeking rental yields along SPR corridor.',
    },
    messages: [
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Interested in 2BHK floors. When is the possession?',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'Hello Neha ji! Possession is December 2026 as per HARERA. The 2BHK is 1055 sq.ft priced at ₹1.15 Cr. Would you like our detailed brochure and payment plan?',
      },
    ],
  });

  // Gurugram Lead 3: Rahul Singhania (Portal - COMPLETED Visit - Billable)
  const yesterdayGgm = new Date();
  yesterdayGgm.setDate(yesterdayGgm.getDate() - 1);
  yesterdayGgm.setHours(14, 0, 0, 0);

  await seedLeadWorkflow({
    tenantId: tenantGgm.id,
    projectId: projectGgm.id,
    contactName: 'Rahul Singhania',
    contactPhone: '+919833344556',
    contactEmail: 'rahul.s@yahoo.com',
    leadSource: LeadSource.PORTAL,
    leadStatus: LeadStatus.VISIT_COMPLETED,
    assignedUserId: salesGgm.id,
    qualProfile: {
      budget: '₹1.75 Cr',
      configuration: '3BHK+3T',
      timeline: 'Immediate',
      purpose: PurchasePurpose.SELF_USE,
      financingStatus: FinancingStatus.PRE_APPROVED,
      score: QualificationScore.HOT,
      completeness: 100,
      scoreReason: 'Visited site yesterday; loved terrace unit. Token advance expected.',
    },
    visit: {
      slot: yesterdayGgm,
      status: VisitStatus.COMPLETED,
      assignedUserId: salesGgm.id,
      completedAt: yesterdayGgm,
      feedback: 'Client toured mock apartment with spouse. Highly impressed by independent floor privacy. Preparing booking form.',
      isBillable: true,
      fee: 1500,
    },
  });

  // ==========================================
  // 4. SEED DELHI PIPELINE DATA
  // ==========================================
  console.log(`📦 Seeding Delhi leads, conversations & visits...`);

  // Delhi Lead 1: Siddharth Malhotra (WhatsApp - HOT - Penthouse Visit)
  const tomorrowDelhi = new Date();
  tomorrowDelhi.setDate(tomorrowDelhi.getDate() + 1);
  tomorrowDelhi.setHours(15, 0, 0, 0);

  await seedLeadWorkflow({
    tenantId: tenantDelhi.id,
    projectId: projectDelhi.id,
    contactName: 'Siddharth Malhotra',
    contactPhone: '+919810123456',
    contactEmail: 'siddharth.m@gmail.com',
    leadSource: LeadSource.WHATSAPP,
    leadStatus: LeadStatus.VISIT_BOOKED,
    assignedUserId: salesDelhi.id,
    qualProfile: {
      budget: '₹6.50 Cr - ₹7.50 Cr',
      configuration: '4BHK+4T',
      timeline: 'Immediate',
      purpose: PurchasePurpose.SELF_USE,
      financingStatus: FinancingStatus.CASH,
      score: QualificationScore.HOT,
      completeness: 100,
      scoreReason: 'HNI luxury buyer; cash transaction. Desires top-floor penthouse with unobstructed 128-acre green views.',
    },
    messages: [
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Namaste, I am interested in DLF One Midtown. What is the carpet area and price for 4BHK penthouses?',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'Namaste Siddharth ji! 4BHK luxury penthouses at DLF One Midtown offer 3030 sq.ft area with panoramic views of 128 acres of greenery. Prices start from ₹6.50 Cr. Are you looking to move in this year?',
      },
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Yes, I work near Barakhamba Road / CP, so Shivaji Marg is just 20 mins away. Is possession on track for mid-2026?',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'Yes! Possession commences June 2026 under Delhi RERA (DLRERA2021P0007). Would you like to tour our experiential mock flat at Shivaji Marg tomorrow at 3:00 PM?',
      },
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Yes, please confirm tomorrow at 3:00 PM.',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'Your private tour at the DLF Experience Centre is confirmed for tomorrow at 3:00 PM. Our luxury property consultant Rohan Kapoor (+919877112233) will receive you.',
      },
    ],
    visit: {
      slot: tomorrowDelhi,
      status: VisitStatus.UPCOMING,
      assignedUserId: salesDelhi.id,
      isBillable: true,
    },
  });

  // Delhi Lead 2: Ananya Sen (Google Ads - WARM - Qualified 3BHK)
  await seedLeadWorkflow({
    tenantId: tenantDelhi.id,
    projectId: projectDelhi.id,
    contactName: 'Ananya Sen',
    contactPhone: '+919876501234',
    contactEmail: 'ananya.sen@corp.in',
    leadSource: LeadSource.GOOGLE_ADS,
    leadStatus: LeadStatus.QUALIFIED,
    assignedUserId: salesDelhi.id,
    qualProfile: {
      budget: '₹4.30 Cr - ₹4.80 Cr',
      configuration: '3BHK+3T',
      timeline: '3-6 months',
      purpose: PurchasePurpose.SELF_USE,
      financingStatus: FinancingStatus.PRE_APPROVED,
      score: QualificationScore.WARM,
      completeness: 85,
      scoreReason: 'Senior corporate director in central Delhi looking for 3-metro line connectivity and luxury club amenities.',
    },
    messages: [
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Which metro stations connect directly to DLF One Midtown?',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'DLF One Midtown enjoys exceptional connectivity with 3 metro stations: Moti Nagar (Blue Line) 500m away, Kirti Nagar interchange (Blue & Green lines), and Inderlok (Red & Green lines) 5 mins away.',
      },
    ],
  });

  // Delhi Lead 3: Kabir Mehra (Portal - COMPLETED Visit - Billable)
  const twoDaysAgoDelhi = new Date();
  twoDaysAgoDelhi.setDate(twoDaysAgoDelhi.getDate() - 2);
  twoDaysAgoDelhi.setHours(16, 0, 0, 0);

  await seedLeadWorkflow({
    tenantId: tenantDelhi.id,
    projectId: projectDelhi.id,
    contactName: 'Kabir Mehra',
    contactPhone: '+919899112233',
    contactEmail: 'kabir.mehra@gmail.com',
    leadSource: LeadSource.PORTAL,
    leadStatus: LeadStatus.VISIT_COMPLETED,
    assignedUserId: salesDelhi.id,
    qualProfile: {
      budget: '₹4.60 Cr',
      configuration: '3BHK+3T',
      timeline: 'Immediate',
      purpose: PurchasePurpose.SELF_USE,
      financingStatus: FinancingStatus.PRE_APPROVED,
      score: QualificationScore.HOT,
      completeness: 100,
      scoreReason: 'Site visit completed; requested Tower C pool-facing unit allotment.',
    },
    visit: {
      slot: twoDaysAgoDelhi,
      status: VisitStatus.COMPLETED,
      assignedUserId: salesDelhi.id,
      completedAt: twoDaysAgoDelhi,
      feedback: 'Client visited with family. Delighted by the double-height entrance lobby and Olympic swimming pool. Agreement in drafting.',
      isBillable: true,
      fee: 2000,
    },
  });

  // Delhi Lead 4: Gaurav Khanna (Website Widget - QUALIFYING)
  await seedLeadWorkflow({
    tenantId: tenantDelhi.id,
    projectId: projectDelhi.id,
    contactName: 'Gaurav Khanna',
    contactPhone: '+919811554433',
    contactEmail: 'gaurav.k@rediffmail.com',
    leadSource: LeadSource.WEBSITE,
    leadStatus: LeadStatus.QUALIFYING,
    assignedUserId: salesDelhi.id,
    qualProfile: {
      budget: '₹3.20 Cr - ₹3.50 Cr',
      configuration: '2BHK+2T',
      timeline: '3 months',
      purpose: PurchasePurpose.SELF_USE,
      financingStatus: FinancingStatus.LOAN_NEEDED,
      score: QualificationScore.WARM,
      completeness: 70,
      scoreReason: 'Website visitor inquiring about 15:35:50 construction-linked payment structure.',
    },
    messages: [
      {
        sender: MessageSender.BUYER,
        direction: MessageDirection.INBOUND,
        content: 'Hi! What are the payment options for a 2BHK in DLF One Midtown?',
      },
      {
        sender: MessageSender.AI_AGENT,
        direction: MessageDirection.OUTBOUND,
        content: 'Hello Gaurav ji! We offer a Milestone-Linked Construction Plan (15% booking advance, 35% on super-structure, 50% on possession) and bank subvention with HDFC & ICICI.',
      },
    ],
  });

  // ==========================================
  // 5. INVOICES FOR BOTH TENANTS
  // ==========================================
  console.log(`🧾 Generating sample monthly GST invoices...`);
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  // Gurugram Invoice: 1 visit @ ₹1500 + 18% GST (₹270) = ₹1770
  const existingGgmInv = await prisma.invoice.findFirst({
    where: { tenantId: tenantGgm.id },
  });
  if (!existingGgmInv) {
    await prisma.invoice.create({
      data: {
        tenantId: tenantGgm.id,
        periodStart: monthStart,
        periodEnd: monthEnd,
        subscriptionAmount: 0,
        visitFeeTotal: 1500,
        visitCount: 1,
        gstAmount: 270,
        totalAmount: 1770,
        status: InvoiceStatus.SENT,
      },
    });
  }

  // Delhi Invoice: 1 visit @ ₹2000 + 18% GST (₹360) = ₹2360
  const existingDelhiInv = await prisma.invoice.findFirst({
    where: { tenantId: tenantDelhi.id },
  });
  if (!existingDelhiInv) {
    await prisma.invoice.create({
      data: {
        tenantId: tenantDelhi.id,
        periodStart: monthStart,
        periodEnd: monthEnd,
        subscriptionAmount: 0,
        visitFeeTotal: 2000,
        visitCount: 1,
        gstAmount: 360,
        totalAmount: 2360,
        status: InvoiceStatus.SENT,
      },
    });
  }

  console.log(`✅ Seeded multi-tenant real estate data successfully!`);
  console.log(`  1) Gurugram: Signature Global City 79B (Leads: 3, Visits: 2, Invoices: 1)`);
  console.log(`  2) Delhi: DLF One Midtown (Leads: 4, Visits: 2, Invoices: 1)`);
  console.log(`  3) SuperAdmin: superadmin@platform.com`);
  console.log(`🎉 Seed completed!`);
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
