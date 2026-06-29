"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeft, ArrowRight, Bell, BellRing, Check, ChevronRight, Clock3, Crown, Eye,
  History, Link2, ListChecks, LogOut, Mail, Menu, Pause, Pencil, Plus, Search,
  Settings, Smartphone, Sparkles, Target, Trash2, UserRound, WifiOff, X, AlertCircle, Loader,
  Trash, Play, HelpCircle, MoreHorizontal, Send, ShieldCheck, Inbox
} from "lucide-react";
import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/lib/auth-context";
import type { ProductInfoResult } from "@/lib/product-fetcher";
import config from "@/config.json";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: {
              theme: "outline" | "filled_blue" | "filled_black";
              size: "large" | "medium" | "small";
              type: "standard" | "icon";
              width?: string;
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
            }
          ) => void;
        };
      };
    };
  }
}

type PageKind = "dashboard" | "product" | "watchlist" | "snipe" | "create" | "notifications" | "history" | "account" | "settings" | "premium" | "help" | "dev";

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

function authHeaders(token: string | null): HeadersInit {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function BottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const items = user?.role === "dev"
    ? [...navItems, { href: "/dev", label: "Dev", icon: ShieldCheck }]
    : navItems;
  return <>
    {open ? <button className="nav-scrim" aria-label="Close notification menu" onClick={() => setOpen(false)} /> : null}
    <nav className={`bottom-nav ${open ? "is-open" : ""}`} style={{ gridTemplateColumns: `repeat(${items.length},1fr)` }} aria-label="Main navigation">
      {open ? <div className="notify-popout">
        <Link href="/notifications/list" className="pop-action pop-left"><ListChecks /><span>List</span></Link>
        <Link href="/notifications/create" className="pop-action pop-top"><Plus /><span>Create</span></Link>
        <Link href="/notifications/history" className="pop-action pop-right"><History /><span>History</span></Link>
      </div> : null}
      {items.map((item, index) => {
        const Icon = item.icon;
        const active = pathname === item.href || (item.href === "/product-info" && pathname === "/dashboard") || (index === 2 && pathname.startsWith("/notifications"));
        if (index === 2) return <button key={item.label} className={`nav-item nav-center ${active ? "active" : ""}`} onClick={() => setOpen((value) => !value)} aria-expanded={open}><span className="center-disc"><Icon /></span><span>{item.label}</span></button>;
        return <Link key={item.label} href={item.href} className={`nav-item ${active ? "active" : ""}`}><Icon /><span>{item.label}</span></Link>;
      })}
    </nav>
  </>;
}

function Shell({ children, back, nav = true }: { children: ReactNode; back?: string; nav?: boolean }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <div className="app-bg"><div className="app-shell"><main className="page-content"><div style={{ padding: "2rem", textAlign: "center" }}><Loader className="animate-spin" size={32} style={{ margin: "0 auto", color: "#4DA3FF" }} /></div></main></div></div>;
  }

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
  const { token } = useAuth();
  const [link, setLink] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ProductInfoResult | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setResult(null);
    if (!link.startsWith("http")) {
      setError("Enter a valid HTTP or HTTPS product link.");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/check-products", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify({ link }),
      });

      if (response.ok) {
        const data = await response.json();
        setResult(data);
      } else {
        const data = await response.json().catch(() => null);
        setError(data?.error || "Could not read this product. Try another link or add it manually.");
      }
    } catch {
      setError("Could not reach the product service. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function addToWatchlist() {
    if (!result) return;
    try {
      const response = await fetch("/api/watchlist", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify({
          productLink: result.url || link,
          productTitle: result.title || "",
          productStore: result.store || "",
          productPrice: result.price || "",
          targetPrice: "",
          targetSize: "",
          productStock: result.stock || "Unknown",
          productSizes: result.sizes || [],
        }),
      });

      if (response.ok) {
        setToast("Added to your watchlist");
        setLink("");
        setResult(null);
      } else {
        const data = await response.json().catch(() => null);
        setToast(data?.error || "Error adding to watchlist");
      }
    } catch (err) {
      setToast("Error adding to watchlist");
    }
  }

  return <Shell><PageTitle title="Product Info">Paste a product link to start tracking price, stock and sizes.</PageTitle>
    <form className="glass link-form" onSubmit={submit}>
      <label className="input-row"><Link2 size={20} /><input value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://store.com/product" aria-label="Product link" /></label>
      <button className="primary" disabled={loading}>{loading ? <span className="spinner" /> : <>Get Product Info <ArrowRight size={20} /></>}</button>
    </form>
    {error ? <div className="inline-error"><WifiOff size={18} />{error}</div> : null}
    <section className="section">
      <div className="section-head"><h2>{result ? "Product found" : "Recently watched"}</h2><Link href="/watchlist">View all</Link></div>
      {loading ? (
        <div className="product-card skeleton-card" />
      ) : result ? (
        <article className="product-card glass">
          <div className={`product-art ${result.image ? "has-image" : ""}`}>
            {result.image ? (
              <img src={result.image} alt={result.title} loading="lazy" referrerPolicy="no-referrer" />
            ) : (
              <span>{result.brand?.slice(0, 2).toUpperCase() || "TW"}</span>
            )}
          </div>
          <div className="product-copy">
            <small>{result.store || "Store"}</small>
            <h3>{result.title || "Product"}</h3>
            {result.description ? <p>{result.description}</p> : null}
            <strong>{result.price || "Price unavailable"}</strong>
            <span className={`status ${result.stock === "In stock" ? "good" : "warm"}`}><i />{result.stock || "Unknown"}</span>
            {result.sizes && result.sizes.length > 0 ? (
              <div className="size-row">
                {result.sizes.slice(0, 4).map((size: string, i: number) => (
                  <span key={i} className={i === 1 ? "selected" : ""}>{size}</span>
                ))}
              </div>
            ) : null}
          </div>
        </article>
      ) : null}
      {result ? (
        <div className="button-pair">
          <button className="secondary" onClick={addToWatchlist}>Add to Watchlist</button>
          <Link className="primary" href="/snipe">Create Snipe</Link>
        </div>
      ) : null}
    </section>
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

function Dashboard() {
  const { user } = useAuth();
  return <Shell>
    <div className="hero-copy">
      <span className="weather-dot" />
      <p>Good morning, {user?.name || "Guest"}</p>
      <h1>What are you<br />watching today?</h1>
    </div>
    <Link href="/product-info" className="quick-search glass">
      <Search /><div><strong>Find a product</strong><span>Paste any product link</span></div><ChevronRight />
    </Link>
    <div className="dashboard-grid">
      <Link href="/watchlist" className="stat glass">
        <Eye /><strong>{user?.watchlistUsed || 0}</strong><span>Products watched</span>
      </Link>
      <Link href="/notifications/list" className="stat glass">
        <BellRing /><strong>{user?.notificationsUsed || 0}</strong><span>Active reminders</span>
      </Link>
    </div>
    <section className="section">
      <div className="section-head"><h2>On your radar</h2><Link href="/watchlist">See all</Link></div>
      {user && user.watchlistUsed > 0 ? (
        <article className="radar-row glass">
          <div className="mini-art" />
          <div>
            <small>Price watch</small>
            <strong>Your watchlist is active</strong>
            <span>{user.watchlistUsed} product(s) being tracked</span>
          </div>
          <span className="status warm">Active</span>
        </article>
      ) : (
        <Empty icon={<Eye />} title="Start tracking" body="Add your first product to get started" />
      )}
    </section>
  </Shell>;
}

