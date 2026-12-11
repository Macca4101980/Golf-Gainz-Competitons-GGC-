import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {applyChatAppBadge} from '../src/chatUnread.js';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const chat=readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
const sw=readFileSync(new URL('../sw.js',import.meta.url),'utf8');
const sql=readFileSync(new URL('../supabase/migrations/20261211193000_chat_unread_overview_and_badges.sql',import.meta.url),'utf8');
const edge=readFileSync(new URL('../supabase/functions/ggc-push/index.ts',import.meta.url),'utf8');

test('App badge takes the exact unread total and clears when all chats are read',async()=>{
 let shown=-1,cleared=0;
 await applyChatAppBadge(7,{setAppBadge:async n=>{shown=n},clearAppBadge:async()=>cleared++});
 assert.equal(shown,7);assert.equal(cleared,0);
 await applyChatAppBadge(0,{setAppBadge:async n=>{shown=n},clearAppBadge:async()=>cleared++});
 assert.equal(cleared,1);
 await applyChatAppBadge(0,{setAppBadge:async n=>{shown=n}});
 assert.equal(shown,0);
 await applyChatAppBadge(3,{setAppBadge:async()=>{throw Error('not installed')}});
});
test('unread chats appear in Chats navigation and each Group separately',()=>{
 assert.match(main,/useChatUnread\(supabase/);
 assert.match(main,/chatUnread\.total>0/);
 assert.match(main,/ggcChatUnreadNav/);
 assert.match(main,/ggcChatGroupUnreadBadge/);
 assert.match(main,/chatUnreadByGroup\[s\.id\]/);
});
test('viewing chat marks only that Group read and refreshes authoritative badges',()=>{
 assert.match(chat,/ggc_group_chat_mark_read/);
 assert.match(chat,/emitChatReadChanged\(\)/);
 assert.doesNotMatch(chat,/clearLauncherBadge/);
});
test('opening or dismissing Updates cannot wipe an unread chat badge',()=>{
 const updates=readFileSync(new URL('../src/GroupUpdates.jsx',import.meta.url),'utf8');
 assert.match(updates,/clearDeliveredUpdateNotifications/);
 assert.doesNotMatch(updates,/clearLauncherBadge\(\)/);
 assert.doesNotMatch(main,/void clearLauncherBadge\(\)/);
});
test('push contains authoritative unread count from service-role-only RPC and SW sets numeric badge',()=>{
 assert.match(edge,/ggc_chat_unread_for_player/);
 assert.match(edge,/unreadCount:Number\(unreadCount\|\|0\)/);
 assert.match(sw,/self\.navigator\.setAppBadge\(count\)/);
 assert.match(sw,/self\.navigator\.clearAppBadge\(\)/);
 assert.match(sql,/ggc_chat_unread_overview/);
 assert.match(sql,/ggc_chat_unread_for_player/);
 assert.match(sql,/grant execute on function public\.ggc_chat_unread_for_player\(text\) to service_role/);
 assert.match(sql,/c\.sender_player_id<>actor/);
});
