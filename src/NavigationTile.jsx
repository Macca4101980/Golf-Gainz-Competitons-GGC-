import React from 'react';

// Shared navigation label: icon, title and optional status/description.
export default function TileLabel({icon:Icon,title,subtitle,className=''}){
 return <span className={`ggcTileLabel ${className}`}>{Icon&&<Icon className="ggcTileIcon" aria-hidden="true"/>}<span className="ggcTileCopy"><b>{title}</b>{subtitle&&<small>{subtitle}</small>}</span></span>;
}
