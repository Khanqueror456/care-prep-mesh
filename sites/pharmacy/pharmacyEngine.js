import { PHARMACY_INFO, PHARMACY_BRANCHES, INITIAL_INVENTORY } from './data.js';
import { createGuardrailRegistry } from './lib/action-guardrails/guardrails.js';
import { requireStateVersion, requireSafetyClearance } from './lib/action-guardrails/rules.js';

function normalize(value) {
  return String(value || '').trim().toLowerCase();
}

export function createPharmacyPage() {
  const registry = createGuardrailRegistry();

  const state = {
    state_version: 1,
    inventory: INITIAL_INVENTORY.map((item) => ({
      ...item,
      stock: { ...item.stock }
    })),
    active_selection: null,
    reservations: []
  };

  function getItemById(id) {
    return state.inventory.find((item) => item.id === id) || null;
  }

  function getBranchById(id) {
    return PHARMACY_BRANCHES.find((branch) => branch.id === id) || null;
  }

  function formatStockSummary(item) {
    const branch_stock = PHARMACY_BRANCHES.map((branch) => ({
      branch_id: branch.id,
      branch_name: branch.name,
      units_available: item.stock[branch.id] ?? 0
    }));

    return {
      id: item.id,
      brand: item.brand,
      manufacturer: item.manufacturer,
      active_salt: item.active_salt,
      strength: item.strength,
      pack_size: item.pack_size,
      mrp_inr: item.mrp_inr,
      is_nti: item.is_nti,
      nti_note: item.nti_note,
      branch_stock,
      available_at_branch_ids: branch_stock
        .filter((b) => b.units_available > 0)
        .map((b) => b.branch_id),
      out_of_stock_at_branch_ids: branch_stock
        .filter((b) => b.units_available <= 0)
        .map((b) => b.branch_id)
    };
  }

  function findExactSaltAlternatives({ active_salt, strength, exclude_id = null } = {}) {
    const saltKey = normalize(active_salt);
    const strengthKey = normalize(strength);

    if (!saltKey) {
      return { ok: false, reason: 'Please provide an active_salt name to find alternatives.' };
    }

    const matches = state.inventory
      .filter((item) => {
        if (exclude_id && item.id === exclude_id) return false;
        const saltMatch = normalize(item.active_salt) === saltKey;
        const strengthMatch = !strengthKey || normalize(item.strength) === strengthKey;
        return saltMatch && strengthMatch;
      })
      .map((item) => ({
        ...formatStockSummary(item),
        is_brand_substitution: true,
        requires_doctor_approval: item.is_nti
      }));

    return {
      ok: true,
      active_salt,
      strength: strength || null,
      alternatives: matches
    };
  }

  function checkBrandStock({ brand, manufacturer = '', strength = '' } = {}) {
    const brandKey = normalize(brand);
    const mfgKey = normalize(manufacturer);
    const strengthKey = normalize(strength);

    if (!brandKey) {
      return { ok: false, reason: 'Please provide a medicine brand name to check stock.' };
    }

    const exactMatchesRaw = state.inventory.filter((item) => {
      const bMatch = normalize(item.brand).includes(brandKey);
      const mMatch = !mfgKey || normalize(item.manufacturer).includes(mfgKey);
      const sMatch = !strengthKey || normalize(item.strength).includes(strengthKey);
      return bMatch && mMatch && sMatch;
    });

    if (exactMatchesRaw.length === 0) {
      return {
        ok: true,
        found: false,
        query: { brand, manufacturer: manufacturer || null, strength: strength || null },
        exact_matches: [],
        exact_salt_alternatives: [],
        warnings: [
          `No inventory record matched brand "${brand}"${manufacturer ? ` by ${manufacturer}` : ''}. Verify spelling or search by active salt.`
        ]
      };
    }

    const exact_matches = exactMatchesRaw.map(formatStockSummary);
    const primary = exactMatchesRaw[0];
    const altResult = findExactSaltAlternatives({
      active_salt: primary.active_salt,
      strength: primary.strength,
      exclude_id: primary.id
    });

    const warnings = [];
    if (primary.is_nti) {
      warnings.push(primary.nti_note);
    }
    if (primary.stock.main_indiranagar <= 0 && primary.stock.branch_ulsoor > 0) {
      warnings.push(
        `${primary.brand} (${primary.manufacturer}) is out of stock at Indiranagar Main Branch, with ${primary.stock.branch_ulsoor} pack(s) available at Ulsoor Lake Branch.`
      );
    }

    // Minimal peer-safe output: no patient PII included
    return {
      ok: true,
      found: true,
      query: { brand, manufacturer: manufacturer || null, strength: strength || null },
      exact_matches,
      exact_salt_alternatives: altResult.ok ? altResult.alternatives : [],
      warnings
    };
  }

  function getSelectionDetails() {
    if (!state.active_selection) return null;
    const sel = state.active_selection;
    const selectedItem = getItemById(sel.selected_item_id);
    const prescribedItem = getItemById(sel.prescribed_item_id);
    const branch = getBranchById(sel.branch_id);
    if (!selectedItem || !prescribedItem || !branch) return null;

    const is_brand_substitution = selectedItem.id !== prescribedItem.id;
    const is_nti = prescribedItem.is_nti || selectedItem.is_nti;
    const approvalValid = Boolean(
      sel.doctor_approval &&
      sel.doctor_approval.approved_item_id === selectedItem.id &&
      sel.doctor_approval.approval_code
    );

    return {
      prescribed_item_id: prescribedItem.id,
      prescribed_brand: prescribedItem.brand,
      prescribed_manufacturer: prescribedItem.manufacturer,
      selected_item_id: selectedItem.id,
      selected_brand: selectedItem.brand,
      selected_manufacturer: selectedItem.manufacturer,
      active_salt: selectedItem.active_salt,
      strength: selectedItem.strength,
      branch_id: branch.id,
      branch_name: branch.name,
      quantity: sel.quantity,
      unit_mrp_inr: selectedItem.mrp_inr,
      total_inr: selectedItem.mrp_inr * sel.quantity,
      is_nti,
      is_brand_substitution,
      requires_doctor_approval: is_nti && is_brand_substitution,
      doctor_approved: approvalValid,
      doctor_approval: sel.doctor_approval || null,
      nti_note: is_nti ? (prescribedItem.nti_note || selectedItem.nti_note) : null
    };
  }

  function getState() {
    return {
      ok: true,
      pharmacy: PHARMACY_INFO,
      state_version: state.state_version,
      branches: PHARMACY_BRANCHES,
      inventory: state.inventory.map(formatStockSummary),
      active_selection: getSelectionDetails(),
      reservations: [...state.reservations],
      guardrail_receipts: registry.getReceipts()
    };
  }

  const selectMedicineForPickup = registry.guardAction({
    name: 'select_medicine_for_pickup',
    effect: 'write',
    preconditions: [
      requireSafetyClearance({
        id: 'valid_medicine_and_branch_stock',
        description: 'Ensures prescribed/selected items exist, branch is valid, and branch has enough stock.',
        evaluateRisk: ({ prescribed_item_id, selected_item_id, branch_id, quantity = 1 }) => {
          const prescribed = getItemById(prescribed_item_id || selected_item_id);
          const selected = getItemById(selected_item_id);
          const branch = getBranchById(branch_id);

          if (!selected) {
            return {
              blocked: true,
              reason: `Unknown selected_item_id "${selected_item_id}".`,
              requiredStep: 'Call check_brand_stock or get_pharmacy_state to retrieve valid item IDs.'
            };
          }
          if (!prescribed) {
            return {
              blocked: true,
              reason: `Unknown prescribed_item_id "${prescribed_item_id}".`
            };
          }
          if (normalize(prescribed.active_salt) !== normalize(selected.active_salt) ||
            normalize(prescribed.strength) !== normalize(selected.strength)) {
            return {
              blocked: true,
              reason: `Selected item "${selected.brand}" does not match prescribed active salt/strength (${prescribed.active_salt} ${prescribed.strength}).`,
              requiredStep: 'Select either the exact prescribed brand or a matching salt and strength alternative.'
            };
          }
          if (!branch) {
            return {
              blocked: true,
              reason: `Unknown branch_id "${branch_id}".`,
              requiredStep: `Choose one of: ${PHARMACY_BRANCHES.map((b) => b.id).join(', ')}.`
            };
          }
          const qty = Number(quantity);
          if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
            return {
              blocked: true,
              reason: 'Quantity must be a whole number between 1 and 10.'
            };
          }
          const available = selected.stock[branch.id] ?? 0;
          if (available < qty) {
            const otherBranches = PHARMACY_BRANCHES
              .filter((b) => (selected.stock[b.id] ?? 0) >= qty)
              .map((b) => `${b.name} (${selected.stock[b.id]} left)`);
            const hint = otherBranches.length > 0
              ? `Try an in-stock branch: ${otherBranches.join(', ')}.`
              : 'Check exact-salt alternatives or request doctor guidance.';
            return {
              blocked: true,
              reason: `${selected.brand} (${selected.manufacturer}) has only ${available} pack(s) available at ${branch.name} (requested ${qty}).`,
              requiredStep: hint
            };
          }
          return { blocked: false, note: `Verified ${available} pack(s) at ${branch.name}.` };
        }
      })
    ],
    execute({ prescribed_item_id, selected_item_id, branch_id, quantity = 1 }) {
      const effectivePrescribedId = prescribed_item_id || selected_item_id;
      state.active_selection = {
        prescribed_item_id: effectivePrescribedId,
        selected_item_id,
        branch_id,
        quantity: Number(quantity),
        doctor_approval: null
      };
      state.state_version += 1;
      return {
        ok: true,
        state_version: state.state_version,
        active_selection: getSelectionDetails()
      };
    }
  });

  const recordDoctorApproval = registry.guardAction({
    name: 'record_doctor_approval',
    effect: 'write',
    preconditions: [
      requireSafetyClearance({
        id: 'valid_doctor_approval_token',
        description: 'Validates doctor brand-substitution approval code against the active selection.',
        evaluateRisk: ({ approval_code, approved_item_id, doctor_name }) => {
          if (!state.active_selection) {
            return {
              blocked: true,
              reason: 'Select a medicine for pickup before recording doctor approval.',
              requiredStep: 'Call select_medicine_for_pickup first.'
            };
          }
          const code = String(approval_code || '').trim().toUpperCase();
          if (/(DENIED|REJECT|BLOCK|NONE|NULL|FALSE|INVALID)/.test(code)) {
            return {
              blocked: true,
              reason: `Approval code "${code}" indicates a denial or placeholder, not a valid doctor approval.`,
              requiredStep: 'Do not substitute an NTI brand without an actual approved APR- code from the Clinic peer.'
            };
          }

          if (!/^APR-[A-Z0-9]{6}-[A-Z0-9]{4}$/.test(code)) {
            return {
              blocked: true,
              reason: 'Invalid approval_code format (expected APR-<6-char doctor>-<4-char salt> from the Clinic peer).',
              requiredStep: 'Call check_doctor_brand_approval on the Clinic peer first.'
            };
          }
          if (approved_item_id !== state.active_selection.selected_item_id) {
            return {
              blocked: true,
              reason: `Approval applies to "${approved_item_id}", which does not match selected item "${state.active_selection.selected_item_id}".`
            };
          }
          if (!doctor_name || String(doctor_name).trim().length < 2) {
            return {
              blocked: true,
              reason: 'Please provide the approving doctor name.'
            };
          }
          return { blocked: false, note: `Validated approval token ${code}.` };
        }
      })
    ],
    execute({ approval_code, approved_item_id, doctor_name }) {
      state.active_selection.doctor_approval = {
        approval_code: String(approval_code).trim().toUpperCase(),
        approved_item_id,
        doctor_name: String(doctor_name).trim(),
        recorded_at: new Date().toISOString()
      };
      state.state_version += 1;
      return {
        ok: true,
        state_version: state.state_version,
        active_selection: getSelectionDetails()
      };
    }
  });

  function validateReservation({ patient_name, patient_phone, state_version, expected_total_inr } = {}) {
    const details = getSelectionDetails();
    if (!details) {
      return { ok: false, reason: 'No medicine selected for pickup. Select an item and branch first.' };
    }
    const item = getItemById(details.selected_item_id);
    if (!item || (item.stock[details.branch_id] ?? 0) < details.quantity) {
      return { ok: false, reason: 'Selected branch no longer has sufficient stock.' };
    }
    if (!patient_name || String(patient_name).trim().length < 2) {
      return { ok: false, reason: 'Please provide a pickup name (at least 2 characters).' };
    }
    if (!patient_phone || !/^\+?[0-9\s-]{8,15}$/.test(String(patient_phone).trim())) {
      return { ok: false, reason: 'Please provide a valid phone number (8–15 digits).' };
    }
    if (state_version !== undefined && Number(state_version) !== state.state_version) {
      return {
        ok: false,
        reason: `Page state changed (expected version ${state.state_version}, got ${state_version}). Re-check selection details.`
      };
    }
    if (expected_total_inr !== undefined && Number(expected_total_inr) !== details.total_inr) {
      return {
        ok: false,
        reason: `Total price mismatch (expected ₹${details.total_inr}, got ₹${expected_total_inr}).`
      };
    }

    return {
      ok: true,
      summary: {
        patient_name: String(patient_name).trim(),
        patient_phone: String(patient_phone).trim(),
        brand: details.selected_brand,
        manufacturer: details.selected_manufacturer,
        branch_name: details.branch_name,
        quantity: details.quantity,
        total_inr: details.total_inr,
        is_brand_substitution: details.is_brand_substitution,
        requires_doctor_approval: details.requires_doctor_approval,
        doctor_approved: details.doctor_approved
      }
    };
  }

  const reserveMedicinePickup = registry.guardAction({
    name: 'reserve_medicine_pickup',
    effect: 'irreversible',
    preconditions: [
      requireStateVersion(() => state.state_version),
      requireSafetyClearance({
        id: 'pharmacy_reservation_readiness',
        description: 'Validates active pickup selection, branch stock, total agreement, and contact fields.',
        evaluateRisk: (args) => {
          const check = validateReservation(args);
          if (!check.ok) {
            return { blocked: true, reason: check.reason };
          }
          return { blocked: false, note: 'Pharmacy pickup pre-check passed.' };
        }
      }),
      requireSafetyClearance({
        id: 'nti_brand_lock',
        description: 'Blocks brand substitution for Narrow Therapeutic Index drugs without doctor approval.',
        evaluateRisk: () => {
          const details = getSelectionDetails();
          if (details && details.is_nti && details.is_brand_substitution && !details.doctor_approved) {
            return {
              blocked: true,
              reason:
                `Cannot reserve ${details.selected_brand} (${details.selected_manufacturer}) in place of prescribed ` +
                `${details.prescribed_brand} (${details.prescribed_manufacturer}): this is a Narrow Therapeutic Index (NTI) drug and needs doctor approval before switching brands.`,
              requiredStep:
                'Either reserve the exact prescribed manufacturer at an in-stock branch, or confirm substitution with the Clinic peer and record the APR- approval code.'
            };
          }
          return { blocked: false, note: 'Exact prescribed manufacturer or approved substitution.' };
        }
      })
    ],
    execute({ patient_name, patient_phone }) {
      const details = getSelectionDetails();
      const item = getItemById(details.selected_item_id);
      item.stock[details.branch_id] -= details.quantity;

      const reservation = {
        reservation_id: `PHM-2027-${String(state.reservations.length + 1).padStart(3, '0')}`,
        patient_name: String(patient_name).trim(),
        patient_phone: String(patient_phone).trim(),
        prescribed_brand: details.prescribed_brand,
        selected_brand: details.selected_brand,
        manufacturer: details.selected_manufacturer,
        branch_id: details.branch_id,
        branch_name: details.branch_name,
        quantity: details.quantity,
        total_inr: details.total_inr,
        is_brand_substitution: details.is_brand_substitution,
        doctor_approval: details.doctor_approval
      };

      state.reservations.push(reservation);
      state.state_version += 1;

      return {
        ok: true,
        state_version: state.state_version,
        reservation
      };
    }
  });

  return {
    getState,
    checkBrandStock,
    findExactSaltAlternatives,
    selectMedicineForPickup,
    recordDoctorApproval,
    validateReservation,
    reserveMedicinePickup
  };
}