import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export type StaffRole = 'admin' | 'owner';

/** A staff account. Students are not stored here: they sign in with their university address. */
@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 254 })
  email: string;

  @Column({ type: 'varchar', length: 20 })
  role: StaffRole;

  @Column({ default: true })
  active: boolean;

  @Column({ default: false })
  builtIn: boolean;

  /** bcrypt hash. Null until an invited admin sets a password through the emailed link. */
  @Column({ type: 'varchar', length: 100, nullable: true, select: false })
  passwordHash: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true, select: false })
  passwordTokenHash: string | null;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  passwordTokenExpiresAt: Date | null;

  @Column({ type: 'int', default: 0, select: false })
  failedLogins: number;

  @Column({ type: 'timestamptz', nullable: true, select: false })
  lockedUntil: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @Column({ type: 'varchar', length: 254, nullable: true })
  createdBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;
}
