import React from 'react';
import { ArrowUpRight, Network } from 'lucide-react';
import { LEADS, buildLead } from '../lib/leads';
import { photoOf } from '../lib/wiki';
import { Link } from './kit';
import type { Graph } from '../lib/types';
import '../styles/reading.css';

// Select a real exhibit from each case. The summary and the sequence of
// events still come from the same investigation as the full file.
const covers: Record<string, string> = {
  'machines-doing-maths': 'hilbert-s-23-problems',
  'gaming-the-test': 'openai-s-agents-switch-off-the-monitors-meant-to-watch-them',
  'games-fall': 'deep-blue-beats-kasparov',
  'the-price-of-intelligence': 'nvidia-offers-openai-100-billion',
  'the-confidant': 'eliza',
  'finding-the-hole': 'anthropic-holds-back-mythos'
};

export interface LeadsViewProps { graph: Graph }

function LeadsView({ graph }: LeadsViewProps) {
  return (
    <div className="reading-page investigations">
      <div className="section-lead">
        <h1>Case files</h1>
        <div className="crosslinks">
          <Link to={{ view: 'questions' }}>Questions <ArrowUpRight size={16} /></Link>
          <Link to={{ view: 'checks' }}>Headline checks <ArrowUpRight size={16} /></Link>
        </div>
      </div>
      <ol className="folders">
        {LEADS.map((lead, i) => {
          const { span, record, scenarios } = buildLead(graph, lead);
          const cover = photoOf(covers[lead.id]);
          return (
            <li key={lead.id}>
              <Link to={{ view: 'lead', id: lead.id }} className="case-folder">
                <div className="folder-tab">File {String(i + 1).padStart(2, '0')}</div>
                <div className="folder-face">
                  <div className="folder-top">
                    <div className="folder-name">
                      {span && <span>{span.from}–{span.to}</span>}
                      <h2>{lead.title}</h2>
                    </div>
                    {cover && <div className="folder-photo" aria-hidden="true"><img src={cover.url} alt="" /></div>}
                  </div>
                  <p>{lead.question}</p>
                  <div className="folder-foot">
                    <span>{record} events{scenarios > 0 && ' · ' + scenarios + (scenarios === 1 ? ' scenario' : ' scenarios')}</span>
                    <ArrowUpRight size={20} />
                  </div>
                </div>
              </Link>
              <Link to={{ view: 'board', lead: lead.id, rung: 1, category: 'all', query: '' }} className="follow-case">
                <Network size={16} /> Follow on the board
              </Link>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export default React.memo(LeadsView);
