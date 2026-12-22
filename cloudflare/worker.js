/**
 * Cloudflare Worker ของ devbond.space
 *
 * คำขอของโดเมนเข้ามาที่ Cloudflare ก่อน แล้ว Worker นี้ไปขอหน้าเดียวกันจากเว็บบน Firebase Hosting มาตอบ
 * ผู้ใช้จึงเห็นเฉพาะ devbond.space ส่วนไฟล์เว็บและ header ความปลอดภัยยังมาจาก Firebase Hosting ตาม firebase.json
 *
 * ย้ายโปรเจกต์หรือเปลี่ยนโดเมน: แก้ค่าสองบรรทัดถัดไป และรายการ routes ใน wrangler.toml
 */
const ORIGIN = 'https://debondspace.web.app';
const CANONICAL_HOST = 'devbond.space';

// ครึ่งปี และไม่ครอบคลุมโดเมนย่อย: ค่าที่ Firebase ส่งมาเป็นของ web.app จึงตั้งของโดเมนนี้เอง
const HSTS = 'max-age=15552000';

// ส่งต่อเฉพาะ header ที่เว็บแบบไฟล์ล้วนต้องใช้ ที่เหลือ (cookie, authorization, header ระบุ host ต้นทาง) ไม่ส่ง
const FORWARDED_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'if-modified-since',
  'if-none-match',
  'if-range',
  'range',
  'user-agent',
];

// alt-svc บอกช่องทางเชื่อมต่อของ Firebase ซึ่งไม่ใช่ของ Cloudflare ที่ผู้ใช้ต่ออยู่
const HIDDEN_RESPONSE_HEADERS = ['alt-svc'];

function textResponse(status, text, headers = {}) {
  return new Response(`${text}\n`, {
    status,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'Strict-Transport-Security': HSTS,
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

function redirectResponse(location) {
  return new Response(null, {
    status: 301,
    headers: { Location: location, 'Strict-Transport-Security': HSTS },
  });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // http และชื่ออื่นที่ผูกกับ Worker (เช่น www) ไปที่ https ของโดเมนหลักในครั้งเดียว
    if (url.protocol !== 'https:' || url.hostname !== CANONICAL_HOST) {
      return redirectResponse(`https://${CANONICAL_HOST}${url.pathname}${url.search}`);
    }

    // เว็บนี้มีแต่ไฟล์ จึงรับเฉพาะการอ่าน
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return textResponse(405, 'Method Not Allowed', { Allow: 'GET, HEAD' });
    }

    const headers = new Headers();
    for (const name of FORWARDED_REQUEST_HEADERS) {
      const value = request.headers.get(name);
      if (value !== null) headers.set(name, value);
    }

    let upstream;
    try {
      // redirect: 'manual' ให้การเปลี่ยนเส้นทางของต้นทางกลับไปถึงเบราว์เซอร์ แทนที่ Worker จะตามไปเอง
      upstream = await fetch(`${ORIGIN}${url.pathname}${url.search}`, {
        method: request.method,
        headers,
        redirect: 'manual',
      });
    } catch {
      return textResponse(502, 'Bad Gateway');
    }

    const response = new Response(upstream.body, upstream);
    for (const name of HIDDEN_RESPONSE_HEADERS) response.headers.delete(name);
    response.headers.set('Strict-Transport-Security', HSTS);

    // การเปลี่ยนเส้นทางที่ชี้ไปที่อยู่ของ Firebase ให้กลับมาอยู่ใต้โดเมนหลัก
    const location = response.headers.get('Location');
    if (location) {
      const target = new URL(location, `${ORIGIN}${url.pathname}`);
      if (target.origin === ORIGIN) {
        response.headers.set(
          'Location',
          `https://${CANONICAL_HOST}${target.pathname}${target.search}${target.hash}`,
        );
      }
    }

    return response;
  },
};
