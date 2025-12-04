const PRODUCTION_DOMAIN = "tv.reputly.ai";

export function getPlayerUrl(token: string): string {
  const isProduction = import.meta.env.PROD;
  
  if (isProduction) {
    return `https://${PRODUCTION_DOMAIN}/p/${token}`;
  }
  
  return `${window.location.origin}/p/${token}`;
}