function Watchlist() {
  const { user, token } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");
  const [page, setPage] = useState(1);
  const itemsPerPage = 5;

  useEffect(() => {
    fetchItems();
  }, [token]);

  async function fetchItems() {
    try {
      const response = await fetch("/api/watchlist", {
        credentials: "same-origin",
        headers: authHeaders(token),
      });
      if (response.ok) {
        const { items } = await response.json();
        setItems(items || []);
      }
    } catch (err) {
      console.error("Error fetching watchlist:", err);
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(itemId: string, active: boolean) {
    try {
      const response = await fetch(`/api/watchlist/${itemId}`, {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify({ status: active ? "paused" : "active" }),
      });
      if (response.ok) {
        setItems((old) =>
          old.map((x) =>
            x.id === itemId ? { ...x, status: active ? "paused" : "active" } : x
          )
        );
        setToast(active ? "Tracking paused" : "Tracking resumed");
      }
    } catch (err) {
      console.error("Error updating watchlist:", err);
    }
  }

  async function deleteItem(itemId: string) {
    try {
      const response = await fetch(`/api/watchlist/${itemId}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: authHeaders(token),
      });
      if (response.ok) {
        setItems((old) => old.filter((x) => x.id !== itemId));
        setToast("Product removed");
      }
    } catch (err) {
      console.error("Error deleting item:", err);
    }
  }

  const paginatedItems = items.slice((page - 1) * itemsPerPage, page * itemsPerPage);
  const maxPages = Math.ceil(items.length / itemsPerPage);

  return <Shell>
    <PageTitle title="Watchlist">Your products, quietly monitored.</PageTitle>
    <div className="usage-line">
      <span><strong>{items.length}</strong> of {user?.watchlistLimit || config.freeWatchlistLimit} slots used</span>
      <Link href="/premium">Upgrade</Link>
    </div>
    <div className="watch-list">
      {loading ? (
        <div className="product-card skeleton-card" />
      ) : paginatedItems.length > 0 ? (
        paginatedItems.map((item) => (
          <article className="watch-card glass" key={item.id}>
            <div className="watch-art" style={{ background: `linear-gradient(145deg,#e9d9bd,#b9d7df)` }}><Eye /></div>
            <div className="watch-main">
              <small>{item.productStore || "Store"}</small>
              <h3>{item.productTitle || "Product"}</h3>
              <div className="watch-price">
                <strong>{item.productPrice || "Checking soon"}</strong>
                <span>Target {item.targetPrice || "Any price"}</span>
              </div>
              <div className="watch-meta">
                <span className={item.productStock === "In stock" ? "good-text" : "warm-text"}>{item.productStock || "Unknown"}</span>
                <span>{item.targetSize || "All sizes"}</span>
                <span>Just added</span>
              </div>
              <div className="alert-note">
                {item.status === "active" ? "Price + stock alerts active" : "Tracking paused"}
              </div>
            </div>
            <div className="card-actions">
              <button onClick={() => toggleActive(item.id, item.status === "active")} aria-label={item.status === "active" ? "Pause" : "Resume"}>
                {item.status === "active" ? <Pause /> : <Play />}
              </button>
              <button aria-label="Edit"><Pencil /></button>
              <button onClick={() => deleteItem(item.id)} aria-label="Remove"><Trash2 /></button>
            </div>
          </article>
        ))
      ) : (
        <Empty icon={<Eye />} title="No products watched yet" body="Add your first snipe." />
      )}
    </div>
    {maxPages > 1 && (
      <div className="pagination">
        {Array.from({ length: maxPages }, (_, i) => i + 1).map((n) => (
          <button
            className={page === n ? "active" : ""}
            onClick={() => setPage(n)}
            key={n}
          >
            {n}
          </button>
        ))}
      </div>
    )}
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

function Snipe() {
  const { user, token } = useAuth();
  const sizes = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "EU 42", "One Size"];
  const [sizeIndex, setSizeIndex] = useState(3);
  const [stock, setStock] = useState(true);
  const [priceDrop, setPriceDrop] = useState(true);
  const [priceDirection, setPriceDirection] = useState<"below" | "above">("below");
  const [targetPrice, setTargetPrice] = useState("");
  const [productLink, setProductLink] = useState("");
  const [deliveryMethods, setDeliveryMethods] = useState({ push: true, email: false, sms: false });
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(false);

  const selectedDeliveryMethods = Object.entries(deliveryMethods)
    .filter(([, selected]) => selected)
    .map(([method]) => method)
    .join(",");

  function toggleDeliveryMethod(method: keyof typeof deliveryMethods) {
    setDeliveryMethods((current) => {
      const next = { ...current, [method]: !current[method] };
      return Object.values(next).some(Boolean) ? next : current;
    });
  }

  async function handleSubmit() {
    if (!productLink) {
      setToast("Please enter a product link");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/snipe", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify({
          productLink,
          targetSize: sizes[sizeIndex],
          targetPrice: targetPrice ? Number(targetPrice) : null,
          notifyOnPriceDrop: priceDrop,
          notifyOnStock: stock,
          priceDirection,
          notificationMethods: selectedDeliveryMethods,
        }),
      });

      if (response.ok) {
        setToast("Snipe added to your watchlist");
        setProductLink("");
        setTargetPrice("");
      } else {
        const data = await response.json().catch(() => null);
        setToast(data?.error || "Error adding snipe");
      }
    } catch (err) {
      setToast("Error adding snipe");
    } finally {
      setLoading(false);
    }
  }

  return <Shell>
    <PageTitle title="Snipe Product Via Link">Choose only the alerts that matter to you.</PageTitle>
    <div className="form-stack">
      <label className="field">
        <span>Product link</span>
        <div className="input-row glass">
          <Link2 />
          <input
            value={productLink}
            onChange={(e) => setProductLink(e.target.value)}
            placeholder="Insert link here"
          />
        </div>
      </label>

      <section className="form-section glass">
        <div className="form-section-head">
          <div>
            <h3>Wanted size</h3>
            <p>Optional</p>
          </div>
          <span className="choice-value">{sizes[sizeIndex]}</span>
        </div>
        <div className="size-picker" aria-label="Size picker">
          <div style={{ overflowX: "auto", display: "flex", gap: "0.5rem", paddingBottom: "0.5rem" }}>
            {sizes.map((size, i) => (
              <button
                type="button"
                key={i}
                onClick={() => setSizeIndex(i)}
                className={sizeIndex === i ? "chosen" : ""}
                style={{
                  padding: "0.5rem 1rem",
                  borderRadius: "0.5rem",
                  border: sizeIndex === i ? "2px solid #4DA3FF" : "1px solid #ddd",
                  background: sizeIndex === i ? "#f0f8ff" : "#fff",
                  cursor: "pointer",
                  minWidth: "fit-content",
                  flex: "0 0 auto",
                }}
              >
                {size}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="form-section glass">
        <Toggle title="Notify me when product is back in stock" value={stock} onChange={setStock} />
        <div className="divider" />
        <Toggle title="Notify when price drops" value={priceDrop} onChange={setPriceDrop} />
        <p style={{ margin: "0.5rem 0 0", color: "var(--muted)", fontSize: "0.9rem" }}>
          Sends an alert whenever the store price becomes lower than the last checked price.
        </p>
        <div className="divider" />

        <div style={{ marginTop: "1rem" }}>
          <label><span style={{ fontWeight: 600 }}>Target price alert</span></label>
          <p style={{ margin: "0.35rem 0 0", color: "var(--muted)", fontSize: "0.9rem" }}>
            Lower means notify at or below your price. Higher means notify at or above your price.
          </p>
          <div style={{ display: "flex", gap: "1rem", marginTop: "0.5rem" }}>
            <button
              type="button"
              className={priceDirection === "below" ? "primary" : "secondary"}
              onClick={() => setPriceDirection("below")}
              style={{ flex: 1 }}
            >
              Lower
            </button>
            <button
              type="button"
              className={priceDirection === "above" ? "primary" : "secondary"}
              onClick={() => setPriceDirection("above")}
              style={{ flex: 1 }}
            >
              Higher
            </button>
          </div>
        </div>

        <label className="field compact">
          <span>Price</span>
          <div className="input-row">
            <input
              type="number"
              placeholder="1,500"
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
            />
            <b>SEK</b>
          </div>
        </label>
      </section>

      <section className="form-section glass">
        <div className="form-section-head">
          <div>
            <h3>Alert delivery</h3>
            <p>Choose where product alerts should be sent.</p>
          </div>
        </div>
        <Toggle title="Push notification" value={deliveryMethods.push} onChange={() => toggleDeliveryMethod("push")} />
        <div className="divider" />
        <Toggle title="Email" value={deliveryMethods.email} onChange={() => toggleDeliveryMethod("email")} />
        <div className="divider" />
        <Toggle title="SMS" value={deliveryMethods.sms} onChange={() => toggleDeliveryMethod("sms")} />
        {deliveryMethods.sms && !user?.phone ? (
          <p style={{ margin: "0.5rem 0 0", color: "var(--muted)", fontSize: "0.9rem" }}>
            Add a phone number in Account Settings before SMS alerts can be sent.
          </p>
        ) : null}
      </section>

      <button
        className="primary big"
        onClick={handleSubmit}
        disabled={loading}
      >
        {loading ? <span className="spinner" /> : <>Add to Watchlist <Target /></>}
      </button>
    </div>
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

function Toggle({ title, value, onChange }: { title: string; value: boolean; onChange: (v: boolean) => void }) { return <button type="button" className="toggle-row" onClick={() => onChange(!value)}><span>{title}</span><i className={value ? "toggle on" : "toggle"}><b /></i></button>; }

function NotificationCreate() {
  const router = useRouter();
  const { token } = useAuth();
  const [method, setMethod] = useState("Push");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [repeat, setRepeat] = useState("none");
  const [toast, setToast] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title,
          description,
          notifyDate: date,
          notifyTime: time,
          repeatPattern: repeat,
          method,
        }),
      });

      if (response.ok) {
        setToast("Notification scheduled");
        setTimeout(() => router.push("/notifications/list"), 1000);
      }
    } catch (err) {
      setToast("Error creating notification");
    } finally {
      setLoading(false);
    }
  }

  return <Shell>
    <PageTitle title="Create Notification">A personal reminder, delivered right on time.</PageTitle>
    <form className="form-stack" onSubmit={handleSubmit}>
      <label className="field">
        <span>Title</span>
        <input
          className="glass"
          required
          placeholder="Reminder title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Description</span>
        <textarea
          className="glass"
          placeholder="What would you like to remember?"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="split">
        <label className="field">
          <span>Date</span>
          <input className="glass" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="field">
          <span>Time</span>
          <input className="glass" type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>Repeat</span>
        <select className="glass" value={repeat} onChange={(e) => setRepeat(e.target.value)}>
          <option value="none">None</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </label>
      <div className="field">
        <span>Delivery method</span>
        <div className="method-grid">
          {[
            { name: "Push", icon: Smartphone, locked: false },
            { name: "Email", icon: Mail, locked: true },
            { name: "SMS", icon: Bell, locked: true },
          ].map((m) => {
            const Icon = m.icon;
            return (
              <button
                type="button"
                key={m.name}
                className={`method glass ${method === m.name ? "selected" : ""}`}
                onClick={() => !m.locked && setMethod(m.name)}
              >
                <Icon />
                <span>{m.name}</span>
                {m.locked ? <small><Crown />Premium</small> : <Check />}
              </button>
            );
          })}
        </div>
      </div>
      <button className="primary big" disabled={loading}>
        {loading ? <span className="spinner" /> : <>Schedule Notification <BellRing /></>}
      </button>
    </form>
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

