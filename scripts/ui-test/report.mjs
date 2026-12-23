/** สร้างรายงานผลทดสอบหน้าจอเป็น Markdown จากผลของทุกขนาดจอ */

const PASS = '✓ ผ่าน';
const FAIL = '✗ ไม่ผ่าน';

function tableRow(cells) {
  return `| ${cells.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`;
}

function table(header, rows) {
  return [tableRow(header), tableRow(header.map(() => '---')), ...rows.map(tableRow)].join('\n');
}

function summaryRows(runs) {
  return runs.map((run) => {
    const passed = run.checks.filter((item) => item.ok).length;
    const violations = run.axeAudits.reduce((total, audit) => total + audit.violations.length, 0);
    const widestOverflow = Math.max(0, ...run.layoutAudits.map((audit) => audit.overflowPx));
    return [
      run.viewport.label,
      `${passed}/${run.checks.length}`,
      run.layoutAudits.length,
      `${widestOverflow}px`,
      violations,
      run.screenshots.length,
    ];
  });
}

function checkRows(runs) {
  return runs[0].checks.map((first, index) => [
    index + 1,
    first.name,
    ...runs.map((run) => {
      const result = run.checks[index];
      if (!result.ok) return `${FAIL}: ${result.detail}`;
      return result.note ? `${PASS} · ${result.note}` : PASS;
    }),
  ]);
}

function axeDetails(runs) {
  const lines = [];
  for (const run of runs) {
    for (const audit of run.axeAudits) {
      for (const violation of audit.violations) {
        lines.push(`- **${run.viewport.label} · ${audit.label}** — \`${violation.id}\` (${violation.impact}) ${violation.help} ×${violation.count}`);
        for (const example of violation.examples) lines.push(`  - \`${example.target}\`: ${example.detail}`);
      }
    }
  }
  return lines;
}

/** ผลของเส้นทางที่เปิดเว็บจากหลายเครื่องพร้อมกัน มีเฉพาะเว็บที่ใช้ฐานข้อมูล */
function sharedDataSection(run, database) {
  if (!run) return [];
  const passed = run.checks.filter((item) => item.ok).length;
  return [
    '## ฐานข้อมูลเดียวกันทุกเครื่อง',
    '',
    'เปิดเว็บจากเบราว์เซอร์สามตัวที่ไม่มีอะไรร่วมกัน: ผู้จอง (ขนาดมือถือ) ลูกค้าอีกราย และเจ้าของร้าน สิ่งที่เปลี่ยนบนจอของเครื่องหนึ่งจากการทำรายการของอีกเครื่องจึงมาจากฐานข้อมูลเท่านั้น',
    database.isEmulator
      ? 'รอบนี้ใช้ตัวจำลอง Firestore ข้อมูลหลักของร้าน และเวลาจริง'
      : 'รอบนี้ใช้ Cloud Firestore ของเว็บจริง ในพื้นที่ทดลองที่แยกจากการจองของร้าน',
    '',
    `ผ่าน ${passed}/${run.checks.length} รายการ`,
    '',
    table(['#', 'รายการตรวจ', 'ผล'], run.checks.map((item, index) => [index + 1, item.name, item.ok ? PASS : `${FAIL}: ${item.detail}`])),
    '',
    ...(run.screenshots.length > 0
      ? [`ภาพหน้าจอ: ${run.screenshots.map(({ file }) => `[${file}](screenshots/${file})`).join(' · ')}`, '']
      : []),
  ];
}

function screenshotRows(runs) {
  const names = runs[0].screenshots.map((shot) => shot.name);
  return names.map((name) => [
    name,
    ...runs.map((run) => {
      const shot = run.screenshots.find((candidate) => candidate.name === name);
      return shot ? `[${shot.file}](screenshots/${shot.file})` : '—';
    }),
  ]);
}

