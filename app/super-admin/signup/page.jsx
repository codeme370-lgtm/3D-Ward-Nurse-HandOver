"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, HeartPulse } from "lucide-react";
import { WARD_UNITS } from "@/lib/wardUnits";

export default function SuperAdminSignupPage() {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [wardUnit, setWardUnit] = useState("NIC");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/super-admin/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          email: formData.get("email"),
          staffNumber: formData.get("staffNumber"),
          staffRole: formData.get("staffRole"),
          wardUnit,
          password,
          confirmPassword,
          signupSecret: formData.get("signupSecret"),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to set up Super Admin.");
      setSubmitted(true);
      setPassword("");
      setConfirmPassword("");
    } catch (submitError) {
      setError(submitError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wh-auth-page">
      <aside className="wh-auth-visual">
        <div className="wh-auth-trust"><HeartPulse size={21} /><span><strong>Barts Health</strong><small>NHS Trust · Ward 3D</small></span></div>
        <div className="wh-auth-title"><h1>SUPER ADMIN</h1><h2>Secure account setup</h2><p>Choose NIC or DSU to manage that section’s requests, users, forms and handovers.</p></div>
        <small className="wh-auth-credit">Ward 3D · Access control</small>
      </aside>
      <section className="wh-auth-form-shell">
        <div className="wh-auth-form">
          {submitted ? (
            <div className="wh-auth-success">
              <CheckCircle2 size={44} />
              <h2>Account created</h2>
              <p>Your {wardUnit} Super Admin dashboard is ready. Sign in to manage only {wardUnit} requests, forms and records.</p>
              <Link href="/sign-in" className="wh-auth-submit">Go to sign in</Link>
            </div>
          ) : (
            <>
              <p className="wh-auth-kicker">AUTHORIZED ADMIN SIGNUP</p>
              <h2 className="wh-auth-heading">Super Admin signup</h2>
              <p className="wh-auth-intro">Set up the administrator account and its clinical staff identity. The staff ID and role let you take part in handovers as well as administer the system.</p>
              <form className="wh-auth-fields" onSubmit={handleSubmit}>
                <label>Full name<input name="name" required maxLength={120} autoComplete="name" /></label>
                <label>Administrator email<input name="email" required type="email" autoComplete="username" /></label>
                <label>Staff ID<input name="staffNumber" required maxLength={40} autoComplete="off" /></label>
                <label>Clinical role<select name="staffRole" defaultValue="Ward staff"><option>Ward staff</option><option>NIC</option></select></label>
                <label>Section this Super Admin will administer<select name="wardUnit" value={wardUnit} onChange={(event) => setWardUnit(event.target.value)} required>{WARD_UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>
                <p className="wh-auth-intro">This account’s dashboard, requests, forms and records are limited to {wardUnit}. NIC and DSU records remain separate.</p>
                <label>Deployment setup secret<input name="signupSecret" required type="password" autoComplete="off" /></label>
                <label>Create password<input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={12} /></label>
                <label>Confirm password<input required type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={12} /></label>
                <p className="wh-auth-intro">Password: at least 12 characters, upper and lower case, a number and a symbol.</p>
                {error && <p role="alert" className="wh-auth-error">{error}</p>}
                <button type="submit" className="wh-auth-submit" disabled={busy}>{busy ? "Creating account…" : "Create Super Admin account"}</button>
              </form>
              <p className="wh-auth-switch">Already set up? <Link href="/sign-in">Sign in</Link></p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
