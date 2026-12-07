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
            setDepartmentId(d.departmentId || depts[0]?.departmentId || OTHER_DEPARTMENT_VALUE);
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
        return setError('Please enter custom department / field name.');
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
    return <div className="p-8 text-center text-sm text-muted">Loading form…</div>;
  }

  return (
    <div className="w-full max-w-4xl space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="ws-key px-2.5"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <div>
          <h1 className="font-display text-2xl font-semibold text-ink">
            {isEditMode ? 'Edit student details' : 'Enroll new student'}
          </h1>
          <p className="text-xs text-muted mt-0.5">
            All enrollments and updates synchronize instantly with Workplace 360 mobile app.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="ws-surface p-6 space-y-5">
        {error && (
          <div role="alert" className="rounded-input border border-error p-3.5 text-sm text-error">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="inf-name" className="block text-xs font-medium text-ink-2 mb-1.5">
              Full name
            </label>
            <input
              id="inf-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="ws-input"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="inf-email" className="block text-xs font-medium text-ink-2 mb-1.5">
              Primary email address (Google / Login)
            </label>
            <input
              id="inf-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ws-input"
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
              className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline whitespace-nowrap"
            >
              {showSecondary ? (
                <>
                  <Trash2 className="h-3.5 w-3.5 text-error" aria-hidden="true" />
                  <span>Remove alternate email</span>
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add alternate email (optional)</span>
                </>
              )}
            </button>
          </div>

          {showSecondary && (
            <div className="sm:col-span-2">
              <label htmlFor="inf-sec-email" className="block text-xs font-medium text-ink-2 mb-1.5">
                Alternate email address (optional)
              </label>
              <input
                id="inf-sec-email"
                type="email"
                value={secondaryEmail}
                onChange={(e) => setSecondaryEmail(e.target.value)}
                placeholder="student.secondary@gmail.com"
                className="ws-input"
              />
            </div>
          )}

          <div>
            <label htmlFor="inf-mobile" className="block text-xs font-medium text-ink-2 mb-1.5">
              Mobile number
            </label>
            <input
              id="inf-mobile"
              type="tel"
              required
              value={mobileNumber}
              onChange={(e) => setMobileNumber(e.target.value)}
              placeholder="+91 9876543210"
              className="ws-input"
            />
          </div>

          <div>
            <label htmlFor="inf-id" className="block text-xs font-medium text-ink-2 mb-1.5">
              Enrollment ID
            </label>
            <div className="flex gap-2">
              <input
                id="inf-id"
                type="text"
                readOnly
                value={enrollmentId}
                className="ws-input flex-1 bg-paper-2 ws-mono-num font-medium text-accent"
              />
              {!isEditMode && (
                <button type="button" onClick={handleGenerateId} className="ws-key">
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Generate</span>
                </button>
              )}
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="inf-dept" className="block text-xs font-medium text-ink-2 mb-1.5">
              Department
            </label>
            <select
              id="inf-dept"
              value={departmentId}
              onChange={(e) => {
                const val = e.target.value;
                setDepartmentId(val);
                if (val !== OTHER_DEPARTMENT_VALUE) {
                  setCustomDepartment('');
                }
              }}
              className="ws-input"
            >
              {departments.map((d) => (
                <option key={d.departmentId} value={d.departmentId}>
                  {d.name}
                </option>
              ))}
              <option value={OTHER_DEPARTMENT_VALUE}>Other (Enter custom field / department)</option>
            </select>
            {departmentId === OTHER_DEPARTMENT_VALUE && (
              <input
                type="text"
                aria-label="Custom department / field name"
                required
                value={customDepartment}
                onChange={(e) => setCustomDepartment(e.target.value)}
                placeholder="e.g. UI/UX Design, Data Analytics, PR and Outreach"
                className="ws-input mt-2.5"
              />
            )}
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="inf-join" className="block text-xs font-medium text-ink-2 mb-1.5">
                Joining date
              </label>
              <input
                id="inf-join"
                type="date"
                required
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
                className="ws-input"
              />
            </div>

            <div>
              <label htmlFor="inf-start" className="block text-xs font-medium text-ink-2 mb-1.5">
                Start date
              </label>
              <input
                id="inf-start"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="ws-input"
              />
            </div>

            <div>
              <label htmlFor="inf-end" className="block text-xs font-medium text-ink-2 mb-1.5">
                End date
              </label>
              <input
                id="inf-end"
                type="date"
                required
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="ws-input"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <span className="text-xs font-medium text-accent">
              {calculatedDurationMonths === null
                ? 'Internship duration: select valid start and end dates'
                : calculatedDurationMonths <= 0
                  ? 'Internship duration: less than 1 month'
                  : `Internship duration: ${calculatedDurationMonths} months`}
            </span>
          </div>

          {isEditMode && (
            <div className="sm:col-span-2">
              <label htmlFor="inf-status" className="block text-xs font-medium text-ink-2 mb-1.5">
                Internship status
              </label>
              <select
                id="inf-status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="ws-input"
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

        <div className="flex justify-end gap-3 pt-2 border-t border-rule">
          <button type="button" onClick={() => navigate(-1)} className="ws-key">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="ws-key ws-key-primary">
            {saving ? 'Saving...' : isEditMode ? 'Save changes' : 'Enroll intern'}
          </button>
        </div>
      </form>
    </div>
  );
}
