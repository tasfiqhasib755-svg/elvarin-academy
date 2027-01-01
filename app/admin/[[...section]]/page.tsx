import Academy from "../../../components/Academy";
export default async function Page({params}:{params:Promise<{section?:string[]}>}){const {section}=await params;return <Academy initialPage="admin" initialAdmin={section?.join("/")||"dashboard"}/>}
