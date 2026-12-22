import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './worker.js';

const ORIGIN = 'https://debondspace.web.app';
const SITE = 'https://devbond.space';

/** แทน fetch ด้วยตัวปลอมที่ตอบตามที่กำหนด แล้วคืนตัวปลอมไว้ตรวจว่าถูกเรียกอย่างไร */
function stubOrigin(respond) {
  const fetchMock = vi.fn(async () => respond());
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const call = (url, init) => worker.fetch(new Request(url, init));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Worker ของ devbond.space', () => {
  it('ขอ path และ query เดียวกันจาก Firebase Hosting แล้วส่งคำตอบกลับตามเดิม', async () => {
    const fetchMock = stubOrigin(
      () =>
        new Response('console.log(1)', {
          status: 200,
          headers: {
            'Content-Type': 'text/javascript; charset=utf-8',
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Frame-Options': 'DENY',
          },
        }),
    );

    const response = await call(`${SITE}/assets/app-abc123.js?v=1`);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [target, init] = fetchMock.mock.calls[0];
    expect(target).toBe(`${ORIGIN}/assets/app-abc123.js?v=1`);
    expect(init.method).toBe('GET');
    expect(init.redirect).toBe('manual');

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('console.log(1)');
    expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(response.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
  });

  it('ตั้ง HSTS ของโดเมนนี้เองและไม่ส่ง alt-svc ของต้นทาง', async () => {
    stubOrigin(
      () =>
        new Response('ok', {
          headers: {
            'Strict-Transport-Security': 'max-age=31556926; includeSubDomains; preload',
            'Alt-Svc': 'h3=":443";ma=86400',
          },
        }),
    );

    const response = await call(`${SITE}/`);

    expect(response.headers.get('strict-transport-security')).toBe('max-age=15552000');
    expect(response.headers.has('alt-svc')).toBe(false);
  });

  it('ส่งต่อเฉพาะ header ที่กำหนด ไม่ส่ง cookie authorization หรือ header ระบุ host', async () => {
    const fetchMock = stubOrigin(() => new Response('ok'));

    await call(`${SITE}/`, {
      headers: {
        Accept: 'text/html',
        'Accept-Language': 'th',
        'If-None-Match': '"abc"',
        Range: 'bytes=0-9',
        'User-Agent': 'unit-test',
        Cookie: 'session=1',
        Authorization: 'Bearer x',
        'X-Forwarded-Host': 'example.web.app',
        'X-FH-Requested-Host': 'example.web.app',
      },
    });

    const sent = Object.fromEntries(fetchMock.mock.calls[0][1].headers);
    expect(sent).toEqual({
      accept: 'text/html',
      'accept-language': 'th',
      'if-none-match': '"abc"',
      range: 'bytes=0-9',
      'user-agent': 'unit-test',
    });
  });

  it('ส่งต่อ HEAD เป็น HEAD', async () => {
    const fetchMock = stubOrigin(() => new Response(null, { status: 200 }));

    const response = await call(`${SITE}/`, { method: 'HEAD' });

    expect(fetchMock.mock.calls[0][1].method).toBe('HEAD');
    expect(response.status).toBe(200);
  });

  it('ส่งสถานะของต้นทางกลับตามจริง เช่น 404 และ 304', async () => {
    stubOrigin(() => new Response('Not Found', { status: 404 }));
    expect((await call(`${SITE}/no-such-file`)).status).toBe(404);

    stubOrigin(() => new Response(null, { status: 304, headers: { ETag: '"abc"' } }));
    const notModified = await call(`${SITE}/`, { headers: { 'If-None-Match': '"abc"' } });
    expect(notModified.status).toBe(304);
    expect(notModified.headers.get('etag')).toBe('"abc"');
  });

  it('ตอบ 405 กับเมธอดที่ไม่ใช่การอ่าน โดยไม่ติดต่อต้นทาง', async () => {
    const fetchMock = stubOrigin(() => new Response('ok'));

    for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS']) {
      const response = await call(`${SITE}/`, { method });
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('GET, HEAD');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('พา http ไป https ของโดเมนหลักโดยคง path และ query', async () => {
    const fetchMock = stubOrigin(() => new Response('ok'));

    const response = await call('http://devbond.space/a/b?c=1&d=2');

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe(`${SITE}/a/b?c=1&d=2`);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('พา www ไปโดเมนหลักในครั้งเดียว ทั้ง http และ https', async () => {
    const fetchMock = stubOrigin(() => new Response('ok'));

    for (const scheme of ['http', 'https']) {
      const response = await call(`${scheme}://www.devbond.space/version.json?x=1`);
      expect(response.status).toBe(301);
      expect(response.headers.get('location')).toBe(`${SITE}/version.json?x=1`);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('เขียนการเปลี่ยนเส้นทางที่ชี้ไป Firebase ให้กลับมาอยู่ใต้โดเมนหลัก', async () => {
    stubOrigin(() => new Response(null, { status: 301, headers: { Location: `${ORIGIN}/new/?q=1#top` } }));
    const absolute = await call(`${SITE}/old`);
    expect(absolute.status).toBe(301);
    expect(absolute.headers.get('location')).toBe(`${SITE}/new/?q=1#top`);

    stubOrigin(() => new Response(null, { status: 302, headers: { Location: '/moved' } }));
    const relative = await call(`${SITE}/old`);
    expect(relative.headers.get('location')).toBe(`${SITE}/moved`);
  });

  it('คงการเปลี่ยนเส้นทางที่ชี้ไปเว็บอื่นไว้ตามเดิม', async () => {
    stubOrigin(() => new Response(null, { status: 302, headers: { Location: 'https://example.com/x' } }));

    const response = await call(`${SITE}/out`);

    expect(response.headers.get('location')).toBe('https://example.com/x');
  });

  it('ตอบ 502 เมื่อติดต่อต้นทางไม่ได้', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('fetch failed');
      }),
    );

    const response = await call(`${SITE}/`);

    expect(response.status).toBe(502);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('strict-transport-security')).toBe('max-age=15552000');
  });
});
