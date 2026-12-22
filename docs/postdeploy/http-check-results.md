# ผลตรวจเว็บหลังขึ้นระบบด้วยคำขอ HTTP

ไฟล์นี้สร้างโดย `npm run check:deploy` (scripts/postdeploy-check.mjs) อย่าแก้ด้วยมือ รันใหม่แล้วไฟล์จะถูกเขียนทับ

- ตรวจเมื่อ: 2026-12-22 18:05 น. (เวลาไทย)
- เว็บที่ตรวจ: https://devbond.space/
- รุ่นที่ขึ้นอยู่: version develop.9 · commit 0694c6e77de344129c1ce8f352c99d6b8ce701f5 · build 2026-12-22T11:01:56.248Z
- ผล: ผ่าน 13/13 รายการ

| # | รายการตรวจ | ผล | รายละเอียด |
| --- | --- | --- | --- |
| 1 | หน้าแรกเปิดได้ และเป็นหน้าเว็บจองห้อง SPACEBAR | ✓ ผ่าน | HTTP 200 · 1813 ตัวอักษร |
| 2 | ไฟล์ script และ style ที่หน้าแรกอ้างถึงโหลดได้ และเก็บ cache ได้ยาว | ✓ ผ่าน | index-Yj0xqmqt.js, index-8a7dEkou.css |
| 3 | รุ่นที่ขึ้นอยู่ตรงกับ commit 0694c6e | ✓ ผ่าน | version develop.9 · commit 0694c6e · build 2026-12-22T11:01:56.248Z |
| 4 | ข้อมูลรุ่นไม่ถูกเก็บ cache ขั้นตรวจจึงเห็นรุ่นที่ขึ้นอยู่จริง | ✓ ผ่าน | cache-control: no-store |
| 5 | เส้นทางที่ไม่มีอยู่ตอบ 404 ไม่ส่งหน้าอื่นมาแทน | ✓ ผ่าน | — |
| 6 | เข้าด้วย http:// แล้วถูกส่งต่อไป https:// | ✓ ผ่าน | HTTP 301 → https://devbond.space/ |
| 7 | บังคับใช้ HTTPS ในครั้งถัดไป (HSTS) | ✓ ผ่าน | strict-transport-security: max-age=15552000 |
| 8 | จำกัดแหล่งที่หน้าเว็บโหลดได้ (CSP) | ✓ ผ่าน | content-security-policy: default-src 'self'; script-src 'self' https://static.cloudflareinsight |
| 9 | ห้ามเบราว์เซอร์เดาชนิดไฟล์เอง | ✓ ผ่าน | x-content-type-options: nosniff |
| 10 | ห้ามนำหน้าเว็บไปฝังในเว็บอื่น | ✓ ผ่าน | x-frame-options: DENY |
| 11 | ไม่ส่งที่อยู่หน้าเต็มไปให้เว็บอื่น | ✓ ผ่าน | referrer-policy: strict-origin-when-cross-origin |
| 12 | หน้าแรกไม่ค้างรุ่นเก่าใน cache | ✓ ผ่าน | cache-control: no-cache |
| 13 | ไม่เปิดเผยรุ่นของเว็บเซิร์ฟเวอร์ | ✓ ผ่าน | server: cloudflare |
