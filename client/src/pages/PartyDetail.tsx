import { useState, useEffect, useCallback, Fragment } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useSubHeader } from '../lib/subheader'
import type { Party, User, Attendance, Expense, ExpenseSplit, ScheduleItem } from '../lib/types'
import { ShoppingTab } from '../components/ShoppingTab'
import { TournamentsTab } from '../components/TournamentsTab'
import { PresenceTimeline } from '../components/PresenceTimeline'
import { HeroBackdrop, useGoldArt } from '../components/HeroBackdrop'
import { Menu, MenuItem } from '../components/Menu'
import { ScrollTabs } from '../components/ScrollTabs'
import { Avatar } from '../components/Avatar'
import { CheckoutChecklist } from '../components/CheckoutChecklist'
import { partyWindow, nowFloating, stays, tally, presentOnDay, presentAt, movesOnDay, scheduleTime, fmtTime, fmtDayTime, people, DAY, type Move } from '../lib/presence'
import qrCode from '../img/qr_code.jpg'

export function PartyDetail() {
  const { id } = useParams()
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()
  const partyId = Number(id)

  const [party, setParty] = useState<Party | null>(null)
  const goldArt = useGoldArt()
  const [split, setSplit] = useState<ExpenseSplit | null>(null)
  const [tab, setTab] = useState<'info' | 'schedule' | 'expenses' | 'shopping' | 'tournaments' | 'notes'>('info')

  type AttStatus = 'confirmed' | 'maybe' | 'declined'

  // Attendance form
  const [attForm, setAttForm] = useState<{ status: AttStatus; arrival: string; departure: string; advance: string }>({ status: 'maybe', arrival: '', departure: '', advance: '0' })

  // Expense form
  const [expForm, setExpForm] = useState({ amount: '', description: '', paidByUserId: '' })

  // Admin edit/add attendance
  const [editAttId, setEditAttId] = useState<number | null>(null)
  const [editAttForm, setEditAttForm] = useState<{ status: AttStatus; arrival: string; departure: string; advance: string }>({ status: 'maybe', arrival: '', departure: '', advance: '0' })
  const [addingAtt, setAddingAtt] = useState(false)
  const [addAttForm, setAddAttForm] = useState<{ userId: string; status: AttStatus; arrival: string; departure: string; advance: string }>({ userId: '', status: 'maybe', arrival: '', departure: '', advance: '0' })
  const [allUsers, setAllUsers] = useState<User[]>([])

  const startEditAtt = (a: Attendance) => {
    setEditAttId(a.userId)
    setEditAttForm({
      status: a.status,
      arrival: a.arrival ? a.arrival.slice(0, 16) : '',
      departure: a.departure ? a.departure.slice(0, 16) : '',
      advance: String(a.advance || 0),
    })
  }

  const saveEditAtt = async () => {
    if (editAttId === null) return
    await api.adminEditAttendance(partyId, editAttId, { ...editAttForm, advance: Number(editAttForm.advance) })
    setEditAttId(null)
    load()
  }

  const saveAddAtt = async () => {
    if (!addAttForm.userId) return
    await api.adminEditAttendance(partyId, Number(addAttForm.userId), { ...addAttForm, userId: Number(addAttForm.userId), advance: Number(addAttForm.advance) })
    setAddingAtt(false)
    setAddAttForm({ userId: '', status: 'maybe', arrival: '', departure: '', advance: '0' })
    load()
  }

  // Schedule form
  const [schedForm, setSchedForm] = useState({ day: 1, time: '14:00', title: '', description: '' })
  const [editingSched, setEditingSched] = useState<number | null>(null)
  const [editSchedForm, setEditSchedForm] = useState({ day: 1, time: '14:00', title: '', description: '' })
  const [showMoves, setShowMoves] = useState(() => { try { return localStorage.getItem('program.showMoves') !== '0' } catch { return true } })
  const toggleMoves = (v: boolean) => { setShowMoves(v); try { localStorage.setItem('program.showMoves', v ? '1' : '0') } catch { /* ignore */ } }

  // Place edit
  const [placeEdit, setPlaceEdit] = useState(false)
  const [placeAddress, setPlaceAddress] = useState('')
  const [placeStatus, setPlaceStatus] = useState('pending')

  // Notes edit
  const [notesEdit, setNotesEdit] = useState(false)
  const [notes, setNotes] = useState('')

  // Party detail edit
  const [partyEdit, setPartyEdit] = useState(false)
  const [partyEditForm, setPartyEditForm] = useState({ name: '', location: '', startDate: '', endDate: '', description: '', advancePerNight: '', stayPricePerNight: '', stayPaidByUserId: '' })

  useEffect(() => { load(); if (isAdmin) api.users().then(setAllUsers) }, [partyId])

  const load = async () => {
    const p = await api.party(partyId)
    setParty(p)
    setNotes(p.notes || '')
    setPlaceAddress(p.placeAddress || '')
    setPlaceStatus(p.placeStatus || 'pending')

    const myAtt = p.attendance?.find(a => a.userId === user?.id)
    if (myAtt) {
      setAttForm({
        status: myAtt.status,
        arrival: myAtt.arrival ? myAtt.arrival.slice(0, 16) : '',
        departure: myAtt.departure ? myAtt.departure.slice(0, 16) : '',
        advance: String(myAtt.advance || 0),
      })
    } else {
      const startNoon = p.startDate ? p.startDate.slice(0, 10) + 'T12:00' : ''
      const endNoon = p.endDate ? p.endDate.slice(0, 10) + 'T12:00' : ''
      setAttForm(prev => ({ ...prev, arrival: startNoon, departure: endNoon }))
    }
  }

  const loadSplit = useCallback(() => api.getExpenseSplit(partyId).then(setSplit), [partyId])

  const { setSubHeader } = useSubHeader()
  useEffect(() => {
    const tabs = [
      { key: 'info', label: 'Účast & Hry' }, { key: 'schedule', label: 'Program' }, { key: 'expenses', label: 'Finance' },
      { key: 'shopping', label: 'Nákupy' }, { key: 'tournaments', label: 'Turnaje' }, { key: 'notes', label: 'Poznámky' },
    ] as const
    setSubHeader(
      <ScrollTabs tabs={tabs} active={tab} onSelect={t => { setTab(t); if (t === 'expenses') loadSplit() }} />
    )
    return () => setSubHeader(null)
  }, [tab, setSubHeader, loadSplit])

  const handleAttendance = async (e: React.FormEvent) => {
    e.preventDefault()
    await api.setAttendance(partyId, { ...attForm, advance: Number(attForm.advance) })
    await load()
  }

  const handleExpense = async (e: React.FormEvent) => {
    e.preventDefault()
    await api.createExpense(partyId, { amount: Number(expForm.amount), description: expForm.description, paidByUserId: expForm.paidByUserId ? Number(expForm.paidByUserId) : undefined })
    setExpForm({ amount: '', description: '', paidByUserId: expForm.paidByUserId })
    load()
    loadSplit()
  }

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    await api.createScheduleItem(partyId, schedForm)
    setSchedForm({ day: 1, time: '14:00', title: '', description: '' })
    load()
  }

  const handleSchedEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingSched) return
    await api.updateScheduleItem(editingSched, editSchedForm)
    setEditingSched(null)
    load()
  }

  const startPartyEdit = () => {
    if (!party) return
    setPartyEditForm({
      name: party.name,
      location: party.location,
      startDate: party.startDate.slice(0, 10),
      endDate: party.endDate.slice(0, 10),
      description: party.description || '',
      advancePerNight: String(party.advancePerNight || 0),
      stayPricePerNight: String(party.stayPricePerNight || 0),
      stayPaidByUserId: party.stayPaidByUserId ? String(party.stayPaidByUserId) : '',
    })
    setPartyEdit(true)
  }

  const handleSavePartyDetails = async () => {
    const { advancePerNight, stayPricePerNight, stayPaidByUserId, ...rest } = partyEditForm
    await api.updateParty(partyId, {
      ...rest,
      ...(party && !party.financesLocked && {
        advancePerNight: Number(advancePerNight) || 0,
        stayPricePerNight: Number(stayPricePerNight) || 0,
        stayPaidByUserId: stayPaidByUserId ? Number(stayPaidByUserId) : null,
      }),
    })
    setPartyEdit(false)
    load()
    loadSplit()
  }

  const handleSavePlace = async () => {
    await api.updateParty(partyId, { placeAddress, placeStatus })
    setPlaceEdit(false)
    load()
  }

  const handleSaveNotes = async () => {
    await api.updateParty(partyId, { notes })
    setNotesEdit(false)
    load()
  }

  const handleDelete = async () => {
    if (confirm('Opravdu smazat tuto párty?')) {
      await api.deleteParty(partyId)
      navigate('/')
    }
  }

  const handleToggleLock = async () => {
    if (!party) return
    const next = !party.financesLocked
    if (next && !confirm('Opravdu uzavřít finance? Žádné výdaje, zálohy ani účast už nepůjdou měnit (kromě zaškrtávátka „vyrovnáno“). Otevřít zpět můžeš kdykoliv.')) return
    await api.setFinancesLocked(partyId, next)
    load()
    loadSplit()
  }

  if (!party) return <div className="text-zinc-500">Načítání...</div>

  const locked = party.financesLocked
  const formatDate = (d: string) => new Date(d).toLocaleDateString('cs-CZ')
  const formatDateTime = (d: string) => new Date(d).toLocaleString('cs-CZ', { timeZone: 'UTC' })

  const downloadICS = () => {
    const toICSDate = (dateStr: string) => dateStr.slice(0, 10).replace(/-/g, '')
    // ICS DTEND for all-day events is exclusive, so add 1 day
    const endExclusive = new Date(party.endDate)
    endExclusive.setDate(endExclusive.getDate() + 1)
    const endStr = endExclusive.toISOString().slice(0, 10).replace(/-/g, '')
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//LAN Party//LAN Party App//CS',
      'BEGIN:VEVENT',
      `UID:lanparty-${party.id}@lankapartycz`,
      `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;VALUE=DATE:${toICSDate(party.startDate)}`,
      `DTEND;VALUE=DATE:${endStr}`,
      `SUMMARY:${party.name}`,
      `LOCATION:${party.location}`,
      ...(party.description ? [`DESCRIPTION:${party.description.replace(/\n/g, '\\n')}`] : []),
      'END:VEVENT',
      'END:VCALENDAR',
    ]
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${party.name.replace(/\s+/g, '_')}.ics`
    a.click()
    URL.revokeObjectURL(url)
  }

  const partyDays = Math.ceil((new Date(party.endDate).getTime() - new Date(party.startDate).getTime()) / (1000 * 60 * 60 * 24)) + 1
  const pWindow = partyWindow(party)
  const presence = stays(party.attendance ?? [], pWindow)
  const dayTotals = Array.from({ length: partyDays }, (_, i) => presentOnDay(presence, pWindow, i).length)
  const peakDay = dayTotals.indexOf(Math.max(...dayTotals))

  // Calendar nights between arrival and departure day
  const nightsOf = (a: Attendance) => {
    if (!a.arrival || !a.departure) return null
    const arr = new Date(a.arrival); const dep = new Date(a.departure)
    const startDay = new Date(arr.getFullYear(), arr.getMonth(), arr.getDate())
    const endDay = new Date(dep.getFullYear(), dep.getMonth(), dep.getDate())
    return Math.max(0, Math.round((endDay.getTime() - startDay.getTime()) / (1000 * 60 * 60 * 24)))
  }
  const nightsWord = (n: number) => n === 1 ? 'noc' : n >= 2 && n <= 4 ? 'noci' : 'nocí'
  const attendance = party.attendance ?? []
  const sortedAttendance = [...attendance].sort((a, b) => a.user.displayName.localeCompare(b.user.displayName))
  const confirmedCount = attendance.filter(a => a.status === 'confirmed').length
  const maybeCount = attendance.filter(a => a.status === 'maybe').length
  const confirmedNights = attendance.filter(a => a.status === 'confirmed').reduce((sum, a) => sum + (nightsOf(a) ?? 0), 0)
  const shortDayTime = (d: string) => new Date(d).toLocaleString('cs-CZ', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })
  const stayLine = (a: Attendance) => {
    if (!a.arrival || !a.departure) return 'bez termínu'
    const n = nightsOf(a) ?? 0
    return `${shortDayTime(a.arrival)} → ${shortDayTime(a.departure)} · ${n} ${nightsWord(n)}`
  }
  const placeBadge = party.placeStatus === 'confirmed' ? <span className="badge badge-green">Místo potvrzeno</span>
    : party.placeStatus === 'booked' ? <span className="badge badge-blue">Místo rezervováno</span>
    : <span className="badge badge-yellow">Místo čeká na rezervaci</span>
  const isPast = new Date(party.endDate) < new Date()

  // "Než odjedeš": pops up on the day you leave (no departure filled in = the last party day)
  const myAtt = attendance.find(a => a.userId === user?.id && a.status !== 'declined')
  const todayFloating = new Date(nowFloating()).toISOString().slice(0, 10)
  const lastDay = party.endDate.slice(0, 10)
  const leavingToday = !!myAtt && (myAtt.departure ?? party.endDate).slice(0, 10) === todayFloating
    && todayFloating >= party.startDate.slice(0, 10) && todayFloating <= lastDay
  const checkoutKey = `checkout:${partyId}:${user?.id}`

  return (
    <div>
      {/* Hero: blurred gold-game art behind the party name, Steam store-page style */}
      <div className="relative z-10 -mx-4 -mt-6 mb-6 sm:mx-0 sm:mt-0 sm:rounded-xl sm:ring-1 sm:ring-white/5 shadow-lg shadow-black/30">
        <HeroBackdrop images={goldArt} seed={party.id} />
        <div className="relative px-4 sm:px-6 pt-3 pb-5 sm:pb-6">
          <div className="flex items-center justify-between gap-2">
            <button onClick={() => navigate('/')} className="btn-ghost text-xs -ml-3">&larr; Všechny párty</button>
            <div className="flex items-center gap-1">
              <button onClick={downloadICS} className="btn-ghost text-xs">Do kalendáře</button>
              {isAdmin && (
                <Menu label="Akce párty" buttonClassName="btn-ghost px-2.5 text-lg leading-none" trigger="⋯">
                  <MenuItem onClick={startPartyEdit}>Upravit párty</MenuItem>
                  <MenuItem onClick={handleDelete} danger>Smazat párty</MenuItem>
                </Menu>
              )}
            </div>
          </div>
          <div className="mt-6 sm:mt-12">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {isPast ? <span className="badge badge-gray">Proběhlo</span> : placeBadge}
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight drop-shadow-lg">{party.name}</h1>
            <p className="mt-1 text-zinc-300">
              {party.location && <>{party.location} · </>}{formatDate(party.startDate)} – {formatDate(party.endDate)}
            </p>
            {party.description && <p className="mt-2 text-sm text-zinc-400 max-w-2xl">{party.description}</p>}
          </div>
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-px rounded-lg overflow-hidden bg-white/5 ring-1 ring-white/5">
            {[
              { value: confirmedCount, label: maybeCount > 0 ? `jede, +${maybeCount} možná` : 'jede' },
              { value: confirmedNights, label: 'osobonocí' },
              { value: partyDays, label: partyDays >= 2 && partyDays <= 4 ? 'dny' : 'dní' },
              { value: party.advancePerNight > 0 ? `${party.advancePerNight} Kč` : '–', label: 'záloha za noc' },
            ].map(s => (
              <div key={s.label} className="bg-black/45 backdrop-blur-sm px-4 py-3">
                <div className="text-xl font-bold text-white tabular-nums">{s.value}</div>
                <div className="text-[11px] uppercase tracking-wider text-zinc-400">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Party Edit Modal */}
      {partyEdit && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="card p-6 w-full max-w-lg">
            <h2 className="text-lg font-semibold mb-4">Upravit událost</h2>
            <div className="space-y-3">
              <div>
                <label className="form-label">Název</label>
                <input type="text" value={partyEditForm.name} onChange={e => setPartyEditForm({ ...partyEditForm, name: e.target.value })}
                  className="form-input" />
              </div>
              <div>
                <label className="form-label">Místo</label>
                <input type="text" value={partyEditForm.location} onChange={e => setPartyEditForm({ ...partyEditForm, location: e.target.value })}
                  className="form-input" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="form-label">Začátek</label>
                  <input type="date" value={partyEditForm.startDate} onChange={e => setPartyEditForm({ ...partyEditForm, startDate: e.target.value })}
                    className="form-input" />
                </div>
                <div>
                  <label className="form-label">Konec</label>
                  <input type="date" value={partyEditForm.endDate} onChange={e => setPartyEditForm({ ...partyEditForm, endDate: e.target.value })}
                    className="form-input" />
                </div>
              </div>
              <div>
                <label className="form-label">Popis</label>
                <textarea value={partyEditForm.description} onChange={e => setPartyEditForm({ ...partyEditForm, description: e.target.value })}
                  rows={3} className="form-input" />
              </div>
              <div>
                <label className="form-label">Záloha za noc (Kč)</label>
                <input type="number" step="1" min="0" value={partyEditForm.advancePerNight}
                  onChange={e => setPartyEditForm({ ...partyEditForm, advancePerNight: e.target.value })}
                  disabled={locked}
                  className="form-input disabled:opacity-50 disabled:cursor-not-allowed" />
              </div>
              <div className="border-t border-white/8 pt-3">
                <h3 className="text-sm font-semibold mb-2 text-zinc-300">Ubytování</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="form-label">Cena za osobonoc (Kč)</label>
                    <input type="number" step="0.01" min="0" value={partyEditForm.stayPricePerNight}
                      onChange={e => setPartyEditForm({ ...partyEditForm, stayPricePerNight: e.target.value })}
                      disabled={locked}
                      className="form-input disabled:opacity-50 disabled:cursor-not-allowed" placeholder="např. 200" />
                  </div>
                  <div>
                    <label className="form-label">Zaplatil</label>
                    <select value={partyEditForm.stayPaidByUserId}
                      onChange={e => setPartyEditForm({ ...partyEditForm, stayPaidByUserId: e.target.value })}
                      disabled={locked}
                      className="form-input disabled:opacity-50 disabled:cursor-not-allowed">
                      <option value="">Nezadáno</option>
                      {(party?.attendance ?? []).map((a: Attendance) => (
                        <option key={a.userId} value={a.userId}>{a.user.displayName}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className="text-xs text-zinc-500 mt-2">
                  {locked
                    ? 'Finance jsou uzavřeny — pole pro zálohu a ubytování jsou zamčená. Otevři finance ve záložce Finance.'
                    : 'Celková cena = cena × součet potvrzených nocí. Přepočítá se automaticky podle účasti.'}
                </p>
              </div>
            </div>
            <div className="flex gap-3 mt-4 justify-end">
              <button onClick={() => setPartyEdit(false)} className="btn-ghost">Zrušit</button>
              <button onClick={handleSavePartyDetails} className="btn-primary">Uložit</button>
            </div>
          </div>
        </div>
      )}


      {/* Info Tab */}
      {tab === 'info' && (
        <div className="space-y-6">
          {leavingToday && (
            <section className="card p-4 border border-indigo-400/40">
              <h2 className="text-lg font-semibold text-zinc-100">👋 Odjíždíš dnes? Díky, že jsi dorazil!</h2>
              <p className="text-sm text-zinc-400 mt-1 mb-4">
                Než vyrazíš, projdi si tenhle krátký seznam, ať po tobě ostatním nezůstane práce.
                Odškrtávání vidíš jen ty.
              </p>
              <CheckoutChecklist storageKey={checkoutKey} partyId={partyId}
                only={todayFloating === lastDay ? undefined : ['checkout']} />
            </section>
          )}
          {/* Attendance */}
          <section>
            <h2 className="section-heading">Moje účast</h2>
            <form onSubmit={handleAttendance} className="card p-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:flex md:flex-wrap gap-3 items-end">
                <div>
                  <label className="form-label">Status</label>
                  <select value={attForm.status} onChange={e => setAttForm({ ...attForm, status: e.target.value as AttStatus })}
                    disabled={locked}
                    className="form-input disabled:opacity-50 disabled:cursor-not-allowed">
                    <option value="confirmed">Potvrzeno</option>
                    <option value="maybe">Možná</option>
                    <option value="declined">Neúčast</option>
                  </select>
                </div>
                <div>
                  <label className="form-label">Příjezd</label>
                  <input type="datetime-local" value={attForm.arrival} onChange={e => setAttForm({ ...attForm, arrival: e.target.value })}
                    disabled={locked}
                    className="form-input disabled:opacity-50 disabled:cursor-not-allowed" />
                </div>
                <div>
                  <label className="form-label">Odjezd</label>
                  <input type="datetime-local" value={attForm.departure} onChange={e => setAttForm({ ...attForm, departure: e.target.value })}
                    disabled={locked}
                    className="form-input disabled:opacity-50 disabled:cursor-not-allowed" />
                </div>
                <div>
                  <label className="form-label">Záloha (Kč)</label>
                  <input type="number" step="1" min="0" value={attForm.advance} onChange={e => setAttForm({ ...attForm, advance: e.target.value })}
                    disabled={locked}
                    className="form-input disabled:opacity-50 disabled:cursor-not-allowed" />
                </div>
                <button type="submit" disabled={locked}
                  className="btn-primary col-span-2 sm:col-span-1 disabled:opacity-50 disabled:cursor-not-allowed">Uložit</button>
              </div>
              {locked && (
                <p className="text-xs text-yellow-400 mt-2">Finance jsou uzavřeny — účast a záloha už nejdou měnit.</p>
              )}
              <div className="mt-4 flex items-start gap-4">
                <img src={qrCode} alt="QR platba" className="w-24 h-24 sm:w-32 sm:h-32 rounded border border-zinc-600 flex-shrink-0" />
                <div>
                  <p className="text-xs text-zinc-400 mt-1">Naskenuj QR kód pro zaslání zálohy. Po odeslání zadej částku výše.</p>
                  {party.advancePerNight > 0 && (() => {
                    const nights = attForm.arrival && attForm.departure
                      ? Math.max(0, Math.round((new Date(attForm.departure).getTime() - new Date(attForm.arrival).getTime()) / (1000 * 60 * 60 * 24)))
                      : 0
                    const recommended = nights * party.advancePerNight
                    return (
                      <p className="text-sm text-yellow-400 mt-2 font-medium">
                        Doporučená záloha: {recommended} Kč
                        <span className="text-xs text-zinc-500 ml-1">({nights} {nights === 1 ? 'noc' : nights >= 2 && nights <= 4 ? 'noci' : 'nocí'} × {party.advancePerNight} Kč)</span>
                      </p>
                    )
                  })()}
                </div>
              </div>
            </form>
            {myAtt && !leavingToday && !isPast && (
              <details className="card mt-3 group">
                <summary className="px-4 py-3 cursor-pointer text-sm text-zinc-300 select-none list-none flex items-center justify-between">
                  <span>🧹 Než odjedeš: krátký checklist</span>
                  <span className="text-zinc-500 group-open:rotate-90 transition-transform">›</span>
                </summary>
                <div className="px-4 pb-4">
                  <CheckoutChecklist storageKey={checkoutKey} partyId={partyId} />
                </div>
              </details>
            )}
          </section>

          {/* Who's coming */}
          <section>
            <h2 className="section-heading">Kdo jede</h2>
            {/* Steam friends-list style: confirmed green like "in game", maybe blue like "online" */}
            <div className="card p-4 mb-3 space-y-4">
              {([
                ['confirmed', 'Jede', 'text-[#a4d007]', 'ring-2 ring-[#a4d007]'],
                ['maybe', 'Možná', 'text-indigo-400', 'ring-2 ring-indigo-400'],
                ['declined', 'Nejede', 'text-zinc-500', 'ring-2 ring-zinc-600'],
              ] as const).map(([status, label, tone, ring]) => {
                const list = sortedAttendance.filter(a => a.status === status)
                if (list.length === 0) return null
                return (
                  <div key={status}>
                    <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                      {label} <span className="text-zinc-600">({list.length})</span>
                    </h3>
                    <div className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3 gap-1">
                      {list.map(a => (
                        <div key={a.id} className={`flex items-center gap-3 rounded px-2 py-1.5 hover:bg-white/5 transition-colors ${status === 'declined' ? 'opacity-60' : ''}`}>
                          <Avatar id={a.userId} name={a.user.displayName} className="w-9 h-9 text-xs" ring={ring} />
                          <div className="min-w-0">
                            <div className={`text-sm font-semibold truncate ${tone}`}>
                              {a.user.displayName}
                              {a.userId === user?.id && <span className="ml-1.5 text-[10px] font-normal text-zinc-500">ty</span>}
                            </div>
                            <div className="text-xs text-zinc-500 truncate">{status === 'declined' ? 'nejede' : stayLine(a)}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )
              })}
              {attendance.length === 0 && <p className="text-sm text-zinc-500">Nikdo se zatím nepřihlásil</p>}
            </div>
            <PresenceTimeline party={party} currentUserId={user?.id} />
            <details className="mt-3" open={isAdmin}>
            <summary className="cursor-pointer select-none w-fit text-sm text-indigo-400 hover:text-indigo-300">Podrobná tabulka: časy a zálohy</summary>
            <div className="card overflow-x-auto mt-2">
              <table className="w-full text-sm min-w-[700px]">
                <thead className="bg-zinc-800/60">
                  <tr className="text-zinc-400 text-left">
                    <th className="px-3 py-2">Jméno</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Příjezd</th>
                    <th className="px-3 py-2">Odjezd</th>
                    <th className="px-3 py-2">Nocí</th>
                    <th className="px-3 py-2">Záloha</th>
                    {isAdmin && <th className="px-3 py-2"></th>}
                  </tr>
                </thead>
                <tbody>
                  {[...(party.attendance ?? [])].sort((a: Attendance, b: Attendance) => {
                    const order: Record<string, number> = { confirmed: 0, maybe: 1, declined: 2 }
                    return (order[a.status] ?? 3) - (order[b.status] ?? 3) || a.user.displayName.localeCompare(b.user.displayName)
                  }).map((a: Attendance) => (
                    editAttId === a.userId ? (
                      <tr key={a.id} className="border-t border-white/8 bg-zinc-800/60">
                        <td className="px-4 py-2 font-medium">{a.user.displayName}</td>
                        <td className="px-4 py-2">
                          <select value={editAttForm.status} onChange={e => setEditAttForm({ ...editAttForm, status: e.target.value as AttStatus })}
                            className="form-select">
                            <option value="confirmed">Potvrzeno</option>
                            <option value="maybe">Možná</option>
                            <option value="declined">Neúčast</option>
                          </select>
                        </td>
                        <td className="px-4 py-2">
                          <input type="datetime-local" value={editAttForm.arrival} onChange={e => setEditAttForm({ ...editAttForm, arrival: e.target.value })}
                            className="form-input" />
                        </td>
                        <td className="px-4 py-2">
                          <input type="datetime-local" value={editAttForm.departure} onChange={e => setEditAttForm({ ...editAttForm, departure: e.target.value })}
                            className="form-input" />
                        </td>
                        <td className="px-4 py-2">–</td>
                        <td className="px-4 py-2">
                          <input type="number" value={editAttForm.advance} onChange={e => setEditAttForm({ ...editAttForm, advance: e.target.value })}
                            className="form-input w-20" />
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex gap-2">
                            <button onClick={saveEditAtt} className="text-emerald-400 hover:text-emerald-300 text-xs">Uložit</button>
                            <button onClick={() => setEditAttId(null)} className="text-zinc-400 hover:text-zinc-300 text-xs">Zrušit</button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                    <tr key={a.id} className="border-t border-white/8">
                      <td className="px-4 py-2">{a.user.displayName}</td>
                      <td className="px-4 py-2">
                        <span className={`badge ${
                          a.status === 'confirmed' ? 'badge-green' :
                          a.status === 'maybe' ? 'badge-yellow' :
                          'badge-red'
                        }`}>
                          {a.status === 'confirmed' ? 'Potvrzeno' : a.status === 'maybe' ? 'Možná' : 'Neúčast'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-zinc-400">{a.arrival ? formatDateTime(a.arrival) : '–'}</td>
                      <td className="px-4 py-2 text-zinc-400">{a.departure ? formatDateTime(a.departure) : '–'}</td>
                      <td className="px-4 py-2 font-medium">{nightsOf(a) ?? '–'}</td>
                      <td className="px-4 py-2">
                        {a.advance ? (
                          <span className="inline-flex items-center gap-1.5">
                            {isAdmin && (
                              <input type="checkbox" checked={a.advancePaid} disabled={locked} onChange={async () => {
                                await api.setAdvancePaid(partyId, a.userId)
                                load()
                              }} className="accent-emerald-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50" title={locked ? 'Finance uzavřeny' : (a.advancePaid ? 'Označit jako nezaplaceno' : 'Potvrdit zaplacení')} />
                            )}
                            <span className={a.advancePaid ? 'text-emerald-400' : 'text-yellow-400'}>{a.advance} Kč</span>
                          </span>
                        ) : '–'}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-2">
                          {!locked && (
                            <button onClick={() => startEditAtt(a)} className="text-indigo-400 hover:text-indigo-300 text-xs">Upravit</button>
                          )}
                        </td>
                      )}
                    </tr>
                    )
                  ))}
                  {addingAtt && (
                    <tr className="border-t border-white/8 bg-zinc-800/60">
                      <td className="px-4 py-2">
                        <select value={addAttForm.userId} onChange={e => setAddAttForm({ ...addAttForm, userId: e.target.value })}
                          className="form-select">
                          <option value="">Vyber uživatele...</option>
                          {allUsers
                            .filter(u => !party.attendance?.some(a => a.userId === u.id))
                            .map(u => <option key={u.id} value={u.id}>{u.displayName}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-2">
                        <select value={addAttForm.status} onChange={e => setAddAttForm({ ...addAttForm, status: e.target.value as AttStatus })}
                          className="form-select">
                          <option value="confirmed">Potvrzeno</option>
                          <option value="maybe">Možná</option>
                          <option value="declined">Neúčast</option>
                        </select>
                      </td>
                      <td className="px-4 py-2">
                        <input type="datetime-local" value={addAttForm.arrival} onChange={e => setAddAttForm({ ...addAttForm, arrival: e.target.value })}
                          className="form-input" />
                      </td>
                      <td className="px-4 py-2">
                        <input type="datetime-local" value={addAttForm.departure} onChange={e => setAddAttForm({ ...addAttForm, departure: e.target.value })}
                          className="form-input" />
                      </td>
                      <td className="px-4 py-2">–</td>
                      <td className="px-4 py-2">
                        <input type="number" value={addAttForm.advance} onChange={e => setAddAttForm({ ...addAttForm, advance: e.target.value })}
                          className="form-input w-20" />
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex gap-2">
                          <button onClick={saveAddAtt} className="text-emerald-400 hover:text-emerald-300 text-xs">Uložit</button>
                          <button onClick={() => setAddingAtt(false)} className="text-zinc-400 hover:text-zinc-300 text-xs">Zrušit</button>
                        </div>
                      </td>
                    </tr>
                  )}
                  {(!party.attendance || party.attendance.length === 0) && !addingAtt && (
                    <tr><td colSpan={isAdmin ? 7 : 6} className="px-4 py-4 text-zinc-500 text-center">Nikdo se zatím nepřihlásil</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {isAdmin && !addingAtt && !locked && (
              <button onClick={() => {
                setAddingAtt(true); setEditAttId(null)
                const startNoon = party?.startDate ? party.startDate.slice(0, 10) + 'T12:00' : ''
                const endNoon = party?.endDate ? party.endDate.slice(0, 10) + 'T12:00' : ''
                setAddAttForm(prev => ({ ...prev, arrival: startNoon, departure: endNoon }))
              }}
                className="mt-3 btn-primary">
                + Přidat účastníka
              </button>
            )}
            </details>
          </section>

          {/* Stay cost */}
          {(party.stayPricePerNight > 0 || isAdmin) && (() => {
            const stayCost = Math.round(party.stayPricePerNight * confirmedNights * 100) / 100
            const payer = party.attendance?.find(a => a.userId === party.stayPaidByUserId)
            return (
              <section>
                <h2 className="section-heading">Ubytování</h2>
                <div className="card p-4">
                  {party.stayPricePerNight > 0 ? (
                    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
                      <span className="text-zinc-400">Cena za osobonoc: <strong className="text-white">{party.stayPricePerNight} Kč</strong></span>
                      <span className="text-zinc-400">Potvrzených nocí: <strong className="text-white">{confirmedNights}</strong></span>
                      <span className="text-zinc-400">Celkem: <strong className="text-indigo-400">{stayCost} Kč</strong></span>
                      <span className="text-zinc-400">Zaplatil: <strong className="text-white">{payer?.user.displayName ?? <span className="text-zinc-500 italic">nezadáno</span>}</strong></span>
                    </div>
                  ) : (
                    <p className="text-sm text-zinc-500 italic">Cena ubytování zatím nezadána. Nastav v "Upravit událost".</p>
                  )}
                </div>
              </section>
            )
          })()}

          {/* Place */}
          <section>
            <div className="flex items-center justify-between mb-3">
              <h2 className="section-heading mb-0">Místo</h2>
              {isAdmin && !placeEdit && (
                <button onClick={() => setPlaceEdit(true)} className="text-indigo-400 hover:text-indigo-300 text-sm">Upravit</button>
              )}
            </div>
            <div className="card p-4">
              {placeEdit ? (
                <div className="space-y-3">
                  <div>
                    <label className="form-label">Adresa</label>
                    <input
                      type="text"
                      value={placeAddress}
                      onChange={e => setPlaceAddress(e.target.value)}
                      placeholder="Ulice, město, PSČ..."
                      className="form-input"
                    />
                  </div>
                  <div>
                    <label className="form-label">Stav rezervace</label>
                    <select
                      value={placeStatus}
                      onChange={e => setPlaceStatus(e.target.value)}
                      className="form-input"
                    >
                      <option value="pending">Čeká na rezervaci</option>
                      <option value="booked">Rezervováno</option>
                      <option value="confirmed">Potvrzeno</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={handleSavePlace} className="btn-primary">Uložit</button>
                    <button onClick={() => { setPlaceEdit(false); setPlaceAddress(party.placeAddress || ''); setPlaceStatus(party.placeStatus || 'pending') }}
                      className="btn-secondary">Zrušit</button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-zinc-300">{party.placeAddress || <span className="text-zinc-500 italic">Adresa zatím není zadána</span>}</span>
                    <span className={`badge ${
                      party.placeStatus === 'confirmed' ? 'badge-green' :
                      party.placeStatus === 'booked' ? 'badge-blue' :
                      'badge-yellow'
                    }`}>
                      {party.placeStatus === 'confirmed' ? 'Potvrzeno' : party.placeStatus === 'booked' ? 'Rezervováno' : 'Čeká na rezervaci'}
                    </span>
                  </div>
                  {party.placeAddress && (
                    <div className="rounded overflow-hidden border border-zinc-600" style={{ height: '220px' }}>
                      <iframe
                        title="Mapa místa"
                        width="100%"
                        height="220"
                        src={`https://maps.google.com/maps?q=${encodeURIComponent(party.placeAddress)}&output=embed`}
                        style={{ border: 0 }}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

        </div>
      )}

      {/* Schedule Tab */}
      {tab === 'schedule' && (
        <div className="space-y-3">
          {Array.from({ length: partyDays }, (_, i) => movesOnDay(presence, pWindow, i)).some(m => m.length > 0) && (
            <label className="flex items-center gap-2 text-sm text-zinc-400 cursor-pointer w-fit">
              <input type="checkbox" checked={showMoves} onChange={e => toggleMoves(e.target.checked)} className="accent-indigo-500" />
              Ukázat příjezdy a odjezdy v programu
            </label>
          )}
          {Array.from({ length: partyDays }, (_, i) => i + 1).map(day => {
            const dayDate = new Date(party.startDate)
            dayDate.setDate(dayDate.getDate() + day - 1)
            const dayItems = party.schedule?.filter(s => s.day === day) || []
            const here = presentOnDay(presence, pWindow, day - 1)
            const dayTally = tally(here)
            const allMoves = movesOnDay(presence, pWindow, day - 1)
            const dayMoves = showMoves ? allMoves : []
            const itemTimes = dayItems.map(it => scheduleTime(pWindow, it.day, it.time))
            const movesBefore = itemTimes.map((t, i) => dayMoves.filter(m => m.t <= t && (i === 0 || m.t > itemTimes[i - 1])))
            const movesAfter = dayMoves.filter(m => itemTimes.length === 0 || m.t > itemTimes[itemTimes.length - 1])
            // One row per time + direction: "14:00 ↑ odjíždí Admin, Kuba, Vojta"
            const moveRows = (ms: Move[]) => {
              const groups: Move[][] = []
              for (const m of ms) {
                const g = groups[groups.length - 1]
                if (g && g[0].t === m.t && g[0].kind === m.kind) g.push(m)
                else groups.push([m])
              }
              return groups.map(g => (
                <div key={`${g[0].kind}-${g[0].t}`} className="rounded border border-dashed border-white/10 px-2 py-1 text-xs text-zinc-500">
                  <span className="mr-2 tabular-nums">{fmtTime(g[0].t)}</span>
                  {g[0].kind === 'in' ? <><span className="text-emerald-400">↓</span> přijíždí</> : <>↑ odjíždí</>} {g.map(m => m.stay.att.user.displayName).join(', ')}
                </div>
              ))
            }

            const dayTitle = `Den ${day} – ${dayDate.toLocaleDateString('cs-CZ', { weekday: 'long', day: 'numeric', month: 'long' })}`
            const headcount = presence.length > 0 && (
              <span className={`badge ${day - 1 === peakDay ? 'badge-blue' : 'badge-gray'}`}>
                {dayTally.sure} {people(dayTally.sure)}{dayTally.maybe > 0 && ` +${dayTally.maybe} možná`}
              </span>
            )
            if (dayItems.length === 0 && dayMoves.length === 0) {
              return (
                <div key={day} className="card px-4 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <h3 className="text-sm font-semibold text-zinc-300">{dayTitle}</h3>
                  <span className="text-xs text-zinc-500">volno, nic naplánováno</span>
                  <span className="ml-auto">{headcount}</span>
                </div>
              )
            }

            return (
              <div key={day} className="card p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <h3 className="font-semibold text-indigo-400">{dayTitle}</h3>
                  {headcount}
                </div>
                {here.length > 0 && (
                  <div className="flex flex-wrap gap-1 mb-3">
                    {here.map(s => {
                      const arrives = allMoves.find(m => m.stay === s && m.kind === 'in')
                      const leaves = allMoves.find(m => m.stay === s && m.kind === 'out')
                      const tone = arrives ? 'text-emerald-400' : leaves ? 'text-zinc-500' : 'text-zinc-400'
                      return (
                        <span key={s.att.userId} className={`text-[11.5px] px-2 py-0.5 rounded-full bg-zinc-800/60 border whitespace-nowrap ${s.maybe ? 'border-dashed border-indigo-400/50' : 'border-white/5'} ${tone}`}
                          title={s.maybe ? 'možná' : undefined}>
                          {s.att.user.displayName}
                          {arrives && ` ↓${fmtTime(arrives.t)}`}
                          {leaves && ` ↑${fmtTime(leaves.t)}`}
                        </span>
                      )
                    })}
                  </div>
                )}
                {dayItems.length > 0 || dayMoves.length > 0 ? (
                  <div className="space-y-2">
                    {dayItems.map((item: ScheduleItem, idx) => (
                      <Fragment key={item.id}>
                      {moveRows(movesBefore[idx])}
                      <div className="bg-zinc-800/60 rounded p-2">
                        {editingSched === item.id ? (
                          <form onSubmit={handleSchedEdit} className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 items-end">
                            <div>
                              <label className="form-label">Den</label>
                              <select value={editSchedForm.day} onChange={e => setEditSchedForm({ ...editSchedForm, day: Number(e.target.value) })}
                                className="form-input">
                                {Array.from({ length: partyDays }, (_, i) => <option key={i + 1} value={i + 1}>Den {i + 1}</option>)}
                              </select>
                            </div>
                            <div>
                              <label className="form-label">Čas</label>
                              <input type="text" pattern="[0-2][0-9]:[0-5][0-9]" placeholder="HH:MM" maxLength={5} value={editSchedForm.time} onChange={e => setEditSchedForm({ ...editSchedForm, time: e.target.value })}
                                className="form-input" required />
                            </div>
                            <div className="flex-1 min-w-0 col-span-2">
                              <label className="form-label">Název</label>
                              <input value={editSchedForm.title} onChange={e => setEditSchedForm({ ...editSchedForm, title: e.target.value })} required
                                className="form-input" />
                            </div>
                            <div className="flex gap-2 col-span-2 sm:col-span-1">
                              <button type="submit" className="btn-primary">Uložit</button>
                              <button type="button" onClick={() => setEditingSched(null)} className="btn-ghost">Zrušit</button>
                            </div>
                          </form>
                        ) : (
                          <div className="flex items-start justify-between">
                            <div>
                              <span className="text-xs text-zinc-500">{item.time}</span>
                              <span className="ml-2 font-medium">{item.title}</span>
                              {item.description && <p className="text-sm text-zinc-400 mt-1">{item.description}</p>}
                              {(() => {
                                const t = itemTimes[idx]
                                const pres = presentAt(presence, t)
                                const missing = presence.filter(s => !pres.includes(s))
                                return missing.length > 0 && pres.length > 0 && (
                                  <p className="text-xs text-zinc-500 mt-1">chybí: {missing.map(s =>
                                    s.att.arrival && s.from > t
                                      ? `${s.att.user.displayName} ↓${s.from - t < DAY && new Date(s.from).getUTCDay() === new Date(t).getUTCDay() ? fmtTime(s.from) : fmtDayTime(s.from)}`
                                      : s.att.user.displayName).join(', ')}</p>
                                )
                              })()}
                            </div>
                            {presence.length > 0 && (() => {
                              const n = presentAt(presence, itemTimes[idx]).length
                              return (
                                <span className={`text-xs font-semibold tabular-nums ml-auto pl-2 shrink-0 ${n === presence.length ? 'text-emerald-400' : 'text-zinc-400'}`}
                                  title="Kolik lidí tu v tu dobu bude">{n}/{presence.length}</span>
                              )
                            })()}
                            {isAdmin && (
                              <div className="flex gap-2 ml-2">
                                <button onClick={() => { setEditingSched(item.id); setEditSchedForm({ day: item.day, time: item.time, title: item.title, description: item.description || '' }) }}
                                  className="text-zinc-400 hover:text-indigo-400 text-xs">Upravit</button>
                                <button onClick={async () => { if (!confirm('Opravdu smazat tuto položku programu?')) return; await api.deleteScheduleItem(item.id); load() }}
                                  className="text-red-500 hover:text-red-400 text-xs">Smazat</button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                      </Fragment>
                    ))}
                    {moveRows(movesAfter)}
                    {dayItems.length === 0 && <p className="text-zinc-500 text-sm">Zatím nic naplánováno</p>}
                  </div>
                ) : (
                  <p className="text-zinc-500 text-sm">Zatím nic naplánováno</p>
                )}
              </div>
            )
          })}

          {isAdmin && (
            <form onSubmit={handleSchedule} className="card p-4">
              <h3 className="font-semibold mb-3">Přidat do programu</h3>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-3 items-end">
                <div>
                  <label className="form-label">Den</label>
                  <select value={schedForm.day} onChange={e => setSchedForm({ ...schedForm, day: Number(e.target.value) })}
                    className="form-input">
                    {Array.from({ length: partyDays }, (_, i) => <option key={i + 1} value={i + 1}>Den {i + 1}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Čas</label>
                  <input type="text" pattern="[0-2][0-9]:[0-5][0-9]" placeholder="HH:MM" maxLength={5} value={schedForm.time} onChange={e => setSchedForm({ ...schedForm, time: e.target.value })}
                    className="form-input" required />
                </div>
                <div className="flex-1 min-w-0 col-span-2">
                  <label className="form-label">Název</label>
                  <input value={schedForm.title} onChange={e => setSchedForm({ ...schedForm, title: e.target.value })} required
                    className="form-input" placeholder="CS2 turnaj, večeře..." />
                </div>
                <button type="submit" className="btn-primary">Přidat</button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Expenses Tab */}
      {tab === 'expenses' && (
        <div className="space-y-6">
          {/* Lock banner + admin lock button */}
          <div className={`card p-4 flex items-center justify-between gap-3 ${locked ? 'border border-amber-500/40 bg-amber-500/5' : ''}`}>
            <div>
              <div className="font-semibold">{locked ? '🔒 Finance jsou uzavřené' : 'Finance otevřené'}</div>
              <p className="text-xs text-zinc-400 mt-0.5">
                {locked
                  ? 'Výdaje, zálohy a účast jsou zamčené. Lze pouze potvrzovat „vyrovnáno“.'
                  : 'Po vyrovnání můžeš finance uzavřít — zafixují se hodnoty pro rozúčtování.'}
              </p>
            </div>
            {isAdmin && (
              <button onClick={handleToggleLock} className={locked ? 'btn-secondary' : 'btn-primary'}>
                {locked ? 'Otevřít finance' : 'Uzavřít finance'}
              </button>
            )}
          </div>

          {/* Accommodation payer */}
          {split && (isAdmin || split.stayCost > 0) && (() => {
            const payerId = split.stayPaidByUserId ?? split.suggestedStayPayer?.id ?? null
            const options = (party.attendance ?? [])
              .filter(a => a.status !== 'declined' || a.userId === payerId)
              .map(a => a.user)
            if (split.suggestedStayPayer && !options.some(u => u.id === split.suggestedStayPayer!.id)) {
              options.push(split.suggestedStayPayer)
            }
            const payerName = options.find(u => u.id === split.stayPaidByUserId)?.displayName
              ?? split.perPerson.find(p => p.user.id === split.stayPaidByUserId)?.user.displayName
            const savePayer = async (id: number | null) => {
              await api.updateParty(partyId, { stayPaidByUserId: id })
              await load()
              loadSplit()
            }
            return (
              <section className="card p-4">
                <h3 className="font-semibold mb-3">Ubytování</h3>
                <div className="flex flex-wrap items-end gap-x-6 gap-y-3 text-sm">
                  <div>
                    <label className="form-label">Kdo zaplatil ubytování</label>
                    {isAdmin && !locked ? (
                      <div className="flex gap-2 items-center">
                        <select value={payerId ?? ''} className="form-select"
                          onChange={e => savePayer(e.target.value ? Number(e.target.value) : null)}>
                          <option value="">Nikdo</option>
                          {options.map(u => <option key={u.id} value={u.id}>{u.displayName}</option>)}
                        </select>
                        {split.stayPaidByUserId === null && split.suggestedStayPayer && (
                          <button type="button" className="btn-primary" onClick={() => savePayer(split.suggestedStayPayer!.id)}>
                            Potvrdit
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="text-white font-medium">{payerName ?? <span className="text-zinc-500 italic">nezadáno</span>}</div>
                    )}
                  </div>
                  <span className="text-zinc-400">Cena za osobonoc: <strong className="text-white">{split.stayPricePerNight} Kč</strong></span>
                  <span className="text-zinc-400">Celkem: <strong className="text-indigo-400">{split.stayCost} Kč</strong></span>
                </div>
                {isAdmin && !locked && split.stayPaidByUserId === null && split.suggestedStayPayer && (
                  <p className="text-xs text-amber-400 mt-2">
                    Předvybráno {split.suggestedStayPayer.displayName}, do rozúčtování se započte až po potvrzení.
                  </p>
                )}
                {split.stayPricePerNight === 0 && isAdmin && (
                  <p className="text-xs text-zinc-500 mt-2">Cenu za osobonoc nastav v „Upravit událost“.</p>
                )}
              </section>
            )
          })()}

          {/* Add expense */}
          {!locked && (
            <form onSubmit={handleExpense} className="card p-4">
              <h3 className="font-semibold mb-3">Přidat výdaj</h3>
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-3 items-end">
                <div>
                  <label className="form-label">Kdo platil</label>
                  <select value={expForm.paidByUserId} onChange={e => setExpForm({ ...expForm, paidByUserId: e.target.value })} required
                    className="form-input">
                    <option value="">Vyber...</option>
                    {party.attendance?.filter(a => a.status === 'confirmed' || a.status === 'maybe').map((a: Attendance) => (
                      <option key={a.userId} value={a.userId}>{a.user.displayName}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label">Částka (Kč)</label>
                  <input type="number" step="0.01" value={expForm.amount} onChange={e => setExpForm({ ...expForm, amount: e.target.value })} required
                    className="form-input w-28" />
                </div>
                <div className="flex-1 min-w-0 col-span-2">
                  <label className="form-label">Popis</label>
                  <input value={expForm.description} onChange={e => setExpForm({ ...expForm, description: e.target.value })} required
                    className="form-input" placeholder="Nákup, elektřina..." />
                </div>
                <button type="submit" className="btn-primary">Přidat</button>
              </div>
            </form>
          )}

          {/* Expense list */}
          <section>
            <h3 className="font-semibold mb-3">Výdaje</h3>
            <div className="space-y-2">
              {party.expenses?.map((e: Expense) => (
                <div key={e.id} className="card p-3 flex items-center justify-between">
                  <div>
                    <span className="font-medium">{e.description}</span>
                    <span className="text-indigo-400 ml-2 font-semibold">{e.amount} Kč</span>
                    <span className="text-xs text-zinc-500 ml-2">– {e.paidBy.displayName}</span>
                  </div>
                  {!locked && (isAdmin || e.paidByUserId === user?.id) && (
                    <button onClick={async () => { if (!confirm('Opravdu smazat tento výdaj?')) return; await api.deleteExpense(e.id); load(); loadSplit() }}
                      className="text-red-500 hover:text-red-400 text-sm">Smazat</button>
                  )}
                </div>
              ))}
              {(!party.expenses || party.expenses.length === 0) && (
                <p className="text-zinc-500">Zatím žádné výdaje</p>
              )}
            </div>
          </section>

          {/* Split */}
          {split && (
            <section>
              <h3 className="font-semibold mb-3">Rozúčtování</h3>
              <div className="card p-4">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-zinc-400 mb-4">
                  <span>Náklady celkem: <strong className="text-white">{split.sharedTotal} Kč</strong></span>
                  <span>Zálohy celkem: <strong className="text-white">{split.totalAdvances} Kč</strong></span>
                  <span>Celkem nocí: <strong className="text-white">{split.totalNights}</strong></span>
                  {split.totalNights > 0 && <span>Průměr / osobonoc: <strong className="text-white">{Math.round(split.sharedTotal / split.totalNights)} Kč</strong></span>}
                  {split.stayPricePerNight > 0 && <span>Ubytování / noc: <strong className="text-white">{split.stayPricePerNight} Kč</strong></span>}
                  {split.stayCost > 0 && <span>Ubytování celkem: <strong className="text-white">{split.stayCost} Kč</strong></span>}
                </div>
                <div className="card overflow-x-auto">
                  <table className="w-full text-sm min-w-[500px]">
                    <thead>
                      <tr className="text-zinc-400 text-left border-b border-white/8">
                        <th className="px-4 py-2">Jméno</th>
                        <th className="px-4 py-2">Nocí</th>
                        <th className="px-4 py-2">Podíl</th>
                        <th className="px-4 py-2">Záloha</th>
                        <th className="px-4 py-2">Nakoupil</th>
                        {split.stayCost > 0 && <th className="px-4 py-2">Ubytování</th>}
                        <th className="px-4 py-2">Bilance</th>
                        <th className="px-4 py-2">Vyrovnáno</th>
                      </tr>
                    </thead>
                    <tbody>
                      {split.perPerson?.map(p => (
                        <tr key={p.user.id} className={`border-t border-white/8 ${p.settled ? 'opacity-60' : ''}`}>
                          <td className="px-4 py-2 font-medium">{p.user.displayName}</td>
                          <td className="px-4 py-2 text-zinc-400">{p.nights}</td>
                          <td className="px-4 py-2 text-zinc-400">{p.owes} Kč</td>
                          <td className="px-4 py-2 text-zinc-400">{p.advance} Kč</td>
                          <td className="px-4 py-2 text-zinc-400">{p.expensesPaid} Kč</td>
                          {split.stayCost > 0 && (
                            <td className={`px-4 py-2 ${p.stayPaid > 0 ? 'text-white' : 'text-zinc-600'}`}>{p.stayPaid > 0 ? `${p.stayPaid} Kč` : '–'}</td>
                          )}
                          <td className={`px-4 py-2 font-semibold ${p.balance >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                            {p.balance >= 0 ? `+${p.balance}` : p.balance} Kč
                          </td>
                          <td className="px-4 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={p.settled}
                              disabled={!isAdmin}
                              onChange={async (e) => {
                                await api.setSettled(Number(partyId), p.user.id, e.target.checked)
                                loadSplit()
                              }}
                              className={`w-4 h-4 accent-emerald-500 ${isAdmin ? 'cursor-pointer' : 'cursor-default'}`}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-xs text-zinc-500 mt-3">Bilance = záloha + nákupy + zaplacené ubytování − podíl. Kladná = přeplatek, záporná = doplatit.</p>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Shopping Tab */}
      {tab === 'shopping' && (
        <ShoppingTab partyId={partyId} isAdmin={isAdmin}
          people={attendance.filter(a => a.status !== 'declined').map(a => a.user)} />
      )}

      {/* Tournaments Tab */}
      {tab === 'tournaments' && (
        <TournamentsTab partyId={partyId} isAdmin={isAdmin} attendance={party.attendance ?? []} />
      )}

      {/* Notes Tab */}
      {tab === 'notes' && (
        <div className="card p-4">
          {notesEdit ? (
            <div className="flex gap-2">
              <textarea value={notes} onChange={e => setNotes(e.target.value)}
                className="form-input flex-1 w-auto" rows={4} placeholder="WiFi heslo, Spotify přihlášení, důležité info..." />
              <div className="flex flex-col gap-2">
                <button onClick={handleSaveNotes} className="btn-primary">Uložit</button>
                <button onClick={() => setNotesEdit(false)} className="btn-secondary">Zrušit</button>
              </div>
            </div>
          ) : (
            <div className="flex items-start justify-between">
              <p className="text-zinc-300 whitespace-pre-wrap">{party.notes || 'Zatím nezadáno'}</p>
              {isAdmin && <button onClick={() => setNotesEdit(true)} className="text-indigo-400 hover:text-indigo-300 text-sm ml-4">Upravit</button>}
            </div>
          )}
        </div>
      )}

    </div>
  )
}

