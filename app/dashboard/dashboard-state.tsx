export function WaitPanel({label}:{label:string}){
return <div role="status" className="cf-wait"><span>{label}…</span>
<div aria-hidden="true">{[1,2,3,4,5,6].map(i=><i key={i}/>)}</div></div>
}