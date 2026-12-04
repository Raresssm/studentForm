import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('app_state')
export class AppState {
  @PrimaryColumn({ length: 50 })
  key: string;

  @Column({ type: 'timestamptz' })
  value: Date;
}
