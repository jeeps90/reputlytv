// SendGrid Email Service - Uses Replit SendGrid integration
// ExiBit branded transactional emails with spam-safe design
import sgMail from '@sendgrid/mail';

async function getCredentials() {
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found for repl/depl');
  }

  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
  const targetEnvironment = isProduction ? 'production' : 'development';
  
  const url = new URL(`https://${hostname}/api/v2/connection`);
  url.searchParams.set('include_secrets', 'true');
  url.searchParams.set('connector_names', 'sendgrid');
  url.searchParams.set('environment', targetEnvironment);

  const response = await fetch(url.toString(), {
    headers: {
      'Accept': 'application/json',
      'X_REPLIT_TOKEN': xReplitToken
    }
  });
  
  const data = await response.json();
  const connectionSettings = data.items?.[0];

  if (!connectionSettings || (!connectionSettings.settings.api_key || !connectionSettings.settings.from_email)) {
    throw new Error(`SendGrid ${targetEnvironment} connection not found`);
  }
  return { apiKey: connectionSettings.settings.api_key, email: connectionSettings.settings.from_email };
}

async function getUncachableSendGridClient() {
  const { apiKey, email } = await getCredentials();
  sgMail.setApiKey(apiKey);
  return {
    client: sgMail,
    fromEmail: email
  };
}

const APP_NAME = "ExiBit";
const APP_URL = process.env.REPLIT_DEV_DOMAIN 
  ? `https://${process.env.REPLIT_DEV_DOMAIN}`
  : "https://tv.exibit.ai";
const SUPPORT_EMAIL = "support@exibit.ai";

// Brand colors
const COLORS = {
  primary: '#1e3a5f',      // Dark navy blue
  accent: '#f97316',       // Orange accent (use sparingly)
  text: '#1f2937',         // Dark gray text
  textMuted: '#6b7280',    // Muted text
  background: '#ffffff',   // White background
  surface: '#f9fafb',      // Light gray surface
  border: '#e5e7eb',       // Light border
  success: '#059669',      // Green for success
  error: '#dc2626',        // Red for errors
};

