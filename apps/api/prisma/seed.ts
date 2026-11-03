import { PrismaClient, UserRole, ProjectStatus } from '@prisma/client';

const prisma = new PrismaClient();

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

  // Gurugram Users
  const adminGgm = await prisma.user.upsert({
    where: { email: 'admin@signatureglobal.in' },
    update: { tenantId: tenantGgm.id },
    create: {
      tenantId: tenantGgm.id,
      name: 'Rajesh Sharma',
      email: 'admin@signatureglobal.in',
      phone: '+919811122233',
      role: UserRole.CUSTOMER_ADMIN,
    },
  });

  const salesGgm = await prisma.user.upsert({
    where: { email: 'vikram.sales@signatureglobal.in' },
    update: { tenantId: tenantGgm.id },
    create: {
      tenantId: tenantGgm.id,
      name: 'Vikram Mehta',
      email: 'vikram.sales@signatureglobal.in',
      phone: '+919822233344',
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
      answer: 'Signature Global City 79B is located right off Southern Peripheral Road (SPR) in Sector 79B, Gurgaon. It is 5 minutes from NH-48 and 25 minutes from Cyber City.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectGgm.id,
      category: 'POSSESSION',
      question: 'When will possession be handed over?',
      answer: 'Possession is scheduled for December 2026 as per the RERA compliance timeline.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: projectGgm.id,
      category: 'PAYMENT_PLAN',
      question: 'What payment plans are available?',
      answer: 'We offer a standard Construction Linked Plan (CLP) and a flexible 25:25:50 plan for pre-approved home buyers.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: projectGgm.id,
      category: 'VISIT',
      question: 'Can I visit the sample flat?',
      answer: 'Yes! The sample flat is ready at the site office. Site visits are arranged Monday to Sunday between 10:00 AM and 6:30 PM.',
      isApproved: true,
      priority: 10,
    },
  ];

  for (const item of ggmKnowledge) {
    const existing = await prisma.knowledgeItem.findFirst({
      where: { projectId: projectGgm.id, question: item.question },
    });
    if (!existing) {
      await prisma.knowledgeItem.create({ data: item });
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
    update: { tenantId: tenantDelhi.id },
    create: {
      tenantId: tenantDelhi.id,
      name: 'Priya Narang',
      email: 'admin@dlfmidtown.in',
      phone: '+919811998877',
      role: UserRole.CUSTOMER_ADMIN,
    },
  });

  const salesDelhi = await prisma.user.upsert({
    where: { email: 'rohan.sales@dlfmidtown.in' },
    update: { tenantId: tenantDelhi.id },
    create: {
      tenantId: tenantDelhi.id,
      name: 'Rohan Kapoor',
      email: 'rohan.sales@dlfmidtown.in',
      phone: '+919877112233',
      role: UserRole.SALES_EXECUTIVE,
    },
  });

  console.log(`  Users: Admin (${adminDelhi.email}), Sales Rep (${salesDelhi.email})`);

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
      answer: 'DLF One Midtown is registered under Delhi RERA with number DLRERA2021P0007. Tower handovers commence from June 2026.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: projectDelhi.id,
      category: 'VISIT',
      question: 'Can I visit the experiential sales gallery and show apartment in Delhi?',
      answer: 'Yes! The DLF Experience Centre with fully furnished mock apartments is open daily from 10:00 AM to 7:00 PM at Shivaji Marg. Prior appointment is recommended.',
      isApproved: true,
      priority: 10,
    },
  ];

  for (const item of delhiKnowledge) {
    const existing = await prisma.knowledgeItem.findFirst({
      where: { projectId: projectDelhi.id, question: item.question },
    });
    if (!existing) {
      await prisma.knowledgeItem.create({ data: item });
    }
  }

  console.log(`✅ Seeded multi-tenant real estate data successfully!`);
  console.log(`  1) Gurugram: Signature Global City 79B`);
  console.log(`  2) Delhi: DLF One Midtown`);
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
