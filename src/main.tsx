import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { businessRules } from './domain/businessRules';
import { toShopDateTime } from './domain/time';
import { bootWithHostState } from './platform/hostBridge';
import { createInitialDraft, restoreDraft } from './state/BookingDraftProvider';
import { demoControls } from './state/demoControls';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/customer.css';
import './styles/staff.css';

bootWithHostState((savedDraft) => {
  const container = document.getElementById('root');
  if (!container) throw new Error('ไม่พบ #root ใน index.html');

  const now = toShopDateTime(demoControls.nowMs());
  const initialDraft = restoreDraft(savedDraft, createInitialDraft(now, businessRules));

  createRoot(container).render(
    <StrictMode>
      <App initialDraft={initialDraft} />
    </StrictMode>,
  );
});
