import { createLabPage } from './prepEngine.js';

const page = createLabPage();
let lastNotice = null; // { kind: 'ok' | 'error', text: string }

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'className') node.className = v;
    else if (k === 'textContent') node.textContent = v;
    else if (k === 'disabled') node.disabled = Boolean(v);
    else if (k === 'checked') node.checked = Boolean(v);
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

function renderTests(state) {
  const container = document.querySelector('#tests-list');
  if (!container) return;
  container.replaceChildren();

  for (const test of state.catalog) {
    const selected = state.selected_test_ids.includes(test.id);
    const badges = [
      test.requires_fasting
        ? el('span', { className: 'badge badge-amber', textContent: `Fasting ${test.fasting_hours_min}–${test.fasting_hours_max}h` })
        : el('span', { className: 'badge badge-slate', textContent: 'No fast' }),
      test.requires_full_bladder
        ? el('span', { className: 'badge badge-blue', textContent: 'Full bladder' })
        : null,
      el('span', { className: 'badge badge-slate', textContent: `Report ~${test.tat_hours}h` })
    ].filter(Boolean);

    const checkbox = el('input', {
      type: 'checkbox',
      id: `test-${test.id}`,
      checked: selected,
      onChange: () => {
        const next = checkbox.checked
          ? [...state.selected_test_ids, test.id]
          : state.selected_test_ids.filter((id) => id !== test.id);
        const res = page.setSelectedTests({ test_ids: next });
        if (!res.ok) setNotice('error', res.reason);
        else if (res.cleared_slot_notice) setNotice('error', res.cleared_slot_notice);
        else setNotice(null, '');
        App.render();
      }
    });

    const card = el('label', { className: `test-card ${selected ? 'is-selected' : ''}`, for: `test-${test.id}` }, [
      el('div', { className: 'test-card-top' }, [
        el('div', { className: 'test-card-check' }, [
          checkbox,
          el('div', {}, [
            el('div', { className: 'test-name', textContent: test.name }),
            el('div', { className: 'test-category', textContent: test.category })
          ])
        ]),
        el('div', { className: 'test-fee', textContent: `₹${test.fee_inr}` })
      ]),
      el('div', { className: 'badge-row' }, badges),
      el('p', { className: 'test-note', textContent: test.prep_note })
    ]);

    container.append(card);
  }
}

function renderMedications(state) {
  const list = document.querySelector('#meds-chips');
  if (!list) return;
  list.replaceChildren();

  if (state.medications.length === 0) {
    list.append(el('span', { className: 'muted', textContent: 'No medications added (optional, stored only in this browser).' }));
    return;
  }

  for (const med of state.medications) {
    list.append(
      el('span', { className: 'med-chip' }, [
        el('span', { textContent: med }),
        el('button', {
          type: 'button',
          className: 'med-chip-remove',
          'aria-label': `Remove ${med}`,
          textContent: '×',
          onClick: () => {
            const next = state.medications.filter((m) => m !== med);
            page.setMedications({ medications: next });
            setNotice(null, '');
            App.render();
          }
        })
      ])
    );
  }
}

