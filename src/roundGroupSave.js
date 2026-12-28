import {changedFields,recordsEqual} from './editProtection.js';

// A scoring write contains only the changed playing group, not the competition's
// complete array. Keep organiser changes and explicit group removals on the
// existing version-checked management path.
export function roundGroupSavePlan(before,after){
 if(!before||!after||before.id!==after.id)return null;
 const fields=changedFields(before,after);
 if(!fields.length||fields.some(field=>!['roundGroups','entries','invites','updatedAt'].includes(field)))return null;
 const oldGroups=before.roundGroups||[],newGroups=after.roundGroups||[];
 const index=groups=>new Map(groups.map(group=>[group.id,group]));
 const old=index(oldGroups),next=index(newGroups);
 if(old.size!==oldGroups.length||next.size!==newGroups.length||[...old.keys(),...next.keys()].some(id=>typeof id!=='string'||!id))return null;
 if([...old.keys()].some(id=>!next.has(id)))return null;
 const groups=newGroups.filter(group=>!recordsEqual(old.get(group.id),group));
 // Multiple modified groups are an organiser action, not a player's scorecard.
 if(groups.length>1)return null;
 const oldEntries=before.entries||[],newEntries=after.entries||[],oldInvites=before.invites||[],newInvites=after.invites||[];
 if(oldEntries.some(id=>!newEntries.includes(id))||newInvites.some(id=>!oldInvites.includes(id)))return null;
 const entriesAdded=newEntries.filter(id=>!oldEntries.includes(id));
 const invitesRemoved=oldInvites.filter(id=>!newInvites.includes(id));
 if(!groups.length&&!entriesAdded.length&&!invitesRemoved.length)return null;
 const group=groups[0];
 return {p_comp_id:before.id,p_group_id:group?.id??null,p_expected_group:group?old.get(group.id)??null:null,p_next_group:group??null,p_entries_added:entriesAdded,p_invites_removed:invitesRemoved,p_updated_at:fields.includes('updatedAt')?after.updatedAt??null:null};
}
