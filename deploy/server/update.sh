#!/bin/sh
# ทำให้เครื่องรัน release ล่าสุด: ดึง image ตาม WEB_IMAGE ใน .env แล้วให้ container ตรงกับ compose.yaml และ .env
# สั่งซ้ำได้เสมอ ถ้าไม่มีอะไรเปลี่ยน container เดิมจะรันต่อโดยไม่สะดุด
# systemd timer (ss4-bond-update.timer) เรียกสคริปต์นี้ทุก 1 นาที และรันเองด้วยมือได้: sudo /opt/ss4-bond/update.sh
set -eu

cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "ยังไม่มีไฟล์ .env ใน $(pwd): คัดลอกจาก .env.example แล้วใส่ค่าจริงก่อน" >&2
  exit 1
fi

# อ่านเฉพาะค่าที่ต้องตรวจ ไม่ source ทั้งไฟล์ เพื่อไม่ให้ข้อความในไฟล์ถูกรันเป็นคำสั่ง
token=$(sed -n 's/^TUNNEL_TOKEN=//p' .env | tail -n 1)
if [ -z "$token" ] || [ "$token" = "replace-with-tunnel-token" ]; then
  echo "ยังไม่ได้ตั้งค่า TUNNEL_TOKEN ใน .env จึงยังไม่เริ่มระบบ"
  exit 0
fi

compose() {
  docker compose --progress quiet "$@"
}

web_container() {
  compose ps --all --quiet web 2>/dev/null || true
}

before=$(web_container)
compose pull web
compose up --detach --remove-orphans
after=$(web_container)

if [ "$before" != "$after" ]; then
  echo "เว็บรันด้วย container ใหม่จาก image $(docker inspect --format '{{.Config.Image}} ({{.Image}})' "$after")"
  # ลบ image รุ่นเก่าที่ไม่มี container ใช้แล้ว เพื่อไม่ให้ดิสก์เต็ม
  docker image prune --force >/dev/null
fi