function renderPrepPlan(state) {
  const panel = document.querySelector('#prep-plan-panel');
  if (!panel) return;
  panel.replaceChildren();

  const plan = state.prep_plan;
  if (!plan.has_tests) {
    panel.append(el('p', { className: 'muted', textContent: 'Select one or more tests to compute your deterministic prep plan, conflicts, and report SLA.' }));
    return;
  }

  const metrics = el('div', { className: 'metrics-grid' }, [
    el('div', { className: 'metric' }, [
      el('div', { className: 'metric-label', textContent: 'Fasting window' }),
      el('div', { className: 'metric-value', textContent: plan.fasting_window || 'None required' })
    ]),
    el('div', { className: 'metric' }, [
      el('div', { className: 'metric-label', textContent: 'Window rule' }),
      el('div', { className: 'metric-value', textContent: plan.requires_morning_slot ? 'Morning only' : 'Any open slot' })
    ]),
    el('div', { className: 'metric' }, [
      el('div', { className: 'metric-label', textContent: 'Slowest report' }),
      el('div', { className: 'metric-value', textContent: `${plan.max_tat_hours}h` })
    ]),
    el('div', { className: 'metric' }, [
      el('div', { className: 'metric-label', textContent: 'Estimated total' }),
      el('div', { className: 'metric-value', textContent: `₹${plan.total_fee_inr}` })
    ])
  ]);
  panel.append(metrics);

  panel.append(
    el('p', { className: 'small-meta', textContent: `Bottleneck test: ${plan.bottleneck_test}${plan.report_ready_label ? ` · Ready around ${plan.report_ready_label}` : ' · Select a slot to calculate exact report-ready timestamp.'}` })
  );

  for (const conflict of plan.prep_conflicts) {
    panel.append(
      el('div', { className: 'alert alert-amber' }, [
        el('strong', { textContent: `Prep Conflict: ${conflict.title}` }),
        el('p', { textContent: conflict.detail })
      ])
    );
  }

  for (const warn of plan.medication_warnings) {
    panel.append(
      el('div', { className: 'alert alert-red' }, [
        el('strong', { textContent: `Medication Timing: ${warn.title}` }),
        el('p', { textContent: `${warn.guidance} (Matched: ${warn.matched_medications.join(', ')} → ${warn.affected_tests.join(', ')})` })
      ])
    );
  }

  if (plan.prep_conflicts.length === 0 && plan.medication_warnings.length === 0) {
    panel.append(
      el('div', { className: 'alert alert-green' }, [
        el('strong', { textContent: 'No prep conflicts or medication timing warnings detected.' })
      ])
    );
  }
}

function renderSlots(state) {
  const container = document.querySelector('#slots-list');
  if (!container) return;
  container.replaceChildren();

  for (const slot of state.slots) {
    const isSelected = state.selected_slot_id === slot.id;
    const isBlocked = state.selected_test_ids.length > 0 && !slot.compatible;
    const statusLabel = slot.remaining_spots <= 0
      ? 'Full'
      : isBlocked
        ? 'Blocked: Morning fast required'
        : `${slot.remaining_spots} spots left`;

    const btn = el('button', {
      type: 'button',
      className: `slot-btn ${isSelected ? 'is-selected' : ''} ${isBlocked ? 'is-blocked' : ''}`,
      onClick: () => {
        const res = page.selectSlot({ slot_id: slot.id });
        if (!res.ok) setNotice('error', res.reason);
        else setNotice('ok', `Selected slot: ${slot.label}. Report ready around ${res.prep_plan.report_ready_label}.`);
        App.render();
      }
    }, [
      el('div', { className: 'slot-label', textContent: slot.label }),
      el('div', { className: 'slot-meta', textContent: statusLabel })
    ]);

    container.append(btn);
  }
}

