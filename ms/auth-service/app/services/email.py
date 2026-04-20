import smtplib
import os
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Optional


class EmailService:
    """
    Sends invite emails via SMTP.
    Configure via environment variables:
      SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
    Falls back to console logging if not configured (dev mode).
    """

    def __init__(self):
        self.host = os.environ.get("SMTP_HOST", "")
        self.port = int(os.environ.get("SMTP_PORT", "587"))
        self.user = os.environ.get("SMTP_USER", "")
        self.password = os.environ.get("SMTP_PASS", "")
        self.from_addr = os.environ.get("SMTP_FROM", self.user or "noreply@dockervision.local")
        self.app_url = os.environ.get("APP_URL", "http://localhost:8080")
        self.configured = bool(self.host and self.user and self.password)

    def send_invite(
        self,
        to_email: str,
        workspace_name: str,
        invited_by: str,
        role: str,
        token: str,
    ) -> bool:
        invite_url = f"{self.app_url}/join/{token}"

        subject = f"You're invited to join '{workspace_name}' on DockerVision"

        html_body = f"""
<!DOCTYPE html>
<html>
<body style="font-family: 'IBM Plex Sans', sans-serif; background: #0a0c10; color: #e5e7eb; padding: 40px; margin: 0;">
  <div style="max-width: 520px; margin: 0 auto; background: #141820; border: 1px solid #1e2530; border-radius: 12px; padding: 36px;">
    <div style="text-align: center; margin-bottom: 28px;">
      <h1 style="font-size: 22px; font-weight: 700; color: #e5e7eb; margin: 0;">
        Docker<span style="color: #3b82f6;">Vision</span>
      </h1>
    </div>
    <h2 style="font-size: 18px; font-weight: 600; color: #e5e7eb; margin: 0 0 12px;">
      You've been invited!
    </h2>
    <p style="font-size: 14px; color: #9ca3af; line-height: 1.7; margin: 0 0 20px;">
      <strong style="color: #e5e7eb;">{invited_by}</strong> has invited you to join the
      <strong style="color: #e5e7eb;">{workspace_name}</strong> workspace on DockerVision
      as <strong style="color: #60a5fa;">{role}</strong>.
    </p>
    <div style="background: #0f1117; border: 1px solid #1e2530; border-radius: 8px; padding: 16px; margin-bottom: 24px;">
      <p style="font-size: 12px; color: #4b5563; margin: 0 0 8px;">Your role: <strong style="color: {_role_color(role)}">{role}</strong></p>
      <p style="font-size: 12px; color: #4b5563; margin: 0;">Workspace: <strong style="color: #e5e7eb;">{workspace_name}</strong></p>
    </div>
    <a href="{invite_url}" style="display: block; text-align: center; background: #2563eb; color: white; text-decoration: none; padding: 14px 24px; border-radius: 8px; font-size: 14px; font-weight: 600; margin-bottom: 20px;">
      Accept Invitation
    </a>
    <p style="font-size: 12px; color: #374151; text-align: center; margin: 0;">
      Or copy this link: <br/>
      <span style="color: #6b7280; font-family: monospace; font-size: 11px; word-break: break-all;">{invite_url}</span>
    </p>
    <hr style="border: none; border-top: 1px solid #1e2530; margin: 24px 0;"/>
    <p style="font-size: 11px; color: #374151; text-align: center; margin: 0;">
      This invitation expires in 7 days. If you didn't expect this, ignore this email.
    </p>
  </div>
</body>
</html>
"""

        text_body = f"""
You've been invited to join '{workspace_name}' on DockerVision!

{invited_by} has invited you as {role}.

Accept the invitation here:
{invite_url}

This link expires in 7 days.
"""

        if not self.configured:
            # Dev mode — print to console
            print("\n" + "="*60)
            print(f"📧 INVITE EMAIL (not sent — SMTP not configured)")
            print(f"   To:        {to_email}")
            print(f"   Subject:   {subject}")
            print(f"   Workspace: {workspace_name}")
            print(f"   Role:      {role}")
            print(f"   Link:      {invite_url}")
            print("="*60 + "\n")
            return True

        try:
            msg = MIMEMultipart("alternative")
            msg["Subject"] = subject
            msg["From"] = f"DockerVision <{self.from_addr}>"
            msg["To"] = to_email

            msg.attach(MIMEText(text_body, "plain"))
            msg.attach(MIMEText(html_body, "html"))

            with smtplib.SMTP(self.host, self.port) as server:
                server.ehlo()
                server.starttls()
                server.login(self.user, self.password)
                server.sendmail(self.from_addr, [to_email], msg.as_string())

            print(f"✉️  Invite email sent to {to_email}")
            return True

        except Exception as e:
            print(f"❌ Failed to send invite email to {to_email}: {e}")
            return False


def _role_color(role: str) -> str:
    return {"admin": "#a78bfa", "operator": "#60a5fa", "viewer": "#4ade80"}.get(role, "#9ca3af")


email_service = EmailService()