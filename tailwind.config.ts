import type { Config } from 'tailwindcss';
import defaultTheme from 'tailwindcss/defaultTheme';
import {
  FROST_SATURATION,
  aurora,
  auroraPeak,
  borderRadius,
  boxShadow,
  fontFamily,
  frost,
  glass,
  ink,
  layerCss,
  line,
  palette,
  surface,
} from './src/design/tokens';

/**
 * Tailwind CSS เป็น CSS framework ของหน้าจอทั้งระบบ
 * ค่าของธีมมาจาก src/design/tokens.ts ที่เดียว คลาสของ component อยู่ใน src/styles
 */
export default {
  // relative: ให้ที่อยู่ด้านล่างนับจากไฟล์นี้ ไม่ใช่จากโฟลเดอร์ที่สั่งรัน (เหตุผลเดียวกับใน postcss.config.js)
  content: { relative: true, files: ['./index.html', './src/**/*.{ts,tsx}'] },
  theme: {
    // จุดเปลี่ยนโครงหน้า: มือถือ (เริ่มต้น) → xs 480 → sm 640 → md 768 (แท็บเล็ต) → lg 1024 (เดสก์ท็อป) → xl 1280
    screens: { xs: '480px', ...defaultTheme.screens },
    extend: {
      colors: {
        primary: palette.primary,
        cta: palette.cta,
        warn: palette.warn,
        danger: palette.danger,
        done: palette.done,
        canvas: surface.canvas,
        'surface-muted': surface.muted,
        ink,
        line,
        /** แผ่นกระจกฝ้าบนภาพพื้นหลังของหน้าแรก ความทึบกำหนดใน tokens.ts และมีชุดทดสอบตรวจความต่างสี */
        glass: {
          tint: layerCss(glass.tint),
          fill: layerCss(glass.fill),
          'fill-hover': layerCss(glass.fillHover),
          line: layerCss(glass.line),
          sheen: layerCss(glass.sheen),
          reflection: layerCss(glass.reflection),
        },
        /** พื้นหลังแสงสีของช่วงกลางหน้าแรก peak คือสีที่สว่างที่สุดที่พื้นหลังนี้แสดงได้ */
        aurora: {
          base: aurora.base,
          sky: layerCss(aurora.sky),
          emerald: layerCss(aurora.emerald),
          violet: layerCss(aurora.violet),
          dot: layerCss(aurora.dot),
          grain: layerCss(aurora.grain),
          scrim: layerCss(aurora.scrim),
          peak: auroraPeak,
        },
        /** แผ่นกระจกฝ้าบนพื้นหลังแสงสี โปร่งกว่า glass เพราะรู้ขีดจำกัดความสว่างของพื้นหลัง */
        frost: {
          tint: layerCss(frost.tint),
          sheen: layerCss(frost.sheen),
          fill: layerCss(frost.fill),
          'fill-hover': layerCss(frost.fillHover),
          line: layerCss(frost.line),
          spotlight: layerCss(frost.spotlight),
        },
      },
      fontFamily,
      // ภาษาไทยมีสระและวรรณยุกต์ซ้อนบนล่าง ระยะบรรทัดจึงสูงกว่าค่าเริ่มต้นของ Tailwind
      // ข้อความเล็กสุดที่ใช้อ่านคือ xs (13 px) ส่วน 2xs (12 px) ใช้กับตัวเลขกำกับสเกลและป้ายเมนูเท่านั้น
      fontSize: {
        '2xs': ['0.75rem', { lineHeight: '1.125rem' }],
        xs: ['0.8125rem', { lineHeight: '1.25rem' }],
        sm: ['0.875rem', { lineHeight: '1.375rem' }],
        base: ['1rem', { lineHeight: '1.6rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.25rem', { lineHeight: '1.75rem' }],
        '2xl': ['1.5rem', { lineHeight: '2rem' }],
        '3xl': ['1.875rem', { lineHeight: '2.375rem' }],
        /** หัวข้อใหญ่ของหน้าแรกบนจอกว้างเท่านั้น */
        '4xl': ['2.5rem', { lineHeight: '3.25rem' }],
        '5xl': ['3.25rem', { lineHeight: '4.125rem' }],
      },
      borderRadius,
      boxShadow,
      /** ความสดของสีที่แผ่นกระจกฝ้าเร่งให้พื้นหลัง ค่าเดียวกับที่ tokens.ts ใช้คำนวณความต่างสี */
      backdropSaturate: {
        frost: String(FROST_SATURATION),
      },
      spacing: {
        /** เป้าสัมผัสขั้นต่ำ 44 px */
        tap: '2.75rem',
      },
      maxWidth: {
        page: '70rem',
      },
      zIndex: {
        header: '30',
        /** แถบทางลัดของหน้าแรก ลอยอยู่ใต้แถบบน */
        dock: '20',
        /** แถบบอกระยะที่เลื่อนของหน้าแรก อยู่เหนือแถบบน */
        progress: '35',
        tabbar: '40',
        toast: '60',
        skip: '100',
      },
      transitionDuration: {
        /** การตอบสนองต่อการชี้และการกด */
        fast: '150ms',
        /** การปรากฏของหน้าต่างและการแจ้งผล */
        enter: '200ms',
      },
      keyframes: {
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(8px)' },
        },
        shimmer: {
          to: { backgroundPosition: '-200% 0' },
        },
      },
      animation: {
        'rise-in': 'rise-in 200ms cubic-bezier(0.16, 1, 0.3, 1)',
        shimmer: 'shimmer 1.2s linear infinite',
      },
    },
  },
  plugins: [],
} satisfies Config;
