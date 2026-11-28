import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;
  transporter = env.SMTP_HOST
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      })
    : // No SMTP configured: build the message but don't send it (logged instead).
      nodemailer.createTransport({ jsonTransport: true });
  return transporter;
}

/** Exposed as an object so the transport can be swapped or spied on in tests. */
export const mailService = {
  isSmtpConfigured: () => Boolean(env.SMTP_HOST),

  async send(message: MailMessage): Promise<void> {
    await getTransporter().sendMail({ from: env.MAIL_FROM, ...message });
    if (env.SMTP_HOST) logger.info(`[mail] sent "${message.subject}" to ${message.to}`);
    else logger.info(`[mail:console] to=${message.to} subject="${message.subject}"`);
  },
};
