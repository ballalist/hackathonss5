import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { businessRules } from './domain/businessRules';
import { toShopDateTime } from './domain/time';
import { bootWithHostState } from './platform/hostBridge';
import { createInitialDraft, restoreDraft } from './state/BookingDraftProvider';
import { startDataSource } from './state/dataSource';
import { demoControls } from './state/demoControls';
import './styles/index.css';

bootWithHostState((savedDraft) => {
  const container = document.getElementById('root');
  if (!container) throw new Error('ไม่พบ #root ใน index.html');

  // เลือกว่าจะต่อฐานข้อมูลหรือเก็บในเบราว์เซอร์ แล้วเริ่มโหลดรายการจองไปพร้อมกับการวาดหน้าแรก
  startDataSource();

  const now = toShopDateTime(demoControls.nowMs());
  const initialDraft = restoreDraft(savedDraft, createInitialDraft(now, businessRules));

  createRoot(container).render(
    <StrictMode>
      <App initialDraft={initialDraft} />
    </StrictMode>,
  );
});
