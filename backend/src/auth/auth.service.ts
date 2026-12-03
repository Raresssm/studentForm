import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { MoreThan, Repository } from 'typeorm';
import { MailService } from '../mail/mail.service.js';
import type { User } from '../users/user.entity.js';
import { UsersService } from '../users/users.service.js';
import { EmailVerification } from './email-verification.entity.js';
import type { SessionClaims } from './session.js';

const CODE_MINUTES = 10;
const RESEND_COOLDOWN_SECONDS = 60;
const MAX_CODES_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;
const STUDENT_SESSION_HOURS = 1;
const STAFF_SESSION_HOURS = 8;

/**
 * Sign-in for everyone. Students (@student.unitbv.ro) and staff (@unitbv.ro accounts added by a
 * super-admin) get an emailed 6-digit code. Only the default super-admin uses a password, and
 * only until a real super-admin takes over.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly studentDomain: string;
  private readonly secret: string;

  constructor(
    @InjectRepository(EmailVerification) private readonly codes: Repository<EmailVerification>,
    private readonly users: UsersService,
    private readonly mail: MailService,
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.studentDomain = config.get<string>('STUDENT_EMAIL_DOMAIN', 'student.unitbv.ro').toLowerCase();
    this.secret = config.getOrThrow<string>('JWT_SECRET');
  }

  /** What the sign-in page needs to know. Public: it reveals nothing that isn't on screen anyway. */
  async publicConfig() {
    return {
      studentDomain: this.studentDomain,
      defaultAdminEmail: this.users.defaultEmail,
      passwordLogin: await this.users.passwordLoginEnabled(),
    };
  }

  /** Emails a 6-digit code to a student address or an active staff account. */
  async requestCode(email: string) {
    await this.assertCanRequestCode(email);

    const latest = await this.codes.findOne({ where: { email }, order: { createdAt: 'DESC' } });
    if (latest) {
      const waited = (Date.now() - latest.createdAt.getTime()) / 1000;
      if (waited < RESEND_COOLDOWN_SECONDS) {
        const retryAfter = Math.ceil(RESEND_COOLDOWN_SECONDS - waited);
        throw new HttpException(
          { message: `Poti cere un cod nou peste ${retryAfter} secunde.`, retryAfter },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
    if ((await this.codes.countBy({ email, createdAt: MoreThan(hourAgo) })) >= MAX_CODES_PER_HOUR) {
      throw new HttpException(
        'Ai cerut prea multe coduri. Incearca din nou peste o ora.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // randomInt uses a cryptographically secure source; padStart keeps leading zeros.
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const record = await this.codes.save(
      this.codes.create({
        email,
        codeHash: this.hash(email, code),
        expiresAt: new Date(Date.now() + CODE_MINUTES * 60 * 1000),
      }),
    );

    try {
      await this.mail.sendVerificationCode(email, code, CODE_MINUTES);
    } catch (error) {
      // Don't leave a code the person never received blocking the resend timer.
      await this.codes.delete(record.id);
      this.logger.error(`Could not send verification email: ${String(error)}`);
      throw new ServiceUnavailableException('Emailul nu a putut fi trimis. Incearca din nou.');
    }

    return { email, expiresAt: record.expiresAt, resendAfterSeconds: RESEND_COOLDOWN_SECONDS };
  }

  /** Checks a code and, if it matches, returns a session for the person's role. */
  async confirmCode(email: string, code: string) {
    const latest = await this.codes.findOne({ where: { email }, order: { createdAt: 'DESC' } });
    if (!latest || latest.verifiedAt || latest.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('Codul a expirat sau nu mai este valabil. Cere un cod nou.');
    }

    // Count the attempt first, atomically, so parallel guesses can't exceed the limit.
    const counted = await this.codes
      .createQueryBuilder()
      .update()
      .set({ attempts: () => 'attempts + 1' })
      .where('id = :id AND attempts < :max', { id: latest.id, max: MAX_ATTEMPTS })
      .execute();
    if (!counted.affected) {
      throw new BadRequestException('Prea multe incercari gresite. Cere un cod nou.');
    }

    const expected = Buffer.from(latest.codeHash, 'hex');
    const given = Buffer.from(this.hash(email, code), 'hex');
    if (!timingSafeEqual(expected, given)) {
      const left = MAX_ATTEMPTS - (latest.attempts + 1);
      throw new BadRequestException(
        left > 0 ? `Cod gresit. Mai ai ${left} incercari.` : 'Cod gresit. Cere un cod nou.',
      );
    }
    await this.codes.update(latest.id, { verifiedAt: new Date() });

    // The role is decided now, not when the code was sent, in case access changed meanwhile.
    const staff = await this.users.findActiveByEmail(email);
    if (staff && !this.users.isDefault(email)) return this.staffSession(staff);
    if (this.isStudentEmail(email)) return this.studentSession(email);
    throw new BadRequestException('Adresa nu mai are acces.');
  }

  /** Password sign-in, which only the default super-admin has. */
  async passwordLogin(email: string, password: string) {
    if (!this.users.isDefault(email) || !(await this.users.passwordLoginEnabled())) {
      throw new BadRequestException('Autentificarea cu parola nu este disponibila pentru aceasta adresa.');
    }
    const { user, lockedMinutes } = await this.users.verifyDefaultPassword(email, password);
    if (lockedMinutes) {
      throw new HttpException(
        `Prea multe incercari gresite. Incearca din nou peste ${lockedMinutes} minute.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!user) throw new UnauthorizedException('Parola este gresita.');
    return this.staffSession(user);
  }

  private async staffSession(user: User) {
    await this.users.recordLogin(user);
    return this.session({ sub: user.id, email: user.email, role: user.role }, STAFF_SESSION_HOURS);
  }

  private studentSession(email: string) {
    return this.session({ sub: email, email, role: 'student' }, STUDENT_SESSION_HOURS);
  }

  private async session(claims: SessionClaims, hours: number) {
    const token = await this.jwt.signAsync(claims, { expiresIn: `${hours}h` });
    return { ...claims, token, expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000) };
  }

  /** Students sign in with their university address; staff with whatever address they were added with. */
  private async assertCanRequestCode(email: string) {
    if (this.users.isDefault(email)) {
      throw new BadRequestException('Contul implicit se conecteaza cu parola.');
    }
    if (this.isStudentEmail(email)) return;
    if (await this.users.findActiveByEmail(email)) return;
    throw new BadRequestException('Aceasta adresa nu are cont.');
  }

  private isStudentEmail(email: string) {
    const [local, domain, ...rest] = email.split('@');
    return Boolean(local) && rest.length === 0 && domain === this.studentDomain;
  }

  private hash(email: string, code: string) {
    return createHmac('sha256', this.secret).update(`${email}:${code}`).digest('hex');
  }
}
