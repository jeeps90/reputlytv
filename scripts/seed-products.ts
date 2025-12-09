import { getUncachableStripeClient } from '../server/stripeClient';

async function seedProducts() {
  console.log('Creating Stripe products...');
  
  const stripe = await getUncachableStripeClient();
  
  const products = await stripe.products.search({ query: "name:'Screen Subscription'" });
  
  if (products.data.length > 0) {
    console.log('Screen Subscription product already exists:', products.data[0].id);
    const prices = await stripe.prices.list({ product: products.data[0].id, active: true });
    console.log('Existing prices:', prices.data.map(p => ({ id: p.id, amount: p.unit_amount })));
    return;
  }
  
  const product = await stripe.products.create({
    name: 'Screen Subscription',
    description: 'Monthly subscription per digital signage screen',
    metadata: {
      type: 'screen_subscription',
      per_unit: 'screen',
    },
  });
  console.log('Created product:', product.id);
  
  const monthlyPrice = await stripe.prices.create({
    product: product.id,
    unit_amount: 500,
    currency: 'usd',
    recurring: { interval: 'month' },
    metadata: {
      billing_type: 'monthly',
    },
  });
  console.log('Created monthly price ($5/screen/month):', monthlyPrice.id);
  
  const yearlyPrice = await stripe.prices.create({
    product: product.id,
    unit_amount: 5000,
    currency: 'usd',
    recurring: { interval: 'year' },
    metadata: {
      billing_type: 'yearly',
    },
  });
  console.log('Created yearly price ($50/screen/year):', yearlyPrice.id);
  
  console.log('\nProducts seeded successfully!');
  console.log('Monthly Price ID:', monthlyPrice.id);
  console.log('Yearly Price ID:', yearlyPrice.id);
  console.log('\nAdd these IDs to your environment variables or config.');
}

seedProducts()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Error seeding products:', err);
    process.exit(1);
  });
