"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Bell, BellRing, Check, ChevronRight, Clock3, Crown, Eye,
  History, Link2, ListChecks, LogOut, Mail, Menu, Pause, Pencil, Plus, Search,
  Settings, Smartphone, Sparkles, Target, Trash2, UserRound, WifiOff, X
} from "lucide-react";
import { FormEvent, ReactNode, useEffect, useMemo, useState } from "react";
import config from "@/config.json";
import coupons from "@/couponCodes.json";

type PageKind = "dashboard" | "product" | "watchlist" | "snipe" | "create" | "notifications" | "history" | "account" | "settings" | "premium";

const products = [
  { id: 1, title: "Linen Resort Shirt", store: "A Day's March", price: "1,399 kr", target: "1,250 kr", size: "M", stock: "In stock", checked: "8 min ago", image: "linear-gradient(145deg,#e9d9bd,#b9d7df)", active: true },
  { id: 2, title: "Suede Coast Runner", store: "Axel Arigato", price: "2,295 kr", target: "1,950 kr", size: "EU 42", stock: "Size unavailable", checked: "22 min ago", image: "linear-gradient(145deg,#c7e4e1,#f0d49a)", active: true },
  { id: 3, title: "Harbour Sunglasses", store: "CHIMI", price: "1,199 kr", target: "Any drop", size: "One Size", stock: "In stock", checked: "41 min ago", image: "linear-gradient(145deg,#d6e6f3,#d8c4aa)", active: false },
];

const notificationSeed = [
  { id: 1, title: "Passport reminder", description: "Pack passport before the airport transfer", date: "Jun 28", time: "07:30", repeat: "None", method: "Push", active: true },
  { id: 2, title: "Weekend market", description: "Check the vintage market release", date: "Every Sat", time: "10:00", repeat: "Weekly", method: "Push", active: true },
  { id: 3, title: "Call the tailor", description: "Final fitting appointment", date: "Jul 2", time: "15:45", repeat: "None", method: "Push", active: false },
];

function ServiceWorker() {
  useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/service-worker.js").catch(() => undefined); }, []);
  return null;
}

function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  useEffect(() => { const timer = window.setTimeout(onClose, 2800); return () => window.clearTimeout(timer); }, [onClose]);
  return <div className="toast"><span className="toast-check"><Check size={16} /></span>{message}</div>;
}

function BrandHeader({ simple = false }: { simple?: boolean }) {
  return <header className="topbar">
    <Link href="/dashboard" className="brand"><span className="brand-mark">W</span><span>The Watcher</span></Link>
    {simple ? null : <Link href="/premium" className="premium-pill"><Crown size={17} /><span>Premium</span></Link>}
  </header>;
}

const navItems = [
  { href: "/product-info", label: "Product", icon: Link2 },
  { href: "/watchlist", label: "Watchlist", icon: Eye },
  { href: "#notify", label: "Notify", icon: Bell },
  { href: "/snipe", label: "Snipe", icon: Target },
  { href: "/account", label: "Account", icon: UserRound },
];

function BottomNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return <>
    {open ? <button className="nav-scrim" aria-label="Close notification menu" onClick={() => setOpen(false)} /> : null}
    <nav className={`bottom-nav ${open ? "is-open" : ""}`} aria-label="Main navigation">
      {open ? <div className="notify-popout">
        <Link href="/notifications/list" className="pop-action pop-left"><ListChecks /><span>List</span></Link>
        <Link href="/notifications/create" className="pop-action pop-top"><Plus /><span>Create</span></Link>
        <Link href="/notifications/history" className="pop-action pop-right"><History /><span>History</span></Link>
      </div> : null}
      {navItems.map((item, index) => {
        const Icon = item.icon;
        const active = pathname === item.href || (item.href === "/product-info" && pathname === "/dashboard") || (index === 2 && pathname.startsWith("/notifications"));
        if (index === 2) return <button key={item.label} className={`nav-item nav-center ${active ? "active" : ""}`} onClick={() => setOpen((value) => !value)} aria-expanded={open}><span className="center-disc"><Icon /></span><span>{item.label}</span></button>;
        return <Link key={item.label} href={item.href} className={`nav-item ${active ? "active" : ""}`}><Icon /><span>{item.label}</span></Link>;
      })}
    </nav>
  </>;
}

