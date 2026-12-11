// Envío de correos (recuperar contraseña, confirmar el email).
//
// Opciones (la primera que esté configurada):
//  1) Resend: RESEND_API_KEY + EMAIL_FROM (p. ej. "NutriFit <hola@tudominio.com>").
//  2) SMTP (sirve Gmail con una «contraseña de aplicación»): SMTP_USER + SMTP_PASS,
//     y opcionalmente SMTP_HOST (por defecto smtp.gmail.com), SMTP_PORT (465) y EMAIL_FROM.
// Sin ninguna, los correos no se envían (en desarrollo se muestran en la consola).

import { AIError as HttpError } from './ai-error.js';

const RESEND_URL = process.env.RESEND_BASE_URL || 'https://api.resend.com';

export function mailDriver() {
    if (process.env.RESEND_API_KEY) return 'resend';
    if (process.env.SMTP_USER && process.env.SMTP_PASS) return 'smtp';
    if (process.env.NODE_ENV !== 'production' && process.env.MAIL_LOG === '1') return 'log';
    return null;
}

export const isMailConfigured = () => Boolean(mailDriver());

const fromAddress = () => process.env.EMAIL_FROM || (process.env.SMTP_USER ? `NutriFit <${process.env.SMTP_USER}>` : 'NutriFit <onboarding@resend.dev>');

let transport = null;

/** @param {{ to: string, subject: string, text: string, html: string }} mail */
export async function sendMail(mail) {
    const driver = mailDriver();
    if (!driver) throw new HttpError('El envío de correos no está configurado en el servidor.', 503);
    try {
        if (driver === 'log') {
            console.log(`[mail] para ${mail.to}: ${mail.subject}\n${mail.text}`);
            return;
        }
        if (driver === 'resend') {
            const res = await fetch(`${RESEND_URL}/emails`, {
                method: 'POST',
                headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.RESEND_API_KEY}` },
                body: JSON.stringify({ from: fromAddress(), to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
                signal: AbortSignal.timeout(15_000)
            });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(`Resend ${res.status}: ${String(data?.message ?? '').slice(0, 200)}`);
            }
            return;
        }
        const { default: nodemailer } = await import('nodemailer');
        const port = Number(process.env.SMTP_PORT || 465);
        transport ??= nodemailer.createTransport({
            host: process.env.SMTP_HOST || 'smtp.gmail.com',
            port,
            secure: port === 465,
            auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
            connectionTimeout: 10_000,
            socketTimeout: 15_000
        });
        await transport.sendMail({ from: fromAddress(), ...mail });
    } catch (err) {
        console.error('[mail] send failed:', err?.message);
        throw new HttpError('No se pudo enviar el correo. Inténtalo de nuevo en unos minutos.', 502);
    }
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function layout(title, intro, button, link, outro) {
    const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f2f2f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#000">
<div style="max-width:480px;margin:0 auto;padding:32px 20px">
<div style="background:#fff;border-radius:20px;padding:28px">
<p style="margin:0 0 6px;font-size:13px;font-weight:600;color:#248a3d">NutriFit</p>
<h1 style="margin:0 0 12px;font-size:22px">${esc(title)}</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.5;color:#3c3c43">${esc(intro)}</p>
<a href="${esc(link)}" style="display:inline-block;background:#248a3d;color:#fff;text-decoration:none;font-weight:600;font-size:16px;padding:13px 24px;border-radius:999px">${esc(button)}</a>
<p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#6c6c70">${esc(outro)}</p>
</div>
<p style="margin:16px 4px 0;font-size:12px;color:#6c6c70;word-break:break-all">Si el botón no funciona, copia este enlace: ${esc(link)}</p>
</div></body></html>`;
    return { html, text: `${title}\n\n${intro}\n\n${button}: ${link}\n\n${outro}` };
}

export function resetPasswordMail(to, link) {
    return {
        to,
        subject: 'Restablece tu contraseña de NutriFit',
        ...layout(
            'Restablece tu contraseña',
            'Has pedido cambiar la contraseña de tu cuenta. Pulsa el botón para elegir una nueva. El enlace caduca en 1 hora y solo se puede usar una vez.',
            'Elegir nueva contraseña',
            link,
            'Si no lo has pedido tú, ignora este correo: tu contraseña no cambiará.'
        )
    };
}

export function verifyEmailMail(to, link) {
    return {
        to,
        subject: 'Confirma tu correo en NutriFit',
        ...layout(
            'Confirma tu correo',
            'Pulsa el botón para confirmar que este correo es tuyo. Así podrás recuperar tu cuenta si olvidas la contraseña.',
            'Confirmar mi correo',
            link,
            'Si no has creado una cuenta en NutriFit, ignora este correo.'
        )
    };
}
