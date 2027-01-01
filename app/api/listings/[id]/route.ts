import {NextResponse} from 'next/server'
import {dbRest} from '@/lib/db'
export async function GET(_:Request,{params}:{params:Promise<{id:string}>}){const {id}=await params; const rows=await dbRest(`listings?id=eq.${encodeURIComponent(id)}&select=*,listing_media(url,position)`); if(!rows?.[0]) return NextResponse.json({error:'not found'},{status:404}); return NextResponse.json({listing:rows[0]})}