function Shell({ children, back, nav = true }: { children: ReactNode; back?: string; nav?: boolean }) {
  return <div className="app-bg"><ServiceWorker /><div className="app-shell">
    {back ? <header className="detail-top"><Link href={back} className="icon-button" aria-label="Go back"><ArrowLeft /></Link><Link href="/dashboard" className="mini-brand">The Watcher</Link></header> : <BrandHeader />}
    <main className={nav ? "page-content with-nav" : "page-content"}>{children}</main>
    {nav ? <BottomNav /> : null}
  </div></div>;
}

function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="page-heading"><h1>{title}</h1>{children ? <p>{children}</p> : null}</div>;
}

function Empty({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return <div className="empty"><span>{icon}</span><h3>{title}</h3><p>{body}</p></div>;
}

function ProductInfo() {
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(false);
  const [error, setError] = useState(false);
  const [toast, setToast] = useState("");
  function submit(event: FormEvent) { event.preventDefault(); setError(false); if (!link.startsWith("http")) { setError(true); return; } setLoading(true); window.setTimeout(() => { setLoading(false); setResult(true); }, 850); }
  return <Shell><PageTitle title="Product Info">Paste a product link to start tracking price, stock and sizes.</PageTitle>
    <form className="glass link-form" onSubmit={submit}>
      <label className="input-row"><Link2 size={20} /><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://store.com/product" aria-label="Product link" /></label>
      <button className="primary" disabled={loading}>{loading ? <span className="spinner" /> : <>Get Product Info <ArrowRight size={20} /></>}</button>
    </form>
    {error ? <div className="inline-error"><WifiOff size={18} />Could not read this product. Try another link or add it manually.</div> : null}
    <section className="section"><div className="section-head"><h2>{result ? "Product found" : "Recently watched"}</h2><Link href="/watchlist">View all</Link></div>
      {loading ? <div className="product-card skeleton-card" /> : <article className="product-card glass"><div className="product-art"><span>AD</span></div><div className="product-copy"><small>A Day&apos;s March</small><h3>Linen Resort Shirt</h3><strong>1,399 kr</strong><span className="status good"><i />In stock</span><div className="size-row"><span>S</span><span className="selected">M</span><span>L</span><span>XL</span></div></div></article>}
      {result ? <div className="button-pair"><button className="secondary" onClick={() => setToast("Added to your watchlist")}>Add to Watchlist</button><Link className="primary" href="/snipe">Create Snipe</Link></div> : null}
    </section>{toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}</Shell>;
}

function Dashboard() {
  return <Shell><div className="hero-copy"><span className="weather-dot" /><p>Good morning, Alex</p><h1>What are you<br />watching today?</h1></div>
    <Link href="/product-info" className="quick-search glass"><Search /><div><strong>Find a product</strong><span>Paste any product link</span></div><ChevronRight /></Link>
    <div className="dashboard-grid"><Link href="/watchlist" className="stat glass"><Eye /><strong>3</strong><span>Products watched</span></Link><Link href="/notifications/list" className="stat glass"><BellRing /><strong>2</strong><span>Active reminders</span></Link></div>
    <section className="section"><div className="section-head"><h2>On your radar</h2><Link href="/watchlist">See all</Link></div><article className="radar-row glass"><div className="mini-art" /><div><small>Price watch</small><strong>Coast Runner</strong><span>2,295 kr · Target 1,950 kr</span></div><span className="status warm">Active</span></article></section>
  </Shell>;
}

function Watchlist() {
  const [items, setItems] = useState(products);
  const [toast, setToast] = useState("");
  const [page, setPage] = useState(1);
  return <Shell><PageTitle title="Watchlist">Your products, quietly monitored.</PageTitle><div className="usage-line"><span><strong>{items.length}</strong> of {config.freeWatchlistLimit} free slots used</span><Link href="/premium">Upgrade</Link></div>
    <div className="watch-list">{items.length ? items.map((item) => <article className="watch-card glass" key={item.id}><div className="watch-art" style={{ background: item.image }}><Eye /></div><div className="watch-main"><small>{item.store}</small><h3>{item.title}</h3><div className="watch-price"><strong>{item.price}</strong><span>Target {item.target}</span></div><div className="watch-meta"><span className={item.stock === "In stock" ? "good-text" : "warm-text"}>{item.stock}</span><span>{item.size}</span><span>{item.checked}</span></div><div className="alert-note">{item.active ? "Price + stock alerts active" : "Tracking paused"}</div></div><div className="card-actions"><button onClick={() => { setItems((old) => old.map((x) => x.id === item.id ? { ...x, active: !x.active } : x)); setToast(item.active ? "Tracking paused" : "Tracking resumed"); }} aria-label={item.active ? "Pause" : "Resume"}>{item.active ? <Pause /> : <BellRing />}</button><button aria-label="Edit"><Pencil /></button><button onClick={() => setItems((old) => old.filter((x) => x.id !== item.id))} aria-label="Remove"><Trash2 /></button></div></article>) : <Empty icon={<Eye />} title="No products watched yet" body="Add your first snipe." />}</div>
    <div className="pagination">{[1,2,3,4,5].map((n) => <button className={page === n ? "active" : ""} onClick={() => setPage(n)} key={n}>{n}</button>)}</div>
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}</Shell>;
}

