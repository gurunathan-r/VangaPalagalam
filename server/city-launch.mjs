export const cityOpensAt=Date.parse('2026-12-31T22:00:00+05:30');

export function canAttemptCitySignIn(now,nick,register){
 return now>=cityOpensAt||(typeof nick==='string'&&['4k4za','test1'].includes(nick.toLowerCase())&&register!==true);
}
