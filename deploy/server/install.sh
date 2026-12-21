#!/bin/sh
# ติดตั้งหรืออัปเดตไฟล์ของระบบบนเครื่อง host (รันซ้ำได้ ไม่เขียนทับ .env ที่มีอยู่)
# ใช้งาน: คัดลอกโฟลเดอร์ deploy/server ไปที่เครื่อง แล้วรัน  sudo sh install.sh  จากในโฟลเดอร์นั้น
set -eu

APP_DIR=/opt/ss4-bond
SRC_DIR=$(cd "$(dirname "$0")" && pwd)

if [ "$(id -u)" -ne 0 ]; then
  echo "ต้องรันด้วย sudo" >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1 || ! docker compose version >/dev/null 2>&1; then
  echo "ยังไม่มี Docker หรือ Docker Compose: ติดตั้งตาม docs/deployment.md ก่อน" >&2
  exit 1
fi

install -d -m 0750 "$APP_DIR"
install -m 0644 "$SRC_DIR/compose.yaml" "$APP_DIR/compose.yaml"
install -m 0755 "$SRC_DIR/update.sh" "$APP_DIR/update.sh"

if [ ! -f "$APP_DIR/.env" ]; then
  install -m 0600 "$SRC_DIR/.env.example" "$APP_DIR/.env"
  echo "สร้าง $APP_DIR/.env จากไฟล์ตัวอย่างแล้ว (สิทธิ์ 600)"
fi

install -m 0644 "$SRC_DIR/ss4-bond-update.service" /etc/systemd/system/ss4-bond-update.service
install -m 0644 "$SRC_DIR/ss4-bond-update.timer" /etc/systemd/system/ss4-bond-update.timer
systemctl daemon-reload
systemctl enable --now ss4-bond-update.timer

cat <<EOF

ติดตั้งไฟล์ที่ $APP_DIR แล้ว และเปิดตัวตรวจ release ทุก 1 นาที (ss4-bond-update.timer)

ขั้นถัดไป
  1. ใส่ค่า TUNNEL_TOKEN ใน $APP_DIR/.env    : sudo nano $APP_DIR/.env
  2. เริ่มระบบทันทีโดยไม่ต้องรอรอบถัดไป       : sudo $APP_DIR/update.sh
  3. ดูสถานะ                                : sudo docker compose --project-directory $APP_DIR ps
EOF
