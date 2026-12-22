import React,{useState} from 'react';
import {searchGgcCourses} from './courseCatalog.js';
import {courseHoleCount} from './courseEntry.js';
export default function CourseCatalog({courses}){
 const [query,setQuery]=useState('');const found=searchGgcCourses(courses,query);
 return <section className="card"><h3>SEARCH GGC COURSES</h3><p>Completed cards added by GGC members are shared here. These courses are already available in competition course selectors.</p><label>Search the GGC database<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Course, club or location"/></label><p role="status">{found.length} completed course{found.length===1?'':'s'} found.</p>{found.map(c=><details className="card" key={c.id}><summary>{c.name}{c.ratingStatus==='unrated'?' · UNRATED / PRACTICE · ASSUMED RATINGS':''} · {courseHoleCount(c)} holes · VIEW SCORECARD</summary>{c.tees.map(t=><section key={t.id||t.name}><h4>{t.name} · CR {t.rating} · Slope {t.slope}</h4><table style={{width:'100%'}}><thead><tr><th>Hole</th><th>Par</th><th>SI</th><th>{c.distanceUnit==='metres'?'Metres':'Yards'}</th></tr></thead><tbody>{t.holes.map(h=><tr key={h.n}><th>{h.n}</th><td>{h.par}</td><td>{h.si}</td><td>{h.yards||'—'}</td></tr>)}</tbody></table></section>)}</details>)}{!found.length&&<p>No matching completed card yet. Try importing from the API, or add it manually.</p>}</section>;
}
