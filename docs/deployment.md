# คู่มือขึ้นระบบ (deploy) เว็บจองห้องประชุม SPACEBAR

เว็บนี้เป็นไฟล์ static (Vite build) ไม่มี backend จึงขึ้นระบบบน **Firebase Hosting** โดยให้ GitHub Actions ตรวจโค้ด build ขึ้น release แล้วตรวจเว็บจริงทุกครั้งที่ push เอกสารนี้ครอบคลุมการตั้งค่าครั้งแรก ตัวแปร environment การ build คำสั่งดูแลระบบ ความปลอดภัยพื้นฐาน CI/CD และการตรวจหลังขึ้นระบบ

| รายการ | ค่า |
| --- | --- |
| เว็บที่ขึ้นระบบแล้ว | <https://debondspace.web.app> |
| รุ่นที่ขึ้นอยู่ตอนนี้ | <https://debondspace.web.app/version.json> |
| โปรเจกต์ Firebase | `debondspace` |
| repo ที่รัน CI/CD | `ballalist/hackathonss5` บน GitHub (branch หลักคือ `develop`) |

## ภาพรวม

```mermaid
flowchart LR
    PUSH["push ขึ้น develop"] --> V
    subgraph GHA["GitHub Actions"]
        V["verify<br/>ตรวจ type · unit test · build<br/>ทดสอบกับตัวจำลอง Hosting"]
        D["deploy<br/>firebase deploy --only hosting<br/>ตรวจเว็บจริง"]
        V -- "dist/ ชุดเดียวกัน" --> D
    end
    D -- "แลก token อายุสั้น (OIDC)" --> IAM["Google Cloud IAM<br/>Workload Identity Federation"]
    D -- "release ใหม่" --> FH["Firebase Hosting<br/>debondspace.web.app"]
    U["ผู้ใช้"] -- "HTTPS 443" --> FH
```

- build ครั้งเดียวในงาน `verify` แล้วส่งโฟลเดอร์ `dist/` ชุดนั้นให้งาน `deploy` ไฟล์ที่ขึ้นเว็บจริงจึงเป็นชุดเดียวกับที่ผ่านการทดสอบ
- ก่อนขึ้นเว็บจริง CI เปิดตัวจำลอง Firebase Hosting ด้วย `firebase.json` ของ repo แล้วทดสอบกับตัวจำลองนั้น header และกฎ cache จึงถูกตรวจก่อนถึงผู้ใช้
- GitHub Actions ยืนยันตัวกับ Google Cloud ด้วย token อายุสั้น (Workload Identity Federation) ไม่มี key ของ service account เก็บไว้ที่ใดเลย

| ส่วน | หน้าที่ | ไฟล์ใน repo |
| --- | --- | --- |
| ค่าตั้งของ Hosting | โฟลเดอร์ที่เสิร์ฟ header ความปลอดภัย และกฎ cache | [`firebase.json`](../firebase.json) |
| CI/CD | ตรวจโค้ด ขึ้น release ตรวจเว็บจริง | [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) |
| ข้อมูลรุ่น | เขียน `version.json` ตอน build | [`vite.config.ts`](../vite.config.ts) |
| ตรวจหลังขึ้นระบบ | ตรวจด้วยคำขอ HTTP และเดินตามการใช้งานจริงบนเบราว์เซอร์ | [`scripts/postdeploy-check.mjs`](../scripts/postdeploy-check.mjs), [`scripts/ui-smoke.mjs`](../scripts/ui-smoke.mjs) |

## สถานะ ณ วันที่ 22 ธันวาคม 2569

