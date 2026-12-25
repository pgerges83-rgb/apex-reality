import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {postgresReserve,PILOT_ID} from './ledger.mjs';

const url=process.env.TEST_DATABASE_URL;
test('actual PostgreSQL: concurrent reservations, persistence, rate limit, missing/expired/disabled row', {skip:!url},async()=>{
  const databaseURL=new URL(url);
  assert.equal(databaseURL.pathname,'/everymind_test','refusing to test against a non-test database');
  const admin=new pg.Pool({connectionString:url,max:20});
  let runtime;
  try {
    await admin.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
    await admin.query("CREATE ROLE everymind_runtime LOGIN PASSWORD 'disposable-runtime-only' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT");
    await admin.query('GRANT EXECUTE ON FUNCTION public.everymind_reserve(integer) TO everymind_runtime');
    const runtimeURL=new URL(url);
    runtimeURL.username='everymind_runtime';runtimeURL.password='disposable-runtime-only';
    runtime=new pg.Pool({connectionString:runtimeURL.toString(),max:20});
    const reserve=postgresReserve(runtime);
    assert.equal(await reserve(20000),false);
    await admin.query("INSERT INTO everymind_budget(id,cap_microusd,expires_at) VALUES ($1,100000,statement_timestamp()+interval '1 hour')",[PILOT_ID]);
    assert.equal(await reserve(20000),false);
    await admin.query('UPDATE everymind_budget SET enabled=true');
    const results=await Promise.all(Array.from({length:40},()=>reserve(20000)));
    assert.equal(results.filter(Boolean).length,5);
    assert.equal(Number((await admin.query('SELECT reserved_microusd FROM everymind_budget')).rows[0].reserved_microusd),100000);
    // The application role cannot raise the cap, re-enable, extend, insert or delete.
    for(const statement of [
      'SELECT * FROM everymind_budget',
      'UPDATE everymind_budget SET reserved_microusd=0',
      'UPDATE everymind_budget SET minute_attempts=0',
      'UPDATE everymind_budget SET cap_microusd=4000000',
      'UPDATE everymind_budget SET enabled=true',
      "UPDATE everymind_budget SET expires_at=now()+interval '1 year'",
      'DELETE FROM everymind_budget',
      'TRUNCATE everymind_budget',
      "INSERT INTO everymind_budget(id,cap_microusd,expires_at) VALUES ('everymind-pilot-20261225',100000,now())"
    ]) await assert.rejects(()=>runtime.query(statement),e=>e.code==='42501');
    assert.equal((await runtime.query('SELECT public.everymind_reserve(-20000) AS admitted')).rows[0].admitted,false);
    const restarted=new pg.Pool({connectionString:runtimeURL.toString()});
    try{assert.equal(await postgresReserve(restarted)(20000),false);}finally{await restarted.end();}
    await admin.query("UPDATE everymind_budget SET cap_microusd=4000000,reserved_microusd=0,minute_attempts=0,minute_start='1970-01-01'");
    const limited=await Promise.all(Array.from({length:30},()=>reserve(20000)));
    // If the clock crosses a minute during the run, two valid windows may be used.
    assert.ok(limited.filter(Boolean).length>=6 && limited.filter(Boolean).length<=12);
    const row=(await admin.query('SELECT minute_attempts,reserved_microusd FROM everymind_budget')).rows[0];
    assert.ok(row.minute_attempts<=6);assert.equal(Number(row.reserved_microusd),limited.filter(Boolean).length*20000);
    await admin.query("UPDATE everymind_budget SET expires_at=statement_timestamp()-interval '1 second'");
    assert.equal(await reserve(20000),false);
  }finally{if(runtime)await runtime.end();await admin.end();}
});
