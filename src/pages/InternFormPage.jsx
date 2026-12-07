import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { ArrowLeft, Plus, Trash2, RefreshCw } from 'lucide-react';
import { db } from '../config/firebase';
import { COLLECTIONS, DEFAULTS, INTERN_STATUSES } from '../config/constants';
import { useAuth } from '../context/AuthContext';
import { generateNextEnrollmentId, getDepartments, saveIntern } from '../services/internService';
import {
  calculateMonthsBetween,
  formatDateString,
  fromIstDateString,
  getTodayDateString,
} from '../utils/dateTimeUtils';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OTHER_DEPARTMENT_VALUE = '__OTHER__';

export default function InternFormPage() {
  const { internId: editInternId } = useParams();
  const isEditMode = Boolean(editInternId);
  const navigate = useNavigate();
  const { adminUser } = useAuth();

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [showSecondary, setShowSecondary] = useState(false);
  const [secondaryEmail, setSecondaryEmail] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [enrollmentId, setEnrollmentId] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [customDepartment, setCustomDepartment] = useState('');
  const [joiningDate, setJoiningDate] = useState(getTodayDateString());
  const [startDate, setStartDate] = useState(getTodayDateString());
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState('ACTIVE');
  const [existingRecord, setExistingRecord] = useState(null);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const depts = await getDepartments();
        if (!active) return;
        setDepartments(depts);

        if (isEditMode && db) {
          const snap = await getDoc(doc(db, COLLECTIONS.INTERNS, editInternId));
          if (!snap.exists()) {
            setError('Student enrollment record not found.');
            setLoading(false);
            return;
          }
          const d = snap.data();
          setExistingRecord(d);
          setFullName(d.fullName || '');
          setEmail(d.email || '');
          if (d.secondaryEmail) {
            setShowSecondary(true);
            setSecondaryEmail(d.secondaryEmail);
          }
          setMobileNumber(d.mobileNumber || '');
          setEnrollmentId(snap.id);
          const matchedDept = depts.find(
            (dept) => dept.departmentId === d.departmentId || dept.name === d.departmentName
          );
          if (matchedDept) {
            setDepartmentId(matchedDept.departmentId);
            setCustomDepartment('');
          } else if (d.departmentName) {
            setDepartmentId(OTHER_DEPARTMENT_VALUE);
            setCustomDepartment(d.departmentName);
          } else {
            setDepartmentId(d.departmentId || depts[0]?.departmentId || '');
          }
          if (d.joiningDate) setJoiningDate(formatDateString(d.joiningDate));
          if (d.startDate) setStartDate(formatDateString(d.startDate));
          if (d.endDate) setEndDate(formatDateString(d.endDate));
          setStatus(d.status || 'ACTIVE');
        } else {
          if (depts.length > 0) setDepartmentId(depts[0].departmentId);
          const nextId = await generateNextEnrollmentId();
          if (active) setEnrollmentId(nextId);
        }
      } catch (err) {
        if (active) setError(err?.message || 'Failed to load form data.');
      } finally {
        if (active) setLoading(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [editInternId, isEditMode]);

  const handleGenerateId = async () => {
    try {
      const nextId = await generateNextEnrollmentId();
      setEnrollmentId(nextId);
    } catch (err) {
      setError(err?.message || 'Could not generate Enrollment ID.');
    }
  };

  const calculatedDurationMonths = (() => {
    const s = fromIstDateString(startDate);
    const e = fromIstDateString(endDate);
    if (!s || !e || s.getTime() >= e.getTime()) return null;
    return calculateMonthsBetween(s, e);
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanSec = showSecondary ? secondaryEmail.trim().toLowerCase() : '';
    const cleanMobile = mobileNumber.trim();
    const mobileDigits = cleanMobile.replace(/\D/g, '');

    if (!cleanName) return setError('Full name is required.');
    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
      return setError('Valid primary email address is required.');
    }
    if (cleanSec) {
      if (!EMAIL_REGEX.test(cleanSec)) return setError('Enter a valid alternate email address.');
      if (cleanSec === cleanEmail) return setError('Alternate email must be different from primary email.');
    }
    if (mobileDigits.length < 10) return setError('Valid 10-digit mobile number is required.');
    if (!enrollmentId.trim()) return setError('Enrollment ID is required.');
    let dept = departments.find((d) => d.departmentId === departmentId) || null;
    if (departmentId === OTHER_DEPARTMENT_VALUE) {
      const cleanCustomDept = customDepartment.trim();
      if (!cleanCustomDept) {
        return setError('Please enter the custom department name.');
      }
      const existingMatch = departments.find(
        (d) => (d.name || '').trim().toLowerCase() === cleanCustomDept.toLowerCase()
      );
      if (existingMatch) {
        dept = existingMatch;
      } else {
        const slug = cleanCustomDept
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '_')
          .replace(/^_|_$/g, '');
        dept = {
          departmentId: `dept_${slug || 'custom'}`,
          name: cleanCustomDept,
        };
      }
    } else if (!dept) {
      dept = departments[0] || null;
    }
    if (!dept) return setError('Please select a team/department.');

    const joiningTsDate = fromIstDateString(joiningDate);
    const startTsDate = fromIstDateString(startDate);
    const endTsDate = fromIstDateString(endDate);
    if (!joiningTsDate) return setError('Please select joining date.');
    if (!startTsDate) return setError('Please select start date.');
    if (!endTsDate) return setError('Please select an Internship End Date.');
    if (startTsDate.getTime() >= endTsDate.getTime()) {
      return setError('End date must be after start date.');
    }

    setSaving(true);
    try {
      const preservedRate =
        Number(existingRecord?.hourlyRate) > 0 ? Number(existingRecord.hourlyRate) : DEFAULTS.HOURLY_RATE;
      const payload = {
        ...(existingRecord || {}),
        internId: enrollmentId.trim(),
        fullName: cleanName,
        email: cleanEmail,
        secondaryEmail: cleanSec,
        mobileNumber: cleanMobile,
        departmentId: dept.departmentId,
        departmentName: dept.name,
        joiningDate: Timestamp.fromDate(joiningTsDate),
        startDate: Timestamp.fromDate(startTsDate),
        endDate: Timestamp.fromDate(endTsDate),
        durationMonths: Math.max(1, calculateMonthsBetween(startTsDate, endTsDate)),
        hourlyRate: preservedRate,
        status: isEditMode ? status : 'ACTIVE',
      };

      await saveIntern(payload, !isEditMode, adminUser?.uid || 'ADMIN');
      navigate(isEditMode ? `/interns/${enrollmentId.trim()}` : '/interns');
    } catch (err) {
      setError(err?.message || 'Failed to save student record.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-sm text-[#475569]">Loading form...</div>;
  }

  return (
    <div className="w-full max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="rounded-xl border border-[#CBD5E1] bg-white p-2 text-[#334155] hover:bg-slate-50"
        >
          <ArrowLeft className="h-4 w-4" />
        </button>
        <div>
          <h2 className="text-2xl font-bold text-[#0F172A]">
            {isEditMode ? 'Edit Student Details' : 'Enroll New Student'}
          </h2>
          <p className="text-xs text-[#475569]">
            All enrollments and updates synchronize instantly with Android WORKSYNC.
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs space-y-5"
      >
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-medium text-[#B91C1C]">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Primary Email Address (Google / Login) *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (showSecondary) {
                  setShowSecondary(false);
                  setSecondaryEmail('');
                } else {
                  setShowSecondary(true);
                }
              }}
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] hover:underline"
            >
              {showSecondary ? (
                <>
                  <Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" /> Remove Alternate Email
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" /> +1 Add Alternate Email (Optional)
                </>
              )}
            </button>
          </div>

          {showSecondary && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Alternate Email Address (Optional)
              </label>
              <input
                type="email"
                value={secondaryEmail}
                onChange={(e) => setSecondaryEmail(e.target.value)}
                placeholder="student.secondary@gmail.com"
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Mobile Number *</label>
            <input
              type="tel"
              required
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              placeholder="+91 9876543210"
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">Enrollment ID *</label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={enrollmentId}
                className="flex-1 rounded-xl border border-[#CBD5E1] bg-slate-50 px-3 py-2.5 text-sm font-mono font-semibold text-[#1E3A8A]"
              />
              {!isEditMode && (
                <button
                  type="button"
                  onClick={handleGenerateId}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#DBEAFE] px-3 py-2 text-xs font-semibold text-[#1E3A8A] hover:bg-blue-200"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Generate
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-[#334155] mb-1">Department *</label>
            <select
              value={departmentId}
              onChange={(e) => {
                const val = e.target.value;
                setDepartmentId(val);
                if (val !== OTHER_DEPARTMENT_VALUE) {
                  setCustomDepartment('');
                }
              }}
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm bg-white"
            >
              {departments.map((d) => (
                <option key={d.departmentId} value={d.departmentId}>
                  {d.name}
                </option>
              ))}
              <option value={OTHER_DEPARTMENT_VALUE}>Other (Enter custom department)</option>
            </select>
            {departmentId === OTHER_DEPARTMENT_VALUE && (
              <input
                type="text"
                required
                value={customDepartment}
                onChange={(e) => setCustomDepartment(e.target.value)}
                placeholder="Type department name..."
                className="mt-2.5 w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm text-[#0F172A] focus:border-[#1E3A8A] focus:outline-none"
              />
            )}
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Joining Date *</label>
              <input
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">Start Date *</label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#334155] mb-1">End Date *</label>
              <input
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <span className="text-xs font-semibold text-[#1E3A8A]">
              {calculatedDurationMonths === null
                ? 'Internship Duration: Select valid start & end dates'
                : calculatedDurationMonths <= 0
                  ? 'Internship Duration: Less than 1 month'
                  : `Internship Duration: ${calculatedDurationMonths} Months`}
            </span>
          </div>

          {isEditMode && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#334155] mb-1">
                Internship Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2.5 text-sm bg-white"
              >
                {INTERN_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="rounded-xl border border-[#CBD5E1] px-5 py-2.5 text-sm font-semibold text-[#334155]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#1E3A8A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#172554] disabled:opacity-60"
          >
            {saving ? 'Saving...' : isEditMode ? 'Save Changes' : 'Enroll Intern'}
          </button>
        </div>
      </form>
    </div>
  );
}
