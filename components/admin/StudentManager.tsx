'use client'

import { useState } from 'react'
import { nameMatches } from '@/lib/search'
import { schoolLabel } from '@/lib/schools'
import type { Student } from '@/lib/types'
import { toast } from '@/components/Toast'
import { displayName } from '@/lib/names'

interface Props {
  students: Student[]
  token: string
  school: string
  onRefresh: () => void
}

const emptyForm = { name: '', gender: 'female' as 'male' | 'female', pin: '', bathroomLimit: '' }

export default function StudentManager({ students, token, school, onRefresh }: Props) {
  const [form, setForm] = useState(emptyForm)
  const [editId, setEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ name: '', gender: 'female' as 'male' | 'female', pin: '', active: true, bathroomLimit: '' })
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [importing, setImporting] = useState(false)
  const [importResult, setImportResult] = useState<{ inserted: number; skippedCount: number; generated: { name: string; pin: string }[] } | null>(null)

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
  const filtered = search.trim() ? students.filter((s) => nameMatches(s.name, search)) : students

  const input = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-[#5b4be6] focus:outline-none focus:ring-2 focus:ring-[#5b4be6]/25'
  const select = 'rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none'

  // Parse one CSV/TSV line, respecting double-quoted fields.
  const parseLine = (line: string, delim: string): string[] => {
    const out: string[] = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { cur += '"'; i++ }
        else inQuotes = !inQuotes
      } else if (ch === delim && !inQuotes) {
        out.push(cur); cur = ''
      } else cur += ch
    }
    out.push(cur)
    return out.map((v) => v.trim())
  }

  // Turn a PowerSchool export (CSV or tab-delimited) into {name, gender, pin} rows.
  const parseCsv = (text: string): { name: string; gender: string; pin: string }[] => {
    const lines = text.split(/\r?\n/).filter((l) => l.trim())
    if (lines.length < 2) return []
    const delim = lines[0].includes('\t') ? '\t' : ','
    const header = parseLine(lines[0], delim).map((h) => h.toLowerCase().replace(/[^a-z]/g, ''))
    const idx = (...names: string[]) => header.findIndex((h) => names.includes(h))

    const iLastFirst = idx('lastfirst', 'name', 'studentname')
    const iLast = idx('lastname', 'last')
    const iFirst = idx('firstname', 'first')
    const iGender = idx('gender', 'sex')
    const iPin = idx('pin', 'password')

    return lines.slice(1).map((line) => {
      const cols = parseLine(line, delim)
      let name = ''
      if (iLastFirst >= 0 && cols[iLastFirst]) name = cols[iLastFirst]
      else if (iLast >= 0 && iFirst >= 0) name = `${cols[iLast] ?? ''}, ${cols[iFirst] ?? ''}`.trim()
      return {
        name,
        gender: iGender >= 0 ? cols[iGender] ?? '' : '',
        pin: iPin >= 0 ? cols[iPin] ?? '' : '',
      }
    }).filter((r) => r.name)
  }

  const handleFile = async (file: File) => {
    setImporting(true); setError(''); setImportResult(null)
    try {
      const text = await file.text()
      const parsed = parseCsv(text)
      if (parsed.length === 0) {
        setError('No students found. Make sure the file has a header row with name and gender columns.')
        setImporting(false); return
      }
      const res = await fetch('/api/admin/students/import', {
        method: 'POST', headers, body: JSON.stringify({ students: parsed, school }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'Import failed'); setImporting(false); return }
      setImportResult(data)
      onRefresh()
    } catch {
      setError('Could not read that file.')
    }
    setImporting(false)
  }

  const handleAdd = async () => {
    if (!form.name || !form.pin || form.pin.length !== 5) { setError('Name and 5-digit ID/PIN required'); return }
    setLoading(true); setError('')
    const res = await fetch('/api/admin/students', { method: 'POST', headers, body: JSON.stringify({ name: form.name, gender: form.gender, pin: form.pin, bathroom_limit_minutes: form.bathroomLimit, school }) })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setLoading(false); return }
    toast(`Added ${form.name}`); setForm(emptyForm); onRefresh(); setLoading(false)
  }

  const startEdit = (s: Student) => {
    setEditId(s.id)
    setEditForm({ name: s.name, gender: s.gender, pin: '', active: s.active, bathroomLimit: s.bathroom_limit_minutes?.toString() ?? '' })
  }

  const handleSaveEdit = async () => {
    if (!editId) return
    setLoading(true); setError('')
    const body: Record<string, unknown> = {
      name: editForm.name, gender: editForm.gender, active: editForm.active,
      bathroom_limit_minutes: editForm.bathroomLimit,
    }
    if (editForm.pin) body.pin = editForm.pin
    const res = await fetch(`/api/admin/students/${editId}`, { method: 'PUT', headers, body: JSON.stringify(body) })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setLoading(false); return }
    toast('Student saved'); setEditId(null); onRefresh(); setLoading(false)
  }

  const handleToggle = async (id: string, active: boolean) => {
    const r = await fetch(`/api/admin/students/${id}`, { method: 'PUT', headers, body: JSON.stringify({ active: !active }) })
    if (r.ok) toast(active ? 'Student deactivated' : 'Student activated'); else toast.error('Could not update the student')
    onRefresh()
  }

  // Direct PIN reset (for a student who forgot their PIN — no approval needed).
  const handleResetPin = async (id: string, name: string) => {
    let pin = window.prompt(`Reset PIN for ${name}.\n\nEnter their 5-digit student ID (or a new 5-digit PIN), or leave blank to generate a random one:`)
    if (pin === null) return // cancelled
    pin = pin.trim()
    if (pin === '') pin = String(Math.floor(10000 + Math.random() * 90000))
    if (!/^\d{5}$/.test(pin)) { setError('PIN must be exactly 5 digits.'); return }
    setError('')
    const res = await fetch(`/api/admin/students/${id}`, { method: 'PUT', headers, body: JSON.stringify({ pin }) })
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error ?? 'Reset failed'); return }
    window.alert(`${name}'s PIN is now:  ${pin}\n\nWrite it down and give it to the student — it can't be viewed again.`)
    onRefresh()
  }

  const otherSchool = school === 'hs' ? 'ms' : 'hs'
  const handleMove = async (id: string, name: string) => {
    if (!confirm(`Move ${name} to ${schoolLabel(otherSchool)}?`)) return
    const r = await fetch(`/api/admin/students/${id}`, { method: 'PUT', headers, body: JSON.stringify({ school: otherSchool }) })
    if (r.ok) toast(`Moved ${name} to ${schoolLabel(otherSchool)}`); else toast.error('Could not move the student')
    onRefresh()
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete ${name}? This cannot be undone.`)) return
    setError('')
    const res = await fetch(`/api/admin/students/${id}`, { method: 'DELETE', headers })
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error ?? 'Delete failed'); return }
    toast(`Deleted ${name}`)
    onRefresh()
  }

  return (
    <div>
      <h2 className="mb-6 text-2xl font-bold text-gray-900">Students</h2>

      {/* Add form */}
      <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-brand-ink">Add New Student</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <input type="text" placeholder="Full name (Last, First)" value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} />
          <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as 'male' | 'female' })} className={select}>
            <option value="female">Female</option>
            <option value="male">Male</option>
          </select>
          <input type="text" placeholder="5-digit ID / PIN" maxLength={5} value={form.pin}
            onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '') })} className={input} />
          <input type="number" min="0" placeholder="Bathroom min (optional)" value={form.bathroomLimit}
            onChange={(e) => setForm({ ...form, bathroomLimit: e.target.value })} className={input} />
          <button onClick={handleAdd} disabled={loading}
            className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-40">
            Add Student
          </button>
        </div>
        <p className="mt-2 text-xs text-gray-500">Bathroom minutes is an optional IEP/504 accommodation — leave blank to use the school default.</p>
        {error && <p className="mt-2 text-sm font-medium text-red-500">{error}</p>}
      </div>

      {/* Bulk import */}
      <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-brand-ink">Import from PowerSchool</h3>
        <p className="mb-4 text-sm text-gray-500">
          Upload a CSV or tab-delimited file exported from PowerSchool. It should have a header row including a
          name column (<span className="font-mono text-xs">LastFirst</span>, or separate{' '}
          <span className="font-mono text-xs">Last_Name</span> / <span className="font-mono text-xs">First_Name</span>)
          and a <span className="font-mono text-xs">Gender</span> column. Include a{' '}
          <span className="font-mono text-xs">PIN</span> column to set PINs, or leave it out and a random 5-digit
          PIN will be generated for each student.
        </p>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:brightness-105">
          {importing ? 'Importing...' : 'Choose CSV file'}
          <input
            type="file"
            accept=".csv,.tsv,.txt,text/csv"
            className="hidden"
            disabled={importing}
            onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); e.target.value = '' }}
          />
        </label>

        {importResult && (
          <div className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm">
            <p className="font-semibold text-emerald-800">
              Imported {importResult.inserted} student{importResult.inserted !== 1 ? 's' : ''}
              {importResult.skippedCount > 0 && ` — skipped ${importResult.skippedCount} (missing name or gender)`}
            </p>
            {importResult.generated.length > 0 && (
              <div className="mt-3">
                <p className="mb-1 font-semibold text-gray-900">Generated PINs — save these, they can&apos;t be viewed again:</p>
                <div className="max-h-48 overflow-y-auto rounded-lg border border-emerald-200 bg-white">
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-gray-100">
                      {importResult.generated.map((g, i) => (
                        <tr key={i}>
                          <td className="px-3 py-1.5 text-gray-900">{g.name}</td>
                          <td className="px-3 py-1.5 font-mono font-bold text-brand-ink">{g.pin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Search */}
      <input type="text" placeholder="Search students..." value={search}
        onChange={(e) => setSearch(e.target.value)}
        className={`mb-4 ${input}`} />

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Name</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Gender</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Bathroom Limit</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Status</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filtered.map((s) => (
              <tr key={s.id} className={`transition hover:bg-gray-50 ${!s.active ? 'opacity-40' : ''}`}>
                {editId === s.id ? (
                  <>
                    <td className="px-4 py-3">
                      <input type="text" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                        className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none" />
                    </td>
                    <td className="px-4 py-3">
                      <select value={editForm.gender} onChange={(e) => setEditForm({ ...editForm, gender: e.target.value as 'male' | 'female' })}
                        className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 text-sm text-gray-900 focus:outline-none">
                        <option value="female">Female</option>
                        <option value="male">Male</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input type="number" min="0" placeholder="Default" value={editForm.bathroomLimit}
                        onChange={(e) => setEditForm({ ...editForm, bathroomLimit: e.target.value })}
                        className="w-24 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none" />
                    </td>
                    <td className="px-4 py-3">
                      <input type="text" placeholder="New PIN (blank = keep)" maxLength={5} value={editForm.pin}
                        onChange={(e) => setEditForm({ ...editForm, pin: e.target.value.replace(/\D/g, '') })}
                        className="w-32 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button onClick={handleSaveEdit} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:brightness-105">Save</button>
                        <button onClick={() => setEditId(null)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50">Cancel</button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-3 font-medium text-gray-900" title={s.name}>{displayName(s.name)}</td>
                    <td className="px-4 py-3 capitalize text-gray-500">{s.gender}</td>
                    <td className="px-4 py-3">
                      {s.bathroom_limit_minutes != null ? (
                        <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-brand-ink" title="IEP/504 accommodation">
                          ⏱ {s.bathroom_limit_minutes} min
                        </span>
                      ) : (
                        <span className="text-xs text-gray-400">Default</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.active ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>
                        {s.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button onClick={() => startEdit(s)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50">Edit</button>
                        <button onClick={() => handleResetPin(s.id, displayName(s.name))} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-50">Reset PIN</button>
                        <button onClick={() => handleToggle(s.id, s.active)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-50">
                          {s.active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button onClick={() => handleMove(s.id, displayName(s.name))} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-ink hover:bg-brand-soft">→ {schoolLabel(otherSchool)}</button>
                        <button onClick={() => handleDelete(s.id, displayName(s.name))} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-50">Delete</button>
                      </div>
                    </td>
                  </>
                )}
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-sm italic text-gray-500">No students found</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
