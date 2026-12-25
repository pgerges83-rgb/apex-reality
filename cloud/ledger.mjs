import {MAX_PILOT_MICROUSD, MODES} from './gateway.mjs';
export const PILOT_ID = 'everymind-pilot-20261225';
// A single conditional UPDATE obtains a row lock; PostgreSQL rechecks predicates
// following concurrent changes. Missing/expired/disabled rows fail closed.
export const RESERVE_SQL = `
UPDATE everymind_budget
SET reserved_microusd=reserved_microusd+$1,
    minute_attempts=CASE WHEN minute_start=date_trunc('minute',statement_timestamp())
                         THEN minute_attempts+1 ELSE 1 END,
    minute_start=date_trunc('minute',statement_timestamp())
WHERE id=$2 AND enabled AND expires_at>statement_timestamp()
  AND cap_microusd<= $3
  AND reserved_microusd<=cap_microusd-$1
  AND (minute_start<date_trunc('minute',statement_timestamp())
       OR (minute_start=date_trunc('minute',statement_timestamp()) AND minute_attempts<6))
RETURNING reserved_microusd`;
export function postgresReserve(pool) {
  return async amount=>{
    if(!Object.values(MODES).some(m=>m.reserve===amount))throw new Error('invalid reservation');
    const result=await pool.query(RESERVE_SQL,[amount,PILOT_ID,MAX_PILOT_MICROUSD]);
    return result.rowCount===1;
  };
}