// Centralized email wrapper template
function wrapEmail(content: string): string {
  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${APP_NAME}</title>
</head>
<body style="margin: 0; padding: 0; background-color: ${COLORS.surface}; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="min-width: 100%; background-color: ${COLORS.surface};">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 600px; background-color: ${COLORS.background}; border-radius: 8px; border: 1px solid ${COLORS.border};">
          <!-- Header with Logo -->
          <tr>
            <td style="padding: 32px 40px 24px 40px; border-bottom: 1px solid ${COLORS.border};">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td>
                    <span style="font-size: 24px; font-weight: 700; color: ${COLORS.primary}; letter-spacing: -0.5px;">ExiBit</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <!-- Content -->
          <tr>
            <td style="padding: 32px 40px;">
              ${content}
            </td>
          </tr>
          <!-- Footer -->
          <tr>
            <td style="padding: 24px 40px; border-top: 1px solid ${COLORS.border}; background-color: ${COLORS.surface}; border-radius: 0 0 8px 8px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="font-size: 13px; color: ${COLORS.textMuted}; line-height: 1.6;">
                    <p style="margin: 0 0 8px 0;">Need help? Contact us at <a href="mailto:${SUPPORT_EMAIL}" style="color: ${COLORS.primary}; text-decoration: none;">${SUPPORT_EMAIL}</a></p>
                    <p style="margin: 0; color: #9ca3af;">&copy; ${new Date().getFullYear()} ${APP_NAME}. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

// Primary CTA button
function primaryButton(text: string, url: string): string {
  return `
<table role="presentation" cellspacing="0" cellpadding="0" style="margin: 24px 0;">
  <tr>
    <td style="background-color: ${COLORS.primary}; border-radius: 6px;">
      <a href="${url}" style="display: inline-block; padding: 14px 28px; color: #ffffff; text-decoration: none; font-size: 15px; font-weight: 600;">${text}</a>
    </td>
  </tr>
</table>`;
}

// Secondary text link
function secondaryLink(text: string, url: string): string {
  return `<a href="${url}" style="color: ${COLORS.primary}; text-decoration: none; font-size: 14px;">${text}</a>`;
}

// Info box
function infoBox(content: string): string {
  return `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 24px 0;">
  <tr>
    <td style="background-color: ${COLORS.surface}; padding: 20px; border-radius: 6px; border: 1px solid ${COLORS.border};">
      ${content}
    </td>
  </tr>
</table>`;
}

// Warning/error box
function warningBox(content: string): string {
  return `
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 24px 0;">
  <tr>
    <td style="background-color: #fef2f2; padding: 20px; border-radius: 6px; border-left: 4px solid ${COLORS.error};">
      ${content}
    </td>
  </tr>
</table>`;
}

// ==========================================
// WELCOME EMAIL
// ==========================================

export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Welcome to ExiBit</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Thanks for joining ExiBit! You're now ready to turn any TV into a powerful digital signage display that you can manage from anywhere.
      </p>
      
      <h2 style="margin: 0 0 16px 0; font-size: 16px; font-weight: 600; color: ${COLORS.text};">Getting started is easy:</h2>
      
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px 0;">
        <tr>
          <td style="padding: 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
            <strong style="color: ${COLORS.primary};">1.</strong> Choose a subscription plan
          </td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
            <strong style="color: ${COLORS.primary};">2.</strong> Create your first screen
          </td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
            <strong style="color: ${COLORS.primary};">3.</strong> Upload content (images or videos)
          </td>
        </tr>
        <tr>
          <td style="padding: 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
            <strong style="color: ${COLORS.primary};">4.</strong> Connect your ExiBit stick using the on-screen code
          </td>
        </tr>
      </table>
      
      ${primaryButton('Go to Dashboard', `${APP_URL}/app`)}
      
      <p style="margin: 0; font-size: 14px; color: ${COLORS.textMuted};">
        ${secondaryLink('View setup guide', `${APP_URL}/help/getting-started`)}
      </p>
    `);

    const plainText = `Welcome to ExiBit

Hi ${name || 'there'},

Thanks for joining ExiBit! You're now ready to turn any TV into a powerful digital signage display that you can manage from anywhere.

Getting started is easy:

1. Choose a subscription plan
2. Create your first screen
3. Upload content (images or videos)
4. Connect your ExiBit stick using the on-screen code

Go to your dashboard: ${APP_URL}/app

View setup guide: ${APP_URL}/help/getting-started

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Welcome to ExiBit — let's get your screen live`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Welcome email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send welcome email:', error);
  }
}

// ==========================================
// PASSWORD RESET EMAIL
// ==========================================

export async function sendPasswordResetEmail(to: string, resetToken: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const resetUrl = `${APP_URL}/reset-password/${resetToken}`;
    
    console.log(`Attempting to send password reset email to ${to} from ${fromEmail}`);
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Reset your password</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        We received a request to reset the password for your ExiBit account.
      </p>
      
      <p style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Click the button below to set a new password:
      </p>
      
      ${primaryButton('Reset Password', resetUrl)}
      
      <p style="margin: 0 0 8px 0; font-size: 14px; color: ${COLORS.textMuted};">
        This link will expire in 1 hour.
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 14px; color: ${COLORS.textMuted};">
        If you didn't request this, you can safely ignore this email. Your password will remain unchanged.
      </p>
      
      <hr style="margin: 24px 0; border: none; border-top: 1px solid ${COLORS.border};" />
      
      <p style="margin: 0; font-size: 12px; color: ${COLORS.textMuted};">
        If the button doesn't work, copy this link into your browser:<br/>
        <span style="color: ${COLORS.primary}; word-break: break-all;">${resetUrl}</span>
      </p>
    `);

    const plainText = `Reset your password

We received a request to reset the password for your ExiBit account.

Click the link below to set a new password:
${resetUrl}

This link will expire in 1 hour.

If you didn't request this, you can safely ignore this email. Your password will remain unchanged.

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Reset your ExiBit password`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Password reset email sent to ${to}`);
  } catch (error: any) {
    console.error('Failed to send password reset email:', error);
    if (error.response) {
      console.error('SendGrid response body:', error.response.body);
    }
  }
}

// ==========================================
// SUBSCRIPTION CONFIRMATION EMAIL
// ==========================================

