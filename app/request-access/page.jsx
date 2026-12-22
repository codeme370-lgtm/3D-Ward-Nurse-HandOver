"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, HeartPulse } from "lucide-react";
import { WARD_UNITS } from "@/lib/wardUnits";

export default function RequestAccessPage() {
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [approvers, setApprovers] = useState([]);
  const [approversLoading, setApproversLoading] = useState(true);
  const [wardUnit, setWardUnit] = useState("NIC");

  useEffect(() => {
    let active = true;

    async function loadApprovers() {
      setApproversLoading(true);
      setApprovers([]);
      setError("");
      try {
        const response = await fetch(`/api/ward/access-requests/approvers?unit=${wardUnit}`, { cache: "no-store" });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Unable to load Super Admin approvers.");
        if (active) {
          setApprovers(data.approvers || []);
          if (!data.approvers?.length) setError("No active Super Admins are available to approve access requests.");
        }
      } catch (loadError) {
        if (active) setError(loadError.message);
      } finally {
        if (active) setApproversLoading(false);
      }
    }

    loadApprovers();
    return () => {
      active = false;
    };
  }, [wardUnit]);

  const passwordRules = [
    { label: "12+ characters", passed: password.length >= 12 },
    { label: "Upper & lower case", passed: /[a-z]/.test(password) && /[A-Z]/.test(password) },
    { label: "A number", passed: /\d/.test(password) },
    { label: "A symbol", passed: /[^A-Za-z0-9]/.test(password) },
  ];

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") || "").trim();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      const response = await fetch("/api/ward/access-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          staffNumber: formData.get("staffNumber"),
          email,
          role: formData.get("role"),
          wardUnit: formData.get("wardUnit"),
          approverUserId: formData.get("approverUserId"),
          password,
          confirmPassword,
          trainingCompleted: formData.get("trainingCompleted") === "on",
          confidentialityAccepted: formData.get("confidentialityAccepted") === "on",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit your access request.");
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
        <div className="wh-auth-title"><h1>WARD 3D HANDOVER</h1><h2>NIC and DSU Safety Briefing &amp; Handover</h2><p>Choose your clinical section. The Super Admin for that section will review your request.</p><div className="wh-wecare-mini">{["W", "E", "C", "A", "R", "E"].map((item, index) => <span key={index}>{item}</span>)}</div></div>
        <small className="wh-auth-credit">Created by Theresa Nkansah · WECARE values</small>
      </aside>

      <section className="wh-auth-form-shell">
        <div className="wh-auth-form">
            <div className="wh-auth-steps"><span /><span /><span /></div>
            {submitted ? (
              <div className="wh-auth-success">
                <CheckCircle2 size={44} />
                <h2>Request submitted</h2>
                <p>Your request is pending review by the Super Admin you selected. You can sign in after it is approved.</p>
                <Link href="/sign-in" className="wh-auth-submit">Return to sign in</Link>
              </div>
            ) : (
              <>
                <p className="wh-auth-kicker">ACCESS REQUEST</p>
                <h2 className="wh-auth-heading">Request access</h2>
                <p className="wh-auth-intro">The Super Admin you select must approve your request before you can sign in.</p>
                <form className="wh-auth-fields" onSubmit={handleSubmit}>
                  <div className="wh-auth-grid">
                    <label>Full name
                      <input name="name" required autoComplete="name" placeholder="As on your Trust ID" />
                    </label>
                    <label>Staff number
                      <input name="staffNumber" required placeholder="e.g. 123456" />
                    </label>
                  </div>
                  <label>Email address
                    <input type="email" name="email" required autoComplete="email" placeholder="name@nhs.net" />
                  </label>
                  <div className="wh-auth-grid">
                    <label>Role requested
                      <select name="role" required defaultValue="Ward staff">
                        <option value="Ward staff">Ward staff</option>
                        <option value="NIC">NIC</option>
                        <option value="Ward manager">Ward manager</option>
                      </select>
                    </label>
                    <label>Clinical section
                      <select name="wardUnit" value={wardUnit} onChange={(event) => setWardUnit(event.target.value)} required>
                        {WARD_UNITS.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                      </select>
                    </label>
                  </div>
                  <label>{wardUnit} Super Admin approver
                    <select key={wardUnit} name="approverUserId" required defaultValue="" disabled={approversLoading || approvers.length === 0}>
                      <option value="" disabled>{approversLoading ? `Loading ${wardUnit} Super Admins…` : approvers.length ? `Select a ${wardUnit} Super Admin` : `No active ${wardUnit} Super Admins available`}</option>
                      {approvers.map((approver) => <option key={approver.id} value={approver.id}>{approver.name}</option>)}
                    </select>
                  </label>
                  <div className="wh-auth-grid">
                    <label>Create password
                      <span className="wh-password-field"><input type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" placeholder="At least 12 characters" required /><button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? "Hide" : "Show"}</button></span>
                    </label>
                    <label>Confirm password
                      <input type={showPassword ? "text" : "password"} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" placeholder="Re-enter password" required />
                    </label>
                  </div>
                  <div className="wh-password-rules">{passwordRules.map((rule) => <span className={rule.passed ? "passed" : ""} key={rule.label}>{rule.label}</span>)}</div>
                  <label className="wh-auth-checkbox"><input type="checkbox" name="trainingCompleted" required /><span>I have completed Trust information governance (IG) training.</span></label>
                  <label className="wh-auth-checkbox"><input type="checkbox" name="confidentialityAccepted" required /><span>I will keep patient information confidential and follow the Trust acceptable use policy.</span></label>
                  {error && <p role="alert" className="wh-auth-error">{error}</p>}
                  <button type="submit" className="wh-auth-submit" disabled={busy || approversLoading || approvers.length === 0}>{busy ? "Submitting request…" : "Request access"}</button>
                </form>
                <p className="wh-auth-switch">Already have an account? <Link href="/sign-in">Sign in</Link></p>
              </>
            )}
        </div>
      </section>
    </main>
  );
}
