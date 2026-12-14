# inoor-hadith-mcp

سرور **Model Context Protocol (MCP)** برای پایگاه **جامع الاحادیث نور** ([hadith.inoor.ir](https://hadith.inoor.ir/fa/home)) — دسترسی مستقیم دستیارهای هوش مصنوعی (Antigravity، Claude Desktop، Cursor و...) به بیش از **۳۹۳ هزار حدیث شیعی**، **۱۹۹ کتاب حدیثی**، **۱۷۸ کتاب ترجمه**، **۳۳ کتاب شرح** و **تحلیل سندی و رجالی**.

## امکانات (Tools)

| نام ابزار | توضیح |
|---|---|
| `search_hadith` | جستجوی پیشرفته در متن عربی، ترجمه فارسی یا شرح احادیث با فیلتر کتاب (نام یا شناسه)، معصوم/گوینده، قرن، و ریشه‌یابی |
| `get_hadith` | دریافت جزئیات کامل حدیث (متن، سند، آیات قرآن، آدرس کتاب/جلد/صفحه، هم‌گروه‌ها، ترجمه، شرح و رجال) |
| `get_hadith_translations` | دریافت تمام ترجمه‌های فارسی یک حدیث |
| `get_hadith_explanations` | دریافت شروح حدیث (مثل مرآة العقول و...) |
| `get_hadith_rijal` | دریافت سلسله سند و بررسی رجالی راویان (وثاقت، مذهب و...) |
| `get_related_hadiths` | دریافت احادیث مشابه متنی (با درصد تشابه) یا مرتبط موضوعی |
| `get_hadith_in_books` | جستجوی استناد و نقل حدیث در کتب کتابخانه نور (Noorlib) |
| `list_sources` | فهرست و جستجوی ۱۹۹ کتاب منبع حدیثی (با امکان دریافت اطلاعات ناشر و ویکی‌نور) |
| `browse_book_toc` | مرور فهرست ابواب هر کتاب و دریافت احادیث هر باب |
| `autocomplete_hadith` | پیشنهاد خودکار عبارات حدیثی هنگام جستجو |
| `get_daily_hadith_and_stats` | دریافت حدیث روز و آمار کلی پایگاه جامع الاحادیث |

### منابع (Resources)
- `inoor://reference/speakers` — فهرست شناسه‌های معصومان، نقش‌ها و قرن‌ها
- `inoor://reference/statistics` — آمار زنده پایگاه جامع الاحادیث
- `inoor://reference/sources` — فهرست کامل ۱۹۹ کتاب منبع

### پرامپت‌ها (Prompts)
- `hadith_research` — پژوهش موضوعی حدیثی با ساختار مستند
- `verify_hadith` — بررسی اصالت، منابع و سند یک حدیث

---

## نصب و ساخت (Build)

```bash
npm install
npm run build
```

برای اجرای تست‌ها (واحد + تست زنده API + تست پروتکل stdio):

```bash
npm test
```

## پیکربندی در کلاینت‌های MCP

### اجرای سریع مستقیم از GitHub (بدون کلون و بیلد دستی)

```json
{
  "mcpServers": {
    "inoor-hadith": {
      "command": "npx",
      "args": ["-y", "github:mhmdhossein315/inoor-hadith-mcp"]
    }
  }
}
```

### اجرای مستقیم روی Node.js به صورت Streamable HTTP (برای Codex، ChatGPT و سرور/VPS)

```bash
npm install
npm run build
npm run start:http
```

اندپوینت به‌صورت پیش‌فرض روی `http://0.0.0.0:3000/mcp` (و وضعیت سلامت روی `/health`) بالا می‌آید (قابل تنظیم با `PORT` و `HOST`).

#### اتصال در Codex (`~/.codex/config.toml`)

```toml
[mcp_servers.inoor-hadith]
url = "http://127.0.0.1:3000/mcp"
```

#### اتصال در ChatGPT (Developer Mode / Custom MCP) یا Antigravity

آدرس اندپوینت HTTPS سرور خود (مثلاً روی VPS، Docker، لیارا یا تانل لوکال) را به صورت `https://your-domain.com/mcp` وارد کنید.

> **نکته درباره Cloudflare Workers (`npm run deploy:cf`):**
> فایل‌های `src/worker.ts` و `cloudflare.config.ts` برای استقرار روی Cloudflare Workers در ریپو آماده شده‌اند (`https://inoor-hadith-mcp.cjz7qte2ubqs.workers.dev/mcp`)؛ اما در تست زنده مشخص شد سرور `hadith.inoor.ir` به درخواست‌های خروجی از لبه Cloudflare خطای `HTTP 522` می‌دهد. بنابراین برای استفاده عملیاتی، اجرای نسخه Node HTTP (`npm run start:http`) روی سرور/VPS (ترجیحاً با IP ایران) یا اجرای لوکال `stdio`/`http` توصیه می‌شود.

### اجرای لوکال در Antigravity (`~/.gemini/config/mcp_config.json`)

```json
{
  "mcpServers": {
    "inoor-hadith": {
      "command": "node",
      "args": ["D:\\Projects\\inoor-hadith-mcp\\dist\\index.js"]
    }
  }
}
```

### Claude Desktop / Cursor

```json
{
  "mcpServers": {
    "inoor-hadith": {
      "command": "node",
      "args": ["D:/Projects/inoor-hadith-mcp/dist/index.js"]
    }
  }
}
```
