"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, getRole } from "../lib/store";

export default function PortalPassword() {
  const [session, setSession] = useState<Session|null>(null), [ready, setReady] = useState(false);
  const [password, setPassword] = useState(""), [confirmPassword, setConfirmPassword] = useState("");
  const [authorized, setAuthorized] = useState<boolean|null>(null);
  const [status, setStatus] = useState(""), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    const client = supabase; let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, next) => {
      if(active) { setSession(next); setReady(true); }
    });
    client.auth.getSession().then(({ data, error }) => {
      if(active){ setSession(data.session);setReady(true);if(error)setStatus("The link may be invalid or expired. Ask ELVARIN for a new one."); }
    });
    return () => {active=false;subscription.unsubscribe();};
  }, []);
  useEffect(() => {
    let active=true;setAuthorized(null);
    if (!session) {setAuthorized(false);return;}
    getRole(session).then(role=>{if(active)setAuthorized(role==="student"||role==="guardian"||role==="teacher");}).catch(()=>{if(active)setAuthorized(false);});
    return ()=>{active=false;};
  }, [session]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !session || !authorized || busy) return;
    if (password.length < 12 || password.length > 128 || password !== confirmPassword) {setStatus("Use at least 12 characters and enter the same password twice.");return;}
    setBusy(true);setStatus("");
    try {
      const {error} = await supabase.auth.updateUser({password});
      if(error) { setStatus("Password could not be saved. The link may have expired or the password may not meet the policy.");return; }
      setDone(true);setPassword("");setConfirmPassword("");
      await supabase.auth.signOut({scope:"local"});
    } catch {setStatus("Password service is temporarily unavailable. Try again.");}
    finally {setBusy(false);}
  }
  return <main className="login-shell"><div className="panel auth-panel stack"><h1>ELVARIN account setup</h1>
    {done ? <><p>Your password has been saved. Sign in with your own email and new password.</p><Link href="/portal" className="button primary">Open portal login</Link></>
      : !ready ? <p>Checking the secure link…</p>
      : !session ? <><p>This setup link is missing or has expired. Ask the administrator for a new private link.</p><Link href="/portal" className="button secondary">Back to login</Link></>
      : authorized===null ? <p>Checking account access…</p> : !authorized ? <><p>This account is not a student, guardian or teacher portal account. Open your own private setup link in a separate browser session.</p><Link href="/portal" className="button secondary">Back to portal</Link></> : <form className="stack" onSubmit={save}><p>Set a password for <strong>{session.user.email || "your account"}</strong>. Make sure this is your account.</p><label>New password (at least 12 characters)<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm password<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label><button className="button primary" disabled={busy}>{busy?"Saving…":"Set password"}</button><Link href="/portal" className="button quiet">Cancel</Link></form>}
    {status && <p className="feedback" role="status">{status}</p>}
  </div></main>;
}
