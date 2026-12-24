# คู่มือขึ้นระบบ (deploy) เว็บจองห้องประชุม SPACEBAR

เว็บนี้เป็นไฟล์ static (Vite build) อยู่บน **Firebase Hosting** รายการจองอยู่ใน **Cloud Firestore** ของโปรเจกต์เดียวกัน และเปิดให้ใช้ที่โดเมน **devbond.space** โดยมี **Cloudflare** อยู่ด้านหน้า GitHub Actions ตรวจโค้ด build ขึ้น release แล้วตรวจเว็บจริงทุกครั้งที่ push เอกสารนี้ครอบคลุมการตั้งค่าครั้งแรก ตัวแปร environment การ build คำสั่งดูแลระบบ ความปลอดภัยพื้นฐาน CI/CD และการตรวจหลังขึ้นระบบ ส่วนโครงข้อมูล กติกาความปลอดภัย และการตั้งค่าของฐานข้อมูลอยู่ใน [database.md](database.md)

| รายการ | ค่า |
| --- | --- |
| เว็บที่ขึ้นระบบแล้ว | <https://devbond.space> |
| รุ่นที่ขึ้นอยู่ตอนนี้ | <https://devbond.space/version.json> |
| ต้นทางบน Firebase Hosting | <https://debondspace.web.app> (ที่อยู่ที่ Firebase ให้มา Cloudflare ไปขอไฟล์จากที่นี่) |
| โปรเจกต์ Firebase | `debondspace` |
| ฐานข้อมูล | Cloud Firestore `(default)` ในโปรเจกต์เดียวกัน เบราว์เซอร์ของผู้ใช้ต่อโดยตรง |
| Cloudflare | โดเมน `devbond.space` แผน Free และ Worker ชื่อ `devbond-space` |
| repo ที่รัน CI/CD | `ballalist/hackathonss5` บน GitHub (branch หลักคือ `develop`) |

## ภาพรวม

```mermaid
flowchart LR
    PUSH["push ขึ้น develop"] --> T
    PUSH --> V
    subgraph GHA["GitHub Actions"]
        T["database<br/>ทดสอบ firestore.rules<br/>กับตัวจำลอง Firestore"]
        V["verify<br/>ตรวจ type · unit test · build<br/>ทดสอบกับตัวจำลอง Firebase"]
        D["deploy<br/>ตรวจรุ่นของกติกาในฐานข้อมูลจริง<br/>firebase deploy --only hosting<br/>ตรวจเว็บจริงที่ devbond.space"]
        T -- "ผ่าน" --> D
        V -- "dist/ ชุดเดียวกัน" --> D
    end
    D -- "แลก token อายุสั้น (OIDC)" --> IAM["Google Cloud IAM<br/>Workload Identity Federation"]
    D -- "release ใหม่" --> FH["Firebase Hosting<br/>debondspace.web.app"]
    U["ผู้ใช้"] -- "HTTPS 443" --> CF["Cloudflare<br/>DNS · ใบรับรอง · Worker devbond-space"]
    CF -- "ขอ path เดียวกัน (HTTPS)" --> FH
    U -- "รายการจอง (HTTPS 443)" --> DB[("Cloud Firestore<br/>ตรวจสิทธิ์ด้วย firestore.rules")]
```

- build ครั้งเดียวในงาน `verify` แล้วส่งโฟลเดอร์ `dist/` ชุดนั้นให้งาน `deploy` ไฟล์ที่ขึ้นเว็บจริงจึงเป็นชุดเดียวกับที่ผ่านการทดสอบ
- ก่อนขึ้นเว็บจริง CI เปิดตัวจำลองของ Firebase (Hosting, Authentication และ Firestore) ด้วย `firebase.json` กับ `firestore.rules` ของ repo แล้วทดสอบกับตัวจำลองนั้น header กฎ cache และกติกาของฐานข้อมูลจึงถูกตรวจก่อนถึงผู้ใช้
- รายการจองไม่ผ่าน Cloudflare และ Firebase Hosting เบราว์เซอร์ของผู้ใช้คุยกับ Cloud Firestore โดยตรงผ่าน HTTPS ด่านที่ปกป้องข้อมูลคือ `firestore.rules` ซึ่ง publish แยกจากเว็บ CI จึงถามฐานข้อมูลจริงก่อนทุกครั้งว่าใช้กติการุ่นเดียวกับ repo แล้ว
- GitHub Actions ยืนยันตัวกับ Google Cloud ด้วย token อายุสั้น (Workload Identity Federation) ไม่มี key ของ service account เก็บไว้ที่ใดเลย
- คำขอของผู้ใช้เข้ามาที่ Cloudflare ก่อน Worker `devbond-space` ไปขอ path เดียวกันจาก Firebase Hosting แล้วส่งคำตอบกลับ ไฟล์เว็บและ header ความปลอดภัยจึงยังมาจาก Firebase Hosting ตาม `firebase.json`
- หน้า HTML ที่เบราว์เซอร์ได้รับมี script ของ Cloudflare Web Analytics เพิ่มหนึ่งบรรทัดก่อน `</body>` Cloudflare แทรกให้เองตามค่าเริ่มต้นของโดเมนที่ผ่าน Cloudflare ส่วนอื่นของหน้า ไฟล์ script และ style เหมือนต้นทางทุกไบต์ (ดูหัวข้อ "ความปลอดภัยพื้นฐาน")
- Worker ไม่ได้ขึ้นโดย CI ขึ้นด้วยคำสั่งจากเครื่องตามขั้นที่ 5 เพราะแก้ไม่บ่อย และการให้ CI ขึ้นต้องเก็บ API token ของ Cloudflare ไว้เป็นความลับ ส่วน unit test ของ Worker รันใน CI ทุกรอบ

| ส่วน | หน้าที่ | ไฟล์ใน repo |
| --- | --- | --- |
| ค่าตั้งของ Hosting | โฟลเดอร์ที่เสิร์ฟ header ความปลอดภัย และกฎ cache | [`firebase.json`](../firebase.json) |
| Worker หน้าเว็บ | รับคำขอของโดเมน พา `http://` และ `www` ไปที่ `https://devbond.space` รับเฉพาะ GET กับ HEAD แล้วส่งต่อไป Firebase Hosting | [`cloudflare/worker.js`](../cloudflare/worker.js), [`cloudflare/wrangler.toml`](../cloudflare/wrangler.toml), [`cloudflare/worker.test.js`](../cloudflare/worker.test.js) |
| ฐานข้อมูล | กติกาความปลอดภัย วันหมดอายุของข้อมูลทดลอง และโค้ดที่อ่านเขียนรายการจอง | [`firestore.rules`](../firestore.rules), [`firestore.indexes.json`](../firestore.indexes.json), [`src/services/firestore/`](../src/services/firestore) |
| CI/CD | ตรวจโค้ด ขึ้น release ตรวจเว็บจริง | [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) |
| ข้อมูลรุ่น | เขียน `version.json` ตอน build (รุ่น commit เวลา และที่เก็บรายการจอง) | [`vite.config.ts`](../vite.config.ts) |
| ตรวจหลังขึ้นระบบ | ตรวจด้วยคำขอ HTTP ถามรุ่นของกติกาในฐานข้อมูล และเดินตามการใช้งานจริงบนเบราว์เซอร์ | [`scripts/postdeploy-check.mjs`](../scripts/postdeploy-check.mjs), [`scripts/database-check.mjs`](../scripts/database-check.mjs), [`scripts/ui-smoke.mjs`](../scripts/ui-smoke.mjs) |

## สถานะ ณ วันที่ 24 ธันวาคม 2569

