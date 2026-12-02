export const GROUP_INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

export function groupInviteExpiresAt(invite) {
  if (invite.expiresAt) return Date.parse(invite.expiresAt);
  return Date.parse(invite.createdAt) + GROUP_INVITE_LIFETIME_MS;
}

export function pendingGroupInvitations(server, legacy, playerId, now = Date.now()) {
  const active = invite => invite.status === 'pending' && groupInviteExpiresAt(invite) > now;
  return [
    ...server.filter(active),
    ...legacy.filter(invite => invite.playerId === playerId && active(invite)
      && !server.some(item => item.id === invite.id || item.societyId === invite.societyId)),
  ];
}

export function mapServerGroupInvitation(invite) {
  return {id: invite.id, societyId: invite.group_id, groupName: invite.group_name,
    fromId: invite.invited_by_player_id, createdAt: invite.created_at,
    expiresAt: invite.expires_at, status: 'pending', _v2: true};
}