| ส่วน | สถานะ |
| --- | --- |
| เว็บจริง | เปิดได้ที่ <https://debondspace.web.app> รุ่นที่ขึ้นอยู่คือ `develop.3` (commit `91b1ec1`) |
| CI/CD | ขึ้นระบบด้วย CI มาแล้ว 2 รอบ (รอบที่ 2 และ 3) ผ่านทั้งสองงานทั้งสองรอบ รอบล่าสุดใช้เวลา 5 นาที 10 วินาที (`verify` 2 นาที 25 วินาที, `deploy` 2 นาที 38 วินาที) |
| ผลตรวจบนเว็บจริง | ตรวจ HTTP ผ่าน 13/13 และทดสอบหน้าจอผ่าน 86/86 ทั้งใน CI และเมื่อรันซ้ำจากเครื่องนักพัฒนากับ commit เดียวกัน ผลอยู่ที่ [`docs/postdeploy/`](postdeploy/) |
| โดเมน `devbond.space` | ย้าย nameserver มาที่ Cloudflare แล้ว แต่ยังไม่ได้ชี้โดเมนเข้าเว็บ ดูหัวข้อสุดท้าย |

## สิ่งที่ต้องมี

- บัญชี Google และโปรเจกต์ Firebase เว็บนี้ใช้เฉพาะ Hosting ซึ่งอยู่ในโควตาที่ไม่มีค่าใช้จ่าย (พื้นที่เก็บ 10 GB และรับส่งข้อมูล 10 GB ต่อเดือน ตามหน้าราคาของ Firebase เมื่อ 22 ธ.ค. 2569) แผน Spark จึงพอ โปรเจกต์นี้อยู่ในแผน Blaze ซึ่งคิดเงินเมื่อใช้เกินโควตา
- repo นี้บน GitHub เพื่อใช้ GitHub Actions
- Node.js 18 ขึ้นไปสำหรับ build และทดสอบในเครื่อง ส่วน Firebase CLI รุ่นที่ CI ใช้ (16.0.1) ต้องใช้ Node.js 22 ขึ้นไป

## ตั้งค่าครั้งแรก

ทำครั้งเดียวต่อโปรเจกต์ ค่าที่ยกมาคือค่าที่ใช้อยู่จริงในโปรเจกต์นี้

### ขั้นที่ 1 โปรเจกต์ Firebase และ Hosting

