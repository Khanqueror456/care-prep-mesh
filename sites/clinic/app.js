import { createClinicPage } from './clinicEngine.js';

const page = createClinicPage();
let lastNotice = null;
let lastPolicyCheck = null;

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k === 'disabled') node.disabled = Boolean(v);
    else if (k === 'selected') node.selected = Boolean(v);
    else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of Array.isArray(children) ? children : [children]) {
    if (child === null || child === undefined) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

function setNotice(kind, text) {
  lastNotice = text ? { kind, text } : null;
}

function renderGate(state) {
  const box = document.querySelector('#gate-status');
  if (!box) return;
  box.replaceChildren();

  if (!state.earliest_after_iso) {
    box.append(
      el('div', { className: 'alert alert-amber' }, [
        el('strong', { textContent: 'Report Gate Locked' }),
        el('p', { textContent: `Enter the verified report_ready_at ISO timestamp from ClearPrep Diagnostics to unlock follow-up slots (with a ${state.buffer_minutes}-minute buffer).` })
      ])
    );
    return;
  }

  box.append(
    el('div', { className: 'alert alert-green' }, [
      el('strong', { textContent: `Report ready: ${state.earliest_after_label}` }),
      el('p', { textContent: `Earliest eligible follow-up (+${state.buffer_minutes}m buffer): ${state.min_allowed_followup_label}` })
    ])
  );
}

function renderSlots(state) {
  const container = document.querySelector('#slots-list');
  if (!container) return;
  container.replaceChildren();

  for (const slot of state.slots) {
    const isSelected = state.selected_slot_id === slot.id;
    const isBlocked = !slot.eligible;

    container.append(
      el('button', {
        type: 'button',
        className: `slot-btn ${isSelected ? 'is-selected' : ''} ${isBlocked ? 'is-blocked' : ''}`,
        onClick: () => {
          const res = page.selectSlot({ slot_id: slot.id });
          if (!res.ok) setNotice('error', res.reason);
          else setNotice('ok', `Selected ${slot.label} with ${slot.doctor_name} (₹${slot.consultation_fee_inr}).`);
          App.render();
        }
      }, [
        el('div', { className: 'slot-label', textContent: slot.label }),
        el('div', { className: 'slot-meta', textContent: `${slot.doctor_name} · ₹${slot.consultation_fee_inr}` }),
        el('div', {
          className: 'small-meta',
          textContent: isBlocked ? `Blocked: ${slot.blocked_reason}` : `${slot.remaining_spots} spot(s) open`
        })
      ])
    );
  }
}

function renderPolicyCheck() {
  const box = document.querySelector('#policy-result');
  if (!box) return;
  box.replaceChildren();

  if (!lastPolicyCheck) return;
  if (!lastPolicyCheck.ok) {
    box.append(el('div', { className: 'alert alert-red' }, [el('p', { textContent: lastPolicyCheck.reason })]));
    return;
  }

  const cls = lastPolicyCheck.approved ? 'alert-green' : 'alert-red';
  box.append(
    el('div', { className: `alert ${cls}` }, [
      el('strong', {
        textContent: lastPolicyCheck.approved
          ? `Approved (${lastPolicyCheck.approval_code})`
          : 'Not Pre-Approved'
      }),
      el('p', { textContent: lastPolicyCheck.note || lastPolicyCheck.reason })
    ])
  );
}

function renderSummaryAndNotice(state) {
  const summary = document.querySelector('#booking-summary');
  if (summary) {
    const slot = state.slots.find((s) => s.id === state.selected_slot_id);
    summary.textContent = slot
      ? `State v${state.state_version} · ${slot.doctor_name} · ${slot.label} · ₹${slot.consultation_fee_inr}`
      : `State v${state.state_version} · No follow-up slot selected`;
  }

  const noticeBox = document.querySelector('#page-notice');
  if (noticeBox) {
    if (!lastNotice || !lastNotice.text) {
      noticeBox.hidden = true;
      noticeBox.textContent = '';
      noticeBox.className = 'notice';
    } else {
      noticeBox.hidden = false;
      noticeBox.textContent = lastNotice.text;
      noticeBox.className = `notice ${lastNotice.kind === 'error' ? 'notice-error' : 'notice-ok'}`;
    }
  }
}

function renderBookings(state) {
  const container = document.querySelector('#bookings-list');
  if (!container) return;
  container.replaceChildren();

  if (state.bookings.length === 0) {
    container.append(el('p', { className: 'muted', textContent: 'No confirmed follow-up appointments yet.' }));
    return;
  }

  for (const b of state.bookings) {
    container.append(
      el('div', { className: 'booking-item' }, [
        el('div', { className: 'booking-head' }, [
          el('strong', { textContent: b.booking_id }),
          el('span', { className: 'badge badge-green', textContent: `₹${b.consultation_fee_inr} confirmed` })
        ]),
        el('p', { textContent: `${b.patient_name} · ${b.doctor_name} · ${b.slot_label}` }),
        el('p', { className: 'small-meta', textContent: `Verified after lab report: ${b.verified_after_report_iso}` })
      ])
    );
  }
}

function renderReceipts(state) {
  const container = document.querySelector('#receipts-list');
  if (!container) return;
  container.replaceChildren();

  const receipts = [...state.guardrail_receipts].reverse();
  if (receipts.length === 0) {
    container.append(el('p', { className: 'muted', textContent: 'No guardrail checks recorded yet.' }));
    return;
  }

  for (const r of receipts.slice(0, 12)) {
    const badgeClass =
      r.outcome === 'allowed' ? 'badge-green' : r.outcome === 'blocked' ? 'badge-red' : 'badge-amber';
    container.append(
      el('div', { className: 'receipt-row' }, [
        el('div', { className: 'receipt-top' }, [
          el('span', { className: 'mono', textContent: `${r.id} · ${r.action} (${r.effect})` }),
          el('span', { className: `badge ${badgeClass}`, textContent: r.outcome })
        ]),
        r.reason
          ? el('div', { className: 'small-meta', textContent: `${r.failedRule ? `[${r.failedRule}] ` : ''}${r.reason}` })
          : el('div', { className: 'small-meta', textContent: `All ${r.checks.length} precondition(s) passed.` })
      ])
    );
  }
}

function initDom() {
  const doctorSelect = document.querySelector('#policy-doctor');
  if (doctorSelect) {
    const state = page.getState();
    doctorSelect.replaceChildren(
      ...state.doctors.map((d) => el('option', { value: d.id, textContent: `${d.name} (${d.specialty})` }))
    );
  }

  const gateForm = document.querySelector('#gate-form');
  if (gateForm) {
    gateForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const iso = document.querySelector('#report-iso')?.value.trim() || '';
      const res = page.setReportGate({ earliest_after_iso: iso });
      setNotice(res.ok ? 'ok' : 'error', res.ok ? `Report gate set to ${iso}. ${res.eligible_slot_ids.length} slot(s) unlocked.` : res.reason);
      App.render();
    });
  }

  document.querySelectorAll('[data-preset-iso]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const iso = btn.getAttribute('data-preset-iso');
      const input = document.querySelector('#report-iso');
      if (input) input.value = iso;
      const res = page.setReportGate({ earliest_after_iso: iso });
      setNotice(res.ok ? 'ok' : 'error', res.ok ? `Report gate set to ${iso}. ${res.eligible_slot_ids.length} slot(s) unlocked.` : res.reason);
      App.render();
    });
  });

  const policyForm = document.querySelector('#policy-form');
  if (policyForm) {
    policyForm.addEventListener('submit', (event) => {
      event.preventDefault();
      lastPolicyCheck = page.checkDoctorBrandApproval({
        doctor_id: document.querySelector('#policy-doctor')?.value || 'dr_meera_nair',
        active_salt: document.querySelector('#policy-salt')?.value || '',
        proposed_manufacturer: document.querySelector('#policy-mfg')?.value || ''
      });
      App.render();
    });
  }

  const bookingForm = document.querySelector('#booking-form');
  if (bookingForm) {
    bookingForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const state = page.getState();
      const slot = state.slots.find((s) => s.id === state.selected_slot_id);
      const patient_name = document.querySelector('#patient-name')?.value || '';
      const patient_phone = document.querySelector('#patient-phone')?.value || '';
      const res = page.confirmBooking({
        patient_name,
        patient_phone,
        state_version: state.state_version,
        expected_fee_inr: slot?.consultation_fee_inr ?? 0
      });
      setNotice(res.ok ? 'ok' : 'error', res.ok ? `Confirmed ${res.booking.booking_id} with ${res.booking.doctor_name}.` : res.reason);
      App.render();
    });
  }

  App.render();
}

export const App = {
  page,
  doctorIds() {
    return page.getState().doctors.map((d) => d.id);
  },
  slotIds() {
    return page.getState().slots.map((s) => s.id);
  },
  render() {
    if (typeof document === 'undefined') return;
    const state = page.getState();
    renderGate(state);
    renderSlots(state);
    renderPolicyCheck();
    renderSummaryAndNotice(state);
    renderBookings(state);
    renderReceipts(state);
  }
};

if (typeof document !== 'undefined') {
  initDom();
}