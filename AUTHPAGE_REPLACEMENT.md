// REPLACE THE AuthPage FUNCTION (lines 1094-1096 in components/app-ui.tsx) WITH THIS CODE:

import { FormEvent } from 'react';

export function AuthPage({ mode }: { mode: "login" | "signup" | "forgot" }) {
  const router = useRouter();
  const [submitted, setSubmitted] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const title = mode === "login" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset your password";
  const body = mode === "login" ? "Your watchlist has been waiting." : mode === "signup" ? "Start watching the things worth waiting for." : "We'll send you a secure reset link.";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (mode === "login") {
        const response = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });

        if (response.ok) {
          const { token } = await response.json();
          localStorage.setItem("auth-token", token);
          router.push("/dashboard");
        } else {
          const data = await response.json();
          setError(data.error || "Login failed");
        }
      } else if (mode === "signup") {
        if (password !== confirmPassword) {
          setError("Passwords do not match");
          setLoading(false);
          return;
        }

        const response = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, name }),
        });

        if (response.ok) {
          const { token } = await response.json();
          localStorage.setItem("auth-token", token);
          router.push("/dashboard");
        } else {
          const data = await response.json();
          setError(data.error || "Signup failed");
        }
      } else {
        const response = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email }),
        });

        if (response.ok) {
          setSubmitted(true);
        } else {
          const data = await response.json();
          setError(data.error || "Failed to send reset link");
        }
      }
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
              <h2>Check your inbox</h2>
              <p>Your secure link is on its way.</p>
            </div>
          ) : (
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
              {mode === "signup" && (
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
              {mode === "login" && (
                <Link className="forgot" href="/forgot-password">Forgot password?</Link>
              )}
              <button className="primary big" disabled={loading}>
                {loading ? <span className="spinner" /> : <>
                  {mode === "login" ? "Log in" : mode === "signup" ? "Create account" : "Send reset link"}
                  <ArrowRight />
                </>}
              </button>
            </form>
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