export async function sendSubscriptionConfirmationEmail(
  to: string, 
  planName: string, 
  amount: number,
  screenLimit: number
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const formattedAmount = (amount / 100).toFixed(2);
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Subscription confirmed</h1>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Thank you for subscribing to ExiBit! Your screens are ready to go.
      </p>
      
      ${infoBox(`
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Plan:</strong> ${planName}
            </td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Amount:</strong> $${formattedAmount}
            </td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Screen limit:</strong> ${screenLimit} screen${screenLimit > 1 ? 's' : ''}
            </td>
          </tr>
        </table>
      `)}
      
      <p style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        You can now create up to ${screenLimit} screen${screenLimit > 1 ? 's' : ''} and start displaying content on your devices.
      </p>
      
      ${primaryButton('Go to Dashboard', `${APP_URL}/app`)}
    `);

    const plainText = `Subscription confirmed

Thank you for subscribing to ExiBit! Your screens are ready to go.

Plan: ${planName}
Amount: $${formattedAmount}
Screen limit: ${screenLimit} screen${screenLimit > 1 ? 's' : ''}

You can now create up to ${screenLimit} screen${screenLimit > 1 ? 's' : ''} and start displaying content on your devices.

Go to your dashboard: ${APP_URL}/app

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Your ExiBit subscription is active`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Subscription confirmation email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send subscription confirmation email:', error);
  }
}

// ==========================================
// SUBSCRIPTION CANCELLED EMAIL
// ==========================================

export async function sendSubscriptionCancelledEmail(to: string, endDate: Date): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const formattedDate = endDate.toLocaleDateString('en-US', { 
      year: 'numeric', month: 'long', day: 'numeric' 
    });
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Subscription cancelled</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Your ExiBit subscription has been cancelled.
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        You'll continue to have access until <strong>${formattedDate}</strong>. After this date, your screens will stop displaying content until you resubscribe.
      </p>
      
      <p style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Changed your mind? You can resubscribe at any time.
      </p>
      
      ${primaryButton('Resubscribe', `${APP_URL}/app/subscription`)}
      
      <p style="margin: 24px 0 0 0; font-size: 14px; color: ${COLORS.textMuted};">
        We'd love to hear why you cancelled. Reply to this email with any feedback — it helps us improve.
      </p>
    `);

    const plainText = `Subscription cancelled

Your ExiBit subscription has been cancelled.

You'll continue to have access until ${formattedDate}. After this date, your screens will stop displaying content until you resubscribe.

Changed your mind? You can resubscribe at any time:
${APP_URL}/app/subscription

We'd love to hear why you cancelled. Reply to this email with any feedback — it helps us improve.

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Your ExiBit subscription has been cancelled`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Subscription cancelled email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send subscription cancelled email:', error);
  }
}

// ==========================================
// INVOICE PAID EMAIL
// ==========================================

export async function sendInvoicePaidEmail(
  to: string,
  invoiceNumber: string,
  amount: number,
  invoiceUrl?: string
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const formattedAmount = (amount / 100).toFixed(2);
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Payment received</h1>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Thank you! We've received your payment.
      </p>
      
      ${infoBox(`
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Invoice:</strong> ${invoiceNumber}
            </td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Amount paid:</strong> $${formattedAmount}
            </td>
          </tr>
        </table>
      `)}
      
      ${invoiceUrl ? `<p style="margin: 0; font-size: 14px;">${secondaryLink('View invoice', invoiceUrl)}</p>` : ''}
    `);

    const plainText = `Payment received

Thank you! We've received your payment.

Invoice: ${invoiceNumber}
Amount paid: $${formattedAmount}

${invoiceUrl ? `View invoice: ${invoiceUrl}` : ''}

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Payment received — Invoice ${invoiceNumber}`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Invoice paid email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send invoice paid email:', error);
  }
}

// ==========================================
// PAYMENT FAILED EMAIL
// ==========================================

export async function sendPaymentFailedEmail(to: string, amount: number): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const formattedAmount = (amount / 100).toFixed(2);
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.error};">Payment failed</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        We were unable to process your payment of <strong>$${formattedAmount}</strong>.
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Please update your payment method to keep your screens running.
      </p>
      
      ${primaryButton('Update Payment Method', `${APP_URL}/app/subscription`)}
      
      <p style="margin: 24px 0 0 0; font-size: 14px; color: ${COLORS.textMuted};">
        If you're having trouble, we're here to help. Just reply to this email.
      </p>
    `);

    const plainText = `Payment failed

We were unable to process your payment of $${formattedAmount}.

Please update your payment method to keep your screens running:
${APP_URL}/app/subscription

If you're having trouble, we're here to help. Just reply to this email.

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Action required: Payment failed`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Payment failed email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send payment failed email:', error);
  }
}

