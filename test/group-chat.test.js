import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import{canModerateGroupChat,chatMuteDurationLabel,chatMessageError}from'../src/groupChatModel.js';

const group={ownerId:'owner',admins:['admin','admin2']};
test('Owner can mute admins and members but never themselves',()=>{
 assert.equal(canModerateGroupChat(true,group,'owner','admin'),true);
 assert.equal(canModerateGroupChat(true,group,'owner','member'),true);
 assert.equal(canModerateGroupChat(true,group,'owner','owner'),false);
});
test('Admin can mute member but not owner or other admins',()=>{
 assert.equal(canModerateGroupChat(true,group,'admin','member'),true);
 assert.equal(canModerateGroupChat(true,group,'admin','owner'),false);
 assert.equal(canModerateGroupChat(true,group,'admin','admin2'),false);
 assert.equal(canModerateGroupChat(true,group,'admin','admin'),false);
 assert.equal(canModerateGroupChat(false,group,'member','admin'),false);
});
test('Mute durations and rejected messages are clear',()=>{
 assert.equal(chatMuteDurationLabel(480),'8 hours');
 assert.match(chatMessageError(Error('GGC_CHAT_MEMBER_MUTED')),/muted/i);
});
test('Chat UI has reply, live poll voting, admin announcement, mute and closeable composer',()=>{
 const ui=fs.readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
 const main=fs.readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 for(const token of ['ggc_group_chat_send','ggc_group_chat_feed','ggc_group_chat_set_notifications','ggc_group_chat_publish_poll','ggc_vote_group_poll','ggc_create_group_update','ggc_group_chat_mark_read'])assert.ok(ui.includes(token),token);
 assert.match(ui,/p_reply_to:reply\?\.id/);
 assert.match(main,/ggcGroupMemberAccordion/);
 assert.match(main,/ggc_group_chat_mute_member/);
 assert.match(main,/GroupChat key=\{s\.id\}/);
 assert.match(main,/params\.get\('tab'\)==='groups'/);
 assert.match(main,/new URLSearchParams\(location\.search\)\.get\('group'\)/);
});
test('Database SQL separates chat notification mutes from announcement push delivery',()=>{
 const sql=fs.readFileSync(new URL('../supabase/migrations/20261211160500_group_chat_reply_mute_polls.sql',import.meta.url),'utf8');
 assert.match(sql,/u\.kind='announcement' or \(coalesce\(prefs\.mute_notifications,false\)=false/);
 assert.match(sql,/target_role='owner'/);
 assert.match(sql,/actor_role='admin' and target_role<>'member'/);
 assert.match(sql,/private\.ggc_updates_group_member\(p_group_id\)/);
 assert.match(sql,/revoke all on public\.ggc_group_chat_messages from public,anon,authenticated/);
 assert.match(sql,/p_reply_to is not null/);
});

test('automatic GGC updates fold into history without hiding admin announcements or polls',()=>{
 const ui=fs.readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.match(ui,/item\.kind==='announcement'&&item\.created_by_name==='GGC'/);
 assert.match(ui,/showSystemUpdates/);
 assert.match(ui,/ggcChatDigestToggle/);
 assert.match(ui,/ggcChatAnnouncement/);
 assert.match(ui,/ggcChatPoll/);
 assert.match(css,/\.ggcChatMenu\{position:absolute/);
 assert.match(ui,/setMode\('poll'\)/);
 assert.match(ui,/setMode\('announcement'\)/);
});

test('selected Group uses a fixed-height chat screen with independently scrolling message feed',()=>{
 const main=fs.readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.match(main,/className="ggcChatScreen"/);
 assert.match(main,/className="ggcChatGroupBar"/);
 assert.doesNotMatch(main,/className="groupHero card"/);
 assert.match(css,/\.app:has\(\.ggcChatScreen\)>main\s*\{/);
 assert.match(css,/\.ggcChatScreen \.ggcChatScroll\s*\{/);
 assert.match(css,/overflow-y:auto!important/);
 assert.match(css,/\.ggcChatScreen>\.ggcGroupMemberAccordion\s*\{/);
 assert.match(css,/\.ggcChatScreen \.ggcChatComposerWrap\s*\{/);
});

test('iOS keyboard prevents focus zoom and resizes chat to the visual viewport',()=>{
 const ui=fs.readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.match(css,/\.ggcChatScreen \.ggcChatTextInput textarea\s*\{\s*font-size:16px!important/);
 assert.match(ui,/window\.visualViewport/);
 assert.match(ui,/ggcChatKeyboardOpen/);
 assert.match(ui,/viewport\?\.addEventListener\('resize',sync\)/);
 assert.match(css,/height:var\(--ggc-chat-visible-height,100dvh\)!important/);
 assert.match(css,/body\.ggcChatKeyboardOpen \.app:has\(\.ggcChatScreen\)>nav\s*\{\s*display:none!important/);
 assert.match(css,/body\.ggcChatKeyboardOpen \.ggcChatScreen>\.ggcGroupMemberAccordion\s*\{\s*display:none!important/);
});

test('poll creator supports multiple votes, member-added options, and legacy compatibility',()=>{
 const chat=fs.readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
 const updates=fs.readFileSync(new URL('../src/GroupUpdates.jsx',import.meta.url),'utf8');
 const sql=fs.readFileSync(new URL('../supabase/migrations/20261211174500_poll_multi_choice_and_member_options.sql',import.meta.url),'utf8');
 assert.match(chat,/Allow multiple answers/);
 assert.match(chat,/Allow members to add choices/);
 assert.match(chat,/ggc_group_chat_publish_poll_v2/);
 assert.match(chat,/ggc_vote_group_poll_choices/);
 assert.match(chat,/ggc_group_poll_add_choice/);
 assert.match(chat,/ggc_my_group_poll_enhancements/);
 assert.match(updates,/ggc_vote_group_poll_choices/);
 assert.match(updates,/ggc_group_poll_add_choice/);
 assert.match(sql,/GGC_POLL_TOO_MANY_CHOICES/);
 assert.match(sql,/GGC_POLL_CHOICES_LOCKED/);
});
test('long press displays contextual Reply and Delete and keeps swipe-to-reply',()=>{
 const chat=fs.readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
 assert.match(chat,/setTimeout\(\(\)=>\{setMessageMenu\(item.id\)/);
 assert.match(chat,/450\)/);
 assert.match(chat,/onTouchMove=\{moveTouch\}/);
 assert.match(chat,/onContextMenu=\{e=>\{e.preventDefault\(\)/);
 assert.match(chat,/className="ggcChatLongPressMenu"/);
 assert.match(chat,/setReply\(item\);setMessageMenu\(null\)/);
});

test('expanded roster scrolls independently and chat mute sits inside Manage',()=>{
 const main=fs.readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.match(main,/className="ggcManageChatMute"/);
 assert.match(main,/canModerateGroupChat\(admin,s,me\?\.id,manageMember\.id\)/);
 assert.match(main,/changeMemberChatMute\(manageMember,Number\(value\)\)/);
 assert.doesNotMatch(main,/className="ggcMemberMutePanel"/);
 assert.match(css,/\.ggcChatScreen>\.ggcGroupMemberAccordion\[open\]\s*\{/);
 assert.match(css,/\.ggcChatScreen>\.ggcGroupMemberAccordion\[open\]>.ggcAccordionBody\s*\{/);
 assert.match(css,/overflow-y:auto!important/);
 assert.match(css,/-webkit-overflow-scrolling:touch/);
});

test('iOS member panel never uses a zero-height flex slot',()=>{
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 const section=css.slice(css.lastIndexOf('/* Member roster: native <details>'));
 assert.match(section,/display:block!important/);
 assert.match(section,/height:auto!important/);
 assert.match(section,/max-height:calc\(min\(43dvh,390px\) - 48px\)!important/);
 assert.doesNotMatch(section,/(?:^|[;{])\s*height:0!important/);
});

test('chat opens at latest messages after render, without hijacking history scroll',()=>{
 const ui=fs.readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.match(ui,/useLayoutEffect\(\(\)=>\{/);
 assert.match(ui,/if\(loading\|\|!first\.current\)return/);
 assert.match(ui,/if\(nearBottom\.current\)scrollToLatest\(\)/);
 assert.match(ui,/onScroll=\{trackChatScroll\}/);
 assert.match(ui,/ggcChatJumpLatest/);
 assert.match(ui,/Jump to latest messages/);
 assert.match(css,/\.ggcChatJumpLatest\{/);
});

test('initial chat scroll waits until Safari paints and respects user touch',()=>{
 const ui=fs.readFileSync(new URL('../src/GroupChat.jsx',import.meta.url),'utf8');
 assert.match(ui,/const settle1=setTimeout\(align,100\)/);
 assert.match(ui,/const settle2=setTimeout\(align,320\)/);
 assert.match(ui,/requestAnimationFrame\(\(\)=>\{align\(\);requestAnimationFrame\(align\)\}\)/);
 assert.match(ui,/userInteracted\.current=true/);
 assert.match(ui,/if\(!cancelled&&!userInteracted\.current\)scrollToLatest\(\)/);
 assert.match(ui,/first\.current=false/);
});

test('Group Chat is a default-open accordion with independent mobile scrolling',()=>{
 const main=fs.readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 assert.match(main,/\[chatExpanded,setChatExpanded\]=useState\(true\)/);
 assert.match(main,/className="ggcChatAccordionToggle"/);
 assert.match(main,/aria-expanded=\{chatExpanded\}/);
 assert.match(main,/setChatExpanded\(v=>!v\)/);
 assert.match(main,/chatExpanded&&<div className="ggcChatAccordionContent"/);
 assert.match(css,/\.ggcChatScreen>\.ggcChatAccordion\{/);
 assert.match(css,/\.ggcChatAccordionContent\{/);
 assert.match(css,/\.ggcChatScreen \.ggcChatAccordionContent>\.ggcGroupChat\{/);
 assert.match(css,/\.ggcChatScreen>\.ggcChatAccordion\.collapsed\{flex:0 0 auto\}/);
});

test('collapsed Chat lets expanded members fill all remaining height without iOS letterbox',()=>{
 const css=fs.readFileSync(new URL('../src/style.css',import.meta.url),'utf8');
 const rule=css.slice(css.lastIndexOf('/* When Chat is folded away'));
 assert.match(rule,/\.ggcChatScreen:has\(>\.ggcChatAccordion\.collapsed\)>\.ggcGroupMemberAccordion\[open\]\s*\{/);
 assert.match(rule,/flex:1 1 auto!important/);
 assert.match(rule,/max-height:none!important/);
 assert.match(rule,/\.ggcGroupMemberAccordion\[open\]>\.ggcAccordionBody\s*\{/);
 assert.match(rule,/position:absolute!important/);
 assert.match(rule,/top:46px;right:0;bottom:0;left:0/);
 assert.match(rule,/overflow-y:auto!important/);
 assert.doesNotMatch(rule,/(?:^|[;{])\s*height:0!important/);
});
