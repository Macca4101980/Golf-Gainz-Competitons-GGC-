// The launcher badge is a reminder to open GGC, not a copy of the unread feed.
export async function clearLauncherBadge(nav=globalThis.navigator){
 if(!nav)return;
 try{if(nav.clearAppBadge)await nav.clearAppBadge();else if(nav.setAppBadge)await nav.setAppBadge(0)}catch{}
 // Android launchers may derive their dot from outstanding system notifications.
 try{const registration=await nav.serviceWorker?.getRegistration();const notifications=await registration?.getNotifications();for(const notification of notifications||[])notification.close()}catch{}
}
export function swipeRevealsDelete(dx,dy){return dx<=-55&&Math.abs(dx)>Math.abs(dy)*1.5}

// Existing Updates are dismissed independently of chat unread counts.
// Only close delivered Updates notifications, never reset the chat launcher badge.
export async function clearDeliveredUpdateNotifications(nav=globalThis.navigator){
 if(!nav)return;
 try{const registration=await nav.serviceWorker?.getRegistration();const notifications=await registration?.getNotifications();for(const notification of notifications||[]){if(String(notification.tag||'').startsWith('ggc-update-'))notification.close()}}catch{}
}