// ==========================================
// ACCOUNT CLOSED EMAIL
// ==========================================

export async function sendAccountClosedEmail(to: string, name: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Account closed</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Your ExiBit account has been closed as requested. All your screens, media, and data have been permanently deleted.
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        If you ever want to come back, you're always welcome to create a new account.
      </p>
      
      <p style="margin: 0; font-size: 14px; color: ${COLORS.textMuted};">
        Thank you for using ExiBit. We hope to see you again!
      </p>
    `);

    const plainText = `Account closed

Hi ${name || 'there'},

Your ExiBit account has been closed as requested. All your screens, media, and data have been permanently deleted.

If you ever want to come back, you're always welcome to create a new account.

Thank you for using ExiBit. We hope to see you again!

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Your ExiBit account has been closed`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Account closed email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send account closed email:', error);
  }
}

// ==========================================
// REVIEW REWARD CLAIM EMAILS
// ==========================================

export async function sendReviewClaimSubmittedEmail(to: string, name: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Review claim received</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Thank you for submitting your Amazon review proof. Our team will verify your review within 1-2 business days.
      </p>
      
      ${infoBox(`
        <p style="margin: 0; font-size: 14px; color: ${COLORS.text};">
          <strong>What happens next?</strong><br/>
          We'll review your screenshot to confirm your Amazon review is valid. Once approved, your free months will be automatically applied to your account.
        </p>
      `)}
      
      <p style="margin: 0; font-size: 14px; color: ${COLORS.textMuted};">
        You'll receive an email once your claim has been processed.
      </p>
    `);

    const plainText = `Review claim received

Hi ${name || 'there'},

Thank you for submitting your Amazon review proof. Our team will verify your review within 1-2 business days.

What happens next?
We'll review your screenshot to confirm your Amazon review is valid. Once approved, your free months will be automatically applied to your account.

You'll receive an email once your claim has been processed.

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Review claim received — ExiBit`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Review claim submitted email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send review claim submitted email:', error);
  }
}

export async function sendReviewClaimApprovedEmail(
  to: string, 
  name: string, 
  months: number,
  expiresAt: Date | null
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const formattedDate = expiresAt 
      ? expiresAt.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
      : null;
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.success};">Review approved!</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Great news! Your Amazon review has been verified and approved.
      </p>
      
      ${infoBox(`
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td align="center" style="padding: 8px 0;">
              <p style="margin: 0; font-size: 14px; color: ${COLORS.textMuted};">Your reward</p>
              <p style="margin: 8px 0 0 0; font-size: 28px; font-weight: 700; color: ${COLORS.primary};">${months} Free Month${months > 1 ? 's' : ''}</p>
              ${formattedDate ? `<p style="margin: 8px 0 0 0; font-size: 14px; color: ${COLORS.textMuted};">Valid until ${formattedDate}</p>` : ''}
            </td>
          </tr>
        </table>
      `)}
      
      <p style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Your free membership has been applied to your account. Enjoy!
      </p>
      
      ${primaryButton('Go to Dashboard', `${APP_URL}/app`)}
    `);

    const plainText = `Review approved!

Hi ${name || 'there'},

Great news! Your Amazon review has been verified and approved.

Your reward: ${months} Free Month${months > 1 ? 's' : ''}
${formattedDate ? `Valid until ${formattedDate}` : ''}

Your free membership has been applied to your account. Enjoy!

Go to your dashboard: ${APP_URL}/app

