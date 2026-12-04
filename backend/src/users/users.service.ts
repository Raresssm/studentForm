import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'node:crypto';
import { IsNull, MoreThan, Not, Repository } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { User } from './user.entity.js';

const INVITES_PER_DAY = 20;
const PASSWORD_MAX_FAILURES = 5;
const PASSWORD_LOCK_MINUTES = 15;
const INVITE_LINK_HOURS = 24;
const RESET_LINK_HOURS = 1;
/** A new reset email is sent at most once a minute per account. */
const RESET_EMAIL_COOLDOWN_MS = 60_000;

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly defaultEmail: string;
  private readonly defaultPassword: string;
  private readonly appUrl: string;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.defaultEmail = config.get<string>('SUPERADMIN_EMAIL', 'admin@admin.ro').trim().toLowerCase();
    this.defaultPassword = config.get<string>('SUPERADMIN_PASSWORD', 'admin');
    this.appUrl = config.get<string>('FRONTEND_URL', 'http://localhost:5173').replace(/\/$/, '');
  }

  /** Creates the default super-admin, or brings it back to active, super-admin, original password. */
  async restoreDefaultSuperadmin() {
    // Remove a built-in account left under an older default address.
    await this.users.delete({ builtIn: true, email: Not(this.defaultEmail) });
    const existing = await this.users.findOneBy({ email: this.defaultEmail });
    const passwordHash = await bcrypt.hash(this.defaultPassword, 12);
    if (!existing) {
      await this.users.save(
        this.users.create({ email: this.defaultEmail, role: 'superadmin', builtIn: true, passwordHash, createdBy: null }),
      );
      this.logger.log(`Created the default super-admin ${this.defaultEmail}.`);
      return;
    }
    await this.users.update(existing.id, {
      role: 'superadmin',
      active: true,
      builtIn: true,
      passwordHash,
      failedLogins: 0,
      lockedUntil: null,
    });
  }

  /** Creates the default super-admin if it doesn't exist yet (e.g. after changing SUPERADMIN_EMAIL). */
  async ensureDefaultSuperadmin() {
    if (!(await this.users.existsBy({ email: this.defaultEmail }))) await this.restoreDefaultSuperadmin();
  }

  private isDefault(email: string) {
    return email === this.defaultEmail;
  }

  findActiveByEmail(email: string) {
    return this.users.findOneBy({ email, active: true });
  }

  /**
   * Checks a staff member's password. After PASSWORD_MAX_FAILURES wrong tries in a row, password
   * login for that account is locked for PASSWORD_LOCK_MINUTES. Stored in the database, so it holds
   * across server restarts and across Vercel function instances.
   */
  async verifyPassword(email: string, password: string): Promise<{ user?: User; lockedMinutes?: number }> {
    const user = await this.users.findOne({
      where: { email, active: true },
      select: { id: true, email: true, role: true, active: true, passwordHash: true, failedLogins: true, lockedUntil: true },
    });
    if (!user?.passwordHash) return {};
    if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      return { lockedMinutes: Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000) };
    }
    if (await bcrypt.compare(password, user.passwordHash)) {
      if (user.failedLogins || user.lockedUntil) await this.users.update(user.id, { failedLogins: 0, lockedUntil: null });
      return { user };
    }
    const failed = user.failedLogins + 1;
    const locked = failed >= PASSWORD_MAX_FAILURES;
    await this.users.update(user.id, {
      failedLogins: locked ? 0 : failed,
      lockedUntil: locked ? new Date(Date.now() + PASSWORD_LOCK_MINUTES * 60_000) : null,
    });
    return {};
  }

  /**
   * Records a sign-in. The first time another super-admin signs in, the default account is
   * switched off: the handover is complete and its password no longer works.
   */
  async recordLogin(user: User) {
    await this.users.update(user.id, { lastLoginAt: new Date() });
    if (user.role !== 'superadmin' || this.isDefault(user.email)) return;
    const result = await this.users.update({ email: this.defaultEmail, active: true }, { active: false });
    if (result.affected) {
      this.logger.log(`Default super-admin disabled: ${user.email} has signed in as super-admin.`);
    }
  }

  // ---------- Password links (invitation and recovery) ----------

  /** Emails a "forgot password" link. Silent when the address has no account, so it can't be probed. */
  async requestPasswordReset(email: string) {
    const user = await this.users.findOne({
      where: { email, active: true, builtIn: false },
      select: { id: true, email: true, passwordTokenExpiresAt: true },
    });
    if (!user) return;
    // When the current reset link was sent. Negative for an invitation link, which lasts longer.
    const expiresIn = (user.passwordTokenExpiresAt?.getTime() ?? 0) - Date.now();
    const resetSentAgo = RESET_LINK_HOURS * 60 * 60_000 - expiresIn;
    if (resetSentAgo >= 0 && resetSentAgo < RESET_EMAIL_COOLDOWN_MS) return;
    const link = await this.issuePasswordLink(user.id, RESET_LINK_HOURS);
    await this.mail.sendPasswordReset(user.email, link);
  }

  /** The account a valid, unexpired password link belongs to, or null. */
  async findByPasswordToken(token: string) {
    const user = await this.users.findOne({
      where: { passwordTokenHash: hashToken(token), active: true },
      select: { id: true, email: true, role: true, active: true, passwordTokenExpiresAt: true },
    });
    if (!user?.passwordTokenExpiresAt || user.passwordTokenExpiresAt.getTime() < Date.now()) return null;
    return user;
  }

  /** Sets the password through a link; the link then stops working. */
  async setPasswordWithToken(token: string, password: string) {
    const user = await this.findByPasswordToken(token);
    if (!user) throw new BadRequestException('Linkul nu mai este valabil. Cere unul nou.');
    await this.users.update(user.id, {
      passwordHash: await bcrypt.hash(password, 12),
      passwordTokenHash: null,
      passwordTokenExpiresAt: null,
      failedLogins: 0,
      lockedUntil: null,
    });
    return user;
  }

  /** Stores a new one-time token (only its hash) and returns the link that carries it. */
  private async issuePasswordLink(userId: string, hours: number) {
    const token = randomBytes(32).toString('hex');
    await this.users.update(userId, {
      passwordTokenHash: hashToken(token),
      passwordTokenExpiresAt: new Date(Date.now() + hours * 60 * 60_000),
    });
    return `${this.appUrl}/parola?token=${token}`;
  }

  // ---------- Account management (super-admins) ----------

  async list() {
    const users = await this.users.find({
      order: { createdAt: 'ASC' },
      select: {
        id: true,
        email: true,
        role: true,
        active: true,
        builtIn: true,
        createdAt: true,
        createdBy: true,
        lastLoginAt: true,
        passwordHash: true,
      },
    });
    return users.map((user) => this.toView(user));
  }

  /** Adds an account and emails an invitation with a link to set the password. */
  async create(dto: CreateUserDto, actorEmail: string) {
    if (await this.users.existsBy({ email: dto.email })) {
      throw new ConflictException('Exista deja un utilizator cu aceasta adresa.');
    }
    await this.assertInviteQuota();
    const user = await this.users.save(
      this.users.create({ email: dto.email, role: dto.role, createdBy: actorEmail }),
    );
    await this.sendInvite(user, actorEmail);
    return this.toView(user);
  }

  /** Sends a fresh invitation link, e.g. when the first one expired. */
  async resendInvite(id: string, actorEmail: string) {
    const user = await this.findOrThrow(id);
    if (user.builtIn) throw new BadRequestException('Contul implicit nu primeste invitatii.');
    if (!user.active) throw new BadRequestException('Activeaza contul inainte de a retrimite invitatia.');
    await this.sendInvite(user, actorEmail);
    return { id };
  }

  async update(id: string, dto: UpdateUserDto, actorEmail: string) {
    const user = await this.findOrThrow(id);

    const deactivating = dto.active === false && user.active;
    const demoting = dto.role === 'admin' && user.role === 'superadmin';
    if (user.email === actorEmail && (deactivating || (dto.role && dto.role !== user.role))) {
      throw new BadRequestException('Nu iti poti modifica propriul cont.');
    }
    if (deactivating || demoting) await this.assertNotLastSuperadmin(user);

    if (dto.role) user.role = dto.role;
    if (dto.active !== undefined) user.active = dto.active;
    await this.users.update(user.id, { role: user.role, active: user.active });
    return (await this.list()).find((u) => u.id === user.id);
  }

  async remove(id: string, actorEmail: string) {
    const user = await this.findOrThrow(id);
    if (user.email === actorEmail) throw new BadRequestException('Nu iti poti sterge propriul cont.');
    await this.assertNotLastSuperadmin(user);
    await this.users.delete(user.id);
    return { id };
  }

  /** Deletes every account a super-admin added (the default super-admin stays). */
  async deleteAddedAccounts() {
    const result = await this.users.delete({ builtIn: false });
    return result.affected ?? 0;
  }

  private async sendInvite(user: User, actorEmail: string) {
    const link = await this.issuePasswordLink(user.id, INVITE_LINK_HOURS);
    try {
      await this.mail.sendStaffInvite(user.email, user.role, actorEmail, link);
    } catch (error) {
      this.logger.warn(`Could not send invite to ${user.email}: ${String(error)}`);
      throw new HttpException('Contul a fost creat, dar emailul nu a putut fi trimis. Retrimite invitatia.', HttpStatus.SERVICE_UNAVAILABLE);
    }
  }

  private async assertInviteQuota() {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if ((await this.users.countBy({ createdBy: Not(IsNull()), createdAt: MoreThan(dayAgo) })) >= INVITES_PER_DAY) {
      throw new HttpException(`Limita de ${INVITES_PER_DAY} de invitatii pe zi a fost atinsa.`, HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private async findOrThrow(id: string) {
    const user = await this.users.findOneBy({ id });
    if (!user) throw new NotFoundException('Utilizatorul nu a fost gasit.');
    return user;
  }

  private async assertNotLastSuperadmin(user: User) {
    if (user.role !== 'superadmin' || !user.active) return;
    if ((await this.users.countBy({ role: 'superadmin', active: true })) <= 1) {
      throw new BadRequestException('Trebuie sa ramana cel putin un superadministrator activ.');
    }
  }

  private toView(user: User) {
    const {
      passwordHash,
      failedLogins: _failed,
      lockedUntil: _locked,
      passwordTokenHash: _token,
      passwordTokenExpiresAt: _expires,
      ...rest
    } = user;
    return { ...rest, isDefault: this.isDefault(user.email), hasPassword: Boolean(passwordHash) };
  }
}
