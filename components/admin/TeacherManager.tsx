'use client'

import { useEffect, useState } from 'react'
import { SCHOOLS, schoolLabel } from '@/lib/schools'
import type { Teacher, Room } from '@/lib/types'
import { toast } from '@/components/Toast'

interface Props {
  teachers: Teacher[]
  rooms: Room[]
  token: string
  school: string
  onRefresh: () => void
}

const emptyForm = { name: '', username: '', password: '', room_id: '', has_private_bathroom: false, is_support: false }

export default function TeacherManager({ teachers, rooms, token, school, onRefresh }: Props) {
  const [form, setForm] = useState(emptyForm)
  const [addSchool, setAddSchool] = useState(school)
  const [editId, setEditId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState({ name: '', username: '', password: '', room_id: '', active: true })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Default the new-teacher school to whichever school the admin is currently viewing.
  useEffect(() => { setAddSchool(school) }, [school])

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
  const input = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 focus:border-[#5b4be6] focus:outline-none focus:ring-2 focus:ring-[#5b4be6]/25'
  const select = 'w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none'

  const handleAdd = async () => {
    if (!form.name || !form.username || !form.password) { setError('All fields required'); return }
    setLoading(true); setError('')
    const res = await fetch('/api/admin/teachers', { method: 'POST', headers, body: JSON.stringify({ ...form, room_id: form.room_id || null, school: addSchool }) })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setLoading(false); return }
    toast(`Added ${form.name}`); setForm(emptyForm); setAddSchool(school); onRefresh(); setLoading(false)
  }

  // Toggle a teacher between "this school only" and "both schools".
  const handleBothToggle = async (id: string, current: string) => {
    const next = current === 'both' ? school : 'both'
    await fetch(`/api/admin/teachers/${id}`, { method: 'PUT', headers, body: JSON.stringify({ school: next }) })
    onRefresh()
  }

  const startEdit = (t: Teacher) => {
    setEditId(t.id)
    setEditForm({ name: t.name, username: t.username, password: '', room_id: t.room_id ?? '', active: t.active })
  }

  const handleSaveEdit = async () => {
    if (!editId) return
    setLoading(true); setError('')
    const body: Record<string, unknown> = { name: editForm.name, username: editForm.username, room_id: editForm.room_id || null, active: editForm.active }
    if (editForm.password) body.password = editForm.password
    const res = await fetch(`/api/admin/teachers/${editId}`, { method: 'PUT', headers, body: JSON.stringify(body) })
    const data = await res.json()
    if (!res.ok) { setError(data.error); setLoading(false); return }
    toast('Teacher saved'); setEditId(null); onRefresh(); setLoading(false)
  }

  const handleToggle = async (id: string, active: boolean) => {
    await fetch(`/api/admin/teachers/${id}`, { method: 'PUT', headers, body: JSON.stringify({ active: !active }) })
    onRefresh()
  }

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete ${name}? This cannot be undone.`)) return
    setError('')
    const res = await fetch(`/api/admin/teachers/${id}`, { method: 'DELETE', headers })
    if (!res.ok) { const d = await res.json().catch(() => ({})); setError(d.error ?? 'Delete failed'); return }
    toast(`Deleted ${name}`)
    onRefresh()
  }

  const handlePrivateToggle = async (id: string, current: boolean) => {
    await fetch(`/api/admin/teachers/${id}`, { method: 'PUT', headers, body: JSON.stringify({ has_private_bathroom: !current }) })
    onRefresh()
  }

  const handleSupportToggle = async (id: string, current: boolean) => {
    await fetch(`/api/admin/teachers/${id}`, { method: 'PUT', headers, body: JSON.stringify({ is_support: !current }) })
    onRefresh()
  }

  const otherSchool = school === 'hs' ? 'ms' : 'hs'
  const handleMove = async (id: string, name: string) => {
    if (!confirm(`Move ${name} to ${schoolLabel(otherSchool)}?`)) return
    await fetch(`/api/admin/teachers/${id}`, { method: 'PUT', headers, body: JSON.stringify({ school: otherSchool }) })
    onRefresh()
  }

  return (
    <div>
      <h2 className="mb-6 text-2xl font-bold text-gray-900">Teachers</h2>

      <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-brand-ink">Add New Teacher</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <input type="text" placeholder="Display name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={input} />
          <input type="text" placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className={input} />
          <input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={input} />
          <select value={form.room_id} onChange={(e) => setForm({ ...form, room_id: e.target.value })} className={select}>
            <option value="">No room</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
          <select value={addSchool} onChange={(e) => setAddSchool(e.target.value)} className={select}>
            {SCHOOLS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            <option value="both">Both Schools</option>
          </select>
          <button onClick={handleAdd} disabled={loading} className="rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-white hover:brightness-105 disabled:opacity-40">
            Add Teacher
          </button>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.has_private_bathroom}
            onChange={(e) => setForm({ ...form, has_private_bathroom: e.target.checked })}
            className="h-4 w-4 rounded border-gray-300 text-brand-ink focus:ring-[#5b4be6]/25" />
          🚻 Private bathroom (not shared — manages its own capacity)
        </label>
        <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={form.is_support}
            onChange={(e) => setForm({ ...form, is_support: e.target.checked })}
            className="h-4 w-4 rounded border-gray-300 text-brand-ink focus:ring-[#5b4be6]/25" />
          🎧 Support staff (can log in &amp; use tools, but not selectable as a teacher)
        </label>
        {error && <p className="mt-2 text-sm font-medium text-red-500">{error}</p>}
      </div>

      <div className="overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              {['Name', 'Username', 'Room', 'Status', 'Actions'].map((h) => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {teachers.map((t) => (
              <tr key={t.id} className={`transition hover:bg-gray-50 ${!t.active ? 'opacity-40' : ''}`}>
                {editId === t.id ? (
                  <>
                    <td className="px-4 py-3"><input type="text" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none" /></td>
                    <td className="px-4 py-3"><input type="text" value={editForm.username} onChange={(e) => setEditForm({ ...editForm, username: e.target.value })} className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none" /></td>
                    <td className="px-4 py-3">
                      <select value={editForm.room_id} onChange={(e) => setEditForm({ ...editForm, room_id: e.target.value })} className="rounded-lg border border-gray-200 bg-gray-50 px-2 py-1.5 text-sm text-gray-900 focus:outline-none">
                        <option value="">No room</option>
                        {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </td>
                    <td className="px-4 py-3"><input type="password" placeholder="New password" value={editForm.password} onChange={(e) => setEditForm({ ...editForm, password: e.target.value })} className="w-32 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-sm text-gray-900 focus:border-[#5b4be6] focus:outline-none" /></td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button onClick={handleSaveEdit} className="rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:brightness-105">Save</button>
                        <button onClick={() => setEditId(null)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50">Cancel</button>
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td className="px-4 py-3 font-medium text-gray-900">
                      {t.name}
                      {t.school === 'both' && (
                        <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-brand-ink" title="Teaches at both schools">🏫 Both</span>
                      )}
                      {t.is_support && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700" title="Support staff — not a classroom teacher">🎧 Support</span>
                      )}
                      {t.has_private_bathroom && (
                        <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700" title="Private, non-shared bathroom">🚻 Private</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500">{t.username}</td>
                    <td className="px-4 py-3 text-gray-500">{(t as any).rooms?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${t.active ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-600'}`}>
                        {t.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <button onClick={() => startEdit(t)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-900 hover:bg-gray-50">Edit</button>
                        <button onClick={() => handleToggle(t.id, t.active)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-50">
                          {t.active ? 'Deactivate' : 'Activate'}
                        </button>
                        <button onClick={() => handlePrivateToggle(t.id, t.has_private_bathroom)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${t.has_private_bathroom ? 'border-blue-200 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                          {t.has_private_bathroom ? 'Private ✓' : 'Private bathroom'}
                        </button>
                        <button onClick={() => handleSupportToggle(t.id, t.is_support)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${t.is_support ? 'border-amber-200 bg-amber-50 text-amber-700' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                          {t.is_support ? 'Support ✓' : 'Support staff'}
                        </button>
                        <button onClick={() => handleBothToggle(t.id, t.school)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${t.school === 'both' ? 'border-[#c9c2f7] bg-brand-soft text-brand-ink' : 'border-gray-200 text-gray-500 hover:bg-gray-50'}`}>
                          {t.school === 'both' ? 'Both ✓' : 'Both schools'}
                        </button>
                        {t.school !== 'both' && (
                          <button onClick={() => handleMove(t.id, t.name)} className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold text-brand-ink hover:bg-brand-soft">→ {schoolLabel(otherSchool)}</button>
                        )}
                        <button onClick={() => handleDelete(t.id, t.name)} className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-semibold text-red-500 hover:bg-red-50">Delete</button>
                      </div>
                    </td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
