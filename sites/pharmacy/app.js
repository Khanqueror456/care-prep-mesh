import { createPharmacyPage } from './pharmacyEngine.js';

const page = createPharmacyPage();
let lastNotice = null;
let lastSearchResult = null;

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

function renderSearchResult(state) {
  const box = document.querySelector('#search-results');
  if (!box) return;
  box.replaceChildren();

  if (!lastSearchResult) {
    box.append(el('p', { className: 'muted', textContent: 'Search by brand and manufacturer (for example, Thyronorm / Abbott) to inspect branch stock and exact-salt alternatives.' }));
    return;
  }

  if (!lastSearchResult.ok) {
    box.append(el('div', { className: 'alert alert-red' }, [el('strong', { textContent: lastSearchResult.reason })]));
    return;
  }

  if (!lastSearchResult.found) {
    box.append(
      el('div', { className: 'alert alert-amber' }, [
        el('strong', { textContent: 'No exact brand match found' }),
        el('p', { textContent: (lastSearchResult.warnings || []).join(' ') })
      ])
    );
    return;
  }

  for (const w of lastSearchResult.warnings || []) {
    box.append(el('div', { className: 'alert alert-amber' }, [el('p', { textContent: w })]));
  }

  const primary = lastSearchResult.exact_matches[0];
  if (primary) {
    box.append(
      el('p', {
        className: 'small-meta',
        textContent: `Exact match: ${primary.brand} (${primary.manufacturer}) · Active salt: ${primary.active_salt} ${primary.strength} · ${lastSearchResult.exact_salt_alternatives.length} same-salt alternative(s) listed below.`
      })
    );
  }
}

function renderInventory(state) {
  const container = document.querySelector('#inventory-list');
  if (!container) return;
  container.replaceChildren();

  const prescribedId = state.active_selection?.prescribed_item_id || null;
  const selectedId = state.active_selection?.selected_item_id || null;
  const selectedBranchId = state.active_selection?.branch_id || null;

  for (const item of state.inventory) {
    const isSelected = selectedId === item.id;
    const badges = [
      el('span', { className: 'badge badge-slate', textContent: item.manufacturer }),
      el('span', { className: 'badge badge-blue', textContent: `${item.active_salt} ${item.strength}` }),
      item.is_nti
        ? el('span', { className: 'badge badge-red', textContent: 'NTI · Brand-Sensitive' })
        : el('span', { className: 'badge badge-green', textContent: 'Standard Salt' })
    ];

    const branchButtons = item.branch_stock.map((b) => {
      const isChosen = isSelected && selectedBranchId === b.branch_id;
      const oos = b.units_available <= 0;
      const targetPrescribedId =
        lastSearchResult?.found &&
        lastSearchResult.exact_matches[0] &&
        lastSearchResult.exact_matches[0].active_salt === item.active_salt &&
        lastSearchResult.exact_matches[0].strength === item.strength
          ? lastSearchResult.exact_matches[0].id
          : prescribedId &&
              state.inventory.find((i) => i.id === prescribedId)?.active_salt === item.active_salt &&
              state.inventory.find((i) => i.id === prescribedId)?.strength === item.strength
            ? prescribedId
            : item.id;

      return el('button', {
        type: 'button',
        className: `slot-btn ${isChosen ? 'is-selected' : ''} ${oos ? 'is-blocked' : ''}`,
        onClick: () => {
          const qtyInput = document.querySelector('#pickup-qty');
          const quantity = Math.max(1, Number(qtyInput?.value || 1));
          const res = page.selectMedicineForPickup({
            prescribed_item_id: targetPrescribedId,
            selected_item_id: item.id,
            branch_id: b.branch_id,
            quantity
          });
          if (!res.ok) setNotice('error', res.reason);
          else if (res.active_selection.requires_doctor_approval) {
            setNotice('error', `Selected ${item.brand} (${item.manufacturer}) as a substitute for ${res.active_selection.prescribed_brand}. Doctor approval (APR- code) is required before reserving.`);
          } else {
            setNotice('ok', `Selected ${item.brand} (${item.manufacturer}) at ${b.branch_name}.`);
          }
          App.render();
        }
      }, [
        el('div', { className: 'slot-label', textContent: b.branch_name.replace(' (Main Branch)', '') }),
        el('div', { className: 'slot-meta', textContent: oos ? 'Out of stock' : `${b.units_available} pack(s) left` })
      ]);
    });

    container.append(
      el('div', { className: `test-card ${isSelected ? 'is-selected' : ''}` }, [
        el('div', { className: 'test-card-top' }, [
          el('div', {}, [
            el('div', { className: 'test-name', textContent: item.brand }),
            el('div', { className: 'test-category', textContent: `${item.pack_size} · ID: ${item.id}` })
          ]),
          el('div', { className: 'test-fee', textContent: `₹${item.mrp_inr}` })
        ]),
        el('div', { className: 'badge-row' }, badges),
        item.nti_note ? el('p', { className: 'test-note', textContent: item.nti_note }) : null,
        el('div', { className: 'slots-grid' }, branchButtons)
      ])
    );
  }
}

