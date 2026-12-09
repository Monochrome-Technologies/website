import { services } from '../data/services';
import { brandName, companyName, email, founderName, linkedInUrl, siteUrl, telephoneDisplay } from '../site';

// Keeps acronyms such as "ERPs" intact when a summary is joined after a colon.
function lowercaseFirstWord(text: string) {
  const startsWithAcronym = /^[A-Z]{2}/.test(text);
  return startsWithAcronym ? text : text.charAt(0).toLowerCase() + text.slice(1);
}

export function GET() {
  const [founderFirstName] = founderName.split(' ');
  const serviceLines = services
    .map((service) => `- ${service.title}: ${lowercaseFirstWord(service.summary)}`)
    .join('\n');
  const body = `# ${brandName}

> ${companyName} builds and maintains software for clients. It does software architecture and engineering for startups, SaaS providers and e-commerce businesses.

${founderFirstName} has over ten years of experience in e-commerce, infrastructure and SaaS, across agency, in-house and consulting work.
Clients work directly with the engineer building their project.

## Services

${serviceLines}

## Pages

- [Home](${siteUrl}/): services, typical projects, how engagements work, about and FAQ.
- [Privacy](${siteUrl}/privacy): what the company collects and what happens to it.
- [AI policy](${siteUrl}/ai-policy): how the company uses AI tools in its work.
- [Billing](${siteUrl}/billing): payment, refund and dispute terms.

## Contact

- Email: ${email}
- Phone: ${telephoneDisplay}
- LinkedIn: ${linkedInUrl}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
