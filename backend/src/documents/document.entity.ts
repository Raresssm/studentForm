import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  type Relation,
} from 'typeorm';
import { Student } from '../students/student.entity.js';

// Named StudentDocument to avoid clashing with the DOM/global `Document` type.
@Entity('documents')
export class StudentDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Student, (student) => student.documents, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'studentId' })
  student: Relation<Student>;

  @Column({ type: 'uuid' })
  studentId: string;

  /** The PDF file. Replaced by the signed version once a signature is added. */
  @Column({ type: 'bytea', select: false })
  pdf: Buffer;

  /** The student's signature image (PNG or JPEG). */
  @Column({ type: 'bytea', nullable: true, select: false })
  signature: Buffer | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  signatureMimeType: string | null;

  /** How the signature was provided: an uploaded image or drawn on the site. */
  @Column({ type: 'varchar', length: 10, nullable: true })
  signatureSource: 'upload' | 'drawn' | null;

  @CreateDateColumn({ type: 'timestamptz' })
  generatedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  signedAt: Date | null;
}
