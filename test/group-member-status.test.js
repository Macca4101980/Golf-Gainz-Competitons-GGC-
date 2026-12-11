import test from 'node:test';
import assert from 'node:assert/strict';
import {groupJoinDisplay,groupRoleLabel,ggcAccountLabel} from '../src/groupMemberStatus.js';

test('pending group invitations are muted and are not falsely marked joined',()=>{
 const status=groupJoinDisplay({status:'pending',created_at:'2026-12-10T15:00:00Z'},Date.parse('2026-12-11T15:00:00Z'));
 assert.equal(status.label,'INVITE PENDING');assert.equal(status.pending,true);assert.equal(status.accepted,false);
});
test('accepted invitations show JOINED irrespective of admin role',()=>{
 const status=groupJoinDisplay({status:'accepted',responded_at:'2026-12-11T13:00:00Z'});
 assert.equal(status.label,'JOINED ✅');assert.equal(status.pending,false);assert.equal(status.accepted,true);
 assert.equal(groupRoleLabel({ownerId:'owner',admins:['dan']},'dan'),'ADMIN');
 assert.equal(ggcAccountLabel({authUserId:'signed-in'}),'GGC MEMBER ✅');
});
test('expired invitations are not assumed accepted and legacy members are not falsely accepted',()=>{
 const old=groupJoinDisplay({status:'pending',created_at:'2026-12-01T12:00:00Z'},Date.parse('2026-12-11T15:00:00Z'));
 assert.equal(old.label,'INVITE EXPIRED');assert.equal(old.pending,true);
 const oldMember=groupJoinDisplay(null);assert.equal(oldMember.label,'IN GROUP');assert.equal(oldMember.accepted,false);
});
test('owner, admin and membership are separate attributes',()=>{
 const group={ownerId:'owner',admins:['dan']};
 assert.equal(groupRoleLabel(group,'owner'),'OWNER');
 assert.equal(groupRoleLabel(group,'dan'),'ADMIN');
 assert.equal(groupRoleLabel(group,'hooky'),null);
 assert.equal(ggcAccountLabel({authUserId:'abc'}),'GGC MEMBER ✅');
 assert.equal(ggcAccountLabel({membershipStatus:'invite-sent'}),'GGC INVITE SENT');
 assert.equal(ggcAccountLabel({}),'NOT SIGNED UP');
});
