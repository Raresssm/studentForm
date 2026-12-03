import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { Student } from './student.entity.js';

@Injectable()
export class StudentsService {
  constructor(@InjectRepository(Student) private readonly students: Repository<Student>) {}

  /** Saves the form. `email` is the address proven by the verification token. */
  create(dto: CreateStudentDto, email: string): Promise<Student> {
    return this.students.save(
      this.students.create({ ...dto, email, notes: dto.notes ? dto.notes : null }),
    );
  }

  async findOne(id: string): Promise<Student> {
    const student = await this.students.findOneBy({ id });
    if (!student) throw new NotFoundException('Studentul nu a fost gasit.');
    return student;
  }
}
