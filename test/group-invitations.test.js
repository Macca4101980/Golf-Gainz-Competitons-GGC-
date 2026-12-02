import test from 'node:test';
import assert from 'node:assert/strict';
import {GROUP_INVITE_LIFETIME_MS, groupInviteExpiresAt, pendingGroupInvitations, mapServerGroupInvitation} from '../src/groupInvitations.js';

const createdAt = '2026-12-02T13:00:00Z';
const deadline = Date.parse(createdAt) + GROUP_INVITE_LIFETIME_MS;
const invite = {id:'one', societyId:'group', playerId:'golfer', status:'pending', createdAt};

test('invite is actionable until exactly seven days; expiry does not change membership', () => {
  const group = {members:['golfer']};
  assert.equal(groupInviteExpiresAt(invite), deadline);
  assert.deepEqual(pendingGroupInvitations([invite], [], 'golfer', deadline-1), [invite]);
  assert.deepEqual(pendingGroupInvitations([invite], [], 'golfer', deadline), []);
  assert.deepEqual(group.members, ['golfer']);
});

test('server deadline wins and stale legacy copies cannot duplicate the prompt', () => {
  const server = mapServerGroupInvitation({id:'server',group_id:'group',group_name:'Golfers',created_at:createdAt,expires_at:new Date(deadline).toISOString()});
  assert.equal(server.groupName,'Golfers');
  assert.deepEqual(pendingGroupInvitations([server],[invite],'golfer',deadline-1),[server]);
  assert.deepEqual(pendingGroupInvitations([server],[{...invite,createdAt:new Date(deadline).toISOString()}],'golfer',deadline),[]);
});

test('closed, invalid, and other golfers’ legacy invites are hidden', () => {
  const legacy = [invite,{...invite,id:'two',playerId:'other'},{...invite,id:'three',status:'declined'},{...invite,id:'four',createdAt:null}];
  assert.deepEqual(pendingGroupInvitations([],legacy,'golfer',deadline-1),[invite]);
});