/** หัวรายงานของแต่ละเป้าหมาย: ไฟล์ที่ build ในเครื่อง หรือเว็บที่ขึ้นระบบแล้ว */
function targetLines(target) {
  if (target.kind === 'deployed') {
    const version = target.version
      ? `version ${target.version.version} · commit ${target.version.commit} · build ${target.version.builtAt}`
      : 'อ่าน version.json ไม่ได้';
    return {
      title: '# ผลทดสอบหน้าจอบนเว็บที่ขึ้นระบบแล้ว',
      source:
        'ไฟล์นี้สร้างโดย `npm run test:ui:deployed` (scripts/ui-smoke.mjs) อย่าแก้ด้วยมือ รันใหม่แล้วไฟล์และภาพจะถูกเขียนทับ',
      subject: [
        `- ทดสอบกับเว็บจริง: ${target.url}`,
        `- รุ่นที่ขึ้นอยู่ตอนทดสอบ: ${version}`,
        `- ที่เก็บรายการจอง: ${target.database ? `Cloud Firestore ของโปรเจกต์ ${target.database.projectId}` : 'เบราว์เซอร์ของผู้ใช้'}`,
      ],
    };
  }
  return {
    title: '# ผลทดสอบหน้าจอบนเบราว์เซอร์จริง',
    source:
      'ไฟล์นี้สร้างโดย `npm run test:ui` (scripts/ui-smoke.mjs) อย่าแก้ด้วยมือ รันใหม่แล้วไฟล์และภาพจะถูกเขียนทับ',
    subject: ['- ทดสอบกับไฟล์ที่ build แล้วใน `dist/` ของ repo นี้', '- ที่เก็บรายการจอง: เบราว์เซอร์ของผู้ใช้ (build โดยไม่ตั้ง APP_DATABASE)'],
  };
}

export function buildReport({ runs, sharedRun = null, browserVersion, scenario, generatedAt, target = { kind: 'local' } }) {
  const viewportLabels = runs.map((run) => run.viewport.label);
  const violationLines = axeDetails(runs);
  const { title, source, subject } = targetLines(target);

  return [
    title,
    '',
    source,
    '',
    `- รันเมื่อ: ${generatedAt}`,
    `- เบราว์เซอร์: ${browserVersion} (headless)`,
    ...subject,
    `- เวลาร้านจำลอง: ${scenario.demoNow.replace('T', ' ')} น. (วันเสาร์ ร้านเปิด) ข้อมูลเริ่มจากรายการตัวอย่างชุดใหม่ทุกรอบ`,
    '',
    '## สรุป',
    '',
    table(['ขนาดจอ', 'รายการตรวจที่ผ่าน', 'หน้าที่ตรวจโครง', 'ล้นจอมากสุด', 'ข้อบกพร่องจาก axe', 'ภาพหน้าจอ'], summaryRows(runs)),
    '',
    ...sharedDataSection(sharedRun, target.database),
    '## รายการตรวจ',
    '',
    'เดินตามเส้นทางใช้งานจริงด้วยการคลิกและพิมพ์: ผู้มาใหม่เปิดหน้าแรกแล้วกดไปจอง → ลูกค้าค้นหาและจองห้อง → พนักงานเข้าสู่ระบบแล้วจัดการรายการ → เจ้าของร้านเข้าสู่ระบบแล้วตัดสิน → ลูกค้าเห็นผล',
    '',
    'แผนที่ Google บนหน้าแรก: ชุดทดสอบตอบคำขอของกรอบแผนที่ด้วยหน้าแทน ไม่เรียก Google จริง ภาพหน้าจอของส่วนที่ตั้งจึงแสดงหน้าแทนนั้น',
    '',
    'ภาพเคลื่อนไหวของหน้าแรก: ชุดทดสอบตั้งให้เบราว์เซอร์รายงานว่าผู้ใช้ไม่ได้ขอลดการเคลื่อนไหว หน้าแรกจึงเล่นภาพเคลื่อนไหวตลอดการทดสอบ (กรณีที่ขอลดมีรายการตรวจของตัวเอง) ก่อนเก็บภาพหน้าจอ ภาพเคลื่อนไหวที่เล่นวนถูกหยุดไว้ที่จุดเริ่มต้น ภาพจึงเหมือนเดิมทุกครั้งที่รัน',
    '',
    'ข้อความบนภาพพื้นหลัง: axe-core ตรวจความต่างสีของข้อความที่อยู่เหนือภาพถ่ายไม่ได้ ชุดทดสอบจึงวัดจากภาพหน้าจอจริง (scripts/ui-test/contrast.mjs) ตัวเลขในตารางคือค่าต่ำสุดที่วัดได้ของแต่ละส่วน เกณฑ์คือ 4.5:1',
    '',
    table(['#', 'รายการตรวจ', ...viewportLabels], checkRows(runs)),
    '',
    '## ข้อบกพร่องด้านการเข้าถึงที่ axe-core พบ',
    '',
    violationLines.length > 0 ? violationLines.join('\n') : 'ไม่พบ (เกณฑ์ WCAG 2.0/2.1/2.2 ระดับ A และ AA ที่ axe-core ตรวจอัตโนมัติได้)',
    '',
    '## ภาพหน้าจอ',
    '',
    table(['หน้าจอ', ...viewportLabels], screenshotRows(runs)),
    '',
  ].join('\n');
}
