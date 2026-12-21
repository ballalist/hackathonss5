# syntax=docker/dockerfile:1

# ---- ขั้น build: ตรวจ type แล้ว build เป็นไฟล์ static ลง dist/ ----
FROM node:22-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src

# ข้อมูลรุ่นที่เขียนลง version.json (CI ส่งค่าจริงเข้ามา ดู .github/workflows/ci-cd.yml)
ARG APP_VERSION=dev
ARG APP_COMMIT=unknown
ARG APP_BUILT_AT=
ENV APP_VERSION=${APP_VERSION} \
    APP_COMMIT=${APP_COMMIT} \
    APP_BUILT_AT=${APP_BUILT_AT}

RUN npm run build

# ---- ขั้น run: nginx ที่ไม่ได้รันด้วย root เสิร์ฟเฉพาะไฟล์ที่ build แล้ว ----
FROM nginxinc/nginx-unprivileged:1.30-alpine AS run

COPY deploy/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