function renderActiveSelection(state) {
  const panel = document.querySelector('#selection-panel');
  if (!panel) return;
  panel.replaceChildren();

  const sel = state.active_selection;
  if (!sel) {
    panel.append(el('p', { className: 'muted', textContent: 'Pick a medicine and in-stock branch to prepare a pickup reservation.' }));
    return;
  }

  panel.append(
    el('div', { className: 'metrics-grid' }, [
      el('div', { className: 'metric' }, [
        el('div', { className: 'metric-label', textContent: 'Selected Brand' }),
        el('div', { className: 'metric-value', textContent: `${sel.selected_brand} (${sel.selected_manufacturer})` })
      ]),
      el('div', { className: 'metric' }, [
        el('div', { className: 'metric-label', textContent: 'Estimated Total' }),
        el('div', { className: 'metric-value', textContent: `₹${sel.total_inr} (${sel.quantity}×)` })
      ])
    ])
  );
  panel.append(el('p', { className: 'small-meta', textContent: `Prescribed: ${sel.prescribed_brand} (${sel.prescribed_manufacturer}) · Branch: ${sel.branch_name}` }));

  if (sel.requires_doctor_approval && !sel.doctor_approved) {
    panel.append(
      el('div', { className: 'alert alert-red' }, [
        el('strong', { textContent: 'NTI Brand-Switch Guardrail Active' }),
        el('p', { textContent: 'This is a brand substitution for a Narrow Therapeutic Index medication. Reserve the exact prescribed brand at an in-stock branch, or enter a doctor approval code (APR-...) from PulseCare Clinic.' })
      ])
    );
  } else if (sel.doctor_approved) {
    panel.append(
      el('div', { className: 'alert alert-green' }, [
        el('strong', { textContent: `Doctor Approval Recorded (${sel.doctor_approval.approval_code})` }),
        el('p', { textContent: `Approved by ${sel.doctor_approval.doctor_name}.` })
      ])
    );
  } else if (sel.is_brand_substitution) {
    panel.append(
      el('div', { className: 'alert alert-amber' }, [
        el('strong', { textContent: 'Brand Substitution Selected (Non-NTI)' }),
        el('p', { textContent: 'Confirm with your pharmacist or doctor if you prefer the exact prescribed manufacturer.' })
      ])
    );
  } else {
    panel.append(
      el('div', { className: 'alert alert-green' }, [
        el('strong', { textContent: 'Exact prescribed manufacturer matched.' })
      ])
    );
  }

  const approvedItemInput = document.querySelector('#approval-item-id');
  if (approvedItemInput) approvedItemInput.value = sel.selected_item_id;
}

