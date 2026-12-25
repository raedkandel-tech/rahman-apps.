# روابط التطبيقات (Cloudflare ← GitHub: rahman-apps.)

| التطبيق | مشروع Cloudflare | الرابط | Root directory |
|---|---|---|---|
| أكاديمية الرحمن | rahman-academy | https://rahman-academy.raed-kandel.workers.dev | /academy |
| رفيق الحفظ | rahman-apps | https://rahman-apps.raed-kandel.workers.dev | /rafiq |
| طلاقة | rahman-talaqa | https://rahman-talaqa.raed-kandel.workers.dev | /talaqa |
| حساباتي | rahman-hisabati | https://rahman-hisabati.raed-kandel.workers.dev | /hisabati |
| موقع الأكاديمية (عام) | rahman-site | https://rahman-site.raed-kandel.workers.dev | /site |
| متجري | rahman-matjari | https://rahman-matjari.raed-kandel.workers.dev | /matjari |

- إعدادات كل مشروع: Build command `npm run build`، Deploy command `npx wrangler deploy`.
- كل دفعة (push) إلى الفرع main تُحدّث المواقع تلقائياً.
- المزامنة (الأكاديمية، متجري، حساباتي) عبر worker/index.js (Durable Objects)، وتُنقل بيانات كل رمز مزامنة مرة واحدة من موقع Netlify القديم عند أول استعمال.
- روابط Netlify القديمة باقية على النسخة القديمة.