function NotificationList() {
  const { token } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetchNotifications();
  }, [token]);

  async function fetchNotifications() {
    try {
      const response = await fetch("/api/notifications", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const { notifications } = await response.json();
        setItems(notifications || []);
      }
    } catch (err) {
      console.error("Error fetching notifications:", err);
    } finally {
      setLoading(false);
    }
  }

  async function toggleActive(itemId: string, active: boolean) {
    try {
      const response = await fetch(`/api/notifications/${itemId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ active: !active }),
      });
      if (response.ok) {
        setItems((old) =>
          old.map((x) =>
            x.id === itemId ? { ...x, active: !x.active } : x
          )
        );
        setToast(active ? "Notification paused" : "Notification resumed");
      }
    } catch (err) {
      console.error("Error updating notification:", err);
    }
  }

  async function deleteItem(itemId: string) {
    try {
      const response = await fetch(`/api/notifications/${itemId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        setItems((old) => old.filter((x) => x.id !== itemId));
        setToast("Notification removed");
      }
    } catch (err) {
      console.error("Error deleting notification:", err);
    }
  }

  return <Shell>
    <PageTitle title="Notifications">Your personal reminders and alarms.</PageTitle>
    <div className="notification-list">
      {loading ? (
        <div className="notification-card skeleton-card" />
      ) : items.length > 0 ? (
        items.map((item) => (
          <article className={`notification-card glass ${item.active ? "" : "inactive"}`} key={item.id}>
            <div className="notification-icon"><Bell /></div>
            <div className="notification-copy">
              <small>{item.notifyDate} · {item.notifyTime}</small>
              <h3>{item.title}</h3>
              <p>{item.description}</p>
              <div><span>{item.repeatPattern}</span><span>{item.method}</span></div>
            </div>
            <div className="card-actions">
              <button onClick={() => toggleActive(item.id, item.active)}>
                {item.active ? <Pause /> : <BellRing />}
              </button>
              <button><Pencil /></button>
              <button onClick={() => deleteItem(item.id)}><Trash2 /></button>
            </div>
          </article>
        ))
      ) : (
        <Empty icon={<Bell />} title="No notifications yet" body="Create your first notification." />
      )}
    </div>
    <Link className="floating-create" href="/notifications/create"><Plus />New notification</Link>
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

function NotificationHistory() {
  const { token } = useAuth();
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchHistory();
  }, [token]);

  async function fetchHistory() {
    try {
      const response = await fetch("/api/notifications/history", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (response.ok) {
        const { history } = await response.json();
        setHistory(history || []);
      }
    } catch (err) {
      console.error("Error fetching history:", err);
    } finally {
      setLoading(false);
    }
  }

  return <Shell>
    <PageTitle title="History">Every alert, all in one calm timeline.</PageTitle>
    <div className="timeline">
      {loading ? (
        <div style={{ padding: "2rem", textAlign: "center" }}><Loader size={32} style={{ color: "#4DA3FF" }} /></div>
      ) : history.length > 0 ? (
        history.map((item, i) => (
          <article key={i}>
            <span className={`timeline-dot ${item.status}`} />
            <div className="glass">
              <small>{item.sentAt}</small>
              <h3>{item.title}</h3>
              {item.body ? <p>{item.body}</p> : null}
              <footer><span>{item.type}</span><b className={item.status}>{item.status}</b></footer>
            </div>
          </article>
        ))
      ) : (
        <Empty icon={<History />} title="No history yet" body="Your notifications will appear here." />
      )}
    </div>
  </Shell>;
}

function Account() {
  const { user, logout } = useAuth();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  async function handleLogout() {
    await logout();
    window.location.href = "/login";
  }

  return <Shell>
    <PageTitle title="Account">Your plan, profile and preferences.</PageTitle>
    <section className="profile-card glass">
      <div className="avatar">{user?.name?.substring(0, 2).toUpperCase()}</div>
      <div>
        <h3>{user?.name}</h3>
        <p>{user?.email}</p>
        <span className="plan-badge">{user?.plan === "premium" ? "Premium plan" : "Free plan"}</span>
      </div>
      <Link href="/account/settings"><Settings /></Link>
    </section>
    <section className="usage-card glass">
      <div className="section-head">
        <h2>Usage this month</h2>
        <Link href="/premium">Upgrade</Link>
      </div>
      <Usage title="Watchlist" used={user?.watchlistUsed || 0} limit={user?.watchlistLimit || config.freeWatchlistLimit} />
      <Usage title="Notifications" used={user?.notificationsUsed || 0} limit={user?.notificationsLimit || config.freeNotificationLimit} />
    </section>
    <div className="account-links">
      <Link className="glass" href="/account/settings"><Settings />Settings<ChevronRight /></Link>
      <Link className="glass" href="/account/help-center"><HelpCircle />Help center<ChevronRight /></Link>
      {(user?.role === "dev" || user?.role === "admin") ? <Link className="glass" href="/dev"><ShieldCheck />Dev dashboard<ChevronRight /></Link> : null}
      <Link className="glass" href="/premium"><Crown />Premium membership<ChevronRight /></Link>
      <button
        className="glass danger"
        style={{ width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: "1rem", cursor: "pointer", border: "none", background: "rgba(255, 67, 54, 0.1)", color: "#ff4336", padding: "1rem", borderRadius: "0.5rem" }}
        onClick={() => setShowLogoutConfirm(true)}
      >
        <LogOut size={20} />Log out<ChevronRight style={{ marginLeft: "auto" }} />
      </button>
    </div>

    {showLogoutConfirm && (
      <div style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}>
        <div style={{
          backgroundColor: "#fff",
          borderRadius: "1rem",
          padding: "2rem",
          maxWidth: "400px",
          boxShadow: "0 10px 40px rgba(0, 0, 0, 0.2)",
        }}>
          <h3 style={{ marginTop: 0 }}>Are you sure you want to log out?</h3>
          <p style={{ color: "#666" }}>You'll need to log in again to access your account.</p>
          <div style={{ display: "flex", gap: "1rem", marginTop: "2rem" }}>
            <button
              onClick={() => setShowLogoutConfirm(false)}
              style={{
                flex: 1,
                padding: "0.75rem",
                border: "1px solid #ddd",
                borderRadius: "0.5rem",
                cursor: "pointer",
                backgroundColor: "#f5f5f5",
              }}
            >
              Cancel
            </button>
            <button
              onClick={handleLogout}
              style={{
                flex: 1,
                padding: "0.75rem",
                border: "none",
                borderRadius: "0.5rem",
                cursor: "pointer",
                backgroundColor: "#ff4336",
                color: "#fff",
              }}
            >
              Log out
            </button>
          </div>
        </div>
      </div>
    )}
  </Shell>;
}

function Usage({ title, used, limit }: { title: string; used: number; limit: number }) {
  return <div className="usage">
    <div><span>{title}</span><b>{used} / {limit}</b></div>
    <i><b style={{ width: `${(used / limit) * 100}%` }} /></i>
  </div>;
}

function urlBase64ToUint8Array(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  return Uint8Array.from([...rawData].map((char) => char.charCodeAt(0)));
}

