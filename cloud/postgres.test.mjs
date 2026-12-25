import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import pg from 'pg';
import {postgresReserve,PILOT_ID} from './ledger.mjs';

const url=process.env.TEST_DATABASE_URL;
test('actual PostgreSQL: concurrent reservations, persistence, rate limit, missing/expired/disabled row', {skip:!url},async()=>{
  const admin=new pg.Pool({connectionString:url,max:20});
  try {
    await admin.query('DROP TABLE IF EXISTS everymind_budget');
    await admin.query(await readFile(new URL('./schema.sql',import.meta.url),'utf8'));
    const reserve=postgresReserve(admin);
    assert.equal(await reserve(20000),false);
    await admin.query("INSERT INTO everymind_budget(id,cap_microusd,expires_at) VALUES ($1,100000,statement_timestamp()+interval '1 hour')",[PILOT_ID]);
    assert.equal(await reserve(20000),false);
    await admin.query('UPDATE everymind_budget SET enabled=true');
    const results=await Promise.all(Array.from({length:40},()=>reserve(20000)));
    assert.equal(results.filter(Boolean).length,5);
    assert.equal(Number((await admin.query('SELECT reserved_microusd FROM everymind_budget')).rows[0].reserved_microusd),100000);
    const restarted=new pg.Pool({connectionString:url});
    try{assert.equal(await postgresReserve(restarted)(20000),false);}finally{await restarted.end();}
    await admin.query("UPDATE everymind_budget SET cap_microusd=4000000,reserved_microusd=0,minute_attempts=0,minute_start='1970-01-01'");
    const limited=await Promise.all(Array.from({length:30},()=>reserve(20000)));
    // If the clock crosses a minute during the run, two valid windows may be used.
    assert.ok(limited.filter(Boolean).length>=6 && limited.filter(Boolean).length<=12);
    const row=(await admin.query('SELECT minute_attempts,reserved_microusd FROM everymind_budget')).rows[0];
    assert.ok(row.minute_attempts<=6);assert.equal(Number(row.reserved_microusd),limited.filter(Boolean).length*20000);
    await admin.query("UPDATE everymind_budget SET expires_at=statement_timestamp()-interval '1 second'");
    assert.equal(await reserve(20000),false);
  }finally{await admin.end();}
});
