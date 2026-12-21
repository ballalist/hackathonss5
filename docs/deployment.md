# คู่มือขึ้นระบบ (deploy) เว็บจองห้องประชุม SPACEBAR

เอกสารนี้อธิบายวิธีนำเว็บจาก repo นี้ขึ้นให้เปิดได้ที่ `https://devbond.space` บนเครื่อง free tier โดยมี Cloudflare กั้นด้านหน้า ครอบคลุมการตั้งค่าครั้งแรก ตัวแปร environment คำสั่งดูแลระบบ CI/CD และการตรวจหลังขึ้นระบบ

## ภาพรวม

```mermaid
flowchart LR
    U["ผู้ใช้"] -- "HTTPS 443" --> CF["Cloudflare<br/>DNS · HTTPS · proxy"]
    CF -- "ผ่าน tunnel" --> CFD
    subgraph HOST["เครื่อง host (VM free tier + Docker)"]
        CFD["cloudflared"] -- "http://web:8080" --> WEB["nginx<br/>ไฟล์เว็บ static"]
        TIMER["systemd timer<br/>update.sh ทุก 1 นาที"]
    end
    GH["GitHub Actions<br/>ตรวจโค้ด · build · ทดสอบ"] -- "push image" --> REG["GitHub Container Registry<br/>tag stable และ tag ตาม commit"]
    TIMER -- "pull tag stable" --> REG
    GH -. "ทดสอบเว็บจริงหลังขึ้นระบบ" .-> CF
```

- เว็บเป็นไฟล์ static (Vite build) ไม่มี backend จึงใช้ nginx ตัวเดียวเสิร์ฟ
- ผู้ใช้เข้าทาง Cloudflare เท่านั้น เครื่อง host ไม่เปิด port เว็บรับจากอินเทอร์เน็ตเลย `cloudflared` บนเครื่องเป็นฝ่ายต่อออกไปหา Cloudflare แล้วรับคำขอกลับมาทางท่อนั้น (Cloudflare Tunnel)
- การขึ้น release เป็นแบบเครื่อง host ดึงเอง: GitHub Actions เผยแพร่ image แล้วเครื่อง host ดึง tag `stable` ไปรันทุก 1 นาที GitHub จึงไม่ต้องถือกุญแจ SSH หรือความลับของเครื่อง host

