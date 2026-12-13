// An update may reload only after the latest in-memory state is confirmed in
// persistent browser storage. This does not require a network connection.
export function checkpointAppUpdate({storage,key,snapshot,dirty=false}){
 if(dirty)throw Error('Finish or save the open form before updating. Your card is still open.');
 const saved=JSON.stringify(snapshot);
 if(!saved)throw Error('Your scores could not be protected yet. Keep GGC open and try again.');
 try{
  storage.setItem(key,saved);
  if(storage.getItem(key)!==saved)throw Error('Checkpoint not confirmed');
 }catch{
  throw Error('GGC could not confirm a local save. The update has been paused to protect your scores. Keep GGC open.');
 }
 return true;
}
