// SendGrid Email Service - Uses Replit SendGrid integration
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

const APP_NAME = "Reputly Display";
const APP_URL = process.env.REPLIT_DEV_DOMAIN 
  ? `https://${process.env.REPLIT_DEV_DOMAIN}`
  : "https://tv.reputly.ai";

export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Welcome to ${APP_NAME}!`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #00C46B; margin-bottom: 24px;">Welcome to ${APP_NAME}!</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Thanks for signing up! You're now ready to start displaying content on your digital screens.</p>
          <h3 style="margin-top: 24px;">Getting Started:</h3>
          <ol style="line-height: 1.8;">
            <li>Choose a subscription plan to unlock screen creation</li>
            <li>Create your first screen in the dashboard</li>
            <li>Upload media (images, videos) to your library</li>
            <li>Connect your Fire TV or Android device using the screen code</li>
          </ol>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/dashboard" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Go to Dashboard</a>
          </div>
          <p style="margin-top: 32px; color: #666; font-size: 14px;">
            Need help? Reply to this email or contact support@reputly.ai
          </p>
        </div>
      `,
    });
    console.log(`Welcome email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send welcome email:', error);
  }
}

export async function sendPasswordResetEmail(to: string, resetToken: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const resetUrl = `${APP_URL}/reset-password/${resetToken}`;
    
    console.log(`Attempting to send password reset email to ${to} from ${fromEmail}`);
    console.log(`Reset URL: ${resetUrl}`);
    
    const response = await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Reset your ${APP_NAME} password`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #333; margin-bottom: 24px;">Password Reset Request</h1>
          <p>You requested to reset your password for your ${APP_NAME} account.</p>
          <p>Click the button below to set a new password:</p>
          <div style="margin: 32px 0;">
            <a href="${resetUrl}" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Reset Password</a>
          </div>
          <p style="color: #666; font-size: 14px;">This link will expire in 1 hour.</p>
          <p style="color: #666; font-size: 14px;">If you didn't request this, you can safely ignore this email.</p>
          <hr style="margin: 32px 0; border: none; border-top: 1px solid #eee;" />
          <p style="color: #999; font-size: 12px;">If the button doesn't work, copy this link: ${resetUrl}</p>
        </div>
      `,
    });
    console.log(`Password reset email sent to ${to}`, response);
  } catch (error: any) {
    console.error('Failed to send password reset email:', error);
    if (error.response) {
      console.error('SendGrid response body:', error.response.body);
    }
  }
}

export async function sendSubscriptionConfirmationEmail(
  to: string, 
  planName: string, 
  amount: number,
  screenLimit: number
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Subscription Confirmed - ${APP_NAME}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #00C46B; margin-bottom: 24px;">Subscription Confirmed!</h1>
          <p>Thank you for subscribing to ${APP_NAME}!</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 24px 0;">
            <h3 style="margin: 0 0 12px 0;">Your Plan Details:</h3>
            <p style="margin: 8px 0;"><strong>Plan:</strong> ${planName}</p>
            <p style="margin: 8px 0;"><strong>Amount:</strong> $${(amount / 100).toFixed(2)}</p>
            <p style="margin: 8px 0;"><strong>Screen Limit:</strong> ${screenLimit} screens</p>
          </div>
          <p>You can now create up to ${screenLimit} screens and start displaying content on your devices.</p>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/dashboard" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Go to Dashboard</a>
          </div>
        </div>
      `,
    });
    console.log(`Subscription confirmation email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send subscription confirmation email:', error);
  }
}

export async function sendSubscriptionCancelledEmail(to: string, endDate: Date): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    const formattedDate = endDate.toLocaleDateString('en-US', { 
      year: 'numeric', month: 'long', day: 'numeric' 
    });
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Subscription Cancelled - ${APP_NAME}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #333; margin-bottom: 24px;">Subscription Cancelled</h1>
          <p>Your ${APP_NAME} subscription has been cancelled.</p>
          <p>You'll continue to have access until <strong>${formattedDate}</strong>.</p>
          <p>After this date, your screens will stop displaying content until you resubscribe.</p>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/subscription" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Resubscribe</a>
          </div>
          <p style="margin-top: 24px; color: #666;">We'd love to hear why you cancelled. Reply to this email with any feedback.</p>
        </div>
      `,
    });
    console.log(`Subscription cancelled email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send subscription cancelled email:', error);
  }
}

export async function sendInvoicePaidEmail(
  to: string,
  invoiceNumber: string,
  amount: number,
  invoiceUrl?: string
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Payment Received - Invoice ${invoiceNumber}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #00C46B; margin-bottom: 24px;">Payment Received</h1>
          <p>Thank you! We've received your payment.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 24px 0;">
            <p style="margin: 8px 0;"><strong>Invoice:</strong> ${invoiceNumber}</p>
            <p style="margin: 8px 0;"><strong>Amount Paid:</strong> $${(amount / 100).toFixed(2)}</p>
          </div>
          ${invoiceUrl ? `
            <div style="margin-top: 24px;">
              <a href="${invoiceUrl}" style="color: #00C46B; text-decoration: none;">View Invoice</a>
            </div>
          ` : ''}
        </div>
      `,
    });
    console.log(`Invoice paid email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send invoice paid email:', error);
  }
}

export async function sendPaymentFailedEmail(to: string, amount: number): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Payment Failed - Action Required`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #e53e3e; margin-bottom: 24px;">Payment Failed</h1>
          <p>We were unable to process your payment of $${(amount / 100).toFixed(2)}.</p>
          <p>Please update your payment method to keep your screens running.</p>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/subscription" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Update Payment Method</a>
          </div>
          <p style="margin-top: 24px; color: #666; font-size: 14px;">
            If you're having trouble, contact support@reputly.ai
          </p>
        </div>
      `,
    });
    console.log(`Payment failed email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send payment failed email:', error);
  }
}

