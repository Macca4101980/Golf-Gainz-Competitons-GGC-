import React,{useEffect,useState} from 'react';
export default function CourseReference({photo,onPhoto}){
 const [zoom,setZoom]=useState(100),[error,setError]=useState('');
 useEffect(()=>setZoom(100),[photo?.url]);
 function choose(file){if(!file)return;if(!file.type.startsWith('image/')){setError('Choose an image such as JPG, PNG or a screenshot.');return}if(file.size>25*1024*1024){setError('Choose an image smaller than 25 MB.');return}setError('');onPhoto({url:URL.createObjectURL(file),name:file.name})}
 return <aside className={`courseReference${photo?' hasPhoto':''}`} aria-label="Scorecard reference"><label className="primary courseReferenceUpload">{photo?'CHANGE IMAGE':'ADD IMAGE TO REFERENCE'}<input aria-label="Add scorecard reference image" type="file" accept="image/*" onChange={e=>{choose(e.target.files?.[0]);e.target.value=''}}/></label>{photo&&<><label className="courseReferenceZoom">Image zoom · {zoom}%<input aria-label="Reference image zoom" type="range" min="100" max="300" step="25" value={zoom} onChange={e=>setZoom(Number(e.target.value))}/></label><div className="courseReferencePane" tabIndex={0} aria-label="Scorecard image — scroll to reference the printed values"><img alt="Scorecard reference for manual entry" src={photo.url} style={{width:zoom+'%'}}/></div></>}{error&&<p role="alert">{error}</p>}</aside>;
}
