// Contact email (still a placeholder) and domain. Change them here and every page picks them up.
export const email = 'hello@monochrome.studio';
export const siteUrl = 'https://monochrometechnologies.com';

export const companyName = 'Monochrome Technologies LLC';
export const legalName = companyName;
export const brandName = 'Monochrome Technologies';
export const audience = 'startups, SaaS providers and e-commerce businesses';
export const companySummary = `${companyName} designs, builds and maintains software for ${audience}.`;
export const metaDescription = `Software architecture and engineering for ${audience}. Over ten years building software, most of it for e-commerce.`;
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
export const founderTitle = 'Lead Software Engineer';

// Pages are built as /privacy.html but served and linked as /privacy.
export function routePath(url: URL) {
  const path = url.pathname.replace(/\.html$/, '');
  return path === '/index' ? '/' : path;
}
