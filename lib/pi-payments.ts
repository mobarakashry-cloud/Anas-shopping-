import 'server-only'
import {dbRest} from './db'
import {piServerApiKey} from './pi-server-key'
const KEY=()=>piServerApiKey()
export async function piApi(path:string,init:RequestInit={}){if(!KEY()) throw new Error('PI_API_KEY required'); const res=await fetch(`https://api.minepi.com/v2${path}`,{...init,headers:{Authorization:`Key ${KEY()}`,'Content-Type':'application/json',...(init.headers||{})}}); const text=await res.text(); let body:any=null; try{body=text?JSON.parse(text):null}catch{body=text} return {ok:res.ok,status:res.status,body}}
export async function logPaymentEvent(piPaymentId:string,event:string,response:any,paymentId?:string){try{await dbRest('payment_events',{method:'POST',body:JSON.stringify({payment_id:paymentId||null,pi_payment_id:piPaymentId,event,response})})}catch{}}
