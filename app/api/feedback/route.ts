import {NextResponse} from 'next/server'
import {dbRest} from '@/lib/db'
import {requireDbUser} from '@/lib/require-user'
import {checkSameOrigin} from '@/lib/csrf'
export async function POST(req:Request){if(!checkSameOrigin(req).ok) return NextResponse.json({error:'forbidden origin'},{status:403}); const user=await requireDbUser(); const b=await req.json(); if(!['complaint','suggestion'].includes(b.kind)||!b.body?.trim()) return NextResponse.json({error:'kind/body'},{status:400}); const rows=await dbRest('feedback',{method:'POST',body:JSON.stringify({kind:b.kind,user_id:user?.id||null,subject:b.subject||null,body:b.body.trim()})}); return NextResponse.json({feedback:rows[0]},{status:201})}