Thank you for your support!

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Your free ${months} month${months > 1 ? 's' : ''} applied — ExiBit`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Review claim approved email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send review claim approved email:', error);
  }
}

export async function sendReviewClaimRejectedEmail(
  to: string, 
  name: string, 
  reason: string
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Review claim update</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Thank you for submitting your review claim. Unfortunately, we weren't able to approve it at this time.
      </p>
      
      ${warningBox(`
        <p style="margin: 0; font-size: 14px; color: #991b1b;"><strong>Reason:</strong></p>
        <p style="margin: 8px 0 0 0; font-size: 14px; color: #7f1d1d;">${reason}</p>
      `)}
      
      <p style="margin: 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        If you believe this was a mistake or would like to submit a new claim with the correct information, please reply to this email and we'll be happy to help.
      </p>
    `);

    const plainText = `Review claim update

Hi ${name || 'there'},

Thank you for submitting your review claim. Unfortunately, we weren't able to approve it at this time.

Reason: ${reason}

If you believe this was a mistake or would like to submit a new claim with the correct information, please reply to this email and we'll be happy to help.

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Review claim update — ExiBit`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Review claim rejected email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send review claim rejected email:', error);
  }
}

// ==========================================
// SUPPORT TICKET EMAILS
// ==========================================

export async function sendTicketCreatedEmail(
  to: string,
  name: string,
  ticket: { ticketNumber: string; subject: string; summary?: string | null }
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Support ticket created</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Your support ticket has been created. Our team will respond within 24 hours.
      </p>
      
      ${infoBox(`
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Ticket #:</strong> ${ticket.ticketNumber}
            </td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Subject:</strong> ${ticket.subject}
            </td>
          </tr>
          ${ticket.summary ? `
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Summary:</strong> ${ticket.summary}
            </td>
          </tr>
          ` : ''}
        </table>
      `)}
      
      ${primaryButton('View Ticket', `${APP_URL}/app/support`)}
      
      <p style="margin: 0; font-size: 14px; color: ${COLORS.textMuted};">
        You can reply to this ticket from your support dashboard.
      </p>
    `);

    const plainText = `Support ticket created

Hi ${name || 'there'},

Your support ticket has been created. Our team will respond within 24 hours.

Ticket #: ${ticket.ticketNumber}
Subject: ${ticket.subject}
${ticket.summary ? `Summary: ${ticket.summary}` : ''}

View your ticket: ${APP_URL}/app/support

You can reply to this ticket from your support dashboard.

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `[${ticket.ticketNumber}] Ticket created: ${ticket.subject}`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Ticket created email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send ticket created email:', error);
  }
}

export async function sendTicketReplyEmail(
  to: string,
  name: string,
  ticket: { ticketNumber: string; subject: string },
  replyContent: string
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">New reply to your ticket</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Our support team has replied to your ticket.
      </p>
      
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 24px 0;">
        <tr>
          <td style="background-color: ${COLORS.surface}; padding: 20px; border-radius: 6px; border-left: 4px solid ${COLORS.primary};">
            <p style="margin: 0; font-size: 14px; line-height: 1.6; color: ${COLORS.text}; white-space: pre-wrap;">${replyContent}</p>
          </td>
        </tr>
      </table>
      
      ${primaryButton('View & Reply', `${APP_URL}/app/support`)}
      
      <p style="margin: 0; font-size: 14px; color: ${COLORS.textMuted};">
        Ticket #: ${ticket.ticketNumber}
      </p>
    `);

    const plainText = `New reply to your ticket

Hi ${name || 'there'},

Our support team has replied to your ticket.

---
${replyContent}
---

View & reply: ${APP_URL}/app/support

Ticket #: ${ticket.ticketNumber}

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `[${ticket.ticketNumber}] New reply: ${ticket.subject}`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Ticket reply email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send ticket reply email:', error);
  }
}

export async function sendTicketStatusUpdateEmail(
  to: string,
  name: string,
  ticket: { ticketNumber: string; subject: string; status: string }
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const statusLabels: Record<string, string> = {
      open: 'Open',
      in_progress: 'In Progress',
      resolved: 'Resolved',
      closed: 'Closed'
    };
    
    const statusColors: Record<string, string> = {
      open: COLORS.primary,
      in_progress: '#f59e0b',
      resolved: COLORS.success,
      closed: COLORS.textMuted
    };
    
    const statusLabel = statusLabels[ticket.status] || ticket.status;
    const statusColor = statusColors[ticket.status] || COLORS.textMuted;
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Ticket status updated</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Your support ticket status has been updated.
      </p>
      
      ${infoBox(`
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Ticket #:</strong> ${ticket.ticketNumber}
            </td>
          </tr>
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Subject:</strong> ${ticket.subject}
            </td>
          </tr>
          <tr>
            <td style="padding: 8px 0 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Status:</strong>
              <span style="display: inline-block; background-color: ${statusColor}; color: white; padding: 4px 12px; border-radius: 12px; font-size: 13px; font-weight: 500; margin-left: 8px;">
                ${statusLabel}
              </span>
            </td>
          </tr>
        </table>
      `)}
      
      ${primaryButton('View Ticket', `${APP_URL}/app/support`)}
    `);

    const plainText = `Ticket status updated

Hi ${name || 'there'},

Your support ticket status has been updated.

Ticket #: ${ticket.ticketNumber}
Subject: ${ticket.subject}
Status: ${statusLabel}

View your ticket: ${APP_URL}/app/support

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `[${ticket.ticketNumber}] Status updated: ${statusLabel}`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Ticket status update email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send ticket status update email:', error);
  }
}

