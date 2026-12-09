import { services } from '../data/services';
import type { APIContext } from 'astro';
import { brandName, companySummary, email, linkedInUrl } from '../site';

// Keeps acronyms such as "ERPs" intact when a summary is joined after a colon.
function lowercaseFirstWord(text: string) {
  const startsWithAcronym = /^[A-Z]{2}/.test(text);
  return startsWithAcronym ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

export function GET({ site }: APIContext) {
  const pageUrl = (path: string) => new URL(path, site).href;
  const serviceLines = services
    .map((service) => `- ${service.title}: ${lowercaseFirstWord(service.summary)}`)
    .join('\n');
  const body = `# ${brandName}

> ${companySummary}

Clients work directly with the engineer building their project.

## Services

${serviceLines}

## Pages

- [Home](${pageUrl('/')}): services, typical projects, how engagements work, about and FAQ.
- [Privacy](${pageUrl('/privacy')}): what the company collects and what happens to it.
- [AI policy](${pageUrl('/ai-policy')}): how the company uses AI tools in its work.
- [Billing](${pageUrl('/billing')}): payment, refund and dispute terms.

## Contact

- Email: ${email}
- LinkedIn: ${linkedInUrl}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