1. สร้างโปรเจกต์ใน [Firebase console](https://console.firebase.google.com/) (โปรเจกต์นี้ชื่อ `debondspace`)
2. เปิดเมนู Hosting กด Get started แล้วกดต่อจนจบ เพื่อให้ Firebase สร้างเว็บไซต์เริ่มต้น `debondspace.web.app` ขั้นติดตั้ง CLI และ `firebase init` ในหน้านั้นข้ามได้ เพราะ `firebase.json` อยู่ใน repo แล้ว

### ขั้นที่ 2 ให้ GitHub Actions ขึ้นเว็บได้โดยไม่ใช้ key

ตั้งใน [Google Cloud console](https://console.cloud.google.com/) ของโปรเจกต์เดียวกัน

| สิ่งที่สร้าง | ค่า | ใช้ทำอะไร |
| --- | --- | --- |
| Service account | `github-deploy@debondspace.iam.gserviceaccount.com` | ตัวตนที่ CI ใช้ขึ้นเว็บ |
| บทบาทของ service account ในโปรเจกต์ | Firebase Hosting Admin (`roles/firebasehosting.admin`) และ API Keys Viewer (`roles/serviceusage.apiKeysViewer`) | ขึ้น release ของ Hosting ได้อย่างเดียว บทบาทที่สองเป็นข้อกำหนดของ Firebase CLI |
| Workload Identity Pool | `github` | ที่รับ token จากผู้ออกภายนอก |
| Provider แบบ OIDC ใน pool | `hackathonss5` · issuer `https://token.actions.githubusercontent.com` · เงื่อนไข `assertion.repository == 'ballalist/hackathonss5'` | รับเฉพาะ token ที่ GitHub ออกให้ workflow ของ repo นี้ |
| สิทธิ์ทำงานในนาม service account | ผู้ที่มี `attribute.repository` เป็น `ballalist/hackathonss5` ได้บทบาท Workload Identity User บน `github-deploy` | ให้ workflow ของ repo นี้ใช้สิทธิ์ของ service account ได้ |
| API ที่เปิดเพิ่ม | IAM Service Account Credentials API และ Security Token Service API | ใช้แลก token |

ขั้นตอนในหน้า console

1. IAM & Admin > Service Accounts สร้าง service account ชื่อ `github-deploy` แล้วให้สองบทบาทตามตาราง
2. IAM & Admin > Workload Identity Federation สร้าง pool ชื่อ `github` แล้วเพิ่ม provider ชนิด OpenID Connect (OIDC) ชื่อ `hackathonss5` ใส่ issuer ตามตาราง ตั้ง attribute mapping เป็น `google.subject = assertion.sub` และ `attribute.repository = assertion.repository` แล้วใส่เงื่อนไขตามตาราง
3. ในหน้าของ pool กด Grant access เลือก service account `github-deploy` และกำหนดผู้ใช้สิทธิ์ด้วย attribute `repository` ที่มีค่า `ballalist/hackathonss5`
4. APIs & Services > Library เปิดสอง API ตามตาราง

โปรเจกต์นี้ตั้งผ่านหน้า console ตามขั้นข้างบน ถ้าจะตั้งด้วยคำสั่ง ชุดด้านล่างให้ผลเท่ากันตามคู่มือของ `google-github-actions/auth` (ยังไม่ได้รันชุดนี้กับโปรเจกต์นี้)

```bash
PROJECT_ID=debondspace
PROJECT_NUMBER=663315098309        # ดูได้ที่ Project settings
REPO=ballalist/hackathonss5
SA="github-deploy@${PROJECT_ID}.iam.gserviceaccount.com"

gcloud services enable iamcredentials.googleapis.com sts.googleapis.com \
  firebasehosting.googleapis.com --project "$PROJECT_ID"

gcloud iam service-accounts create github-deploy --project "$PROJECT_ID"

for ROLE in roles/firebasehosting.admin roles/serviceusage.apiKeysViewer; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member "serviceAccount:${SA}" --role "$ROLE"
done

gcloud iam workload-identity-pools create github \
  --project "$PROJECT_ID" --location global

gcloud iam workload-identity-pools providers create-oidc hackathonss5 \
  --project "$PROJECT_ID" --location global --workload-identity-pool github \
  --issuer-uri "https://token.actions.githubusercontent.com" \
  --attribute-mapping "google.subject=assertion.sub,attribute.repository=assertion.repository" \
  --attribute-condition "assertion.repository == '${REPO}'"

gcloud iam service-accounts add-iam-policy-binding "$SA" \
  --project "$PROJECT_ID" --role roles/iam.workloadIdentityUser \
  --member "principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github/attribute.repository/${REPO}"
```

### ขั้นที่ 3 ตัวแปรของ repo ใน GitHub

ตั้งที่ Settings > Secrets and variables > Actions > Variables ทั้งหมดเป็นชื่อเรียก ไม่ใช่ความลับ จึงตั้งเป็น Variables ไม่ต้องตั้ง Secrets เลย

| ตัวแปร | ค่าในโปรเจกต์นี้ |
| --- | --- |
| `FIREBASE_PROJECT_ID` | `debondspace` |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | `projects/663315098309/locations/global/workloadIdentityPools/github/providers/hackathonss5` |
| `GCP_SERVICE_ACCOUNT` | `github-deploy@debondspace.iam.gserviceaccount.com` |
| `SITE_URL` (ไม่บังคับ) | ยังไม่ได้ตั้ง ใช้เมื่อเว็บมีโดเมนของตัวเอง |

### ขั้นที่ 4 ขึ้นเว็บ

push ขึ้น branch `develop` แล้วดูผลที่แท็บ Actions ของ repo เมื่องาน `deploy` ผ่าน เว็บจริงเป็นรุ่นของ commit นั้น

## ตัวแปร environment

| ตัวแปร | ตั้งที่ไหน | ความหมาย | เป็นความลับ |
| --- | --- | --- | --- |
| `APP_VERSION`, `APP_COMMIT`, `APP_BUILT_AT` | ตอน build (CI ตั้งให้จาก branch เลขรอบ และ commit) | ข้อมูลรุ่นที่เขียนลง `version.json` ของเว็บ | ไม่ |
| `FIREBASE_PROJECT_ID` | ตัวแปรของ repo ใน GitHub | โปรเจกต์ Firebase ปลายทาง ถ้ายังไม่ตั้ง งาน `deploy` จะถูกข้าม | ไม่ |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | ตัวแปรของ repo ใน GitHub | ชื่อเต็มของ provider ที่รับ token จาก GitHub | ไม่ |
| `GCP_SERVICE_ACCOUNT` | ตัวแปรของ repo ใน GitHub | service account ที่ CI ใช้สิทธิ์ | ไม่ |
| `SITE_URL` | ตัวแปรของ repo ใน GitHub (ไม่บังคับ) | ที่อยู่ที่ CI ใช้ตรวจหลังขึ้นระบบ ไม่ตั้งจะตรวจ `https://<FIREBASE_PROJECT_ID>.web.app` | ไม่ |
| `TARGET_URL`, `EXPECT_COMMIT`, `BROWSER_PATH` | shell ของผู้รันชุดทดสอบ | เป้าหมายและตัวเลือกของชุดทดสอบ (ใส่เป็นตัวเลือกของคำสั่งแทนได้) | ไม่ |

ไฟล์ตัวอย่างอยู่ที่ [`.env.example`](../.env.example) ไฟล์ `.env` จริงถูก git เมินด้วย `.gitignore` ตัวเว็บไม่มีตัวแปรตอนรัน เพราะเป็นไฟล์ static ที่ไม่เรียก backend และไม่มีค่าลับ

## Build และลองในเครื่อง

```bash
npm ci
npm run build        # ตรวจ type แล้ว build ลง dist/
npm run preview      # เปิด dist/ ที่ http://localhost:4173 (ไม่มี header ของ Hosting)
```

ลองภายใต้ค่าตั้งของ Hosting จริง (header และกฎ cache จาก `firebase.json`) ด้วยตัวจำลอง ซึ่งใช้โปรเจกต์ตัวอย่างที่ชื่อขึ้นต้นด้วย `demo-` จึงไม่ต้องเข้าสู่ระบบ

```bash
npx firebase-tools@16.0.1 emulators:start --only hosting --project demo-ss4-bond
# เปิด http://127.0.0.1:5000
```

ข้อควรรู้: บน Windows ตัวจำลองไม่ใส่ header ตาม `firebase.json` (พบกับ `firebase-tools` 13.35.1 สาเหตุคือการแปลง `/` ในเส้นทางเป็น `\` ก่อนเทียบกับกฎ) ผลบน Linux ของ CI และบนเว็บจริงถูกต้อง

## คำสั่งดูแลระบบ

Firebase Hosting เสิร์ฟไฟล์ให้ตลอด จึงไม่มี process ของเราเองให้ start หรือ restart สิ่งที่เทียบได้คือการขึ้นรุ่น ย้อนรุ่น ปิด และเปิดเว็บ

| ต้องการ | วิธี | ลองแล้วหรือยัง |
| --- | --- | --- |
| ขึ้นรุ่นใหม่ | push ขึ้น `develop` | ลองแล้ว |
| ดูว่ารุ่นไหนขึ้นอยู่ | เปิด <https://debondspace.web.app/version.json> หรือดูหัวข้อ Current release ในหน้า Hosting ของ Firebase console ซึ่งแสดง branch เลขรอบ และ commit เช่น `develop.3 commit 91b1ec1` | ลองแล้ว |
| ขึ้นรุ่นปัจจุบันซ้ำ | แท็บ Actions > CI/CD > Run workflow เลือก `develop` | ยังไม่ได้ลอง |
| ย้อนรุ่น | Firebase console > Hosting > หัวข้อ Previous releases ชี้ที่ release ที่ต้องการ เปิดเมนู ⋮ ท้ายแถว แล้วเลือก Roll back (ตามคู่มือของ Firebase) | ยังไม่ได้ลอง |
| ย้อนรุ่นผ่าน CI | แท็บ Actions เปิดรอบของ commit ที่ต้องการ แล้วกด Re-run all jobs | ยังไม่ได้ลอง |
| ปิดเว็บ | `npx firebase-tools@16.0.1 hosting:disable --project debondspace` (ที่อยู่ของเว็บจะตอบ Site Not Found) | ยังไม่ได้ลอง |
| เปิดเว็บหลังปิด | ขึ้นรุ่นอีกครั้งด้วยวิธีใดก็ได้ในตารางนี้ | ยังไม่ได้ลอง |
| ขึ้นรุ่นจากเครื่องตัวเองเมื่อ CI ใช้ไม่ได้ | `npx firebase-tools@16.0.1 login` แล้ว `npm run build` และ `npx firebase-tools@16.0.1 deploy --only hosting --project debondspace` | ยังไม่ได้ลอง |

release เก่ายังอยู่ให้ย้อนกลับได้ จำนวน release ที่เก็บไว้ตั้งได้ที่ Release storage settings ในหน้า Hosting

## Port และ firewall

ไม่มีเครื่อง server ของเราเอง จึงไม่มี port ที่ต้องเปิดหรือปิดเอง

| เส้นทาง | Port | ใช้ทำอะไร | สถานะ |
| --- | --- | --- | --- |
| ผู้ใช้ → Firebase Hosting | 443 (HTTPS) | เปิดเว็บ | เปิด Firebase ดูแลใบรับรองให้ |
| ผู้ใช้ → Firebase Hosting | 80 (HTTP) | ตอบ 301 ส่งต่อไป HTTPS อย่างเดียว | เปิด ตรวจแล้วว่าตอบ 301 |
| SSH ฐานข้อมูล หรือหน้าจัดการ | ไม่มี | ไม่มีบริการเหล่านี้ในระบบ | ไม่มี |
| GitHub Actions → Google | 443 ขาออก | แลก token และอัปโหลด release | ใช้เฉพาะตอน CI ทำงาน |

## ความปลอดภัยพื้นฐาน

- **ไม่มีความลับใน repo และใน GitHub** CI ไม่ใช้ key หรือ token ที่เก็บไว้ล่วงหน้า แต่ละรอบ GitHub ออก token อายุสั้นให้ workflow นำไปแลกสิทธิ์กับ Google Cloud ตัวแปรของ repo เป็นชื่อเรียกที่เปิดเผยได้
- **สิทธิ์น้อยที่สุด** service account ของ CI ขึ้น release ของ Hosting ได้อย่างเดียว และมีเพียง workflow ของ repo `ballalist/hackathonss5` ที่ใช้สิทธิ์นั้นได้ ฝั่ง GitHub workflow อ่าน repo ได้อย่างเดียว งาน `deploy` ขอเพิ่มเฉพาะสิทธิ์ออก token ยืนยันตัว (`id-token: write`)
- **HTTPS** Firebase ออกและต่ออายุใบรับรองให้ คำขอ `http://` ถูกส่งต่อไป `https://` ด้วย 301 และเว็บส่ง header HSTS
- **header ความปลอดภัย** Content-Security-Policy จำกัดให้โหลดเฉพาะไฟล์ของเว็บเองกับฟอนต์จาก Google Fonts พร้อม `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` และ `Permissions-Policy` (กำหนดใน [`firebase.json`](../firebase.json) และตรวจซ้ำทุกครั้งที่ขึ้นระบบ)
- **ขึ้นเฉพาะไฟล์เว็บ** สิ่งที่อัปโหลดมีเพียงโฟลเดอร์ `dist/` ตรวจแล้วว่า `firebase.json`, `.env` และ `package.json` ตอบ 404 บนเว็บจริง
- **ค่าใช้จ่าย** โปรเจกต์อยู่ในแผน Blaze การแจ้งเตือนงบประมาณ (budget alert) ช่วยให้รู้เมื่อมีค่าใช้จ่าย แต่ไม่ได้หยุดการคิดเงินให้

ข้อจำกัดที่ยังอยู่ตามขอบเขตของต้นแบบ Season 4: เว็บไม่มีการเข้าสู่ระบบ หน้าพนักงานจึงเปิดได้ทุกคน และข้อมูลการจองเก็บในเบราว์เซอร์ของแต่ละคน ไม่มีข้อมูลจริงของลูกค้าอยู่บนระบบ

## CI/CD

workflow [`ci-cd.yml`](../.github/workflows/ci-cd.yml) ทำงานเมื่อ push ขึ้น `develop` หรือ `main` เมื่อเปิด pull request และสั่งเองได้จากหน้า Actions commit ที่แก้เฉพาะเอกสาร (โฟลเดอร์ `docs/` และไฟล์ `.md`) ไม่เริ่ม workflow จึงไม่ขึ้นรุ่นใหม่

| งาน | ทำเมื่อ | ทำอะไร |
| --- | --- | --- |
| `verify` ตรวจโค้ด ทดสอบ และ build | ทุกครั้ง | `npm ci` ตรวจ type รัน unit test แล้ว build พร้อมข้อมูลรุ่นของ commit จากนั้นเปิดตัวจำลอง Firebase Hosting ตรวจด้วยคำขอ HTTP และทดสอบหน้าจอบน Chrome ที่ขนาด desktop และมือถือ เก็บรายงานเป็น artifact `ui-test-results` และเก็บ `dist/` เป็น artifact `site` |
| `deploy` ขึ้น Firebase Hosting และตรวจเว็บจริง | เฉพาะ branch หลักของ repo ไม่ใช่ pull request ตั้ง `FIREBASE_PROJECT_ID` แล้ว และงานแรกผ่าน | รับ artifact `site` (ไม่ build ซ้ำ) ยืนยันตัวกับ Google Cloud ขึ้น release ด้วย `firebase deploy --only hosting` รอจน `version.json` ของเว็บจริงรายงาน commit นี้ แล้วตรวจ HTTP และทดสอบหน้าจอบนเว็บจริง แสดงผลในหน้าสรุปของรอบ และเก็บผลเป็น artifact `postdeploy-results` 30 วัน |

ถ้าขั้นใดในงาน `verify` ไม่ผ่าน งาน `deploy` จะไม่ทำงาน เว็บจริงจึงคงรุ่นเดิมไว้

## ตรวจหลังขึ้นระบบ

CI รันสองคำสั่งนี้กับเว็บจริงทุกครั้งที่ขึ้นรุ่น และรันเองได้จากเครื่องที่ clone repo นี้และมี Node.js 18 ขึ้นไปกับ Chrome หรือ Edge

```bash
npm ci
npm run check:deploy -- --url https://debondspace.web.app --report docs/postdeploy/http-check-results.md
npm run test:ui:deployed -- --url https://debondspace.web.app
```

| คำสั่ง | ตรวจอะไร | ผลอยู่ที่ |
| --- | --- | --- |
| `check:deploy` | 13 รายการ: หน้าแรกและไฟล์ประกอบโหลดได้ รุ่นที่ขึ้นอยู่ ข้อมูลรุ่นไม่ถูกเก็บ cache เส้นทางที่ไม่มีตอบ 404 การส่งต่อไป HTTPS และ header ของคำตอบ 7 รายการ (เช่น HSTS และ CSP) | [`docs/postdeploy/http-check-results.md`](postdeploy/http-check-results.md) |
| `test:ui:deployed` | 43 รายการต่อขนาดจอ (desktop และมือถือ): ค้นหาและจองห้อง ข้อความแจ้งเมื่อกรอกผิดกติกา การจองซ้อน รายการจองของลูกค้า หน้าพนักงาน หน้ากติกา หน้าไม่ล้นจอ การเข้าถึง (axe-core) และไม่มี error ใน console | [`docs/postdeploy/ui-test-results.md`](postdeploy/ui-test-results.md) และ [`docs/postdeploy/screenshots/`](postdeploy/screenshots) |

ผลในโฟลเดอร์ `docs/postdeploy/` เป็นผลที่รันจากเครื่องนักพัฒนากับเว็บจริง หัวรายงานบอกวันเวลา ที่อยู่ที่ตรวจ และ commit ที่ขึ้นอยู่ตอนตรวจ ส่วนผลของแต่ละรอบ CI ดูได้จากหน้าสรุปของรอบนั้นและ artifact `postdeploy-results`

ชุดทดสอบหน้าจอเป็นชุดเดียวกับที่ใช้ตรวจต้นแบบ Season 4 ([ผลกับไฟล์ที่ build ในเครื่อง](ui-test-results.md)) ข้อมูลของเว็บเก็บในเบราว์เซอร์ที่ใช้ทดสอบเท่านั้น การทดสอบเว็บจริงจึงไม่ทิ้งรายการจองไว้ให้ผู้ใช้อื่นเห็น

## แก้ปัญหาเบื้องต้น

| อาการ | สาเหตุที่เป็นไปได้ | วิธีตรวจ |
| --- | --- | --- |
| เปิดเว็บแล้วได้หน้า Site Not Found | ยังไม่มี release หรือเว็บถูกปิดด้วย `hosting:disable` (พบจริงก่อนขึ้น release แรก) | ดูรายการ release ในหน้า Hosting ของ Firebase console แล้วขึ้นรุ่นใหม่ |
| งาน `deploy` ถูกข้าม | ยังไม่ได้ตั้ง `FIREBASE_PROJECT_ID` หรือรอบนั้นไม่ได้มาจาก branch หลักของ repo | ดูตัวแปรของ repo และ branch ของรอบนั้น |
| ขั้นยืนยันตัวกับ Google Cloud ไม่ผ่าน | ค่า `GCP_WORKLOAD_IDENTITY_PROVIDER` ไม่ตรง ชื่อ repo ไม่ตรงกับเงื่อนไขของ provider (เช่น หลังย้ายหรือเปลี่ยนชื่อ repo) หรือเพิ่งแก้สิทธิ์ ซึ่งอาจใช้เวลาถึง 5 นาทีกว่าจะมีผล | เทียบค่ากับขั้นที่ 2 และ 3 แล้วกด Re-run jobs |
| ขั้น `firebase deploy` แจ้งว่าไม่มีสิทธิ์ | service account ขาดบทบาท หรือ API ยังไม่เปิด | ดูบทบาทของ `github-deploy` ที่หน้า IAM และสถานะ API ตามขั้นที่ 2 |
| ขั้นตรวจหลังขึ้นระบบรอแล้วแจ้งว่าเว็บยังเป็น commit เก่า | release ใหม่ไม่ได้ขึ้น หรือ `SITE_URL` ชี้ไปที่อยู่อื่นที่ไม่ใช่เว็บนี้ | ดู log ของขั้น `firebase deploy` และค่า `SITE_URL` |
| ชุดทดสอบหน้าจอแจ้ง error เรื่อง Content Security Policy | มี script ถูกแทรกเพิ่มระหว่างทาง หรือเว็บเริ่มโหลดไฟล์จากแหล่งใหม่ | เพิ่มแหล่งที่อนุญาตใน `firebase.json` แล้วให้ CI ตรวจกับตัวจำลองก่อน |

## โดเมน devbond.space และ Cloudflare

ยังไม่เสร็จ สถานะเมื่อ 22 ธันวาคม 2569

- โดเมนจดไว้ที่ GoDaddy และเปลี่ยน nameserver เป็นของ Cloudflare แล้ว (ทะเบียนของโดเมนแสดงชื่อ nameserver ของ Cloudflare ตั้งแต่ 22 ธ.ค. 2569)
- ใน Cloudflare ยังไม่มี DNS record ของ `devbond.space` โดเมนจึงยังเปิดเว็บไม่ได้
- ขั้นถัดไปคือให้ `devbond.space` เปิดเว็บนี้โดยมี Cloudflare อยู่ด้านหน้า เมื่อใช้ได้แล้วให้ตั้งตัวแปร `SITE_URL` เป็น `https://devbond.space` เพื่อให้ CI ตรวจหลังขึ้นระบบที่โดเมนนั้น

## อ้างอิง

- [Deploy to Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart) และ [Configure Hosting behavior](https://firebase.google.com/docs/hosting/full-config)
- [Manage live & preview channels, releases, and versions](https://firebase.google.com/docs/hosting/manage-hosting-resources) (การย้อนรุ่นและจำนวน release ที่เก็บ)
- [Firebase pricing](https://firebase.google.com/pricing)
- [google-github-actions/auth](https://github.com/google-github-actions/auth) (Workload Identity Federation สำหรับ GitHub Actions)
