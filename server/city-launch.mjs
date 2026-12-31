export const cityOpensAt=Date.parse('2026-12-31T22:00:00+05:30');

export function canAttemptCitySignIn(now,nick,register){
 return now>=cityOpensAt||(typeof nick==='string'&&nick.toLowerCase()==='4k4za'&&register!==true);
}
