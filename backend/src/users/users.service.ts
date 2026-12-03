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
import { IsNull, MoreThan, Not, Repository } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { User } from './user.entity.js';

const INVITES_PER_DAY = 20;
const PASSWORD_MAX_FAILURES = 5;
const PASSWORD_LOCK_MINUTES = 15;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  readonly defaultEmail: string;
  private readonly defaultPassword: string;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.defaultEmail = config.get<string>('SUPERADMIN_EMAIL', 'admin@admin.ro').trim().toLowerCase();
    this.defaultPassword = config.get<string>('SUPERADMIN_PASSWORD', 'admin');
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

  isDefault(email: string) {
    return email === this.defaultEmail;
  }

  /** The password box only exists while the default super-admin is active. */
  passwordLoginEnabled() {
    return this.users.existsBy({ email: this.defaultEmail, active: true });
  }

  /**
   * Checks the default super-admin's password. After PASSWORD_MAX_FAILURES wrong tries in a row,
   * password login is locked for PASSWORD_LOCK_MINUTES. Stored in the database, so it holds across
   * server restarts and across Vercel function instances.
   */
  async verifyDefaultPassword(email: string, password: string): Promise<{ user?: User; lockedMinutes?: number }> {
    if (!this.isDefault(email)) return {};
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

  findActiveByEmail(email: string) {
    return this.users.findOneBy({ email, active: true });
  }

  /**
   * Records a sign-in. The first time another super-admin signs in with their own email, the
   * default account is switched off: the handover is complete and the password no longer works.
   */
  async recordLogin(user: User) {
    await this.users.update(user.id, { lastLoginAt: new Date() });
    if (user.role !== 'superadmin' || this.isDefault(user.email)) return;
    const result = await this.users.update({ email: this.defaultEmail, active: true }, { active: false });
    if (result.affected) {
      this.logger.log(`Default super-admin disabled: ${user.email} has signed in as super-admin.`);
    }
  }

  async list() {
    const users = await this.users.find({ order: { createdAt: 'ASC' } });
    return users.map((user) => this.toView(user));
  }

  async create(dto: CreateUserDto, actorEmail: string) {
    if (await this.users.existsBy({ email: dto.email })) {
      throw new ConflictException('Exista deja un utilizator cu aceasta adresa.');
    }
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if ((await this.users.countBy({ createdBy: Not(IsNull()), createdAt: MoreThan(dayAgo) })) >= INVITES_PER_DAY) {
      throw new HttpException(
        `Limita de ${INVITES_PER_DAY} de invitatii pe zi a fost atinsa.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.users.save(
      this.users.create({ email: dto.email, role: dto.role, createdBy: actorEmail }),
    );
    // The account works even if the invite fails to send, so don't fail the request over it.
    this.mail
      .sendStaffInvite(user.email, user.role, actorEmail)
      .catch((error) => this.logger.warn(`Could not send invite to ${user.email}: ${String(error)}`));
    return this.toView(user);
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
    return this.toView(await this.users.save(user));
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
    const { passwordHash: _hash, failedLogins: _failed, lockedUntil: _locked, ...rest } = user;
    return { ...rest, isDefault: this.isDefault(user.email) };
  }
}
