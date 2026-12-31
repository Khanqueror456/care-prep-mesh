export const LAB_INFO = {
  name: 'ClearPrep Diagnostics',
  branch: 'Indiranagar, Bengaluru',
  hours: 'Mon–Sun, 07:00 AM – 06:30 PM IST',
  currency: 'INR'
};

export const DIAGNOSTIC_TESTS = [
  {
    id: 'lipid_panel',
    name: 'Fasting Lipid Profile',
    category: 'Blood Chemistry',
    fee_inr: 650,
    requires_fasting: true,
    fasting_hours_min: 10,
    fasting_hours_max: 12,
    morning_only: true,
    requires_full_bladder: false,
    tat_hours: 8,
    prep_note: '10–12 hour overnight fast required. Plain water only; avoid alcohol for 24 hours prior.'
  },
  {
    id: 'thyroid_tsh',
    name: 'Thyroid Panel (TSH, FT3, FT4)',
    category: 'Endocrinology',
    fee_inr: 550,
    requires_fasting: true,
    fasting_hours_min: 8,
    fasting_hours_max: 10,
    morning_only: true,
    requires_full_bladder: false,
    tat_hours: 28,
    prep_note: 'Morning blood draw recommended (before 10:30 AM) because TSH levels fluctuate through the day.'
  },
  {
    id: 'fasting_glucose',
    name: 'Fasting Blood Glucose (FBS)',
    category: 'Diabetes Care',
    fee_inr: 180,
    requires_fasting: true,
    fasting_hours_min: 8,
    fasting_hours_max: 10,
    morning_only: true,
    requires_full_bladder: false,
    tat_hours: 4,
    prep_note: '8–10 hour overnight fast. Plain water is allowed; no tea, coffee, or chewing gum.'
  },
  {
    id: 'usg_abdomen',
    name: 'Ultrasound Whole Abdomen',
    category: 'Imaging',
    fee_inr: 1400,
    requires_fasting: true,
    fasting_hours_min: 6,
    fasting_hours_max: 8,
    morning_only: false,
    requires_full_bladder: true,
    tat_hours: 4,
    prep_note: '6–8 hour fast plus a full bladder (drink 750 ml plain water 45 minutes before the scan and hold urine).'
  },
  {
    id: 'hba1c',
    name: 'HbA1c (3-Month Average Glucose)',
    category: 'Diabetes Care',
    fee_inr: 480,
    requires_fasting: false,
    fasting_hours_min: 0,
    fasting_hours_max: 0,
    morning_only: false,
    requires_full_bladder: false,
    tat_hours: 6,
    prep_note: 'No fasting required. Can be taken at any time of day.'
  },
  {
    id: 'vitamin_d',
    name: 'Vitamin D (25-Hydroxy)',
    category: 'Vitamins & Minerals',
    fee_inr: 1100,
    requires_fasting: false,
    fasting_hours_min: 0,
    fasting_hours_max: 0,
    morning_only: false,
    requires_full_bladder: false,
    tat_hours: 24,
    prep_note: 'No fasting required. Report available within 24 hours.'
  }
];

export const MEDICATION_PREP_RULES = [
  {
    id: 'levothyroxine_tsh_timing',
    keywords: ['thyronorm', 'eltroxin', 'levothyroxine', 'thyrox'],
    affects_tests: ['thyroid_tsh'],
    severity: 'high',
    title: 'Take Thyroid Tablet AFTER Blood Draw',
    guidance:
      'Take your morning levothyroxine dose immediately AFTER sample collection, not before. Taking it beforehand can temporarily spike FT4 and skew thyroid review.'
  },
  {
    id: 'biotin_immunoassay_interference',
    keywords: ['biotin', 'multivitamin', 'hair supplement'],
    affects_tests: ['thyroid_tsh', 'vitamin_d'],
    severity: 'high',
    title: 'Biotin Can Skew Thyroid & Vitamin D Assays',
    guidance:
      'High-dose biotin supplements interfere with lab immunoassays. Ask your doctor whether to pause biotin 48 hours before sample collection.'
  },
  {
    id: 'oral_hypoglycemic_fasting',
    keywords: ['metformin', 'glycomet', 'glimepiride', 'amaryl', 'insulin'],
    affects_tests: ['fasting_glucose'],
    severity: 'high',
    title: 'Coordinate Morning Diabetes Dose With Fasting Draw',
    guidance:
      'Do not take morning blood-sugar lowering doses on an empty stomach without your doctor’s explicit instructions—bring the dose with you to take with breakfast right after the draw.'
  }
];

export const INITIAL_SLOTS = [
  {
    id: 'slot_jan12_0730',
    label: 'Tue, Jan 12 · 07:30 AM IST',
    start_iso: '2027-01-12T07:30:00+05:30',
    is_morning_fasting_window: true,
    remaining_spots: 4
  },
  {
    id: 'slot_jan12_0830',
    label: 'Tue, Jan 12 · 08:30 AM IST',
    start_iso: '2027-01-12T08:30:00+05:30',
    is_morning_fasting_window: true,
    remaining_spots: 3
  },
  {
    id: 'slot_jan12_1130',
    label: 'Tue, Jan 12 · 11:30 AM IST',
    start_iso: '2027-01-12T11:30:00+05:30',
    is_morning_fasting_window: false,
    remaining_spots: 5
  },
  {
    id: 'slot_jan12_1530',
    label: 'Tue, Jan 12 · 03:30 PM IST',
    start_iso: '2027-01-12T15:30:00+05:30',
    is_morning_fasting_window: false,
    remaining_spots: 6
  },
  {
    id: 'slot_jan13_0800',
    label: 'Wed, Jan 13 · 08:00 AM IST',
    start_iso: '2027-01-13T08:00:00+05:30',
    is_morning_fasting_window: true,
    remaining_spots: 4
  },
  {
    id: 'slot_jan13_1600',
    label: 'Wed, Jan 13 · 04:00 PM IST',
    start_iso: '2027-01-13T16:00:00+05:30',
    is_morning_fasting_window: false,
    remaining_spots: 5
  }
];