function SettingsPage() {
  const { user, token, refreshUser, logout } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [toast, setToast] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [emailStep, setEmailStep] = useState<"request" | "verify">("request");
  const [passwordStep, setPasswordStep] = useState<"request" | "verify">("request");
  const [newEmail, setNewEmail] = useState(user?.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [passwordCode, setPasswordCode] = useState("");
  const [showTwoFactorForm, setShowTwoFactorForm] = useState(false);
  const [twoFactorAction, setTwoFactorAction] = useState<"enable" | "disable">("enable");
  const [twoFactorMethod, setTwoFactorMethod] = useState<"email" | "sms">("email");
  const [twoFactorPhone, setTwoFactorPhone] = useState(user?.phone || "");
  const [twoFactorPassword, setTwoFactorPassword] = useState("");
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorStep, setTwoFactorStep] = useState<"request" | "verify">("request");
  const [settingsLoading, setSettingsLoading] = useState(false);

  function openTwoFactorSettings() {
    const enabled2fa = Boolean(user?.twoFactorEnabled);
    setTwoFactorAction(enabled2fa ? "disable" : "enable");
    setTwoFactorMethod(user?.twoFactorMethod === "sms" ? "sms" : "email");
    setTwoFactorPhone(user?.phone || "");
    setTwoFactorPassword("");
    setTwoFactorCode("");
    setTwoFactorStep("request");
    setShowTwoFactorForm(true);
  }

  async function enable() {
    if (!("Notification" in window) || !("serviceWorker" in navigator) || !("PushManager" in window)) {
      setToast("Push notifications are not supported here");
      return;
    }
    const permission = await Notification.requestPermission();
    setEnabled(permission === "granted");
    if (permission !== "granted") {
      setToast("Notification permission was not granted");
      return;
    }

    try {
      const keyResponse = await fetch("/api/push/subscribe", {
        credentials: "same-origin",
        headers: authHeaders(token),
      });
      if (!keyResponse.ok) {
        const data = await keyResponse.json().catch(() => null);
        setToast(data?.error || "Push notifications are not configured");
        return;
      }

      const { publicKey } = await keyResponse.json();
      const registration = await navigator.serviceWorker.register("/service-worker.js");
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify(subscription),
      });

      if (response.ok) {
        setToast("Push notifications enabled");
      } else {
        const data = await response.json().catch(() => null);
        setToast(data?.error || "Could not save push subscription");
      }
    } catch {
      setToast("Could not enable push notifications");
    }
  }

  async function deleteAccount() {
    try {
      const response = await fetch("/api/user", {
        method: "DELETE",
        credentials: "same-origin",
        headers: authHeaders(token),
      });

      if (response.ok) {
        setToast("Account deleted");
        await logout();
        setTimeout(() => {
          window.location.replace("/login");
        }, 1000);
      } else {
        const data = await response.json().catch(() => null);
        setToast(data?.error || "Error deleting account");
      }
    } catch (err) {
      setToast("Error deleting account");
    }
  }

  async function requestSecurityCode(purpose: "email_change" | "password_change", email?: string) {
    const response = await fetch("/api/user/security-code", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({ purpose, email, currentPassword: purpose === "email_change" ? currentPassword : undefined }),
    });

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error || "Could not send verification code");
    }
    return data;
  }

  async function updateEmail(event: FormEvent) {
    event.preventDefault();
    setSettingsLoading(true);
    try {
      if (emailStep === "request") {
        await requestSecurityCode("email_change", newEmail);
        setEmailStep("verify");
        setToast("Verification code sent");
        return;
      }

      const response = await fetch("/api/user", {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify({ email: newEmail, verificationCode: emailCode }),
      });

      if (response.ok) {
        await refreshUser();
        setShowEmailForm(false);
        setEmailStep("request");
        setEmailCode("");
        setToast("Email updated");
      } else {
        const data = await response.json().catch(() => null);
        setToast(data?.error || "Could not update email");
      }
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not update email");
    } finally {
      setSettingsLoading(false);
    }
  }

  async function updatePassword(event: FormEvent) {
    event.preventDefault();
    setSettingsLoading(true);
    try {
      if (passwordStep === "request") {
        await requestSecurityCode("password_change");
        setPasswordStep("verify");
        setToast("Verification code sent");
        return;
      }

      const response = await fetch("/api/user", {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify({ newPassword, verificationCode: passwordCode }),
      });

      if (response.ok) {
        setNewPassword("");
        setPasswordCode("");
        setShowPasswordForm(false);
        setPasswordStep("request");
        setToast("Password updated");
      } else {
        const data = await response.json().catch(() => null);
        setToast(data?.error || "Could not update password");
      }
    } catch (error) {
      setToast(error instanceof Error ? error.message : "Could not update password");
    } finally {
      setSettingsLoading(false);
    }
  }

  async function updateTwoFactor(event: FormEvent) {
    event.preventDefault();
    setSettingsLoading(true);
    try {
      if (twoFactorStep === "request") {
        const response = await fetch("/api/user/two-factor", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders(token),
          },
          body: JSON.stringify({
            action: twoFactorAction,
            method: twoFactorMethod,
            phone: twoFactorPhone,
            currentPassword: twoFactorPassword,
          }),
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          setToast(data?.error || "Could not send verification code");
          return;
        }
        if (twoFactorAction === "disable" && data?.message?.includes("already")) {
          await refreshUser();
          setShowTwoFactorForm(false);
          setToast("Two-factor authentication is off");
          return;
        }
        if (twoFactorAction === "disable" && data?.twoFactorEnabled === false) {
          await refreshUser();
          setShowTwoFactorForm(false);
          setToast("Two-factor authentication disabled");
          return;
        }
        setTwoFactorStep("verify");
        setToast(`Verification code sent${data?.sentTo ? ` to ${data.sentTo}` : ""}`);
        return;
      }

      const response = await fetch("/api/user/two-factor", {
        method: "PUT",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders(token),
        },
        body: JSON.stringify({
          action: twoFactorAction,
          method: twoFactorMethod,
          phone: twoFactorPhone,
          code: twoFactorCode,
        }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setToast(data?.error || "Could not update two-factor authentication");
        return;
      }

      await refreshUser();
      setShowTwoFactorForm(false);
      setTwoFactorStep("request");
      setTwoFactorCode("");
      setToast(twoFactorAction === "enable" ? "Two-factor authentication enabled" : "Two-factor authentication disabled");
    } catch {
      setToast("Could not update two-factor authentication");
    } finally {
      setSettingsLoading(false);
    }
  }

  return <Shell back="/account" nav={false}>
    <PageTitle title="Settings">Manage your account and preferences.</PageTitle>

    <section style={{ padding: "2rem 1rem" }}>
      <h3 style={{ marginTop: 0 }}>Notifications</h3>
      <section className="settings-group glass">
        <div><span>Push notifications</span><p>Price, stock, size and reminder alerts</p></div>
        <button className={enabled ? "toggle on" : "toggle"} onClick={enable}><b /></button>
      </section>

      <h3 style={{ marginTop: "2rem" }}>App</h3>
      <section className="settings-group glass">
        <div><span>Install The Watcher</span><p>Add this app to your Home Screen for a native experience.</p></div>
        <button className="small-action" onClick={() => setToast("Open your browser menu and choose Add to Home Screen")}>Install</button>
      </section>

      <h3 style={{ marginTop: "2rem" }}>Privacy & Security</h3>
      <section className="settings-list glass">
        <button onClick={() => { setNewEmail(user?.email || ""); setCurrentPassword(""); setEmailCode(""); setEmailStep("request"); setShowEmailForm(true); }}><span>Change email</span><b>{user?.email}</b><ChevronRight /></button>
        <button onClick={() => { setNewPassword(""); setPasswordCode(""); setPasswordStep("request"); setShowPasswordForm(true); }}><span>Change password</span><b>••••••••</b><ChevronRight /></button>
      </section>

      <h3 style={{ marginTop: "2rem" }}>Two-factor authentication</h3>
      <section className="settings-group glass">
        <div>
          <span>{user?.twoFactorEnabled ? "Login codes enabled" : "Protect your login"}</span>
          <p>{user?.twoFactorEnabled ? `Codes are sent by ${user.twoFactorMethod === "sms" ? "SMS" : "email"}.` : "Use email or SMS codes when signing in."}</p>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", marginTop: "0.85rem" }}>
            <span className="method glass" style={{ padding: "0.65rem 0.8rem", minHeight: "auto", width: "auto" }}><Mail size={16} />Email</span>
            <span className="method glass" style={{ padding: "0.65rem 0.8rem", minHeight: "auto", width: "auto" }}><Smartphone size={16} />SMS</span>
          </div>
        </div>
        <button className="small-action" onClick={openTwoFactorSettings}>{user?.twoFactorEnabled ? "Manage" : "Enable"}</button>
      </section>

      <h3 style={{ marginTop: "2rem" }}>Data</h3>
      <section className="settings-list glass">
        <button><span>Export your data</span><b>Download</b><ChevronRight /></button>
        <button><span>Import data</span><b>Upload</b><ChevronRight /></button>
      </section>

      <h3 style={{ marginTop: "2rem" }}>Account</h3>
      <section className="settings-list glass">
        <button style={{ color: "#ff4336" }} onClick={() => setShowDeleteConfirm(true)}>
          <span>Delete account</span><ChevronRight />
        </button>
      </section>

      {showDeleteConfirm && (
        <div style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0, 0, 0, 0.5)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
        }}>
          <div style={{
            backgroundColor: "#fff",
            borderRadius: "1rem",
            padding: "2rem",
            maxWidth: "400px",
            boxShadow: "0 10px 40px rgba(0, 0, 0, 0.2)",
          }}>
            <h3 style={{ marginTop: 0, color: "#ff4336" }}>Delete your account?</h3>
            <p style={{ color: "#666" }}>This action cannot be undone. All your data will be permanently deleted.</p>
            <div style={{ display: "flex", gap: "1rem", marginTop: "2rem" }}>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                style={{
                  flex: 1,
                  padding: "0.75rem",
                  border: "1px solid #ddd",
                  borderRadius: "0.5rem",
                  cursor: "pointer",
                  backgroundColor: "#f5f5f5",
                }}
              >
                Cancel
              </button>
              <button
                onClick={deleteAccount}
                style={{
                  flex: 1,
                  padding: "0.75rem",
                  border: "none",
                  borderRadius: "0.5rem",
                  cursor: "pointer",
                  backgroundColor: "#ff4336",
                  color: "#fff",
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>

    {showEmailForm && (
      <div style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}>
        <form onSubmit={updateEmail} style={{
          backgroundColor: "#fff",
          borderRadius: "1rem",
          padding: "2rem",
          width: "min(92vw, 400px)",
          boxShadow: "0 10px 40px rgba(0, 0, 0, 0.2)",
        }}>
          <h3 style={{ marginTop: 0 }}>Change email</h3>
          <p style={{ color: "#666", marginTop: 0 }}>Enter your current password first. We will then send a confirmation code to your current email.</p>
          <label className="field">
            <span>Current password</span>
            <input type="password" required disabled={emailStep === "verify"} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
          </label>
          <label className="field">
            <span>New email</span>
            <input type="email" required disabled={emailStep === "verify"} value={newEmail} onChange={(event) => setNewEmail(event.target.value)} />
          </label>
          {emailStep === "verify" ? (
            <label className="field" style={{ marginTop: "0.75rem" }}>
              <span>Verification code</span>
              <input inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={emailCode} onChange={(event) => setEmailCode(event.target.value)} />
            </label>
          ) : null}
          <div style={{ display: "flex", gap: "1rem", marginTop: "1.25rem" }}>
            <button type="button" className="secondary" style={{ flex: 1 }} onClick={() => setShowEmailForm(false)}>Cancel</button>
            <button className="primary" style={{ flex: 1 }} disabled={settingsLoading}>{settingsLoading ? <span className="spinner" /> : emailStep === "request" ? "Send code" : "Confirm"}</button>
          </div>
        </form>
      </div>
    )}

    {showPasswordForm && (
      <div style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}>
        <form onSubmit={updatePassword} style={{
          backgroundColor: "#fff",
          borderRadius: "1rem",
          padding: "2rem",
          width: "min(92vw, 400px)",
          boxShadow: "0 10px 40px rgba(0, 0, 0, 0.2)",
        }}>
          <h3 style={{ marginTop: 0 }}>Change password</h3>
          <p style={{ color: "#666", marginTop: 0 }}>We will send a code to your account email.</p>
          {passwordStep === "verify" ? (
            <>
              <label className="field">
                <span>Verification code</span>
                <input inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={passwordCode} onChange={(event) => setPasswordCode(event.target.value)} />
              </label>
              <label className="field" style={{ marginTop: "0.75rem" }}>
                <span>New password</span>
                <input type="password" required minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
              </label>
            </>
          ) : null}
          <div style={{ display: "flex", gap: "1rem", marginTop: "1.25rem" }}>
            <button type="button" className="secondary" style={{ flex: 1 }} onClick={() => setShowPasswordForm(false)}>Cancel</button>
            <button className="primary" style={{ flex: 1 }} disabled={settingsLoading}>{settingsLoading ? <span className="spinner" /> : passwordStep === "request" ? "Send code" : "Update"}</button>
          </div>
        </form>
      </div>
    )}

    {showTwoFactorForm && (
      <div style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
      }}>
        <form onSubmit={updateTwoFactor} style={{
          backgroundColor: "#fff",
          borderRadius: "1rem",
          padding: "2rem",
          width: "min(92vw, 420px)",
          boxShadow: "0 10px 40px rgba(0, 0, 0, 0.2)",
        }}>
          <h3 style={{ marginTop: 0 }}>Two-factor authentication</h3>
          <p style={{ color: "#666", marginTop: 0 }}>
            {twoFactorAction === "disable" ? "Enter your current password to turn it off. If you cannot use your password, verify by email instead." : "Choose where login codes should be sent."}
          </p>
          {twoFactorAction === "disable" && twoFactorStep === "request" ? (
            <>
              <label className="field">
                <span>Current password</span>
                <input type="password" value={twoFactorPassword} onChange={(event) => setTwoFactorPassword(event.target.value)} />
              </label>
              <button
                type="button"
                className="forgot"
                style={{ border: 0, background: "transparent", color: "#16898c", marginTop: "10px" }}
                onClick={async () => {
                  setSettingsLoading(true);
                  try {
                    const response = await fetch("/api/user/two-factor", {
                      method: "POST",
                      credentials: "same-origin",
                      headers: { "Content-Type": "application/json", ...authHeaders(token) },
                      body: JSON.stringify({ action: "disable", fallbackEmail: true }),
                    });
                    const data = await response.json().catch(() => null);
                    if (!response.ok) {
                      setToast(data?.error || "Could not send email verification");
                    } else {
                      setTwoFactorStep("verify");
                      setToast(`Verification code sent${data?.sentTo ? ` to ${data.sentTo}` : ""}`);
                    }
                  } finally {
                    setSettingsLoading(false);
                  }
                }}
              >
                Cannot use your password? Disable 2FA by email verification.
              </button>
            </>
          ) : null}
          {twoFactorAction === "enable" ? (
            <>
              <label className="field">
                <span>Method</span>
                <select disabled={twoFactorStep === "verify"} value={twoFactorMethod} onChange={(event) => setTwoFactorMethod(event.target.value === "sms" ? "sms" : "email")}>
                  <option value="email">Email</option>
                  <option value="sms">SMS</option>
                </select>
              </label>
              {twoFactorMethod === "sms" ? (
                <label className="field" style={{ marginTop: "0.75rem" }}>
                  <span>Phone number</span>
                  <input type="tel" required disabled={twoFactorStep === "verify"} placeholder="+46701234567" value={twoFactorPhone} onChange={(event) => setTwoFactorPhone(event.target.value)} />
                </label>
              ) : null}
            </>
          ) : null}
          {twoFactorStep === "verify" ? (
            <label className="field" style={{ marginTop: "0.75rem" }}>
              <span>Verification code</span>
              <input inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={twoFactorCode} onChange={(event) => setTwoFactorCode(event.target.value)} />
            </label>
          ) : null}
          <div style={{ display: "flex", gap: "1rem", marginTop: "1.25rem" }}>
            <button type="button" className="secondary" style={{ flex: 1 }} onClick={() => setShowTwoFactorForm(false)}>Cancel</button>
            <button className="primary" style={{ flex: 1 }} disabled={settingsLoading}>
              {settingsLoading ? <span className="spinner" /> : twoFactorStep === "request" ? twoFactorAction === "disable" ? "Disable" : "Send code" : twoFactorAction === "enable" ? "Enable" : "Disable"}
            </button>
          </div>
        </form>
      </div>
    )}

    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