function Snipe() {
  const sizes = ["XXS","XS","S","M","L","XL","XXL","EU 42","One Size"];
  const [sizeIndex, setSizeIndex] = useState(3); const [stock, setStock] = useState(true); const [anyDrop, setAnyDrop] = useState(false); const [toast, setToast] = useState("");
  return <Shell><PageTitle title="Snipe Product Via Link">Choose only the alerts that matter to you.</PageTitle>
    <div className="form-stack"><label className="field"><span>Product link</span><div className="input-row glass"><Link2 /><input placeholder="Insert link here" /></div></label>
      <section className="form-section glass"><div className="form-section-head"><div><h3>Wanted size</h3><p>Optional</p></div><span className="choice-value">{sizes[sizeIndex]}</span></div><div className="size-picker" aria-label="Size picker"><button onClick={() => setSizeIndex(Math.max(0,sizeIndex-1))}>{sizes[Math.max(0,sizeIndex-1)]}</button><button className="chosen">{sizes[sizeIndex]}</button><button onClick={() => setSizeIndex(Math.min(sizes.length-1,sizeIndex+1))}>{sizes[Math.min(sizes.length-1,sizeIndex+1)]}</button></div></section>
      <section className="form-section glass"><Toggle title="Notify me when product is back in stock" value={stock} onChange={setStock} /><div className="divider" /><Toggle title="Notify me on any price drop" value={anyDrop} onChange={setAnyDrop} /><label className={`field compact ${anyDrop ? "disabled" : ""}`}><span>Target price</span><div className="input-row"><input type="number" placeholder="1,500" disabled={anyDrop} /><b>SEK</b></div></label></section>
      <button className="primary big" onClick={() => setToast("Successfully added to watchlist")}>Add to Watchlist <Target /></button></div>{toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}</Shell>;
}

function Toggle({ title, value, onChange }: { title: string; value: boolean; onChange: (v: boolean) => void }) { return <button className="toggle-row" onClick={() => onChange(!value)}><span>{title}</span><i className={value ? "toggle on" : "toggle"}><b /></i></button>; }

function NotificationCreate() {
  const router = useRouter(); const [method, setMethod] = useState("Push"); const [toast, setToast] = useState("");
  return <Shell><PageTitle title="Create Notification">A personal reminder, delivered right on time.</PageTitle><form className="form-stack" onSubmit={(e) => { e.preventDefault(); setToast("Notification scheduled"); window.setTimeout(() => router.push("/notifications/list"), 1000); }}>
    <label className="field"><span>Title</span><input className="glass" required placeholder="Reminder title" /></label><label className="field"><span>Description</span><textarea className="glass" placeholder="What would you like to remember?" /></label><div className="split"><label className="field"><span>Date</span><input className="glass" type="date" required /></label><label className="field"><span>Time</span><input className="glass" type="time" required /></label></div><label className="field"><span>Repeat</span><select className="glass"><option>None</option><option>Daily</option><option>Weekly</option><option>Monthly</option></select></label>
    <div className="field"><span>Delivery method</span><div className="method-grid">{[{name:"Push",icon:Smartphone,locked:false},{name:"Email",icon:Mail,locked:true},{name:"SMS",icon:Bell,locked:true}].map((m) => { const Icon=m.icon; return <button type="button" key={m.name} className={`method glass ${method===m.name ? "selected" : ""}`} onClick={() => !m.locked && setMethod(m.name)}><Icon /><span>{m.name}</span>{m.locked ? <small><Crown />Premium</small> : <Check />}</button>})}</div></div><button className="primary big">Schedule Notification <BellRing /></button></form>{toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}</Shell>;
}

