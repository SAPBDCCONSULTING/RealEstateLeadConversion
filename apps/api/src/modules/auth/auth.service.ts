import { Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../database/prisma.service';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  /** Hash a plaintext password with bcrypt */
  async hashPassword(password: string): Promise<string> {
    const saltRounds = 10;
    return bcrypt.hash(password, saltRounds);
  }

  /** Verify password against stored bcrypt hash, with auto-upgrade for legacy plaintext */
  async verifyPassword(password: string, user: { id: string; password: string | null }): Promise<boolean> {
    if (!user.password) {
      return false;
    }

    // Check if legacy plaintext password (not yet hashed)
    if (!user.password.startsWith('$2a$') && !user.password.startsWith('$2b$')) {
      if (password === user.password) {
        // Upgrade legacy plaintext to secure bcrypt hash
        const newHash = await this.hashPassword(password);
        await this.prisma.user.update({
          where: { id: user.id },
          data: { password: newHash },
        });
        this.logger.log(`Upgraded legacy plaintext password to bcrypt hash for user ${user.id}`);
        return true;
      }
      return false;
    }

    return bcrypt.compare(password, user.password);
  }

  /** Validate user credentials and return JWT */
  async login(email: string, password?: string) {
    if (!email || !password) {
      return null;
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { tenant: true },
    });
    if (!user || !user.isActive) {
      return null;
    }

    const isMatch = await this.verifyPassword(password, user);
    if (!isMatch) {
      this.logger.warn(`Failed login attempt with invalid password for user: ${email}`);
      return null;
    }

    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
    };

    const s = (user.tenant?.settings as any) || {};

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
        tenant: user.tenant
          ? {
              id: user.tenant.id,
              name: user.tenant.name,
              slug: user.tenant.slug,
              city: s.city || 'N/A',
              state: s.state || 'N/A',
            }
          : null,
      },
    };
  }

  /** Validate a JWT payload and return the user */
  async validateUser(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId, isActive: true },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        tenantId: true,
      },
    });
  }
}
