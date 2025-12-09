import { getStripeSync, getUncachableStripeClient } from './stripeClient';
import { db } from './db';
import { organizations } from '@shared/schema';
import { eq, sql } from 'drizzle-orm';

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
      case 'customer.subscription.updated':
        await WebhookHandlers.handleSubscriptionUpdate(data);
        break;
      case 'customer.subscription.deleted':
        await WebhookHandlers.handleSubscriptionDeleted(data);
        break;
      case 'checkout.session.completed':
        await WebhookHandlers.handleCheckoutCompleted(data);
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

    console.log(`Subscription deleted for customer: ${customerId}`);

    await db.update(organizations)
      .set({ 
        stripeSubscriptionId: null,
        subscriptionStatus: 'canceled' as any,
        screenLimit: 0,
        updatedAt: new Date(),
      })
      .where(eq(organizations.stripeCustomerId, customerId));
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
}