function NotificationList() {
  const [items,setItems]=useState(notificationSeed); return <Shell><PageTitle title="Notifications">Your personal reminders and alarms.</PageTitle><div className="notification-list">{items.map((item)=><article className={`notification-card glass ${item.active?"":"inactive"}`} key={item.id}><div className="notification-icon"><Bell /></div><div className="notification-copy"><small>{item.date} · {item.time}</small><h3>{item.title}</h3><p>{item.description}</p><div><span>{item.repeat}</span><span>{item.method}</span></div></div><div className="card-actions"><button onClick={()=>setItems((old)=>old.map((x)=>x.id===item.id?{...x,active:!x.active}:x))}>{item.active?<Pause/>:<BellRing/>}</button><button><Pencil/></button><button onClick={()=>setItems((old)=>old.filter((x)=>x.id!==item.id))}><Trash2/></button></div></article>)}</div><Link className="floating-create" href="/notifications/create"><Plus />New notification</Link></Shell>;
}

function NotificationHistory() {
  const history = [{title:"Linen Resort Shirt dropped to 1,399 kr",type:"Price drop",date:"Today, 08:42",status:"sent"},{title:"Passport reminder",type:"Personal reminder",date:"Yesterday, 07:30",status:"completed"},{title:"Size M is back in stock",type:"Size alert",date:"Jun 19, 14:12",status:"sent"},{title:"Coast Runner is available again",type:"Stock alert",date:"Jun 18, 09:05",status:"failed"}];
  return <Shell><PageTitle title="History">Every alert, all in one calm timeline.</PageTitle><div className="timeline">{history.map((item,i)=><article key={i}><span className={`timeline-dot ${item.status}`} /><div className="glass"><small>{item.date}</small><h3>{item.title}</h3><footer><span>{item.type}</span><b className={item.status}>{item.status}</b></footer></div></article>)}</div></Shell>;
}

function Account() {
  return <Shell><PageTitle title="Account">Your plan, profile and preferences.</PageTitle><section className="profile-card glass"><div className="avatar">AL</div><div><h3>Alex Lind</h3><p>alex@example.com</p><span className="plan-badge">Free plan</span></div><Link href="/account/settings"><Settings /></Link></section><section className="usage-card glass"><div className="section-head"><h2>Usage this month</h2><Link href="/premium">Upgrade</Link></div><Usage title="Watchlist" used={3} limit={config.freeWatchlistLimit} /><Usage title="Notifications" used={2} limit={config.freeNotificationLimit} /></section><div className="account-links"><Link className="glass" href="/account/settings"><Settings />Settings<ChevronRight /></Link><Link className="glass" href="/premium"><Crown />Premium membership<ChevronRight /></Link><Link className="glass danger" href="/login"><LogOut />Log out<ChevronRight /></Link></div></Shell>;
}
function Usage({title,used,limit}:{title:string;used:number;limit:number}){return <div className="usage"><div><span>{title}</span><b>{used} / {limit}</b></div><i><b style={{width:`${used/limit*100}%`}} /></i></div>}

function SettingsPage() {
  const [enabled,setEnabled]=useState(false); const [toast,setToast]=useState("");
  async function enable(){ if(!("Notification" in window)){setToast("Notifications are not supported here");return;} const permission=await Notification.requestPermission(); setEnabled(permission==="granted"); setToast(permission==="granted"?"Push notifications enabled":"Notification permission was not granted"); }
  return <Shell back="/account" nav={false}><PageTitle title="Settings">Choose how The Watcher reaches you.</PageTitle><section className="settings-group glass"><div><span>Push notifications</span><p>Price, stock, size and reminder alerts</p></div><button className={enabled?"toggle on":"toggle"} onClick={enable}><b /></button></section><section className="settings-group glass"><div><span>Install The Watcher</span><p>Add this app to your Home Screen for a native experience.</p></div><button className="small-action" onClick={()=>setToast("Open your browser menu and choose Add to Home Screen")}>Install</button></section><section className="settings-list glass"><button><span>Username</span><b>Alex Lind</b><ChevronRight /></button><button><span>Email</span><b>alex@example.com</b><ChevronRight /></button><button><span>Support</span><b>{config.supportEmail}</b><ChevronRight /></button></section>{toast?<Toast message={toast} onClose={()=>setToast("")}/>:null}</Shell>;
}

