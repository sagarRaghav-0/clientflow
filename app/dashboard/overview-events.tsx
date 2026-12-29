"use client"
import {useEffect,useState} from "react"
import Link from "next/link"
import {CalendarDays,Users,FileText,FolderKanban,Wallet,Activity,ArrowUpRight} from "lucide-react"
type Props={deadlines:{title:string;date:string|null}[]|null;events:{entity:string;action:string;date:string}[]|null}
function stamp(date:string,now:number){
 const time=Date.parse(date)
 if(!Number.isFinite(time)||!now)return date.slice(0,10)
 const diff=Math.max(0,Math.floor((now-time)/60000))
 if(diff<1)return "Just now"
 if(diff<60)return diff+"m ago"
 if(diff<1440)return Math.floor(diff/60)+"h ago"
 return new Date(time).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"})
}
export function OverviewEvents({deadlines,events}:Props){
 const [now,setNow]=useState(0)
 useEffect(()=>{const tick=()=>setNow(Date.now());const first=setTimeout(tick,0);const id=setInterval(tick,60000);return()=>{clearTimeout(first);clearInterval(id)}},[])
 return <div className="cf-events">
 <section className="rounded-2xl border bg-card p-5"><header><h2>Open task deadlines</h2><Link href="/dashboard?view=Projects">Projects <ArrowUpRight size={15}/></Link></header>
 {!deadlines?<p role="alert">Deadlines unavailable.</p>:!deadlines.length?<div className="cf-blank"><CalendarDays size={30}/><strong>No deadlines scheduled</strong><p>Set a due date on a project task to see it here.</p><Link href="/dashboard?view=Projects">Open project board</Link></div>:deadlines.map((t,i)=><div className="cf-event" key={i}><span><CalendarDays size={16}/></span><b>{t.title}</b><time>{t.date}</time></div>)}</section>
 <section className="rounded-2xl border bg-card p-5"><header><h2>Recent activity</h2></header>
 {!events?<p role="alert">Activity unavailable.</p>:!events.length?<p>Your first workspace updates will appear here.</p>:events.map((e,i)=>{
 const name=e.entity.replaceAll("_"," ")
 const kind=/payment|expense/.test(name)?0:/client|lead/.test(name)?1:/invoice|proposal/.test(name)?2:/task|project/.test(name)?3:4
 const Icon=[Wallet,Users,FileText,FolderKanban,Activity][kind]
 return <div className="cf-event" key={i}><span data-kind={kind}><Icon size={16}/></span><b>{name} · {e.action.replaceAll("_"," ")}</b><time dateTime={e.date} title={e.date}>{stamp(e.date,now)}</time></div>
 })}</section></div>
}