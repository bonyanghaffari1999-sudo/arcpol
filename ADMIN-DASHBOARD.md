# ARCPOL administration dashboard

The dashboard uses the Vue version of the Nuxt UI dashboard template.
The template is available at https://github.com/nuxt-ui-templates/dashboard-vue
and its MIT license is included in NUXT-DASHBOARD-LICENSE.txt.

Open `/admin/` and sign in. The sidebar contains the SEO workspace, page
metadata and sitemap editor, Google reports, content, media and other existing
management tools. The dashboard loads its own Nuxt UI styles only on admin
routes. Public pages retain their existing styles.

The SEO workspace starts with suggested terms based on the company's listed
services and office location. They can be edited, added or removed. Tasks have
priority, status, assignee, due date, notes and an optional keyword link.
Changes are saved through the authenticated admin API to MariaDB when
configured, or to private files under .local-data otherwise.

To collect Search Console metrics, connect and select the site's property in
the Google section, then request a report in the SEO workspace. Reports cover
28 days of final data and are limited to 50,000 query/page rows. Google may
omit anonymized queries. An absent result does not establish a zero search
volume or ranking. Up to 12 dated reports are retained.

Run `npm run test:seo-workspace` for the workspace unit tests.
