import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLLECTIONS } from '../config/constants';
import { logAdminAction } from './auditLogger';

export function subscribeToHolidays(onData, onError) {
  if (!db) return () => {};
  return onSnapshot(
    collection(db, COLLECTIONS.HOLIDAYS),
    (snap) => {
      const list = snap.docs
        .map((d) => ({ ...d.data(), holidayId: d.data().holidayId || d.id }))
        .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      onData(list);
    },
    (err) => onError?.(err?.message || 'Failed to load company holidays.')
  );
}

export async function addCompanyHoliday({ name, date, isOptional }, adminUid = 'ADMIN') {
  const cleanName = (name || '').trim();
  const cleanDate = (date || '').trim();
  if (!cleanName) throw new Error('Holiday name is required.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) throw new Error('Valid date (YYYY-MM-DD) is required.');

  await setDoc(doc(db, COLLECTIONS.HOLIDAYS, cleanDate), {
    holidayId: cleanDate,
    name: cleanName,
    date: cleanDate,
    optional: Boolean(isOptional),
    isOptional: Boolean(isOptional),
  });

  await logAdminAction(
    adminUid,
    'HOLIDAY_ADDED',
    'HOLIDAY',
    cleanDate,
    `Added holiday '${cleanName}' on ${cleanDate}`
  );
}

export async function deleteCompanyHoliday(holiday, adminUid = 'ADMIN') {
  const id = holiday.holidayId || holiday.date;
  if (!id) throw new Error('Holiday ID missing.');
  await deleteDoc(doc(db, COLLECTIONS.HOLIDAYS, id));

  await logAdminAction(
    adminUid,
    'HOLIDAY_DELETED',
    'HOLIDAY',
    id,
    `Deleted holiday '${holiday.name}' (${holiday.date})`
  );
}
