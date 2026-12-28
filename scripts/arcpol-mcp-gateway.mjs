import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'
import { deleteCollectionRecord, idAdminKey, mergeAdminCollection, normalizeAdminOverrides, setCollectionRecord } from '../src/admin-data.js'

const ISSUER = 'https://arcpol.com'
const RESOURCE = 'https://arcpol.com/mcp'
const RESOURCE_METADATA = `${ISSUER}/.well-known/oauth-protected-resource/mcp`
const SCOPES = ['arcpol:read', 'arcpol:write', 'arcpol:media:write']
const AUTHORIZATION_SCOPES = [...SCOPES, 'offline_access']
const ACCESS_TTL_MS = 15 * 60 * 1000
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000
const MAX_BODY_BYTES = 18 * 1024 * 1024
const loginTickets = new Map()
const loginFailures = new Map()
const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])
const ALLOWED_ORIGINS = new Set(['https://arcpol.com', 'https://chatgpt.com', 'https://chat.openai.com'])
const MODERN_PROTOCOL_VERSION = '2026-07-28'
const PROTOCOL_VERSIONS = new Set([MODERN_PROTOCOL_VERSION, '2025-11-25', '2025-06-18', '2025-03-26'])
const MCP_CONTENT = Symbol('mcpContent')

function hash(value) { return crypto.createHash('sha256').update(value).digest('hex') }
function randomToken(bytes = 32) { return crypto.randomBytes(bytes).toString('base64url') }
function sendJson(response, status, value, headers = {}) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  for (const [name, value] of Object.entries(headers)) response.setHeader(name, value)
  response.end(JSON.stringify(value))
}
function sendText(response, status, value, type = 'text/plain; charset=utf-8') {
  response.statusCode = status
  response.setHeader('Content-Type', type)
  response.setHeader('Cache-Control', 'no-store')
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.end(value)
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character])
}
const OAUTH_SCOPE_COPY = {
  'arcpol:read': { title: 'خواندن اطلاعات سایت', description: 'دیدن مقاله‌ها، پروژه‌ها، صفحه‌ها و وضعیت سایت.' },
  'arcpol:write': { title: 'مدیریت محتوا', description: 'ساخت و ویرایش مقاله‌ها، صفحه‌ها و تنظیمات سایت.' },
  'arcpol:media:write': { title: 'فایل و رسانه', description: 'بارگذاری و مدیریت فایل‌ها و ساخت یا ویرایش تصویر.' },
  offline_access: { title: 'حفظ اتصال', description: 'تمدید امن نشست تا پس از انقضای توکن کوتاه‌مدت، اتصال نیاز به ورود دوباره نداشته باشد.' },
}
const OAUTH_PAGE_STYLES = `<style>
@font-face{font-family:OAuthYekan;src:url('/fonts/Yekan-Bakh-FaNum-04-Regular.woff') format('woff');font-weight:400;font-display:swap}
@font-face{font-family:OAuthYekan;src:url('/fonts/Yekan-Bakh-FaNum-05-Medium.woff') format('woff');font-weight:500;font-display:swap}
@font-face{font-family:OAuthYekan;src:url('/fonts/Yekan-Bakh-FaNum-06-Bold.woff') format('woff');font-weight:700;font-display:swap}
:root{color-scheme:light;font-family:OAuthYekan,Tahoma,sans-serif;color:#20332a;background:#f4f4ef;font-synthesis:none;text-rendering:optimizeLegibility}
*{box-sizing:border-box}body{min-width:320px;min-height:100vh;margin:0;background:radial-gradient(ellipse at 12% 9%,#e5ece4 0,transparent 34%),radial-gradient(ellipse at 92% 88%,#e9e7dc 0,transparent 32%),#f4f4ef}
.oauth-page{min-height:100vh;display:grid;place-items:center;padding:clamp(16px,4vw,48px)}.oauth-card{display:grid;grid-template-columns:minmax(280px,.82fr) minmax(0,1.18fr);width:min(100%,1040px);min-height:640px;overflow:hidden;border:1px solid #dfe4dc;border-radius:26px;background:#fff;box-shadow:0 28px 90px rgb(25 49 37 / 12%)}
.oauth-brand{position:relative;display:flex;flex-direction:column;justify-content:center;overflow:hidden;padding:clamp(30px,5vw,62px);background:linear-gradient(145deg,#17392b,#214b39 72%,#2c5942);color:#fff}.oauth-brand:before{position:absolute;inset:auto -150px -210px auto;width:470px;height:470px;border:1px solid rgb(255 255 255 / 12%);border-radius:50%;box-shadow:0 0 0 42px rgb(255 255 255 / 3%),0 0 0 84px rgb(255 255 255 / 2%);content:'';pointer-events:none}.oauth-logo{position:relative;width:132px;height:62px;margin-bottom:58px;object-fit:contain;object-position:right center}.oauth-kicker,.oauth-step,.oauth-brandline{font-size:.73rem;letter-spacing:.08em}.oauth-kicker{color:#c3d4c8}.oauth-brand h1{position:relative;max-width:390px;margin:18px 0 12px;font-size:clamp(2rem,4vw,3rem);font-weight:500;line-height:1.55}.oauth-brand-copy{position:relative;max-width:380px;margin:0;color:#d4dfd6;font-size:1rem;line-height:2}.oauth-brandline{display:flex;align-items:center;gap:12px;margin-top:54px;color:#bed0c2;font-size:.62rem}.oauth-brandline i{width:30px;height:1px;background:#8fa992}.oauth-assurance{position:relative;display:flex;align-items:flex-start;gap:10px;margin-top:42px;padding-top:20px;border-top:1px solid rgb(255 255 255 / 16%);color:#d7e2d9;font-size:.8rem;line-height:1.8}.oauth-assurance-mark{display:grid;flex:0 0 22px;width:22px;height:22px;place-items:center;border:1px solid #a8c0ad;border-radius:50%;color:#eaf1ea;font-size:.72rem}
.oauth-panel{display:flex;flex-direction:column;justify-content:center;padding:clamp(28px,5vw,58px)}.oauth-step{display:flex;align-items:center;gap:11px;color:#78867c;letter-spacing:0}.oauth-step-number{display:grid;width:30px;height:30px;place-items:center;border-radius:50%;background:#edf3ed;color:#35644a;font-size:.72rem;font-weight:700;letter-spacing:0}.oauth-panel h2{margin:24px 0 8px;color:#17392b;font-size:clamp(1.7rem,2.7vw,2.15rem);font-weight:700;line-height:1.5}.oauth-intro{margin:0;color:#65736a;line-height:1.9}.oauth-app{display:inline-flex;align-items:center;max-width:100%;margin:16px 0 23px;padding:8px 13px;border:1px solid #dbe5dc;border-radius:999px;background:#f6f8f4;color:#244a35;font-weight:700;overflow-wrap:anywhere}
.oauth-section-head{display:flex;align-items:center;justify-content:space-between;gap:16px;margin:0 0 11px;color:#354b3c;font-size:.84rem;font-weight:700}.oauth-section-head small{color:#829087;font-size:.72rem;font-weight:400}.oauth-scopes{display:grid;gap:9px;margin:0;padding:0;list-style:none}.oauth-scopes li{display:grid;grid-template-columns:9px minmax(0,1fr);gap:10px;align-items:start;padding:12px 13px;border:1px solid #e8ece6;border-radius:12px;background:#fbfcfa}.oauth-scope-dot{width:8px;height:8px;margin-top:8px;border-radius:50%;background:#568264;box-shadow:0 0 0 3px #e9f1e9}.oauth-scope-title{display:block;color:#2e4838;font-size:.82rem;font-weight:700}.oauth-scope-copy{display:block;margin-top:2px;color:#7a877e;font-size:.74rem;line-height:1.7}
.oauth-form{display:grid;gap:15px;margin-top:23px}.oauth-form label{display:grid;gap:7px;color:#354b3c;font-size:.82rem;font-weight:700}.oauth-form input{width:100%;min-height:49px;padding:11px 13px;border:1px solid #d9e0d9;border-radius:10px;outline:none;background:#f8f9f6;color:#23372a;font:inherit;font-weight:400;transition:border-color .18s ease,box-shadow .18s ease}.oauth-form input::placeholder{color:#a0aaa2}.oauth-form input:focus{border-color:#5a8967;box-shadow:0 0 0 3px rgb(75 124 88 / 13%)}.oauth-error{margin:0;padding:10px 12px;border:1px solid #f0c9c4;border-radius:10px;background:#fff5f3;color:#9e3b32;font-size:.8rem;line-height:1.7}.oauth-actions{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10px;margin-top:3px}.oauth-allow,.oauth-deny{min-height:50px;padding:11px 16px;border-radius:10px;font:inherit;font-size:.86rem;font-weight:700;cursor:pointer;transition:background .18s ease,border-color .18s ease,transform .18s ease}.oauth-allow{display:flex;align-items:center;justify-content:space-between;gap:22px;border:1px solid #214b35;background:#214b35;color:#fff}.oauth-allow:hover{transform:translateY(-1px);border-color:#17392b;background:#17392b}.oauth-allow span:last-child{font-size:1.05rem}.oauth-deny{border:1px solid #dce2dc;background:#fff;color:#5d6b61}.oauth-deny:hover{border-color:#b9c7bc;background:#f5f7f3}.oauth-footnote{margin:13px 0 0;color:#7d887f;font-size:.72rem;line-height:1.8}.oauth-panel-foot{margin:28px 0 0;padding-top:16px;border-top:1px solid #edf0eb;color:#839087;font-size:.72rem;line-height:1.8}.oauth-notice-icon{display:grid;width:44px;height:44px;place-items:center;border:1px solid #dce7dc;border-radius:14px;background:#f3f7f2;color:#427153;font-size:1.1rem;font-weight:700}.oauth-notice-copy{margin:0;color:#65736a;line-height:1.9}.oauth-notice-action{display:inline-flex;align-items:center;justify-content:center;min-height:46px;margin-top:22px;padding:0 17px;border-radius:10px;background:#214b35;color:#fff;text-decoration:none;font-size:.84rem;font-weight:700}
.oauth-page-foot{margin:14px 0 0;color:#849087;font-size:.7rem;text-align:center;letter-spacing:.02em}
@media(max-width:760px){.oauth-card{grid-template-columns:1fr;min-height:0;border-radius:20px}.oauth-brand{min-height:225px;padding:26px 28px 30px}.oauth-brand:before{inset:auto -100px -240px auto;width:360px;height:360px}.oauth-logo{width:96px;height:48px;margin-bottom:21px}.oauth-brand h1{max-width:500px;margin:12px 0 5px;font-size:1.65rem}.oauth-brand-copy{font-size:.84rem}.oauth-brandline,.oauth-assurance{display:none}.oauth-panel{padding:28px}.oauth-panel h2{margin-top:19px;font-size:1.65rem}.oauth-app{margin:12px 0 19px}.oauth-panel-foot{margin-top:21px}}
@media(max-width:390px){.oauth-page{padding:10px}.oauth-panel{padding:23px 18px}.oauth-brand{padding-inline:22px}.oauth-actions{grid-template-columns:1fr}.oauth-deny{min-height:44px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition:none!important}}
.mcp-endpoint{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin:18px 0 16px;padding:12px 14px;border:1px solid #dfe7df;border-radius:12px;background:#f6f8f4}.mcp-endpoint span{color:#758278;font-size:.75rem}.mcp-endpoint code{color:#214b35;font:500 .78rem ui-monospace,SFMono-Regular,Consolas,monospace;overflow-wrap:anywhere}.mcp-setup-grid{display:grid;grid-template-columns:1fr 1fr;gap:11px}.mcp-setup-card{padding:15px;border:1px solid #e6ebe5;border-radius:13px;background:#fbfcfa}.mcp-setup-label{color:#728278;font:700 .62rem ui-monospace,SFMono-Regular,Consolas,monospace;letter-spacing:.1em}.mcp-setup-card h3{margin:5px 0 8px;color:#294536;font-size:.96rem}.mcp-setup-card ol{margin:0;padding-inline-start:20px;color:#68776c;font-size:.73rem;line-height:1.75}.mcp-setup-card pre{margin:10px 0;padding:10px;border-radius:8px;background:#203d2d;color:#eef5ef;font:.66rem/1.8 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre-wrap;overflow-wrap:anywhere;text-align:left}.mcp-setup-card p{margin:9px 0 0;color:#77837a;font-size:.7rem;line-height:1.8}.mcp-tool-summary{display:grid;gap:5px;margin-top:13px;padding:11px 13px;border-inline-start:3px solid #5b8966;border-radius:8px;background:#f6f8f4}.mcp-tool-summary strong{color:#2e4838;font-size:.76rem}.mcp-tool-summary span{color:#77837a;font-size:.7rem;line-height:1.75}.mcp-setup-note{margin:11px 0 0;color:#7a867d;font-size:.69rem;line-height:1.85}.mcp-help-link{margin:10px 0 0;font-size:.73rem}.mcp-help-link a{color:#356b49;text-decoration:underline;text-underline-offset:3px}
@media(max-width:760px){.mcp-setup-grid{grid-template-columns:1fr}.mcp-setup-card{padding:13px}.mcp-tool-summary{margin-top:11px}}
@media(max-width:390px){.mcp-endpoint{align-items:flex-start;flex-direction:column}}
</style>`
function oauthPageShell(title, content, footnote = '') {
  const footnoteMarkup = footnote ? `<p class="oauth-panel-foot">${escapeHtml(footnote)}</p>` : ''
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(title)} · آرک‌پول</title>${OAUTH_PAGE_STYLES}</head><body><main class="oauth-page"><article class="oauth-card"><aside class="oauth-brand"><img class="oauth-logo" src="/images/logo-w.svg" alt="ARCPOL"><span class="oauth-kicker">ARCPOL · دسترسی امن</span><h1>اتصال مطمئن به ابزارهای آرک‌پول</h1><p class="oauth-brand-copy">با حساب مدیر خود، دسترسی شخصی و امن به محتوای سایت و ابزارهای مدیریت را تأیید کنید.</p><div class="oauth-brandline"><span>ENGINEERING</span><i></i><span>CONSTRUCTION</span></div><div class="oauth-assurance"><span class="oauth-assurance-mark" aria-hidden="true">✓</span><span>گذرواژهٔ شما فقط برای تأیید ورود بررسی می‌شود و در این اتصال ذخیره نمی‌شود.</span></div></aside><section class="oauth-panel">${content}${footnoteMarkup}</section></article><p class="oauth-page-foot">گروه مهندسین مشاور غفاری · مهندسی و ساخت</p></main></body></html>`
}
function authorizationPage({ clientName, ticket, requestedScopes, retryUrl, error = '' }) {
  const scopes = [...requestedScopes].map((scope) => {
    const copy = OAUTH_SCOPE_COPY[scope]
    return `<li><span class="oauth-scope-dot" aria-hidden="true"></span><span><span class="oauth-scope-title">${escapeHtml(copy?.title || scope)}</span><span class="oauth-scope-copy">${escapeHtml(copy?.description || '')}</span></span></li>`
  }).join('')
  const errorMarkup = error ? `<p class="oauth-error" role="alert">${escapeHtml(error)}</p>` : ''
  const content = `<div class="oauth-step"><span class="oauth-step-number">01</span><span>درخواست اتصال</span></div><h2>اجازهٔ اتصال را بررسی کنید</h2><p class="oauth-intro">این برنامه برای دسترسی به حساب مدیر آرک‌پول درخواست اجازه دارد:</p><span class="oauth-app" dir="auto">${escapeHtml(clientName)}</span><div class="oauth-section-head"><span>دسترسی‌های درخواستی</span><small>${requestedScopes.size} مورد</small></div><ul class="oauth-scopes">${scopes}</ul><form class="oauth-form" method="post" action="https://arcpol.com/oauth/authorize"><input type="hidden" name="ticket" value="${escapeHtml(ticket)}"><input type="hidden" name="retry_url" value="${escapeHtml(retryUrl || '')}">${errorMarkup}<label for="oauth-username">نام کاربری مدیر<input id="oauth-username" name="username" type="text" autocomplete="username" autofocus required placeholder="نام کاربری پنل"></label><label for="oauth-password">گذرواژهٔ پنل<input id="oauth-password" name="password" type="password" autocomplete="current-password" required placeholder="گذرواژهٔ پنل"></label><div class="oauth-actions"><button class="oauth-allow" name="consent" value="allow"><span>تأیید و اتصال</span><span aria-hidden="true">↗</span></button><button class="oauth-deny" name="consent" value="deny" formnovalidate>رد درخواست</button></div><p class="oauth-footnote">با تأیید، برنامه فقط به موارد بالا دسترسی می‌گیرد. اطلاعات ورود شما ذخیره نمی‌شود.</p></form>`
  return oauthPageShell('اتصال به آرک‌پول', content, 'این درخواست فقط به دسترسی‌هایی که در همین صفحه می‌بینید اجازه می‌دهد. اگر برنامه را نمی‌شناسید، درخواست را رد کنید.')
}
function mcpLandingPage() {
  const content = `<div class="oauth-step"><span class="oauth-step-number">MCP</span><span>اتصال به ابزارهای آرک‌پول</span></div><h2>ابزارهای سایتت را وصل کن</h2><p class="oauth-intro">با یک اتصال OAuth، کلاینت هوش مصنوعی می‌تواند اطلاعات سایت را بخواند و با تأیید تو محتوا و رسانه‌ها را مدیریت کند.</p><div class="mcp-endpoint"><span>نشانی سرور</span><code dir="ltr">https://arcpol.com/mcp</code></div><div class="mcp-setup-grid"><section class="mcp-setup-card"><span class="mcp-setup-label">CODEX</span><h3>اتصال به Codex</h3><ol><li>در ترمینالی که Codex روی آن اجرا می‌شود، این دستور را بزن:</li></ol><pre dir="ltr">codex mcp add arcpol --url https://arcpol.com/mcp --oauth-resource https://arcpol.com/mcp</pre><p>ورود OAuth ممکن است خودکار شروع شود. اگر انجام نشد یا کامل نشد، این دستور را بزن:</p><pre dir="ltr">codex mcp login arcpol</pre><p>سپس با حساب مدیر ARCPOL وارد شو.</p></section><section class="mcp-setup-card"><span class="mcp-setup-label">CHATGPT WEB</span><h3>اتصال به ChatGPT</h3><ol><li>در بخش Plugins گزینهٔ افزودن سرور MCP سفارشی را انتخاب کن.</li><li>نشانی همین صفحه را وارد کن و روش OAuth را بزن.</li><li>ورود آرک‌پول را کامل کن، سپس ابزارها را بررسی و اضافه کن.</li></ol><p>اتصال سرور MCP سفارشی در وب برای فضای کاری Business یا Enterprise/Edu در دسترس است و به مجوزهای workspace بستگی دارد.</p></section></div><div class="mcp-tool-summary"><strong>ابزارهای این اتصال</strong><span>مقاله و محتوا · صفحه و پروژه · فایل و رسانه · سئو · Google · پیامک · وضعیت عملیات</span></div><p class="mcp-setup-note">تغییرهای محتوا بلافاصله ذخیره و منتشر می‌شوند. ساخت و ویرایش تصویر با OpenAI نیازمند تنظیم کلید API روی سرور است. این MCP به shell، SQL یا Docker دسترسی نمی‌دهد.</p><p class="mcp-help-link"><a href="https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt" target="_blank" rel="noreferrer">راهنمای رسمی اتصال MCP در ChatGPT ↗</a></p>`
  return oauthPageShell('اتصال MCP آرک‌پول', content, 'برای دسترسی به ابزارهای تغییردهنده، کلاینت پس از OAuth باید تأییدهای لازم را نمایش دهد.')
}
function oauthNoticePage(title, message, actionHref = `${ISSUER}/mcp`, actionLabel = 'بازگشت به راهنمای اتصال') {
  const content = `<div class="oauth-step"><span class="oauth-step-number">!</span><span>اتصال به آرک‌پول</span></div><h2>${escapeHtml(title)}</h2><p class="oauth-notice-copy" role="alert">${escapeHtml(message)}</p><a class="oauth-notice-action" href="${escapeHtml(actionHref)}">${escapeHtml(actionLabel)}</a>`
  return oauthPageShell(title, content)
}
function safeAuthorizationRetryUrl(value) {
  try {
    const url = new URL(String(value || ''), ISSUER)
    if (url.origin !== ISSUER || url.pathname !== '/oauth/authorize' || url.username || url.password || url.hash) return ''
    return `${url.pathname}${url.search}`
  } catch { return '' }
}
async function readForm(request, maxBytes = 16 * 1024) {
  const chunks = []
  let bytes = 0
  for await (const chunk of request) {
    bytes += chunk.length
    if (bytes > maxBytes) throw Object.assign(new Error('درخواست بیش از اندازه بزرگ است.'), { status: 413 })
    chunks.push(chunk)
  }
  return new URLSearchParams(Buffer.concat(chunks).toString('utf8'))
}
function parseTokenScopes(scope) { return new Set(String(scope || '').split(/\s+/).filter(Boolean)) }
function safeRedirectUri(value) {
  try {
    const url = new URL(value)
    if (url.username || url.password || url.hash) return false
    if (url.protocol === 'https:') return true
    return url.protocol === 'http:' && LOOPBACK_HOSTS.has(url.hostname) && Boolean(url.port)
  } catch { return false }
}
function appendQuery(uri, values) {
  const url = new URL(uri)
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== null) url.searchParams.set(key, String(value))
  return url.toString()
}
function parseMcpBody(text) {
  try { return JSON.parse(text) } catch { return null }
}

