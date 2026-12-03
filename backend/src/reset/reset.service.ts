import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EmailVerification } from '../auth/email-verification.entity.js';
import { Student } from '../students/student.entity.js';
import { UsersService } from '../users/users.service.js';
import { AppState } from './app-state.entity.js';

/** Accounts reset at every quarter hour (:00, :15, :30, :45). */
export const ACCOUNTS_RESET_MINUTES = 15;
/** All data resets at every full hour. */
export const DATA_RESET_MINUTES = 60;
/** How often one server instance looks at the clock, at most. */
const CHECK_INTERVAL_MS = 20_000;

/**
 * The app is a public demo, so nothing is kept for long. Resets follow the clock:
 * - every 15 minutes: added admins and super-admins are deleted, admin@admin.ro is restored;
 * - every hour: every student, document and sign-in code is deleted.
 *
 * There is no timer: every request (and startup) checks whether a reset time has passed since the
 * last reset, so it also works on Vercel, where nothing runs between requests. The last reset
 * times are stored in the database and claimed atomically, so parallel instances reset only once.
 */
@Injectable()
export class ResetService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ResetService.name);
  private lastCheck = 0;
  private running?: Promise<void>;

  constructor(
    @InjectRepository(Student) private readonly students: Repository<Student>,
    @InjectRepository(EmailVerification) private readonly codes: Repository<EmailVerification>,
    @InjectRepository(AppState) private readonly state: Repository<AppState>,
    private readonly users: UsersService,
  ) {}

  async onApplicationBootstrap() {
    await this.check(true);
    await this.users.ensureDefaultSuperadmin();
  }

  /** Runs any reset that is due. Cheap when none is: at most one look every CHECK_INTERVAL_MS. */
  async check(force = false) {
    if (!force && Date.now() - this.lastCheck < CHECK_INTERVAL_MS) return;
    this.lastCheck = Date.now();
    this.running ??= this.runDue().finally(() => (this.running = undefined));
    await this.running;
  }

  private async runDue() {
    if (await this.claim('accounts-reset', ACCOUNTS_RESET_MINUTES)) await this.resetAccounts();
    if (await this.claim('data-reset', DATA_RESET_MINUTES)) await this.resetData();
  }

  /**
   * True if a reset time has passed since this reset last ran, and this caller won the right to
   * run it: the conditional UPDATE succeeds for only one instance per reset time.
   */
  private async claim(key: string, minutes: number) {
    const period = minutes * 60_000;
    const due = new Date(Math.floor(Date.now() / period) * period);
    await this.state.createQueryBuilder().insert().values({ key, value: new Date(0) }).orIgnore().execute();
    const result = await this.state
      .createQueryBuilder()
      .update()
      .set({ value: due })
      .where('key = :key AND value < :due', { key, due })
      .execute();
    return Boolean(result.affected);
  }

  /** Deletes every added admin and super-admin, and restores the default super-admin. */
  async resetAccounts() {
    const removed = await this.users.deleteAddedAccounts();
    await this.users.restoreDefaultSuperadmin();
    this.logger.log(`Accounts reset: removed ${removed} added accounts, default super-admin restored.`);
  }

  /** Deletes every student (their documents go with them) and every sign-in code. */
  async resetData() {
    // Deleting students also deletes their documents: the foreign key cascades.
    const students = await this.students.createQueryBuilder().delete().execute();
    await this.codes.createQueryBuilder().delete().execute();
    this.logger.log(`Data reset: removed ${students.affected ?? 0} students and their documents.`);
  }
}
