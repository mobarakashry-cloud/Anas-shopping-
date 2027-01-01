import 'server-only'
import {getCurrentUser} from './get-current-user'
import {getDbUserByPiUid} from './db'
export async function requireDbUser(){const u:any=await getCurrentUser(); if(!u) return null; const piUid=String(u.uid||u.id||''); if(!piUid) return null; return getDbUserByPiUid(piUid)}
