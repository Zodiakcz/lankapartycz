import { useState, useEffect } from 'react'
import { api } from '../lib/api'
import { CHECKOUT_CATEGORIES } from '../lib/constants'
import type { PackingItem } from '../lib/types'

export const isCheckoutItem = (i: PackingItem) => i.category in CHECKOUT_CATEGORIES

/**
 * "Než odjedeš". Ticks live only in this browser: nobody else sees who ticked what,
 * so the list reads as a helping hand, not a check-up.
 */
export function CheckoutChecklist({ storageKey, partyId, isAdmin = false, only }: { storageKey: string; partyId?: number; isAdmin?: boolean; only?: string[] }) {
  const [items, setItems] = useState<PackingItem[]>([])
  const [done, setDone] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem(storageKey) || '[]')) } catch { return new Set() }
  })
  const [newItem, setNewItem] = useState({ name: '', category: 'checkout' })

  const load = () => api.getPacking(partyId).then(all => setItems(all.filter(isCheckoutItem).sort((a, b) => a.id - b.id)))
  useEffect(() => { load() }, [partyId])

  const toggle = (id: number) => {
    const next = new Set(done)
    if (next.has(id)) next.delete(id); else next.add(id)
    setDone(next)
    localStorage.setItem(storageKey, JSON.stringify([...next]))
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    await api.createPackingItem(newItem)
    setNewItem({ ...newItem, name: '' })
    load()
  }

  return (
    <div className="space-y-4">
      {Object.entries(CHECKOUT_CATEGORIES).map(([key, { label, hint }]) => {
        const list = items.filter(i => i.category === key)
        if (!list.length || (only && !only.includes(key))) return null
        const count = list.filter(i => done.has(i.id)).length
        return (
          <div key={key}>
            <div className="flex items-baseline justify-between mb-2">
              <h3 className="text-xs font-semibold text-zinc-400 uppercase tracking-wider">{label}</h3>
              <span className={`text-xs ${count === list.length ? 'text-emerald-400' : 'text-zinc-500'}`}>
                {count === list.length ? 'Hotovo, díky! ✓' : `${count}/${list.length}`}
              </span>
            </div>
            <p className="text-xs text-zinc-500 mb-2">{hint}</p>
            <div className="space-y-1.5">
              {list.map(item => (
                <div key={item.id} className="card px-3 py-2 flex items-center gap-3">
                  <label className="flex items-center gap-3 flex-1 cursor-pointer select-none">
                    <input type="checkbox" checked={done.has(item.id)} onChange={() => toggle(item.id)}
                      className="h-4 w-4 accent-indigo-400 shrink-0" />
                    <span className={`text-sm ${done.has(item.id) ? 'text-zinc-500 line-through' : 'text-zinc-200'}`}>{item.name}</span>
                  </label>
                  {isAdmin && (
                    <button onClick={async () => { if (!confirm(`Opravdu smazat položku "${item.name}"?`)) return; await api.deletePackingItem(item.id); load() }}
                      className="btn-danger text-xs py-0.5 px-2">Smazat</button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )
      })}
      {isAdmin && (
        <form onSubmit={handleAdd} className="flex flex-col sm:flex-row gap-2">
          <input value={newItem.name} onChange={e => setNewItem({ ...newItem, name: e.target.value })} required
            className="form-input" placeholder="Nový bod checklistu..." />
          <select value={newItem.category} onChange={e => setNewItem({ ...newItem, category: e.target.value })} className="form-select sm:w-56">
            {Object.entries(CHECKOUT_CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <button type="submit" className="btn-primary sm:w-auto">Přidat</button>
        </form>
      )}
    </div>
  )
}
