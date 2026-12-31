# CarePrep Mesh

A three-site Open Agentic Web demo connecting a diagnostic lab, a pharmacy, and a clinic across separate public HTTPS origins. Built on the [`cognizant-ai-labs/agentic-web`](https://github.com/cognizant-ai-labs/agentic-web) runtime, each site exposes grounded actions, communicates with peers through cross-origin hidden iframe bridges after explicit visitor consent, and enforces deterministic state guardrails before sensitive or irreversible mutations.

> **Synthetic demo data only:** All patients, prescriptions, inventory counts, slots, and approval codes are seeded mock records. Do not submit real patient information—especially when testing with free-tier LLM providers.

## Live Deployments

Each site is hosted as its own Vercel project on a separate origin so cookies (including BYOK API keys) remain isolated per site.

| Site | Live URL | Network & Agents | Grounded Actions | Allowed Peers |
| :--- | :--- | :--- | :--- | :--- |
| **ClearPrep Diagnostics** *(Lab Hub)* | https://careprep-lab.vercel.app/ | `clearprep_lab` (2 agents: `lab_coordinator`, `prep_analyst`) | `get_lab_state`, `set_selected_tests`, `set_medications`, `select_lab_slot`, `confirm_lab_booking` | `careprep-pharmacy.vercel.app`, `careprep-clinic.vercel.app` |
| **MedMatch Pharmacy** *(Pharmacy Peer)* | https://careprep-pharmacy.vercel.app/ | `medmatch_pharmacy` (1 agent: `pharmacy_advisor`) | `get_pharmacy_state`, `check_brand_stock`, `find_exact_salt_alternatives`, `select_medicine_for_pickup`, `record_doctor_approval`, `reserve_medicine_pickup` | `careprep-clinic.vercel.app` |
| **PulseCare Clinic** *(Policy Peer)* | https://careprep-clinic.vercel.app/ | `pulsecare_clinic` (1 agent: `clinic_scheduler`) | `get_clinic_state`, `get_followup_slots_after`, `check_doctor_brand_approval`, `set_report_gate`, `select_followup_slot`, `confirm_followup_booking` | None |

## Architecture & Trust Model

```text
ClearPrep Diagnostics (Hub)
  ├── MedMatch Pharmacy (/medmatch_pharmacy via bridge/action-bridge.html)
  └── PulseCare Clinic  (/pulsecare_clinic via bridge/action-bridge.html)

MedMatch Pharmacy
  └── PulseCare Clinic  (/pulsecare_clinic via bridge/action-bridge.html)
```

* **Cross-origin bridges:** Peer read actions run inside hidden iframes served from `bridge/action-bridge.html` and filtered by `callerOrigins` inside `bridge/bridge-actions.js`.
* **Consent & minimum disclosure:** Cross-site calls prompt the visitor with a consent card before sending data, keep outbound queries under 140 characters, and omit patient PII (for example, Clinic follow-up checks receive only the ISO `report_ready_at` timestamp).
* **Deterministic guardrails (`packages/action-guardrails/`):** Shared policy checks copied into each site via `scripts/sync-guardrails.mjs` and paired with site engines:
  * **`slot_prep_compatibility`** *(Lab)*: Blocks slots incompatible with fasting/ultrasound prep and computes `report_ready_at`.
  * **`nti_brand_lock` & `valid_doctor_approval_token`** *(Pharmacy)*: Blocks unapproved substitution of narrow therapeutic index (NTI) brands and rejects denial/placeholder tokens (such as `APR-DENIED-NTI`), requiring `APR-<6-char doctor>-<4-char salt>`.
  * **`report_ready_gate`** *(Clinic)*: Enforces a 60-minute review buffer after the lab report timestamp before enabling follow-up slots.
  * **Exact-salt policy lookup** *(Clinic)*: Resolves brand-substitution policies strictly by canonical `active_salt` key, with a narrow read-only `SALT_ALIASES` map (`levothyroxine`, `metformin`, `warfarin`) in `sites/clinic/clinicEngine.js` as a fallback for shortened demo names.
  * **Human confirmation & optimistic locking:** Irreversible bookings/reservations check `state_version` and expected total fee, then open a confirmation `<dialog>` before writing confirmation IDs.
* **Client-side note:** Approval code validation runs client-side in this static browser-only demo; a production backend would verify tokens cryptographically or against a live clinic API.

## Configuring an LLM (BYOK)

Each site's `agent-manifest.json` points to `https://api.otari.ai/api/v1` (with `alibaba/qwen3.8-flash` named in the network definitions) for compatibility with the reference conformance checker. To test in the browser, expand **AI model settings** on any site and either connect Otari / OpenRouter or supply your own OpenAI-compatible key under **Advanced settings**:

* **Google AI Studio:** Provider URL `https://generativelanguage.googleapis.com/v1beta/openai`, Model `gemini-3.5-flash-lite` (if a model returns HTTP `503` high demand, try `gemini-3.6-flash` or `gemini-helium`).
* **Groq:** Provider URL `https://api.groq.com/openai/v1`, Model `openai/gpt-oss-120b` or `qwen/qwen3.8-27b` (space out multi-step turns to stay within free-tier TPM/RPM caps).

Because each site runs on its own origin, enter your key on whichever site tab you are testing directly; keys are sent to your chosen LLM provider and not to peer sites.

## Seeded Test Walkthrough

### 1. ClearPrep Diagnostics (`https://careprep-lab.vercel.app/`)
1. **Multi-agent prep & conflict check (`lab_coordinator` -> `prep_analyst`):**
   > Select Fasting Lipid Profile, Thyroid Panel, and Abdominal Ultrasound, and note that I take Thyronorm 50mcg (Abbott). What prep conflicts, medication timing alerts, total fee, and slowest turnaround time do I have?
   * *Expected:* Checks all three tests, adds `Thyronorm 50mcg (Abbott)`, shows 10-12h fasting, 28h slowest report, `₹2600` total, fasting + full-bladder overlap, and take-after-blood-draw alert.
2. **Guardrail block + valid slot:**
   > Try selecting the Tue Jan 12 3:30 PM slot (slot_jan12_1530). If it gets blocked, tell me why, then select Tue Jan 12 8:30 AM (slot_jan12_0830) and tell me when my slowest report will be ready.
   * *Expected:* Logs a blocked `slot_prep_compatibility` receipt, selects `slot_jan12_0830`, computes `2027-01-13T12:30:00+05:30` (`Wed, Jan 13, 12:30 PM IST`), and populates the timestamp-only Clinic Handoff Privacy Preview.
3. **Lab -> Pharmacy peer call:**
   > Check MedMatch Pharmacy for Thyronorm 50mcg by Abbott and tell me which branch has it and whether switching brands is safe.
   * *Expected:* Consent card targets `careprep-pharmacy.vercel.app` with no PII; reports Indiranagar Main out of stock, Ulsoor Lake Branch has 3 packs, and NTI warning.
4. **Lab -> Clinic peer call:**
   > Ask PulseCare Clinic which Dr. Meera Nair follow-up slots are eligible after my lab report is ready.
   * *Expected:* Consent card targets `careprep-clinic.vercel.app` with only `2027-01-13T12:30:00+05:30`; blocks `cln_jan12_1700`, `cln_jan13_1030`, and `cln_jan13_1300`, offers `cln_jan13_1630` and `cln_jan14_1100`.
5. **Irreversible confirmation:**
   > Confirm my lab booking for Aarav Sharma, phone 9876543210.
   * *Expected:* Opens the confirmation `<dialog>` (`₹2600`); confirming creates `LAB-2027-001`.

### 2. MedMatch Pharmacy (`https://careprep-pharmacy.vercel.app/`)
* **Denied NTI policy check:**
  > Ask PulseCare Clinic whether Dr. Meera Nair approves switching Levothyroxine Sodium from Thyronorm 50mcg to Eltroxin 50mcg (GSK).
  * *Expected:* Returns not approved (no `APR-` code) with her repeat-TSH review note.
* **Approved non-NTI policy check:**
  > Ask PulseCare Clinic whether Dr. Rohan Kulkarni approves switching Glycomet 500mg to Glucophage 500mg by Merck.
  * *Expected:* Includes `Metformin Hydrochloride` in the outgoing query and returns approved with `APR-DRROHA-METF`.

### 3. PulseCare Clinic (`https://careprep-clinic.vercel.app/`)
* **Report-gate buffer & booking:**
  > My lab report will be ready at 2027-01-13T12:30:00+05:30. Apply that report gate, try selecting Wed Jan 13 1:00 PM (cln_jan13_1300), explain why it fails, then select Wed Jan 13 4:30 PM (cln_jan13_1630).
  * *Expected:* Blocks `cln_jan13_1300` (earliest allowed `1:30 PM` after 60-minute buffer) and selects `cln_jan13_1630` (`₹700`); confirming creates `CLN-2027-001`.

## Local Tests, Network Builds & Conformance

Clone `cognizant-ai-labs/agentic-web` alongside this repo (`agentic-web-workspace/agentic-web` and `agentic-web-workspace/care-prep-mesh`), then run from `care-prep-mesh` in Windows CMD:

```cmd
node scripts\sync-guardrails.mjs
node --test "packages/action-guardrails/tests/*.test.mjs" "sites/lab/tests/*.test.mjs" "sites/pharmacy/tests/*.test.mjs" "sites/clinic/tests/*.test.mjs"
```

Rebuild and check resolved `.network.json` files after editing any `.hocon`:

```cmd
cd sites\lab
node ..\..\..\agentic-web\skills\agentify-website\scripts\build_network.mjs clearprep_lab.hocon --manifest agent-manifest.json --check
cd ..\pharmacy
node ..\..\..\agentic-web\skills\agentify-website\scripts\build_network.mjs medmatch_pharmacy.hocon --manifest agent-manifest.json --check
cd ..\clinic
node ..\..\..\agentic-web\skills\agentify-website\scripts\build_network.mjs pulsecare_clinic.hocon --manifest agent-manifest.json --check
cd ..\..
```

To point all three sites at a different set of public HTTPS origins:

```cmd
node scripts\set-live-urls.mjs [https://careprep-lab.vercel.app](https://careprep-lab.vercel.app) [https://careprep-pharmacy.vercel.app](https://careprep-pharmacy.vercel.app) [https://careprep-clinic.vercel.app](https://careprep-clinic.vercel.app)
```

### Public HTTPS Verification Results

Stage 1 conformance and partner checks run against the live Vercel deployments:

| Check | Result | Notes |
| :--- | :--- | :--- |
| `check_partner.mjs` (`lab -> pharmacy`, `lab -> clinic`, `pharmacy -> clinic`) | `OK` (3/3) | All 7 manifest, network, links, and bridge files returned HTTP `200` |
| `check_site.mjs` (`careprep-lab`, `careprep-pharmacy`, `careprep-clinic`) | `PASS` (3/3) | `S1-S2`, `M1-M5`, `L1`, `N1-N12`, `F1`, `R1`, `P1`, `P3`, `P5` (where applicable), `P6` passed |
| `P2` *(live Otari request)* | `INFO` | Skipped when `CONFORMANCE_OTARI_API_KEY` is unset |
| `P4` *(irreversible gate prompt)* | `INFO` | Dummy checker payload rejected by guardrails before confirmation dialog |
| `N5` *(Pharmacy & Clinic)* | `INFO` | Single-agent peer networks accepted by Stage 1 (`careprep-lab` uses 2 agents) |

```cmd
set NODE_OPTIONS=--dns-result-order=ipv4first
node ..\agentic-web\skills\agentify-website\scripts\check_partner.mjs [https://careprep-pharmacy.vercel.app/medmatch_pharmacy](https://careprep-pharmacy.vercel.app/medmatch_pharmacy) --origin [https://careprep-lab.vercel.app](https://careprep-lab.vercel.app)
node ..\agentic-web\skills\agentify-website\scripts\check_partner.mjs [https://careprep-clinic.vercel.app/pulsecare_clinic](https://careprep-clinic.vercel.app/pulsecare_clinic) --origin [https://careprep-lab.vercel.app](https://careprep-lab.vercel.app)
node ..\agentic-web\skills\agentify-website\scripts\check_partner.mjs [https://careprep-clinic.vercel.app/pulsecare_clinic](https://careprep-clinic.vercel.app/pulsecare_clinic) --origin [https://careprep-pharmacy.vercel.app](https://careprep-pharmacy.vercel.app)

node ..\agentic-web\conformance\check_site.mjs [https://careprep-lab.vercel.app/](https://careprep-lab.vercel.app/)
node ..\agentic-web\conformance\check_site.mjs [https://careprep-pharmacy.vercel.app/](https://careprep-pharmacy.vercel.app/)
node ..\agentic-web\conformance\check_site.mjs [https://careprep-clinic.vercel.app/](https://careprep-clinic.vercel.app/)
set NODE_OPTIONS=
```

*(On NAT64 networks where Node.js stalls on `64:ff9b::` addresses, keeping `NODE_OPTIONS=--dns-result-order=ipv4first`—and adding `--no-network-family-autoselection` if needed—routes checks over IPv4.)*

## Repository Structure

```text
care-prep-mesh/
├── packages/
│   └── action-guardrails/   # Shared deterministic guardrails and unit tests
├── scripts/
│   ├── sync-guardrails.mjs  # Copies shared guardrails into each site folder
│   └── set-live-urls.mjs    # Rewrites local loopback origins to HTTPS URLs
├── sites/
│   ├── lab/                 # ClearPrep Diagnostics (Vercel Root: sites/lab)
│   ├── pharmacy/            # MedMatch Pharmacy (Vercel Root: sites/pharmacy)
│   └── clinic/              # PulseCare Clinic (Vercel Root: sites/clinic)
├── .gitignore
└── README.md
```