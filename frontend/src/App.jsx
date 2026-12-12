import { useCallback, useEffect, useState } from 'react'
import axios from 'axios'
import {
  ArrowDownRight,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  CircleUserRound,
  Compass,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  Ticket,
  TicketCheck,
  X,
} from 'lucide-react'
import './App.css'

const localAdminSignups = import.meta.env.DEV

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
})
const categories = ['All events', 'Concert', 'Conference', 'Sports', 'Theatre', 'Festival']
const initialEvent = {
  code: '',
  name: '',
  venue: '',
  category: 'concert',
  date: '',
  price: '',
  seatsAvailable: '',
  description: '',
  imageUrl: '',
}

const artwork = [
  'artwork-indigo',
  'artwork-orange',
  'artwork-blue',
  'artwork-rose',
  'artwork-green',
  'artwork-violet',
]

function formatPrice(price) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(price)
}

function formatDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Date(value).toLocaleDateString('en-US', options)
}

function dateTimeLocal(value) {
  const date = new Date(value)
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

function App() {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('event-user') || 'null')
    } catch {
      return null
    }
  })
  const [token, setToken] = useState(() => localStorage.getItem('event-token') || '')
  const [events, setEvents] = useState([])
  const [bookings, setBookings] = useState([])
  const [page, setPage] = useState('discover')
  const [category, setCategory] = useState('All events')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState({ from: '', to: '', minPrice: '', maxPrice: '' })
  const [showFilters, setShowFilters] = useState(false)
  const [authMode, setAuthMode] = useState('')
  const [authForm, setAuthForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'user',
    adminRegistrationKey: '',
  })
  const [eventForm, setEventForm] = useState(initialEvent)
  const [editingId, setEditingId] = useState('')
  const [ticketCounts, setTicketCounts] = useState({})
  const [notice, setNotice] = useState({ type: '', text: '' })
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const notify = useCallback((text, type = 'success') => {
    setNotice({ text, type })
    window.setTimeout(() => setNotice({ text: '', type: '' }), 4200)
  }, [])

  const requestConfig = useCallback(() => (
    token ? { headers: { Authorization: `Bearer ${token}` } } : {}
  ), [token])

  const hasStarted = useCallback((value) => (
    new Date(value).getTime() <= currentTime
  ), [currentTime])

  const loadEvents = useCallback(async (
    search = false,
    queryText = '',
    categoryValue = 'All events',
    searchFilters = {},
  ) => {
    setLoading(true)
    try {
      const params = {}
      if (search && queryText.trim()) params.q = queryText.trim()
      if (search && categoryValue !== 'All events') params.category = categoryValue.toLowerCase()
      if (search) {
        Object.entries(searchFilters).forEach(([key, value]) => {
          if (value) params[key] = value
        })
      }
      const { data } = await api.get(search ? '/events/search' : '/events', { params })
      setEvents(data)
    } catch (error) {
      notify(error.response?.data?.message || 'Could not load events. Check your connection and try again.', 'error')
    } finally {
      setLoading(false)
    }
  }, [notify])

  const loadBookings = useCallback(async () => {
    try {
      const { data } = await api.get('/bookings/me', requestConfig())
      setBookings(data)
    } catch (error) {
      notify(error.response?.data?.message || 'Could not load your bookings.', 'error')
    }
  }, [notify, requestConfig])

  useEffect(() => {
    if (!token) return
    queueMicrotask(async () => {
      try {
        const { data } = await api.get('/auth/me', requestConfig())
        setUser(data.user)
        localStorage.setItem('event-user', JSON.stringify(data.user))
      } catch {
        localStorage.removeItem('event-token')
        localStorage.removeItem('event-user')
        setToken('')
        setUser(null)
      }
    })
  }, [requestConfig, token])

  useEffect(() => {
    queueMicrotask(() => loadEvents())
  }, [loadEvents])

  useEffect(() => {
    if (token && page === 'bookings') queueMicrotask(() => loadBookings())
  }, [loadBookings, page, token])

  useEffect(() => {
    const eventStarts = [
      ...events.map((event) => event.date),
      ...bookings.map((booking) => booking.event?.date).filter(Boolean),
    ]
      .map((date) => new Date(date).getTime())
      .filter((timestamp) => Number.isFinite(timestamp) && timestamp > currentTime)
      .sort((left, right) => left - right)

    if (!eventStarts.length) return undefined

    const timer = window.setTimeout(
      () => setCurrentTime(Date.now()),
      Math.max(0, eventStarts[0] - Date.now()),
    )
    return () => window.clearTimeout(timer)
  }, [bookings, currentTime, events])

  const featured = events[0]
  const activeBookings = bookings.filter((booking) => booking.status === 'confirmed')
  const bookingTotal = activeBookings.reduce((sum, booking) => sum + booking.tickets, 0)

  function changePage(nextPage) {
    setPage(nextPage)
    setAuthMode('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function submitAuth(event) {
    event.preventDefault()
    setSaving(true)
    try {
      const path = authMode === 'register' ? '/auth/register' : '/auth/login'
      const payload = authMode === 'register'
        ? authForm
        : { email: authForm.email, password: authForm.password }
      const { data } = await api.post(path, payload)
      setUser(data.user)
      setToken(data.token)
      localStorage.setItem('event-token', data.token)
      localStorage.setItem('event-user', JSON.stringify(data.user))
      setAuthMode('')
      setAuthForm({ name: '', email: '', password: '', role: 'user', adminRegistrationKey: '' })
      notify(`Welcome${authMode === 'register' ? ' to the community' : ' back'}, ${data.user.name.split(' ')[0]}!`)
      loadEvents()
    } catch (error) {
      notify(error.response?.data?.message || 'Unable to authenticate. Please try again.', 'error')
    } finally {
      setSaving(false)
    }
  }

  function signOut() {
    localStorage.removeItem('event-token')
    localStorage.removeItem('event-user')
    setToken('')
    setUser(null)
    setBookings([])
    setPage('discover')
    notify('You have been signed out.')
  }

  async function bookEvent(eventItem) {
    if (!token) {
      setAuthMode('login')
      return
    }
    if (hasStarted(eventItem.date)) {
      notify('This event has already started.', 'error')
      return
    }
    const tickets = Number(ticketCounts[eventItem._id] ?? 1)
    if (!Number.isInteger(tickets) || tickets < 1 || tickets > eventItem.seatsAvailable) {
      notify(`Choose between 1 and ${eventItem.seatsAvailable} tickets.`, 'error')
      return
    }
    setSaving(true)
    try {
      const { data } = await api.post(`/events/${eventItem._id}/book`, { tickets }, requestConfig())
      notify(`${data.tickets} ${data.tickets === 1 ? 'ticket' : 'tickets'} booked for ${eventItem.name}.`)
      setTicketCounts((current) => ({ ...current, [eventItem._id]: 1 }))
      await loadEvents()
      if (page === 'bookings') await loadBookings()
    } catch (error) {
      notify(error.response?.data?.message || 'Booking could not be completed.', 'error')
      loadEvents()
    } finally {
      setSaving(false)
    }
  }

  async function cancelBooking(id) {
    setSaving(true)
    try {
      await api.post(`/bookings/${id}/cancel`, {}, requestConfig())
      notify('Booking cancelled. Your seats have been returned.')
      await Promise.all([loadBookings(), loadEvents()])
    } catch (error) {
      notify(error.response?.data?.message || 'Booking could not be cancelled.', 'error')
    } finally {
      setSaving(false)
    }
  }

  function updateEventField(event) {
    const { name, value } = event.target
    setEventForm((current) => ({ ...current, [name]: value }))
  }

  async function saveEvent(event) {
    event.preventDefault()
    setSaving(true)
    const payload = {
      ...eventForm,
      date: new Date(eventForm.date).toISOString(),
      price: Number(eventForm.price),
      seatsAvailable: Number(eventForm.seatsAvailable),
    }
    try {
      if (editingId) {
        await api.put(`/events/${editingId}`, payload, requestConfig())
        notify('Event details updated.')
      } else {
        await api.post('/events', payload, requestConfig())
        notify('Your event is live.')
      }
      setEventForm(initialEvent)
      setEditingId('')
      await loadEvents()
    } catch (error) {
      notify(error.response?.data?.message || 'Event could not be saved.', 'error')
    } finally {
      setSaving(false)
    }
  }

  function startEditing(eventItem) {
    setEditingId(eventItem._id)
    setEventForm({
      code: eventItem.code,
      name: eventItem.name,
      venue: eventItem.venue,
      category: eventItem.category,
      date: dateTimeLocal(eventItem.date),
      price: eventItem.price,
      seatsAvailable: eventItem.seatsAvailable,
      description: eventItem.description || '',
      imageUrl: eventItem.imageUrl || '',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function deleteEvent(id) {
    if (!window.confirm('Delete this event? Existing bookings for it will also be removed.')) return
    try {
      await api.delete(`/events/${id}`, requestConfig())
      notify('Event deleted.')
      await loadEvents()
    } catch (error) {
      notify(error.response?.data?.message || 'Event could not be deleted.', 'error')
    }
  }

  async function addSeats(id) {
    const seats = Number(window.prompt('How many seats would you like to add?'))
    if (!Number.isInteger(seats) || seats < 1) return
    try {
      await api.post(`/events/${id}/add-seats`, { seats }, requestConfig())
      notify(`${seats} seats added.`)
      await loadEvents()
    } catch (error) {
      notify(error.response?.data?.message || 'Seats could not be added.', 'error')
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => changePage('discover')} aria-label="Go to homepage">
          <span className="brand-mark"><Ticket size={19} strokeWidth={2.2} /></span>
          <span>gather<span className="brand-dot">.</span></span>
        </button>
        <nav className="main-nav" aria-label="Main navigation">
          <button className={page === 'discover' ? 'nav-link active' : 'nav-link'} onClick={() => changePage('discover')}>Discover</button>
          {user && <button className={page === 'bookings' ? 'nav-link active' : 'nav-link'} onClick={() => changePage('bookings')}>My bookings{bookingTotal > 0 && <span className="nav-count">{bookingTotal}</span>}</button>}
          {user?.role === 'admin' && <button className={page === 'manage' ? 'nav-link active' : 'nav-link'} onClick={() => changePage('manage')}>Manage events</button>}
        </nav>
        <div className="account-actions">
          {user ? (
            <>
              <span className="user-greeting"><CircleUserRound size={17} /> {user.name.split(' ')[0]}</span>
              <button className="button button-outline button-small" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <>
              <button className="button button-quiet button-small" onClick={() => setAuthMode('login')}>Log in</button>
              <button className="button button-dark button-small" onClick={() => setAuthMode('register')}>Join Gather <ArrowRight size={14} /></button>
            </>
          )}
        </div>
      </header>

      <main>
        {page === 'discover' && (
          <>
            <section className="hero-section">
              <div className="hero-copy">
                <div className="eyebrow"><span className="eyebrow-line" /> A little more life, together</div>
                <h1>Find your<br />next <span>favorite</span><br />thing.</h1>
                <p className="hero-description">The best nights don&apos;t happen by accident. Find the people, places and moments worth showing up for.</p>
                <button className="button button-dark hero-cta" onClick={() => document.getElementById('events')?.scrollIntoView({ behavior: 'smooth' })}>
                  Explore what&apos;s on <ArrowDownRight size={17} />
                </button>
                <div className="hero-footnote"><span className="live-dot" /> Good things happening near you</div>
              </div>
              <div className="hero-art">
                <div className="hero-art-image" role="img" aria-label="Crowd enjoying a live music event" />
                <div className="hero-art-overlay" />
                <div className="hero-art-label"><Sparkles size={15} /><span>Make a night of it</span><ArrowRight size={15} /></div>
                <div className="hero-side-note">LIFE IS BETTER<br />WHEN IT&apos;S LIVE.</div>
                <div className="hero-sticker"><span>GO<br />OUT<br />MORE</span><ArrowDownRight size={17} /></div>
              </div>
              <div className="hero-index"><span>01</span><span className="index-rule" /><span>DISCOVER</span></div>
            </section>

            <section className="events-section" id="events">
              <div className="section-heading">
                <div>
                  <div className="eyebrow eyebrow-dark">Your city, in good company</div>
                  <h2>Plans worth <span>making.</span></h2>
                </div>
                <p>Little moments. Big memories.<br />Find something that feels like you.</p>
              </div>

              <div className="search-bar">
                <Search size={19} />
                <input
                  type="search"
                  placeholder="Search events, artists, venues..."
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  onKeyDown={(event) => event.key === 'Enter' && loadEvents(true, query, category, filters)}
                  aria-label="Search events"
                />
                <button className={`filter-toggle ${showFilters ? 'selected' : ''}`} onClick={() => setShowFilters((current) => !current)} aria-expanded={showFilters}>
                  <SlidersHorizontal size={17} /><span>Filters</span><ChevronDown size={14} />
                </button>
                <button className="search-submit" onClick={() => loadEvents(true, query, category, filters)} aria-label="Submit search"><ArrowRight size={18} /></button>
              </div>
              {showFilters && (
                <div className="filter-panel">
                  <label>From<input type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} /></label>
                  <label>Until<input type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} /></label>
                  <label>Min price<input type="number" min="0" placeholder="$0" value={filters.minPrice} onChange={(event) => setFilters({ ...filters, minPrice: event.target.value })} /></label>
                  <label>Max price<input type="number" min="0" placeholder="Any" value={filters.maxPrice} onChange={(event) => setFilters({ ...filters, maxPrice: event.target.value })} /></label>
                  <button className="button button-dark" onClick={() => loadEvents(true, query, category, filters)}>Apply filters</button>
                </div>
              )}

              <div className="category-row">
                <div className="category-list" role="tablist" aria-label="Event category">
                  {categories.map((item) => (
                    <button
                      key={item}
                      role="tab"
                      aria-selected={category === item}
                      className={category === item ? 'category-chip selected' : 'category-chip'}
                      onClick={() => {
                        setCategory(item)
                        loadEvents(true, query, item, filters)
                      }}
                    >{item}</button>
                  ))}
                </div>
                <span className="event-count">{events.length} {events.length === 1 ? 'event' : 'events'} to explore</span>
              </div>

              {featured && (
                <article className="featured-event">
                  <div className={`featured-art ${artwork[events.indexOf(featured) % artwork.length]}`}>
                    {featured.imageUrl ? <img src={featured.imageUrl} alt="" /> : <div className="art-shape art-shape-one" />}
                    <span className="featured-badge"><Sparkles size={13} /> THE ONE TO CATCH</span>
                    <span className="featured-date">{formatDate(featured.date, { month: 'short', day: '2-digit' })}</span>
                  </div>
                  <div className="featured-info">
                    <div className="featured-meta"><span>{featured.category}</span><span className="meta-dot" /><span>{featured.seatsAvailable} spots left</span></div>
                    <h3>{featured.name}</h3>
                    <p className="event-description">{featured.description || 'A good reason to get out, meet up and make a memory.'}</p>
                    <div className="event-details">
                      <span><MapPin size={15} />{featured.venue}</span>
                      <span><CalendarDays size={15} />{formatDate(featured.date)}</span>
                    </div>
                    <div className="featured-bottom">
                      <div><strong>{formatPrice(featured.price)}</strong><span> / person</span></div>
                      <div className="book-controls">
                        <input className="ticket-input" aria-label={`Tickets for ${featured.name}`} type="number" min="1" max={featured.seatsAvailable} step="1" disabled={featured.seatsAvailable < 1 || hasStarted(featured.date)} value={ticketCounts[featured._id] ?? 1} onChange={(event) => setTicketCounts({ ...ticketCounts, [featured._id]: event.target.value })} />
                        <button className="button button-orange" disabled={featured.seatsAvailable < 1 || hasStarted(featured.date) || saving} onClick={() => bookEvent(featured)}>
                          {featured.seatsAvailable < 1 ? 'Sold out' : hasStarted(featured.date) ? 'Event started' : 'Book a spot'} <ArrowRight size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              <div className="more-heading"><h3>More good things</h3><span>HANDPICKED FOR YOU</span></div>
              {loading ? <div className="loading-state"><span className="spinner" /> Finding your next plan...</div> : events.length > (featured ? 1 : 0) ? (
                <div className="event-grid">
                  {events.slice(featured ? 1 : 0).map((eventItem, index) => (
                    <article className="event-card" key={eventItem._id}>
                      <div className={`event-card-art ${artwork[(index + 1) % artwork.length]}`}>
                        {eventItem.imageUrl ? <img src={eventItem.imageUrl} alt="" /> : <div className="art-shape art-shape-two" />}
                        <span className="card-date">{formatDate(eventItem.date, { month: 'short', day: '2-digit' })}</span>
                        <span className="card-category">{eventItem.category}</span>
                      </div>
                      <div className="event-card-body">
                        <h4>{eventItem.name}</h4>
                        <p><MapPin size={14} />{eventItem.venue}</p>
                        <div className="card-footer">
                          <span><strong>{formatPrice(eventItem.price)}</strong><small> / person</small></span>
                          <div className="card-book-controls">
                            <input className="card-ticket-count" aria-label={`Number of tickets for ${eventItem.name}`} type="number" min="1" max={eventItem.seatsAvailable} step="1" disabled={eventItem.seatsAvailable < 1 || hasStarted(eventItem.date)} value={ticketCounts[eventItem._id] ?? 1} onChange={(event) => setTicketCounts({ ...ticketCounts, [eventItem._id]: event.target.value })} />
                            <button aria-label={`Book ${eventItem.name}`} disabled={eventItem.seatsAvailable < 1 || hasStarted(eventItem.date) || saving} onClick={() => bookEvent(eventItem)}>
                              {eventItem.seatsAvailable < 1 ? 'Sold out' : hasStarted(eventItem.date) ? 'Started' : <ArrowRight size={17} />}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              ) : events.length === 0 ? (
                <div className="empty-state"><Compass size={28} /><h3>No plans found. Yet.</h3><p>Try another search, or check back soon — your next favorite thing is out there.</p><button className="button button-outline" onClick={() => { setQuery(''); setCategory('All events'); setFilters({ from: '', to: '', minPrice: '', maxPrice: '' }); loadEvents() }}>Clear search</button></div>
              ) : null}
            </section>

            <section className="bottom-note"><div className="bottom-note-star">✳</div><p>Less scrolling. More <span>stories.</span></p><span>GO ON, MAKE A PLAN.</span></section>
          </>
        )}

        {page === 'bookings' && (
          <section className="page-section">
            <div className="eyebrow eyebrow-dark">Your calendar, sorted</div>
            <div className="page-title-row"><h1>Your <span>bookings.</span></h1><p>All the good things you have to look forward to.</p></div>
            {bookings.length ? (
              <div className="booking-list">
                {bookings.map((booking) => (
                  <article className={`booking-row ${booking.status === 'cancelled' ? 'booking-cancelled' : ''}`} key={booking._id}>
                    <div className="booking-date"><strong>{booking.event ? formatDate(booking.event.date, { month: 'short', day: '2-digit' }).split(' ')[1] : '—'}</strong><span>{booking.event ? formatDate(booking.event.date, { month: 'short' }).split(' ')[0] : 'Event'}</span></div>
                    <div className="booking-info"><div className="booking-status"><span className={`status-dot ${booking.status}`} />{booking.status}</div><h3>{booking.event?.name || 'Event unavailable'}</h3><p><MapPin size={14} />{booking.event?.venue || 'Venue unavailable'}<span className="booking-separator">·</span><TicketCheck size={14} />{booking.tickets} {booking.tickets === 1 ? 'ticket' : 'tickets'}</p></div>
                    <div className="booking-price"><strong>{formatPrice(booking.totalPrice)}</strong><span>Booked {formatDate(booking.createdAt, { month: 'short', day: 'numeric' })}</span></div>
                    {booking.status === 'confirmed' && booking.event && !hasStarted(booking.event.date) ? <button className="button button-outline cancel-button" disabled={saving} onClick={() => cancelBooking(booking._id)}>Cancel booking</button> : <span className="booking-complete">{booking.status === 'cancelled' ? 'Cancelled' : 'Event passed'}</span>}
                  </article>
                ))}
              </div>
            ) : <div className="empty-state"><Ticket size={28} /><h3>Your next story starts here.</h3><p>You haven&apos;t booked anything yet. The good stuff is waiting.</p><button className="button button-dark" onClick={() => changePage('discover')}>Explore events <ArrowRight size={15} /></button></div>}
          </section>
        )}

        {page === 'manage' && user?.role === 'admin' && (
          <section className="page-section admin-page">
            <div className="eyebrow eyebrow-dark">Make something happen</div>
            <div className="page-title-row"><h1>Event <span>studio.</span></h1><p>Create your next gathering or fine-tune the details.</p></div>
            <form className="admin-form" onSubmit={saveEvent}>
              <h2>{editingId ? 'Edit event details' : 'Add a new event'}</h2>
              <div className="form-grid">
                <label>Event name<input name="name" required value={eventForm.name} onChange={updateEventField} placeholder="e.g. Rooftop Sessions" /></label>
                <label>Event code<input name="code" required value={eventForm.code} onChange={updateEventField} placeholder="e.g. ROOFTOP-26" /></label>
                <label>Venue<input name="venue" required value={eventForm.venue} onChange={updateEventField} placeholder="Venue name and city" /></label>
                <label>Category<select name="category" value={eventForm.category} onChange={updateEventField}>{['concert', 'conference', 'sports', 'theatre', 'festival', 'other'].map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
                <label>Date &amp; time<input name="date" required type="datetime-local" value={eventForm.date} onChange={updateEventField} /></label>
                <label>Ticket price<input name="price" required min="0" type="number" value={eventForm.price} onChange={updateEventField} placeholder="0" /></label>
                <label>Available seats<input name="seatsAvailable" required min="0" type="number" value={eventForm.seatsAvailable} onChange={updateEventField} placeholder="0" /></label>
                <label>Image URL <span className="optional-label">optional</span><input name="imageUrl" value={eventForm.imageUrl} onChange={updateEventField} placeholder="https://..." /></label>
                <label className="form-wide">A little about it <span className="optional-label">optional</span><textarea name="description" rows="3" value={eventForm.description} onChange={updateEventField} placeholder="What makes this one special?" /></label>
              </div>
              <div className="admin-form-actions">
                {editingId && <button type="button" className="button button-outline" onClick={() => { setEditingId(''); setEventForm(initialEvent) }}>Discard changes</button>}
                <button className="button button-dark" disabled={saving}>{saving ? 'Saving...' : editingId ? 'Save changes' : 'Publish event'} <ArrowRight size={15} /></button>
              </div>
            </form>
            <h2 className="admin-list-title">Live events <span>{events.length}</span></h2>
            {events.length ? <div className="admin-event-list">{events.map((eventItem) => <div className="admin-event-row" key={eventItem._id}><div><strong>{eventItem.name}</strong><span>{eventItem.code} · {eventItem.seatsAvailable} seats</span></div><div className="admin-actions"><button onClick={() => addSeats(eventItem._id)}>Add seats</button><button onClick={() => startEditing(eventItem)}>Edit</button><button className="danger-action" onClick={() => deleteEvent(eventItem._id)}>Delete</button></div></div>)}</div> : <p className="admin-empty">No upcoming events yet.</p>}
          </section>
        )}
      </main>

      <footer className="site-footer"><button className="brand footer-brand" onClick={() => changePage('discover')}><span className="brand-mark"><Ticket size={17} /></span><span>gather<span className="brand-dot">.</span></span></button><span>Make room for a good time.</span><span>© {new Date().getFullYear()} GATHER EVENTS</span></footer>

      {authMode && (
        <div className="modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setAuthMode('')}>
          <section className="auth-modal" aria-labelledby="auth-title" role="dialog" aria-modal="true">
            <button className="modal-close" onClick={() => setAuthMode('')} aria-label="Close dialog"><X size={19} /></button>
            <span className="modal-icon"><Ticket size={20} /></span>
            <div className="eyebrow eyebrow-dark">{authMode === 'register' ? 'The good times are calling' : 'Good to see you again'}</div>
            <h2 id="auth-title">{authMode === 'register' ? 'Make yourself at home.' : 'Welcome back.'}</h2>
            <p>{authMode === 'register' ? 'Create an account and start making plans.' : 'Sign in to pick up where you left off.'}</p>
            <form onSubmit={submitAuth}>
              {authMode === 'register' && <label>Your name<input autoComplete="name" required minLength="1" value={authForm.name} onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })} placeholder="Jamie Parker" /></label>}
              <label>Email address<input type="email" autoComplete="email" required value={authForm.email} onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })} placeholder="you@example.com" /></label>
              <label>Password<input type="password" autoComplete={authMode === 'register' ? 'new-password' : 'current-password'} required minLength={authMode === 'register' ? 8 : undefined} value={authForm.password} onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })} placeholder={authMode === 'register' ? 'At least 8 characters' : 'Your password'} /></label>
              {authMode === 'register' && (
                <>
                  <label className="admin-register-option">
                    <input
                      type="checkbox"
                      checked={authForm.role === 'admin'}
                      onChange={(event) => setAuthForm({
                        ...authForm,
                        role: event.target.checked ? 'admin' : 'user',
                        adminRegistrationKey: '',
                      })}
                    />
                    <span>Register as administrator</span>
                  </label>
                  {authForm.role === 'admin' && !localAdminSignups && (
                    <label>Administrator registration key
                      <input
                        type="password"
                        autoComplete="off"
                        required
                        value={authForm.adminRegistrationKey}
                        onChange={(event) => setAuthForm({ ...authForm, adminRegistrationKey: event.target.value })}
                        placeholder="Enter your invitation key"
                      />
                    </label>
                  )}
                  {authForm.role === 'admin' && localAdminSignups && (
                    <p className="admin-registration-note">Key-free admin registration is enabled for local development only.</p>
                  )}
                </>
              )}
              <button className="button button-dark auth-submit" disabled={saving}>{saving ? 'One moment...' : authMode === 'register' ? 'Create account' : 'Log in'} <ArrowRight size={16} /></button>
            </form>
            <div className="auth-switch">{authMode === 'register' ? 'Already have an account?' : 'New around here?'} <button onClick={() => setAuthMode(authMode === 'register' ? 'login' : 'register')}>{authMode === 'register' ? 'Log in' : 'Create an account'}</button></div>
          </section>
        </div>
      )}

      {notice.text && <div className={`toast ${notice.type}`} role="status">{notice.type === 'error' ? <X size={16} /> : <Check size={16} />}{notice.text}<button onClick={() => setNotice({ text: '', type: '' })} aria-label="Dismiss notification"><X size={14} /></button></div>}
    </div>
  )
}

export default App
