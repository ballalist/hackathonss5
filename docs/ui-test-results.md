# ผลทดสอบหน้าจอบนเบราว์เซอร์จริง

ไฟล์นี้สร้างโดย `npm run test:ui` (scripts/ui-smoke.mjs) อย่าแก้ด้วยมือ รันใหม่แล้วไฟล์และภาพจะถูกเขียนทับ

- รันเมื่อ: 2026-12-22 15:29 น. (เวลาไทย)
- เบราว์เซอร์: Chrome/159.0.8154.110 (headless)
- ทดสอบกับไฟล์ที่ build แล้วใน `dist/` ของ repo นี้
- เวลาร้านจำลอง: 2026-12-19 14:50 น. (วันเสาร์ ร้านเปิด) ข้อมูลเริ่มจากรายการตัวอย่างชุดใหม่ทุกรอบ

## สรุป

| ขนาดจอ | รายการตรวจที่ผ่าน | หน้าที่ตรวจโครง | ล้นจอมากสุด | ข้อบกพร่องจาก axe | ภาพหน้าจอ |
| --- | --- | --- | --- | --- | --- |
| Desktop 1280×800 | 47/47 | 22 | 0px | 0 | 17 |
| มือถือ 375×812 | 47/47 | 22 | 0px | 0 | 17 |

## รายการตรวจ

เดินตามเส้นทางใช้งานจริงด้วยการคลิกและพิมพ์: ลูกค้าค้นหาและจองห้อง → พนักงานเข้าสู่ระบบแล้วจัดการรายการ → เจ้าของร้านเข้าสู่ระบบแล้วตัดสิน → ลูกค้าเห็นผล

