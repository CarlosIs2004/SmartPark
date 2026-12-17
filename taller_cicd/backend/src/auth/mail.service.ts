import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  constructor(private readonly config: ConfigService) {}

  async enviarCodigo(destino: string, codigo: string): Promise<void> {
    const transport = nodemailer.createTransport({
      host: this.config.get<string>('SMTP_HOST') ?? '127.0.0.1',
      port: Number(this.config.get<string>('SMTP_PORT') ?? '1025'),
      secure: false,
    });
    await transport.sendMail({
      from: 'Biblioteca laboratorio <no-reply@biblioteca.test>',
      to: destino,
      subject: 'Código de verificación — biblioteca',
      text: `Código: ${codigo}\nCaduca en 10 minutos. No lo compartas.`,
    });
  }
}
