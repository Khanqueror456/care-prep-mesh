export const CLINIC_INFO = {
  name: 'PulseCare Clinic',
  branch: 'Indiranagar, Bengaluru',
  hours: 'Mon–Sat, 09:00 AM – 07:00 PM IST',
  currency: 'INR',
  followup_buffer_minutes: 60
};

export const DOCTORS = [
  {
    id: 'dr_meera_nair',
    name: 'Dr. Meera Nair',
    specialty: 'Endocrinology & Internal Medicine',
    consultation_fee_inr: 700,
    approves_substitutions: {
      levothyroxine_sodium: {
        allowed: false,
        note: 'Keep the exact prescribed levothyroxine brand (for example, Thyronorm by Abbott) until repeat TSH review. Brand switching requires an in-person consult.'
      }
    }
  },
  {
    id: 'dr_rohan_kulkarni',
    name: 'Dr. Rohan Kulkarni',
    specialty: 'General Medicine & Diabetes',
    consultation_fee_inr: 600,
    approves_substitutions: {
      metformin_hydrochloride: {
        allowed: true,
        approved_manufacturers: ['USV', 'Merck'],
        note: 'Immediate-release Metformin 500mg substitution between USV and Merck is approved.'
      },
      aspirin: {
        allowed: true,
        approved_manufacturers: ['USV', 'Bayer'],
        note: 'Equivalent low-dose enteric-coated aspirin brands are approved.'
      }
    }
  },
  {
    id: 'dr_kavita_rao',
    name: 'Dr. Kavita Rao',
    specialty: 'Cardiology',
    consultation_fee_inr: 900,
    approves_substitutions: {
      warfarin_sodium: {
        allowed: false,
        note: 'Warfarin is a narrow-therapeutic-index anticoagulant; brand changes require physician sign-off and INR monitoring.'
      },
      nicoumalone: {
        allowed: false,
        note: 'Maintain the current manufacturer until INR review.'
      }
    }
  }
];

export const INITIAL_FOLLOWUP_SLOTS = [
  {
    id: 'cln_jan12_1700',
    doctor_id: 'dr_meera_nair',
    label: 'Tue, Jan 12 · 05:00 PM IST',
    start_iso: '2027-01-12T17:00:00+05:30',
    remaining_spots: 2
  },
  {
    id: 'cln_jan13_1030',
    doctor_id: 'dr_meera_nair',
    label: 'Wed, Jan 13 · 10:30 AM IST',
    start_iso: '2027-01-13T10:30:00+05:30',
    remaining_spots: 2
  },
  {
    id: 'cln_jan13_1300',
    doctor_id: 'dr_meera_nair',
    label: 'Wed, Jan 13 · 01:00 PM IST',
    start_iso: '2027-01-13T13:00:00+05:30',
    remaining_spots: 2
  },
  {
    id: 'cln_jan13_1630',
    doctor_id: 'dr_meera_nair',
    label: 'Wed, Jan 13 · 04:30 PM IST',
    start_iso: '2027-01-13T16:30:00+05:30',
    remaining_spots: 3
  },
  {
    id: 'cln_jan14_1100',
    doctor_id: 'dr_meera_nair',
    label: 'Thu, Jan 14 · 11:00 AM IST',
    start_iso: '2027-01-14T11:00:00+05:30',
    remaining_spots: 4
  },
  {
    id: 'cln_jan14_1500',
    doctor_id: 'dr_rohan_kulkarni',
    label: 'Thu, Jan 14 · 03:00 PM IST',
    start_iso: '2027-01-14T15:00:00+05:30',
    remaining_spots: 3
  },
  {
    id: 'cln_jan14_1730',
    doctor_id: 'dr_kavita_rao',
    label: 'Thu, Jan 14 · 05:30 PM IST',
    start_iso: '2027-01-14T17:30:00+05:30',
    remaining_spots: 2
  }
];