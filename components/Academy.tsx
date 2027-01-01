"use client";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import type {Session} from "@supabase/supabase-js";
import {clone,defaultSite,emptyData,type Data,type Role,type Row,type Site} from "../lib/model";
import {configured,supabase,demoRole,setDemoRole,getRole,publicSite,list,dataFor} from "../lib/store";
import {PublicView,Brand} from "./Public";
import {clearDraft} from "../lib/portalDraft";
import Admin,{Attendance,Exams,Homework,TableView,type Run,currency} from "./Admin";
export default function Academy({initialPage="home",initialAdmin="dashboard"}:{initialPage?:string;initialAdmin?:string}){
  const [site,setSite]=useState<Site>(clone(defaultSite)),[notices,setNotices]=useState<Row[]>([]),[data,setData]=useState<Data>(clone(emptyData));
  const [session,setSession]=useState<Session|null>(null),[role,setRole]=useState<Role|null>(null),[ready,setReady]=useState(false),[roleReady,setRoleReady]=useState(false),[loaded,setLoaded]=useState(false),[message,setMessage]=useState(""),[busy,setBusy]=useState(false);
  const running=useRef(false);
  const protectedArea=initialPage==="admin"||initialPage==="portal";
  const loadPublic=useCallback(async()=>{const [s,n]=await Promise.all([publicSite(),list("ea_notices",true)]);setSite(s);setNotices(n.sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))))},[]);
  useEffect(()=>{let alive=true;loadPublic().catch(e=>{if(alive)setMessage("Website data could not load: "+e.message)});return()=>{alive=false}},[loadPublic]);
  useEffect(()=>{
    if(!supabase){setRole(demoRole());setReady(true);setRoleReady(true);return}
    const client=supabase;let active=true;client.auth.getSession().then(({data,error})=>{if(active){if(error)setMessage(error.message);setSession(data.session);setReady(true)}});
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,next)=>{if(active){setSession(next);setReady(true)}});
    return()=>{active=false;subscription.unsubscribe()}
  },[]);
  useEffect(()=>{
    if(!configured||!ready)return;
    let active=true;setRoleReady(false);setRole(null);
    getRole(session).then(r=>{if(active){setRole(r);setRoleReady(true)}}).catch(e=>{if(active){setMessage("Account access could not be verified: "+e.message);setRoleReady(true)}});
    return()=>{active=false}
  },[ready,session]);
  const refresh=useCallback(async()=>{await loadPublic();if(role&&protectedArea){const d=await dataFor(role);setData(d)}},[role,protectedArea,loadPublic]);
  useEffect(()=>{setLoaded(false);setData(clone(emptyData));if(!role||!protectedArea||(initialPage==="admin"&&role!=="admin"))return;let active=true;dataFor(role).then(d=>{if(active){setData(d);setLoaded(true)}}).catch(e=>{if(active){setMessage("Data unavailable: "+e.message);setLoaded(true)}});return()=>{active=false}},[role,protectedArea,initialPage]);
  const run:Run=async(work,success="Saved.")=>{if(running.current)return false;running.current=true;setBusy(true);setMessage("");try{await work();try{await refresh()}catch(e){setMessage("Saved, but refresh failed. Reload the page.");return true}setMessage(success);return true}catch(e){setMessage(e instanceof Error?e.message:"Operation failed.");return false}finally{running.current=false;setBusy(false)}};
  async function logout(){if(session?.user.id)clearDraft(session.user.id);if(supabase){const {error}=await supabase.auth.signOut();if(error){setMessage(error.message);return}}else setDemoRole(null);setRole(null);setData(clone(emptyData));setMessage("Signed out.")}
  const loggedIn=Boolean(configured?session:role);
  const login=<Login admin={initialPage==="admin"} message={message} onLogin={async(email,password)=>{if(!supabase)return;setMessage("");const {error}=await supabase.auth.signInWithPassword({email,password});if(error)setMessage(error.message)}} onDemo={r=>{setDemoRole(r);setRole(r);setMessage("")}}/>;
  const awaiting=!ready||!roleReady;
  const portal=awaiting?<div className="panel">Checking session…</div>:!loggedIn?login:!role?<div className="panel stack"><h2>Account not assigned</h2><p>Ask the administrator to assign your role and student/class access.</p><button className="button secondary" onClick={logout}>Sign out</button></div>:role==="admin"?<div className="panel stack"><h2>Administrator</h2><div className="actions"><Link className="button primary" href="/admin">Open admin software</Link><button className="button secondary" onClick={logout}>Sign out</button></div></div>:!loaded?<p className="panel">Loading portal…</p>:<Portal data={data} role={role} run={run} logout={logout}/>;
  return <>
    {!configured&&<div className="demo-banner" role="note"><strong>DEMO MODE</strong> · Local sample data only. Do not enter real student or payment information.</div>}
    {initialPage==="admin"?(awaiting?<div className="login-shell"><p>Checking session…</p></div>:!loggedIn?<div className="login-shell"><Brand site={site}/>{login}<Link href="/" className="button quiet">← Public website</Link></div>:role!=="admin"?<div className="login-shell"><div className="panel stack"><h1>Administrator access required</h1><p>Your account does not have this permission.</p><div className="actions"><Link className="button primary" href="/portal">User portal</Link><button className="button secondary" onClick={logout}>Sign out</button></div></div></div>:!loaded?<div className="login-shell"><p>Loading administration…</p></div>:<Admin site={site} data={data} section={initialAdmin} run={run} refresh={refresh} logout={logout} user={session?.user.email||"Demo administrator"}/>):<PublicView site={site} notices={notices} page={initialPage} portal={portal}/>}
    {((initialPage==="admin"&&role==="admin")||(initialPage==="portal"&&loggedIn)||(!protectedArea&&message))&&(busy||message)&&<div className="toast" role="status">{busy?"Saving…":message}<button aria-label="Dismiss message" onClick={()=>setMessage("")}>×</button></div>}
  </>
}
function Login({admin,message,onLogin,onDemo}:{admin:boolean;message:string;onLogin:(e:string,p:string)=>Promise<void>;onDemo:(r:Role)=>void}){
  const [busy,setBusy]=useState(false);
  async function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();const f=new FormData(e.currentTarget);setBusy(true);try{await onLogin(String(f.get("email")),String(f.get("password")))}finally{setBusy(false)}}
  return <div className="panel auth-panel stack"><h1>{admin?"Administrator login":"Portal login"}</h1>{configured?<form className="stack" onSubmit={submit}><label>Email<input type="email" name="email" required autoComplete="username"/></label><label>Password<input type="password" name="password" required autoComplete="current-password"/></label><button className="button primary" disabled={busy}>{busy?"Signing in…":"Sign in"}</button></form>:<div className="stack"><p className="muted">Explore the sample system. Demo access is not a real account.</p>{(admin?["admin"]:["student","guardian","teacher","admin"] as Role[]).map(r=><button key={r} className="button secondary" onClick={()=>onDemo(r as Role)}>Open {r} demo</button>)}</div>}{message&&<p role="status" className="feedback">{message}</p>}</div>
}
function Portal({data,role,run,logout}:{data:Data;role:Role;run:Run;logout:()=>Promise<void>}){
  const tabs=role==="teacher"?["Overview","Attendance","Homework","Exams","Routine","Notices"]:["Overview","Attendance","Homework","Results","Routine","Fees","Notices"];
  const [tab,setTab]=useState("Overview"),[studentId,setStudentId]=useState("");
  const pupil=data.students.find(s=>s.id===studentId)||data.students[0];const myRows=role==="teacher"?data.students:pupil?[pupil]:[];
  const attendance=data.attendance.filter(a=>myRows.some(s=>s.id===a.student_id)),present=attendance.filter(a=>a.status==="present"||a.status==="late").length;
  const studentScoped=(r:Row)=>role==="teacher"||r.student_id===pupil?.id, classScoped=(r:Row)=>role==="teacher"||r.class_name===pupil?.class_name;
  return <div className="portal-workspace stack"><div className="page-heading"><div><h1>{role[0].toUpperCase()+role.slice(1)} portal</h1>{pupil&&role!=="teacher"&&<p className="muted">{pupil.full_name} · {pupil.class_name}</p>}</div><div className="actions"><Link href="/portal/setup" className="button secondary">Change password</Link><button className="button secondary" onClick={logout}>Sign out</button></div></div>
    {role!=="teacher"&&data.students.length>1&&<label>Student<select value={pupil?.id||""} onChange={e=>setStudentId(e.target.value)}>{data.students.map(s=><option key={s.id} value={s.id}>{s.full_name}</option>)}</select></label>}
    <div className="tabs">{tabs.map(t=><button className={"tab "+(tab===t?"active":"")} key={t} onClick={()=>setTab(t)}>{t}</button>)}</div>
    {tab==="Overview"&&<div className="metrics"><div className="metric"><span>{role==="teacher"?"Assigned students":"Class"}</span><strong>{role==="teacher"?data.students.length:pupil?.class_name||"—"}</strong></div><div className="metric"><span>Attendance rate</span><strong>{attendance.length?Math.round(present/attendance.length*100)+"%":"—"}</strong></div><div className="metric"><span>Homework</span><strong>{data.ea_homework.filter(classScoped).length}</strong></div></div>}
    {tab==="Attendance"&&(role==="teacher"?<Attendance data={data} run={run} teacher/>:<section className="panel"><TableView head={["Date","Status"]} rows={attendance.map(a=>[a.attendance_date,a.status])}/></section>)}
    {tab==="Homework"&&(role==="teacher"?<Homework data={data} run={run}/>:<section className="panel"><TableView head={["Homework","Due","Instructions"]} rows={data.ea_homework.filter(classScoped).map(r=>[r.title,r.due_date,r.instructions])}/></section>)}
    {tab==="Exams"&&role==="teacher"&&<Exams data={data} run={run}/>}
    {tab==="Results"&&<section className="panel"><TableView head={["Exam","Marks","Remarks"]} rows={data.ea_results.filter(studentScoped).map(r=>[data.ea_exams.find(x=>x.id===r.exam_id)?.title||"Exam",r.marks+" / "+(data.ea_exams.find(x=>x.id===r.exam_id)?.max_marks||"—"),r.remarks])}/></section>}
    {tab==="Routine"&&<section className="panel"><TableView head={["Day","Time","Subject","Class"]} rows={data.ea_routines.filter(classScoped).map(r=>[r.weekday,r.start_time,r.subject,r.class_name])}/></section>}
    {tab==="Fees"&&<section className="panel"><TableView head={["Invoice","Amount","Status","Due"]} rows={data.ea_fees.filter(studentScoped).map(r=>[r.title,currency(r.amount),r.paid?"Paid":"Due",r.due_date])}/></section>}
    {tab==="Notices"&&<section className="panel stack">{data.ea_notices.filter(r=>r.published).map(r=><article key={r.id}><h2>{r.title}</h2><p>{r.body}</p></article>)}{!data.ea_notices.some(r=>r.published)&&<p className="empty">No notices.</p>}</section>}
  </div>
}
