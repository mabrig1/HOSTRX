# HostRx
Zero-additional-subscription-cost early-access storefront. Static HTML, no dependencies or paid APIs. No automated registration, billing or provisioning. Leads are emailed by the visitor (not stored or sent automatically). Review contact address and indicative prices before publication.

## Deploy on Cloudflare Pages
1. Open Cloudflare dashboard > Workers & Pages > Create > Pages > Direct Upload.
2. Create project `hostrx`, upload contents of `public` (or connect this repository with no build command and output directory `public`).
3. In the Pages project, Custom domains > Set up a custom domain > `hostrx.mabrigkorie.org`. Follow DNS verification. Do not upgrade plans or enable paid services.
4. Test request emails and domain format validation. Use manual quoting and onboarding.

## Later
Cloudflare for SaaS includes 100 hostnames on eligible plans; this is not 100 free domain registrations or unlimited hosting. Enable only after verifying account eligibility, terms, fallback origin, DNS and any billing requirements. Build a secure server-side tenant registry with a hard cap below 100, hostname ownership validation, usage quotas, and admin authorization before automating provisioning. Never embed Cloudflare API tokens in frontend code. Activate reseller and payment integrations only after approval and funding. No PHP/cPanel hosting is provided by this app.
