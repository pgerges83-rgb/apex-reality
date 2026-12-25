import {MODES} from './gateway.mjs';
export const PILOT_ID = 'everymind-pilot-20261225';
// Atomic conditional UPDATE is encapsulated inside the database function.
// Runtime role cannot directly alter budget, reserved spend, expiry or counters.
export const RESERVE_SQL = 'SELECT public.everymind_reserve($1::integer) AS admitted';
export function postgresReserve(pool) {
  return async amount=>{
    if(!Object.values(MODES).some(m=>m.reserve===amount))throw new Error('invalid reservation');
    const result=await pool.query(RESERVE_SQL,[amount]);
    return result.rowCount===1 && result.rows[0]?.admitted===true;
  };
}
