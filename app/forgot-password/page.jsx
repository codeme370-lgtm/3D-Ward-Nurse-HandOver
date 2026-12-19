"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckCircle2, HeartPulse } from "lucide-react";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState("lookup");
  const [email, setEmail] = useState("");
  const [staffNumber, setStaffNumber] = useState("");
  const [identity, setIdentity] = useState(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function findAccount(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset/challenge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, staffNumber }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to verify your account.");
      setIdentity(data.identity);
      setStep("confirm");
    } catch (lookupError) {
      setError(lookupError.message);
    } finally {
      setBusy(false);
    }
  }

  async function rejectIdentity() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset/challenge", { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to restart password reset.");
      setIdentity(null);
      setStep("lookup");
    } catch (resetError) {
      setError(resetError.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmIdentity() {
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset/challenge", { method: "PATCH" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to confirm your identity.");
      setStep("new-password");
    } catch (confirmError) {
      setError(confirmError.message);
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/auth/password-reset/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, confirmPassword }),
      });
      const data = await response.json();
      if (!response.ok) {
        if (response.status === 401) {
          await fetch("/api/auth/password-reset/challenge", { method: "DELETE" });
          setIdentity(null);
          setStep("lookup");
        }
        throw new Error(data.error || "Unable to reset your password.");
      }
      setPassword("");
      setConfirmPassword("");
      setStep("complete");
    } catch (resetError) {
      setError(resetError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="wh-auth-page">
      <aside className="wh-auth-visual">
        <div className="wh-auth-trust"><HeartPulse size={21} /><span><strong>Barts Health</strong><small>NHS Trust · Ward 3D</small></span></div>
        <div className="wh-auth-title">
          <h1>3D NURSE IN CHARGE</h1>
          <h2>Safety Briefing &amp; Handover</h2>
          <p>Reset your Ward 3D password using your registered email address and staff ID.</p>
        </div>
        <small className="wh-auth-credit">Ward 3D · Account security</small>
      </aside>

      <section className="wh-auth-form-shell">
        <div className="wh-auth-form">
          {step === "complete" ? (
            <div className="wh-auth-success">
              <CheckCircle2 size={44} />
              <h2>Password updated</h2>
              <p>Your password has been changed. Sign in with your new password.</p>
              <Link href="/sign-in" className="wh-auth-submit">Return to sign in</Link>
            </div>
          ) : (
            <>
              <p className="wh-auth-kicker">ACCOUNT SECURITY</p>
              <h2 className="wh-auth-heading">Reset password</h2>
              {step === "lookup" && (
                <>
                  <p className="wh-auth-intro">Enter the email address and staff ID registered to your account.</p>
                  <form className="wh-auth-fields" onSubmit={findAccount}>
                    <label>Email address
                      <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                    </label>
                    <label>Staff ID
                      <input autoComplete="off" value={staffNumber} onChange={(event) => setStaffNumber(event.target.value)} required maxLength={40} />
                    </label>
                    {error && <p role="alert" className="wh-auth-error">{error}</p>}
                    <button type="submit" className="wh-auth-submit" disabled={busy}>{busy ? "Checking account…" : "Continue"}</button>
                  </form>
                </>
              )}

              {step === "confirm" && identity && (
                <section className="wh-password-reset-identity" aria-labelledby="wh-password-reset-confirm-title">
                  <p id="wh-password-reset-confirm-title" className="wh-auth-intro">Is this you?</p>
                  <dl>
                    <div><dt>Name</dt><dd>{identity.name}</dd></div>
                    <div><dt>Role</dt><dd>{identity.role}</dd></div>
                  </dl>
                  {error && <p role="alert" className="wh-auth-error">{error}</p>}
                  <div className="wh-password-reset-actions">
                    <button type="button" className="wh-auth-submit" onClick={confirmIdentity} disabled={busy}>{busy ? "Confirming…" : "Yes, this is me"}</button>
                    <button type="button" className="wh-button secondary" onClick={rejectIdentity} disabled={busy}>No, go back</button>
                  </div>
                </section>
              )}

              {step === "new-password" && (
                <>
                  <p className="wh-auth-intro">Choose a new password with at least 12 characters, upper and lower case, a number, and a symbol.</p>
                  <form className="wh-auth-fields" onSubmit={resetPassword}>
                    <label>New password
                      <span className="wh-password-field"><input type={showPasswords ? "text" : "password"} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength={12} /><button type="button" onClick={() => setShowPasswords((visible) => !visible)}>{showPasswords ? "Hide" : "Show"}</button></span>
                    </label>
                    <label>Confirm new password
                      <input type={showPasswords ? "text" : "password"} autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required minLength={12} />
                    </label>
                    {error && <p role="alert" className="wh-auth-error">{error}</p>}
                    <button type="submit" className="wh-auth-submit" disabled={busy}>{busy ? "Updating password…" : "Update password"}</button>
                  </form>
                </>
              )}
              <p className="wh-auth-switch"><Link href="/sign-in">Back to sign in</Link></p>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
