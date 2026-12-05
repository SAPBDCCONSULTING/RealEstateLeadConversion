import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { UserRole, ProjectStatus, Prisma } from '@prisma/client';

export interface CreateTenantDto {
  name: string;
  slug: string;
  city?: string;
  state?: string;
  whatsappNumber?: string;
  settings?: Record<string, unknown>;
}

export interface CreateProjectDto {
  tenantId: string;
  name: string;
  reraId?: string;
  description?: string;
  location?: string;
  city?: string;
  state?: string;
  configurations?: any[];
  amenities?: string[];
  possessionDate?: string | Date;
  paymentPlans?: any[];
}

export interface CreateUserDto {
  tenantId: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
}

@Injectable()
export class AdminService {
  private readonly logger = new Logger(AdminService.name);

  constructor(private readonly prisma: PrismaService) {}

  // ==========================================
  // 1. TENANT MANAGEMENT
  // ==========================================
  async findAllTenants() {
    const tenants = await this.prisma.tenant.findMany({
      include: {
        _count: {
          select: {
            projects: true,
            users: true,
            leads: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return tenants.map((t) => {
      const s = (t.settings as any) || {};
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        city: s.city || 'N/A',
        state: s.state || 'N/A',
        whatsappNumber: s.whatsappNumber || 'N/A',
        projectCount: t._count.projects,
        userCount: t._count.users,
        leadCount: t._count.leads,
        settings: s,
        createdAt: t.createdAt,
      };
    });
  }

  async findTenantById(id: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id },
      include: {
        projects: true,
        users: true,
      },
    });

    if (!tenant) throw new NotFoundException(`Tenant ${id} not found`);
    return tenant;
  }

  async createTenant(dto: CreateTenantDto) {
    const defaultSettings = {
      city: dto.city || 'Dubai',
      state: dto.state || 'Dubai',
      currency: 'AED',
      timezone: 'Asia/Dubai',
      whatsappNumber: dto.whatsappNumber || '+971500000000',
      workingHours: {
        start: '09:00',
        end: '19:00',
        timezone: 'Asia/Dubai',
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
      ...(dto.settings || {}),
    };

    return this.prisma.tenant.create({
      data: {
        name: dto.name,
        slug: dto.slug,
        settings: defaultSettings as Prisma.InputJsonValue,
      },
    });
  }

  async updateTenantSettings(id: string, newSettings: Record<string, unknown>) {
    const tenant = await this.findTenantById(id);
    const existing = (tenant.settings as any) || {};
    const merged = { ...existing, ...newSettings };

    return this.prisma.tenant.update({
      where: { id },
      data: {
        settings: merged as Prisma.InputJsonValue,
      },
    });
  }

  // ==========================================
  // 2. PROJECT MANAGEMENT (FR-7.1)
  // ==========================================
  async findAllProjects(tenantId?: string) {
    return this.prisma.project.findMany({
      where: {
        ...(tenantId && { tenantId }),
      },
      include: {
        tenant: {
          select: { id: true, name: true, slug: true },
        },
        knowledgeItems: { orderBy: { priority: 'desc' } },
        _count: {
          select: { knowledgeItems: true, leads: true, visitRequests: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findProjectById(id: string) {
    const project = await this.prisma.project.findUnique({
      where: { id },
      include: {
        tenant: true,
        knowledgeItems: {
          orderBy: [{ priority: 'desc' }, { category: 'asc' }],
        },
      },
    });

    if (!project) throw new NotFoundException(`Project ${id} not found`);
    return project;
  }

  async createProject(dto: CreateProjectDto) {
    return this.prisma.project.create({
      data: {
        tenantId: dto.tenantId,
        name: dto.name,
        reraId: dto.reraId,
        description: dto.description,
        location: dto.location,
        city: dto.city,
        state: dto.state,
        configurations: (dto.configurations || []) as Prisma.InputJsonValue,
        amenities: dto.amenities || [],
        possessionDate: dto.possessionDate ? new Date(dto.possessionDate) : null,
        paymentPlans: (dto.paymentPlans || []) as Prisma.InputJsonValue,
        status: ProjectStatus.ACTIVE,
      },
    });
  }

  async updateProject(id: string, data: Partial<CreateProjectDto> & { status?: ProjectStatus }) {
    return this.prisma.project.update({
      where: { id },
      data: {
        name: data.name,
        reraId: data.reraId,
        description: data.description,
        location: data.location,
        city: data.city,
        state: data.state,
        configurations: data.configurations ? (data.configurations as Prisma.InputJsonValue) : undefined,
        amenities: data.amenities,
        possessionDate: data.possessionDate ? new Date(data.possessionDate) : undefined,
        paymentPlans: data.paymentPlans ? (data.paymentPlans as Prisma.InputJsonValue) : undefined,
        status: data.status,
      },
    });
  }

  async deleteProject(id: string) {
    return this.prisma.project.update({
      where: { id },
      data: { status: ProjectStatus.INACTIVE },
    });
  }

  // ==========================================
  // 3. USER MANAGEMENT (FR-7.3)
  // ==========================================
  async findAllUsers(tenantId?: string, role?: UserRole) {
    return this.prisma.user.findMany({
      where: {
        ...(tenantId && { tenantId }),
        ...(role && { role }),
      },
      include: {
        tenant: {
          select: { id: true, name: true },
        },
        _count: {
          select: { assignedLeads: true, assignedVisits: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createUser(dto: CreateUserDto) {
    return this.prisma.user.create({
      data: {
        tenantId: dto.tenantId,
        name: dto.name,
        email: dto.email,
        phone: dto.phone,
        role: dto.role,
      },
    });
  }

  async updateUser(id: string, data: { name?: string; phone?: string; role?: UserRole }) {
    return this.prisma.user.update({
      where: { id },
      data,
    });
  }
}
