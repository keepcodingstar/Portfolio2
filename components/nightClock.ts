/** Night by the visitor's clock. The homepage sky and the /work pages share it,
 * so every page turns dark at the same minute. */
export const NIGHT_STARTS = 19.5;
export const NIGHT_ENDS = 5.75;

export const isNightHour = (hour: number) => hour >= NIGHT_STARTS || hour < NIGHT_ENDS;

/** ?sky=night previews night, any other ?sky= value previews day. */
export function isNightNow(sky: string | null) {
  if (sky) return sky === 'night';
  const now = new Date();
  return isNightHour(now.getHours() + now.getMinutes() / 60);
}

/** The same check before first paint, so a night visit never flashes white. */
export const NIGHT_SCRIPT = `(function(){try{
  var s=new URLSearchParams(location.search).get('sky'),d=new Date(),h=d.getHours()+d.getMinutes()/60;
  if(s?s==='night':h>=${NIGHT_STARTS}||h<${NIGHT_ENDS}){var r=document.documentElement.dataset;r.light=r.field='night';}
}catch(e){}})();`;