| ส่วน | สถานะ |
| --- | --- |
| เว็บจริง | เปิดได้ที่ <https://devbond.space> ผ่าน Cloudflare รุ่นที่ขึ้นอยู่ดูได้ที่ <https://devbond.space/version.json> |
| ฐานข้อมูล | เว็บจริงเก็บรายการจองใน Cloud Firestore ของโปรเจกต์ `debondspace` ตั้งแต่รุ่น `develop.21` เมื่อ 23 ธ.ค. 2569 (`version.json` มี `"database": "firestore"`) เปิดการเข้าสู่ระบบแบบไม่ระบุตัวตนแล้ว และใช้กติการุ่นเดียวกับ [`firestore.rules`](../firestore.rules) วันหมดอายุของข้อมูลทดลองตั้งครบทั้ง 7 collection group |
| โดเมนและ Cloudflare | nameserver ของโดเมนชี้มาที่ Cloudflare โดเมนเป็น Active และ Worker `devbond-space` รับคำขอของ `devbond.space` กับ `www.devbond.space` ตั้งแต่ 22 ธ.ค. 2569 |
| CI/CD | ขึ้นระบบด้วย CI มาแล้ว 12 รอบ (รอบที่ 2 ถึง 11 รอบที่ 21 และ 22) ผลของแต่ละรอบอยู่ใน[ประวัติการขึ้นระบบ](#ประวัติการขึ้นระบบ) |
| ผลตรวจบนเว็บจริง | รุ่นที่ขึ้นอยู่คือ `develop.22` (commit `094bd0a`) ตรวจจากเครื่องนักพัฒนาเมื่อ 24 ธ.ค. 2569: คำขอ HTTP ผ่าน 16/16 และเส้นทางของลูกค้าบนเบราว์เซอร์จริงผ่าน 86/86 หน้าพนักงานหลังเข้าสู่ระบบตรวจโดย CI หลังขึ้นรุ่น รายงานทั้งหมดอยู่ใน[สารบัญผลตรวจเว็บจริง](postdeploy/README.md) |

## สิ่งที่ต้องมี

- บัญชี Google และโปรเจกต์ Firebase ในแผน Blaze ซึ่งคิดเงินเมื่อใช้เกินโควตา เว็บใช้ Hosting (โควตาที่ไม่มีค่าใช้จ่ายคือพื้นที่เก็บ 10 GB และรับส่งข้อมูล 10 GB ต่อเดือน ตามหน้าราคาของ Firebase เมื่อ 22 ธ.ค. 2569) กับ Cloud Firestore และ Authentication แบบไม่ระบุตัวตน ([โควตาและค่าใช้จ่ายของฐานข้อมูล](database.md#ค่าใช้จ่าย)) ที่ต้องเป็นแผน Blaze เพราะการลบข้อมูลทดลองที่หมดอายุ (TTL) ใช้ได้เมื่อเปิดการเรียกเก็บเงินแล้ว
- repo นี้บน GitHub เพื่อใช้ GitHub Actions
- โดเมนของตัวเอง (โปรเจกต์นี้จด `devbond.space` ไว้ที่ GoDaddy) และบัญชี Cloudflare แผน Free ซึ่งให้ Worker รับได้ 100,000 คำขอต่อวัน (ตามหน้า limits ของ Cloudflare Workers เมื่อ 22 ธ.ค. 2569)
- Node.js 18 ขึ้นไปสำหรับ build ทดสอบ และรัน wrangler รุ่น 3 ในเครื่อง ส่วน Firebase CLI รุ่นที่ใช้ขึ้นระบบ (16.0.1) ต้องใช้ Node.js 22 ขึ้นไป และรุ่นที่ใช้เปิดตัวจำลองของฐานข้อมูล (15.24.0) ต้องใช้ Node.js 20 กับ Java 21 ขึ้นไป ([เหตุผลที่ใช้คนละรุ่น](database.md#การทดสอบ))

## ตั้งค่าครั้งแรก

ทำครั้งเดียวต่อโปรเจกต์ ค่าที่ยกมาคือค่าที่ใช้อยู่จริงในโปรเจกต์นี้

### ขั้นที่ 1 โปรเจกต์ Firebase และ Hosting

1. สร้างโปรเจกต์ใน [Firebase console](https://console.firebase.google.com/) (โปรเจกต์นี้ชื่อ `debondspace`)
2. เปิดเมนู Hosting กด Get started แล้วกดต่อจนจบ เพื่อให้ Firebase สร้างเว็บไซต์เริ่มต้น `debondspace.web.app` ขั้นติดตั้ง CLI และ `firebase init` ในหน้านั้นข้ามได้ เพราะ `firebase.json` อยู่ใน repo แล้ว
3. สร้างฐานข้อมูล เปิดการเข้าสู่ระบบแบบไม่ระบุตัวตน และ publish กติกา ตามหัวข้อ [ตั้งค่าครั้งแรก](database.md#ตั้งค่าครั้งแรก) ใน database.md ต้องเสร็จก่อนขั้นที่ 4 เพราะ CI ไม่ขึ้นเว็บจนกว่าฐานข้อมูลจริงจะใช้กติการุ่นเดียวกับ repo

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
| `SITE_URL` (ไม่บังคับ) | `https://devbond.space` ตั้งหลังขั้นที่ 5 เสร็จ ก่อนหน้านั้นไม่ต้องตั้ง |

### ขั้นที่ 4 ขึ้นเว็บ

push ขึ้น branch `develop` แล้วดูผลที่แท็บ Actions ของ repo เมื่องาน `deploy` ผ่าน เว็บจริงเป็นรุ่นของ commit นั้น

### ขั้นที่ 5 โดเมนและ Cloudflare

ทำหลังจากเว็บเปิดได้ที่ `https://debondspace.web.app` แล้ว

1. เพิ่มโดเมนในบัญชี Cloudflare (แผน Free) แล้วเปลี่ยน nameserver ที่ผู้รับจดโดเมนเป็นคู่ที่ Cloudflare ให้มา ของโปรเจกต์นี้คือ `decker.ns.cloudflare.com` และ `lovisa.ns.cloudflare.com` จากนั้นรอจนหน้า Overview ของโดเมนใน Cloudflare แสดงว่าโดเมนใช้งานได้ (Active)
2. เข้าสู่ระบบ wrangler (CLI ของ Cloudflare) โดยขอสิทธิ์เท่าที่งานนี้ใช้ คำสั่งจะเปิดหน้ายินยอมของ Cloudflare ในเบราว์เซอร์ (ใส่ `--browser=false` ถ้าต้องการให้พิมพ์ลิงก์ออกมาแทน) หน้านั้นแสดงรายการสิทธิ์ให้ตรวจก่อนกด Authorize

   ```bash
   npx wrangler@3.114.17 login --scopes account:read user:read workers:write workers_scripts:write workers_routes:write zone:read
   ```

3. ขึ้น Worker จากโฟลเดอร์ของ repo

   ```bash
   npx wrangler@3.114.17 deploy -c cloudflare/wrangler.toml
   ```

4. ออกจากระบบ wrangler เพื่อยกเลิก token ของเครื่องนี้

   ```bash
   npx wrangler@3.114.17 logout
   ```

5. ตั้งตัวแปร `SITE_URL` ของ repo เป็น `https://devbond.space` ตามขั้นที่ 3 เพื่อให้ CI ตรวจหลังขึ้นระบบที่โดเมนนี้

สิ่งที่คำสั่งในข้อ 3 สร้างในบัญชี Cloudflare ของโปรเจกต์นี้ (ดูจากหน้า dashboard หลังขึ้น)

| สิ่งที่สร้าง | ค่า |
| --- | --- |
| Worker | `devbond-space` ที่อยู่ `*.workers.dev` และ preview URL ปิดไว้ทั้งคู่ ไม่มีตัวแปรหรือ binding |
| Custom Domain ของ Worker | `devbond.space` และ `www.devbond.space` |
| DNS record | 2 รายการ ชนิด Worker ชี้ไป `devbond-space` สถานะ Proxied (Cloudflare สร้างให้ตอนผูก Custom Domain) |
| ใบรับรองของสองชื่อนี้ | Cloudflare ออกและต่ออายุให้ |

เหตุที่ใช้ Worker แทนการเพิ่มโดเมนใน Firebase Hosting โดยตรง: วิธีของ Firebase ต้องให้ DNS ชี้ตรงไป Firebase เพื่อออกและต่ออายุใบรับรอง Cloudflare จึงทำได้แค่หน้าที่ DNS ส่วนวิธีนี้คำขอทุกรายการผ่าน Cloudflare จริง และ Firebase Hosting ไม่ต้องรู้จักโดเมน

## ตัวแปร environment

| ตัวแปร | ตั้งที่ไหน | ความหมาย | เป็นความลับ |
| --- | --- | --- | --- |
| `APP_VERSION`, `APP_COMMIT`, `APP_BUILT_AT` | ตอน build (CI ตั้งให้จาก branch เลขรอบ และ commit) | ข้อมูลรุ่นที่เขียนลง `version.json` ของเว็บ | ไม่ |
| `APP_DATABASE` | ตอน build (CI ตั้งเป็น `firestore`) | ที่เก็บรายการจอง: `firestore` คือ Cloud Firestore ไม่ตั้งคือ localStorage ของเบราว์เซอร์ | ไม่ |
| `FIREBASE_PROJECT_ID` | ตัวแปรของ repo ใน GitHub | โปรเจกต์ Firebase ปลายทาง ถ้ายังไม่ตั้ง งาน `deploy` จะถูกข้าม | ไม่ |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | ตัวแปรของ repo ใน GitHub | ชื่อเต็มของ provider ที่รับ token จาก GitHub | ไม่ |
| `GCP_SERVICE_ACCOUNT` | ตัวแปรของ repo ใน GitHub | service account ที่ CI ใช้สิทธิ์ | ไม่ |
| `SITE_URL` | ตัวแปรของ repo ใน GitHub (ไม่บังคับ) | ที่อยู่ที่ CI ใช้ตรวจหลังขึ้นระบบ ไม่ตั้งจะตรวจ `https://<FIREBASE_PROJECT_ID>.web.app` | ไม่ |
| `TARGET_URL`, `EXPECT_COMMIT`, `BROWSER_PATH` | shell ของผู้รันชุดทดสอบ | เป้าหมายและตัวเลือกของชุดทดสอบ (ใส่เป็นตัวเลือกของคำสั่งแทนได้) | ไม่ |

ไฟล์ตัวอย่างอยู่ที่ [`.env.example`](../.env.example) ไฟล์ `.env` จริงถูก git เมินด้วย `.gitignore` ตัวเว็บไม่มีตัวแปรตอนรันและไม่มีค่าลับ ค่าที่ใช้ต่อฐานข้อมูลอ่านตอนเปิดหน้าจาก `/__/firebase/init.json` ที่ Firebase Hosting มีให้ทุกเว็บ (เป็นชื่อเรียกโปรเจกต์ที่เปิดเผยได้ ไม่ใช่สิทธิ์เข้าถึงข้อมูล) บัญชีสาธิตของหน้าพนักงานอยู่ในโค้ดและใน README โดยตั้งใจ เพราะเป็นข้อมูลตัวอย่างที่เปิดเผยให้ผู้ตรวจใช้ ไม่ใช่ค่าลับ (ดูหัวข้อ "ความปลอดภัยพื้นฐาน")

Worker ไม่มีตัวแปรเช่นกัน ที่อยู่ของต้นทางและชื่อโดเมนหลักเป็นค่าคงที่สองบรรทัดบนสุดของ [`cloudflare/worker.js`](../cloudflare/worker.js) ส่วนชื่อที่ผูกกับ Worker อยู่ใน [`cloudflare/wrangler.toml`](../cloudflare/wrangler.toml)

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

คำสั่งชุดนี้ได้เว็บที่เก็บรายการจองในเบราว์เซอร์ ถ้าต้องการลองกับตัวจำลองของฐานข้อมูลด้วย ใช้[คำสั่งใน database.md](database.md#ลองในเครื่อง)

ข้อควรรู้: บน Windows ตัวจำลองไม่ใส่ header ตาม `firebase.json` (พบกับ `firebase-tools` 13.35.1 สาเหตุคือการแปลง `/` ในเส้นทางเป็น `\` ก่อนเทียบกับกฎ) ผลบน Linux ของ CI และบนเว็บจริงถูกต้อง ปัญหาที่เกิดจาก CSP จึงไม่เห็นบน Windows ถ้าต้องการเห็น ให้รันคำสั่งเดียวกันใน WSL แล้วเปิดที่อยู่เดิมจากเบราว์เซอร์ของ Windows

ลอง Worker ในเครื่องบนตัวรันเดียวกับของ Cloudflare โดยไม่ต้องเข้าสู่ระบบ Worker ในเครื่องจะไปขอไฟล์จากเว็บจริงบน Firebase Hosting

```bash
npm test                                                                        # รวม unit test ของ Worker 11 ข้อ
npx wrangler@3.114.17 dev -c cloudflare/wrangler.toml --upstream-protocol https
# เปิด http://127.0.0.1:8787
```

ต้องใส่ `--upstream-protocol https` ถ้าไม่ใส่ Worker จะเห็นคำขอเป็น `http://` แล้วตอบ 301 ตามหน้าที่ของมัน

## คำสั่งดูแลระบบ

Firebase Hosting และ Cloudflare เสิร์ฟให้ตลอด จึงไม่มี process ของเราเองให้ start หรือ restart สิ่งที่เทียบได้คือการขึ้นรุ่น ย้อนรุ่น ปิด และเปิดเว็บ

| ต้องการ | วิธี | ลองแล้วหรือยัง |
| --- | --- | --- |
| ขึ้นรุ่นใหม่ของเว็บ | push ขึ้น `develop` | ลองแล้ว |
| ดูว่ารุ่นไหนขึ้นอยู่ | เปิด <https://devbond.space/version.json> หรือดูหัวข้อ Current release ในหน้า Hosting ของ Firebase console ซึ่งแสดง branch เลขรอบ และ commit เช่น `develop.3 commit 91b1ec1` | ลองแล้ว |
| ขึ้นรุ่นปัจจุบันซ้ำ | แท็บ Actions > CI/CD > Run workflow เลือก `develop` | ยังไม่ได้ลอง |
| ย้อนรุ่นของเว็บ | Firebase console > Hosting > หัวข้อ Previous releases ชี้ที่ release ที่ต้องการ เปิดเมนู ⋮ ท้ายแถว แล้วเลือก Roll back (ตามคู่มือของ Firebase) | ยังไม่ได้ลอง |
| ย้อนรุ่นของเว็บผ่าน CI | แท็บ Actions เปิดรอบของ commit ที่ต้องการ แล้วกด Re-run all jobs | ยังไม่ได้ลอง |
| ปิดเว็บ | `npx firebase-tools@16.0.1 hosting:disable --project debondspace` (ต้นทางจะตอบ Site Not Found และ `devbond.space` จะส่งคำตอบนั้นต่อ) | ยังไม่ได้ลอง |
| เปิดเว็บหลังปิด | ขึ้นรุ่นอีกครั้งด้วยวิธีใดก็ได้ในตารางนี้ | ยังไม่ได้ลอง |
| ขึ้นรุ่นจากเครื่องตัวเองเมื่อ CI ใช้ไม่ได้ | `npx firebase-tools@16.0.1 login` แล้ว `npm run build` และ `npx firebase-tools@16.0.1 deploy --only hosting --project debondspace` | ยังไม่ได้ลอง |
| ตรวจว่าฐานข้อมูลจริงใช้กติการุ่นเดียวกับ repo และผู้ที่ไม่ได้เปิดผ่านเว็บอ่านรายการจองไม่ได้ | `node scripts/database-check.mjs --project debondspace` | ลองแล้ว ผ่าน 2/2 เมื่อ 24 ธ.ค. 2569 และเคยลองก่อนสร้างฐานข้อมูล ซึ่งแจ้งถูกต้องว่ายังไม่มีฐานข้อมูล |
| publish กติกาของฐานข้อมูลหลังแก้ `firestore.rules` | ทำก่อน push ขึ้น `develop` ตามหัวข้อ [แก้กติกาแล้วทำอย่างไร](database.md#แก้กติกาแล้วทำอย่างไร) | publish ครั้งแรกทำแล้วเมื่อ 23 ธ.ค. 2569 การ publish ซ้ำหลังแก้ยังไม่ได้ลอง |
| ขึ้น Worker รุ่นใหม่หลังแก้ `cloudflare/worker.js` | สามคำสั่งในขั้นที่ 5 ข้อ 2 ถึง 4 (login, deploy, logout) | ลองแล้ว ตอนขึ้นครั้งแรก |
| ดูว่า Worker รุ่นไหนขึ้นอยู่ | Cloudflare dashboard > Workers & Pages > `devbond-space` > Deployments | ลองแล้ว |
| ย้อนรุ่นของ Worker | หน้า Deployments เดียวกัน เปิดเมนู ⋯ ท้ายแถวของรุ่นที่ต้องการ แล้วเลือก Rollback หรือใช้ `npx wrangler@3.114.17 rollback -c cloudflare/wrangler.toml` (ตามคู่มือของ Cloudflare) | ยังไม่ได้ลอง |
| ปิด Web Analytics ที่ Cloudflare แทรกในหน้าเว็บ | Cloudflare dashboard > โดเมน `devbond.space` > Speed > Real user monitoring แล้วเลือก Disable completely (หน้านี้มีตัวเลือก Enable Globally และ Exclude EU ด้วย) | ยังไม่ได้ลอง |
| เอาโดเมนออกจากเว็บ | Cloudflare dashboard > Workers & Pages > `devbond-space` > Domains เปิดเมนู ⋯ ท้ายแถวของชื่อที่ต้องการ แล้วเลือก Remove ที่อยู่ `debondspace.web.app` ยังเปิดได้ตามเดิม | ยังไม่ได้ลอง |

release เก่าของเว็บยังอยู่ให้ย้อนกลับได้ จำนวน release ที่เก็บไว้ตั้งได้ที่ Release storage settings ในหน้า Hosting

## Port และ firewall

ไม่มีเครื่อง server ของเราเอง จึงไม่มี port ที่ต้องเปิดหรือปิดเอง

| เส้นทาง | Port | ใช้ทำอะไร | สถานะ |
| --- | --- | --- | --- |
| ผู้ใช้ → Cloudflare (`devbond.space`) | 443 (HTTPS) | เปิดเว็บ | เปิด Cloudflare ดูแลใบรับรองให้ |
| ผู้ใช้ → Cloudflare (`devbond.space`) | 80 (HTTP) | Worker ตอบ 301 ส่งต่อไป HTTPS อย่างเดียว | เปิด ตรวจแล้วว่าตอบ 301 |
| ผู้ใช้ → Cloudflare (`devbond.space`) | 8080, 8880, 2052, 2082, 2086, 2095 (HTTP) และ 8443, 2053, 2083, 2087, 2096 (HTTPS) | Cloudflare เปิดรับ port เหล่านี้ให้ทุกโดเมนที่เป็น Proxied เราไม่ได้ตั้งเอง | เปิด ตรวจเมื่อ 24 ธ.ค. 2569: ฝั่ง HTTP ตอบ 301 ไป `https://devbond.space` ฝั่ง HTTPS ตอบเว็บเดียวกัน |
| Cloudflare → Firebase Hosting | 443 ขาออก | Worker ขอไฟล์จากต้นทาง | ใช้ทุกคำขอที่ไม่ได้ตอบจาก cache ของ Cloudflare |
| ผู้ใช้ → Firebase Hosting (`debondspace.web.app`) | 443 และ 80 | ที่อยู่ที่ Firebase ให้มา ยังเปิดได้โดยตรง (ดูข้อจำกัดในหัวข้อถัดไป) | เปิด Firebase ดูแลใบรับรองให้ |
| เบราว์เซอร์ของผู้ใช้ → Cloud Firestore และ Firebase Authentication (`firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`) | 443 ขาออกจากเครื่องของผู้ใช้ | อ่านและบันทึกรายการจอง | Google ดูแล server และใบรับรอง ทุกคำขอตรวจสิทธิ์ด้วย `firestore.rules` ไม่มี port ที่ต้องเปิดเอง |
| SSH ฐานข้อมูล หรือหน้าจัดการของเราเอง | ไม่มี | ไม่มีบริการเหล่านี้ในระบบ | ไม่มี ตรวจเมื่อ 24 ธ.ค. 2569: port 21, 22, 25, 3306, 3389 และ 5432 ของ `devbond.space` ไม่ตอบ |
| GitHub Actions → Google | 443 ขาออก | แลก token และอัปโหลด release | ใช้เฉพาะตอน CI ทำงาน |
| เบราว์เซอร์ของผู้ใช้ → Google Maps (`www.google.com`) | 443 ขาออกจากเครื่องของผู้ใช้ | โหลดแผนที่ในกรอบของหน้าแรก เมื่อเลื่อนมาใกล้ส่วนที่ตั้ง | ไม่ผ่านระบบของเรา และไม่มี port ที่ต้องเปิดเพิ่ม |

## ความปลอดภัยพื้นฐาน

- **ไม่มีความลับใน repo และใน GitHub** CI ไม่ใช้ key หรือ token ที่เก็บไว้ล่วงหน้า แต่ละรอบ GitHub ออก token อายุสั้นให้ workflow นำไปแลกสิทธิ์กับ Google Cloud ตัวแปรของ repo เป็นชื่อเรียกที่เปิดเผยได้
- **ไม่มี API token ของ Cloudflare เก็บไว้** Worker ขึ้นด้วยการเข้าสู่ระบบ wrangler แบบ OAuth ที่ขอสิทธิ์เฉพาะจัดการ Workers กับอ่านข้อมูลบัญชีและโดเมน แล้วออกจากระบบเมื่อขึ้นเสร็จ ซึ่งยกเลิก token นั้น
- **สิทธิ์น้อยที่สุด** service account ของ CI มีสองบทบาท คือจัดการ Hosting (ใช้ขึ้น release) และอ่านรายการ API key ของโปรเจกต์ จึงแก้กติกาหรือข้อมูลในฐานข้อมูลไม่ได้ และมีเพียง workflow ของ repo `ballalist/hackathonss5` ที่ใช้สิทธิ์นั้นได้ ฝั่ง GitHub workflow อ่าน repo ได้อย่างเดียว งาน `deploy` ขอเพิ่มเฉพาะสิทธิ์ออก token ยืนยันตัว (`id-token: write`)
- **HTTPS** Cloudflare ออกและต่ออายุใบรับรองของ `devbond.space` และ `www.devbond.space` คำขอ `http://` และคำขอที่ `www` ถูกส่งต่อไป `https://devbond.space` ด้วย 301 โดย Worker (จึงไม่ได้เปิด Always Use HTTPS ในหน้าตั้งค่าของ Cloudflare) และเว็บส่ง header HSTS อายุ 180 วัน ช่วงจาก Cloudflare ไป Firebase Hosting ก็เป็น HTTPS
- **Cloudflare อยู่หน้าเว็บ** DNS record ของโดเมนเป็นแบบ Proxied ผู้ใช้จึงต่อกับ Cloudflare เท่านั้น Worker รับเฉพาะ GET กับ HEAD (เมธอดอื่นตอบ 405) และส่งต่อ header จากผู้ใช้ไปต้นทางเฉพาะ 7 ตัวที่เว็บแบบไฟล์ล้วนต้องใช้ ไม่ส่ง cookie, authorization หรือ header ที่ใช้ระบุ host
- **header ความปลอดภัย** Content-Security-Policy จำกัดให้โหลดเฉพาะไฟล์ของเว็บเอง (รวมฟอนต์และภาพ ซึ่งอยู่ในโปรเจกต์และส่งจากโดเมนเดียวกัน ไม่เรียก Google Fonts) กับ script ของ Cloudflare Web Analytics (ข้อถัดไป) ให้ส่งและรับข้อมูลได้กับเว็บเอง บริการของฐานข้อมูลสามที่อยู่ และ Web Analytics เท่านั้น และให้ฝังกรอบได้จาก `https://www.google.com` โดเมนเดียว สำหรับแผนที่ในหน้าแรก (ข้อถัดจากนั้น) พร้อม `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` และ `Permissions-Policy` (กำหนดใน [`firebase.json`](../firebase.json) Worker ส่งต่อมาตามเดิม และตรวจซ้ำที่โดเมนจริงทุกครั้งที่ขึ้นระบบ) เมื่อเน็ตของผู้ใช้หลุด SDK ของ Firestore ลองโหลดภาพเปล่า `cleardot.gif` จาก `www.google.com` เพื่อจดใน log ของตัวเองว่าเป็นที่เน็ตหรือที่เซิร์ฟเวอร์ CSP บล็อกภาพนี้ไว้โดยตั้งใจเพราะไม่มีผลกับการจอง ช่วงนั้น console ของเบราว์เซอร์จึงมี error ของ CSP
- **script ที่ Cloudflare เพิ่มในหน้าเว็บ** Cloudflare แทรก script ของ Web Analytics (`https://static.cloudflareinsights.com/beacon.min.js/…`) ลงในหน้า HTML ที่ส่งให้เบราว์เซอร์ เป็นค่าเริ่มต้นของโดเมนที่ผ่าน Cloudflare ไม่ได้มาจากโค้ดใน repo นี้ script มีค่า `integrity` กำกับ และส่งค่าวัดการโหลดหน้ากลับไปที่ `/cdn-cgi/rum` ของโดเมนเอง CSP อนุญาต script จาก host นี้เพียง host เดียวนอกจากไฟล์ของเว็บ เอกสารของ Cloudflare ระบุว่า Web Analytics ไม่เก็บและไม่ใช้ข้อมูลส่วนบุคคลของผู้เข้าชม วิธีปิดอยู่ในตาราง "คำสั่งดูแลระบบ"
- **แผนที่ Google ในหน้าแรก** เป็นแผนที่แบบฝังที่ไม่ใช้ API key จึงไม่มีค่าลับเพิ่มใน repo หรือใน CI กรอบของแผนที่ถูกจำกัดสิทธิ์ด้วย `sandbox` (รัน script และเปิดลิงก์ในแท็บใหม่ได้ แต่เปลี่ยนที่อยู่ของหน้าเว็บนี้ไม่ได้) ตั้ง `referrerpolicy="no-referrer"` จึงไม่ส่งที่อยู่ของหน้านี้ไปด้วย และโหลดเมื่อผู้ใช้เลื่อนมาใกล้เท่านั้น เว็บไม่ส่งข้อมูลการจองหรือข้อมูลของผู้ใช้ให้ Google แต่เมื่อกรอบโหลด เบราว์เซอร์ของผู้ใช้ติดต่อ Google โดยตรง Google จึงเห็น IP และข้อมูลของเบราว์เซอร์ตามปกติของการฝังแผนที่ ชุดทดสอบหน่วยตรวจว่า `frame-src` ของ CSP มีโดเมนของแผนที่เพียงโดเมนเดียว
- **ข้อมูลการจองมีด่านที่ฐานข้อมูล** ทุกการอ่านและการเขียนถูกตรวจด้วย [`firestore.rules`](../firestore.rules) ลูกค้าอ่านได้เฉพาะรายการของตัวเอง คนอื่นเห็นแค่ว่าห้องไหนไม่ว่างช่วงใด โปรแกรมที่ไม่ได้เข้าสู่ระบบอ่านอะไรไม่ได้เลย และแก้ราคาหรือจองทับโดยข้ามหน้าเว็บไม่ได้ ตารางสิทธิ์ทั้งหมดอยู่ใน [database.md](database.md#ใครทำอะไรได้) CI ทดสอบกติกากับตัวจำลองทุกครั้ง และตรวจกับฐานข้อมูลจริงว่าผู้ที่ไม่ได้เข้าสู่ระบบอ่านรายการจองไม่ได้
- **หน้าพนักงาน** ต้องเข้าสู่ระบบ ฐานข้อมูลเป็นผู้ตรวจรหัสผ่านกับค่า hash ในกติกา และตรวจสิทธิ์ซ้ำทุกครั้งที่อ่านหรือแก้รายการ สิทธิ์หมดอายุหลัง 12 ชั่วโมง ผู้ที่แก้ข้อมูลในเบราว์เซอร์ของตัวเองจึงข้ามไม่ได้
- **บัญชีสาธิตของหน้าพนักงานไม่ใช่ความลับ** บัญชีสามบัญชีเปิดเผยไว้ใน [README](../README.md#เข้าสู่ระบบของพนักงาน-บัญชีสาธิต) และอยู่ใน [`src/data/staffAccounts.ts`](../src/data/staffAccounts.ts) ซึ่งติดไปกับไฟล์ script ของเว็บ เพื่อให้ผู้ตรวจเข้าได้ จึงห้ามใช้ซ้ำกับระบบอื่น และยังไม่พอสำหรับข้อมูลลูกค้าจริง (ดูข้อจำกัดด้านล่าง)
- **ขึ้นเฉพาะไฟล์เว็บ** สิ่งที่อัปโหลดมีเพียงโฟลเดอร์ `dist/` ตรวจแล้วว่า `firebase.json`, `.env` และ `package.json` ตอบ 404 บนเว็บจริง
- **ค่าใช้จ่ายและโควตา** โปรเจกต์ Firebase อยู่ในแผน Blaze ทั้ง Hosting และ Firestore มีโควตาที่ไม่มีค่าใช้จ่าย ส่วนที่เกินคิดเงิน การแจ้งเตือนงบประมาณ (budget alert) ช่วยให้รู้เมื่อมีค่าใช้จ่าย แต่ไม่ได้หยุดการคิดเงินให้ ฝั่ง Cloudflare แผน Free ไม่คิดเงิน เมื่อ Worker รับครบ 100,000 คำขอในวันนั้น Cloudflare จะตอบหน้า Error 1027 จนกว่าจะนับใหม่ตอนเที่ยงคืน UTC (07:00 น. เวลาไทย)

ข้อจำกัดที่ยังอยู่

- ที่อยู่ `https://debondspace.web.app` ยังเปิดได้โดยตรงโดยไม่ผ่าน Cloudflare เพราะ Firebase Hosting เปิดที่อยู่นี้ให้ทุกเว็บ เนื้อหาเป็นไฟล์ชุดเดียวกันและไม่มีข้อมูลลับ การกั้นของ Cloudflare จึงมีผลกับผู้ที่เข้าทาง `devbond.space`
- โดเมนยังรับ TLS 1.0 และ 1.1 ซึ่งเป็นค่าเริ่มต้นของ Cloudflare (ตรวจเมื่อ 24 ธ.ค. 2569) เบราว์เซอร์รุ่นปัจจุบันต่อด้วย TLS 1.3 หรือ 1.2 อยู่แล้ว ปิดรุ่นเก่าได้โดยตั้ง Minimum TLS Version เป็น 1.2 ที่ Cloudflare dashboard > SSL/TLS > Edge Certificates
- ผู้ที่อ่าน README เข้าหน้าพนักงานของเว็บจริงได้ จึงเห็นชื่อกับเบอร์โทรในรายการจองและเปลี่ยนสถานะรายการได้ หน้าเว็บจึงขอให้ผู้จองใช้ชื่อและเบอร์โทรสมมติ ก่อนรับข้อมูลลูกค้าจริงต้องเปลี่ยนเป็นบัญชีรายคนที่ไม่เปิดเผยรหัสผ่าน
- ยังไม่จำกัดจำนวนคำขอไปที่ฐานข้อมูลต่อคน ผู้ไม่หวังดีจองจำนวนมากเพื่อกันห้องหรือทำให้มีค่าใช้จ่ายได้ รายการทั้งหมดกับวิธีแก้อยู่ใน [database.md](database.md#ข้อจำกัด-และสิ่งที่ต้องทำก่อนรับข้อมูลลูกค้าจริง)

## CI/CD

workflow [`ci-cd.yml`](../.github/workflows/ci-cd.yml) ทำงานเมื่อ push ขึ้น `develop` `main` หรือ branch งานที่ชื่อขึ้นต้นด้วย `feat/` (ตรวจอย่างเดียว ไม่ขึ้นระบบ) เมื่อเปิด pull request และสั่งเองได้จากหน้า Actions commit ที่แก้เฉพาะเอกสาร (โฟลเดอร์ `docs/` และไฟล์ `.md`) ไม่เริ่ม workflow จึงไม่ขึ้นรุ่นใหม่

| งาน | ทำเมื่อ | ทำอะไร |
| --- | --- | --- |
| `database` ทดสอบกติกาและการบันทึก | ทุกครั้ง | เปิดตัวจำลอง Firestore ด้วย `firestore.rules` ของ repo แล้วรัน `npm run test:emulator`: จองพร้อมกัน อ่านข้อมูลของคนอื่น เขียนผิดกติกาทีละแบบ การเปลี่ยนสถานะทุกคู่ และการเชื่อมต่อที่ขาดระหว่างบันทึก |
| `verify` ตรวจโค้ด ทดสอบ และ build | ทุกครั้ง | `npm ci` ตรวจ type รัน unit test ของกติกาการจองและของ Worker แล้ว build ให้ใช้ Firestore พร้อมข้อมูลรุ่นของ commit จากนั้นเปิดตัวจำลองของ Firebase (Hosting, Authentication และ Firestore) ตรวจด้วยคำขอ HTTP และทดสอบหน้าจอบน Chrome จากสามเครื่องพร้อมกัน แล้วตามด้วยขนาด desktop และมือถือ เก็บรายงานเป็น artifact `ui-test-results` และเก็บ `dist/` เป็น artifact `site` |
| `deploy` ขึ้น Firebase Hosting และตรวจเว็บจริง | เฉพาะ branch หลักของ repo ไม่ใช่ pull request ตั้ง `FIREBASE_PROJECT_ID` แล้ว และสองงานแรกผ่าน | ถามฐานข้อมูลจริงว่าใช้กติการุ่นเดียวกับ repo แล้ว ไม่ตรงก็หยุด จากนั้นรับ artifact `site` (ไม่ build ซ้ำ) ยืนยันตัวกับ Google Cloud ขึ้น release ด้วย `firebase deploy --only hosting` รอจน `version.json` ที่ `SITE_URL` รายงาน commit นี้ แล้วตรวจ HTTP และทดสอบหน้าจอที่ที่อยู่นั้น ซึ่งตอนนี้คือ `https://devbond.space` จึงเป็นการตรวจผ่าน Cloudflare แสดงผลในหน้าสรุปของรอบ และเก็บผลเป็น artifact `postdeploy-results` 30 วัน |

ถ้างาน `database` หรือ `verify` ไม่ผ่าน งาน `deploy` จะไม่ทำงาน และถ้าฐานข้อมูลจริงยังใช้กติการุ่นอื่น งาน `deploy` จะหยุดก่อนขึ้นเว็บ เว็บจริงจึงคงรุ่นเดิมไว้ทั้งสองกรณี

### ประวัติการขึ้นระบบ

repo บน GitHub ที่รัน workflow เป็นแบบส่วนตัว ผู้ที่เปิดหน้า Actions ไม่ได้เทียบเองได้จาก <https://devbond.space/version.json>: `version` ลงท้ายด้วยเลขรอบของ CI และ `commit` เป็น commit ใน branch `develop` ของ repo นี้

| รอบ | สิ่งที่ขึ้น | ผลตรวจหลังขึ้นระบบ |
| --- | --- | --- |
| 2 และ 3 | รุ่นแรก ตรวจที่ `debondspace.web.app` | ผ่านทั้งสองงาน |
| 4 | รอบแรกที่ตรวจผ่าน Cloudflare (ตัวแปร `SITE_URL` เป็น `https://devbond.space`) | HTTP 13/13 หน้าจอไม่ผ่าน 1 จาก 86 ข้อ สาเหตุอยู่ที่ชุดทดสอบเอง: ข้อแรกรอให้หน้าโหลดเสร็จก่อน จึงพลาดสถานะกำลังโหลดเมื่อ script ของ Web Analytics มาช้า |
| 5 | แก้ชุดทดสอบ (commit `89a338e`) | ผ่านทั้งสองงาน HTTP 13/13 หน้าจอ 86/86 |
| 6 | เพิ่มการเข้าสู่ระบบของพนักงาน | HTTP 13/13 หน้าจอไม่ผ่าน 7 จาก 94 ข้อที่ขนาดมือถือ สาเหตุอยู่ที่แอป: ออกจากระบบในจังหวะที่หน้าต่างรายละเอียดเพิ่งปิด โฟกัสถูกดึงไปที่เนื้อหาหลักแทนฟอร์มเข้าสู่ระบบ |
| 7 | แก้โฟกัส (commit `522cc37`) พร้อมรายการตรวจที่จำลองจังหวะนี้ | ผ่านทั้งสองงาน HTTP 13/13 หน้าจอ 96/96 |
| 8 | ปรับหน้าตาทั้งระบบด้วย Tailwind CSS | ผ่านทั้งสองงาน HTTP 13/13 หน้าจอ 96/96 |
| 9 | เพิ่มหน้าแรกพร้อมภาพและแผนที่ | ผ่านทั้งสองงาน HTTP 13/13 หน้าจอ 106/106 ทั้งบนตัวจำลอง Hosting ก่อนขึ้นระบบและที่โดเมน |
| 10 | ภาพพื้นหลังและภาพเคลื่อนไหวของหน้าแรก | ผ่านทั้งสองงาน HTTP 13/13 หน้าจอ 110/110 ทั้งสองที่ |
| 11 | หน้าแรกเป็นกระจกทั้งหน้า เลื่อนนุ่มนวล และสแนปทีละส่วน | ผ่านทั้งสองงาน HTTP 13/13 หน้าจอ 114/114 ทั้งสองที่ |
| ระหว่างรอบที่ 11 กับ 21 | รอบของ `develop` ไม่ได้ขึ้นเว็บ | เว็บจริงคงรุ่นเดิมไว้ตามที่ออกแบบ สาเหตุที่พบอยู่ใน[บันทึกการทำงานกับ AI](ai-iteration.md) รอบที่ 11 |
| 21 | ใช้ Cloud Firestore เป็นที่เก็บรายการจอง | ขึ้นเว็บหลังผ่านชุดทดสอบฐานข้อมูลกับตัวจำลองของ Firebase และชุดทดสอบหน้าจอ |
| 22 | ลบรายการจองชุดเก่าออกจากเบราว์เซอร์ของผู้ที่เคยเปิดเว็บรุ่นก่อน | ขึ้นเว็บหลังผ่านงานตรวจชุดเดียวกัน |

ผลตรวจหลังขึ้นระบบของรอบที่ 21 และ 22 ในหน้า Actions ยังไม่ได้คัดลอกมาไว้ที่นี่ ผลที่ตรวจจากเครื่องนักพัฒนากับรุ่น `develop.22` อยู่ใน[สารบัญผลตรวจเว็บจริง](postdeploy/README.md)

## ตรวจหลังขึ้นระบบ

CI รันสองคำสั่งนี้กับเว็บจริงทุกครั้งที่ขึ้นรุ่น และรันเองได้จากเครื่องที่ clone repo นี้และมี Node.js 18 ขึ้นไปกับ Chrome หรือ Edge

```bash
npm ci
npm run check:deploy -- --url https://devbond.space --report docs/postdeploy/http-check-results.md
npm run test:ui:deployed -- --url https://devbond.space
```

| คำสั่ง | ตรวจอะไร | ผลอยู่ที่ |
| --- | --- | --- |
| `check:deploy` | 16 รายการ: หน้าแรกและไฟล์ประกอบโหลดได้ รุ่นที่ขึ้นอยู่ ข้อมูลรุ่นไม่ถูกเก็บ cache เส้นทางที่ไม่มีตอบ 404 การส่งต่อไป HTTPS header ของคำตอบ 7 รายการ (เช่น HSTS และ CSP) และฐานข้อมูล 3 รายการ (เว็บใช้ Firestore กติกาเป็นรุ่นเดียวกับ repo และผู้ที่ไม่ได้เข้าสู่ระบบอ่านรายการจองไม่ได้) | [`docs/postdeploy/http-check-results.md`](postdeploy/http-check-results.md) |
| `test:ui:deployed` | 12 รายการที่ใช้สามเครื่องพร้อมกัน (ลูกค้าสองราย พนักงานหนึ่งราย): จองจากเครื่องหนึ่งแล้วอีกเครื่องเห็นว่าไม่ว่างโดยไม่เห็นข้อมูลของผู้จอง พนักงานยืนยันแล้วเครื่องของผู้จองเปลี่ยนเอง ค้นหาจากเครื่องอื่น ยกเลิกแล้วห้องกลับมาว่าง และเครื่องที่เน็ตหลุดบอกผู้ใช้แล้วกลับมาเห็นข้อมูลตรงกัน ตามด้วย 57 รายการต่อขนาดจอ (desktop และมือถือ): หน้าแรก (ปุ่มหยุดและเล่นภาพเคลื่อนไหว ความต่างสีของข้อความบนภาพพื้นหลังและบนแผ่นกระจก ห้อง ภาพ ทางลัดที่เลื่อนแบบนุ่มนวล การสแนปทีละส่วน ลิงก์ตรงและการกดย้อนกลับ และกรอบแผนที่ โดยชุดทดสอบตอบคำขอของแผนที่ด้วยหน้าแทน ไม่เรียก Google จริง) ค้นหาและจองห้อง ข้อความแจ้งเมื่อกรอกผิดกติกา การจองซ้อน รายการจองของลูกค้า การเข้าสู่ระบบของพนักงานและเจ้าของร้าน หน้าพนักงาน หน้ากติกา หน้าไม่ล้นจอ การเข้าถึง (axe-core) และไม่มี error ใน console | [`docs/postdeploy/ui-test-results.md`](postdeploy/ui-test-results.md) และ [`docs/postdeploy/screenshots/`](postdeploy/screenshots) |

ผลในโฟลเดอร์ `docs/postdeploy/` เป็นผลที่รันจากเครื่องนักพัฒนากับเว็บจริง หัวรายงานบอกวันเวลา ที่อยู่ที่ตรวจ และ commit ที่ขึ้นอยู่ตอนตรวจ ส่วนผลของแต่ละรอบ CI ดูได้จากรอบนั้นเอง: ผลตรวจ HTTP อยู่ในหน้าสรุปของรอบ ผลทดสอบหน้าจออยู่ใน log ของขั้นทดสอบ และรายงานกับภาพหน้าจออยู่ใน artifact `postdeploy-results`

รายงานในโฟลเดอร์นี้รันคนละครั้ง จึงเป็นของคนละรุ่นได้ ให้ดูรุ่นที่หัวรายงานหรือที่[สารบัญ](postdeploy/README.md) ณ วันที่ 24 ธ.ค. 2569 มีของรุ่นที่ขึ้นอยู่ (`develop.22`) สองฉบับ คือผลตรวจ HTTP 16/16 และ[ผลทดสอบฝั่งลูกค้า](postdeploy/customer-test-results.md) 86/86 ซึ่งเลือกจากชุดเดียวกับ `test:ui:deployed` เฉพาะรายการที่ไม่ต้องเข้าสู่ระบบ ส่วน `ui-test-results.md` เป็นของรุ่น `develop.5` ซึ่งยังไม่มีการเข้าสู่ระบบของพนักงาน หน้าตาชุดใหม่ หน้าแรก และฐานข้อมูล ผลของหน้าพนักงานหลังเข้าสู่ระบบบนเว็บจริงจึงดูจาก artifact `postdeploy-results` ของ CI รอบที่ 22 รัน `npm run test:ui:deployed` หนึ่งครั้งแล้ว commit โฟลเดอร์นี้ รายงานนั้นจะเป็นของรุ่นปัจจุบันทั้งชุด

ชุดทดสอบหน้าจอเป็นชุดเดียวกับที่ใช้ตรวจต้นแบบ Season 4 ([ผลกับไฟล์ที่ build ในเครื่อง](ui-test-results.md)) การทดสอบเว็บจริงใช้พื้นที่ทดลองในฐานข้อมูล (`spaces/demo-…`) ซึ่งแยกจากการจองของร้านและหมดอายุเองใน 7 วัน จึงไม่ทิ้งรายการจองไว้ให้ร้านหรือผู้ใช้อื่นเห็น

สิ่งที่ตรวจเพิ่มด้วยมือเมื่อ 22 ธ.ค. 2569 หลังต่อโดเมน

| ตรวจอะไร | ผล |
| --- | --- |
| `https://www.devbond.space/version.json?x=1` และ `http://www.devbond.space/` | ตอบ 301 ไป `https://devbond.space` โดยคง path และ query |
| `POST https://devbond.space/` | ตอบ 405 |
| เนื้อหาที่ `devbond.space` เทียบกับ `debondspace.web.app` | ไฟล์ script ไฟล์ style และ `version.json` เหมือนกันทุกไบต์ (ค่า SHA-256 ตรงกัน) หน้า HTML เหมือนกันทุกไบต์เมื่อขอด้วย curl แต่เมื่อขอแบบเบราว์เซอร์ Cloudflare เพิ่ม script ของ Web Analytics หนึ่งบรรทัด (367 ตัวอักษร) ก่อน `</body>` ลบบรรทัดนั้นออกแล้วเหมือนต้นทางทุกไบต์ |
| script ของ Web Analytics บน Chrome จริง | โหลดได้ (200) ส่งผลไปที่ `https://devbond.space/cdn-cgi/rum` ได้ (204) และไม่มี error ใน console |
| ชุดทดสอบหน้าจอเมื่อ script ของ Web Analytics มาช้า (หน่วงไว้ 2 วินาทีด้วยเครื่องมือทดสอบ) | ผ่าน 43/43 ที่ขนาด desktop |
| ไฟล์ใน `/assets/` ขอสองครั้งติดกัน | ครั้งแรก `CF-Cache-Status: MISS` ครั้งที่สอง `HIT` Cloudflare จึงเก็บไฟล์ประกอบไว้ตอบเอง ส่วนหน้าแรกและ `version.json` ไม่ถูกเก็บ |
| Worker บนตัวรันของ Cloudflare ในเครื่อง (`wrangler dev`) | ส่งต่อหน้าแรก ไฟล์ประกอบ คำขอแบบ Range และ 404 ได้ถูกต้อง และต้นทางได้รับเฉพาะ header ที่กำหนด |

สิ่งที่ตรวจเพิ่มด้วยมือเมื่อ 22 ธ.ค. 2569 หลังขึ้นรุ่น `develop.9` (หน้าแรก) โดยไม่เข้าสู่ระบบ

| ตรวจอะไร | ผล |
| --- | --- |
| header ของ `https://devbond.space/` | CSP มี `frame-src https://www.google.com` ตรงกับ `firebase.json` |
| ไฟล์ภาพของหน้าแรกทั้ง 27 ไฟล์ ขอทีละไฟล์ด้วย curl | ตอบ 200 ชนิด `image/webp` ครบทุกไฟล์ รวม 1,054 KB |
| เปิด `https://devbond.space/` ด้วย Chrome ที่ความกว้าง 1263 px แล้วเลื่อนจนสุดหน้า | ภาพโหลดครบ 9 ภาพ ทุกภาพมีคำอธิบายและป้าย “ภาพประกอบ” เบราว์เซอร์เลือกไฟล์ขนาด 600 และ 900 px รวม 218 KB หน้าไม่ล้นจอ และไม่มี error ใน console |
| เปิด `https://devbond.space/#home/location` | หน้าเลื่อนไปที่หัวข้อ “ที่ตั้งและเวลาทำการ” และหัวข้อได้โฟกัส แผนที่ของ Google ขึ้นในกรอบพร้อมหมุด ป้าย “ข้อมูลตัวอย่าง” แสดงอยู่ และไม่มี error ใน console |
| เปิด `https://devbond.space/` ที่ขนาดมือถือ 375×812 | ได้หน้าแรก แถบล่างมี 5 เมนูและบอกว่าอยู่หน้าแรก หน้าไม่ล้นจอ |

สิ่งที่ตรวจเพิ่มด้วยมือเมื่อ 22 ธ.ค. 2569 หลังขึ้นรุ่น `develop.10` (หน้าแรกแบบมีภาพพื้นหลังและภาพเคลื่อนไหว) โดยไม่เข้าสู่ระบบ

| ตรวจอะไร | ผล |
| --- | --- |
| ไฟล์ภาพของหน้าแรกทั้ง 30 ไฟล์ ขอทีละไฟล์ด้วย curl แล้วเทียบกับไฟล์ที่ build ในเครื่องจาก commit เดียวกัน | ตอบ 200 ชนิด `image/webp` ครบทุกไฟล์ รวม 1,151 KB และค่า SHA-256 ตรงกับไฟล์ในเครื่องทุกไฟล์ |
| เปิด `https://devbond.space/` ด้วยเบราว์เซอร์บนเครื่องที่ตั้งค่าให้ลดการเคลื่อนไหว ที่ความกว้าง 1007 px | หน้าเริ่มแบบนิ่ง ไม่มีภาพเคลื่อนไหวทำงาน ปุ่มบนภาพเขียนว่า “เล่นภาพเคลื่อนไหว” ข้อความและปุ่มจองอยู่บนแผ่นกระจกเหนือภาพพื้นหลัง |
| กด “เล่นภาพเคลื่อนไหว” แล้วโหลดหน้าใหม่ | ภาพเคลื่อนไหวทำงาน 53 รายการ ปุ่มเปลี่ยนเป็น “หยุดภาพเคลื่อนไหว” และหลังโหลดใหม่ยังเล่นอยู่ เพราะเบราว์เซอร์จำค่าที่เลือกไว้ |
| เลื่อนจนสุดหน้า | ภาพโหลดครบ 10 ภาพ ทุกภาพมีคำอธิบายและป้าย “ภาพประกอบ” เบราว์เซอร์เลือกไฟล์ขนาด 1200 px ให้ภาพพื้นหลังสองภาพ และ 600 px ให้ภาพที่เหลือ รวม 282 KB แผนที่ของ Google ขึ้นในกรอบ หน้าไม่ล้นจอ และไม่มี error ใน console |
| กดปุ่ม “จองห้องประชุม” ในแถบชวนจองท้ายหน้า | ไปที่ `#book` ได้หน้าจองห้องประชุมพร้อมฟอร์ม กดย้อนกลับแล้วได้หน้าแรก |
| เปิด `https://devbond.space/` ที่ขนาดมือถือ 375×812 | ส่วนแรกพอดีจอแรกเหนือแถบเมนูล่าง ปุ่ม “จองห้องประชุม” กว้างเต็มแผ่นกระจก (303×52 px) ปุ่มหยุดภาพเคลื่อนไหวสูง 44 px หน้าไม่ล้นจอ และไม่มี error ใน console |

สิ่งที่ตรวจเพิ่มด้วยมือเมื่อ 23 ธ.ค. 2569 หลังขึ้นรุ่น `develop.11` (หน้าแรกแบบกระจกทั้งหน้า เลื่อนแบบนุ่มนวล และสแนปทีละส่วน) โดยไม่เข้าสู่ระบบ ตรวจด้วยเบราว์เซอร์บนเครื่องที่ตั้งค่าให้ลดการเคลื่อนไหว ซึ่งเบราว์เซอร์จำค่า “เล่นภาพเคลื่อนไหว” ไว้จากการตรวจรุ่นก่อน หน้าต่างกว้าง 1007 px สูง 889 px

| ตรวจอะไร | ผล |
| --- | --- |
| เปิด `https://devbond.space/` | `version.json` ตอบรุ่น `develop.11` commit `44f6050` หน้าแรกมีครบ 6 ส่วน แผ่นกระจกรมควัน 6 ชิ้นกับแถบบนของแอปเบลอฉากหลังด้วย `blur(18px) saturate(1.7)` กระจกฝ้า 16 ชิ้นด้วย `blur(20px) saturate(1.5)` ภาพเคลื่อนไหวทำงาน 48 รายการ หน้าไม่ล้นจอ และไม่มี error ใน console |
| กดทางลัด “ขั้นตอนการจอง” ในแถบทางลัดจากต้นหน้า | หน้าเลื่อน 1,619 px ใน 0.93 วินาที ผ่าน 57 ตำแหน่ง เริ่มช้าและจบช้า (ก้าวแรก 1 px ก้าวใหญ่สุด 78 px ก้าวสุดท้าย 1 px) ไม่มีเฟรมใดห่างกันเกิน 16.8 มิลลิวินาที ส่วนหยุดชิดใต้แถบบน หัวข้อได้โฟกัส และแถบทางลัดบอกว่าอยู่ที่ “ขั้นตอนการจอง” |
| หมุนล้อเมาส์ลงหนึ่งครั้งจากต้นหน้า | หน้าเลื่อนไปหยุดที่ส่วนห้องประชุมพอดี (42 ตำแหน่งใน 0.68 วินาที) หมุนแรงครั้งเดียว (ระยะ 300) ไปต่อแค่ส่วนเดียวคือขั้นตอนการจอง และหมุนขึ้นหนึ่งครั้งกลับมาที่ห้องประชุม |
| หมุนล้อเมาส์เหนือแผนที่ของ Google ในส่วนที่ตั้ง | หน้าเลื่อนไปแถบชวนจองท้ายหน้า แผนที่ไม่ซูม เพราะแผ่นใส “คลิกเพื่อเลื่อนหรือซูมแผนที่” คลุมกรอบแผนที่ไว้พอดี (525×545 px) แผนที่จริงขึ้นในกรอบพร้อมหมุด และป้าย “ข้อมูลตัวอย่าง” แสดงอยู่ |
| นับจังหวะเฟรมของหน้า (`requestAnimationFrame`) จุดละ 2 วินาที ที่ต้นหน้า ส่วนห้องประชุม ขั้นตอนการจอง และบรรยากาศ | 60 ครั้งต่อวินาทีทุกจุด ห่างกันมากสุด 17 มิลลิวินาที เป็นค่าของเครื่องนักพัฒนาเครื่องเดียว และวัดงานฝั่งสคริปต์ของหน้า ไม่ได้วัดงานเบลอของการ์ดจอโดยตรง |
| เปิด `https://devbond.space/` ที่ขนาดมือถือ 375×812 แบบจอสัมผัส | ส่วนแรกจบที่ 751 px เหนือแถบเมนูล่าง ปุ่ม “จองห้องประชุม” ขนาด 303×52 px การสแนปเป็นของ CSS (`scroll-snap-type: y` ซึ่งหมายถึงแบบ proximity) ส่วนแรกไม่เป็นจุดสแนป อีก 5 ส่วนสแนปที่ขอบบน แตะ “ขั้นตอน” แล้วแถบทางลัดเกาะอยู่บนสุดของจอ หัวข้อไม่ถูกบัง หน้าไม่ล้นจอ และไม่มี error ใน console |

สิ่งที่ตรวจเพิ่มเมื่อ 23 ธ.ค. 2569 หลังขึ้นรุ่น `develop.21` และ `develop.22` (ใช้ Cloud Firestore) โดยไม่เข้าสู่ระบบ

| ตรวจอะไร | ผล |
| --- | --- |
| ลูกค้าสองเบราว์เซอร์ที่ไม่มีอะไรร่วมกันบน `https://devbond.space` ใช้พื้นที่ทดลองเดียวกัน | ผ่าน 7/7: จองจากเครื่องหนึ่งแล้วอีกเครื่องเห็นว่าไม่ว่างเองโดยไม่เห็นข้อมูลของผู้จอง ปิดแล้วเปิดใหม่การจองยังอยู่ อีกเครื่องค้นหาด้วยรหัสกับเบอร์โทรได้ ยกเลิกจากอีกเครื่องแล้วเครื่องแรกเห็นเอง และไม่มี error ใน console |
| รายการจองที่ชุดทดสอบของ CI สร้างไว้ในฐานข้อมูลจริง (ดูใน Firestore Studio) | สถานะ มัดจำ และประวัติของทั้ง 21 รายการ ทั้งรอบ desktop และมือถือ ตรงกับการรันชุดเดียวกันในเครื่องที่ผ่านครบ มีทั้งยืนยันพร้อมรับมัดจำ เช็กอิน ปฏิเสธ ไม่มาตามนัด ปล่อยห้อง บันทึกการจองจาก LINE ส่งเรื่องให้เจ้าของร้าน และเจ้าของร้านตัดสิน เส้นทางของพนักงานจึงทำงานกับกติกาบนฐานข้อมูลจริง |
| เปิด `https://devbond.space/#book` ด้วยเบราว์เซอร์ที่เคยเปิดเว็บรุ่น `develop.11` | ท้ายหน้าบอกว่ารายการจองอยู่ในฐานข้อมูลเดียวกันทุกอุปกรณ์ รายการจองชุดเก่าใน localStorage ถูกลบ และไม่มี error ใน console |

## แก้ปัญหาเบื้องต้น

| อาการ | สาเหตุที่เป็นไปได้ | วิธีตรวจ |
| --- | --- | --- |
| เปิดเว็บแล้วได้หน้า Site Not Found | ต้นทางบน Firebase Hosting ยังไม่มี release หรือถูกปิดด้วย `hosting:disable` (พบจริงก่อนขึ้น release แรก) | ดูรายการ release ในหน้า Hosting ของ Firebase console แล้วขึ้นรุ่นใหม่ |
| `devbond.space` ตอบข้อความ `Bad Gateway` (502) | Worker ติดต่อ Firebase Hosting ไม่ได้ | เปิด <https://debondspace.web.app> โดยตรง ถ้าเปิดไม่ได้เช่นกัน ปัญหาอยู่ที่ต้นทาง |
| `devbond.space` ขึ้นหน้า Error 1027 ของ Cloudflare | Worker รับครบโควตา 100,000 คำขอต่อวันของแผน Free | ดูจำนวนคำขอที่หน้า Workers & Pages ของ Cloudflare โควตานับใหม่ตอน 07:00 น. เวลาไทย ระหว่างนั้นเว็บยังเปิดได้ที่ `debondspace.web.app` |
| `wrangler deploy` แจ้งว่ายังไม่ได้เข้าสู่ระบบหรือไม่มีสิทธิ์ | ออกจากระบบไปแล้ว หรือเข้าสู่ระบบด้วยสิทธิ์ไม่ครบ | เข้าสู่ระบบใหม่ด้วยคำสั่งในขั้นที่ 5 ข้อ 2 แล้วดูสิทธิ์ด้วย `npx wrangler@3.114.17 whoami` |
| งาน `deploy` ถูกข้าม | ยังไม่ได้ตั้ง `FIREBASE_PROJECT_ID` หรือรอบนั้นไม่ได้มาจาก branch หลักของ repo | ดูตัวแปรของ repo และ branch ของรอบนั้น |
| งาน `deploy` หยุดที่ขั้นตรวจกติกาของฐานข้อมูล | ยังไม่ได้ publish `firestore.rules` ของ commit นั้น | ทำตามหัวข้อ [แก้กติกาแล้วทำอย่างไร](database.md#แก้กติกาแล้วทำอย่างไร) แล้วกด Re-run failed jobs |
| หน้าเว็บเปิดได้แต่ขึ้นว่าเชื่อมต่อหรือโหลดข้อมูลการจองไม่สำเร็จ | เครือข่ายของผู้ใช้บล็อก `firestore.googleapis.com` หรือค่าตั้งของฐานข้อมูลเปลี่ยนไป | ดูตาราง [แก้ปัญหาเบื้องต้น](database.md#แก้ปัญหาเบื้องต้น) ใน database.md |
| ขั้นยืนยันตัวกับ Google Cloud ไม่ผ่าน | ค่า `GCP_WORKLOAD_IDENTITY_PROVIDER` ไม่ตรง ชื่อ repo ไม่ตรงกับเงื่อนไขของ provider (เช่น หลังย้ายหรือเปลี่ยนชื่อ repo) หรือเพิ่งแก้สิทธิ์ ซึ่งอาจใช้เวลาถึง 5 นาทีกว่าจะมีผล | เทียบค่ากับขั้นที่ 2 และ 3 แล้วกด Re-run jobs |
| ขั้น `firebase deploy` แจ้งว่าไม่มีสิทธิ์ | service account ขาดบทบาท หรือ API ยังไม่เปิด | ดูบทบาทของ `github-deploy` ที่หน้า IAM และสถานะ API ตามขั้นที่ 2 |
| ขั้นตรวจหลังขึ้นระบบรอแล้วแจ้งว่าเว็บยังเป็น commit เก่า | release ใหม่ไม่ได้ขึ้น หรือ `SITE_URL` ชี้ไปที่อยู่อื่นที่ไม่ใช่เว็บนี้ | ดู log ของขั้น `firebase deploy` และค่า `SITE_URL` แล้วเทียบ `version.json` ของ `devbond.space` กับของ `debondspace.web.app` |
| ชุดทดสอบหน้าจอแจ้ง error เรื่อง Content Security Policy | มี script ถูกแทรกเพิ่มระหว่างทางจากแหล่งที่ CSP ยังไม่อนุญาต (เช่น เปิดฟีเจอร์อื่นของ Cloudflare ที่แทรก script ลงหน้าเว็บ ส่วน Web Analytics อนุญาตไว้แล้ว) หรือเว็บเริ่มโหลดไฟล์จากแหล่งใหม่ (ภาพ `cleardot.gif` จาก `www.google.com` ระหว่างที่เน็ตหลุดเป็นเรื่องปกติ ดูหัวข้อความปลอดภัยพื้นฐาน) | เพิ่มแหล่งที่อนุญาตใน `firebase.json` แล้วให้ CI ตรวจกับตัวจำลองก่อน |
| แผนที่ในหน้าแรกไม่ขึ้น (เห็นข้อความ “กำลังโหลดแผนที่” ค้าง หรือกรอบว่าง) | CSP ไม่มี `frame-src https://www.google.com` แล้ว (ชุดทดสอบจะไม่ผ่านที่รายการของส่วนที่ตั้ง) เครือข่ายของผู้ใช้บล็อก Google หรือ Google เลิกรองรับที่อยู่แบบ `maps?q=…&output=embed` ซึ่งเป็นรูปแบบที่ไม่ต้องใช้ key และตอนนี้ตอบ 301 ไปยังหน้าแผนที่แบบฝัง | ดู error ใน console ของเบราว์เซอร์ และเปิดที่อยู่ของกรอบ (`mapEmbedUrl` ใน `src/data/shop.ts`) โดยตรง ถ้า Google เลิกรองรับ ให้เปลี่ยนไปใช้โค้ดฝังจากเมนู Share ของ Google Maps หรือ Maps Embed API (ต้องมี API key) ระหว่างนั้นปุ่ม “เปิดใน Google Maps” และ “ขอเส้นทาง” ยังใช้ได้ |

## อ้างอิง

- [Deploy to Firebase Hosting](https://firebase.google.com/docs/hosting/quickstart) และ [Configure Hosting behavior](https://firebase.google.com/docs/hosting/full-config)
- [Manage live & preview channels, releases, and versions](https://firebase.google.com/docs/hosting/manage-hosting-resources) (การย้อนรุ่นและจำนวน release ที่เก็บ)
- [Firebase pricing](https://firebase.google.com/pricing)
- [google-github-actions/auth](https://github.com/google-github-actions/auth) (Workload Identity Federation สำหรับ GitHub Actions)
- [Cloudflare Workers: Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) (DNS record และใบรับรองที่ Cloudflare สร้างให้)
- [Cloudflare Workers: Limits](https://developers.cloudflare.com/workers/platform/limits/) (โควตาของแผน Free และ Error 1027)
- [Cloudflare Workers: Rollbacks](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)
- [Wrangler commands](https://developers.cloudflare.com/workers/wrangler/commands/) (`login --scopes`, `deploy`, `logout`)
- [Cloudflare Web Analytics: Get started](https://developers.cloudflare.com/web-analytics/get-started/) และ [About](https://developers.cloudflare.com/web-analytics/about/) (script ที่แทรกให้เองเป็นค่าเริ่มต้น และข้อมูลที่เก็บ)
- [Google Maps URLs](https://developers.google.com/maps/documentation/urls/get-started) (รูปแบบลิงก์ “เปิดใน Google Maps” และ “ขอเส้นทาง” ที่ใช้ `api=1`)
