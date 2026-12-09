// Placeholder contact details and domain. Swap them here and every page picks them up.
export const email = 'hello@monochrome.studio';
export const siteUrl = 'https://monochrome.studio';

export const companyName = 'Monochrome Technologies LLC';
export const legalName = companyName;
export const brandName = 'Monochrome Technologies';
export const linkedInUrl = 'https://www.linkedin.com/in/connorabdelnoor';

// TODO: Fill these in before launch. Empty values are left out of the structured data.
export const address = {
  streetAddress: '',
  addressLocality: '',
  addressRegion: '',
  postalCode: '',
  addressCountry: 'US',
};
export const telephone = '';
export const foundingDate = '';

export const founderName = 'Connor Abdelnoor';
export const founderTitle = 'Lead Engineer';

// Pages are built as /privacy.html but served and linked as /privacy.
export function routePath(url: URL) {
  const path = url.pathname.replace(/\.html$/, '');
  return path === '/index' ? '/' : path;
}