const faqs = [
  {
    question: "Why did a product not update immediately?",
    answer: "The Watcher checks products on a schedule and some stores slow down automated reads. Keep the item active and the next check will update the price, stock, and size data when the store allows it.",
  },
  {
    question: "Why did I not receive a notification?",
    answer: "Check that push permission is enabled, the notification method is selected, and the target price or stock condition was actually reached. Premium accounts can also use email and SMS when configured.",
  },
  {
    question: "How do price-drop and target-price alerts differ?",
    answer: "Price drop alerts trigger when the current price becomes lower than the previous check. Target-price alerts trigger when the product reaches the exact threshold you set.",
  },
  {
    question: "Can I attach screenshots?",
    answer: "Yes. Add an image link from iCloud, Google Drive, Dropbox, or another shared image host. Direct file upload can be added later when storage is connected.",
  },
];

function HelpCenter() {
  const { user, token } = useAuth();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState("");

  useEffect(() => {
    fetch("/api/help/tickets", { headers: authHeaders(token) })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => setTickets(data?.tickets || []))
      .catch(() => undefined);
  }, [token]);

  async function sendTicket(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await fetch("/api/help/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders(token) },
        body: JSON.stringify({ title, description, imageUrl }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setToast(data?.error || "Could not send request");
        return;
      }
      setTickets((items) => [data.ticket, ...items]);
      setTitle("");
      setDescription("");
      setImageUrl("");
      setShowForm(false);
      setToast("Support request sent");
    } catch {
      setToast("Could not send request");
    } finally {
      setLoading(false);
    }
  }

  return <Shell back="/account" nav={false}>
    <PageTitle title="Help Center">Find quick answers or send a structured request to support.</PageTitle>
    <section className="section">
      <div className="section-head"><h2>Frequently asked questions</h2></div>
      <div className="settings-list glass">
        {faqs.map((item, index) => (
          <button key={item.question} type="button" onClick={() => setOpenFaq(openFaq === index ? null : index)} style={{ display: "block", padding: "15px 0" }}>
            <span style={{ display: "flex", justifyContent: "space-between", gap: "12px", fontWeight: 760 }}>
              {item.question}<ChevronRight style={{ transform: openFaq === index ? "rotate(90deg)" : "none", transition: ".2s" }} />
            </span>
            {openFaq === index ? <p style={{ color: "var(--muted)", fontSize: "12px", lineHeight: 1.55, margin: "10px 0 0" }}>{item.answer}</p> : null}
          </button>
        ))}
      </div>
    </section>

    <button className="forgot" style={{ display: "block", margin: "18px 4px", border: 0, background: "transparent", color: "#16898c", fontWeight: 800 }} onClick={() => setShowForm((value) => !value)}>
      Problem not resolved? Send a support request
    </button>

    {showForm ? (
      <form className="form-stack" onSubmit={sendTicket}>
        <section className="form-section glass">
          <h3>Support request</h3>
          <p>Describe the issue clearly. Screenshots can be attached with a shared image link.</p>
          <label className="field" style={{ marginTop: "14px" }}>
            <span>Title</span>
            <input required minLength={5} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Short summary of the issue" />
          </label>
          <label className="field" style={{ marginTop: "14px" }}>
            <span>Description</span>
            <textarea required minLength={15} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Explain what happened, what you expected, and which product or page was involved." />
          </label>
          <label className="field" style={{ marginTop: "14px" }}>
            <span>Image link (optional)</span>
            <input type="url" value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://example.com/screenshot.png" />
          </label>
          <label className="field disabled" style={{ marginTop: "14px", opacity: 1 }}>
            <span>Account</span>
            <input readOnly value={`${user?.name || "Account"} · ${user?.email || ""}`} />
            <small style={{ color: "var(--muted)", marginLeft: "4px" }}>This read-only account identity is included so support can investigate your account safely.</small>
          </label>
        </section>
        <button className="primary big" disabled={loading}>{loading ? <span className="spinner" /> : <>Send <Send /></>}</button>
      </form>
    ) : null}

    <section className="section">
      <div className="section-head"><h2>Your requests</h2></div>
      <div className="watch-list">
        {tickets.length ? tickets.map((ticket) => (
          <article key={ticket.id} className="notification-card glass" style={{ gridTemplateColumns: "43px 1fr" }}>
            <span className="notification-icon"><Mail /></span>
            <div className="notification-copy">
              <small>{ticket.status} · {ticket.createdAt}</small>
              <h3>{ticket.title}</h3>
              <p>{ticket.replyBody ? `Support replied: ${ticket.replyBody}` : ticket.description}</p>
            </div>
          </article>
        )) : <Empty icon={<Inbox />} title="No requests yet" body="If an FAQ does not solve the issue, send a request here." />}
      </div>
    </section>
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

