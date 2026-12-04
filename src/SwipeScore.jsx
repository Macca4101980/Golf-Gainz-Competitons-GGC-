import React, {useRef, useState} from 'react';
import {isEnteredHoleScore} from './scoreInput.js';
import {revealsScoreClear} from './scoreSwipe.js';

// Keep the score cell itself in the grid, so every scoring layout keeps its sizing.
export default function SwipeScore({value, label, onClear, children, className='', ...props}) {
 const start=useRef(null), suppressClick=useRef(false);
 const [revealed,setRevealed]=useState(false);
 const entered=isEnteredHoleScore(value);
 function finish(e){
  const origin=start.current,touch=e.changedTouches[0];start.current=null;
  if(!origin||!touch)return;
  const dx=touch.clientX-origin.x,dy=touch.clientY-origin.y;
  if(entered&&revealsScoreClear(dx,dy)){suppressClick.current=true;setRevealed(true)}
  else if(dx>55&&Math.abs(dx)>Math.abs(dy)*1.5){suppressClick.current=true;setRevealed(false)}
 }
 return <div {...props} className={`${className} swipeScore`} onTouchStart={e=>{suppressClick.current=false;const t=e.touches.length===1?e.touches[0]:null;start.current=t?{x:t.clientX,y:t.clientY}:null}} onTouchEnd={finish} onTouchCancel={()=>{start.current=null}} onClickCapture={e=>{if(suppressClick.current){suppressClick.current=false;e.preventDefault();e.stopPropagation()}}}>
  {children}
  {entered&&<button type="button" className="scoreClearKeyboard" aria-label={`Clear ${label}`} onClick={()=>setRevealed(true)}>Clear</button>}
  {entered&&revealed&&<div className="scoreClearActions" role="group" aria-label={`Clear ${label}`}><button type="button" className="scoreClearConfirm" onClick={()=>{onClear();setRevealed(false)}}>Clear</button><button type="button" onClick={()=>setRevealed(false)}>Keep</button></div>}
 </div>;
}