function renderSummaryAndNotice(state) {
  const summary = document.querySelector('#reservation-summary');
  if (summary) {
    const sel = state.active_selection;
    summary.textContent = sel
      ? `State v${state.state_version} · ${sel.selected_brand} (${sel.selected_manufacturer}) · ₹${sel.total_inr}`
      : `State v${state.state_version} · No medicine selected`;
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

function renderReservations(state) {
  const container = document.querySelector('#reservations-list');
  if (!container) return;
  container.replaceChildren();

  if (state.reservations.length === 0) {
    container.append(el('p', { className: 'muted', textContent: 'No pickup reservations yet.' }));
    return;
  }

  for (const r of state.reservations) {
    container.append(
      el('div', { className: 'booking-item' }, [
        el('div', { className: 'booking-head' }, [
          el('strong', { textContent: r.reservation_id }),
          el('span', { className: 'badge badge-green', textContent: `₹${r.total_inr} held` })
        ]),
        el('p', { textContent: `${r.patient_name} · ${r.selected_brand} (${r.manufacturer}) ×${r.quantity}` }),
        el('p', { className: 'small-meta', textContent: `Pickup: ${r.branch_name}` }),
        r.doctor_approval
          ? el('p', { className: 'small-meta', textContent: `Approval: ${r.doctor_approval.approval_code} (${r.doctor_approval.doctor_name})` })
          : null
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
  const searchForm = document.querySelector('#search-form');
  if (searchForm) {
    searchForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const brand = document.querySelector('#search-brand')?.value || '';
      const manufacturer = document.querySelector('#search-mfg')?.value || '';
      const strength = document.querySelector('#search-strength')?.value || '';
      lastSearchResult = page.checkBrandStock({ brand, manufacturer, strength });
      setNotice(lastSearchResult.ok ? 'ok' : 'error', lastSearchResult.ok ? `Checked stock for "${brand}".` : lastSearchResult.reason);
      App.render();
    });
  }

  document.querySelectorAll('[data-preset-search]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [brand, manufacturer, strength] = btn.getAttribute('data-preset-search').split('|');
      const bEl = document.querySelector('#search-brand');
      const mEl = document.querySelector('#search-mfg');
      const sEl = document.querySelector('#search-strength');
      if (bEl) bEl.value = brand;
      if (mEl) mEl.value = manufacturer;
      if (sEl) sEl.value = strength;
      lastSearchResult = page.checkBrandStock({ brand, manufacturer, strength });
      setNotice('ok', `Checked stock for ${brand} (${manufacturer}).`);
      App.render();
    });
  });

  const approvalForm = document.querySelector('#approval-form');
  if (approvalForm) {
    approvalForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const approval_code = document.querySelector('#approval-code')?.value || '';
      const approved_item_id = document.querySelector('#approval-item-id')?.value || '';
      const doctor_name = document.querySelector('#approval-doctor')?.value || '';
      const res = page.recordDoctorApproval({ approval_code, approved_item_id, doctor_name });
      setNotice(res.ok ? 'ok' : 'error', res.ok ? `Recorded doctor approval ${approval_code.toUpperCase()}.` : res.reason);
      App.render();
    });
  }

  const reserveForm = document.querySelector('#reserve-form');
  if (reserveForm) {
    reserveForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const state = page.getState();
      const patient_name = document.querySelector('#patient-name')?.value || '';
      const patient_phone = document.querySelector('#patient-phone')?.value || '';
      const args = {
        patient_name,
        patient_phone,
        state_version: state.state_version,
        expected_total_inr: state.active_selection?.total_inr ?? 0
      };
      const res = page.reserveMedicinePickup(args);
      setNotice(
        res.ok ? 'ok' : 'error',
        res.ok
          ? `Reserved ${res.reservation.selected_brand} (${res.reservation.reservation_id}) at ${res.reservation.branch_name}.`
          : res.reason
      );
      App.render();
    });
  }

  App.render();
}

export const App = {
  page,
  itemIds() {
    return page.getState().inventory.map((i) => i.id);
  },
  branchIds() {
    return page.getState().branches.map((b) => b.id);
  },
  render() {
    if (typeof document === 'undefined') return;
    const state = page.getState();
    renderSearchResult(state);
    renderInventory(state);
    renderActiveSelection(state);
    renderSummaryAndNotice(state);
    renderReservations(state);
    renderReceipts(state);
  }
};

if (typeof document !== 'undefined') {
  initDom();
}