function DevDashboard() {
  const { token, user } = useAuth();
  const [tab, setTab] = useState<"help" | "users" | "coupons">("help");
  const [tickets, setTickets] = useState<any[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<any | null>(null);
  const [ticketPage, setTicketPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [ticketStatus, setTicketStatus] = useState("all");
  const [ticketQuery, setTicketQuery] = useState("");
  const [replyBody, setReplyBody] = useState("");
  const [users, setUsers] = useState<any[]>([]);
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);
  const [userQuery, setUserQuery] = useState("");
  const [duration, setDuration] = useState("30d");
  const [coupons, setCoupons] = useState<any[]>([]);
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState("20");
  const [couponExpiry, setCouponExpiry] = useState("2026-12-31");
  const [couponMaxUses, setCouponMaxUses] = useState("100");
  const [toast, setToast] = useState("");

  const canUseDev = user?.role === "dev";

  async function fetchTickets(page = ticketPage) {
    const params = new URLSearchParams({ page: String(page), status: ticketStatus, query: ticketQuery });
    const response = await fetch(`/api/dev/help-tickets?${params}`, { headers: authHeaders(token) });
    const data = await response.json().catch(() => null);
    if (response.ok) {
      setTickets(data.tickets || []);
      setTotalPages(data.totalPages || 1);
      setTicketPage(data.page || 1);
    } else {
      setToast(data?.error || "Could not load tickets");
    }
  }

  async function fetchUsers() {
    const params = new URLSearchParams({ query: userQuery });
    const response = await fetch(`/api/dev/users?${params}`, { headers: authHeaders(token) });
    const data = await response.json().catch(() => null);
    if (response.ok) setUsers(data.users || []);
    else setToast(data?.error || "Could not load users");
  }

  async function fetchCoupons() {
    const response = await fetch("/api/dev/coupons", { headers: authHeaders(token) });
    const data = await response.json().catch(() => null);
    if (response.ok) setCoupons(data.coupons || []);
    else setToast(data?.error || "Could not load coupons");
  }

  useEffect(() => {
    if (canUseDev) fetchTickets(1);
  }, [canUseDev, ticketStatus]);

  useEffect(() => {
    if (canUseDev && tab === "users") fetchUsers();
  }, [canUseDev, tab]);

  useEffect(() => {
    if (canUseDev && tab === "coupons") fetchCoupons();
  }, [canUseDev, tab]);

  async function updateTicket(action: string, payload: Record<string, unknown> = {}) {
    if (!selectedTicket && action !== "delete") return;
    const response = await fetch("/api/dev/help-tickets", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ id: selectedTicket.id, action, ...payload }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      setToast(data?.error || "Ticket update failed");
      return;
    }
    setToast(action === "reply" ? "Reply sent; ticket is still pending" : "Ticket updated");
    setSelectedTicket(data.ticket || null);
    setReplyBody("");
    fetchTickets(ticketPage);
  }

  async function userAction(identifier: string, action: string, extra: Record<string, unknown> = {}) {
    const response = await fetch("/api/dev/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ identifier, action, duration, ...extra }),
    });
    const data = await response.json().catch(() => null);
    setToast(response.ok ? "User updated" : data?.error || "User update failed");
    if (response.ok) fetchUsers();
  }

  async function createCouponCode(event: FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/dev/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({
        code: couponCode,
        discountPercent: Number(couponDiscount),
        expiresAt: couponExpiry,
        maxUses: Number(couponMaxUses),
      }),
    });
    const data = await response.json().catch(() => null);
    setToast(response.ok ? "Coupon created" : data?.error || "Could not create coupon");
    if (response.ok) {
      setCouponCode("");
      fetchCoupons();
    }
  }

  async function updateCoupon(id: string, active: boolean) {
    const response = await fetch("/api/dev/coupons", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ id, active }),
    });
    const data = await response.json().catch(() => null);
    setToast(response.ok ? "Coupon updated" : data?.error || "Could not update coupon");
    if (response.ok) fetchCoupons();
  }

  async function removeCoupon(id: string) {
    const response = await fetch(`/api/dev/coupons?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(token),
    });
    const data = await response.json().catch(() => null);
    setToast(response.ok ? "Coupon deleted" : data?.error || "Could not delete coupon");
    if (response.ok) fetchCoupons();
  }

  if (!canUseDev) {
    return <Shell><Empty icon={<ShieldCheck />} title="Dev access required" body="Your account does not have the dev or admin role." /></Shell>;
  }

  return <Shell>
    <PageTitle title="Dev Dashboard">Manage users and answer Help Center requests without leaving the app.</PageTitle>
    <div className="dev-section-nav">
      <button className={tab === "help" ? "primary" : "secondary"} onClick={() => setTab("help")}><Mail />Help center</button>
      <button className={tab === "users" ? "primary" : "secondary"} onClick={() => setTab("users")}><UserRound />Manage user</button>
      <button className={tab === "coupons" ? "primary" : "secondary"} onClick={() => setTab("coupons")}><Crown />Coupons</button>
    </div>

    {tab === "help" ? (
      selectedTicket ? (
        <section className="section">
          <button className="forgot" style={{ border: 0, background: "transparent", color: "#16898c", fontWeight: 800 }} onClick={() => setSelectedTicket(null)}>Back to inbox</button>
          <article className="form-section glass" style={{ marginTop: "12px" }}>
            <small>{selectedTicket.status} · {selectedTicket.createdAt}</small>
            <h2 style={{ fontFamily: "var(--serif)", margin: "8px 0" }}>{selectedTicket.title}</h2>
            <p style={{ color: "var(--muted)", lineHeight: 1.55 }}>{selectedTicket.description}</p>
            {selectedTicket.imageUrl ? <a className="forgot" href={selectedTicket.imageUrl} target="_blank" rel="noreferrer">Open attached image</a> : null}
            <div className="settings-group glass" style={{ marginTop: "16px" }}>
              <div>
                <span>{selectedTicket.accountName || "User account"}</span>
                <p>{selectedTicket.accountEmail} · {selectedTicket.plan} · role {selectedTicket.role}</p>
                <p>2FA: {selectedTicket.twoFactorEnabled ? selectedTicket.twoFactorMethod : "off"} · phone: {selectedTicket.phone || "-"}</p>
              </div>
            </div>
          </article>
          <section className="form-section glass" style={{ marginTop: "12px" }}>
            <h3>Reply</h3>
            <p>The user receives this by email. The ticket stays pending until you resolve it manually.</p>
            <textarea value={replyBody} onChange={(event) => setReplyBody(event.target.value)} placeholder="Write a clear answer with next steps. Mention if they should attach screenshots or product links." style={{ width: "100%", minHeight: "170px", border: "1px solid #fff", borderRadius: "18px", padding: "14px", marginTop: "12px" }} />
            <div className="button-pair">
              <button className="secondary" onClick={() => updateTicket("status", { status: "resolved" })}>Mark resolved</button>
              <button className="primary" onClick={() => updateTicket("reply", { replyBody })}>Send mail</button>
            </div>
          </section>
        </section>
      ) : (
        <section className="section">
          <div className="input-row glass">
            <Search />
            <input value={ticketQuery} onChange={(event) => setTicketQuery(event.target.value)} placeholder="Filter by title, description, or email" />
            <button className="small-action" onClick={() => fetchTickets(1)}>Filter</button>
          </div>
          <div className="button-pair" style={{ marginTop: "10px" }}>
            <select value={ticketStatus} onChange={(event) => setTicketStatus(event.target.value)} className="secondary">
              <option value="all">All</option>
              <option value="open">Open</option>
              <option value="pending">Pending</option>
              <option value="resolved">Resolved</option>
            </select>
            <button className="secondary" onClick={() => fetchTickets(ticketPage)}>Refresh</button>
          </div>
          <div className="dashboard-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            {tickets.map((ticket) => (
              <button key={ticket.id} className="glass" style={{ border: 0, borderRadius: "22px", padding: "15px", textAlign: "left", minHeight: "145px" }} onClick={() => { setSelectedTicket(ticket); setReplyBody(ticket.replyBody || ""); }}>
                <small>{ticket.status} · {ticket.accountEmail}</small>
                <h3 style={{ fontFamily: "var(--serif)", margin: "8px 0" }}>{ticket.title}</h3>
                <p style={{ color: "var(--muted)", fontSize: "11px", lineHeight: 1.45 }}>{ticket.description.slice(0, 90)}</p>
                <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "8px" }}>Open <MoreHorizontal size={16} /></span>
              </button>
            ))}
          </div>
          <div className="pagination">
            {Array.from({ length: totalPages }).slice(0, 6).map((_, index) => (
              <button key={index} className={ticketPage === index + 1 ? "active" : ""} onClick={() => fetchTickets(index + 1)}>{index + 1}</button>
            ))}
          </div>
        </section>
      )
    ) : tab === "users" ? (
      <section className="section">
        <div className="input-row glass">
          <Search />
          <input value={userQuery} onChange={(event) => setUserQuery(event.target.value)} placeholder="Search user by email, name, or id" />
          <button className="small-action" onClick={fetchUsers}>Search</button>
        </div>
        <label className="field" style={{ marginTop: "12px" }}>
          <span>Premium duration for actions</span>
          <input value={duration} onChange={(event) => setDuration(event.target.value)} placeholder="30d, 12h, permanent, 2026-07-01" />
        </label>
        <div className="watch-list" style={{ marginTop: "14px" }}>
          {users.map((item) => (
            <article key={item.id} className="dev-user-card glass">
              <button
                type="button"
                className="dev-user-summary"
                onClick={() => setExpandedUserId((current) => current === item.id ? null : item.id)}
                aria-expanded={expandedUserId === item.id}
              >
                <div>
                  <h3 style={{ margin: 0 }}>{item.name || item.email}</h3>
                  <p>{item.email} · {item.plan} · role {item.role || "user"}</p>
                  <p>2FA: {item.twoFactorEnabled ? item.twoFactorMethod : "off"} · banned: {item.bannedAt ? "yes" : "no"}</p>
                </div>
                <ChevronRight className={expandedUserId === item.id ? "is-open" : ""} />
              </button>
              {expandedUserId === item.id ? (
                <div className="dev-user-actions">
                  <button className="small-action" onClick={() => userAction(item.id, "give_premium")}>Give premium</button>
                  <button className="small-action" onClick={() => userAction(item.id, "revoke_premium")}>Revoke premium</button>
                  <button className="small-action" onClick={() => userAction(item.id, item.bannedAt ? "unban" : "ban")}>{item.bannedAt ? "Unban" : "Ban user"}</button>
                  <button className="small-action" onClick={() => userAction(item.id, item.twoFactorEnabled ? "disable_2fa" : "enable_2fa")}>{item.twoFactorEnabled ? "Disable 2FA" : "Enable 2FA"}</button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      </section>
    ) : (
      <section className="section">
        <form className="form-section glass" onSubmit={createCouponCode}>
          <h3>Create coupon</h3>
          <div className="dev-coupon-form">
            <label className="field"><span>Code</span><input required value={couponCode} onChange={(event) => setCouponCode(event.target.value.toUpperCase())} placeholder="WELCOME20" /></label>
            <label className="field"><span>Discount %</span><input required type="number" min={1} max={100} value={couponDiscount} onChange={(event) => setCouponDiscount(event.target.value)} /></label>
            <label className="field"><span>Expires</span><input required type="date" value={couponExpiry} onChange={(event) => setCouponExpiry(event.target.value)} /></label>
            <label className="field"><span>Maximum uses</span><input required type="number" min={1} value={couponMaxUses} onChange={(event) => setCouponMaxUses(event.target.value)} /></label>
          </div>
          <button className="primary big">Create coupon</button>
        </form>
        <div className="watch-list" style={{ marginTop: "14px" }}>
          {coupons.map((coupon) => (
            <article key={coupon.id} className="dev-coupon-card glass">
              <div>
                <small>{coupon.active ? "Active" : "Paused"} · expires {String(coupon.expiresAt).slice(0, 10)}</small>
                <h3>{coupon.code}</h3>
                <p>{coupon.discountPercent}% off · {coupon.uses}/{coupon.maxUses} uses</p>
              </div>
              <div className="dev-coupon-actions">
                <button className="small-action" onClick={() => updateCoupon(coupon.id, !coupon.active)}>{coupon.active ? "Pause" : "Activate"}</button>
                <button className="small-action danger" onClick={() => removeCoupon(coupon.id)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    )}
    {toast ? <Toast message={toast} onClose={() => setToast("")} /> : null}
  </Shell>;
}

function Premium() {
  const { user, token, refreshUser } = useAuth();
  const [code, setCode] = useState("");
  const [discount, setDiscount] = useState(0);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const price = useMemo(() => Math.round(config.premiumPrice * (1 - discount / 100)), [discount]);

  async function apply() {
    const response = await fetch("/api/coupons/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      setDiscount(0);
      setMessage(data?.error || "This coupon is invalid or has expired");
      return;
    }
    setDiscount(Number(data.discountPercent) || 0);
    setMessage(`${data.discountPercent}% saving applied`);
  }

  async function handleCheckout() {
    setLoading(true);
    try {
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          couponCode: code.trim().toUpperCase() || undefined,
        }),
      });

      if (response.ok) {
        const { url, activated, message: checkoutMessage } = await response.json();
        if (activated) {
          await refreshUser();
          setMessage(checkoutMessage || "Premium activated");
          return;
        }
        if (url) {
          window.location.href = url;
        }
      } else {
        const data = await response.json().catch(() => null);
        setMessage(data?.error || "Failed to start checkout");
      }
    } catch (err) {
      setMessage("Error starting checkout");
    } finally {
      setLoading(false);
    }
  }

  return <Shell back="/account" nav={false}>
    <div className="premium-hero">
      <span><Crown /></span>
      <h1>Watch less.<br/>Know sooner.</h1>
      <p>Faster checks, more alerts and every premium delivery channel.</p>
      <div className="price">
        <strong>{price}</strong>
        <span>SEK<br/>per month</span>
        {discount ? <del>{config.premiumPrice} SEK</del> : null}
      </div>
    </div>
    <section className="plan-comparison">
      <div className="plan glass">
        <h3>Free</h3>
        <PlanItem>Up to {config.freeWatchlistLimit} products</PlanItem>
        <PlanItem>{config.freeNotificationLimit} notifications</PlanItem>
        <PlanItem>Push only</PlanItem>
        <PlanItem>{config.freeCheckIntervalMinutes} minute checks</PlanItem>
      </div>
      <div className="plan glass featured">
        <span className="best">Premium</span>
        <h3>Everything unlocked</h3>
        <PlanItem>Up to {config.premiumWatchlistLimit} products</PlanItem>
        <PlanItem>Push, email and SMS</PlanItem>
        <PlanItem>{config.premiumCheckIntervalMinutes} minute checks</PlanItem>
        <PlanItem>No ads</PlanItem>
      </div>
    </section>
    <div className="coupon glass">
      <label>
        <span>Coupon code</span>
        <div>
          <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="SUMMER50" />
          <button onClick={apply}>Apply</button>
        </div>
      </label>
      {message ? <p className={discount ? "success-text" : "error-text"}>{message}</p> : null}
    </div>
    <button className="primary big" onClick={handleCheckout} disabled={loading}>
      {loading ? <span className="spinner" /> : <>{price <= 0 ? "Activate Premium" : "Start Premium"} <Sparkles /></>}
    </button>
  </Shell>;
}

function PlanItem({ children }: { children: ReactNode }) {
  return <p><Check />{children}</p>;
}

export function AppPage({ page }: { page: PageKind }) {
  if(page==="dashboard")return <Dashboard/>; if(page==="product")return <ProductInfo/>; if(page==="watchlist")return <Watchlist/>; if(page==="snipe")return <Snipe/>; if(page==="create")return <NotificationCreate/>; if(page==="notifications")return <NotificationList/>; if(page==="history")return <NotificationHistory/>; if(page==="account")return <Account/>; if(page==="settings")return <SettingsPage/>; if(page==="help")return <HelpCenter/>; if(page==="dev")return <DevDashboard/>; return <Premium/>;
}

export function AuthPage({ mode }: { mode: "login" | "signup" | "forgot" }) {
  const { login, verifyTwoFactorLogin, loginWithGoogle, signup } = useAuth();
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const [resetToken, setResetToken] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [resetComplete, setResetComplete] = useState(false);
  const [twoFactorLogin, setTwoFactorLogin] = useState<{ userId: string; method: "email" | "sms" } | null>(null);
  const [twoFactorLoginCode, setTwoFactorLoginCode] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [googleClientId, setGoogleClientId] = useState("");

  const title = mode === "login" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password";
  const body = mode === "login" ? "Your watchlist has been waiting." : mode === "signup" ? "Start watching the things worth waiting for." : submitted ? resetToken ? "Choose a new password for your account." : "Open the secure link from your email or enter the reset code." : "We'll send you a secure reset link.";

  function getPostAuthPath() {
    const nextPath = new URLSearchParams(window.location.search).get("next");
    if (nextPath?.startsWith("/") && !nextPath.startsWith("//")) return nextPath;
    return "/dashboard";
  }

  useEffect(() => {
    if (mode === "forgot") return;

    let cancelled = false;
    fetch("/api/auth/google", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        if (!cancelled && data?.configured && typeof data.clientId === "string") {
          setGoogleClientId(data.clientId);
        }
      })
      .catch((fetchError) => {
        console.error("Could not load Google sign-in configuration:", fetchError);
      });

    return () => {
      cancelled = true;
    };
  }, [mode]);

  useEffect(() => {
    if (mode === "forgot" || !googleClientId || !googleButtonRef.current) return;

    let cancelled = false;

    async function initializeGoogleButton() {
      try {
        if (!window.google) {
          await new Promise<void>((resolve, reject) => {
            const existingScript = document.querySelector<HTMLScriptElement>(
              'script[src="https://accounts.google.com/gsi/client"]'
            );

            if (existingScript) {
              existingScript.addEventListener("load", () => resolve(), { once: true });
              existingScript.addEventListener("error", () => reject(new Error("Google script failed to load")), { once: true });
              return;
            }

            const script = document.createElement("script");
            script.src = "https://accounts.google.com/gsi/client";
            script.async = true;
            script.defer = true;
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Google script failed to load"));
            document.head.appendChild(script);
          });
        }

        if (cancelled || !window.google || !googleButtonRef.current || !googleClientId) return;

        window.google.accounts.id.initialize({
          client_id: googleClientId,
          callback: async ({ credential }) => {
            if (!credential) {
              setError("Google did not return a sign-in credential");
              return;
            }

            setError("");
            setGoogleLoading(true);
            try {
              const result = await loginWithGoogle(credential);
              if (result.requiresTwoFactor && result.userId) {
                setTwoFactorLogin({
                  userId: result.userId,
                  method: result.method || "email",
                });
                setTwoFactorLoginCode("");
                return;
              }
              window.location.replace(getPostAuthPath());
            } catch (err) {
              setError(err instanceof Error ? err.message : "Google sign-in failed");
            } finally {
              setGoogleLoading(false);
            }
          },
        });

        googleButtonRef.current.innerHTML = "";
        window.google.accounts.id.renderButton(googleButtonRef.current, {
          theme: "outline",
          size: "large",
          type: "standard",
          width: "100%",
          text: mode === "signup" ? "signup_with" : "signin_with",
        });
      } catch (err) {
        console.error(err);
        setError("Google sign-in could not be loaded");
      }
    }

    initializeGoogleButton();

    return () => {
      cancelled = true;
    };
  }, [googleClientId, loginWithGoogle, mode]);

  useEffect(() => {
    if (mode !== "forgot") return;
    const token = new URLSearchParams(window.location.search).get("token") || "";
    if (!token) return;
    setResetToken(token);
    setSubmitted(true);
  }, [mode]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "login") {
        if (twoFactorLogin) {
          await verifyTwoFactorLogin(twoFactorLogin.userId, twoFactorLoginCode);
          window.location.replace(getPostAuthPath());
          return;
        }

        const result = await login(email, password);
        if (result.requiresTwoFactor && result.userId) {
          setTwoFactorLogin({
            userId: result.userId,
            method: result.method || "email",
          });
          setPassword("");
          setTwoFactorLoginCode("");
          return;
        }
        window.location.replace(getPostAuthPath());
      } else if (mode === "signup") {
        if (password !== confirmPassword) {
          setError("Passwords do not match");
          setLoading(false);
          return;
        }

        await signup(email, password, name);
        window.location.replace(getPostAuthPath());
      } else {
        if (submitted) {
          if (password !== confirmPassword) {
            setError("Passwords do not match");
            setLoading(false);
            return;
          }

          const response = await fetch("/api/auth/reset-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(resetToken ? { token: resetToken, password } : { email, code: resetCode, password }),
          });

          if (response.ok) {
            setResetComplete(true);
          } else {
            const data = await response.json();
            setError(data.error || "Failed to reset password");
          }
          return;
        }

        const response = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });

        if (response.ok) {
          setSubmitted(true);
        } else {
          const data = await response.json();
            setError(data.error || "Failed to send reset code");
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-glow" />
      <div className="auth-wrap">
        <BrandHeader simple />
        <section className="auth-card glass">
          <div className="auth-heading">
            <h1>{title}</h1>
            <p>{body}</p>
          </div>
          {submitted ? (
            <div className="auth-success">
              <Check />
              <h2>{resetComplete ? "Password updated" : "Check your inbox"}</h2>
              {resetComplete ? (
                <>
                  <p>Your new password is active. You can close this window or return to login.</p>
                  <Link className="primary big" href="/login" style={{ marginTop: "18px" }}>Back to login</Link>
                </>
              ) : (
                <form onSubmit={handleSubmit} style={{ marginTop: "18px", textAlign: "left" }}>
                  {error && (
                    <div style={{
                      padding: "1rem",
                      backgroundColor: "rgba(255, 67, 54, 0.1)",
                      color: "#ff4336",
                      borderRadius: "0.5rem",
                      marginBottom: "1rem",
                      display: "flex",
                      gap: "0.5rem",
                    }}>
                      <AlertCircle size={20} />
                      <span>{error}</span>
                    </div>
                  )}
                  {!resetToken && (
                    <label className="field">
                      <span>Code</span>
                      <input inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={resetCode} onChange={(event) => setResetCode(event.target.value)} />
                    </label>
                  )}
                  <label className="field">
                    <span>New password</span>
                    <input type="password" required minLength={8} value={password} onChange={(event) => setPassword(event.target.value)} />
                  </label>
                  <label className="field">
                    <span>Confirm password</span>
                    <input type="password" required minLength={8} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
                  </label>
                  <button className="primary big" disabled={loading}>
                    {loading ? <span className="spinner" /> : <>Reset password <ArrowRight /></>}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <>
            {mode !== "forgot" && googleClientId && !twoFactorLogin ? (
              <div style={{ display: "grid", gap: "13px", marginBottom: "16px" }}>
                <div ref={googleButtonRef} style={{ minHeight: "44px", display: "grid", placeItems: "center" }} />
                {googleLoading ? <div style={{ textAlign: "center", fontSize: "12px", color: "var(--muted)" }}>Signing in with Google…</div> : null}
                <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "var(--muted)", fontSize: "11px" }}>
                  <span style={{ height: "1px", flex: 1, background: "rgba(115, 131, 149, 0.24)" }} />
                  <span>or continue with email</span>
                  <span style={{ height: "1px", flex: 1, background: "rgba(115, 131, 149, 0.24)" }} />
                </div>
              </div>
            ) : null}
            <form onSubmit={handleSubmit}>
              {error && (
                <div style={{
                  padding: "1rem",
                  backgroundColor: "rgba(255, 67, 54, 0.1)",
                  color: "#ff4336",
                  borderRadius: "0.5rem",
                  marginBottom: "1rem",
                  display: "flex",
                  gap: "0.5rem",
                }}>
                  <AlertCircle size={20} />
                  <span>{error}</span>
                </div>
              )}
              {twoFactorLogin ? (
                <>
                  <p style={{ color: "var(--muted)", margin: "0 0 10px", fontSize: "13px" }}>
                    Enter the code sent by {twoFactorLogin.method === "sms" ? "SMS" : "email"}.
                  </p>
                  <label className="field">
                    <span>Verification code</span>
                    <input inputMode="numeric" required pattern="[0-9]{6}" maxLength={6} value={twoFactorLoginCode} onChange={(event) => setTwoFactorLoginCode(event.target.value)} />
                  </label>
                </>
              ) : (
                <>
                  <label className="field">
                    <span>Email</span>
                    <input
                      type="email"
                      required
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </label>
                  {mode !== "forgot" && (
                    <label className="field">
                      <span>Password</span>
                      <input
                        type="password"
                        required
                        placeholder="At least 8 characters"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </label>
                  )}
                </>
              )}
              {mode === "signup" && !twoFactorLogin && (
                <>
                  <label className="field">
                    <span>Name</span>
                    <input
                      type="text"
                      placeholder="Your name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Confirm password</span>
                    <input
                      type="password"
                      required
                      placeholder="Repeat your password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </label>
                </>
              )}
              {mode === "login" && !twoFactorLogin && (
                <Link className="forgot" href="/forgot-password">Forgot password?</Link>
              )}
              {twoFactorLogin ? (
                <button type="button" className="forgot" style={{ border: 0, background: "transparent", cursor: "pointer" }} onClick={() => setTwoFactorLogin(null)}>Use a different login</button>
              ) : null}
              <button className="primary big" disabled={loading}>
                {loading ? <span className="spinner" /> : <>
                  {twoFactorLogin ? "Verify code" : mode === "login" ? "Log in" : mode === "signup" ? "Create account" : "Send reset link"}
                  <ArrowRight />
                </>}
              </button>
            </form>
            </>
          )}
          <div className="auth-switch">
            {mode === "login" ? (
              <>New here? <Link href="/signup">Create an account</Link></>
            ) : mode === "signup" ? (
              <>Already watching? <Link href="/login">Log in</Link></>
            ) : (
              <Link href="/login">Back to login</Link>
            )}
          </div>
        </section>
        <p className="auth-foot">By continuing, you agree to The Watcher's Terms and Privacy Policy.</p>
      </div>
    </div>
  );
}
