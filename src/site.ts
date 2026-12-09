// Placeholder contact details and domain. Swap them here and every page picks them up.
export const email = 'hello@monochrome.studio';
export const siteUrl = 'https://monochrome.studio';

export const companyName = 'Monochrome Technologies LLC';
export const legalName = companyName;
export const brandName = 'Monochrome Technologies';
export const audience = 'startups, SaaS providers and e-commerce businesses';
export const companySummary = `${brandName} builds and maintains software for ${audience}, drawing on over ten years of e-commerce, infrastructure and SaaS work.`;
export const metaDescription =
  'Software architecture and engineering for startups, SaaS providers and e-commerce businesses. Over ten years of e-commerce, infrastructure and SaaS work.';
export const linkedInUrl = 'https://www.linkedin.com/in/connorabdelnoor';

// Empty values are left out of the structured data. The address stays empty on purpose: no location is published.
export const address = {
  streetAddress: '',
  addressLocality: '',
  addressRegion: '',
  postalCode: '',
  addressCountry: 'US',
};

export const founderName = 'Connor Abdelnoor';
export const founderTitle = 'Lead Engineer';

// Pages are built as /privacy.html but served and linked as /privacy.
export function routePath(url: URL) {
  const path = url.pathname.replace(/\.html$/, '');
  return path === '/index' ? '/' : path;
}
