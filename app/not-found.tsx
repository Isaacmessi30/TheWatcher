import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ minHeight: "60vh", padding: 24, fontFamily: "system-ui" }}>
      <h1 style={{ fontSize: 28, margin: 0 }}>Page not found</h1>
      <p style={{ marginTop: 12, color: "#555" }}>
        The page you’re looking for doesn’t exist.
      </p>
      <p style={{ marginTop: 18 }}>
        <Link href="/dashboard">Go to dashboard</Link>
      </p>
    </main>
  );
}