// ==========================================
// DEVICE CONNECTED EMAIL
// ==========================================

export async function sendDeviceConnectedEmail(
  to: string,
  name: string,
  screenName: string,
  deviceInfo?: string
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.success};">Device connected</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Your ExiBit device has been successfully connected and is now displaying content.
      </p>
      
      ${infoBox(`
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Screen:</strong> ${screenName}
            </td>
          </tr>
          ${deviceInfo ? `
          <tr>
            <td style="padding: 4px 0; font-size: 14px; color: ${COLORS.text};">
              <strong>Device:</strong> ${deviceInfo}
            </td>
          </tr>
          ` : ''}
        </table>
      `)}
      
      <p style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        You can manage your screen, upload content, and configure settings from your dashboard.
      </p>
      
      ${primaryButton('Manage Screen', `${APP_URL}/app/screens`)}
    `);

    const plainText = `Device connected

Hi ${name || 'there'},

Your ExiBit device has been successfully connected and is now displaying content.

Screen: ${screenName}
${deviceInfo ? `Device: ${deviceInfo}` : ''}

You can manage your screen, upload content, and configure settings from your dashboard:
${APP_URL}/app/screens

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Your screen "${screenName}" is now live`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Device connected email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send device connected email:', error);
  }
}

// ==========================================
// TRIAL ENDING REMINDER EMAIL
// ==========================================

export async function sendTrialEndingEmail(
  to: string,
  name: string,
  daysRemaining: number,
  trialEndDate: Date
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const formattedDate = trialEndDate.toLocaleDateString('en-US', { 
      year: 'numeric', month: 'long', day: 'numeric' 
    });
    
    const htmlContent = wrapEmail(`
      <h1 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 600; color: ${COLORS.text};">Your trial ends ${daysRemaining === 1 ? 'tomorrow' : `in ${daysRemaining} days`}</h1>
      
      <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Hi ${name || 'there'},
      </p>
      
      <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        Your ExiBit free trial will end on <strong>${formattedDate}</strong>. After this date, your screens will stop displaying content unless you have an active subscription.
      </p>
      
      <p style="margin: 0 0 8px 0; font-size: 15px; line-height: 1.6; color: ${COLORS.text};">
        To keep your screens running, add a payment method before your trial ends.
      </p>
      
      ${primaryButton('Manage Subscription', `${APP_URL}/app/subscription`)}
      
      <p style="margin: 24px 0 0 0; font-size: 14px; color: ${COLORS.textMuted};">
        Questions about pricing? Reply to this email and we'll be happy to help.
      </p>
    `);

    const plainText = `Your trial ends ${daysRemaining === 1 ? 'tomorrow' : `in ${daysRemaining} days`}

Hi ${name || 'there'},

Your ExiBit free trial will end on ${formattedDate}. After this date, your screens will stop displaying content unless you have an active subscription.

To keep your screens running, add a payment method before your trial ends:
${APP_URL}/app/subscription

Questions about pricing? Reply to this email and we'll be happy to help.

Need help? Contact us at ${SUPPORT_EMAIL}

© ${new Date().getFullYear()} ExiBit. All rights reserved.`;

    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Your ExiBit trial ends ${daysRemaining === 1 ? 'tomorrow' : `in ${daysRemaining} days`}`,
      html: htmlContent,
      text: plainText,
    });
    console.log(`Trial ending email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send trial ending email:', error);
  }
}
