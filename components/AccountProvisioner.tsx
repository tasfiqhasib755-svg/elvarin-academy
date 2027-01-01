"use client";
import { useEffect, useState, type FormEvent } from "react";
import { supabase, configured } from "../lib/store";
import type { Data, Row } from "../lib/model";
import type { Run } from "./Admin";
import { loadDraft, saveDraft, clearDraft } from "../lib/portalDraft";

type PortalRole = "student" | "guardian" | "teacher";
type Activation = { email: string; action_link: string; setup_code: string };

export default function AccountProvisioner({ data, run }: { data: Data; run: Run }) {
  const [role, setRole] = useState<PortalRole>("student"), [studentId, setStudentId] = useState(""), [className, setClassName] = useState("");
  const [name, setName] = useState(""), [email, setEmail] = useState(""), [confirmed, setConfirmed] = useState(false);
  const [activation, setActivation] = useState<Activation | null>(null), [copied, setCopied] = useState(false), [busy, setBusy] = useState(false);
  const [draftOwner, setDraftOwner] = useState<string | null>(null);
  const [resetId, setResetId] = useState(""), [resetConfirmed, setResetConfirmed] = useState(false);
  const students = data.students.filter(s => s.status === "active"), classes = [...new Set([...data.students.map(s => s.class_name), ...data.ea_batches.map(b => b.name)].filter((c): c is string => typeof c === "string" && c.trim().length > 0))].sort();
  const existing = data.ea_profiles.filter(p => ["student", "guardian", "teacher"].includes(p.role));
  function assignStudent(id: string, selectedRole: PortalRole = role) {
    setStudentId(id);
    const student = students.find(s => s.id === id);
    if (student && selectedRole !== "teacher") {
      setName(selectedRole === "guardian" ? student.guardian_name || "" : student.full_name || "");
      setEmail(selectedRole === "student" ? student.email || "" : "");
    }
    setConfirmed(false);
  }
  useEffect(() => {
    let active = true;
    const requested = new URLSearchParams(window.location.search).get("student");
    const requestedStudent = data.students.find(s => s.id === requested && s.status === "active");
    if (supabase) void supabase.auth.getSession().then(({data: authData, error}) => {
      if (!active || error || !authData.session) return;
      const owner = authData.session.user.id;
      const draft = loadDraft(owner);
      if (draft && (!requestedStudent || draft.studentId === requestedStudent.id)) {
        setRole(draft.role); setStudentId(draft.studentId); setClassName(draft.className);
        setName(draft.name); setEmail(draft.email);
      } else if (requestedStudent) {
        setStudentId(requestedStudent.id); setName(requestedStudent.full_name || ""); setEmail(requestedStudent.email || "");
      }
      setConfirmed(false); setDraftOwner(owner);
    }).catch(() => {});
    return () => { active = false; };
    // Restore only on first opening this form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (draftOwner) saveDraft(draftOwner, { role, studentId, className, name, email });
  }, [draftOwner, role, studentId, className, name, email]);
  async function requestAccount(body: Record<string, unknown>): Promise<Activation> {
    if (!supabase) throw new Error("Account creation is available only with the live database.");
    const { data: authData, error } = await supabase.auth.getSession();
    if (error || !authData.session) throw new Error("Sign in again as administrator.");
    const result = await fetch("/api/admin/portal-accounts", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + authData.session.access_token }, body: JSON.stringify(body), cache: "no-store" });
    const payload = await result.json().catch(() => ({}));
    if (!result.ok || typeof payload.action_link !== "string" || typeof payload.email !== "string") throw new Error(payload.error || "Account service could not complete the request.");
    return { email: payload.email, action_link: payload.action_link, setup_code: typeof payload.setup_code === "string" ? payload.setup_code : "" };
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy || !confirmed) return;
    setBusy(true); setActivation(null); setCopied(false);
    try {
      const ok = await run(async () => { setActivation(await requestAccount({ action: "create", role, display_name: name.trim(), email: email.trim(), student_id: studentId, class_name: className, authorized_recipient: confirmed })); }, "Portal account created and assigned.");
      if (ok) { if (draftOwner) clearDraft(draftOwner); setName(""); setEmail(""); setStudentId(""); setClassName(""); setConfirmed(false); }
    } finally { setBusy(false); }
  }
  async function reset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (busy || !resetConfirmed || !resetId) return;
    if (!confirm("Generate a private password setup link for this account? The link grants access; share it only with the verified recipient.")) return;
    setBusy(true); setActivation(null); setCopied(false);
    try { await run(async () => { setActivation(await requestAccount({ action: "reset", user_id: resetId, authorized_recipient: resetConfirmed })); }, "Private setup link prepared."); setResetConfirmed(false); }
    finally { setBusy(false); }
  }
  async function copyLink() {
    if (!activation) return;
    try { await navigator.clipboard.writeText(activation.action_link); setCopied(true); } catch { setCopied(false); }
  }
  if (!configured) return <section className="panel stack"><h2>Portal accounts</h2><p className="muted">Connect the live database before creating accounts.</p></section>;
  return <section className="panel stack">
    <div><h2>Create portal account</h2><p className="muted">Create a student, guardian or teacher login and assign access in one step. No Supabase dashboard needed. Unfinished form fields are saved for 30 minutes in this browser tab; verification must be checked again after reload.</p></div>
    <form className="stack" onSubmit={create}>
      <div className="field-grid">
        <label>Account type<select value={role} onChange={e => {const next=e.target.value as PortalRole;setRole(next);setConfirmed(false);setName("");setEmail("");if(next!=="teacher"&&studentId)assignStudent(studentId,next);}}><option value="student">Student</option><option value="guardian">Guardian</option><option value="teacher">Teacher</option></select></label>
        {role === "teacher" ? <label>Assigned class<select required value={className} onChange={e=>{setClassName(e.target.value);setConfirmed(false);}}><option value="">Select class</option>{classes.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
          : <label>Linked student<select required value={studentId} onChange={e=>assignStudent(e.target.value)}><option value="">Select active student</option>{students.map((s:Row)=><option key={s.id} value={s.id}>{s.full_name} · {s.student_id}</option>)}</select></label>}
        <label>Display name<input required maxLength={100} value={name} onChange={e=>{setName(e.target.value);setConfirmed(false);}}/></label>
        <label>Login email<input required type="email" maxLength={150} value={email} onChange={e=>{setEmail(e.target.value);setConfirmed(false);}}/></label>
      </div>
      <label className="check"><input type="checkbox" required checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I verified the intended recipient and their assigned access.</label>
      <button className="button primary" disabled={busy || !confirmed}>{busy ? "Working…" : "Create account & setup link"}</button>
    </form>
    {activation && <div className="edit-item stack" role="status"><h3>Private password setup link</h3><p className="muted">Recipient: {activation.email}. This link gives access to the account. Send it privately to this person only. Do not post it or share a screenshot. It is time-limited and should be used promptly. The recipient must open the link and press Verify setup link.</p><textarea aria-label="Private setup link" readOnly rows={3} value={activation.action_link} onFocus={e=>e.currentTarget.select()}/><div className="actions"><button className="button primary" type="button" onClick={copyLink}>{copied?"Copied":"Copy private link"}</button><button className="button secondary" type="button" onClick={()=>{setActivation(null);setCopied(false);}}>Hide link</button></div>{activation.setup_code && <div className="stack"><label>Private setup code<input readOnly value={activation.setup_code} onFocus={e=>e.currentTarget.select()}/></label><p className="muted">If the link does not work, send this code privately instead. The recipient can open the setup page, enter their login email and code, and verify. Both methods use the same single-use credential.</p><a href="/portal/setup" target="_blank" rel="noreferrer">Open setup page (no private credential)</a></div>}<p className="muted">If copying is unavailable, select and copy the entire link manually. No email was sent automatically.</p></div>}
    <div className="edit-item stack"><h3>Reissue access link</h3><p className="muted">For a verified non-admin account that needs a new password setup link.</p><form className="stack" onSubmit={reset}><label>Existing portal account<select value={resetId} required onChange={e=>{setResetId(e.target.value);setResetConfirmed(false);}}><option value="">Select account</option>{existing.map(p=><option key={p.id} value={p.user_id}>{p.display_name} · {p.role}</option>)}</select></label><label className="check"><input type="checkbox" required checked={resetConfirmed} onChange={e=>setResetConfirmed(e.target.checked)}/> I verified the recipient's identity.</label><button disabled={busy||!resetConfirmed} className="button secondary">Generate new private link</button></form></div>
  </section>;
}