export function createArcpolMcpGateway({ projectRoot, database, validateAdminLogin, callAdminApi }) {
  const tools = [
    {
      name: 'arcpol_overview',
      description: 'خلاصهٔ وضعیت پنل، مقاله‌ها، پروژه‌ها، صفحات و رسانه‌های آرک‌پول را می‌دهد.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_admin_routes',
      description: 'فهرست بخش‌ها و مسیرهای پنل را می‌دهد تا ابزار arcpol_admin_request را برای هر کار موجود در پنل به کار ببرید.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_articles_list',
      description: 'مقاله‌های فعلی و پیش‌نویس‌های پنل را همراه متن و تصویرشان می‌خواند.',
      inputSchema: { type: 'object', properties: { query: { type: 'string', maxLength: 200 }, limit: { type: 'integer', minimum: 1, maximum: 200 } }, additionalProperties: false },
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_article_save',
      description: 'مقاله را می‌سازد یا ویرایش می‌کند. انتشار فوری است مگر status را draft بگذارید. متن غنی و تصویر از مسیر عمومی سایت پذیرفته می‌شود.',
      inputSchema: {
        type: 'object',
        properties: {
          id: { type: ['integer', 'string'] },
          status: { type: 'string', enum: ['published', 'draft'] },
          article: { type: 'object', properties: { title: { type: 'string', minLength: 1, maxLength: 240 }, author: { type: 'string' }, date: { type: 'string' }, excerpt: { type: 'string', maxLength: 4000 }, path: { type: 'string' }, image: { type: 'string' }, type: { type: 'string' } }, required: ['title'], additionalProperties: true },
          details: { type: 'object', description: 'جزئیات مقاله، مانند contentHtml یا paragraphs و فایل‌ها.', additionalProperties: true },
        },
        required: ['article'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
    },
    {
      name: 'arcpol_article_delete',
      description: 'مقاله را از سایت حذف و تغییر را فوراً منتشر می‌کند. شناسهٔ مقاله لازم است.',
      inputSchema: { type: 'object', properties: { id: { type: ['integer', 'string'] } }, required: ['id'], additionalProperties: false },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    {
      name: 'arcpol_admin_request',
      description: 'یکی از APIهای پنل آرک‌پول را اجرا می‌کند؛ شامل /api/admin/* و خواندن /api/site-content. GET برای خواندن، POST یا PUT یا PATCH برای ساخت و ویرایش، و DELETE برای حذف است. ساختار داده و اعتبارسنجی همان پنل اعمال می‌شود. پیش‌نمایش تصویر به‌صورت تصویر برمی‌گردد. از arcpol_admin_routes برای مسیرها استفاده کنید.',
      inputSchema: {
        type: 'object',
        properties: {
          method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] },
          path: { type: 'string', minLength: 4, maxLength: 2048 },
          body: { oneOf: [{ type: 'object' }, { type: 'array' }, { type: 'string' }], description: 'بدنهٔ JSON برای POST یا PUT؛ برای GET و DELETE خالی بگذارید.' },
        },
        required: ['method', 'path'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    {
      name: 'arcpol_generate_image',
      description: 'با OpenAI تصویری می‌سازد و آن را در کتابخانهٔ رسانهٔ آرک‌پول ذخیره می‌کند. سپس مسیر عمومی تصویر را برمی‌گرداند. کلید API باید روی سرور تنظیم شده باشد.',
      inputSchema: {
        type: 'object',
        properties: {
          prompt: { type: 'string', minLength: 5, maxLength: 12000 },
          size: { type: 'string', enum: ['1024x1024', '1536x1024', '1024x1536'] },
          quality: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
        required: ['prompt'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    {
      name: 'arcpol_edit_image',
      description: 'یک تصویر موجود از مسیر عمومی سایت را با OpenAI ویرایش می‌کند و نسخهٔ جدید را در کتابخانهٔ رسانه ذخیره می‌کند. برای انتخاب تصویر از arcpol_admin_request با GET روی /api/admin/media استفاده کنید.',
      inputSchema: {
        type: 'object',
        properties: {
          source_path: { type: 'string', minLength: 2, maxLength: 500 },
          prompt: { type: 'string', minLength: 5, maxLength: 12000 },
          size: { type: 'string', enum: ['1024x1024', '1536x1024', '1024x1536'] },
          quality: { type: 'string', enum: ['low', 'medium', 'high'] },
        },
        required: ['source_path', 'prompt'], additionalProperties: false,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
  ]

  function routeCatalog() {
    return {
      content: [
        { section: 'وضعیت و محتوای سایت', routes: ['GET /api/admin/status و /api/admin/operations', 'GET /api/admin/documents', 'GET /api/site-content?includeProjectArchive=1', 'GET|PUT /api/admin/content', 'POST /api/admin/restore-last'] },
        { section: 'مقاله، پروژه و صفحه', routes: ['arcpol_articles_list، arcpol_article_save، arcpol_article_delete', 'GET|PUT /api/admin/content برای پروژه‌ها، صفحه‌ها، تنظیمات سایت و SEO overrides'] },
        { section: 'فایل و رسانه', routes: ['GET /api/admin/media', 'GET /api/admin/files و /api/admin/files/info?id=…', 'GET /api/admin/files/preview?id=… و /api/admin/files/download?id=…', 'POST /api/admin/files و /api/admin/files/copy', 'PATCH|DELETE /api/admin/files/:uuid', 'POST /api/admin/files/:uuid/restore', 'POST /api/admin/upload', 'GET /api/admin/private-media/preview/:name و /api/admin/telegram-media/preview/:name', 'POST /api/admin/private-media/upload|replace|restore|restore-last، DELETE /api/admin/private-media/:name'] },
        { section: 'سئو، یادداشت و تعرفه', routes: ['GET|PUT /api/admin/seo/workspace', 'GET /api/admin/seo/health', 'POST /api/admin/seo/publish', 'GET|PUT /api/admin/notes', 'GET|PUT /api/admin/forging-tariff'] },
        { section: 'تلگرام و بازخوردها', routes: ['GET /api/admin/telegram-inbox', 'POST /api/admin/telegram-inbox/link', 'GET|PUT /api/admin/feedback', 'GET|PUT /api/admin/contact-requests'] },
        { section: 'عملیات و سرویس‌های متصل', routes: ['GET|PUT /api/admin/sms/settings', 'GET /api/admin/sms/account', 'POST /api/admin/sms/test', 'GET /api/admin/google/status|properties|streams|search|traffic|realtime|sitemaps', 'POST /api/admin/google/connect|disconnect|speed|keyword-performance|sitemaps|inspect', 'PUT /api/admin/google/selection'] },
      ],
      note: 'برای مسیرهای مدیریت از arcpol_admin_request استفاده کنید. مسیرهای ورود و خروج پنل جدا از OAuth هستند و از این ابزار در دسترس نیستند.',
    }
  }

  function hasScope(granted, needed) { return granted.has(needed) }
  function requiredAdminScope(method, pathname) {
    if (method === 'GET') return 'arcpol:read'
    return /(?:^|\/)(?:media|private-media|upload|files)(?:\/|$)/.test(pathname) ? 'arcpol:media:write' : 'arcpol:write'
  }
  function bearerChallenge(scope = 'arcpol:read') {
    return `Bearer resource_metadata="${RESOURCE_METADATA}", scope="${scope}"`
  }
  async function authenticateMcp(request, response) {
    const authorization = String(request.headers.authorization || '')
    const match = authorization.match(/^Bearer ([A-Za-z0-9_-]{32,100})$/)
    if (!match) {
      sendJson(response, 401, { error: 'unauthorized' }, { 'WWW-Authenticate': bearerChallenge() })
      return null
    }
    const record = await database.getMcpToken(hash(match[1]))
    if (!record || record.tokenType !== 'access' || record.resource !== RESOURCE) {
      sendJson(response, 401, { error: 'invalid_token' }, { 'WWW-Authenticate': bearerChallenge() })
      return null
    }
    return { clientId: record.clientId, scopes: parseTokenScopes(record.scope) }
  }

  function validMcpOrigin(request) {
    const origin = request.headers.origin
    if (!origin) return true
    try {
      const parsed = new URL(origin)
      return ALLOWED_ORIGINS.has(parsed.origin)
        || (parsed.protocol === 'http:' && LOOPBACK_HOSTS.has(parsed.hostname))
    } catch { return false }
  }

  function applyCors(request, response) {
    const origin = String(request.headers.origin || '')
    if (!origin || !validMcpOrigin(request)) return
    response.setHeader('Access-Control-Allow-Origin', origin)
    response.setHeader('Access-Control-Expose-Headers', 'WWW-Authenticate, MCP-Protocol-Version')
    response.setHeader('Vary', 'Origin')
  }

  async function readMcpRequest(request) {
    const chunks = []
    let bytes = 0
    for await (const chunk of request) {
      bytes += chunk.length
      if (bytes > MAX_BODY_BYTES) throw Object.assign(new Error('درخواست MCP بیش از اندازه بزرگ است.'), { status: 413 })
      chunks.push(chunk)
    }
    const value = parseMcpBody(Buffer.concat(chunks).toString('utf8'))
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw Object.assign(new Error('درخواست JSON-RPC معتبر نیست.'), { status: 400 })
    return value
  }

  async function generateImage(input, sourceImage) {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new Error('کلید OpenAI API روی سرور تنظیم نشده است. آن را در /etc/arcpol/mcp.env با نام OPENAI_API_KEY ثبت کنید.')
    const model = 'gpt-image-2.6-flare'
    const options = { model, prompt: input.prompt, size: input.size || '1536x1024', quality: input.quality || 'medium', output_format: 'png', safety_identifier: hash('arcpol-mcp-owner') }
    let endpoint = 'https://api.openai.com/v1/images/generations'
    let requestBody = JSON.stringify(options)
    const headers = { Authorization: `Bearer ${apiKey}` }
    if (sourceImage) {
      endpoint = 'https://api.openai.com/v1/images/edits'
      const form = new FormData()
      for (const [key, value] of Object.entries(options)) form.append(key, value)
      form.append('image', new Blob([sourceImage.bytes], { type: sourceImage.mime }), sourceImage.name)
      requestBody = form
    } else headers['Content-Type'] = 'application/json'
    const response = await fetch(endpoint, { method: 'POST', headers, body: requestBody, signal: AbortSignal.timeout(180000) })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(`OpenAI تصویر را نساخت: ${String(result.error?.message || response.statusText).slice(0, 500)}`)
    const encoded = result.data?.[0]?.b64_json
    if (typeof encoded !== 'string') throw new Error('پاسخ OpenAI تصویر قابل‌ذخیره نداشت.')
    const webp = await sharp(Buffer.from(encoded, 'base64')).webp({ quality: 86 }).toBuffer()
    const uploaded = await callAdminApi('/api/admin/upload', 'POST', { type: 'image/webp', data: webp.toString('base64') })
    if (uploaded.status < 200 || uploaded.status >= 300) throw new Error(uploaded.body?.error || 'ذخیرهٔ تصویر در کتابخانهٔ سایت انجام نشد.')
    return { path: uploaded.body.path, model, bytes: webp.length }
  }

  async function handleTool(name, input, auth) {
    if (name === 'arcpol_admin_routes') return routeCatalog()
    if (name === 'arcpol_articles_list' || name === 'arcpol_article_save' || name === 'arcpol_article_delete') {
      const read = await callAdminApi('/api/admin/documents', 'GET')
      if (read.status < 200 || read.status >= 300) throw new Error(read.body?.error || 'مقاله‌ها خوانده نشدند.')
      const docs = read.body
      const overrides = normalizeAdminOverrides(docs.adminOverrides)
      const base = Array.isArray(docs.siteData?.articles) ? docs.siteData.articles : []
      const baseDetails = Array.isArray(docs.articleDetails) ? docs.articleDetails : []
      const articles = mergeAdminCollection(base, overrides.articles, idAdminKey)
      const details = mergeAdminCollection(baseDetails, overrides.articleDetails, idAdminKey)
      const save = async (next) => {
        const result = await callAdminApi('/api/admin/content', 'PUT', next)
        if (result.status < 200 || result.status >= 300) throw new Error(result.body?.error || 'ذخیره یا انتشار مقاله انجام نشد.')
        return result.body
      }
      if (name === 'arcpol_articles_list') {
        const query = String(input.query || '').trim().toLocaleLowerCase('fa-IR')
        const limit = Math.max(1, Math.min(200, Number.isInteger(input.limit) ? input.limit : 100))
        const found = articles.filter((record) => !query || `${record.title || ''} ${record.excerpt || ''} ${record.author || ''}`.toLocaleLowerCase('fa-IR').includes(query))
        return { total: found.length, truncated: found.length > limit, articles: found.slice(0, limit).map((record) => ({ ...record, details: details.find((item) => String(item.id) === String(record.id)) || null })) }
      }
      if (name === 'arcpol_article_save') {
        const requestedId = input.id ?? input.article.id
        const id = requestedId === undefined ? Math.max(0, ...articles.map((record) => Number(record.id) || 0)) + 1 : Number(requestedId)
        if (!Number.isSafeInteger(id) || id < 1) throw new Error('شناسهٔ مقاله معتبر نیست.')
        const baseRecord = base.find((record) => String(record.id) === String(id)) || null
        const current = articles.find((record) => String(record.id) === String(id)) || null
        if (requestedId !== undefined && !current) throw new Error('مقاله‌ای با این شناسه پیدا نشد.')
        const record = {
          ...(current || { id, type: 'مقاله', author: '', date: new Date().toISOString().slice(0, 10), excerpt: '', path: '', image: '' }),
          ...input.article,
          id,
          adminStatus: input.status || 'published',
        }
        const baseDetail = baseDetails.find((item) => String(item.id) === String(id)) || null
        const currentDetail = details.find((item) => String(item.id) === String(id)) || null
        const detail = { ...(currentDetail || { id, paragraphs: [], files: [] }), ...(input.details || {}), id }
        const next = structuredClone(overrides)
        next.articles = setCollectionRecord(next.articles, String(id), baseRecord || record, record, !baseRecord)
        next.articleDetails = setCollectionRecord(next.articleDetails, String(id), baseDetail || detail, detail, !baseDetail)
        await save(next)
        return { id, title: record.title, status: record.adminStatus, url: `/articles/${id}`, published: record.adminStatus === 'published' }
      }
      const id = String(input.id)
      const record = articles.find((item) => String(item.id) === id)
      if (!record) throw new Error('مقاله‌ای با این شناسه پیدا نشد.')
      const next = structuredClone(overrides)
      next.articles = deleteCollectionRecord(next.articles, record, id)
      const detail = details.find((item) => String(item.id) === id)
      if (detail) next.articleDetails = deleteCollectionRecord(next.articleDetails, detail, id)
      await save(next)
      return { id, deleted: true }
    }
    if (name === 'arcpol_overview') {
      const result = await callAdminApi('/api/admin/documents', 'GET')
      if (result.status < 200 || result.status >= 300) throw new Error(result.body?.error || 'دادهٔ پنل خوانده نشد.')
      const docs = result.body
      const overrides = docs.adminOverrides || {}
      return {
        storage: (await callAdminApi('/api/admin/status', 'GET')).body,
        baseArticles: docs.siteData?.articles?.length || 0,
        editedArticles: Object.keys(overrides.articles?.patches || {}).length,
        addedArticles: overrides.articles?.added?.length || 0,
        projects: docs.siteData?.projects?.length || 0,
        editedProjects: Object.keys(overrides.projects?.patches || {}).length,
        addedProjects: overrides.projects?.added?.length || 0,
        customPages: overrides.customPages?.length || 0,
      }
    }
    if (name === 'arcpol_admin_request') {
      const method = String(input.method || '').toUpperCase()
      if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) throw new Error('روش درخواست معتبر نیست.')
      let parsed
      try { parsed = new URL(String(input.path || ''), 'https://arcpol.com') } catch { throw new Error('مسیر پنل معتبر نیست.') }
      const adminApi = parsed.pathname.startsWith('/api/admin/') && !/^\/api\/admin\/(?:login|logout|session)(?:\/|$)/.test(parsed.pathname)
      const publicContentRead = method === 'GET' && parsed.pathname === '/api/site-content'
      if (parsed.origin !== ISSUER || (!adminApi && !publicContentRead)) {
        throw new Error('این ابزار فقط مسیرهای مدیریت پنل و خواندن /api/site-content را می‌پذیرد؛ مسیر ورود OAuth جداگانه است.')
      }
      const needed = requiredAdminScope(method, parsed.pathname)
      if (!hasScope(auth.scopes, needed)) throw Object.assign(new Error(`این عملیات به دامنهٔ ${needed} نیاز دارد.`), { status: 403, scope: needed })
      const route = `${parsed.pathname}${parsed.search}`
      const result = await callAdminApi(route, method, input.body)
      if (result.status < 200 || result.status >= 300) throw Object.assign(new Error(result.body?.error || `درخواست پنل با کد ${result.status} انجام نشد.`), { status: result.status })
      if (Buffer.isBuffer(result.body)) {
        const mimeType = String(result.contentType || 'application/octet-stream').split(';', 1)[0].trim().toLowerCase()
        const data = result.body.toString('base64')
        const content = mimeType.startsWith('image/')
          ? [{ type: 'image', mimeType, data }]
          : [{ type: 'resource', resource: { uri: `${ISSUER}${route}`, mimeType, blob: data } }]
        return { [MCP_CONTENT]: content }
      }
      return result.body
    }
    if (name === 'arcpol_generate_image') {
      if (!hasScope(auth.scopes, 'arcpol:media:write')) throw Object.assign(new Error('این عملیات به دامنهٔ arcpol:media:write نیاز دارد.'), { status: 403 })
      return generateImage(input)
    }
    if (name === 'arcpol_edit_image') {
      if (!hasScope(auth.scopes, 'arcpol:media:write')) throw Object.assign(new Error('این عملیات به دامنهٔ arcpol:media:write نیاز دارد.'), { status: 403 })
      const source = String(input.source_path || '')
      const relativePath = source.replace(/^\/+/, '')
      if (/(?:^|\/)(?:\.local-data|private|tmp)(?:\/|$)/i.test(relativePath)) throw new Error('تصویر باید از رسانهٔ عمومی سایت انتخاب شود.')
      const roots = [path.resolve(projectRoot, 'public'), path.resolve(process.env.SEO_OUTPUT_DIR || path.join(projectRoot, 'dist'))]
      let file = ''
      for (const rootPath of [...new Set(roots)]) {
        let publicRoot
        try { publicRoot = await fs.realpath(rootPath) } catch { continue }
        const requestedFile = path.resolve(publicRoot, relativePath)
        if (!requestedFile.startsWith(`${publicRoot}${path.sep}`)) continue
        try {
          const realFile = await fs.realpath(requestedFile)
          if (realFile.startsWith(`${publicRoot}${path.sep}`)) { file = realFile; break }
        } catch {}
      }
      if (!file) throw new Error('تصویر عمومی پیدا نشد.')
      const extension = path.extname(file).toLowerCase()
      const mime = ({ '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif' })[extension]
      if (!mime) throw new Error('نوع تصویر برای ویرایش پشتیبانی نمی‌شود.')
      const bytes = await fs.readFile(file)
      if (!bytes.length || bytes.length > 12 * 1024 * 1024) throw new Error('تصویر باید حداکثر ۱۲ مگابایت باشد.')
      return generateImage(input, { bytes, mime, name: path.basename(file) })
    }
    throw new Error(`ابزار ناشناخته است: ${name}`)
  }

  async function handleMcp(request, response) {
    if (!validMcpOrigin(request)) return sendJson(response, 403, { error: 'origin_not_allowed' })
    if (request.method !== 'POST') {
      const accept = String(request.headers.accept || '').toLowerCase()
      if (request.method === 'GET' && accept.includes('text/html') && !accept.includes('application/json') && !accept.includes('text/event-stream')) {
        return sendText(response, 200, mcpLandingPage(), 'text/html; charset=utf-8')
      }
      response.statusCode = 405
      response.setHeader('Allow', 'POST')
      return response.end()
    }
    if (!/^application\/json(?:\s*;|$)/i.test(String(request.headers['content-type'] || ''))) return sendJson(response, 415, { error: 'unsupported_media_type' })
    const accept = new Set(String(request.headers.accept || '').split(',').map((item) => item.split(';', 1)[0].trim().toLowerCase()).filter(Boolean))
    if (!accept.has('application/json') || !accept.has('text/event-stream')) return sendJson(response, 406, { error: 'not_acceptable' })
    const auth = await authenticateMcp(request, response)
    if (!auth) return
    let message
    try { message = await readMcpRequest(request) } catch (error) { return sendJson(response, error.status || 400, { error: 'invalid_request', message: error.message }) }
    const id = message.id
    const method = message.method
    const hasId = Object.hasOwn(message, 'id')
    if (message.jsonrpc !== '2.0' || typeof method !== 'string' || (hasId && !(typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id)))) || (message.params !== undefined && message.params !== null && (typeof message.params !== 'object' || Array.isArray(message.params)))) {
      return sendJson(response, 400, { jsonrpc: '2.0', id: id ?? null, error: { code: -32600, message: 'درخواست JSON-RPC نامعتبر است.' } })
    }
    if (method.startsWith('notifications/') ? hasId : !hasId) {
      return sendJson(response, 400, { jsonrpc: '2.0', id: id ?? null, error: { code: -32600, message: 'شناسهٔ پیام JSON-RPC با نوع درخواست سازگار نیست.' } })
    }
    const bodyMeta = message.params?._meta
    const headerVersion = String(request.headers['mcp-protocol-version'] || '')
    const bodyVersion = String(bodyMeta?.['io.modelcontextprotocol/protocolVersion'] || '')
    const modern = Boolean(bodyVersion) || headerVersion === MODERN_PROTOCOL_VERSION
    const headerMismatch = (detail) => sendJson(response, 400, { jsonrpc: '2.0', id: id ?? null, error: { code: -32020, message: `Header mismatch: ${detail}` } })
    if (modern) {
      if (!headerVersion || !bodyVersion || headerVersion !== bodyVersion) return headerMismatch('MCP-Protocol-Version and request metadata must match.')
      if (request.headers['mcp-method'] !== method) return headerMismatch('Mcp-Method does not match the request method.')
      const expectedName = method === 'tools/call' ? message.params?.name : method === 'resources/read' ? message.params?.uri : method === 'prompts/get' ? message.params?.name : undefined
      if (expectedName !== undefined && String(request.headers['mcp-name'] || '') !== String(expectedName)) return headerMismatch('Mcp-Name does not match the request parameters.')
      if (!bodyMeta || !bodyMeta['io.modelcontextprotocol/clientCapabilities'] || typeof bodyMeta['io.modelcontextprotocol/clientCapabilities'] !== 'object' || Array.isArray(bodyMeta['io.modelcontextprotocol/clientCapabilities'])) {
        return sendJson(response, 400, { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: 'درخواست MCP به مشخصات کلاینت و قابلیت‌ها نیاز دارد.' } })
      }
    }
    const requestedVersion = modern
      ? bodyVersion
      : headerVersion || (method === 'initialize' ? String(message.params?.protocolVersion || '') : '2025-03-26')
    if (requestedVersion && !PROTOCOL_VERSIONS.has(requestedVersion)) {
      const error = { jsonrpc: '2.0', id: id ?? null, error: { code: -32022, message: 'Unsupported protocol version', data: { supported: [...PROTOCOL_VERSIONS], requested: requestedVersion } } }
      return sendJson(response, 400, error)
    }
    const protocolVersion = requestedVersion || '2025-11-25'
    response.setHeader('MCP-Protocol-Version', protocolVersion)
    if (!modern && method === 'initialize' && !message.params?.protocolVersion) {
      return sendJson(response, 200, { jsonrpc: '2.0', id: id ?? null, error: { code: -32602, message: 'درخواست initialize باید نسخهٔ پروتکل داشته باشد.' } })
    }
    if (method.startsWith('notifications/')) {
      response.statusCode = 202
      return response.end()
    }
    const respond = (result) => {
      const modernResult = modern
        ? { resultType: 'complete', ...result, _meta: { ...result?._meta, 'io.modelcontextprotocol/serverInfo': { name: 'arcpol', version: '2.1.0' } } }
        : result
      return sendJson(response, 200, { jsonrpc: '2.0', id, result: modernResult })
    }
    try {
      if (modern && method === 'server/discover') {
        return respond({ supportedVersions: [...PROTOCOL_VERSIONS], capabilities: { tools: { listChanged: false } }, instructions: 'برای خواندن وضعیت arcpol_overview و arcpol_admin_routes را شروع کنید. ابزار arcpol_admin_request از API اعتبارسنجی‌شدهٔ پنل استفاده می‌کند و پیش‌نمایش رسانه‌ها را مستقیم برمی‌گرداند. انتشار مقاله و تغییرات همان لحظه انجام می‌شود. ساخت و ویرایش تصویر با arcpol_generate_image و arcpol_edit_image انجام می‌شود.', ttlMs: 300000, cacheScope: 'public' })
      }
      if (method === 'initialize') {
        if (modern) return sendJson(response, 404, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
        return respond({ protocolVersion, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'arcpol', version: '2.1.0' }, instructions: 'برای خواندن وضعیت arcpol_overview و arcpol_admin_routes را شروع کنید. ابزار arcpol_admin_request از API اعتبارسنجی‌شدهٔ پنل استفاده می‌کند و پیش‌نمایش رسانه‌ها را مستقیم برمی‌گرداند. انتشار مقاله و تغییرات همان لحظه انجام می‌شود. ساخت و ویرایش تصویر با arcpol_generate_image و arcpol_edit_image انجام می‌شود.' })
      }
      if (method === 'ping') return respond({})
      if (method === 'tools/list') return respond(modern ? { tools, ttlMs: 300000, cacheScope: 'public' } : { tools })
      if (method === 'tools/call') {
        const name = message.params?.name
        const input = message.params?.arguments || {}
        const tool = tools.find((item) => item.name === name)
        if (!tool) return respond({ isError: true, content: [{ type: 'text', text: `ابزار ناشناخته است: ${String(name)}` }] })
        const requestPath = (() => { try { return new URL(String(input.path || ''), ISSUER).pathname } catch { return '' } })()
        const needed = ['arcpol_admin_routes', 'arcpol_overview', 'arcpol_articles_list'].includes(name) ? 'arcpol:read' : name === 'arcpol_admin_request' ? requiredAdminScope(String(input.method || '').toUpperCase(), requestPath) : name.includes('image') ? 'arcpol:media:write' : 'arcpol:write'
        if (!hasScope(auth.scopes, needed)) return sendJson(response, 403, { error: 'insufficient_scope', scope: needed }, { 'WWW-Authenticate': bearerChallenge(needed) })
        try {
          const value = await handleTool(name, input, auth)
          return respond({ content: value?.[MCP_CONTENT] || [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }], isError: false })
        } catch (error) {
          if (error.status === 403 && error.scope) return sendJson(response, 403, { error: 'insufficient_scope', scope: error.scope }, { 'WWW-Authenticate': bearerChallenge(error.scope) })
          return respond({ isError: true, content: [{ type: 'text', text: error.message || 'عملیات انجام نشد.' }] })
        }
      }
      if (modern) return sendJson(response, 404, { jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
      return sendJson(response, 200, { jsonrpc: '2.0', id, error: { code: -32601, message: `روش پشتیبانی نمی‌شود: ${method}` } })
    } catch (error) {
      return sendJson(response, 200, { jsonrpc: '2.0', id, error: { code: -32603, message: error.message || 'خطای داخلی MCP.' } })
    }
  }

  async function authorizationMetadata(request, response) {
    return sendJson(response, 200, {
      issuer: ISSUER,
      authorization_response_iss_parameter_supported: true,
      authorization_endpoint: `${ISSUER}/oauth/authorize`,
      token_endpoint: `${ISSUER}/oauth/token`,
      registration_endpoint: `${ISSUER}/oauth/register`,
      revocation_endpoint: `${ISSUER}/oauth/revoke`,
      token_endpoint_auth_methods_supported: ['none'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      response_types_supported: ['code'],
      code_challenge_methods_supported: ['S256'],
      scopes_supported: AUTHORIZATION_SCOPES,
    })
  }
  async function protectedResourceMetadata(request, response) {
    return sendJson(response, 200, { resource: RESOURCE, authorization_servers: [ISSUER], scopes_supported: SCOPES, resource_documentation: `${ISSUER}/admin/` })
  }

  function oauthError(response, status, error, description) { return sendJson(response, status, { error, error_description: description }) }
  function requestIsMcpOrigin(request) {
    return validMcpOrigin(request)
  }
  function authorizationErrorRedirect(response, redirectUri, state, error) {
    return redirect(response, appendQuery(redirectUri, { error, state, iss: ISSUER }))
  }
  function redirect(response, location) {
    response.statusCode = 303
    response.setHeader('Location', location)
    response.setHeader('Cache-Control', 'no-store')
    response.end()
  }

  async function authorize(request, response, url) {
    if (request.method === 'GET') {
      const clientId = url.searchParams.get('client_id') || ''
      const redirectUri = url.searchParams.get('redirect_uri') || ''
      const client = await database.getMcpClient(clientId)
      if (!client || !client.redirectUris.includes(redirectUri) || !safeRedirectUri(redirectUri)) {
        return sendText(response, 400, oauthNoticePage('درخواست اتصال معتبر نیست', 'اطلاعات درخواست OAuth معتبر نیست. از داخل برنامهٔ موردنظر، اتصال ARCPOL را دوباره شروع کنید.'), 'text/html; charset=utf-8')
      }
      const state = url.searchParams.get('state') || ''
      const challenge = url.searchParams.get('code_challenge') || ''
      const resource = url.searchParams.get('resource') || ''
      const requestedScopes = parseTokenScopes(url.searchParams.get('scope'))
      if (!requestedScopes.size) SCOPES.forEach((scope) => requestedScopes.add(scope))
      const invalid = url.searchParams.get('response_type') !== 'code' || !state || state.length > 1024
        || url.searchParams.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43}$/.test(challenge)
        || resource !== RESOURCE || [...requestedScopes].some((scope) => !AUTHORIZATION_SCOPES.includes(scope))
      if (invalid) return authorizationErrorRedirect(response, redirectUri, state, 'invalid_request')
      const ticket = randomToken()
      const retryUrl = `${url.pathname}${url.search}`
      loginTickets.set(ticket, { clientId, clientName: client.clientName, redirectUri, state, challenge, resource, scope: [...requestedScopes].join(' '), retryUrl, expiresAt: Date.now() + 15 * 60 * 1000 })
      for (const [key, value] of loginTickets) if (value.expiresAt <= Date.now()) loginTickets.delete(key)
      return sendText(response, 200, authorizationPage({ clientName: client.clientName, ticket, requestedScopes, retryUrl }), 'text/html; charset=utf-8')
    }
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'GET, POST'); return response.end() }
    if (!requestIsMcpOrigin(request)) return sendText(response, 403, 'مبدأ درخواست معتبر نیست.')
    const form = await readForm(request)
    const ticketId = form.get('ticket') || ''
    const ticket = loginTickets.get(ticketId)
    if (!ticket || ticket.expiresAt <= Date.now()) {
      loginTickets.delete(ticketId)
      const retryUrl = safeAuthorizationRetryUrl(form.get('retry_url'))
      return sendText(response, 400, oauthNoticePage('درخواست ورود منقضی شده', retryUrl ? 'درخواست قبلی دیگر معتبر نیست. با انتخاب گزینهٔ زیر، همان اتصال را با درخواست تازه ادامه بده.' : 'درخواست قبلی دیگر معتبر نیست. از برنامهٔ MCP اتصال ARCPOL را دوباره شروع کن.', retryUrl || `${ISSUER}/mcp`, retryUrl ? 'شروع دوبارهٔ اتصال' : 'بازگشت به راهنمای اتصال'), 'text/html; charset=utf-8')
    }
    if (form.get('consent') !== 'allow') {
      loginTickets.delete(ticketId)
      return authorizationErrorRedirect(response, ticket.redirectUri, ticket.state, 'access_denied')
    }
    if (ticket.inUse) return sendText(response, 409, oauthNoticePage('درخواست در حال بررسی است', 'این درخواست قبلاً ارسال شده است. چند لحظه صبر کنید و وضعیت برنامهٔ MCP را بررسی کنید.'), 'text/html; charset=utf-8')
    const address = String(request.headers['x-real-ip'] || request.socket?.remoteAddress || 'unknown').slice(0, 128)
    const now = Date.now()
    const failure = loginFailures.get(address)
    if (failure?.blockedUntil > now) {
      loginTickets.delete(ticketId)
      return sendText(response, 429, oauthNoticePage('تلاش‌های ورود زیاد بوده است', 'برای حفاظت از حساب، ورود از این اتصال موقتاً محدود شده است. پس از ۱۵ دقیقه، درخواست تازه‌ای از برنامهٔ MCP شروع کنید.'), 'text/html; charset=utf-8')
    }
    ticket.inUse = true
    const valid = await validateAdminLogin(form.get('username') || '', form.get('password') || '')
    if (!valid) {
      ticket.inUse = false
      const entry = failure?.startedAt > now - 15 * 60 * 1000 ? failure : { startedAt: now, failures: 0, blockedUntil: 0 }
      entry.failures += 1
      if (entry.failures >= 5) entry.blockedUntil = now + 15 * 60 * 1000
      loginFailures.set(address, entry)
      return sendText(response, 401, authorizationPage({ clientName: ticket.clientName, ticket: ticketId, requestedScopes: parseTokenScopes(ticket.scope), retryUrl: ticket.retryUrl, error: 'نام کاربری یا گذرواژه درست نیست. دوباره بررسی کنید.' }), 'text/html; charset=utf-8')
    }
    loginTickets.delete(ticketId)
    loginFailures.delete(address)
    const code = randomToken()
    await database.saveMcpAuthorizationCode({ codeHash: hash(code), clientId: ticket.clientId, redirectUri: ticket.redirectUri, resource: ticket.resource, codeChallenge: ticket.challenge, scope: ticket.scope, expiresAt: new Date(now + 5 * 60 * 1000) })
    return redirect(response, appendQuery(ticket.redirectUri, { code, state: ticket.state, iss: ISSUER }))
  }

  async function registerClient(request, response) {
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'POST'); return response.end() }
    let metadata
    try {
      if (String(request.headers['content-type'] || '').includes('application/json')) metadata = await readJsonBody(request)
      else metadata = JSON.parse((await readForm(request, 32 * 1024)).get('metadata') || '')
    } catch { return oauthError(response, 400, 'invalid_client_metadata', 'بدنهٔ JSON ثبت کلاینت معتبر نیست.') }
    const redirectUris = metadata.redirect_uris
    if (!Array.isArray(redirectUris) || !redirectUris.length || redirectUris.length > 10 || redirectUris.some((uri) => typeof uri !== 'string' || !safeRedirectUri(uri))) return oauthError(response, 400, 'invalid_redirect_uri', 'نشانی بازگشت باید HTTPS یا نشانی localhost باشد.')
    if (metadata.token_endpoint_auth_method && metadata.token_endpoint_auth_method !== 'none') return oauthError(response, 400, 'invalid_client_metadata', 'فقط کلاینت عمومی مبتنی بر PKCE پشتیبانی می‌شود.')
    const clientId = `${ISSUER}/oauth/clients/${randomToken(24)}`
    const clientName = String(metadata.client_name || 'MCP client').slice(0, 200)
    try { await database.saveMcpClient({ clientId, clientName, redirectUris }) } catch { return oauthError(response, 500, 'server_error', 'ثبت کلاینت انجام نشد.') }
    return sendJson(response, 201, { client_id: clientId, client_id_issued_at: Math.floor(Date.now() / 1000), client_name: clientName, redirect_uris: redirectUris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'] })
  }

  async function readJsonBody(request, maxBytes = 32 * 1024) {
    const chunks = []
    let bytes = 0
    for await (const chunk of request) { bytes += chunk.length; if (bytes > maxBytes) throw new Error('large'); chunks.push(chunk) }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  }
  function createTokenRecords(clientId, resource, scope) {
    const accessToken = randomToken()
    const refreshToken = randomToken()
    const now = Date.now()
    return {
      accessToken,
      refreshToken,
      access: { tokenHash: hash(accessToken), tokenType: 'access', clientId, resource, scope, expiresAt: new Date(now + ACCESS_TTL_MS) },
      refresh: { tokenHash: hash(refreshToken), tokenType: 'refresh', clientId, resource, scope, expiresAt: new Date(now + REFRESH_TTL_MS) },
    }
  }
  function tokenResponse(response, tokens, scope) {
    return sendJson(response, 200, { access_token: tokens.accessToken, token_type: 'Bearer', expires_in: ACCESS_TTL_MS / 1000, refresh_token: tokens.refreshToken, scope })
  }
  async function token(request, response) {
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'POST'); return response.end() }
    let form
    try { form = await readForm(request, 32 * 1024) } catch { return oauthError(response, 400, 'invalid_request', 'درخواست توکن معتبر نیست.') }
    const grantType = form.get('grant_type') || ''
    const clientId = form.get('client_id') || ''
    if (!clientId) return oauthError(response, 400, 'invalid_client', 'شناسهٔ کلاینت لازم است.')
    const client = await database.getMcpClient(clientId)
    if (!client) return oauthError(response, 400, 'invalid_client', 'کلاینت پیدا نشد.')
    if (grantType === 'authorization_code') {
      const code = form.get('code') || ''
      const redirectUri = form.get('redirect_uri') || ''
      const resource = form.get('resource') || ''
      const verifier = form.get('code_verifier') || ''
      if (!code || !verifier || !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || resource !== RESOURCE) return oauthError(response, 400, 'invalid_grant', 'کد، PKCE یا مخاطب درخواست معتبر نیست.')
      const record = await database.consumeMcpAuthorizationCode(hash(code))
      if (!record || record.clientId !== clientId || record.redirectUri !== redirectUri || record.resource !== resource || !client.redirectUris.includes(redirectUri)) return oauthError(response, 400, 'invalid_grant', 'کد اتصال معتبر یا قابل‌استفاده نیست.')
      const calculated = crypto.createHash('sha256').update(verifier).digest('base64url')
      const expected = Buffer.from(record.codeChallenge)
      const actual = Buffer.from(calculated)
      if (expected.length !== actual.length || !crypto.timingSafeEqual(actual, expected)) return oauthError(response, 400, 'invalid_grant', 'بررسی PKCE ناموفق بود.')
      const tokens = createTokenRecords(clientId, resource, record.scope)
      await database.saveMcpTokenPair(tokens.access, tokens.refresh)
      return tokenResponse(response, tokens, record.scope)
    }
    if (grantType === 'refresh_token') {
      const oldToken = form.get('refresh_token') || ''
      const resource = form.get('resource') || ''
      if (!oldToken || resource !== RESOURCE) return oauthError(response, 400, 'invalid_grant', 'توکن بازنشانی یا مخاطب معتبر نیست.')
      const tokens = createTokenRecords(clientId, resource, '')
      const rotated = await database.rotateMcpRefreshToken(hash(oldToken), clientId, tokens.access, tokens.refresh)
      if (!rotated || rotated.resource !== resource) return oauthError(response, 400, 'invalid_grant', 'توکن بازنشانی معتبر یا قابل‌استفاده نیست.')
      return tokenResponse(response, tokens, rotated.scope)
    }
    return oauthError(response, 400, 'unsupported_grant_type', 'نوع تبادل توکن پشتیبانی نمی‌شود.')
  }

  async function revoke(request, response) {
    if (request.method !== 'POST') { response.statusCode = 405; response.setHeader('Allow', 'POST'); return response.end() }
    let form
    try { form = await readForm(request, 32 * 1024) } catch { return sendJson(response, 200, {}) }
    const tokenValue = form.get('token') || ''
    if (tokenValue) await database.revokeMcpToken(hash(tokenValue))
    return sendJson(response, 200, {})
  }

  async function handle(request, response, url) {
    const pathname = url.pathname
    applyCors(request, response)
    if (request.method === 'OPTIONS' && (pathname === '/mcp' || pathname.startsWith('/oauth/') || pathname.startsWith('/.well-known/oauth-'))) {
      if (!validMcpOrigin(request)) return sendJson(response, 403, { error: 'origin_not_allowed' })
      response.statusCode = 204
      response.setHeader('Access-Control-Allow-Methods', pathname === '/mcp' ? 'POST, OPTIONS' : 'GET, POST, OPTIONS')
      response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, MCP-Protocol-Version, Mcp-Method, Mcp-Name')
      response.setHeader('Access-Control-Max-Age', '600')
      response.setHeader('Cache-Control', 'no-store')
      return response.end()
    }
    if (pathname === '/.well-known/oauth-authorization-server') return authorizationMetadata(request, response)
    if (pathname === '/.well-known/oauth-protected-resource' || pathname === '/.well-known/oauth-protected-resource/mcp') return protectedResourceMetadata(request, response)
    if (pathname === '/oauth/register') return registerClient(request, response)
    if (pathname === '/oauth/authorize') return authorize(request, response, url)
    if (pathname === '/oauth/token') return token(request, response)
    if (pathname === '/oauth/revoke') return revoke(request, response)
    if (pathname !== '/mcp') return false
    return handleMcp(request, response)
  }

  return { handle }
}
