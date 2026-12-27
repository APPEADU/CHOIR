import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { DEFAULT_IMAGES, DEFAULT_SETTINGS } from './constants';

const DEMO_COLLECTIONS = [
  'members',
  'memberDirectory',
  'leadershipAppointments',
  'programmes',
  'rehearsals',
  'attendance',
  'income',
  'expenses',
  'dues',
  'payments',
  'receipts',
  'musicResources',
  'disciplinaryCases',
  'robes',
  'meetings',
  'announcements',
  'welfare',
  'galleryAlbums',
  'galleryPhotos',
  'galleryVideos',
  'archives',
];

export async function seedDemoData(actorName: string): Promise<number> {
  const now = new Date().toISOString();
  let count = 0;

  // Ensure default branding settings exist
  await setDoc(doc(db, 'systemSettings', 'branding'), DEFAULT_SETTINGS, { merge: true });

  const batch = writeBatch(db);

  // Members (8 sample Ghanaian SDA choir members across SATB)
  const members = [
    { id: 'demo_mem_001', membershipId: 'AESDAC-2026-001', fullName: 'Kwame Mensah-Bonsu', gender: 'Male', voiceCategory: 'Bass', status: 'Active', dateJoined: '2018-03-14', dateOfBirth: '1986-05-22', phone: '+233 24 412 8890', whatsapp: '+233 24 412 8890', email: 'kwame.mb@example.com', address: 'Ashongman Estate, Block B, Accra', emergencyContactName: 'Abena Mensah-Bonsu', emergencyContactPhone: '+233 24 412 8891', nextOfKin: 'Abena Mensah-Bonsu', musicalExperience: '12 years choral bass & sight reading', specialSkills: 'Choir Conducting, Harmony Arrangement', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
    { id: 'demo_mem_002', membershipId: 'AESDAC-2026-002', fullName: 'Akosua Owusu-Afriyie', gender: 'Female', voiceCategory: 'Soprano', status: 'Active', dateJoined: '2019-06-08', dateOfBirth: '1993-11-04', phone: '+233 20 884 1230', whatsapp: '+233 20 884 1230', email: 'akosua.oa@example.com', address: 'Haatso-Ashongman Road, Accra', emergencyContactName: 'Yaw Owusu', emergencyContactPhone: '+233 20 884 1231', nextOfKin: 'Yaw Owusu', musicalExperience: '8 years soprano lead', specialSkills: 'Solo Ministration, Vocal Coaching', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
    { id: 'demo_mem_003', membershipId: 'AESDAC-2026-003', fullName: 'Nana Kofi Boateng', gender: 'Male', voiceCategory: 'Tenor', status: 'Active', dateJoined: '2020-01-19', dateOfBirth: '1991-02-17', phone: '+233 55 319 4401', whatsapp: '+233 55 319 4401', email: 'kofi.boateng@example.com', address: 'Dome Pillar 2, Accra', emergencyContactName: 'Ama Boateng', emergencyContactPhone: '+233 55 319 4402', nextOfKin: 'Ama Boateng', musicalExperience: '6 years tenor & keyboard', specialSkills: 'Organ & Piano Accompaniment', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
    { id: 'demo_mem_004', membershipId: 'AESDAC-2026-004', fullName: 'Efua Serwaa Agyemang', gender: 'Female', voiceCategory: 'Alto', status: 'Active', dateJoined: '2017-09-02', dateOfBirth: '1989-08-30', phone: '+233 26 709 3312', whatsapp: '+233 26 709 3312', email: 'efua.agyemang@example.com', address: 'Ashongman Estate, Phase 2', emergencyContactName: 'Kwadwo Agyemang', emergencyContactPhone: '+233 26 709 3313', nextOfKin: 'Kwadwo Agyemang', musicalExperience: '10 years alto section leader', specialSkills: 'Secretary & Choir Administration', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
    { id: 'demo_mem_005', membershipId: 'AESDAC-2026-005', fullName: 'Daniel Osei-Tutu', gender: 'Male', voiceCategory: 'Tenor', status: 'Active', dateJoined: '2021-04-11', dateOfBirth: '1995-07-12', phone: '+233 54 902 1178', whatsapp: '+233 54 902 1178', email: 'daniel.ot@example.com', address: 'Kwabenya Musuku, Accra', emergencyContactName: 'Grace Osei-Tutu', emergencyContactPhone: '+233 54 902 1179', nextOfKin: 'Grace Osei-Tutu', musicalExperience: '5 years choral tenor', specialSkills: 'Accounting & Treasury Records', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
    { id: 'demo_mem_006', membershipId: 'AESDAC-2026-006', fullName: 'Abigail Naa Lamptey', gender: 'Female', voiceCategory: 'Soprano', status: 'Active', dateJoined: '2022-02-05', dateOfBirth: '1998-03-28', phone: '+233 24 611 9043', whatsapp: '+233 24 611 9043', email: 'abigail.l@example.com', address: 'Taifa-Burkina, Accra', emergencyContactName: 'Isaac Lamptey', emergencyContactPhone: '+233 24 611 9044', nextOfKin: 'Isaac Lamptey', musicalExperience: '4 years campus choir soprano', specialSkills: 'Music Library Cataloguing', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
    { id: 'demo_mem_007', membershipId: 'AESDAC-2026-007', fullName: 'Samuel Adjei-Kwarteng', gender: 'Male', voiceCategory: 'Bass', status: 'Inactive', dateJoined: '2016-11-12', dateOfBirth: '1984-12-09', phone: '+233 27 338 5520', whatsapp: '+233 27 338 5520', email: 'samuel.ak@example.com', address: 'Agbogba Junction, Accra', emergencyContactName: 'Comfort Adjei', emergencyContactPhone: '+233 27 338 5521', nextOfKin: 'Comfort Adjei', musicalExperience: '14 years church bass', specialSkills: 'Logistics & Robe Care', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
    { id: 'demo_mem_008', membershipId: 'AESDAC-2026-008', fullName: 'Beatrice Yaa Asantewaa', gender: 'Female', voiceCategory: 'Alto', status: 'Active', dateJoined: '2023-01-08', dateOfBirth: '1996-09-14', phone: '+233 50 442 7811', whatsapp: '+233 50 442 7811', email: 'beatrice.ya@example.com', address: 'Ashongman Estate, Zone 4', emergencyContactName: 'Mary Asantewaa', emergencyContactPhone: '+233 50 442 7812', nextOfKin: 'Mary Asantewaa', musicalExperience: '5 years alto harmony', specialSkills: 'Welfare Coordination & Counselling', consentGallery: true, isDemo: true, createdAt: now, updatedAt: now },
  ];

  for (const m of members) {
    batch.set(doc(db, 'members', m.id), m);
    batch.set(doc(db, 'memberDirectory', m.id), {
      membershipId: m.membershipId,
      fullName: m.fullName,
      voiceCategory: m.voiceCategory,
      status: m.status,
      consentGallery: m.consentGallery,
      isDemo: true,
    });
    count += 2;
  }

  // Leadership Appointments
  const leaders = [
    { id: 'demo_lead_01', position: 'Elder in Charge of Choir', officerName: 'Elder Emmanuel Darko', membershipId: 'AESDAC-2026-001', termStart: '2025-01-01', termEnd: '2026-12-31', status: 'Current', committee: 'Church Board Oversight', responsibilities: 'Spiritual oversight, church board liaison, and governance support.', isDemo: true },
    { id: 'demo_lead_02', position: 'Choir Leader', officerName: 'Kwame Mensah-Bonsu', membershipId: 'AESDAC-2026-001', termStart: '2025-01-01', termEnd: '2026-12-31', status: 'Current', committee: 'Executive Committee', responsibilities: 'Overall choir supervision, coordination, and annual vision.', isDemo: true },
    { id: 'demo_lead_03', position: 'Choir Secretary', officerName: 'Efua Serwaa Agyemang', membershipId: 'AESDAC-2026-004', termStart: '2025-01-01', termEnd: '2026-12-31', status: 'Current', committee: 'Executive Committee', responsibilities: 'Membership register, attendance records, minutes, and correspondence.', isDemo: true },
    { id: 'demo_lead_04', position: 'Choir Treasurer', officerName: 'Daniel Osei-Tutu', membershipId: 'AESDAC-2026-005', termStart: '2025-01-01', termEnd: '2026-12-31', status: 'Current', committee: 'Finance Committee', responsibilities: 'Income/expenditure ledger, MoMo verification, and digital receipts.', isDemo: true },
    { id: 'demo_lead_05', position: 'Music Director', officerName: 'Akosua Owusu-Afriyie', membershipId: 'AESDAC-2026-002', termStart: '2025-01-01', termEnd: '2026-12-31', status: 'Current', committee: 'Music Committee', responsibilities: 'Musical standards, repertoire planning, and vocal training.', isDemo: true },
    { id: 'demo_lead_06', position: 'Choir Leader', officerName: 'Dcn. Joseph Amoako', membershipId: 'AESDAC-2020-001', termStart: '2022-01-01', termEnd: '2024-12-31', status: 'Historical', committee: 'Past Executives', responsibilities: 'Led the choir through the 2023 Silver Anniversary Concert.', isDemo: true },
  ];
  for (const l of leaders) {
    batch.set(doc(db, 'leadershipAppointments', l.id), l);
    count++;
  }

  // Programmes
  const programmes = [
    { id: 'demo_prog_01', title: 'Sabbath Divine Worship Ministration', category: 'Sabbath Worship & Church Service', date: '2027-01-02', startTime: '09:30', endTime: '12:00', venue: 'Main Sanctuary, Ashongman Estate SDA', description: 'Opening New Year Thanksgiving Sabbath anthem and congregational praise.', dressCode: 'Royal Navy & Gold Robes', organisingCommittee: 'Music & Worship Committee', budget: 450, status: 'Upcoming', assignedSongs: ['The Heavens Declare', 'Great Is Thy Faithfulness'], confirmedMemberIds: ['AESDAC-2026-001', 'AESDAC-2026-002'], isPublic: true, isDemo: true },
    { id: 'demo_prog_02', title: 'Annual Festival of Sacred Praise', category: 'Concert', date: '2027-02-14', startTime: '16:00', endTime: '19:30', venue: 'Ashongman Estate SDA Auditorium', description: 'Evening choral concert featuring guest choirs from Accra North District.', dressCode: 'Royal Navy Robes with Gold Kente Stoles', organisingCommittee: 'Concert Planning Committee', budget: 8500, status: 'Upcoming', assignedSongs: ['Hallelujah Chorus', 'Yen Nyame Ye Kese'], confirmedMemberIds: ['AESDAC-2026-001'], isPublic: true, isDemo: true },
    { id: 'demo_prog_03', title: 'Youth Evangelism Musical Outreach', category: 'Outreach Programme', date: '2027-03-06', startTime: '15:00', endTime: '18:00', venue: 'Dome Community Park', description: 'Open-air evangelistic musical ministration with the Youth Department.', dressCode: 'Choir White & Navy Polo', organisingCommittee: 'Outreach & Evangelism', budget: 2200, status: 'Upcoming', assignedSongs: ['To God Be the Glory'], confirmedMemberIds: [], isPublic: true, isDemo: true },
    { id: 'demo_prog_04', title: '2026 End-of-Year Thanksgiving Service', category: 'Church Anniversary', date: '2026-12-19', startTime: '09:00', endTime: '12:30', venue: 'Main Sanctuary, Ashongman Estate SDA', description: 'Concluding Sabbath praise celebrating God’s faithfulness throughout 2026.', dressCode: 'Full Choir Robes', organisingCommittee: 'Executive Committee', budget: 1800, status: 'Completed', assignedSongs: ['Now Thank We All Our God'], confirmedMemberIds: [], isPublic: true, isDemo: true },
  ];
  for (const p of programmes) {
    batch.set(doc(db, 'programmes', p.id), p);
    count++;
  }

  // Rehearsals
  const rehearsals = [
    { id: 'demo_reh_01', title: 'Tuesday Sectionals & Sight Reading', date: '2026-12-29', startTime: '18:30', endTime: '20:30', venue: 'Choir Fellowship Hall', director: 'Akosua Owusu-Afriyie', songs: ['The Heavens Declare', 'Great Is Thy Faithfulness'], instructions: 'Bring printed scores and pencils. Soprano & Alto meet in Room A.', feedback: 'Strong blend on bar 24-36.', status: 'Scheduled', isDemo: true },
    { id: 'demo_reh_02', title: 'Thursday Combined Dress Rehearsal', date: '2026-12-31', startTime: '18:30', endTime: '20:30', venue: 'Main Sanctuary', director: 'Kwame Mensah-Bonsu', songs: ['The Heavens Declare', 'Yen Nyame Ye Kese'], instructions: 'Full attendance required ahead of New Year Sabbath.', feedback: '', status: 'Scheduled', isDemo: true },
  ];
  for (const r of rehearsals) {
    batch.set(doc(db, 'rehearsals', r.id), r);
    count++;
  }

  // Attendance records
  const attendanceEntries = [
    { id: 'demo_att_01', eventId: 'demo_prog_04', eventTitle: '2026 End-of-Year Thanksgiving Service', eventType: 'Programme', eventDate: '2026-12-19', memberDocId: 'demo_mem_001', membershipId: 'AESDAC-2026-001', memberName: 'Kwame Mensah-Bonsu', voiceCategory: 'Bass', status: 'PRESENT', recordedBy: actorName, isDemo: true },
    { id: 'demo_att_02', eventId: 'demo_prog_04', eventTitle: '2026 End-of-Year Thanksgiving Service', eventType: 'Programme', eventDate: '2026-12-19', memberDocId: 'demo_mem_002', membershipId: 'AESDAC-2026-002', memberName: 'Akosua Owusu-Afriyie', voiceCategory: 'Soprano', status: 'PRESENT', recordedBy: actorName, isDemo: true },
    { id: 'demo_att_03', eventId: 'demo_prog_04', eventTitle: '2026 End-of-Year Thanksgiving Service', eventType: 'Programme', eventDate: '2026-12-19', memberDocId: 'demo_mem_003', membershipId: 'AESDAC-2026-003', memberName: 'Nana Kofi Boateng', voiceCategory: 'Tenor', status: 'LATE', notes: 'Arrived 10 minutes past call time', recordedBy: actorName, isDemo: true },
    { id: 'demo_att_04', eventId: 'demo_prog_04', eventTitle: '2026 End-of-Year Thanksgiving Service', eventType: 'Programme', eventDate: '2026-12-19', memberDocId: 'demo_mem_004', membershipId: 'AESDAC-2026-004', memberName: 'Efua Serwaa Agyemang', voiceCategory: 'Alto', status: 'PRESENT', recordedBy: actorName, isDemo: true },
    { id: 'demo_att_05', eventId: 'demo_prog_04', eventTitle: '2026 End-of-Year Thanksgiving Service', eventType: 'Programme', eventDate: '2026-12-19', memberDocId: 'demo_mem_007', membershipId: 'AESDAC-2026-007', memberName: 'Samuel Adjei-Kwarteng', voiceCategory: 'Bass', status: 'EXCUSED', notes: 'Out of Accra for official duty', recordedBy: actorName, isDemo: true },
    { id: 'demo_att_06', eventId: 'demo_prog_04', eventTitle: '2026 End-of-Year Thanksgiving Service', eventType: 'Programme', eventDate: '2026-12-19', memberDocId: 'demo_mem_008', membershipId: 'AESDAC-2026-008', memberName: 'Beatrice Yaa Asantewaa', voiceCategory: 'Alto', status: 'ABSENT', recordedBy: actorName, isDemo: true },
  ];
  for (const a of attendanceEntries) {
    batch.set(doc(db, 'attendance', a.id), a);
    count++;
  }

  // Income & Expenses
  const incomes = [
    { id: 'demo_inc_01', type: 'income', date: '2026-12-05', category: 'Monthly Choir Dues', description: 'December 2026 batch dues collection', amount: 1850, paymentMethod: 'MTN Mobile Money', party: 'Choir Members', reference: 'MOMO-20261205-A1', recordedBy: actorName, approvalStatus: 'Approved', isDemo: true },
    { id: 'demo_inc_02', type: 'income', date: '2026-12-12', category: 'Donations', description: 'Thanksgiving support from Elder Darko family', amount: 2500, paymentMethod: 'MTN Mobile Money', party: 'Elder Emmanuel Darko', reference: 'MOMO-20261212-B8', recordedBy: actorName, approvalStatus: 'Approved', isDemo: true },
    { id: 'demo_inc_03', type: 'income', date: '2026-12-19', category: 'Concert Proceeds', description: 'Thanksgiving Sabbath love offering', amount: 3420, paymentMethod: 'Cash', party: 'Congregation', reference: 'CASH-20261219-01', recordedBy: actorName, approvalStatus: 'Approved', isDemo: true },
  ];
  for (const i of incomes) {
    batch.set(doc(db, 'income', i.id), i);
    count++;
  }

  const expenses = [
    { id: 'demo_exp_01', type: 'expense', date: '2026-12-10', category: 'Music Materials', description: 'Printing 50 copies of Festival choral scores', amount: 780, paymentMethod: 'Cash', party: 'Accra Print Press', reference: 'EXP-20261210-01', recordedBy: actorName, approvalStatus: 'Approved', isDemo: true },
    { id: 'demo_exp_02', type: 'expense', date: '2026-12-18', category: 'Choir Robes', description: 'Dry cleaning & pressing of 38 choir robes', amount: 1140, paymentMethod: 'MTN Mobile Money', party: 'CleanCare Drycleaners', reference: 'EXP-20261218-02', recordedBy: actorName, approvalStatus: 'Approved', isDemo: true },
    { id: 'demo_exp_03', type: 'expense', date: '2026-12-19', category: 'Feeding', description: 'Choir refreshment for Thanksgiving Sabbath', amount: 950, paymentMethod: 'Cash', party: 'Welfare Catering', reference: 'EXP-20261219-03', recordedBy: actorName, approvalStatus: 'Approved', isDemo: true },
  ];
  for (const e of expenses) {
    batch.set(doc(db, 'expenses', e.id), e);
    count++;
  }

  // Dues
  const dues = [
    { id: 'demo_due_01', membershipId: 'AESDAC-2026-001', memberName: 'Kwame Mensah-Bonsu', title: '2026 Annual Choir Dues', period: '2026', amountDue: 240, amountPaid: 240, status: 'Paid', isDemo: true },
    { id: 'demo_due_02', membershipId: 'AESDAC-2026-002', memberName: 'Akosua Owusu-Afriyie', title: '2026 Annual Choir Dues', period: '2026', amountDue: 240, amountPaid: 160, status: 'Partial', isDemo: true },
    { id: 'demo_due_03', membershipId: 'AESDAC-2026-003', memberName: 'Nana Kofi Boateng', title: '2026 Annual Choir Dues', period: '2026', amountDue: 240, amountPaid: 0, status: 'Unpaid', isDemo: true },
    { id: 'demo_due_04', membershipId: 'AESDAC-2026-004', memberName: 'Efua Serwaa Agyemang', title: '2026 Annual Choir Dues', period: '2026', amountDue: 240, amountPaid: 240, status: 'Paid', isDemo: true },
  ];
  for (const d of dues) {
    batch.set(doc(db, 'dues', d.id), d);
    count++;
  }

  // Sample Mobile Money payment submissions
  const payments = [
    { id: 'demo_pay_01', membershipId: 'AESDAC-2026-002', memberName: 'Akosua Owusu-Afriyie', purpose: 'Monthly Choir Dues', description: 'November & December dues balance', amount: 80, paymentDate: '2026-12-23', paymentMethod: 'MTN Mobile Money', transactionRef: 'MP261223.1408.C90812', status: 'Pending Verification', isDemo: true },
    { id: 'demo_pay_02', membershipId: 'AESDAC-2026-001', memberName: 'Kwame Mensah-Bonsu', purpose: 'Concert Contributions', description: '2027 Annual Festival pledge', amount: 150, paymentDate: '2026-12-20', paymentMethod: 'MTN Mobile Money', transactionRef: 'MP261220.0915.A51204', status: 'Approved', verifiedBy: actorName, receiptNumber: 'RCPT-2026-KM901', isDemo: true },
  ];
  for (const p of payments) {
    batch.set(doc(db, 'payments', p.id), p);
    count++;
  }

  batch.set(doc(db, 'receipts', 'demo_rcpt_01'), {
    receiptNumber: 'RCPT-2026-KM901',
    paymentId: 'demo_pay_02',
    membershipId: 'AESDAC-2026-001',
    memberName: 'Kwame Mensah-Bonsu',
    purpose: 'Concert Contributions',
    amount: 150,
    transactionRef: 'MP261220.0915.A51204',
    issuedDate: '2026-12-20',
    issuedBy: actorName,
    isDemo: true,
  });
  count++;

  // Music library
  const music = [
    { id: 'demo_mus_01', title: 'Great Is Thy Faithfulness', composer: 'William M. Runyan / Thomas O. Chisholm', category: 'Hymns', language: 'English', difficulty: 'Beginner', voiceArrangements: 'SATB', lyrics: 'Great is Thy faithfulness, O God my Father;\nThere is no shadow of turning with Thee;\nThou changest not, Thy compassions, they fail not;\nAs Thou hast been, Thou forever wilt be.\n\nGreat is Thy faithfulness!\nGreat is Thy faithfulness!\nMorning by morning new mercies I see.', approved: true, isDemo: true },
    { id: 'demo_mus_02', title: 'Yɛn Nyame Yɛ Kɛse', composer: 'Ephraim Amu / Traditional Ghanaian', category: 'Choral Arrangements', language: 'Twi', difficulty: 'Intermediate', voiceArrangements: 'SATB', lyrics: 'Yɛn Nyame yɛ kɛse, ɔyɛ ɔhene kɛse;\nYɛbɛkamfo No daa nyinaa,\nƆno na ɔyɛɛ soro ne asase...', approved: true, isDemo: true },
    { id: 'demo_mus_03', title: 'The Heavens Declare', composer: 'Joseph Haydn (Adapted)', category: 'Anthems', language: 'English', difficulty: 'Advanced', voiceArrangements: 'SATB + Organ', lyrics: 'The heavens are telling the glory of God,\nThe wonder of His work displays the firmament.', approved: true, isDemo: true },
  ];
  for (const m of music) {
    batch.set(doc(db, 'musicResources', m.id), m);
    count++;
  }

  // Robes
  const robes = [
    { id: 'demo_robe_01', robeId: 'RB-001', type: 'Navy & Gold Gown', size: 'L', colour: 'Royal Navy / Gold', condition: 'Excellent', status: 'Issued', issuedToName: 'Kwame Mensah-Bonsu', issuedToId: 'AESDAC-2026-001', dateIssued: '2026-01-12', dueReturnDate: '2027-01-31', isDemo: true },
    { id: 'demo_robe_02', robeId: 'RB-002', type: 'Navy & Gold Gown', size: 'M', colour: 'Royal Navy / Gold', condition: 'Good', status: 'Issued', issuedToName: 'Akosua Owusu-Afriyie', issuedToId: 'AESDAC-2026-002', dateIssued: '2026-01-12', dueReturnDate: '2027-01-31', isDemo: true },
    { id: 'demo_robe_03', robeId: 'RB-003', type: 'Navy & Gold Gown', size: 'M', colour: 'Royal Navy / Gold', condition: 'Excellent', status: 'Available', isDemo: true },
    { id: 'demo_robe_04', robeId: 'RB-004', type: 'Navy & Gold Gown', size: 'XL', colour: 'Royal Navy / Gold', condition: 'Needs Repair', status: 'Maintenance', maintenanceNote: 'Hem stitching at bottom seam', isDemo: true },
  ];
  for (const r of robes) {
    batch.set(doc(db, 'robes', r.id), r);
    count++;
  }

  // Meetings
  batch.set(doc(db, 'meetings', 'demo_mtg_01'), {
    title: 'Q1 2027 Executive Planning Meeting',
    category: 'Executive Meeting',
    date: '2027-01-09',
    time: '16:00',
    venue: 'Church Conference Room',
    agenda: '1. Opening prayer\n2. 2027 Annual Festival budget\n3. Choir robe audit\n4. New member orientation',
    minutes: '',
    resolutions: '',
    actionItems: 'Treasurer to present final 2026 cashbook; Librarian to circulate concert scores.',
    confidential: true,
    status: 'Scheduled',
    isDemo: true,
  });
  count++;

  // Announcements
  const announcements = [
    { id: 'demo_ann_01', title: 'New Year Thanksgiving Sabbath Call Time', category: 'Programme Notifications', body: 'All choir members are kindly requested to report at 8:15 AM prompt in full royal navy and gold robes for warm-up before the Divine Worship service.', audience: 'Public', authorName: 'Choir Secretary', date: '2026-12-26', isPinned: true, isDemo: true },
    { id: 'demo_ann_02', title: '2027 Annual Festival Rehearsal Schedule', category: 'Rehearsal Reminders', body: 'Sectional rehearsals resume on Tuesday, 29 December 2026 at 6:30 PM. Please come with your printed anthem folders.', audience: 'All Choir', authorName: 'Music Director', date: '2026-12-24', isPinned: false, isDemo: true },
    { id: 'demo_ann_03', title: 'MTN Mobile Money Verification Reminder', category: 'Financial Updates', body: 'When sending dues via MTN MoMo (0597434742), always confirm the registered name reads ASHONGMAN ESTATE SDA CHURCH before confirming your PIN.', audience: 'All Choir', authorName: 'Choir Treasurer', date: '2026-12-20', isPinned: false, isDemo: true },
  ];
  for (const a of announcements) {
    batch.set(doc(db, 'announcements', a.id), a);
    count++;
  }

  // Welfare
  const welfare = [
    { id: 'demo_wel_01', memberName: 'Efua Serwaa Agyemang', membershipId: 'AESDAC-2026-004', category: 'Member Visitation', date: '2026-12-28', description: 'Quarterly fellowship visit by Chaplain & Welfare team.', amountSupport: 200, status: 'Planned', isDemo: true },
    { id: 'demo_wel_02', memberName: 'Nana Kofi Boateng', membershipId: 'AESDAC-2026-003', category: 'Birthday', date: '2027-02-17', description: 'Upcoming February birthday celebration during rehearsal.', amountSupport: 0, status: 'Planned', isDemo: true },
  ];
  for (const w of welfare) {
    batch.set(doc(db, 'welfare', w.id), w);
    count++;
  }

  // Gallery Albums, Photos & Videos
  batch.set(doc(db, 'galleryAlbums', 'demo_alb_01'), {
    title: '2026 Sabbath Worship & Concert Highlights',
    category: 'Concerts',
    date: '2026-12-19',
    venue: 'Ashongman Estate SDA Sanctuary',
    coverUrl: DEFAULT_IMAGES.concert,
    description: 'Selected moments from our choral worship, weekly rehearsals, and sanctuary ministrations.',
    isApproved: true,
    isDemo: true,
  });
  batch.set(doc(db, 'galleryPhotos', 'demo_ph_01'), {
    albumId: 'demo_alb_01',
    type: 'photo',
    title: 'AESDAC Choir Official Sanctuary Portrait',
    caption: 'Choir members united in royal navy robes with gold kente stoles inside the main sanctuary.',
    url: DEFAULT_IMAGES.groupPhoto,
    date: '2026-12-19',
    venue: 'Main Sanctuary',
    featuredOnHome: true,
    isDemo: true,
  });
  batch.set(doc(db, 'galleryPhotos', 'demo_ph_02'), {
    albumId: 'demo_alb_01',
    type: 'photo',
    title: 'Tuesday Evening Sectional Rehearsal',
    caption: 'Focused preparation and vocal harmony training in our fellowship hall.',
    url: DEFAULT_IMAGES.rehearsal,
    date: '2026-12-15',
    venue: 'Choir Fellowship Hall',
    featuredOnHome: true,
    isDemo: true,
  });
  batch.set(doc(db, 'galleryPhotos', 'demo_ph_03'), {
    albumId: 'demo_alb_01',
    type: 'photo',
    title: 'Annual Praise & Worship Concert',
    caption: 'Lifting hearts in song before a full congregation during our evening concert.',
    url: DEFAULT_IMAGES.concert,
    date: '2026-11-28',
    venue: 'Ashongman Estate Auditorium',
    featuredOnHome: true,
    isDemo: true,
  });
  batch.set(doc(db, 'galleryPhotos', 'demo_ph_04'), {
    albumId: 'demo_alb_01',
    type: 'photo',
    title: 'Sabbath Morning Sanctuary Light',
    caption: 'Morning stillness before Divine Worship at Ashongman Estate SDA Church.',
    url: DEFAULT_IMAGES.banner,
    date: '2026-12-12',
    venue: 'Main Sanctuary',
    featuredOnHome: false,
    isDemo: true,
  });
  count += 5;

  // Archives
  const archives = [
    { id: 'demo_arc_01', year: '1998', title: 'Founding Fellowship of the Choir', category: 'Founding Milestone', description: 'Twelve dedicated worshippers gathered to establish the musical ministry at Ashongman Estate SDA Church, leading congregational hymns every Sabbath.', imageUrl: DEFAULT_IMAGES.archive, isDemo: true },
    { id: 'demo_arc_02', year: '2010', title: 'First Dedicated Choir Robes Commissioned', category: 'Milestone', description: 'Acquisition of our first formal set of royal navy robes through generous church offerings and member pledges.', imageUrl: DEFAULT_IMAGES.groupPhoto, isDemo: true },
    { id: 'demo_arc_03', year: '2023', title: '25th Silver Anniversary Choral Concert', category: 'Past Performance', description: 'A landmark concert celebrating a quarter-century of faithful musical evangelism across Accra.', imageUrl: DEFAULT_IMAGES.concert, isDemo: true },
  ];
  for (const ar of archives) {
    batch.set(doc(db, 'archives', ar.id), ar);
    count++;
  }

  // Confidential Disciplinary Case (visible only to Disciplinary Staff)
  batch.set(doc(db, 'disciplinaryCases', 'demo_disc_01'), {
    caseNumber: 'DISC-2026-001',
    subjectName: 'Confidential Member A (Demo)',
    membershipId: 'AESDAC-2026-007',
    category: 'Attendance & Conduct Review',
    incidentDate: '2026-11-18',
    description: 'Demonstration record illustrating the confidential committee workflow. Remove before live deployment.',
    panel: 'Elder in Charge, Disciplinary Chair, Choir Chaplain',
    hearingDate: '2027-01-16',
    findings: 'Pending initial pastoral counselling review.',
    outcome: 'Counselling',
    status: 'Under Investigation',
    isDemo: true,
  });
  count++;

  await batch.commit();
  return count;
}

export async function removeDemoData(): Promise<number> {
  let deleted = 0;
  for (const colName of DEMO_COLLECTIONS) {
    const q = query(collection(db, colName), where('isDemo', '==', true));
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => {
        batch.delete(d.ref);
        deleted++;
      });
      await batch.commit();
    }
  }
  return deleted;
}
