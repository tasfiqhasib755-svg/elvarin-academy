export type Role = "admin" | "teacher" | "student" | "guardian";
export type NavItem = { slug: string; label: string; labelBn: string; enabled: boolean; custom?: boolean; body?: string };
export type Course = { id: string; name: string; level: string; subjects: string; description: string; enabled: boolean };
export type Site = {
  name: string; logoText: string; logoImage: string; theme: string; values: string[];
  showValues: boolean; showNotices: boolean; admissionOpen: boolean; contact: string;
  nav: NavItem[]; courses: Course[];
};
export const defaultSite: Site = {
  name: "ELVARIN Academy", logoText: "E", logoImage: "", theme: "#104638",
  values: ["Education", "Life & Learning", "Values", "Awareness", "Righteousness", "Integrity", "Najah"],
  showValues: true, showNotices: true, admissionOpen: true, contact: "",
  nav: [
    {slug:"courses",label:"Courses",labelBn:"কোর্স",enabled:true},
    {slug:"admissions",label:"Admissions",labelBn:"ভর্তি",enabled:true},
    {slug:"notices",label:"Notices",labelBn:"নোটিশ",enabled:true},
    {slug:"portal",label:"Portal login",labelBn:"পোর্টাল লগইন",enabled:true}
  ], courses: []
};
export const demoSite: Site = {...defaultSite, courses:[
  {id:"c1",name:"Junior Academic Foundation",level:"Classes 6–7",subjects:"Mathematics · English · Science",description:"Concepts and guided practice",enabled:true},
  {id:"c2",name:"Academic Progress",level:"Class 8",subjects:"Mathematics · English · Science",description:"Weekly review and assessment",enabled:true},
  {id:"c3",name:"SSC Preparation",level:"Classes 9–10",subjects:"Mathematics · English · Science",description:"Chapter tests and revision",enabled:true}
]};
export type Row = {id:string; [key:string]:any};
export const tables = ["students","attendance","ea_applications","ea_notices","ea_teachers","ea_batches","ea_exams","ea_results","ea_homework","ea_fees","ea_routines","ea_profiles","ea_student_links","ea_teacher_classes","ea_site_versions"] as const;
export type Table = typeof tables[number];
export type Data = Record<Table, Row[]>;
export const emptyData = Object.fromEntries(tables.map(t=>[t,[]])) as unknown as Data;
export const today = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Dhaka",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export const uid = () => globalThis.crypto?.randomUUID?.() ?? (Date.now().toString(36)+"-"+Math.random().toString(36).slice(2));
export const clone = <T,>(x:T):T => JSON.parse(JSON.stringify(x));
export function normalizeSite(raw: unknown): Site {
  if(!raw || typeof raw !== "object") return clone(defaultSite);
  const v = raw as Partial<Site>;
  return {...clone(defaultSite), ...v, theme: /^#[0-9a-f]{6}$/i.test(String(v.theme))?String(v.theme):defaultSite.theme,
    nav: Array.isArray(v.nav)?v.nav:clone(defaultSite.nav), courses:Array.isArray(v.courses)?v.courses:[],
    values:Array.isArray(v.values)?v.values:clone(defaultSite.values)};
}
export const schoolLabel: Record<string,string> = {
  dashboard:"Overview", students:"Students", admissions:"Applications", teachers:"Teachers", batches:"Batches",
  attendance:"Attendance", "attendance/report":"Attendance report", exams:"Exams & results", homework:"Homework",
  routines:"Class routine", fees:"Fees & accounts", notices:"Notices", studio:"Website studio", settings:"Access & settings"
};