function renderSummaryAndNotice(state) {
  const summary = document.querySelector('#booking-summary');
  if (summary) {
    const slot = state.slots.find((s) => s.id === state.selected_slot_id);
    summary.textContent =
      `State v${state.state_version} · ${state.prep_plan.tests.length} test(s) · ` +
      `₹${state.prep_plan.total_fee_inr}` +
      (slot ? ` · ${slot.label}` : ' · No slot selected');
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

function renderHandoff(state) {
  const box = document.querySelector('#handoff-panel');
  if (!box) return;
  box.replaceChildren();

  const handoff = state.prep_plan.handoff_for_clinic;
  if (!handoff) {
    box.append(el('p', { className: 'muted', textContent: 'Select tests and a compatible collection slot to preview the privacy-minimized handoff for the Clinic peer.' }));
    return;
  }

  box.append(
    el('div', { className: 'handoff-grid' }, [
      el('div', { className: 'handoff-col handoff-private' }, [
        el('strong', { textContent: 'Stays strictly in this browser' }),
        el('ul', {}, [
          el('li', { textContent: `Selected tests (${state.prep_plan.tests.length})` }),
          el('li', { textContent: `Medications (${state.medications.length})` }),
          el('li', { textContent: 'Patient name & phone number' })
        ])
      ]),
      el('div', { className: 'handoff-col handoff-shared' }, [
        el('strong', { textContent: 'Safe timestamp payload for Clinic peer' }),
        el('pre', { textContent: JSON.stringify(handoff, null, 2) })
      ])
    ])
  );
}

function renderBookings(state) {
  const container = document.querySelector('#bookings-list');
  if (!container) return;
  container.replaceChildren();

  if (state.bookings.length === 0) {
    container.append(el('p', { className: 'muted', textContent: 'No confirmed lab bookings yet.' }));
    return;
  }

  for (const b of state.bookings) {
    container.append(
      el('div', { className: 'booking-item' }, [
        el('div', { className: 'booking-head' }, [
          el('strong', { textContent: b.booking_id }),
          el('span', { className: 'badge badge-green', textContent: `₹${b.total_fee_inr} confirmed` })
        ]),
        el('p', { textContent: `${b.patient_name} · ${b.slot_label}` }),
        el('p', { className: 'small-meta', textContent: `Tests: ${b.tests.map((t) => t.name).join(', ')}` }),
        el('p', { className: 'small-meta', textContent: `Report ready around: ${b.report_ready_label}` })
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
    container.append(el('p', { className: 'muted', textContent: 'No guardrail checks recorded yet. Interact with the page or assistant to inspect live allow/block receipts.' }));
    return;
  }

  for (const r of receipts.slice(0, 12)) {
    const badgeClass =
      r.outcome === 'allowed'
        ? 'badge-green'
        : r.outcome === 'blocked'
          ? 'badge-red'
          : 'badge-amber';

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
  const medForm = document.querySelector('#med-form');
  const medInput = document.querySelector('#med-input');
  if (medForm && medInput) {
    medForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const raw = medInput.value.trim();
      if (!raw) return;
      const state = page.getState();
      const next = [...new Set([...state.medications, raw])];
      const res = page.setMedications({ medications: next });
      if (!res.ok) setNotice('error', res.reason);
      else {
        medInput.value = '';
        setNotice('ok', `Added "${raw}" locally for prep-interaction checks.`);
      }
      App.render();
    });
  }

  document.querySelectorAll('[data-preset-med]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const medName = btn.getAttribute('data-preset-med');
      const state = page.getState();
      const next = [...new Set([...state.medications, medName])];
      page.setMedications({ medications: next });
      setNotice('ok', `Added "${medName}" locally.`);
      App.render();
    });
  });

  const bookingForm = document.querySelector('#booking-form');
  if (bookingForm) {
    bookingForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const state = page.getState();
      const patient_name = document.querySelector('#patient-name')?.value || '';
      const patient_phone = document.querySelector('#patient-phone')?.value || '';
      const args = {
        patient_name,
        patient_phone,
        state_version: state.state_version,
        expected_total_inr: state.prep_plan.total_fee_inr
      };
      const check = page.validateBooking(args);
      if (!check.ok) {
        setNotice('error', check.reason);
        App.render();
        return;
      }
      const res = page.confirmBooking(args);
      if (!res.ok) setNotice('error', res.reason);
      else setNotice('ok', `Confirmed booking ${res.booking.booking_id}. Report ready around ${res.booking.report_ready_label}.`);
      App.render();
    });
  }

  App.render();
}

export const App = {
  page,
  catalogIds() {
    return page.getState().catalog.map((t) => t.id);
  },
  slotIds() {
    return page.getState().slots.map((s) => s.id);
  },
  render() {
    if (typeof document === 'undefined') return;
    const state = page.getState();
    renderTests(state);
    renderMedications(state);
    renderPrepPlan(state);
    renderSlots(state);
    renderSummaryAndNotice(state);
    renderHandoff(state);
    renderBookings(state);
    renderReceipts(state);
  }
};

if (typeof document !== 'undefined') {
  initDom();
}