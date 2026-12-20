import React from 'react';
import './eclecticScorecard.css';

export function EclecticBest({score}) {
  return <div className="eclecticBest" aria-label={score ? `Eclectic best round ${score.round}: ${score.noReturn ? 'no return' : `${score.gross} gross, ${score.net} net`}` : 'No eclectic score yet'}>
    <small>BEST</small><span>{score ? <>RD{score.round}: <b>{score.noReturn ? 'N/R' : `${score.gross}(${score.net})`}</b></> : '—'}</span>
  </div>;
}

export function EclecticTotalRows({players, previews}) {
  return [['current', 'THIS ROUND'], ['overall', 'OVERALL']].map(([key, label]) => <React.Fragment key={key}>
    <div className="roundTotalLabel eclecticTotalLabel"><b>{label}</b><small>Gross / Net</small></div>
    {players.map(player => {
      const score = previews[player.id][key];
      return <div key={player.id} className="roundTotalCell eclecticTotalCell" aria-label={`${player.name} ${label.toLowerCase()} gross and net`}>
        <strong>{!score.entered ? '— / —' : score.noReturn ? 'N/R / N/R' : `${score.gross} / ${score.net}`}</strong>
        <small>{score.entered}/{score.total} holes{score.entered < score.total ? ' · partial' : ''}</small>
      </div>;
    })}
  </React.Fragment>);
}
