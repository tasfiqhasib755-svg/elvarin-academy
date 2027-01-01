"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const storageKey = "elvarin-private-setup-v2";

// Independent, tab-scoped session so account setup never replaces the
// usual administrator or portal login session. A preview GET does not verify.
function setupClient() {
  const fallback = new Map<string,string>();
  const storage = {
    getItem(k: string) { try { return window.sessionStorage.getItem(k); } catch { return fallback.get(k) || null; } },
    setItem(k: string, v: string) { try { window.sessionStorage.setItem(k,v); } catch { fallback.set(k,v); } },
    removeItem(k: string) { try { window.sessionStorage.removeItem(k); } catch {} fallback.delete(k); }
  };
  return url && key ? createClient(url,key,{auth:{storageKey,storage,persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}}) : null;
}

export default function PortalPassword() {
  const client = useRef<SupabaseClient|null>(null);
  const running = useRef(false);
  const [ready,setReady] = useState(false), [session,setSession] = useState<Session|null>(null);
  const [token,setToken] = useState(""), [email,setEmail] = useState(""), [code,setCode] = useState("");
  const [password,setPassword] = useState(""), [confirmPassword,setConfirmPassword] = useState("");
  const [status,setStatus] = useState(""), [busy,setBusy] = useState(false), [done,setDone] = useState(false);

  async function allowed(c: SupabaseClient, s: Session) {
    const {data,error} = await c.from("ea_profiles").select("role").eq("user_id",s.user.id).maybeSingle();
    return !error && !!data && ["student","guardian","teacher"].includes(data.role);
  }
  useEffect(() => {
    let active = true;
    const c = client.current || setupClient();
    client.current = c;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const supplied = fragment.get("setup_token") || "";
    setToken(supplied);
    if (!c) { setStatus("Account setup is not configured."); setReady(true); return; }
    if (supplied) { setReady(true); return; }
    if (fragment.has("access_token") || fragment.has("error") || window.location.search.includes("error=")) {
      setStatus("This is an old or invalid setup link. Ask ELVARIN for a new link or setup code.");
      window.history.replaceState(window.history.state, "", window.location.pathname);
      setReady(true); return;
    }
    void c.auth.getSession().then(async ({data,error}) => {
      if (active && !error && data.session && await allowed(c,data.session)) setSession(data.session);
    }).catch(() => {}).finally(() => { if(active) setReady(true); });
    return () => { active = false; };
  }, []);

  async function verify(e: FormEvent<HTMLFormElement>, viaLink: boolean) {
    e.preventDefault();
    const c = client.current;
    if (!c || running.current) return;
    if (viaLink ? !token : (!email.trim() || !/^\d{6,12}$/.test(code.trim()))) {
      setStatus("Enter your login email and the complete setup code."); return;
    }
    running.current = true; setBusy(true); setStatus("");
    try {
      const {data,error} = await c.auth.verifyOtp(viaLink
        ? {token_hash:token,type:"recovery"}
        : {email:email.trim(),token:code.trim(),type:"recovery"});
      if (error || !data.session) { setStatus("The link or code is invalid, expired or already used. Ask ELVARIN to reissue access."); return; }
      if (!await allowed(c,data.session)) {
        await c.auth.signOut({scope:"local"});
        setStatus("This account does not have portal access. Contact ELVARIN."); return;
      }
      setSession(data.session); setToken(""); setCode(""); setEmail("");
      window.history.replaceState(window.history.state,"",window.location.pathname);
    } catch { setStatus("Verification could not finish. Check your connection or ask ELVARIN for a new code."); }
    finally { running.current = false; setBusy(false); }
  }
  async function save(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const c = client.current;
    if (!c || !session || running.current) return;
    if (password.length < 12 || password.length > 128 || password !== confirmPassword) {
      setStatus("Use at least 12 characters and enter the same password twice."); return;
    }
    running.current = true; setBusy(true); setStatus("");
    try {
      if (!await allowed(c,session)) { setStatus("Portal permission could not be verified. Contact ELVARIN."); return; }
      const {error} = await c.auth.updateUser({password});
      if (error) { setStatus("Password could not be saved. Check the password policy, or ask for a new setup code."); return; }
      setDone(true); setPassword(""); setConfirmPassword(""); setSession(null);
      await c.auth.signOut({scope:"local"});
    } catch { setStatus("Password service is temporarily unavailable."); }
    finally { running.current = false; setBusy(false); }
  }
  return <main className="login-shell"><div className="panel auth-panel stack">
    <h1>ELVARIN account setup</h1>
    {done ? <><p>Your password has been saved. Sign in with your email and new password.</p><Link href="/portal" className="button primary">Open portal login</Link></>
      : !ready ? <p>Loading secure account setup…</p>
      : session ? <form className="stack" onSubmit={save}>
        <p>Set a password for <strong>{session.user.email || "your account"}</strong>. Make sure this is your own account.</p>
        <label>New password (at least 12 characters)<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label>
        <label>Confirm password<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)}/></label>
        <button className="button primary" disabled={busy}>{busy?"Saving…":"Set password"}</button>
        <button type="button" className="button secondary" disabled={busy} onClick={async()=>{ await client.current?.auth.signOut({scope:"local"});setSession(null);setPassword("");setConfirmPassword(""); }}>Cancel setup</button>
      </form>
      : <>
        {token && <form className="stack" onSubmit={e=>verify(e,true)}><p>Continue only if ELVARIN sent this private link to you. Verification is single-use.</p><button disabled={busy} className="button primary">{busy?"Verifying…":"Verify setup link"}</button></form>}
        <form className="stack" onSubmit={e=>verify(e,false)}>
          <h2>{token?"Or use a setup code":"Verify your setup code"}</h2>
          <p>Enter your login email and the private code provided by the ELVARIN administrator.</p>
          <label>Login email<input required type="email" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label>
          <label>Setup code<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6,12}" value={code} onChange={e=>setCode(e.target.value)} /></label>
          <button disabled={busy} className="button secondary">{busy?"Verifying…":"Verify code"}</button>
        </form>
        <Link href="/portal" className="button quiet">Back to portal login</Link>
      </>}
    {status && <p role="status" className="feedback">{status}</p>}
  </div></main>
}