| ส่วน | หน้าที่ | ไฟล์ใน repo |
| --- | --- | --- |
| image ของเว็บ | build เว็บแล้วใส่ใน nginx ที่ไม่ได้รันด้วย root | [`Dockerfile`](../Dockerfile), [`deploy/nginx/`](../deploy/nginx) |
| ระบบบนเครื่อง host | รัน nginx กับ cloudflared และตามรุ่นล่าสุดเอง | [`deploy/server/`](../deploy/server) |
| CI/CD | ตรวจโค้ด สร้าง release ตรวจเว็บจริง | [`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) |
| ตรวจหลังขึ้นระบบ | ตรวจด้วยคำขอ HTTP และเดินตามการใช้งานจริงบนเบราว์เซอร์ | [`scripts/postdeploy-check.mjs`](../scripts/postdeploy-check.mjs), [`scripts/ui-smoke.mjs`](../scripts/ui-smoke.mjs) |

## สถานะ ณ วันที่ 22 ธันวาคม 2569

| ส่วน | สถานะ |
| --- | --- |
| image ของเว็บและ nginx config | ทดสอบในเครื่องแล้ว: รัน container ด้วยข้อจำกัดชุดเดียวกับบนเครื่อง host ตรวจ HTTP ผ่าน 12/12 และทดสอบหน้าจอผ่าน 86/86 |
| สคริปต์บนเครื่อง host | ทดสอบกับ Docker ในเครื่องด้วย registry จำลอง: เริ่มครั้งแรก ขึ้น release ใหม่ ย้อนรุ่น และกลับมาเองหลังถูกหยุด (ยังไม่ได้ลองบน VM จริงและ systemd) |
| โดเมน Cloudflare และเครื่อง host | ยังไม่ได้ตั้งค่า ทำตามขั้นที่ 1–4 ด้านล่าง |
| ผลตรวจบนเว็บจริง | ยังไม่มี จะอยู่ที่ `docs/postdeploy/` เมื่อเว็บขึ้นแล้ว |

## สิ่งที่ต้องมี

- โดเมน `devbond.space` (จดไว้ที่ GoDaddy)
- บัญชี Cloudflare แผน Free
- เครื่อง Linux 1 เครื่องที่ต่ออินเทอร์เน็ตขาออกได้ (Debian 12 หรือ 13) ตัวอย่างในเอกสารนี้ใช้ Google Cloud Free Tier
- repo นี้บน GitHub เพื่อใช้ GitHub Actions และ GitHub Container Registry

## ขั้นที่ 1 ย้าย DNS ของโดเมนมาที่ Cloudflare

1. ใน Cloudflare dashboard เพิ่มโดเมน `devbond.space` แล้วเลือกแผน Free
2. Cloudflare จะให้ชื่อ nameserver มา 2 ชื่อ ไปที่หน้าจัดการ DNS ของโดเมนใน GoDaddy แล้วเปลี่ยน nameserver เป็น 2 ชื่อนั้น (โดเมนนี้ไม่ได้เปิด DNSSEC จึงไม่ต้องปิดก่อน)
3. รอจน Cloudflare แสดงว่าโดเมน Active ซึ่งอาจใช้เวลาถึง 24 ชั่วโมง
4. ถ้า Cloudflare นำเข้า DNS record ของ `devbond.space` มาจาก GoDaddy (เช่น record ของหน้า parking) ให้ลบออก ไม่เช่นนั้นขั้นที่ 3 จะสร้าง record ของ tunnel ไม่ได้
5. ที่ SSL/TLS > Edge Certificates เปิด **Always Use HTTPS** และตั้ง Minimum TLS Version เป็น 1.2

## ขั้นที่ 2 เตรียมเครื่อง host

เครื่องต้องมีเพียง Docker และออกอินเทอร์เน็ตได้ ไม่ต้องเปิด port ขาเข้าสำหรับเว็บ

ตัวอย่าง Google Cloud Free Tier (ตรวจเงื่อนไขจากหน้าเว็บของ Google Cloud เมื่อ 22 ธ.ค. 2569)

| ค่า | ที่ใช้ |
| --- | --- |
| Machine type | `e2-micro` |
| Region | `us-west1` (หรือ `us-central1`, `us-east1`) ซึ่งเป็น region ที่อยู่ใน free tier |
| Boot disk | Debian 12 หรือ 13 ชนิด Standard persistent disk ไม่เกิน 30 GB |
| Firewall | ไม่ติ๊ก Allow HTTP traffic และ Allow HTTPS traffic |

ข้อควรรู้: หน้า free tier ไม่ได้ระบุว่า external IPv4 ของ VM ฟรี หน้าราคาเครือข่ายคิดประมาณ 0.005 ดอลลาร์ต่อชั่วโมง ซึ่งช่วงทดลองใช้ถูกหักจากเครดิต 300 ดอลลาร์ที่ได้ตอนสมัคร

ติดตั้ง Docker ตาม[คู่มือทางการสำหรับ Debian](https://docs.docker.com/engine/install/debian/)

```bash
sudo apt update
sudo apt install ca-certificates curl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

sudo tee /etc/apt/sources.list.d/docker.sources <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Architectures: $(dpkg --print-architecture)
Signed-By: /etc/apt/keyrings/docker.asc
EOF

sudo apt update
sudo apt install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo docker run --rm hello-world
```

## ขั้นที่ 3 สร้าง Cloudflare Tunnel

1. ใน Cloudflare dashboard ไปที่ Networking > Tunnels แล้วสร้าง tunnel ใหม่ ตั้งชื่อ `ss4-bond`
2. หน้าติดตั้ง connector จะแสดงคำสั่งที่มี token (ข้อความยาวที่ขึ้นต้นด้วย `eyJ`) คัดลอกเฉพาะ token เก็บไว้ใช้ในขั้นที่ 4 ไม่ต้องรันคำสั่งนั้น เพราะ `compose.yaml` รัน cloudflared ให้อยู่แล้ว
3. ที่แท็บ Routes ของ tunnel เพิ่ม route แบบ Published application
   - Domain: `devbond.space` (ไม่ใส่ subdomain)
   - Service URL: `http://web:8080`

`web` คือชื่อ service ของ nginx ใน `compose.yaml` ซึ่ง cloudflared เรียกได้เพราะอยู่ในเครือข่าย Docker เดียวกัน Cloudflare จะสร้าง DNS record ของโดเมนให้ชี้เข้า tunnel เอง

token ของ tunnel เป็นความลับ ใครได้ไปจะรับคำขอของโดเมนนี้แทนเครื่องเราได้ ห้ามใส่ใน repo หรือส่งในแชต

## ขั้นที่ 4 ติดตั้งระบบบนเครื่อง host

1. นำไฟล์ทั้งหมดในโฟลเดอร์ [`deploy/server`](../deploy/server) ขึ้นไปไว้บนเครื่อง (รวม `.env.example`) เช่น อัปโหลดจากหน้าต่าง SSH ของ cloud console หรือ `git clone` repo นี้
2. ติดตั้งไฟล์และเปิดตัวตรวจ release

   ```bash
   sudo sh install.sh
   ```

   สคริปต์วางไฟล์ไว้ที่ `/opt/ss4-bond` สร้าง `.env` จากไฟล์ตัวอย่าง (สิทธิ์ 600) และเปิด `ss4-bond-update.timer`
3. ใส่ token จากขั้นที่ 3

   ```bash
   sudo nano /opt/ss4-bond/.env
   ```

4. ถ้า package ของ image ใน GitHub ยังเป็น private ให้เครื่องเข้าสู่ระบบ registry ก่อน โดยใช้ personal access token (classic) ที่มีสิทธิ์ `read:packages` อย่างเดียวเป็นรหัสผ่าน (ถ้า package เป็น public ข้ามข้อนี้)

   ```bash
   sudo docker login ghcr.io --username <ชื่อผู้ใช้ GitHub>
   ```

5. เริ่มระบบทันทีโดยไม่ต้องรอรอบของ timer

   ```bash
   sudo /opt/ss4-bond/update.sh
   ```

6. ตรวจว่า container ทั้งสองขึ้นแล้ว จากนั้นเปิด `https://devbond.space`

   ```bash
   sudo docker compose --project-directory /opt/ss4-bond ps
   ```

## ตัวแปร environment

| ตัวแปร | ตั้งที่ไหน | ความหมาย | เป็นความลับ |
| --- | --- | --- | --- |
| `TUNNEL_TOKEN` | `/opt/ss4-bond/.env` บนเครื่อง host | token ที่ cloudflared ใช้ต่อ Cloudflare Tunnel | ใช่ |
| `WEB_IMAGE` | `/opt/ss4-bond/.env` บนเครื่อง host | image ที่จะรัน ปกติคือ `ghcr.io/ballalist/hackathonss5:stable` | ไม่ |
| `APP_VERSION`, `APP_COMMIT`, `APP_BUILT_AT` | ตอน build (CI ส่งให้เป็น build argument) | ข้อมูลรุ่นที่เขียนลง `version.json` ของเว็บ | ไม่ |
| `SITE_URL` | ตัวแปรของ repo ใน GitHub (Settings > Secrets and variables > Actions > Variables) | ที่อยู่เว็บจริงที่ CI ใช้ตรวจหลังขึ้นระบบ เช่น `https://devbond.space` ถ้ายังไม่ตั้ง งาน deploy จะถูกข้าม | ไม่ |
| `TARGET_URL`, `EXPECT_COMMIT`, `BROWSER_PATH` | shell ของผู้รันชุดทดสอบ | เป้าหมายและตัวเลือกของชุดทดสอบ (ใส่เป็นตัวเลือกของคำสั่งแทนได้) | ไม่ |

ไฟล์ตัวอย่างอยู่ที่ [`.env.example`](../.env.example) และ [`deploy/server/.env.example`](../deploy/server/.env.example) ไฟล์ `.env` จริงถูก git เมินด้วย `.gitignore` ฝั่ง GitHub Actions ไม่มีความลับที่ต้องตั้งเอง workflow ใช้ `GITHUB_TOKEN` ที่ GitHub ออกให้แต่ละรอบ

## คำสั่งดูแลระบบ

รันบนเครื่อง host ที่โฟลเดอร์ `/opt/ss4-bond`

| ต้องการ | คำสั่ง |
| --- | --- |
| ดูสถานะ container | `sudo docker compose ps` |
| ดู log ของเว็บ / ของ tunnel | `sudo docker compose logs --tail 100 web` / `sudo docker compose logs --tail 100 cloudflared` |
| เริ่มระบบ หรือขึ้น release ล่าสุดทันที | `sudo ./update.sh` |
| restart เว็บ / tunnel | `sudo docker compose restart web` / `sudo docker compose restart cloudflared` |
| หยุดระบบ | `sudo systemctl stop ss4-bond-update.timer && sudo docker compose down` |
| เปิดระบบหลังหยุด | `sudo systemctl start ss4-bond-update.timer && sudo ./update.sh` |
| ดูประวัติการขึ้น release | `sudo journalctl -u ss4-bond-update.service --since today` |
| ดูว่ารุ่นไหนขึ้นอยู่ | เปิด `https://devbond.space/version.json` |

`update.sh` สั่งซ้ำได้เสมอ ถ้า image และค่าใน `.env` ไม่เปลี่ยน container เดิมจะรันต่อโดยไม่สะดุด timer เรียกสคริปต์นี้ทุก 1 นาที ระบบจึงกลับมาเองถ้า container ถูกหยุด การหยุดระบบจริงจึงต้องหยุด timer ด้วย หลังเครื่อง reboot Docker จะเปิด container กลับมาเอง (`restart: unless-stopped`) และ timer เริ่มทำงานต่อ

ย้อนรุ่น

1. แก้ `WEB_IMAGE` ใน `/opt/ss4-bond/.env` ให้ชี้ tag ของ commit ที่ต้องการ เช่น `ghcr.io/ballalist/hackathonss5:<commit sha เต็ม>`
2. รัน `sudo ./update.sh`
3. เมื่อแก้ปัญหาแล้ว เปลี่ยนกลับเป็น tag `stable` เพื่อให้เครื่องตาม release ใหม่ต่อ

## Port และ firewall

| ทิศทาง | Port | ใช้ทำอะไร | เปิดให้ |
| --- | --- | --- | --- |
| ขาเข้า | 80, 443 | ไม่ได้ใช้ ผู้ใช้เข้าทาง Cloudflare | ไม่เปิด |
| ขาเข้า | 22 | SSH สำหรับดูแลเครื่อง | เฉพาะผู้ดูแล ควรจำกัดต้นทาง (บน Google Cloud จำกัดเป็นช่วงของ Identity-Aware Proxy `35.235.240.0/20` แล้วเข้าด้วยปุ่ม SSH ใน console) |
| ขาออก | 7844 (TCP และ UDP) | cloudflared ต่อไป Cloudflare | อนุญาต |
| ขาออก | 443 | ดึง image จาก `ghcr.io` และอัปเดตแพ็กเกจของเครื่อง | อนุญาต |
| ภายใน Docker | 8080 | cloudflared เรียก nginx | ไม่ publish ออกนอกเครื่อง |

## ความปลอดภัยพื้นฐาน

- **ไม่มีความลับใน repo** ความลับเดียวของระบบคือ `TUNNEL_TOKEN` ซึ่งอยู่ใน `.env` บนเครื่อง host เท่านั้น (สิทธิ์ 600 เจ้าของคือ root) ไฟล์ตัวอย่างใน repo ใส่ค่าแทนที่ไว้
- **HTTPS** Cloudflare ออกใบรับรองและรับ HTTPS ให้ เปิด Always Use HTTPS เพื่อส่งต่อ `http://` ไป `https://` และเว็บส่ง header HSTS
- **เปิดเฉพาะ port ที่จำเป็น** ไม่มี port เว็บขาเข้า nginx ฟังเฉพาะในเครือข่าย Docker
- **container ถูกจำกัดสิทธิ์** nginx ไม่ได้รันด้วย root ระบบไฟล์อ่านอย่างเดียว ตัด Linux capability ทั้งหมด และห้ามเพิ่มสิทธิ์ (`no-new-privileges`)
- **header ความปลอดภัย** Content-Security-Policy จำกัดให้โหลดเฉพาะไฟล์ของเว็บเองกับฟอนต์จาก Google Fonts พร้อม `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` และไม่เปิดเผยรุ่นของ nginx (ดู [`deploy/nginx/security-headers.conf`](../deploy/nginx/security-headers.conf))
- **สิทธิ์ของ CI น้อยที่สุด** workflow อ่าน repo ได้อย่างเดียว มีเพียงงาน release ที่เขียน package ได้

ข้อจำกัดที่ยังอยู่ตามขอบเขตของต้นแบบ Season 4: เว็บไม่มีการเข้าสู่ระบบ หน้าพนักงานจึงเปิดได้ทุกคน และข้อมูลการจองเก็บในเบราว์เซอร์ของแต่ละคน ไม่มีข้อมูลจริงของลูกค้าบนเครื่อง host

## CI/CD

workflow [`ci-cd.yml`](../.github/workflows/ci-cd.yml) ทำงานเมื่อ push ขึ้น `develop` หรือ `main` เมื่อเปิด pull request และสั่งเองได้จากหน้า Actions

| งาน | ทำเมื่อ | ทำอะไร |
| --- | --- | --- |
| ตรวจโค้ดและทดสอบ | ทุกครั้ง | `npm ci` ตรวจ type รัน unit test build แล้วทดสอบหน้าจอบน Chrome ที่ขนาด desktop และมือถือ เก็บรายงานกับภาพหน้าจอเป็น artifact `ui-test-results` |
| สร้าง image และเผยแพร่ release | push ขึ้น branch หลักของ repo และงานแรกผ่าน | build image รัน container แล้วตรวจ HTTP และทดสอบหน้าจอซ้ำกับ container นั้น (ภายใต้ header ความปลอดภัยชุดจริง) ผ่านแล้วจึง push ขึ้น GitHub Container Registry เป็น tag ตาม commit และ tag `stable` |
| ขึ้นระบบและตรวจเว็บจริง | ตั้งตัวแปร `SITE_URL` แล้ว และงานที่สองผ่าน | รอจน `version.json` ของเว็บจริงรายงาน commit นี้ (เครื่อง host ดึง tag `stable` เองภายใน 1 นาที) แล้วตรวจ HTTP และทดสอบหน้าจอบนเว็บจริง เก็บผลเป็น artifact `postdeploy-results` |

ตั้งค่า repo ครั้งเดียว

- ตัวแปร `SITE_URL` = `https://devbond.space` (ตั้งเมื่อเว็บขึ้นแล้ว ก่อนหน้านั้นงานที่สามจะถูกข้าม)
- ให้เครื่อง host ดึง image ได้: เปลี่ยน package เป็น public หรือให้เครื่อง `docker login` ตามขั้นที่ 4 ข้อ 4 image มีเพียงไฟล์เว็บที่ผู้เข้าชมโหลดได้อยู่แล้วกับ config ของ nginx (ข้อควรรู้: GitHub ไม่ให้เปลี่ยน package ที่เป็น public กลับเป็น private)

ย้อนรุ่นผ่าน CI ได้ด้วยการกด Re-run all jobs ที่รอบของ commit ที่ต้องการ งาน release จะชี้ tag `stable` กลับไปที่ commit นั้น

## ตรวจหลังขึ้นระบบ

รันจากเครื่องไหนก็ได้ที่ clone repo นี้และมี Node.js 18 ขึ้นไปกับ Chrome หรือ Edge

```bash
npm ci
npm run check:deploy -- --url https://devbond.space --report docs/postdeploy/http-check-results.md
npm run test:ui:deployed -- --url https://devbond.space
```

| คำสั่ง | ตรวจอะไร | ผลอยู่ที่ |
| --- | --- | --- |
| `check:deploy` | 13 รายการ: หน้าแรกและไฟล์ประกอบโหลดได้ รุ่นที่ขึ้นอยู่ จุดตรวจความพร้อม เส้นทางที่ไม่มีตอบ 404 การส่งต่อไป HTTPS และ header ของคำตอบ 7 รายการ (เช่น HSTS และ CSP) | `docs/postdeploy/http-check-results.md` |
| `test:ui:deployed` | 43 รายการต่อขนาดจอ (desktop และมือถือ): ค้นหาและจองห้อง ข้อความแจ้งเมื่อกรอกผิดกติกา การจองซ้อน รายการจองของลูกค้า หน้าพนักงาน หน้ากติกา หน้าไม่ล้นจอ การเข้าถึง (axe-core) และไม่มี error ใน console | `docs/postdeploy/ui-test-results.md` และ `docs/postdeploy/screenshots/` |

ชุดทดสอบหน้าจอเป็นชุดเดียวกับที่ใช้ตรวจต้นแบบ Season 4 ([ผลกับไฟล์ที่ build ในเครื่อง](ui-test-results.md)) ข้อมูลของเว็บเก็บในเบราว์เซอร์ที่ใช้ทดสอบเท่านั้น การทดสอบเว็บจริงจึงไม่ทิ้งรายการจองไว้ให้ผู้ใช้อื่นเห็น

ถ้าเปิด Bot Fight Mode ของ Cloudflare คำขอจากเครื่องของ CI อาจถูกกันไว้ ให้รันสองคำสั่งนี้จากเครื่องของตัวเองแทน

## แก้ปัญหาเบื้องต้น

| อาการ | สาเหตุที่พบบ่อย | วิธีตรวจ |
| --- | --- | --- |
| เปิดเว็บแล้วได้ Cloudflare error 1033 | cloudflared ไม่ได้ต่อกับ Cloudflare เช่น token ผิดหรือ container ไม่ได้รัน | `sudo docker compose logs --tail 50 cloudflared` |
| เปิดเว็บแล้วได้ 502 Bad Gateway | Service URL ของ route ไม่ใช่ `http://web:8080` หรือ container `web` ยังไม่ healthy | `sudo docker compose ps` |
| `update.sh` แจ้ง `denied` หรือ `unauthorized` ตอนดึง image | package ยังเป็น private และเครื่องยังไม่ได้ `docker login` | ขั้นที่ 4 ข้อ 4 |
| งาน deploy ใน CI รอแล้วแจ้งว่าเว็บยังเป็น commit เก่า | เครื่อง host ดึง image ไม่ได้ หรือ timer ไม่ทำงาน | `sudo journalctl -u ss4-bond-update.service -n 30` และ `systemctl status ss4-bond-update.timer` |
| ชุดทดสอบหน้าจอแจ้ง error ใน console เรื่อง Content Security Policy | Cloudflare แทรก script เพิ่ม (เช่น Rocket Loader) | ปิดฟีเจอร์นั้น หรือเพิ่มแหล่งที่อนุญาตใน `deploy/nginx/security-headers.conf` |