export async function sendAccountClosedEmail(to: string, name: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Account Closed - ${APP_NAME}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #333; margin-bottom: 24px;">Account Closed</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Your ${APP_NAME} account has been closed as requested.</p>
          <p>All your screens, media, and data have been permanently deleted.</p>
          <p style="margin-top: 24px;">If you ever want to come back, you're always welcome to create a new account.</p>
          <p style="margin-top: 24px; color: #666;">Thank you for using ${APP_NAME}. We hope to see you again!</p>
        </div>
      `,
    });
    console.log(`Account closed email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send account closed email:', error);
  }
}

// ==========================================
// Review Reward Claim Emails
// ==========================================

export async function sendReviewClaimSubmittedEmail(to: string, name: string): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Review Claim Received - ${APP_NAME}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #00C46B; margin-bottom: 24px;">We've Received Your Review!</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Thank you for submitting your Amazon review proof for your free membership claim.</p>
          <p>Our team will verify your review within 1-2 business days. You'll receive an email once your claim has been processed.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 24px 0;">
            <p style="margin: 0; font-size: 14px; color: #666;">
              <strong>What happens next?</strong><br/>
              We'll review your screenshot to confirm your Amazon review is valid. Once approved, your free months will be automatically applied to your account.
            </p>
          </div>
          <p style="margin-top: 24px; color: #666; font-size: 14px;">
            Questions? Reply to this email or contact support@reputly.ai
          </p>
        </div>
      `,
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
      : 'your account';
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Your Free ${months} Month${months > 1 ? 's' : ''} Applied! - ${APP_NAME}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #00C46B; margin-bottom: 24px;">Congratulations!</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Great news! Your Amazon review has been verified and approved.</p>
          <div style="background: linear-gradient(135deg, #00C46B 0%, #00a357 100%); padding: 24px; border-radius: 12px; margin: 24px 0; color: white; text-align: center;">
            <p style="margin: 0; font-size: 14px; opacity: 0.9;">Your reward</p>
            <p style="margin: 8px 0 0 0; font-size: 32px; font-weight: bold;">${months} Free Month${months > 1 ? 's' : ''}</p>
            ${expiresAt ? `<p style="margin: 8px 0 0 0; font-size: 14px; opacity: 0.9;">Valid until ${formattedDate}</p>` : ''}
          </div>
          <p>Your free membership has been applied to your account. Enjoy using ${APP_NAME}!</p>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/dashboard" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">Go to Dashboard</a>
          </div>
          <p style="margin-top: 24px; color: #666; font-size: 14px;">
            Thank you for your support!
          </p>
        </div>
      `,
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
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `Review Claim Update - ${APP_NAME}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #333; margin-bottom: 24px;">Review Claim Update</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Thank you for submitting your review claim. Unfortunately, we weren't able to approve it at this time.</p>
          <div style="background: #fef2f2; border-left: 4px solid #ef4444; padding: 16px; margin: 24px 0;">
            <p style="margin: 0; color: #991b1b;"><strong>Reason:</strong></p>
            <p style="margin: 8px 0 0 0; color: #7f1d1d;">${reason}</p>
          </div>
          <p>If you believe this was a mistake or would like to submit a new claim with the correct information, please reply to this email and we'll be happy to help.</p>
          <p style="margin-top: 24px; color: #666; font-size: 14px;">
            Questions? Contact support@reputly.ai
          </p>
        </div>
      `,
    });
    console.log(`Review claim rejected email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send review claim rejected email:', error);
  }
}

// ==========================================
// Support Ticket Emails
// ==========================================

export async function sendTicketCreatedEmail(
  to: string,
  name: string,
  ticket: { ticketNumber: string; subject: string; summary?: string | null }
): Promise<void> {
  try {
    const { client, fromEmail } = await getUncachableSendGridClient();
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `[${ticket.ticketNumber}] Ticket Created: ${ticket.subject}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #00C46B; margin-bottom: 24px;">Support Ticket Created</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Your support ticket has been created. Our team will respond within 24 hours.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 24px 0;">
            <p style="margin: 8px 0;"><strong>Ticket #:</strong> ${ticket.ticketNumber}</p>
            <p style="margin: 8px 0;"><strong>Subject:</strong> ${ticket.subject}</p>
            ${ticket.summary ? `<p style="margin: 8px 0;"><strong>Summary:</strong> ${ticket.summary}</p>` : ''}
          </div>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/support" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">View Ticket</a>
          </div>
          <p style="margin-top: 24px; color: #666; font-size: 14px;">
            You can reply to this ticket from your support dashboard.
          </p>
        </div>
      `,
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
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `[${ticket.ticketNumber}] New Reply: ${ticket.subject}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #00C46B; margin-bottom: 24px;">New Reply to Your Ticket</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Our support team has replied to your ticket.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 24px 0; border-left: 4px solid #00C46B;">
            <p style="margin: 0; white-space: pre-wrap;">${replyContent}</p>
          </div>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/support" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">View & Reply</a>
          </div>
          <p style="margin-top: 24px; color: #666; font-size: 14px;">
            Ticket #: ${ticket.ticketNumber}
          </p>
        </div>
      `,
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
    
    const statusColors: Record<string, string> = {
      open: '#00C46B',
      in_progress: '#f59e0b',
      resolved: '#10b981',
      closed: '#6b7280'
    };
    
    const statusLabels: Record<string, string> = {
      open: 'Open',
      in_progress: 'In Progress',
      resolved: 'Resolved',
      closed: 'Closed'
    };
    
    await client.send({
      to,
      from: { email: fromEmail, name: APP_NAME },
      subject: `[${ticket.ticketNumber}] Status Updated: ${statusLabels[ticket.status] || ticket.status}`,
      html: `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h1 style="color: #333; margin-bottom: 24px;">Ticket Status Update</h1>
          <p>Hi ${name || 'there'},</p>
          <p>Your support ticket status has been updated.</p>
          <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 24px 0;">
            <p style="margin: 8px 0;"><strong>Ticket #:</strong> ${ticket.ticketNumber}</p>
            <p style="margin: 8px 0;"><strong>Subject:</strong> ${ticket.subject}</p>
            <p style="margin: 8px 0;">
              <strong>Status:</strong> 
              <span style="background: ${statusColors[ticket.status] || '#666'}; color: white; padding: 4px 12px; border-radius: 16px; font-size: 14px;">
                ${statusLabels[ticket.status] || ticket.status}
              </span>
            </p>
          </div>
          <div style="margin-top: 32px;">
            <a href="${APP_URL}/support" style="background: #00C46B; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">View Ticket</a>
          </div>
        </div>
      `,
    });
    console.log(`Ticket status update email sent to ${to}`);
  } catch (error) {
    console.error('Failed to send ticket status update email:', error);
  }
}