| # | รายการตรวจ | Desktop 1280×800 | มือถือ 375×812 |
| --- | --- | --- | --- |
| 1 | เปิดหน้าจอง: เห็นสถานะกำลังโหลด แล้วได้รายการห้อง | ✓ ผ่าน | ✓ ผ่าน |
| 2 | คีย์บอร์ด: ปุ่มข้ามไปเนื้อหาหลักรับโฟกัสแรก มองเห็นได้ มีกรอบโฟกัส และพาไปที่เนื้อหา | ✓ ผ่าน | ✓ ผ่าน |
| 3 | ยังไม่มีการจอง: หน้าการจองของฉันบอกสถานะว่างและมีปุ่มไปจอง | ✓ ผ่าน | ✓ ผ่าน |
| 4 | วันปิดร้าน: ชิปวันจันทร์เลือกไม่ได้ และเลือกจากปฏิทินได้ข้อความแจ้ง | ✓ ผ่าน | ✓ ผ่าน |
| 5 | จองล่วงหน้าเกิน 30 วัน: แจ้งวันสุดท้ายที่จองได้ | ✓ ผ่าน | ✓ ผ่าน |
| 6 | วันที่ผ่านมาแล้ว: แจ้งให้เลือกวันนี้หรือวันถัดไป | ✓ ผ่าน | ✓ ผ่าน |
| 7 | เวลาเริ่มและระยะเวลา: เลือกได้เฉพาะรอบ 30 นาทีในเวลาเปิดร้าน 1–4 ชม. และเวลาที่ผ่านแล้วของวันนี้ถูกปิด | ✓ ผ่าน | ✓ ผ่าน |
| 8 | เวลาสิ้นสุดเกินเวลาปิดร้าน: แจ้งใต้ช่องระยะเวลาพร้อมวิธีแก้ | ✓ ผ่าน | ✓ ผ่าน |
| 9 | เวลาชนและเวลาเตรียมห้อง: ห้องขึ้นไม่ว่างพร้อมเหตุผล และบอกเมื่อไม่มีห้องว่างเลย | ✓ ผ่าน | ✓ ผ่าน |
| 10 | จำนวนคนเกินความจุ: ห้องเล็กขึ้นไม่ว่าง และเกินห้องใหญ่สุดมีข้อความแจ้ง | ✓ ผ่าน | ✓ ผ่าน |
| 11 | ค้นหาห้อง: เห็นห้องว่างและไม่ว่าง ราคา มัดจำ และเวลาเริ่มอื่นที่แนะนำ | ✓ ผ่าน | ✓ ผ่าน |
| 12 | เลือกห้อง: ไปขั้นกรอกข้อมูล โฟกัสย้ายไปหัวข้อของขั้น และเห็นสรุปราคากับมัดจำ | ✓ ผ่าน | ✓ ผ่าน |
| 13 | ส่งฟอร์มว่าง: สรุปข้อผิดพลาด ลิงก์พาไปช่องที่ผิด และช่องมี aria-invalid | ✓ ผ่าน | ✓ ผ่าน |
| 14 | เบอร์โทรผิดรูปแบบ: แจ้งรูปแบบที่ถูกใต้ช่อง | ✓ ผ่าน | ✓ ผ่าน |
| 15 | ส่งคำขอไม่สำเร็จ (เครือข่าย): เห็นสถานะกำลังส่ง ข้อความผิดพลาด และข้อมูลที่กรอกยังอยู่ | ✓ ผ่าน | ✓ ผ่าน |
| 16 | มีลูกค้าอีกรายจองตัดหน้า: ระบบตรวจซ้ำตอนบันทึก ไม่ให้จองซ้อน และพากลับไปเลือกใหม่ | ✓ ผ่าน | ✓ ผ่าน |
| 17 | ส่งคำขอสำเร็จ: ได้รหัสการจอง สถานะรอยืนยัน และคำอธิบายขั้นถัดไป | ✓ ผ่าน | ✓ ผ่าน |
| 18 | การจองของฉัน: เห็นรายการที่เพิ่งจอง และค้นหาด้วยรหัสกับเบอร์โทรได้ | ✓ ผ่าน | ✓ ผ่าน |
| 19 | หน้าพนักงานก่อนเข้าสู่ระบบ: เห็นเฉพาะฟอร์มเข้าสู่ระบบ ไม่เห็นคิวงาน รายการจอง หรือจำนวนงานในเมนู | ✓ ผ่าน | ✓ ผ่าน |
| 20 | เข้าสู่ระบบไม่สำเร็จ: ช่องว่างแจ้งใต้ช่อง รหัสผ่านผิดแจ้งโดยไม่บอกว่าผิดที่ช่องไหน ชื่อผู้ใช้ยังอยู่ และยังไม่เห็นข้อมูลของร้าน | ✓ ผ่าน | ✓ ผ่าน |
| 21 | เข้าสู่ระบบสำเร็จ: โฟกัสไปที่หัวข้อหน้าพนักงาน เห็นชื่อผู้ทำรายการ เมนูแสดงจำนวนงาน และโหลดหน้าใหม่แล้วยังเข้าสู่ระบบอยู่ | ✓ ผ่าน | ✓ ผ่าน |
| 22 | หน้าพนักงาน: เห็นคิวที่ต้องจัดการ สถานะห้องตอนนี้ ตารางห้อง และตารางรายการจอง | ✓ ผ่าน | ✓ ผ่าน |
| 23 | ตารางห้องรายวัน: เลื่อนในกรอบของตัวเอง หน้าไม่ล้นจอ เปิดมาเห็นเวลาปัจจุบัน และป้ายของช่วงที่เลยขอบยังอ่านได้ | ✓ ผ่าน | ✓ ผ่าน |
| 24 | ยืนยันคำขอจากเว็บ: บันทึกว่ารับมัดจำ แล้วสถานะเป็นยืนยันแล้ว | ✓ ผ่าน | ✓ ผ่าน |
| 25 | เช็กอิน: เตือนว่ายังไม่ได้รับมัดจำ แล้วสถานะเป็นเช็กอินแล้ว | ✓ ผ่าน | ✓ ผ่าน |
| 26 | ยกเลิก (ปฏิเสธคำขอ): ต้องระบุเหตุผล แล้วห้องกลับมาว่างในตารางห้อง | ✓ ผ่าน | ✓ ผ่าน |
| 27 | ไม่มาตามนัดแบบกันห้องไว้: ห้องยังไม่ว่าง รายการขึ้นคิว และยังเช็กอินหรือปล่อยห้องได้ | ✓ ผ่าน | ✓ ผ่าน |
| 28 | ปล่อยห้องที่กันไว้ภายหลัง: ช่วงเวลานั้นกลับมาว่าง และรายการออกจากคิว | ✓ ผ่าน | ✓ ผ่าน |
| 29 | ไม่มาตามนัด (เลยเวลาจองแล้ว): บันทึกจากคิวที่ต้องจัดการ แล้วรายการออกจากคิว | ✓ ผ่าน | ✓ ผ่าน |
| 30 | บันทึกการจองที่ลูกค้าแจ้งทาง LINE: ห้องที่ไม่ว่างเลือกไม่ได้ และบันทึกสำเร็จ | ✓ ผ่าน | ✓ ผ่าน |
| 31 | รายละเอียดรายการ: เห็นประวัติว่าใครทำอะไรเมื่อไร และปิดแล้วโฟกัสกลับไปที่ปุ่มเดิม | ✓ ผ่าน | ✓ ผ่าน |
| 32 | หน้าต่างต่อกัน (รายละเอียด → ยกเลิก): ปิดแล้วโฟกัสกลับไปที่ปุ่มที่เปิดหน้าต่างแรก | ✓ ผ่าน | ✓ ผ่าน |
| 33 | ไม่แน่ใจ ส่งให้เจ้าของร้านตัดสิน: แจ้งผลในหน้าต่างเดิม โฟกัสไม่หลุด และรายการขึ้นคิว | ✓ ผ่าน | ✓ ผ่าน |
| 34 | เจ้าของร้านตัดสิน: บัญชีพนักงานบันทึกผลตัดสินไม่ได้ ออกจากระบบแล้วเข้าด้วยบัญชีเจ้าของร้านจึงบันทึกได้ และประวัติแยกชื่อผู้ทำของแต่ละขั้น | ✓ ผ่าน | ✓ ผ่าน |
| 35 | โหลดรายการจองไม่สำเร็จ: เห็นข้อความกับปุ่มลองใหม่ แล้วโหลดได้เมื่อลองอีกครั้ง | ✓ ผ่าน | ✓ ผ่าน |
| 36 | ตัวกรองและค้นหา: กรองตามสถานะได้ บอกเมื่อไม่พบรายการ และส่งออกหน้าได้ครบทุกแถวแม้กรองอยู่ | ✓ ผ่าน | ✓ ผ่าน |
| 37 | วันปิดร้านในหน้าพนักงาน: บอกว่าร้านปิดและไม่มีรายการ | ✓ ผ่าน | ✓ ผ่าน |
| 38 | ลูกค้าเห็นผลต่อเนื่อง: สถานะเปลี่ยนเป็นยืนยันแล้วและมัดจำถูกบันทึก หลังพนักงานยืนยัน | ✓ ผ่าน | ✓ ผ่าน |
| 39 | ลูกค้ายกเลิกเอง: เห็นผลเรื่องมัดจำก่อนยืนยัน แล้วสถานะเป็นยกเลิกแล้ว | ✓ ผ่าน | ✓ ผ่าน |
| 40 | หน้ากติกา: แยกสิ่งที่พี่แนนยืนยัน 6 ข้อ ออกจากสมมติฐาน 12 ข้อ | ✓ ผ่าน | ✓ ผ่าน |
| 41 | จอแคบสุด 320 px: เมนูอยู่แถวเดียว ช่องจำนวนคนแสดงเลขสองหลักครบ และหน้าหลักทุกหน้ารวมฟอร์มเข้าสู่ระบบไม่ล้นจอ | ✓ ผ่าน | ✓ ผ่าน |
| 42 | ทุกหน้าที่ตรวจ: ไม่ล้นจอแนวนอน | ✓ ผ่าน | ✓ ผ่าน |
| 43 | ทุกหน้าที่ตรวจ: ไม่มีข้อความถูกบีบจนขึ้นบรรทัดใหม่แทบทุกตัวอักษร | ✓ ผ่าน | ✓ ผ่าน |
| 44 | ทุกหน้าที่ตรวจ: ช่องกรอกมี label และปุ่มมีชื่อ | ✓ ผ่าน | ✓ ผ่าน |
| 45 | ทุกหน้าที่ตรวจ: เป้าสัมผัสไม่เล็กกว่า 24×24 px (WCAG 2.5.8) | ✓ ผ่าน | ✓ ผ่าน |
| 46 | ทุกหน้าที่ตรวจ: axe-core ไม่พบข้อบกพร่องตาม WCAG 2.x ระดับ A และ AA | ✓ ผ่าน | ✓ ผ่าน |
| 47 | ตลอดการทดสอบ: ไม่มี error ใน console ของเบราว์เซอร์ | ✓ ผ่าน | ✓ ผ่าน |

