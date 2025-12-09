import { getStripeSync, getUncachableStripeClient } from './stripeClient';
import { db } from './db';
import { organizations, users } from '@shared/schema';
import { eq, sql } from 'drizzle-orm';
import { 
  sendSubscriptionConfirmationEmail, 
  sendSubscriptionCancelledEmail, 
  sendInvoicePaidEmail,
  sendPaymentFailedEmail 
} from './emailService';

export class WebhookHandlers {
  static async processWebhook(payload: Buffer, signature: string, uuid: string): Promise<void> {
    if (!Buffer.isBuffer(payload)) {
      throw new Error(
        'STRIPE WEBHOOK ERROR: Payload must be a Buffer. ' +
        'Received type: ' + typeof payload + '. ' +
        'This usually means express.json() parsed the body before reaching this handler. ' +
        'FIX: Ensure webhook route is registered BEFORE app.use(express.json()).'
      );
    }

    const sync = await getStripeSync();
    const event = await sync.processWebhook(payload, signature, uuid);

    if (event && event.type) {
      try {
        await WebhookHandlers.handleStripeEvent(event);
      } catch (error) {
        console.error('Error handling Stripe event:', error);
      }
    }
  }

  static async handleStripeEvent(event: any): Promise<void> {
    const eventType = event.type;
    const data = event.data?.object;

    if (!data) return;

    switch (eventType) {
      case 'customer.subscription.created':
        await WebhookHandlers.handleSubscriptionCreated(data);
        break;
      case 'customer.subscription.updated':
        await WebhookHandlers.handleSubscriptionUpdate(data);
        break;
      case 'customer.subscription.deleted':
        await WebhookHandlers.handleSubscriptionDeleted(data);
        break;
      case 'checkout.session.completed':
        await WebhookHandlers.handleCheckoutCompleted(data);
        break;
      case 'invoice.paid':
        await WebhookHandlers.handleInvoicePaid(data);
        break;
      case 'invoice.payment_failed':
        await WebhookHandlers.handlePaymentFailed(data);
        break;
    }
  }

  static async handleSubscriptionUpdate(subscription: any): Promise<void> {
    const customerId = subscription.customer;
    const subscriptionId = subscription.id;
    const status = subscription.status;
    
    let quantity = 0;
    if (subscription.items?.data?.length > 0) {
      quantity = subscription.items.data.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0);
    }

    const subscriptionStatus = status === 'active' || status === 'trialing' 
      ? 'active' 
      : status === 'past_due' 
        ? 'past_due' 
        : status === 'canceled' 
          ? 'canceled' 
          : 'inactive';

    console.log(`Updating subscription: ${subscriptionId}, status: ${subscriptionStatus}, screens: ${quantity}`);

    await db.update(organizations)
      .set({ 
        stripeSubscriptionId: subscriptionId,
        subscriptionStatus: subscriptionStatus as any,
        screenLimit: quantity,
        updatedAt: new Date(),
      })
      .where(eq(organizations.stripeCustomerId, customerId));
  }

  static async handleSubscriptionDeleted(subscription: any): Promise<void> {
    const customerId = subscription.customer;
    const currentPeriodEnd = subscription.current_period_end 
      ? new Date(subscription.current_period_end * 1000) 
      : new Date();

    console.log(`Subscription deleted for customer: ${customerId}`);

    await db.update(organizations)
      .set({ 
        stripeSubscriptionId: null,
        subscriptionStatus: 'canceled' as any,
        screenLimit: 0,
        updatedAt: new Date(),
      })
      .where(eq(organizations.stripeCustomerId, customerId));

    // Send cancellation email
    const org = await db.select().from(organizations).where(eq(organizations.stripeCustomerId, customerId)).limit(1);
    if (org.length > 0 && org[0].id) {
      const orgUsers = await db.select().from(users).where(eq(users.organizationId, org[0].id)).limit(1);
      if (orgUsers.length > 0 && orgUsers[0].email) {
        sendSubscriptionCancelledEmail(orgUsers[0].email, currentPeriodEnd).catch(err =>
          console.error('Failed to send subscription cancelled email:', err)
        );
      }
    }
  }

  static async handleCheckoutCompleted(session: any): Promise<void> {
    const customerId = session.customer;
    const subscriptionId = session.subscription;
    const organizationId = session.metadata?.organizationId;

    if (!subscriptionId) return;

    console.log(`Checkout completed: customer=${customerId}, subscription=${subscriptionId}, org=${organizationId}`);

    if (organizationId) {
      await db.update(organizations)
        .set({ 
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          updatedAt: new Date(),
        })
        .where(eq(organizations.id, parseInt(organizationId)));
    }

    const stripe = await getUncachableStripeClient();
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    await WebhookHandlers.handleSubscriptionUpdate(subscription);
  }

  static async handleSubscriptionCreated(subscription: any): Promise<void> {
    // First update the database
    await WebhookHandlers.handleSubscriptionUpdate(subscription);

    // Then send confirmation email
    const customerId = subscription.customer;
    const quantity = subscription.items?.data?.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0) || 1;
    
    const org = await db.select().from(organizations).where(eq(organizations.stripeCustomerId, customerId)).limit(1);
    if (org.length > 0 && org[0].id) {
      const orgUsers = await db.select().from(users).where(eq(users.organizationId, org[0].id)).limit(1);
      if (orgUsers.length > 0 && orgUsers[0].email) {
        const amount = subscription.items?.data?.[0]?.price?.unit_amount || 500;
        const planName = quantity > 1 ? `${quantity} Screens` : '1 Screen';
        sendSubscriptionConfirmationEmail(orgUsers[0].email, planName, amount * quantity, quantity).catch(err =>
          console.error('Failed to send subscription confirmation email:', err)
        );
      }
    }
  }

  static async handleInvoicePaid(invoice: any): Promise<void> {
    const customerId = invoice.customer;
    const invoiceNumber = invoice.number || invoice.id;
    const amount = invoice.amount_paid || 0;
    const invoiceUrl = invoice.hosted_invoice_url;

    const org = await db.select().from(organizations).where(eq(organizations.stripeCustomerId, customerId)).limit(1);
    if (org.length > 0 && org[0].id) {
      const orgUsers = await db.select().from(users).where(eq(users.organizationId, org[0].id)).limit(1);
      if (orgUsers.length > 0 && orgUsers[0].email) {
        sendInvoicePaidEmail(orgUsers[0].email, invoiceNumber, amount, invoiceUrl).catch(err =>
          console.error('Failed to send invoice paid email:', err)
        );
      }
    }
  }

  static async handlePaymentFailed(invoice: any): Promise<void> {
    const customerId = invoice.customer;
    const amount = invoice.amount_due || 0;

    const org = await db.select().from(organizations).where(eq(organizations.stripeCustomerId, customerId)).limit(1);
    if (org.length > 0 && org[0].id) {
      const orgUsers = await db.select().from(users).where(eq(users.organizationId, org[0].id)).limit(1);
      if (orgUsers.length > 0 && orgUsers[0].email) {
        sendPaymentFailedEmail(orgUsers[0].email, amount).catch(err =>
          console.error('Failed to send payment failed email:', err)
        );
      }
    }
  }
}