function Premium() {
  const [code,setCode]=useState(""); const [discount,setDiscount]=useState(0); const [message,setMessage]=useState("");
  const price=useMemo(()=>Math.round(config.premiumPrice*(1-discount/100)),[discount]);
  function apply(){const coupon=coupons.find((c)=>c.code===code.trim().toUpperCase()); const valid=coupon&&coupon.active&&new Date(coupon.expiresAt)>=new Date()&&coupon.uses<coupon.maxUses; if(valid){setDiscount(coupon.discountPercent);setMessage(`${coupon.discountPercent}% summer saving applied`)}else{setDiscount(0);setMessage("This coupon is invalid or has expired")}}
  return <Shell back="/account" nav={false}><div className="premium-hero"><span><Crown /></span><h1>Watch less.<br/>Know sooner.</h1><p>Faster checks, more alerts and every premium delivery channel.</p><div className="price"><strong>{price}</strong><span>SEK<br/>per month</span>{discount?<del>{config.premiumPrice} SEK</del>:null}</div></div><section className="plan-comparison"><div className="plan glass"><h3>Free</h3><PlanItem>Up to {config.freeWatchlistLimit} products</PlanItem><PlanItem>{config.freeNotificationLimit} notifications</PlanItem><PlanItem>Push only</PlanItem><PlanItem>{config.freeCheckIntervalMinutes} minute checks</PlanItem></div><div className="plan glass featured"><span className="best">Premium</span><h3>Everything unlocked</h3><PlanItem>Up to {config.premiumWatchlistLimit} products</PlanItem><PlanItem>Push, email and SMS</PlanItem><PlanItem>{config.premiumCheckIntervalMinutes} minute checks</PlanItem><PlanItem>No ads</PlanItem></div></section><div className="coupon glass"><label><span>Coupon code</span><div><input value={code} onChange={(e)=>setCode(e.target.value)} placeholder="SUMMER25"/><button onClick={apply}>Apply</button></div></label>{message?<p className={discount?"success-text":"error-text"}>{message}</p>:null}</div><button className="primary big" onClick={()=>setMessage("Checkout is ready for a payment provider")}>Start Premium <Sparkles /></button></Shell>;
}
function PlanItem({children}:{children:ReactNode}){return <p><Check />{children}</p>}

export function AppPage({ page }: { page: PageKind }) {
  if(page==="dashboard")return <Dashboard/>; if(page==="product")return <ProductInfo/>; if(page==="watchlist")return <Watchlist/>; if(page==="snipe")return <Snipe/>; if(page==="create")return <NotificationCreate/>; if(page==="notifications")return <NotificationList/>; if(page==="history")return <NotificationHistory/>; if(page==="account")return <Account/>; if(page==="settings")return <SettingsPage/>; return <Premium/>;
}

export function AuthPage({ mode }: { mode: "login" | "signup" | "forgot" }) {
  const router=useRouter(); const [submitted,setSubmitted]=useState(false); const title=mode==="login"?"Welcome back":mode==="signup"?"Create your account":"Reset your password"; const body=mode==="login"?"Your watchlist has been waiting.":mode==="signup"?"Start watching the things worth waiting for.":"We’ll send you a secure reset link.";
  return <div className="auth-page"><div className="auth-glow"/><div className="auth-wrap"><BrandHeader simple/><section className="auth-card glass"><div className="auth-heading"><h1>{title}</h1><p>{body}</p></div>{submitted?<div className="auth-success"><Check/><h2>Check your inbox</h2><p>Your secure link is on its way.</p></div>:<form onSubmit={(e)=>{e.preventDefault();if(mode==="forgot")setSubmitted(true);else router.push("/dashboard")}}><label className="field"><span>Email</span><input type="email" required placeholder="you@example.com"/></label>{mode!=="forgot"?<label className="field"><span>Password</span><input type="password" required placeholder="At least 8 characters"/></label>:null}{mode==="signup"?<label className="field"><span>Confirm password</span><input type="password" required placeholder="Repeat your password"/></label>:null}{mode==="login"?<Link className="forgot" href="/forgot-password">Forgot password?</Link>:null}<button className="primary big">{mode==="login"?"Log in":mode==="signup"?"Create account":"Send reset link"}<ArrowRight/></button></form>}<div className="auth-switch">{mode==="login"?<>New here? <Link href="/signup">Create an account</Link></>:mode==="signup"?<>Already watching? <Link href="/login">Log in</Link></>:<Link href="/login">Back to login</Link>}</div></section><p className="auth-foot">By continuing, you agree to The Watcher&apos;s Terms and Privacy Policy.</p></div></div>;
}
