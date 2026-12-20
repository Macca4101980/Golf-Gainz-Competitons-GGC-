import React from 'react';
import TileLabel from './NavigationTile.jsx';
export default function CompetitionResultSection({title,subtitle,icon,children,open=false,className=''}){
 return <details className={`card wlSection ggcCompetitionDisplay competitionResultSection ${className}`} open={open}>
  <summary className="wlSectionSummary"><TileLabel icon={icon} title={title} subtitle={subtitle}/></summary>
  <div className="ggcResultSectionBody">{children}</div>
 </details>;
}
