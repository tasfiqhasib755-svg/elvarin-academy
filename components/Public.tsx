"use client";
import Link from "next/link";
import {useState,type FormEvent,type CSSProperties,type ReactNode} from "react";
import {defaultSite,type Row,type Site} from "../lib/model";
import {configured,submitApplication} from "../lib/store";
export const icon:Record<string,string>={home:"⌂",courses:"▤",admissions:"✎",notices:"◉",portal:"↗",dashboard:"▦",students:"◎",teachers:"♧",batches:"▥",attendance:"✓","attendance/report":"▧",exams:"▣",homework:"▤",routines:"◷",fees:"৳",studio:"◫",settings:"⚙"};
export function Brand({site,large=false}:{site:Site;large?:boolean}){
  return <div className={"brand "+(large?"brand-large":"")}><span className="brand-mark">{site.logoImage?<img src={site.logoImage} alt="" />:site.logoText||"E"}</span>{!large&&<span className="brand-name">{site.name}</span>}</div>
}
export function PublicView({site=defaultSite,notices=[],page="home",navigate,preview=false,portal}:{site?:Site;notices?:Row[];page?:string;navigate?:(p:string)=>void;preview?:boolean;portal?:ReactNode}){
  const [lang,setLang]=useState<"en"|"bn">("en");
  const [status,setStatus]=useState("");const [busy,setBusy]=useState(false);
  const t=(en:string,bn:string)=>lang==="en"?en:bn;
  const nav=site.nav.filter(n=>n.enabled),active=nav.find(n=>n.slug===page);
  const enabled=(slug:string)=>nav.some(n=>n.slug===slug);
  const label=(n:{label:string;labelBn:string})=>lang==="bn"?(n.labelBn||n.label):n.label;
  const go=(slug:string,children:ReactNode,style="button secondary",key?:string)=>{
    const href=slug==="home"?"/":"/"+slug;
    return navigate?<button key={key} type="button" className={style} onClick={()=>navigate(slug)}>{children}</button>:<Link key={key} className={style} href={href}>{children}</Link>
  };
  async function apply(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(preview){setStatus(t("Preview only — application was not submitted.","শুধু প্রিভিউ — আবেদন জমা হয়নি।"));return}
    const form=e.currentTarget;const values=Object.fromEntries(new FormData(form));setBusy(true);setStatus("");
    try{const id=await submitApplication(values);setStatus(t("Application received. Reference: ","আবেদন জমা হয়েছে। রেফারেন্স: ")+id);form.reset()}catch(err){setStatus(err instanceof Error?err.message:"Could not submit application")}finally{setBusy(false)}
  }
  const style={"--brand":site.theme} as CSSProperties;
  const current=page==="home"||page==="portal"||active?page:"not-found";
  return <div className={"public-site "+(preview?"in-preview":"")} style={style}>
    <header className="public-header">
      {go("home",<Brand site={site}/>,"brand-link")}
      <nav aria-label="Main menu">
        {go("home",t("Home","হোম"),"nav-link "+(page==="home"?"active":""))}
        {nav.map(n=>go(n.slug,label(n),"nav-link "+(page===n.slug?"active":""),n.slug))}
      </nav>
      <div className="header-actions"><button className="button quiet" type="button" onClick={()=>setLang(lang==="en"?"bn":"en")}>{lang==="en"?"বাংলা":"EN"}</button>{!preview&&<Link href="/admin" className="button secondary admin-link">Admin</Link>}</div>
    </header>
    <main className="public-main">
      {current==="home"&&<>
        <section className="home-core" aria-label={site.name}>
          <Brand site={site} large/>
          <h1>{site.name}</h1>
          {site.showValues&&<div className="values">{site.values.filter(Boolean).map((v,i)=><span key={i}><strong>{v.charAt(0)}</strong><span>{v}</span></span>)}</div>}
        </section>
        <div className="action-grid">{nav.map(n=>go(n.slug,<><span className="tile-icon" aria-hidden="true">{icon[n.slug]||"→"}</span><strong>{label(n)}</strong><span className="tile-arrow" aria-hidden="true">→</span></>,"action-tile",n.slug))}</div>
        {site.showNotices&&enabled("notices")&&notices.length>0&&<section className="panel notice-panel"><div className="row"><h2>{t("Notices","নোটিশ")}</h2>{go("notices",t("View all","সব দেখুন"),"button quiet")}</div>{notices.slice(0,2).map(n=><div className="notice-line" key={n.id}><span>{n.title}</span><span className="muted">{n.created_at?.slice(0,10)}</span></div>)}</section>}
      </>}
      {current==="courses"&&<><div className="page-heading"><h1>{active?label(active):t("Courses","কোর্স")}</h1></div><div className="course-grid">{site.courses.filter(c=>c.enabled).map(c=><article className="panel course" key={c.id}><span className="muted">{c.level}</span><h2>{c.name}</h2><p>{c.subjects}</p>{c.description&&<p className="muted">{c.description}</p>}{enabled("admissions")&&site.admissionOpen&&go("admissions",t("Apply","আবেদন করুন"),"button primary")}</article>)}</div>{!site.courses.some(c=>c.enabled)&&<div className="empty">{t("No published courses.","কোনো প্রকাশিত কোর্স নেই।")}</div>}</>}
      {current==="admissions"&&<section className="form-page"><div className="page-heading"><h1>{t("Online admission","অনলাইন ভর্তি")}</h1></div>{!site.admissionOpen?<p className="panel">{t("Admissions are currently closed.","ভর্তি বর্তমানে বন্ধ।")}</p>:<form className="panel stack" onSubmit={apply}>
        <div className="field-grid"><label>{t("Student name","শিক্ষার্থীর নাম")}<input name="student_name" required maxLength={120} autoComplete="name"/></label><label>{t("Class","শ্রেণি")}<input name="class_name" required maxLength={60} placeholder={t("Class 8","অষ্টম শ্রেণি")}/></label><label>{t("Guardian name","অভিভাবকের নাম")}<input name="guardian_name" required maxLength={120}/></label><label>{t("Guardian phone","অভিভাবকের ফোন")}<input name="guardian_phone" required type="tel" minLength={7} maxLength={25} autoComplete="tel"/></label><label>{t("Course (optional)","কোর্স (ঐচ্ছিক)")}<select name="course"><option value="">{t("Select course","কোর্স নির্বাচন")}</option>{site.courses.filter(c=>c.enabled).map(c=><option key={c.id}>{c.name}</option>)}</select></label><label>{t("Email (optional)","ইমেইল (ঐচ্ছিক)")}<input name="email" type="email" maxLength={150}/></label></div>
        <label className="check"><input type="checkbox" required/>{t("I agree to the use of this information for admission processing.","ভর্তি প্রক্রিয়ার জন্য তথ্য ব্যবহারে সম্মত।")}</label>
        {!configured&&!preview&&<small className="muted">Demo only. Do not enter real personal information.</small>}
        <button className="button primary" disabled={busy}>{busy?t("Submitting…","জমা হচ্ছে…"):t("Submit application","আবেদন জমা দিন")}</button>{status&&<div className="feedback" role="status">{status}</div>}
      </form>}</section>}
      {current==="notices"&&<><div className="page-heading"><h1>{t("Notices","নোটিশ")}</h1></div>{notices.length?notices.map(n=><article className="panel notice" key={n.id}><time className="muted">{n.created_at?.slice(0,10)}</time><h2>{n.title}</h2>{n.body&&<p className="prewrap">{n.body}</p>}</article>):<p className="empty">{t("No notices published.","কোনো নোটিশ নেই।")}</p>}</>}
      {current==="portal"&&(portal||<div className="panel form-page"><h1>{t("Portal login","পোর্টাল লগইন")}</h1><label>{t("Email","ইমেইল")}<input type="email" placeholder="name@example.com" disabled={preview}/></label><label>{t("Password","পাসওয়ার্ড")}<input type="password" disabled={preview}/></label><button className="button primary" type="button" disabled={preview}>Sign in</button></div>)}
      {active?.custom&&<article className="panel custom-page"><h1>{label(active)}</h1><p className="prewrap">{active.body}</p></article>}
      {current==="not-found"&&<section className="panel"><h1>Page not available</h1>{go("home","Return home")}</section>}
    </main><footer className="public-footer"><span>© {new Date().getFullYear()} {site.name}</span>{site.contact&&<span>{site.contact}</span>}</footer>
  </div>
}
