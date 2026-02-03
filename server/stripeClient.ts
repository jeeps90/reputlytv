import Stripe from 'stripe';

let connectionSettings: any;
let cachedStripeMode: 'test' | 'live' | null = null;

// Get Stripe mode from env var or detect from key prefix
export function getStripeMode(): 'test' | 'live' {
  if (cachedStripeMode) return cachedStripeMode;
  
  // Explicit STRIPE_MODE env var takes precedence
  const explicitMode = process.env.STRIPE_MODE?.toLowerCase();
  if (explicitMode === 'test' || explicitMode === 'live') {
    cachedStripeMode = explicitMode;
    return explicitMode;
  }
  
  // Default based on REPLIT_DEPLOYMENT
  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
  cachedStripeMode = isProduction ? 'live' : 'test';
  return cachedStripeMode;
}

// Validate that keys match mode
function validateKeyModeMatch(secretKey: string, publishableKey: string, mode: 'test' | 'live') {
  const skPrefix = secretKey.substring(0, 7);
  const pkPrefix = publishableKey.substring(0, 7);
  const isTestSk = secretKey.startsWith('sk_test');
  const isLiveSk = secretKey.startsWith('sk_live');
  const isTestPk = publishableKey.startsWith('pk_test');
  const isLivePk = publishableKey.startsWith('pk_live');
  
  if (mode === 'test') {
    if (isLiveSk) {
      throw new Error(`Stripe misconfigured: STRIPE_MODE=test but STRIPE_SECRET_KEY is live (${skPrefix}...)`);
    }
    if (isLivePk) {
      throw new Error(`Stripe misconfigured: STRIPE_MODE=test but STRIPE_PUBLISHABLE_KEY is live (${pkPrefix}...)`);
    }
  }
  if (mode === 'live') {
    if (isTestSk) {
      throw new Error(`Stripe misconfigured: STRIPE_MODE=live but STRIPE_SECRET_KEY is test (${skPrefix}...)`);
    }
    if (isTestPk) {
      throw new Error(`Stripe misconfigured: STRIPE_MODE=live but STRIPE_PUBLISHABLE_KEY is test (${pkPrefix}...)`);
    }
  }
}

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

  const stripeMode = getStripeMode();
  const connectorName = 'stripe';
  const isProduction = process.env.REPLIT_DEPLOYMENT === '1';
  // Use 'production' connector environment for live mode, 'development' for test mode
  const targetEnvironment = stripeMode === 'live' ? 'production' : 'development';

  console.log("STRIPE_CONFIG_STARTUP", {
    STRIPE_MODE: process.env.STRIPE_MODE || '(not set)',
    detectedMode: stripeMode,
    isProduction,
    targetEnvironment,
    hostname: hostname?.substring(0, 30),
  });

  const url = new URL(`https://${hostname}/api/v2/connection`);
  url.searchParams.set('include_secrets', 'true');
  url.searchParams.set('connector_names', connectorName);
  url.searchParams.set('environment', targetEnvironment);

  const response = await fetch(url.toString(), {
    headers: {
      'Accept': 'application/json',
      'X_REPLIT_TOKEN': xReplitToken
    }
  });

  const data = await response.json();
  
  connectionSettings = data.items?.[0];

  if (!connectionSettings || (!connectionSettings.settings.publishable || !connectionSettings.settings.secret)) {
    console.error("STRIPE_CREDENTIALS_MISSING", {
      stripeMode,
      targetEnvironment,
      hasItems: !!data.items,
      itemCount: data.items?.length,
    });
    throw new Error(`Stripe ${targetEnvironment} connection not found. Ensure Stripe keys are configured for ${stripeMode} mode.`);
  }

  const secretKey = connectionSettings.settings.secret;
  const publishableKey = connectionSettings.settings.publishable;
  
  // Validate keys match mode
  validateKeyModeMatch(secretKey, publishableKey, stripeMode);

  // Log key prefix to verify TEST vs LIVE mode (first 7 chars only for security)
  console.log("STRIPE_CREDENTIALS_LOADED", {
    stripeMode,
    targetEnvironment,
    publishableKeyPrefix: publishableKey?.substring(0, 7),
    secretKeyPrefix: secretKey?.substring(0, 7),
  });

  return {
    publishableKey,
    secretKey,
  };
}

export async function getUncachableStripeClient() {
  const { secretKey } = await getCredentials();

  return new Stripe(secretKey, {
    apiVersion: '2025-11-17.clover',
  });
}

export async function getStripePublishableKey() {
  const { publishableKey } = await getCredentials();
  return publishableKey;
}

export async function getStripeSecretKey() {
  const { secretKey } = await getCredentials();
  return secretKey;
}

let stripeSync: any = null;

export async function getStripeSync() {
  if (!stripeSync) {
    const { StripeSync } = await import('stripe-replit-sync');
    const secretKey = await getStripeSecretKey();

    stripeSync = new StripeSync({
      poolConfig: {
        connectionString: process.env.DATABASE_URL!,
        max: 2,
      },
      stripeSecretKey: secretKey,
    });
  }
  return stripeSync;
}
