"""Free-tier Email OTP service supporting Brevo HTTP API, Gmail SMTP, Resend API, and Console."""

import asyncio
import logging
import smtplib
from email.message import EmailMessage
from email.utils import parseaddr

from fastapi import HTTPException
import httpx

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


def build_otp_email_html(otp: str, full_name: str = "") -> str:
    """Build a dark-emerald/clean PatchPilot HTML verification email."""
    greeting = f"Hi {full_name}," if full_name else "Hello,"
    return f"""<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /></head>
<body style="margin:0;padding:32px 16px;background-color:#F9FAFB;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#09090B;">
  <div style="max-width:460px;margin:0 auto;background:#FFFFFF;border:1px solid #E4E4E7;border-radius:16px;padding:32px;">
    <div style="font-size:16px;font-weight:700;color:#09090B;letter-spacing:-0.02em;">PatchPilot</div>
    <div style="font-size:12px;color:#71717A;margin-top:2px;">Autonomous bug-fixing with human-in-the-loop control.</div>
    <hr style="border:none;border-top:1px solid #F4F4F5;margin:20px 0;" />
    <p style="font-size:14px;line-height:1.6;margin:0 0 12px;color:#27272A;">{greeting}</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px;color:#52525B;">
      Use the 6-digit verification code below to sign in to your isolated PatchPilot workspace:
    </p>
    <div style="background:#F8FAFC;border:1px solid #E4E4E7;border-radius:12px;padding:18px;text-align:center;margin-bottom:20px;">
      <span style="font-family:'JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:700;letter-spacing:0.24em;color:#09090B;">{otp}</span>
    </div>
    <p style="font-size:12px;line-height:1.5;color:#71717A;margin:0 0 8px;">
      This code expires in <strong>5 minutes</strong> and can only be used once.
    </p>
    <p style="font-size:11px;line-height:1.5;color:#A1A1AA;margin:0;">
      Security notice: If you did not request this code, you can safely ignore this email. Never share your OTP with anyone.
    </p>
  </div>
</body>
</html>"""


def _send_smtp_sync(to_email: str, subject: str, html_body: str, otp: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = subject
    msg["From"] = settings.email_from
    msg["To"] = to_email
    msg.set_content(f"Your PatchPilot verification code is: {otp} (expires in 5 minutes).")
    msg.add_alternative(html_body, subtype="html")

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=5) as server:
        server.starttls()
        server.login(settings.smtp_user, settings.smtp_password)
        server.send_message(msg)


async def send_otp_email(to_email: str, otp: str, full_name: str = "") -> str:
    """Send 6-digit OTP strictly via configured email provider (no on-screen OTP leak)."""
    subject = f"{otp} is your PatchPilot verification code"
    html_body = build_otp_email_html(otp=otp, full_name=full_name)
    provider = settings.email_provider.lower()

    if provider == "brevo":
        if not settings.brevo_api_key:
            raise HTTPException(status_code=500, detail="BREVO_API_KEY is not configured on the server.")
        sender_name, sender_email = parseaddr(settings.email_from)
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": settings.brevo_api_key,
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                },
                json={
                    "sender": {
                        "name": sender_name or "PatchPilot",
                        "email": sender_email or settings.email_from,
                    },
                    "to": [{"email": to_email}],
                    "subject": subject,
                    "htmlContent": html_body,
                },
            )
            if resp.is_success:
                return "brevo"
            logger.warning("Brevo failed for %s (%s): %s", to_email, resp.status_code, resp.text)
            raise HTTPException(
                status_code=502,
                detail=f"Brevo email delivery failed ({resp.status_code}): {resp.text}",
            )

    if provider == "smtp":
        if not settings.smtp_user or not settings.smtp_password:
            raise HTTPException(status_code=500, detail="SMTP_USER / SMTP_PASSWORD not configured.")
        try:
            await asyncio.to_thread(_send_smtp_sync, to_email, subject, html_body, otp)
            return "smtp"
        except Exception as exc:
            logger.warning("SMTP delivery failed (%s)", exc)
            raise HTTPException(
                status_code=502,
                detail=f"SMTP email delivery failed ({exc}). On Render free tier, use EMAIL_PROVIDER=brevo (HTTPS).",
            ) from exc

    if provider == "resend":
        if not settings.resend_api_key:
            raise HTTPException(status_code=500, detail="RESEND_API_KEY is not configured.")
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {settings.resend_api_key}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": settings.email_from,
                    "to": [to_email],
                    "subject": subject,
                    "html": html_body,
                },
            )
            if resp.is_success:
                return "resend"
            logger.warning("Resend failed for %s (%s): %s", to_email, resp.status_code, resp.text)
            raise HTTPException(
                status_code=502,
                detail=f"Resend email delivery failed ({resp.status_code}): {resp.text}",
            )

    if provider == "in_app":
        return "in_app"

    logger.warning(
        "\n"
        "============================================================\n"
        " [PatchPilot Email OTP] To: %s | Code: %s (valid 5 min)\n"
        "============================================================",
        to_email,
        otp,
    )
    print(f"\n[PatchPilot Email OTP] To: {to_email} | Code: {otp} (valid 5 min)\n", flush=True)
    return "console"
