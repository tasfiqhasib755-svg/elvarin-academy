import {createClient} from "@supabase/supabase-js";
import type {Session} from "@supabase/supabase-js";
import {clone,demoSite,defaultSite,emptyData,normalizeSite,today,uid,tables} from "./model";
import type {Data,Row,Role,Site,Table} from "./model";
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
export const configured=Boolean(url && key);
export const supabase=configured?createClient(url!,key!,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
const DB_KEY="elvarin-os-demo-v3", ROLE_KEY="elvarin-os-role-v3";
type Demo = {published:Site;draft:Site;data:Data};
function demoSeed():Demo{
  const d=clone(emptyData);
  d.students=[
    {id:"s1",student_id:"ELV-001",full_name:"Sample Student A",class_name:"Class 6",section:"A",roll_number:"01",status:"active",admission_date:today()},
    {id:"s2",student_id:"ELV-002",full_name:"Sample Student B",class_name:"Class 8",section:"A",roll_number:"02",status:"active",admission_date:today()},
    {id:"s3",student_id:"ELV-003",full_name:"Sample Student C",class_name:"Class 10",section:"A",roll_number:"03",status:"active",admission_date:today()}
  ];
  d.attendance=d.students.map((s,i)=>({id:"a"+i,student_id:s.id,attendance_date:today(),status:i===2?"absent":"present"}));
  d.ea_notices=[{id:"n1",title:"Sample admission notice",body:"New admission application preview.",published:true,created_at:new Date().toISOString()}];
  d.ea_batches=[{id:"b1",name:"Class 6",section:"A"},{id:"b2",name:"Class 8",section:"A"},{id:"b3",name:"Class 10",section:"A"}];
  d.ea_teachers=[{id:"t1",full_name:"Sample Teacher",subject:"Mathematics",phone:"",status:"active"}];
  d.ea_fees=[{id:"f1",student_id:"s1",title:"Monthly fee",amount:1200,paid:false,due_date:today()}];
  d.ea_exams=[{id:"e1",title:"Sample weekly test",class_name:"Class 6",exam_date:today(),max_marks:50}];
  d.ea_results=[{id:"r1",exam_id:"e1",student_id:"s1",marks:42,remarks:"Sample result"}];
  d.ea_homework=[{id:"h1",title:"Mathematics practice",class_name:"Class 6",due_date:today(),instructions:"Review chapter 1."}];
  d.ea_routines=[{id:"rr1",class_name:"Class 6",weekday:"Saturday",start_time:"09:00",subject:"Mathematics"}];
  return {published:clone(demoSite),draft:clone(demoSite),data:d};
}
function demo():Demo{
  if(typeof window==="undefined")return demoSeed();
  try{const raw=localStorage.getItem(DB_KEY);if(raw)return JSON.parse(raw)}catch{}
  const d=demoSeed();saveDemo(d);return d;
}
function saveDemo(d:Demo){if(typeof window!=="undefined")localStorage.setItem(DB_KEY,JSON.stringify(d))}
function fail(error:{message?:string}|null){if(error)throw new Error(error.message||"Database request failed")}
export function demoRole():Role|null{if(typeof window==="undefined")return null;return localStorage.getItem(ROLE_KEY) as Role|null}
export function setDemoRole(role:Role|null){if(role)localStorage.setItem(ROLE_KEY,role);else localStorage.removeItem(ROLE_KEY)}
export async function getRole(session:Session|null):Promise<Role|null>{
  if(!supabase)return demoRole();
  if(!session)return null;
  const {data,error}=await supabase.from("ea_profiles").select("role").eq("user_id",session.user.id).maybeSingle();
  fail(error);return data?.role as Role|null;
}
export async function publicSite():Promise<Site>{
  if(!supabase)return normalizeSite(demo().published);
  const {data,error}=await supabase.from("ea_site_public").select("config").eq("id",1).maybeSingle();fail(error);
  return normalizeSite(data?.config||defaultSite);
}
export async function draftSite():Promise<Site>{
  if(!supabase)return normalizeSite(demo().draft);
  const {data,error}=await supabase.from("ea_site_draft").select("config").eq("id",1).maybeSingle();fail(error);
  return data?.config?normalizeSite(data.config):publicSite();
}
export async function saveDraft(site:Site){
  if(!supabase){const d=demo();d.draft=clone(site);saveDemo(d);return}
  const {error}=await supabase.from("ea_site_draft").upsert({id:1,config:site,updated_at:new Date().toISOString()});fail(error);
}
export async function publishSite(site:Site){
  if(!supabase){const d=demo();d.data.ea_site_versions.unshift({id:uid(),config:clone(d.published),created_at:new Date().toISOString()});d.draft=clone(site);d.published=clone(site);saveDemo(d);return}
  const {error}=await supabase.rpc("ea_publish_site",{p_config:site});fail(error);
}
export async function list(table:Table,publicOnly=false):Promise<Row[]>{
  if(!supabase){let rows=clone(demo().data[table]||[]);if(publicOnly&&table==="ea_notices")rows=rows.filter(r=>r.published);return rows}
  const out:Row[]=[];const size=500;
  const order=table==="ea_profiles"?"user_id":table==="ea_student_links"||table==="ea_teacher_classes"?"id":"id";
  for(let i=0;;i+=size){
    let q=supabase.from(table).select("*").order(order).range(i,i+size-1);
    if(publicOnly&&table==="ea_notices")q=q.eq("published",true);
    const {data,error}=await q;fail(error);const items=(data||[]).map((r:any)=>({...r,id:r.id??r.user_id}));
    out.push(...items);if(items.length<size)break;
  }
  return out;
}
export async function dataFor(role:Role):Promise<Data>{
  const allowed:Table[]=role==="admin"?[...tables]:role==="teacher"?["students","attendance","ea_exams","ea_results","ea_homework","ea_routines","ea_notices"]:["students","attendance","ea_exams","ea_results","ea_homework","ea_routines","ea_notices","ea_fees"];
  const next=clone(emptyData);
  await Promise.all(allowed.map(async t=>{next[t]=await list(t)}));
  if(!configured&&role!=="admin"){
    const sample=next.students.find(s=>s.id==="s1")||next.students[0];const selected=sample?[sample]:[],id=selected[0]?.id,cls=selected[0]?.class_name;
    next.students=selected;next.attendance=next.attendance.filter(r=>r.student_id===id);next.ea_fees=next.ea_fees.filter(r=>r.student_id===id);
    next.ea_exams=next.ea_exams.filter(r=>r.class_name===cls);next.ea_results=next.ea_results.filter(r=>r.student_id===id);
    next.ea_homework=next.ea_homework.filter(r=>r.class_name===cls);next.ea_routines=next.ea_routines.filter(r=>r.class_name===cls);next.ea_notices=next.ea_notices.filter(r=>r.published);
  }
  return next;
}
export async function put(table:Table,payload:Record<string,any>,id?:string){
  if(!supabase){const d=demo(),a=d.data[table];if(id){const i=a.findIndex(r=>r.id===id);if(i<0)throw new Error("Record not found");a[i]={...a[i],...payload}}else{const actual=payload.user_id&&table==="ea_profiles"?payload.user_id:uid();a.unshift({id:actual,created_at:new Date().toISOString(),...payload})}saveDemo(d);return}
  if(id){const {data,error}=await supabase.from(table).update(payload).eq(table==="ea_profiles"?"user_id":"id",id).select();fail(error);if(!data?.length)throw new Error("No authorised record updated")}
  else {const {error}=await supabase.from(table).insert(payload);fail(error)}
}
export async function remove(table:Table,id:string){
  if(!supabase){const d=demo();d.data[table]=d.data[table].filter(r=>r.id!==id);saveDemo(d);return}
  const {data,error}=await supabase.from(table).delete().eq(table==="ea_profiles"?"user_id":"id",id).select();fail(error);if(!data?.length)throw new Error("No authorised record removed");
}
export async function submitApplication(payload:Record<string,any>):Promise<string>{
  if(!supabase){const d=demo();const id=uid();d.data.ea_applications.unshift({id,status:"pending",created_at:new Date().toISOString(),...payload});saveDemo(d);return id}
  const {data,error}=await supabase.rpc("ea_submit_application",{p_name:payload.student_name,p_class:payload.class_name,p_guardian:payload.guardian_name,p_phone:payload.guardian_phone,p_email:payload.email||"",p_course:payload.course||""});fail(error);return String(data);
}
export async function approveApplication(id:string){
  if(!supabase){const d=demo(),a=d.data.ea_applications.find(r=>r.id===id);if(!a||a.status!=="pending")throw new Error("Application is not pending");const sid=uid();d.data.students.unshift({id:sid,student_id:"ELV-"+sid.slice(0,8).toUpperCase(),full_name:a.student_name,class_name:a.class_name,guardian_name:a.guardian_name,guardian_phone:a.guardian_phone,email:a.email,status:"active",admission_date:today()});a.status="approved";a.student_uuid=sid;saveDemo(d);return}
  const {error}=await supabase.rpc("ea_approve_application",{p_id:id});fail(error);
}
export async function saveAttendance(date:string,records:{student_id:string;status:string}[]){
  if(!records.length)return;
  if(!supabase){const d=demo();for(const r of records){const a=d.data.attendance.find(x=>x.student_id===r.student_id&&x.attendance_date===date);if(a)a.status=r.status;else d.data.attendance.push({id:uid(),attendance_date:date,...r})}saveDemo(d);return}
  const {error}=await supabase.from("attendance").upsert(records.map(r=>({...r,attendance_date:date})),{onConflict:"student_id,attendance_date"});fail(error);
}
export async function saveResult(exam_id:string,student_id:string,marks:number,remarks:string){
  if(!supabase){const d=demo();const r=d.data.ea_results.find(x=>x.exam_id===exam_id&&x.student_id===student_id);if(r)Object.assign(r,{marks,remarks});else d.data.ea_results.push({id:uid(),exam_id,student_id,marks,remarks});saveDemo(d);return}
  const {error}=await supabase.from("ea_results").upsert({exam_id,student_id,marks,remarks},{onConflict:"exam_id,student_id"});fail(error);
}
export function downloadCSV(name:string,head:string[],rows:any[][]){
  const esc=(v:any)=>{let s=String(v??"");if(/^[\s]*[=+\-@]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'};
  const blob=new Blob(["\uFEFF"+[head,...rows].map(r=>r.map(esc).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const a=document.createElement("a");const u=URL.createObjectURL(blob);a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);
}
