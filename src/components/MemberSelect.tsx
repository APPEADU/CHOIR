import React, { useEffect, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { MemberDirectoryEntry } from '../types';
import { inputClass, labelClass } from './UI';

export interface SelectedMemberValue {
  id?: string;
  membershipId: string;
  fullName: string;
  voiceCategory?: string;
  photoUrl?: string;
}

export function MemberSelect({
  label = 'Select Registered Member',
  idLabel = 'Linked Membership ID',
  nameValue,
  idValue,
  required = true,
  allowCustom = false,
  onSelect,
}: {
  label?: string;
  idLabel?: string;
  nameValue: string;
  idValue: string;
  required?: boolean;
  allowCustom?: boolean;
  onSelect: (member: SelectedMemberValue) => void;
}) {
  const [members, setMembers] = useState<MemberDirectoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [customMode, setCustomMode] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const snap = await getDocs(query(collection(db, 'memberDirectory'), limit(400)));
        if (!active) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MemberDirectoryEntry, 'id'>) }))
          .sort((a, b) => a.fullName.localeCompare(b.fullName));
        setMembers(list);
      } catch {
        // leave empty cleanly
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  // Determine currently matched member by membershipId or exact fullName
  const matchedMember = members.find(
    (m) =>
      (idValue && m.membershipId.toUpperCase() === idValue.toUpperCase()) ||
      (!idValue && nameValue && m.fullName.toLowerCase() === nameValue.toLowerCase())
  );

  const selectValue = customMode ? '__CUSTOM__' : matchedMember?.membershipId || '';

  const handleSelectChange = (val: string) => {
    if (val === '__CUSTOM__') {
      setCustomMode(true);
      onSelect({ membershipId: idValue, fullName: nameValue });
      return;
    }
    setCustomMode(false);
    const chosen = members.find((m) => m.membershipId === val);
    if (chosen) {
      onSelect({
        id: chosen.id,
        membershipId: chosen.membershipId,
        fullName: chosen.fullName,
        voiceCategory: chosen.voiceCategory,
        photoUrl: chosen.photoUrl || '',
      });
    } else {
      onSelect({ membershipId: '', fullName: '', photoUrl: '' });
    }
  };

  return (
    <div className="sm:col-span-2 grid sm:grid-cols-2 gap-4">
      <div>
        <label className={labelClass}>
          {label} {required && '*'}
        </label>
        <select
          required={required && !customMode}
          value={selectValue}
          onChange={(e) => handleSelectChange(e.target.value)}
          disabled={loading}
          className={inputClass}
        >
          <option value="">
            {loading
              ? 'Loading registered members...'
              : members.length === 0
              ? 'No registered members found'
              : '— Choose a registered member —'}
          </option>
          {members.map((m) => (
            <option key={m.id} value={m.membershipId}>
              {m.fullName} — {m.membershipId} ({m.voiceCategory})
            </option>
          ))}
          {allowCustom && <option value="__CUSTOM__">Other / Enter manually</option>}
        </select>
        {allowCustom && customMode && (
          <input
            required={required}
            value={nameValue}
            onChange={(e) => onSelect({ membershipId: idValue, fullName: e.target.value })}
            placeholder="Enter officer full name"
            className={`${inputClass} mt-2`}
          />
        )}
        {!loading && members.length === 0 && !allowCustom && (
          <p className="text-[11px] text-amber-700 mt-1">
            No registered members yet. Add members under the Members module first.
          </p>
        )}
      </div>
      <div>
        <label className={labelClass}>
          {idLabel} {required && '*'}
        </label>
        <input
          required={required}
          readOnly={!customMode}
          value={idValue}
          onChange={(e) =>
            onSelect({ membershipId: e.target.value.toUpperCase(), fullName: nameValue })
          }
          placeholder="Auto-filled when member is selected"
          className={`${inputClass} font-mono ${!customMode ? 'bg-slate-50 text-slate-700 cursor-default' : ''}`}
        />
        {!customMode && (
          <p className="text-[11px] text-slate-500 mt-1">
            {allowCustom
              ? 'Auto-filled from dropdown, or pick "Other / Enter manually".'
              : 'Auto-filled when you pick a member from the dropdown.'}
          </p>
        )}
      </div>
    </div>
  );
}
