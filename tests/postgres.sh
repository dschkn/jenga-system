set -eu
d=$(mktemp -d)
initdb -D "$d/db" -U demo -A trust --no-locale -E UTF8
pg_ctl -D "$d/db" -o "-h 127.0.0.1 -p 55439 -c unix_socket_directories=''" -l "$d/log" start
trap 'pg_ctl -D "$d/db" stop' EXIT
export NODE_ENV=production DATABASE_URL=postgres://demo@127.0.0.1:55439/postgres SCHOOL=Disposable OWNER_EMAIL=owner@example.org ORIGIN=https://localhost OWNER_PASSWORD=$(node -p "require('crypto').randomUUID()")
for round in 1 2;do
node apps/api/server.js &
pid=$!
sleep 2
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
let cookie=''
async function req(data,status=200){
let r=await fetch('http://127.0.0.1:3300/api',{method:'POST',headers:{origin:process.env.ORIGIN,'x-client':'crm','content-type':'application/json',cookie},body:JSON.stringify(data)})
assert.equal(r.status,status)
if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0]
return r.json()
}
await req({op:'login',email:'owner@example.test',password:'Jenga-demo-10'},422)
await req({op:'login',email:process.env.OWNER_EMAIL,password:process.env.OWNER_PASSWORD})
let s=await req({op:'state'})
assert.equal(s.demo,false)
await req({op:'task',title:'Smoke',key:'once',revision:s.revision})
assert.equal((await req({op:'state'})).tasks.length,1)
console.log('PG login, production isolation, idempotent write PASS')
JS
kill "$pid";wait "$pid"
done
