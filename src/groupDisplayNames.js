// View-only labels; never change a team's stored name or membership.
export function groupMemberLine(row,state){
 const names=(row.playerIds||[]).map(id=>state.players?.find(p=>p.id===id)?.name||'Golfer');
 if([names.join(' + '),names.join(' & '),names.join(', ')].includes(row.name))return '';
 return names.join(' · ');
}
