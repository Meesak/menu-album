# menu-album
• ระบบเมนูอาหารสำหรับลูกค้า)

## โครงสร้างไฟล์
- `apps-script/` — โค้ดสำหรับ Google Apps Script (`.gs` วางเป็นไฟล์ Script, `Menu_Album2.html` วางเป็นไฟล์ HTML)
- `data/Menu_List_dishes_from_PDFs.csv` — รายการเมนูจากไฟล์เมนู PDF 8 ใบ (ใช้วางลงชีต Menu_List เอง)
- `docs/install-and-test-report.th.md` — คู่มือติดตั้ง วิธีใช้ และรายงานผลทดสอบ
- `docs/index.html` — **หน้าห่อ (wrapper)** สำหรับ GitHub Pages: ฝังเว็บแอปใน iframe เต็มจอเพื่อไม่ให้ลูกค้าเห็นแถบฟ้าของ Google และส่งต่อพารามิเตอร์ QR (`?app=menu2&t=...`) ให้ครบ

## หน้าห่อ: วิธีตั้งค่า
1. แก้ไฟล์ `docs/index.html` บรรทัด `var EXEC_URL = '...'` ให้เป็นลิงก์ `/exec` ของ Deploy (Web app)
2. ใน Apps Script ฟังก์ชัน `doGet` ต้องใส่ `.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)` กับหน้าที่คืนค่า แล้ว Deploy เป็นเวอร์ชันใหม่
3. GitHub → Settings → Pages → Source: Deploy from a branch → เลือก branch (`main` หลังรวม PR) และโฟลเดอร์ `/docs` → Save
4. เปิดเมนูอัลบั้มแบบเจ้าของ → จัดการ → แท็บ QR Code / ลิงก์ → ช่อง "ลิงก์หน้าห่อ" → วาง `https://<ชื่อผู้ใช้>.github.io/menu-album/` → บันทึก
5. QR/ลิงก์ที่สร้างใหม่หลังจากนี้จะผ่านหน้าห่อ (ลิงก์ที่ส่งไปแล้วยังเป็น `/exec` ตรง และยังมีแถบฟ้า)
