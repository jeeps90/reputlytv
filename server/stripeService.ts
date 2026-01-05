import { getUncachableStripeClient, getStripePublishableKey } from './stripeClient';
import { db } from './db';
import { organizations } from '@shared/schema';
import { eq, sql } from 'drizzle-orm';

export class StripeService {
  async getPublishableKey() {
    return await getStripePublishableKey();
  }

  async createCustomer(email: string, name: string, organizationId: number) {
    const stripe = await getUncachableStripeClient();
    const customer = await stripe.customers.create({
      email,
      name,
      metadata: { organizationId: organizationId.toString() },
    });
    
    await db.update(organizations)
      .set({ stripeCustomerId: customer.id, updatedAt: new Date() })
      .where(eq(organizations.id, organizationId));
    
    return customer;
  }

  async getOrCreateCustomer(email: string, name: string, organizationId: number) {
    const [org] = await db.select().from(organizations).where(eq(organizations.id, organizationId));
    
    if (org?.stripeCustomerId) {
      const stripe = await getUncachableStripeClient();
      return await stripe.customers.retrieve(org.stripeCustomerId);
    }
    
    return await this.createCustomer(email, name, organizationId);
  }

  async createCheckoutSession(
    customerId: string,
    priceId: string,
    quantity: number,
    successUrl: string,
    cancelUrl: string,
    organizationId: number
  ) {
    const stripe = await getUncachableStripeClient();
    return await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity }],
      mode: 'subscription',
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { organizationId: organizationId.toString() },
      subscription_data: {
        metadata: { organizationId: organizationId.toString() },
      },
    });
  }

  async createCustomerPortalSession(customerId: string, returnUrl: string) {
    const stripe = await getUncachableStripeClient();
    return await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
  }

  async retrieveCheckoutSession(sessionId: string) {
    const stripe = await getUncachableStripeClient();
    return await stripe.checkout.sessions.retrieve(sessionId);
  }

  async getProducts() {
    const result = await db.execute(sql`
      SELECT 
        p.id as product_id,
        p.name as product_name,
        p.description as product_description,
        p.active as product_active,
        p.metadata as product_metadata,
        pr.id as price_id,
        pr.unit_amount,
        pr.currency,
        pr.recurring,
        pr.active as price_active
      FROM stripe.products p
      LEFT JOIN stripe.prices pr ON pr.product = p.id AND pr.active = true
      WHERE p.active = true
      ORDER BY p.id, pr.unit_amount
    `);
    
    const productsMap = new Map();
    for (const row of result.rows as any[]) {
      if (!productsMap.has(row.product_id)) {
        productsMap.set(row.product_id, {
          id: row.product_id,
          name: row.product_name,
          description: row.product_description,
          active: row.product_active,
          metadata: row.product_metadata,
          prices: []
        });
      }
      if (row.price_id) {
        productsMap.get(row.product_id).prices.push({
          id: row.price_id,
          unit_amount: row.unit_amount,
          currency: row.currency,
          recurring: row.recurring,
          active: row.price_active,
        });
      }
    }
    
    return Array.from(productsMap.values());
  }

  async getSubscription(subscriptionId: string) {
    const result = await db.execute(
      sql`SELECT * FROM stripe.subscriptions WHERE id = ${subscriptionId}`
    );
    return result.rows[0] || null;
  }

  async updateSubscriptionQuantity(subscriptionId: string, quantity: number) {
    const stripe = await getUncachableStripeClient();
    const subscription = await stripe.subscriptions.retrieve(subscriptionId);
    
    if (subscription.items.data.length > 0) {
      await stripe.subscriptionItems.update(subscription.items.data[0].id, {
        quantity,
      });
    }
    
    return subscription;
  }

  async cancelSubscription(subscriptionId: string, immediate: boolean = true) {
    const stripe = await getUncachableStripeClient();
    
    if (immediate) {
      // Cancel immediately
      await stripe.subscriptions.cancel(subscriptionId);
    } else {
      // Cancel at end of billing period
      await stripe.subscriptions.update(subscriptionId, {
        cancel_at_period_end: true,
      });
    }
    
    return true;
  }

  async createOneTimeCheckoutSession(params: {
    customerEmail: string;
    productName: string;
    unitAmount: number;
    quantity: number;
    successUrl: string;
    cancelUrl: string;
    metadata?: Record<string, string>;
    shippingAddressCollection?: boolean;
  }) {
    const stripe = await getUncachableStripeClient();
    
    const sessionParams: any = {
      payment_method_types: ['card'],
      line_items: [{
        price_data: {
          currency: 'usd',
          product_data: {
            name: params.productName,
          },
          unit_amount: params.unitAmount,
        },
        quantity: params.quantity,
      }],
      mode: 'payment',
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      customer_email: params.customerEmail,
      metadata: params.metadata || {},
    };

    if (params.shippingAddressCollection) {
      sessionParams.shipping_address_collection = {
        allowed_countries: ['US', 'CA', 'GB', 'AU', 'DE', 'FR', 'ES', 'IT', 'NL', 'BE', 'AT', 'CH'],
      };
    }

    return await stripe.checkout.sessions.create(sessionParams);
  }
}

export const stripeService = new StripeService();
