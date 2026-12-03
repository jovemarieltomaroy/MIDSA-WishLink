import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import PublicLayout from '../components/PublicLayout';
import { api, getErrorMessage } from '../utils/api';
import '../styles/shared-wishlist.css';

const initial = { fullName: '', email: '', phoneNumber: '', program: '', yearLevel: '', giftNamePreference: 'anonymous', scheduledDropOffAt: '' };
export default function SharedWishlistPage() {
  const { code } = useParams();
  const [data, setData] = useState(null); const [selection, setSelection] = useState({});
  const [form, setForm] = useState(initial); const [step, setStep] = useState('wishes'); const [verification, setVerification] = useState(null); const [otp, setOtp] = useState(''); const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [token, setToken] = useState('');
  const refresh = () => api.get(`/public/shared-wishlists/${encodeURIComponent(code)}`).then(({ data: result }) => setData(result)).catch(e => setError(getErrorMessage(e)));
  useEffect(() => { refresh(); }, [code]);
  const chosen = data?.items.filter(item => Number(selection[item._id]) > 0) || [];
  async function request(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await api.post(`/public/shared-wishlists/${encodeURIComponent(code)}/request-verification`, { ...form, scheduledDropOffAt: `${form.scheduledDropOffAt}:00+08:00`, selection: chosen.map(item => ({ item: item._id, slots: Number(selection[item._id]) })) }); setVerification(result.data); setStep('verify'); }
    catch (e) { setError(getErrorMessage(e)); } finally { setBusy(false); }
  }
  async function verify(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { const result = await api.post(`/public/shared-wishlists/${encodeURIComponent(code)}/verify-reservation`, { verificationId: verification.verificationId, code: otp }); setToken(result.data.token); setStep('done'); }
    catch (e) { setError(getErrorMessage(e)); } finally { setBusy(false); }
  }
  return <PublicLayout><main className="shared-page">
    {error && <div className="alert" role="alert">{error}</div>}
    {!data ? <p role="status">Loading shared wishlist...</p> : <>
      <section className="panel shared-intro"><span className="campaign-status campaign-active">Shared Wishlist</span><h1>{data.wishlist.name}</h1>{data.wishlist.coverImage ? <img className="shared-cover" src={data.wishlist.coverImage} alt={`${data.wishlist.name} cover`} /> : <div className="wishlist-image-empty">Photo coming soon</div>}<p>{data.wishlist.description}</p>{data.wishlist.photos?.length > 0 && <div className="shared-photos">{data.wishlist.photos.map((photo, index) => <img key={index} src={photo} alt={`${data.wishlist.name} ${index + 1}`} />)}</div>}</section>
      {data.wishlist.beneficiaries?.length > 0 && <section className="panel"><h2>Meet Our Furry Friends</h2>{[...new Set(data.wishlist.beneficiaries.map(person => person.category))].map(category => <div key={category}><h3>{category}</h3><ul className="shared-friends">{data.wishlist.beneficiaries.filter(person => person.category === category).map(person => <li key={person._id}>{person.image && <img src={person.image} alt="" />}{person.name}</li>)}</ul></div>)}</section>}
      {step === 'done' ? <section className="panel"><h2>Your wishes are reserved</h2><p>Thank you! We sent confirmation details to your email.</p><a className="brand-button" href={`/#reservation=${token}`}>View your private reservation</a></section> : <section className="panel"><h2>Our Christmas Wishlist</h2>
        {step === 'wishes' && <><p>Choose the gifts you would like to grant. Each gift slot is a separate commitment.</p><div className="shared-items">{data.items.map(item => <article className="shared-item" key={item._id}>{item.image && <img src={item.image} alt="" />}<div><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}{item.configured ? <><p><strong>Per gift:</strong> {item.quantity} {item.unit}</p>{item.specifications && <p><strong>Specifications:</strong> {item.specifications}</p>}{item.instructions && <p>{item.instructions}</p>}<p>{item.availableSlots} available · {item.reservedSlots} reserved · {item.grantedSlots} granted</p><label>Gift slots <select value={selection[item._id] || 0} disabled={!data.wishlist.reservationsAllowed || !item.availableSlots} onChange={e => setSelection({ ...selection, [item._id]: e.target.value })}>{Array.from({ length: Math.min(item.availableSlots, 100) + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}</select></label></> : <p>Details coming soon.</p>}</div></article>)}</div>{!data.items.length && <p>Wishes will be added soon.</p>}<button className="brand-button" disabled={!chosen.length || !data.wishlist.reservationsAllowed} onClick={() => setStep('form')}>Grant selected wishes</button></>}
        {step === 'form' && <form onSubmit={request} className="shared-form"><p>Selected: {chosen.map(item => `${selection[item._id]} × ${item.name}`).join(', ')}</p>{[['fullName', 'Full name', 'text'], ['email', 'Email address', 'email'], ['phoneNumber', 'Philippine mobile number', 'tel'], ['program', 'Program', 'text'], ['yearLevel', 'Year level', 'text'], ['scheduledDropOffAt', 'Scheduled drop-off (Philippine time)', 'datetime-local']].map(([key, label, type]) => <label key={key}>{label}<input required type={type} step={key === 'scheduledDropOffAt' ? '1800' : undefined} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>)}<label>Gift name preference<select value={form.giftNamePreference} onChange={e => setForm({ ...form, giftNamePreference: e.target.value })}><option value="anonymous">Anonymous</option><option value="name">Include my name</option></select></label><p>Choose a weekday between 8:00 AM and 5:00 PM in 30-minute intervals.</p><button className="brand-button" disabled={busy}>Continue and verify email</button><button type="button" className="secondary-button" onClick={() => setStep('wishes')}>Back</button></form>}
        {step === 'verify' && <form className="shared-form" onSubmit={verify}><p>Enter the code sent to {verification.email}.</p><label>Verification code<input required inputMode="numeric" maxLength={6} value={otp} onChange={e => setOtp(e.target.value)} /></label><button className="brand-button" disabled={busy}>Confirm reservation</button><button type="button" className="secondary-button" onClick={() => setStep('form')}>Back</button></form>}
      </section>}
    </>}
  </main></PublicLayout>;
}
