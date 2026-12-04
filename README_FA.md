# BACKROOMS: LOST SIGNAL — بسته GitHub / Google AI Studio

این نسخه از نمونه نمایش مدل به **اولین نمونه قابل‌بازی Level 0** ارتقا داده شده است. فایل‌های اصلی GLB دست‌نخورده‌اند و هیچ تصویر پیش‌نمایشی به‌جای محیط سه‌بعدی استفاده نمی‌شود.

## دارایی‌های بررسی‌شده

- `public/assets/models/Backrooms_Level0_Environment.glb` — موجود، GLB 2.0، حدود 3.4 MB
- `public/assets/models/Poolrooms_Environment.glb` — موجود، GLB 2.0، حدود 2.0 MB
- `public/assets/textures/` — هر چهار PNG موجود
- `public/assets/previews/` — هر دو پیش‌نمایش موجود

هر دو مدل خودشان متریال و تکسچرهای تعبیه‌شده دارند. فایل‌های PNG مستقل نیز عیناً در پروژه نگه داشته شده‌اند.

## امکانات پیاده‌سازی‌شده در این مرحله

- بارگذاری مدل واقعی Level 0 با `GLTFLoader`
- دوربین اول‌شخص و حرکت WASD
- چرخش دوربین با ماوس؛ در صورت محدودیت Pointer Lock، چرخش با کشیدن ماوس نیز پشتیبانی می‌شود
- جوی‌استیک لمسی، نگاه لمسی، دکمه دویدن، چراغ‌قوه و تعامل لمسی
- برخورد کپسولی با Octree ساخته‌شده از هندسه واقعی GLB
- نورهای نقطه‌ای سقفی، سوسوزدن محدود، مه و نورافکن چراغ‌قوه
- مصرف باتری چراغ‌قوه
- صدای محیط و قدم‌ها به‌شکل تولیدشده با Web Audio پس از اولین تعامل کاربر
- نشانگر خروج و تعامل برای پایان نمونه Level 0
- منوی مکث با Escape / دکمه Pause
- نمایش مدل Poolrooms در حالت بازبینی؛ هنوز مرحله قابل‌بازی نیست

## مواردی که هنوز پیاده‌سازی نشده‌اند

- دشمن و AI شنیدن/تعقیب/گشت‌زنی
- اهداف چندمرحله‌ای و آیتم‌های باتری
- Poolrooms قابل‌بازی و سیستم آب
- بک‌اند Node.js، WebSocket، اتاق و کد دعوت، همگام‌سازی و بازی چهارنفره
- تست عملکرد واقعی روی چند مدل گوشی Android و تست مرورگرهای مختلف

این موارد عمداً به‌عنوان قابلیت آماده معرفی نشده‌اند. این نسخه **تک‌نفره** است و هیچ شخصیت یا چندنفره ساختگی ندارد.

## اجرای پروژه

در محیطی که Node.js و npm دارد:

```bash
npm install
npm run dev
```

برای ساخت نسخه Production:

```bash
npm run build
```

به‌دلیل نبود دسترسی شبکه به npm registry در محیط آماده‌سازی این بسته، نصب وابستگی‌ها و اجرای build در اینجا کامل نشد؛ بنابراین موفقیت کامپایل یا اجرای مرورگر تأیید نشده است. بعد از Import، Google AI Studio باید وابستگی‌ها را نصب و پروژه را اجرا کند.

## واردکردن به GitHub از گوشی Android

1. ZIP را در گوشی Extract کن.
2. در GitHub یک مخزن خالی بساز.
3. محتویات پوشه `Backrooms_AI_Studio_GitHub_Project` را (نه خود پوشه به‌عنوان یک ZIP و نه فقط فایل ZIP) با حفظ ساختار `src/` و `public/assets/` به مخزن اضافه کن.
4. در Google AI Studio Build برو به `+ / Add files` و `Import from GitHub` را انتخاب کن.
5. بعد از Import از دستور زیر استفاده کن.

## دستور پیشنهادی برای Agent در Google AI Studio

```text
Inspect the imported BACKROOMS: LOST SIGNAL project. Preserve the supplied GLB files and all asset paths. Install dependencies and run the project first. Fix every TypeScript, compilation, and runtime issue before adding new features. Test the Level 0 first-person controller, GLB-derived Octree collision, desktop mouse/keyboard controls, Android touch controls, flashlight battery, pause menu, synthesized ambient/footstep audio, and exit interaction. Report exact test results and changed files. Do not claim the monster AI, Poolrooms gameplay, or multiplayer is implemented; those belong to later milestones. Do not replace the real environments with screenshots or primitive map substitutes.
```

## مسیر فایل‌های مهم

- `src/App.tsx` — انتخاب محیط و صفحه اصلی
- `src/GameViewport.tsx` — بارگذاری GLB، کنترل اول‌شخص، برخورد، نور، صدا، HUD و خروج
- `src/style.css` — رابط و کنترل‌های دسکتاپ/موبایل
- `public/assets/models/` — مدل‌های سه‌بعدی اصلی
- `public/assets/textures/` — تکسچرهای همراه
- `public/assets/previews/` — تصاویر راهنمای نقشه
