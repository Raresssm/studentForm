import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

interface Message {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Sends email. With BREVO_API_KEY it uses Brevo's HTTPS API, which works on hosts that block SMTP
 * (Vercel, Render and Railway free plans). Otherwise it uses the SMTP account in .env (Gmail).
 */
@Injectable()
export class MailService {
  private readonly brevoKey?: string;
  private readonly transporter?: Transporter;
  private readonly sender: { name?: string; email: string };
  private readonly from: string;
  private readonly appUrl: string;

  constructor(config: ConfigService) {
    this.brevoKey = config.get<string>('BREVO_API_KEY') || undefined;
    if (!this.brevoKey) {
      const host = config.get<string>('SMTP_HOST');
      const user = config.get<string>('SMTP_USER');
      const pass = config.get<string>('SMTP_PASS');
      if (!host || !user || !pass) throw new Error('Set BREVO_API_KEY, or SMTP_HOST, SMTP_USER and SMTP_PASS');
      const port = Number(config.get('SMTP_PORT', 465));
      // 465 = TLS from the start; 587 upgrades with STARTTLS.
      this.transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    }
    this.from = config.get<string>('MAIL_FROM') ?? config.get<string>('SMTP_USER') ?? '';
    // "Name <address>" or just "address".
    const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(this.from);
    this.sender = match ? { name: match[1] || undefined, email: match[2] } : { email: this.from };
    if (!this.sender.email) throw new Error('Set MAIL_FROM to the sender address');
    this.appUrl = config.get<string>('FRONTEND_URL', 'http://localhost:5173');
  }

  async sendVerificationCode(to: string, code: string, minutesValid: number) {
    await this.send({
      to,
      subject: `Codul de verificare: ${code}`,
      text: [
        'Buna ziua,',
        '',
        `Codul de verificare pentru Declaratii Studenti este: ${code}`,
        `Codul este valabil ${minutesValid} minute.`,
        '',
        'Daca nu ati solicitat acest cod, puteti ignora acest mesaj.',
      ].join('\n'),
      html: `
        <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1c1d21">
          <p style="margin:0 0 16px">Buna ziua,</p>
          <p style="margin:0 0 16px">Codul de verificare pentru <strong>Declaratii Studenti</strong> este:</p>
          <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:8px;color:#23336b">${code}</p>
          <p style="margin:0 0 16px;color:#62646c">Codul este valabil ${minutesValid} minute.</p>
          <p style="margin:0;color:#62646c;font-size:13px">Daca nu ati solicitat acest cod, puteti ignora acest mesaj.</p>
        </div>`,
    });
  }

  async sendStaffInvite(to: string, role: string, invitedBy: string) {
    const url = this.appUrl;
    const roleName = role === 'superadmin' ? 'superadministrator' : 'administrator';
    await this.send({
      to,
      subject: 'Ai primit acces in Declaratii Studenti',
      text: [
        'Buna ziua,',
        '',
        `${invitedBy} v-a adaugat ca ${roleName} in Declaratii Studenti.`,
        `Intrati pe ${url}, alegeti "Cont de administrator" si folositi aceasta adresa de email.`,
      ].join('\n'),
      html: `
        <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#1c1d21">
          <p style="margin:0 0 16px">Buna ziua,</p>
          <p style="margin:0 0 16px"><strong>${invitedBy}</strong> v-a adaugat ca <strong>${roleName}</strong> in Declaratii Studenti.</p>
          <p style="margin:0 0 24px">Alegeti „Cont de administrator” si folositi aceasta adresa de email.</p>
          <p style="margin:0"><a href="${url}" style="display:inline-block;padding:10px 18px;background:#23336b;color:#fff;border-radius:8px;text-decoration:none;font-weight:600">Conectare</a></p>
        </div>`,
    });
  }

  private async send(message: Message) {
    if (!this.brevoKey) {
      await this.transporter!.sendMail({ from: this.from, ...message });
      return;
    }
    const response = await fetch(BREVO_URL, {
      method: 'POST',
      headers: { 'api-key': this.brevoKey, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: this.sender,
        to: [{ email: message.to }],
        subject: message.subject,
        textContent: message.text,
        htmlContent: message.html,
      }),
    });
    if (!response.ok) throw new Error(`Brevo ${response.status}: ${await response.text()}`);
  }
}
