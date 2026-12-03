import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Small key/value store; holds when each reset last ran. */
@Entity('app_state')
export class AppState {
  @PrimaryColumn({ length: 50 })
  key: string;

  @Column({ type: 'timestamptz' })
  value: Date;
}