## ข้อบกพร่องด้านการเข้าถึงที่ axe-core พบ

ไม่พบ (เกณฑ์ WCAG 2.0/2.1/2.2 ระดับ A และ AA ที่ axe-core ตรวจอัตโนมัติได้)

## ภาพหน้าจอ

| หน้าจอ | Desktop 1280×800 | มือถือ 375×812 |
| --- | --- | --- |
| book-validation | [desktop-book-validation.png](screenshots/desktop-book-validation.png) | [mobile-book-validation.png](screenshots/mobile-book-validation.png) |
| book-search | [desktop-book-search.png](screenshots/desktop-book-search.png) | [mobile-book-search.png](screenshots/mobile-book-search.png) |
| details-errors | [desktop-details-errors.png](screenshots/desktop-details-errors.png) | [mobile-details-errors.png](screenshots/mobile-details-errors.png) |
| details-conflict | [desktop-details-conflict.png](screenshots/desktop-details-conflict.png) | [mobile-details-conflict.png](screenshots/mobile-details-conflict.png) |
| book-result-toast | [desktop-book-result-toast.png](screenshots/desktop-book-result-toast.png) | [mobile-book-result-toast.png](screenshots/mobile-book-result-toast.png) |
| book-result | [desktop-book-result.png](screenshots/desktop-book-result.png) | [mobile-book-result.png](screenshots/mobile-book-result.png) |
| staff-login | [desktop-staff-login.png](screenshots/desktop-staff-login.png) | [mobile-staff-login.png](screenshots/mobile-staff-login.png) |
| staff-login-error | [desktop-staff-login-error.png](screenshots/desktop-staff-login-error.png) | [mobile-staff-login-error.png](screenshots/mobile-staff-login-error.png) |
| staff | [desktop-staff.png](screenshots/desktop-staff.png) | [mobile-staff.png](screenshots/mobile-staff.png) |
| staff-confirm-dialog | [desktop-staff-confirm-dialog.png](screenshots/desktop-staff-confirm-dialog.png) | [mobile-staff-confirm-dialog.png](screenshots/mobile-staff-confirm-dialog.png) |
| staff-no-show-dialog | [desktop-staff-no-show-dialog.png](screenshots/desktop-staff-no-show-dialog.png) | [mobile-staff-no-show-dialog.png](screenshots/mobile-staff-no-show-dialog.png) |
| staff-create-dialog | [desktop-staff-create-dialog.png](screenshots/desktop-staff-create-dialog.png) | [mobile-staff-create-dialog.png](screenshots/mobile-staff-create-dialog.png) |
| staff-detail-dialog | [desktop-staff-detail-dialog.png](screenshots/desktop-staff-detail-dialog.png) | [mobile-staff-detail-dialog.png](screenshots/mobile-staff-detail-dialog.png) |
| staff-owner-decision | [desktop-staff-owner-decision.png](screenshots/desktop-staff-owner-decision.png) | [mobile-staff-owner-decision.png](screenshots/mobile-staff-owner-decision.png) |
| my-bookings | [desktop-my-bookings.png](screenshots/desktop-my-bookings.png) | [mobile-my-bookings.png](screenshots/mobile-my-bookings.png) |
| customer-cancel-dialog | [desktop-customer-cancel-dialog.png](screenshots/desktop-customer-cancel-dialog.png) | [mobile-customer-cancel-dialog.png](screenshots/mobile-customer-cancel-dialog.png) |
| rules | [desktop-rules.png](screenshots/desktop-rules.png) | [mobile-rules.png](screenshots/mobile-rules.png) |
