---
name: arcpol-articles
description: Prepare or revise fluent Persian engineering articles for arcpol.com, with useful images, checked sources, search metadata and links to the relevant service and quotation. Use for ARCPOL editorial articles and article previews.
---

# ARCPOL articles

Read the site's `.agents/blog-context.md` and the relevant service record when available. Locate the site repository from the working directory or at `/home/bonyan/arcpol`. Inspect the current article and its URL before revising it.

Use the installed RightBlogger skills as needed. Read `house-style/SKILL.md` and its rulebook, then use `article` for new posts or `humanize` and `seo-optimize` for existing drafts. Their directories are under `$CODEX_HOME/skills` or `~/.codex/skills`. Use `meta` and `internal-links` for the final review.

- Write natural Persian for engineers and project owners. Answer the main question early. Use short paragraphs, clear headings and consistent technical terms. Avoid filler, inflated claims and repetitive lists.
- For each new or revised editorial article, write at least 1,000 words of substantive Persian body text. Count whitespace-separated words with نیم‌فاصله kept within a word. Exclude the table of contents, references, related links, captions and metadata. Add useful examples or explanations when needed. If reliable material is insufficient, mark the draft incomplete and request the missing information instead of padding it.
- Put a visible, clickable «فهرست مطالب» near the start. Build it from the article's H2 headings, nesting H3 headings where useful. Give each target a stable, unique anchor and verify that every link reaches the intended heading in the rendered page, including on mobile. The current rich-text sanitizer strips heading IDs, so check the site's rendering support before publishing. If anchors are unsupported, keep the TOC in the preview and identify the renderer change needed for approval.
- Show «مقالات مرتبط» below the article body. Select relevant existing articles from the site's verified catalog, link to their actual URLs and exclude the current article. Prefer two to four useful links when available. If there are too few relevant articles, record that and avoid invented links.
- Check technical claims against applicable primary references. Distinguish project requirements from general guidance. Never invent prices, test results, credentials, projects or first-hand experience.
- Include a relevant, approved image for each article. Prefer the site's authorized project media. Where helpful, add a captioned inline image, table or diagram. Label AI illustrations as conceptual. Use descriptive alt text and verify image URLs. Never expose private project media or customer information.
- Prepare a distinct, topic-specific cover for each article. When image generation is available and appropriate, create the cover with it and add useful inline illustrations where they clarify the topic. Use non-confidential prompts, review the visuals for technical accuracy, and provide captions and alt text. If generation is unavailable, use authorized media or mark the cover pending. Do not present generated illustrations as project evidence.
- Keep existing URLs. Link naturally to the related service and quotation path. Prepare a distinct SEO title and description. Use search data only when actually available.
- Present the final text, images and metadata for user approval before any new publication or substantive live revision. After approval, publish only the approved scope and verify the live pages, links and mobile display. Record the status and evidence in the service register.
- Before approval, check the body word count, TOC targets, related-article links, cover and inline images in the preview. After publication, repeat the checks on the live page.
