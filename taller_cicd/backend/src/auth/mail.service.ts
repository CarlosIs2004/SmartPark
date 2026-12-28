import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  constructor(private readonly config: ConfigService) {}

  async enviarCodigo(destino: string, username: string, codigo: string): Promise<void> {
    const transport = nodemailer.createTransport({
      host: this.config.get<string>('SMTP_HOST') ?? '127.0.0.1',
      port: Number(this.config.get<string>('SMTP_PORT') ?? '1025'),
      secure: false,
    });
    await transport.sendMail({
      from: 'SmartPark <no-reply@smartpark.test>',
      to: destino,
      subject: 'Active su cuenta de SmartPark',
      text: [
        `Usuario: ${username}`,
        `Código: ${codigo}`,
        '',
        'En SmartPark, elija «Primer ingreso» y defina su contraseña con este código.',
        'Vence en 10 minutos y sirve una sola vez. No lo comparta.',
      ].join('\n'),
    });
  }
}
