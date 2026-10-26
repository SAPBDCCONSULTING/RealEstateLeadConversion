import { PrismaClient, UserRole, ProjectStatus } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database with test real estate data...');

  // 1. Create Demo Tenant
  const tenant = await prisma.tenant.upsert({
    where: { slug: 'signature-global' },
    update: {},
    create: {
      name: 'Signature Global Developers',
      slug: 'signature-global',
      settings: {
        currency: 'INR',
        timezone: 'Asia/Kolkata',
        whatsappNumber: '+919876543210',
      },
    },
  });

  console.log(`✅ Tenant created/ready: ${tenant.name} (${tenant.id})`);

  // 2. Create Users
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@signatureglobal.in' },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'Rajesh Sharma',
      email: 'admin@signatureglobal.in',
      phone: '+919811122233',
      role: UserRole.CUSTOMER_ADMIN,
    },
  });

  const salesExec = await prisma.user.upsert({
    where: { email: 'vikram.sales@signatureglobal.in' },
    update: {},
    create: {
      tenantId: tenant.id,
      name: 'Vikram Mehta',
      email: 'vikram.sales@signatureglobal.in',
      phone: '+919822233344',
      role: UserRole.SALES_EXECUTIVE,
    },
  });

  console.log(`✅ Users created: Admin (${adminUser.email}), Sales Rep (${salesExec.email})`);

  // 3. Create Test Project
  const project = await prisma.project.create({
    data: {
      tenantId: tenant.id,
      name: 'Signature Global City 79B',
      reraId: 'RC/REP/HARERA/GGM/680/412/2023/24',
      description: 'Luxury low-rise independent floors located in Sector 79B, Gurgaon.',
      location: 'Sector 79B, Southern Peripheral Road',
      city: 'Gurgaon',
      state: 'Haryana',
      configurations: [
        {
          type: '2BHK+2T',
          area: '1055 sq.ft',
          priceRange: '₹1.15 Cr - ₹1.25 Cr',
        },
        {
          type: '3BHK+3T',
          area: '1525 sq.ft',
          priceRange: '₹1.65 Cr - ₹1.85 Cr',
        },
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

  console.log(`✅ Project created: ${project.name} (${project.id})`);

  // 4. Create Grounded Knowledge Items for AI
  const knowledgeItems = [
    {
      projectId: project.id,
      category: 'PRICING',
      question: 'What is the starting price for 2BHK and 3BHK?',
      answer: 'The 2BHK floors start at ₹1.15 Cr (1055 sq.ft) and 3BHK floors start at ₹1.65 Cr (1525 sq.ft). Prices exclude GST, registry, and possessional charges.',
      isApproved: true,
      priority: 10,
    },
    {
      projectId: project.id,
      category: 'LOCATION',
      question: 'Where is the project located and how is connectivity?',
      answer: 'Signature Global City 79B is located right off Southern Peripheral Road (SPR) in Sector 79B, Gurgaon. It is 5 minutes from NH-48 and 25 minutes from Cyber City.',
      isApproved: true,
      priority: 9,
    },
    {
      projectId: project.id,
      category: 'POSSESSION',
      question: 'When will possession be handed over?',
      answer: 'Possession is scheduled for December 2026 as per the RERA compliance timeline.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: project.id,
      category: 'PAYMENT_PLAN',
      question: 'What payment plans are available?',
      answer: 'We offer a standard Construction Linked Plan (CLP) and a flexible 25:25:50 plan for pre-approved home buyers.',
      isApproved: true,
      priority: 8,
    },
    {
      projectId: project.id,
      category: 'VISIT',
      question: 'Can I visit the sample flat?',
      answer: 'Yes! The sample flat is ready at the site office. Site visits are arranged Monday to Sunday between 10:00 AM and 6:30 PM.',
      isApproved: true,
      priority: 10,
    },
  ];

  for (const item of knowledgeItems) {
    await prisma.knowledgeItem.create({ data: item });
  }

  console.log(`✅ Added ${knowledgeItems.length} verified knowledge base items.`);
  console.log('🎉 Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seeding error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
