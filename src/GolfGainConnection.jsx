import React,{useCallback,useEffect,useRef,useState} from 'react';
import {golfGainConnectionStatus,readGolfGainConnection} from './golfGainConnection.js';

export function useGolfGainConnection(client,userId){
 const [state,setState]=useState({userId:null,loading:true,...golfGainConnectionStatus(null)}),revision=useRef(0);
 const refresh=useCallback(async()=>{
  const version=++revision.current;
  if(!userId){setState({userId,loading:false,...golfGainConnectionStatus(null)});return;}
  try{const status=await readGolfGainConnection(client);if(version===revision.current)setState({userId,loading:false,...status});}
  catch{if(version===revision.current)setState(previous=>({...((previous.userId===userId)?previous:{userId,...golfGainConnectionStatus(null)}),loading:false,error:'Could not refresh your Golf Gain connection. Try again when connected.'}));}
 },[client,userId]);
 useEffect(()=>{void refresh();const wake=()=>{void refresh();};window.addEventListener('online',wake);window.addEventListener('focus',wake);return()=>{revision.current++;window.removeEventListener('online',wake);window.removeEventListener('focus',wake);};},[refresh]);
 async function disconnect(){
  const version=++revision.current;
  setState(previous=>({...previous,linked:false,canTrack:previous.testing,disconnecting:true,error:''}));
  try{const {data,error}=await client.rpc('ggc_unlink_golf_gain');if(error)throw error;if(version===revision.current)setState({userId,loading:false,...golfGainConnectionStatus(data)});}
  catch{if(version===revision.current)setState(previous=>({...previous,disconnecting:false,error:'Could not confirm disconnection. Retry when connected.'}));}
 }
 return {...(state.userId===userId?state:{userId,loading:true,...golfGainConnectionStatus(null)}),refresh,disconnect};
}

export default function GolfGainConnectionDialog({connection,onClose}){
 return <div className="statWheelBackdrop" onClick={onClose}><section className="statWheelDialog golfGainConnectionDialog" role="dialog" aria-modal="true" aria-label="Golf Gain connection" onClick={e=>e.stopPropagation()}><header><b>Golf Gain connection</b><button type="button" autoFocus onClick={onClose}>Close</button></header>
  <p><b>{connection.loading?'Checking connection…':connection.linked?'Linked to Golf Gain':'Not linked'}</b></p>
  {connection.linked?<><p>Recording stats is still optional. Disconnecting stops new tracking and future sharing with Golf Gain. Your saved stats remain in GGC.</p><button type="button" className="secondary" disabled={connection.disconnecting} onClick={()=>{if(confirm('Disconnect Golf Gain? Your saved GGC stats will remain.'))void connection.disconnect();}}>Disconnect Golf Gain</button></>:<><p>Account linking is not available yet. Your GGC and Golf Gain accounts are not connected.</p><p>When linking becomes available, you will approve the connection before any stats are shared. Your competition scorecard will work as normal either way.</p></>}
  {connection.testing&&<p className="golfGainTestNote">Test mode is enabled here, so you can try stats recording without a linked account. Nothing is sent to Golf Gain.</p>}
  {connection.error&&<p role="alert">{connection.error}</p>}<button type="button" className="secondary" onClick={()=>{void connection.refresh();}}>Check connection</button>
 </section></div>;
}
