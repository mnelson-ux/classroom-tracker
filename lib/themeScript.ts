// Kept out of lib/theme.ts (a client module) so the server layout can inline it.
// Keys must match lib/theme.ts ('shp-theme') and lib/types AuthState ('auth').
const KEY = 'shp-theme'

// Inline <head> script: applies dark before first paint on staff routes so
// there's no light flash. The kiosk route only goes dark when a staff member is
// signed in there (it then renders the staff console).
export const themeBootScript = `(function(){try{
if(localStorage.getItem('${KEY}')!=='dark')return;
var p=location.pathname;
var staffRoute=/^\\/(admin|reports|teacher)(\\/|$)/.test(p);
var kiosk=/^\\/(hs|ms)\\/?$/.test(p);
var a=null;try{a=JSON.parse(localStorage.getItem('auth')||'null')}catch(e){}
var staff=a&&a.isAuthenticated&&a.token&&(a.userType==='teacher'||a.userType==='admin');
if(staffRoute||(kiosk&&staff))document.documentElement.classList.add('dark');
}catch(e){}})();`
