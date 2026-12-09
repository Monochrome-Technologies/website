import { brandName, companyName, email, founderName, founderTitle, linkedInUrl, siteUrl } from '../site';

export function GET() {
  const [founderFirstName] = founderName.split(' ');
  const body = `# ${brandName}

> ${companyName} is a software studio run by ${founderName}, ${founderTitle}. It does software architecture and engineering for startups, SaaS providers and e-commerce businesses.

${founderFirstName} has over ten years of experience in e-commerce, infrastructure and SaaS, across agency, in-house and consulting work.
Clients work directly with the engineer building their project.

## Services

- Architecture and planning: system design, scoping and technical review before anything gets built.
- Web applications: ordering portals, checkout and internal tools.
- Integrations: ERPs, payment providers and data sync between systems.
- Cloud infrastructure: hosting, deploys and monitoring, written as code.
- AI integration: assistants, data cleanup and automation built on your own data.

## Pages

- [Home](${siteUrl}/): services, typical projects, how engagements work, about and FAQ.
- [Privacy](${siteUrl}/privacy): what the company collects and what happens to it.
- [AI policy](${siteUrl}/ai-policy): how the company uses AI tools in its work.

## Contact

- Email: ${email}
- LinkedIn: ${linkedInUrl}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
