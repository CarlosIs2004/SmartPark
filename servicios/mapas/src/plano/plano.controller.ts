import { Controller, Get } from '@nestjs/common';
import { PlanoService } from './plano.service';

@Controller('plano')
export class PlanoController {
  constructor(private readonly plano: PlanoService) {}

  @Get()
  obtener() {
    return this.plano.obtener();
  }
}
