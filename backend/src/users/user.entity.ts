import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type StaffRole = 'admin' | 'superadmin';

/** A staff account. Students are not stored here: they sign in with their university address. */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 254 })
  email: string;

  /** admin: sees signed documents. superadmin: also manages users. */
  @Column({ type: 'varchar', length: 20 })
  role: StaffRole;

  /** Deactivated accounts can't sign in; their history stays. */
  @Column({ default: true })
  active: boolean;

  /** Created by the app itself (the default super-admin), not added by a person. */
  @Column({ default: false })
  builtIn: boolean;

  /** Only the default super-admin has a password; everyone else signs in with an emailed code. */
  @Column({ type: 'varchar', length: 100, nullable: true, select: false })
  passwordHash: string | null;

  /** Wrong passwords in a row (default super-admin only); 5 locks password login. */
  @Column({ type: 'int', default: 0, select: false })
  failedLogins: number;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  lockedUntil: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  /** Who added this account; null for built-in accounts. */
  @Column({ type: 'varchar', length: 254, nullable: true })
  createdBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;
}
